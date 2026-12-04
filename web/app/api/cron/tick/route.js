import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notifyUser, notifyBooking, once } from '@/lib/push';
import { pushOffers } from '@/lib/notify';
import { shows, matches, trains, flights, flightDelay } from '@/lib/live';
import { geocode } from '@/lib/route';
import { carData, carSummary, recapText, parisDay } from '@/lib/vehicle';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const hm = (d) => new Date(d).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });

// Appelée toutes les 5 min par Supabase (pg_cron). Rappels de courses, alertes de demande, retards de vols, offres d'hôtels.
export async function POST(req) {
  if (!configured) return NextResponse.json({ ok: false });
  const svc = serviceClient();
  const { data: secret } = await svc.from('app_secrets').select('value').eq('key', 'tick').maybeSingle();
  if (!secret || req.headers.get('x-tick-key') !== secret.value) return NextResponse.json({}, { status: 401 });
  const now = Date.now(); const stats = { offers: 0, reminders: 0, alerts: 0, delays: 0 };

  await svc.rpc('advance_offers'); await pushOffers().catch(() => {});

  // chauffeurs qui ont activé les notifications
  const { data: subs } = await svc.from('push_subscriptions').select('user_id').not('user_id', 'is', null);
  const ids = [...new Set((subs || []).map((s) => s.user_id))];
  const { data: members } = ids.length ? await svc.from('company_members').select('user_id, alerts, city').in('user_id', ids).eq('active', true) : { data: [] };

  // 1) rappels de mes courses (chauffeur) + rappel 1 h avant au client
  const { data: soon } = await svc.from('bookings').select('id, driver_id, guest_name, from_address, to_address, pickup_at, flight_number')
    .eq('status', 'accepted').gte('pickup_at', new Date(now).toISOString()).lte('pickup_at', new Date(now + 4 * 36e5).toISOString());
  for (const b of soon || []) {
    const mins = (Date.parse(b.pickup_at) - now) / 60e3;
    const m = members?.find((x) => x.user_id === b.driver_id);
    const a = m?.alerts || {};
    if (m && a.push !== false && a.reminders !== false) {
      for (const o of a.reminderOffsets || [60, 15]) {
        if (mins <= o && mins > o - 5 && await once(b.driver_id, `rem:${b.id}:${o}`)) {
          stats.reminders += await notifyUser(b.driver_id, { title: `Course dans ${o >= 60 ? `${o / 60} h` : `${o} min`}`, body: `${hm(b.pickup_at)} · ${b.guest_name || 'Client'} · ${b.from_address} → ${b.to_address}`, url: '/app?tab=resa', tag: `rem-${b.id}` });
        }
      }
    }
    if (mins <= 60 && mins > 55 && await once(b.driver_id, `crem:${b.id}`)) await notifyBooking(b.id, { title: 'Votre chauffeur arrive dans 1 h', body: `Prise en charge à ${hm(b.pickup_at)}`, url: `/suivi/${b.id}` });
    // 2) retard de vol : on prévient le chauffeur (toutes les 30 min au plus par course)
    if (b.flight_number && process.env.AIRLABS_API_KEY && await once(b.driver_id, `fl:${b.id}:${Math.floor(now / 18e5)}`)) {
      const d = await flightDelay(b.flight_number);
      if (d) {
        await svc.from('tracked_trips').upsert({ booking_id: b.id, kind: 'flight', number: b.flight_number, estimated: d.arrival.toISOString(), status: d.status, updated_at: new Date().toISOString() });
        if (Math.abs(d.delay) >= 10 && await once(b.driver_id, `fld:${b.id}:${Math.round(d.delay / 10)}`)) {
          stats.delays += await notifyUser(b.driver_id, { title: `Vol ${b.flight_number} : ${d.delay > 0 ? `+${d.delay} min de retard` : `${-d.delay} min d'avance`}`, body: `Arrivée prévue ${hm(d.arrival)} · client ${b.guest_name || ''}`, url: '/app?tab=resa', tag: `fld-${b.id}` });
        }
      }
    }
  }

  // 3) alertes de demande, selon les choix de chaque chauffeur (types et délais)
  const wantAny = (members || []).filter((m) => m.alerts?.push !== false);
  if (wantAny.length) {
    const cityPos = {}; const showCache = {};
    const [mt, tr, fl] = await Promise.all([matches().catch(() => []), trains().catch(() => []), flights().catch(() => [])]);
    for (const m of wantAny) {
      const a = m.alerts || {};
      const city = (m.city || 'Lille').trim();
      if (!(city in cityPos)) cityPos[city] = (await geocode(city).catch(() => null)) || { lat: 50.63, lon: 3.06 };
      if (a.shows !== false && !(city in showCache)) showCache[city] = await shows(cityPos[city].lat, cityPos[city].lon).catch(() => []);
      const ev = a.shows === false ? [] : showCache[city];
      const items = [...ev, ...(a.matches === false ? [] : mt), ...(a.trains === false ? [] : tr), ...(a.flights === false ? [] : fl)];
      for (const it of items) {
        // spectacles et matchs : la sortie (fin) est le meilleur moment ; trains/avions : l'arrivée
        const moments = it.end ? [['fin', it.end], ['début', it.begin]] : [['arrivée', it.begin]];
        for (const [what, t] of moments) {
          const mins = (t - now) / 60e3;
          for (const o of a.offsets || [60, 30, 10]) {
            if (mins <= o && mins > o - 5 && await once(m.user_id, `al:${it.id}:${what}:${o}`)) {
              const label = what === 'fin' ? `Sortie à ${hm(t)}` : what === 'début' ? `Début à ${hm(t)}` : `Vers ${hm(t)}`;
              stats.alerts += await notifyUser(m.user_id, { title: `${it.title}`, body: `${it.place} · ${label} (dans ${o} min)`, url: '/app', tag: `al-${it.id}-${what}` });
            }
          }
        }
      }
    }
  }
  // 5) suivi du véhicule : récap le lundi et le 1er du mois à partir de 8 h, entretiens et papiers à prévoir
  const hour = Number(new Date(now).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
  if (hour >= 8 && hour < 21) {
    const day = parisDay(new Date(now));
    const monday = new Date(`${day}T12:00:00Z`).getUTCDay() === 1;
    const first = day.endsWith('-01');
    stats.recaps = 0;
    for (const m of members || []) {
      if (m.alerts?.push === false) continue;
      const k = (x) => once(m.user_id, x);
      const needRecap = (monday && hour < 12) || (first && hour < 12);
      const wd = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
      const daily = `car-check:${new Date(Date.parse(`${day}T12:00:00Z`) - wd * 864e5).toISOString().slice(0, 10)}`; // une fois par semaine
      if (!needRecap && !(hour >= 9 && hour < 10)) continue;
      let c; try { c = carSummary(await carData(m.user_id, day)); } catch { continue; }
      if (monday && hour < 12 && c.lastWeek.km + c.lastWeek.rides > 0 && await k(`recap-w:${day}`))
        stats.recaps += await notifyUser(m.user_id, { title: 'Ta semaine en chiffres', body: recapText(c.lastWeek, 'Semaine dernière'), url: '/app?tab=profil', tag: 'recap-week' });
      if (first && hour < 12 && c.lastMonth.km + c.lastMonth.rides > 0 && await k(`recap-m:${day}`))
        stats.recaps += await notifyUser(m.user_id, { title: 'Ton mois en chiffres', body: recapText(c.lastMonth, 'Mois dernier'), url: '/app?tab=profil', tag: 'recap-month' });
      if (hour >= 9 && hour < 10 && c.alerts && await k(daily)) {
        const due = [...c.papers, ...c.maintenance].filter((x) => x.state !== 'ok')
          .map((x) => `${x.label} ${x.kmLeft != null ? (x.kmLeft <= 0 ? '(dépassé)' : `dans ${x.kmLeft} km`) : x.daysLeft <= 0 ? '(expiré)' : `dans ${x.daysLeft} j`}`);
        if (due.length) stats.recaps += await notifyUser(m.user_id, { title: 'Véhicule : à prévoir', body: due.slice(0, 3).join(' · '), url: '/app?tab=profil', tag: 'car-due' });
      }
    }
  }
  return NextResponse.json({ ok: true, ...stats });
}
