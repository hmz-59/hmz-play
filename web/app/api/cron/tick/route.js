import { NextResponse } from 'next/server';
import { flag } from '@/lib/fraud';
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
    .eq('status', 'accepted').gte('pickup_at', new Date(now).toISOString()).lte('pickup_at', new Date(now + 40 * 36e5).toISOString());
  const pDay = (t) => new Date(t).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const pHour = Number(new Date(now).toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
  const tomorrow = pDay(now + 864e5);
  for (const b of soon || []) {
    const mins = (Date.parse(b.pickup_at) - now) / 60e3;
    const m = members?.find((x) => x.user_id === b.driver_id);
    const a = m?.alerts || {};
    if (m && a.push !== false && a.reminders !== false) {
      // la veille à 20 h, puis 1 h, 30 min et 10 min avant (toujours), plus les rappels choisis dans les réglages
      const offs = [...new Set([...(a.reminderOffsets || []), 1440, 60, 30, 10])];
      if (offs.includes(1440) && pDay(b.pickup_at) === tomorrow && pHour >= 20 && await once(b.driver_id, `rem:${b.id}:veille`)) {
        stats.reminders += await notifyUser(b.driver_id, { title: `Demain à ${hm(b.pickup_at)} : course de ${b.guest_name || 'votre client'}`, body: `${b.from_address} → ${b.to_address}${b.flight_number ? ` · vol/train ${b.flight_number}` : ''}`, url: '/app?tab=resa', tag: `rem-${b.id}` });
      }
      for (const o of offs.filter((x) => x < 1440)) {
        if (mins <= o && mins > o - 5 && await once(b.driver_id, `rem:${b.id}:${o}`)) {
          stats.reminders += await notifyUser(b.driver_id, { title: `Course dans ${o >= 60 ? `${o / 60} h` : `${o} min`}`, body: `${hm(b.pickup_at)} · ${b.guest_name || 'Client'} · ${b.from_address} → ${b.to_address}${o <= 20 ? ' · pensez à toucher « Je pars le chercher »' : ''}`, url: '/app?tab=resa', tag: `rem-${b.id}`, ...(o <= 10 ? { kind: 'resa' } : {}) });
        }
      }
    }
    if (mins <= 60 && mins > 55 && await once(b.driver_id, `crem:${b.id}`)) await notifyBooking(b.id, { title: 'Votre chauffeur arrive dans 1 h', body: `Prise en charge à ${hm(b.pickup_at)}`, url: `/suivi/${b.id}` });
    // 2) retard de vol : on prévient le chauffeur (toutes les 30 min au plus par course)
    if (mins <= 240 && b.flight_number && process.env.AIRLABS_API_KEY && await once(b.driver_id, `fl:${b.id}:${Math.floor(now / 18e5)}`)) {
      const d = await flightDelay(b.flight_number);
      if (d) {
        await svc.from('tracked_trips').upsert({ booking_id: b.id, kind: 'flight', number: b.flight_number, estimated: d.arrival.toISOString(), status: d.status, updated_at: new Date().toISOString() });
        if (Math.abs(d.delay) >= 10 && await once(b.driver_id, `fld:${b.id}:${Math.round(d.delay / 10)}`)) {
          stats.delays += await notifyUser(b.driver_id, { title: `Vol ${b.flight_number} : ${d.delay > 0 ? `+${d.delay} min de retard` : `${-d.delay} min d'avance`}`, body: `Arrivée prévue ${hm(d.arrival)} · client ${b.guest_name || ''}`, url: '/app?tab=resa', tag: `fld-${b.id}` });
        }
      }
    }
  }

  // 2 bis) étapes oubliées : partir, valider la prise en charge, terminer la course (une fois chacune)
  const { data: live } = await svc.from('bookings').select('id, driver_id, status, guest_name, from_address, to_address, pickup_at, duration_min')
    .in('status', ['accepted', 'enroute', 'arrived']).gte('pickup_at', new Date(now - 6 * 36e5).toISOString()).lte('pickup_at', new Date(now + 30 * 60e3).toISOString());
  for (const b of live || []) {
    const m = (now - Date.parse(b.pickup_at)) / 60e3;
    const who = b.guest_name || 'le client';
    let n = null;
    if (b.status === 'accepted' && m >= 0) n = ['go', `Course de ${hm(b.pickup_at)} : partez-vous ?`, `Touchez « Je pars le chercher » : ${who} vous suit en direct.`];
    else if (b.status === 'enroute' && m >= 10) n = ['onboard', `${who} est à bord ?`, 'Validez la prise en charge dans l’appli.'];
    else if (b.status === 'arrived' && m >= (Number(b.duration_min) || 20) + 15) n = ['end', 'Course terminée ?', `Validez la fin et le paiement de ${who} (${b.to_address}).`];
    if (n && await once(b.driver_id, `step:${b.id}:${n[0]}`)) stats.reminders += await notifyUser(b.driver_id, { title: n[1], body: n[2], url: '/app', tag: `step-${b.id}`, kind: 'resa' });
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
  // 6) relances : rien ne reste en plan (demandes sans réponse, courses sans chauffeur, factures, pièces, fin d'essai, avis)
  stats.nudges = 0;
  const nudge = async (uid, key, msg) => { if (uid && await once(uid, key)) stats.nudges += await notifyUser(uid, msg).catch(() => 0); };
  const staffOf = async (pid) => ((await svc.from('partner_members').select('user_id').eq('partner_id', pid)).data || []).map((x) => x.user_id);
  // a) demande directe d'un client sans réponse du chauffeur : relance à 10 min puis 30 min
  const { data: waiting } = await svc.from('bookings').select('id, driver_id, guest_name, pickup_at, created_at').eq('status', 'pending').not('driver_id', 'is', null)
    .gte('created_at', new Date(now - 6 * 36e5).toISOString());
  for (const b of waiting || []) {
    const age = (now - Date.parse(b.created_at)) / 60e3;
    if (age >= 45 && await once(b.driver_id, `nudge-client-wait:${b.id}`)) stats.nudges += await notifyBooking(b.id, { title: 'Votre chauffeur n’a pas encore répondu', body: 'Il a été relancé. Si c’est urgent, vous pouvez annuler sans frais et réserver un autre chauffeur.', url: `/suivi/${b.id}` }).catch(() => 0);
    for (const o of [10, 30]) if (age >= o) await nudge(b.driver_id, `nudge-req:${b.id}:${o}`, { title: `${b.guest_name || 'Un client'} attend ta réponse`, body: `Course du ${new Date(b.pickup_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' })} · accepte ou refuse pour qu'il ne reste pas sans voiture`, url: '/app?tab=resa', tag: `req-${b.id}` });
  }
  // b) course d'établissement toujours sans chauffeur à moins de 30 min du départ : l'accueil est prévenu
  const { data: orphan } = await svc.from('bookings').select('id, partner_id, guest_name, pickup_at').eq('status', 'pending').is('driver_id', null).not('partner_id', 'is', null)
    .gte('pickup_at', new Date(now).toISOString()).lte('pickup_at', new Date(now + 30 * 60e3).toISOString());
  for (const b of orphan || []) for (const u of await staffOf(b.partner_id)) await nudge(u, `nudge-orphan:${b.id}`, { title: 'Aucun chauffeur n’a encore accepté', body: `${b.guest_name || 'Client'} · départ ${hm(b.pickup_at)} · nous continuons de chercher, vous pouvez annuler ou appeler un chauffeur`, url: '/hotel?tab=rides', tag: `orphan-${b.id}` });
  // c) factures aux établissements non réglées : relance à l'échéance puis chaque semaine (chauffeur et établissement)
  if (hour >= 9 && hour < 19) {
    const { data: unpaid } = await svc.from('documents').select('id, number, driver_id, partner_id, total_ttc, issued_at, due_days').eq('type', 'facture').in('status', ['issued', 'sent']).not('partner_id', 'is', null);
    for (const d of unpaid || []) {
      const late = Math.floor((now - Date.parse(d.issued_at)) / 864e5) - (d.due_days || 0);
      if (late < 0) continue;
      const wk = Math.floor(late / 7);
      await nudge(d.driver_id, `nudge-inv-d:${d.id}:${wk}`, { title: `Facture ${d.number} pas encore réglée`, body: `${d.total_ttc} € · si tu as reçu le paiement, marque-la « réglée » ; sinon l’établissement est relancé`, url: '/app?tab=docs', tag: `inv-${d.id}` });
      for (const u of await staffOf(d.partner_id)) await nudge(u, `nudge-inv-p:${d.id}:${wk}`, { title: `Facture ${d.number} à régler`, body: `${d.total_ttc} € · échue${late ? ` depuis ${late} jour${late > 1 ? 's' : ''}` : ' aujourd’hui'}`, url: '/hotel?tab=report', tag: `inv-${d.id}` });
    }
  }
  // d) chauffeurs : pièces à envoyer (tous les 3 jours) et fin d'essai (J-3 et J-1), entre 10 h et 11 h
  if (hour === 10) {
    const { data: subsT } = await svc.from('subscriptions').select('company_id, trial_ends_at, stripe_subscription').eq('status', 'trial').not('trial_ends_at', 'is', null);
    for (const t of subsT || []) {
      const left = Math.ceil((Date.parse(t.trial_ends_at) - now) / 864e5);
      if (![3, 1].includes(left) || t.stripe_subscription) continue;
      const { data: own } = await svc.from('company_members').select('user_id').eq('company_id', t.company_id).eq('role', 'owner');
      for (const o of own || []) await nudge(o.user_id, `nudge-trial:${t.company_id}:${left}`, { title: left === 1 ? 'Ton essai se termine demain' : 'Plus que 3 jours d’essai', body: 'Ajoute ta carte ou ton IBAN pour garder ton prix et tes clients', url: '/app?tab=profil', tag: 'trial' });
    }
    const { data: unv } = await svc.from('company_members').select('user_id, created_at').eq('active', true).lte('created_at', new Date(now - 864e5).toISOString());
    const { data: ver } = await svc.from('driver_verification').select('driver_id, status');
    const okIds = new Set((ver || []).filter((v) => ['pending', 'verified'].includes(v.status)).map((v) => v.driver_id));
    for (const u of unv || []) if (!okIds.has(u.user_id)) await nudge(u.user_id, `nudge-docs:${Math.floor(now / (3 * 864e5))}`, { title: 'Ton compte n’est pas encore vérifié', body: 'Envoie tes pièces (2 min) : les hôtels et le réseau ne confient leurs clients qu’aux chauffeurs vérifiés', url: '/app?tab=profil', tag: 'docs' });
  }
  // f) papiers qui expirent : prévenir 30 et 7 jours avant, puis suspendre la vérification le jour J (protection des clients)
  {
    const today = new Date(now).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
    const in30 = new Date(now + 30 * 864e5).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
    const { data: exp } = await svc.from('driver_documents').select('driver_id, kind, expires_on, status').not('expires_on', 'is', null).lte('expires_on', in30).neq('status', 'rejected');
    const LBL = { carte_pro_recto: 'ta carte professionnelle', assurance: 'ton attestation d’assurance' };
    for (const x of exp || []) {
      const days = Math.round((Date.parse(x.expires_on) - Date.parse(today)) / 864e5);
      const what = LBL[x.kind] || 'une de tes pièces';
      if (days <= 0) {
        await svc.from('driver_documents').update({ status: 'rejected', reason: 'Pièce expirée : envoie la nouvelle' }).eq('driver_id', x.driver_id).eq('kind', x.kind);
        await svc.from('driver_verification').update({ status: 'pending', note: `Pièce expirée (${what}) : envoie la nouvelle pour rouvrir tes réservations`, updated_at: new Date().toISOString() }).eq('driver_id', x.driver_id).eq('status', 'verified');
        await nudge(x.driver_id, `expired:${x.kind}:${x.expires_on}`, { title: 'Pièce expirée : réservations suspendues', body: `Envoie la nouvelle version de ${what} pour rouvrir tes réservations`, url: '/app?tab=profil', tag: 'docs' });
      } else if (days === 30 || days === 7) {
        await nudge(x.driver_id, `expiring:${x.kind}:${x.expires_on}:${days}`, { title: `${what[0].toUpperCase()}${what.slice(1)} expire dans ${days} jours`, body: 'Envoie la nouvelle version à temps pour ne pas couper tes réservations', url: '/app?tab=profil', tag: 'docs' });
      }
    }
  }
  // g) détection de fraude : passage complet une fois par jour (4 h du matin)
  if (new Date(now).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) < '04:05' && new Date(now).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit' }) === '04') {
    const { data: owners } = await svc.from('company_members').select('user_id, company_id').eq('role', 'owner');
    for (const o of owners || []) { const { data: dup } = await svc.rpc('duplicate_of', { c: o.company_id }); if (dup) await flag('duplicate-account', { userId: o.user_id, detail: `même identité, carte ou appareil qu’un compte plus ancien` }); }
    const { data: docs } = await svc.from('driver_documents').select('driver_id, sha256, kind');
    const byHash = {}; for (const x of docs || []) (byHash[x.sha256] = byHash[x.sha256] || []).push(x);
    for (const list of Object.values(byHash)) if (new Set(list.map((x) => x.driver_id)).size > 1) for (const x of list) await flag('doc-reused', { userId: x.driver_id, detail: x.kind });
    const { data: stuck } = await svc.from('bookings').select('driver_id').in('status', ['accepted', 'enroute', 'arrived']).lt('pickup_at', new Date(now - 864e5).toISOString());
    const nStuck = {}; for (const b of stuck || []) nStuck[b.driver_id] = (nStuck[b.driver_id] || 0) + 1;
    for (const [uid, n] of Object.entries(nStuck)) if (n >= 3) await flag('stuck-rides', { userId: uid, detail: `${n} courses acceptées jamais terminées` });
    const { data: late } = await svc.from('bookings').select('guest_phone, pickup_at, cancelled_at').eq('status', 'cancelled').gte('cancelled_at', new Date(now - 30 * 864e5).toISOString());
    const nLate = {}; for (const b of late || []) if (b.guest_phone && b.cancelled_at && Date.parse(b.cancelled_at) >= Date.parse(b.pickup_at) - 15 * 60e3) { const k = String(b.guest_phone).replace(/\D/g, '').slice(-9); nLate[k] = (nLate[k] || 0) + 1; }
    for (const [ph, n] of Object.entries(nLate)) if (n >= 3) await flag('client-no-show', { detail: `client …${ph.slice(-4)} : ${n} annulations de dernière minute en 30 jours` });
  }
  // e) client : demande d'avis 30 min après la course
  const { data: ended } = await svc.from('bookings').select('id, driver_id, done_at').eq('status', 'done').gte('done_at', new Date(now - 90 * 60e3).toISOString()).lte('done_at', new Date(now - 30 * 60e3).toISOString());
  for (const b of ended || []) {
    const { data: rv } = await svc.from('booking_reviews').select('booking_id').eq('booking_id', b.id).maybeSingle();
    if (!rv && b.driver_id && await once(b.driver_id, `nudge-review:${b.id}`)) stats.nudges += await notifyBooking(b.id, { title: 'Comment s’est passée votre course ?', body: 'Donnez une note en 2 secondes : elle aide votre chauffeur', url: `/suivi/${b.id}` }).catch(() => 0);
  }
  return NextResponse.json({ ok: true, ...stats });
}
