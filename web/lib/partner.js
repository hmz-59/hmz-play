import { serviceClient } from './supa';
import { clean, num, today, parisToISO, driverBySlug } from './db';
import { quote } from './quote';
import { pushNewBooking, pushOffers, pushMessage, pushStatus } from './notify';

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const TZ = 'Europe/Paris';
const parisDate = (ts) => new Date(ts).toLocaleDateString('fr-CA', { timeZone: TZ });
const parisTime = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

// Espace hôtel / entreprise (gratuit). Toutes les lectures sont filtrées sur l'établissement de l'utilisateur.
export async function ensurePartner(uid, user) {
  const svc = serviceClient();
  let pm = must(await svc.from('partner_members').select('*').eq('user_id', uid).limit(1))[0];
  if (pm) return pm;
  const meta = user?.user_metadata || {};
  const p = must(await svc.from('partners').insert({ name: clean(meta.partner_name, 100) || 'Mon établissement', kind: meta.partner_kind === 'entreprise' ? 'entreprise' : 'hotel' }).select().single());
  pm = must(await svc.from('partner_members').insert({ partner_id: p.id, user_id: uid, is_admin: true }).select().single());
  await svc.from('profiles').update({ role: 'partner' }).eq('id', uid);
  return pm;
}

export async function partnerSnapshot(uid, user) {
  const svc = serviceClient();
  const pm = await ensurePartner(uid, user);
  await svc.rpc('advance_offers');
  await pushOffers().catch(() => {});
  const [p, links, bookings, docs, team] = await Promise.all([
    svc.from('partners').select('*').eq('id', pm.partner_id).single().then(must),
    svc.from('partner_drivers').select('*').eq('partner_id', pm.partner_id).order('position').then(must),
    svc.from('bookings').select('*').eq('partner_id', pm.partner_id).order('pickup_at', { ascending: false }).limit(200).then(must),
    svc.from('documents').select('id, number, type, status, issued_at, total_ttc, due_days, paid_at').eq('partner_id', pm.partner_id).neq('type', 'bon').order('issued_at', { ascending: false }).then(must),
    svc.from('partner_members').select('user_id, is_admin').eq('partner_id', pm.partner_id).then(must),
  ]);
  const ids = [...new Set([...links.map((l) => l.driver_id), ...bookings.map((b) => b.driver_id).filter(Boolean)])];
  const [profiles, members, vehicles, checks] = ids.length ? await Promise.all([
    svc.from('profiles').select('id, first_name, last_name, phone').in('id', ids).then(must),
    svc.from('company_members').select('user_id, slug, city').in('user_id', ids).then(must),
    svc.from('vehicles').select('driver_id, brand, model, color, seats').in('driver_id', ids).then(must),
    svc.from('driver_verification').select('driver_id, status').in('driver_id', ids).then(must),
  ]) : [[], [], [], []];
  const who = (id) => {
    const pr = profiles.find((x) => x.id === id); const v = vehicles.find((x) => x.driver_id === id); const m = members.find((x) => x.user_id === id);
    return pr ? { id, name: `${pr.first_name} ${pr.last_name}`.trim(), phone: pr.phone || '', slug: m?.slug, city: m?.city || '', car: v ? `${v.brand} ${v.model}${v.color ? ` ${v.color}` : ''}` : '', seats: v?.seats || null, verified: checks.some((c) => c.driver_id === id && c.status === 'verified') } : { id, name: 'Chauffeur' };
  };
  const offers = bookings.length ? must(await svc.from('booking_offers').select('*').in('booking_id', bookings.map((b) => b.id))) : [];
  const msgs = bookings.length ? must(await svc.from('booking_messages').select('*').in('booking_id', bookings.filter((b) => !['done', 'refused', 'cancelled'].includes(b.status)).map((b) => b.id)).order('created_at')) : [];
  return {
    partner: { id: p.id, name: p.name, kind: p.kind, siret: p.siret || '', address: p.address || '', billingEmail: p.billing_email || '', monthly: p.monthly_billing },
    isAdmin: pm.is_admin, today: today(), teamCount: team.length, inviteCode: p.invite_code || '', invited: links.filter((l) => l.via_invite).length,
    drivers: links.map((l) => ({ ...who(l.driver_id), position: l.position, status: l.status, note: l.pro_note || '' })),
    bookings: bookings.map((b) => {
      const o = offers.filter((x) => x.booking_id === b.id);
      const cur = o.find((x) => x.status === 'offered');
      return {
        id: b.id, date: parisDate(b.pickup_at), time: parisTime(b.pickup_at), from: b.from_address, to: b.to_address,
        guest: b.guest_name || '', room: b.room || '', flight: b.flight_number || '', passengers: b.passengers, status: b.status,
        price: b.price_final ?? b.price_estimate ?? null, driver: b.driver_id ? who(b.driver_id) : null,
        waiting: cur ? who(cur.driver_id).name : null, offersLeft: o.filter((x) => x.status === 'waiting').length,
        messages: msgs.filter((m) => m.booking_id === b.id).map((m) => ({ id: m.id, sender: m.sender, body: m.body, at: m.created_at, read: Boolean(m.read_at) })),
      };
    }),
    docs: docs.map((d) => ({ id: d.id, num: d.number, type: d.type, status: d.status === 'paid' ? 'payée' : 'à régler', date: parisDate(d.issued_at), total: Number(d.total_ttc), dueDays: d.due_days })),
  };
}

export async function partnerAct(uid, user, a) {
  const svc = serviceClient();
  const pm = await ensurePartner(uid, user);
  const P = pm.partner_id;
  switch (a.action) {
    case 'settings': {
      if (!pm.is_admin) throw new Error('Réservé à l’administrateur');
      must(await svc.from('partners').update({
        name: clean(a.name, 100) || 'Mon établissement', siret: clean(a.siret, 20) || null, address: clean(a.address, 200) || null,
        billing_email: clean(a.billingEmail, 120) || null, monthly_billing: a.monthly !== false, kind: a.kind === 'entreprise' ? 'entreprise' : 'hotel',
      }).eq('id', P));
      break;
    }
    case 'invite': { // par le lien du chauffeur (…/r/prenom) ou son identifiant
      const slug = clean(String(a.code || '').split('/r/').pop().split('?')[0], 40).toLowerCase();
      const d = await driverBySlug(slug);
      if (!d) throw new Error('Chauffeur introuvable : colle son lien de réservation');
      const n = must(await svc.from('partner_drivers').select('driver_id').eq('partner_id', P)).length;
      must(await svc.from('partner_drivers').upsert({ partner_id: P, driver_id: d.member.user_id, position: n + 1, status: 'pending' }, { onConflict: 'partner_id,driver_id', ignoreDuplicates: true }));
      break;
    }
    case 'move': {
      const list = must(await svc.from('partner_drivers').select('driver_id, position').eq('partner_id', P).order('position'));
      const i = list.findIndex((x) => x.driver_id === a.driverId); const j = i + (a.dir === 'up' ? -1 : 1);
      if (i < 0 || j < 0 || j >= list.length) break;
      [list[i], list[j]] = [list[j], list[i]];
      for (const [k, x] of list.entries()) await svc.from('partner_drivers').update({ position: k + 1 }).eq('partner_id', P).eq('driver_id', x.driver_id);
      break;
    }
    case 'remove': must(await svc.from('partner_drivers').delete().eq('partner_id', P).eq('driver_id', a.driverId)); break;
    case 'book': {
      const date = clean(a.date, 10), time = clean(a.time, 5);
      const accepted = must(await svc.from('partner_drivers').select('driver_id, position').eq('partner_id', P).eq('status', 'accepted').order('position'));
      if (!accepted.length) throw new Error('Ajoute d’abord un chauffeur (il doit accepter ton invitation)');
      const chosen = a.driverId ? accepted.find((x) => x.driver_id === a.driverId) : null;
      if (a.driverId && !chosen) throw new Error('Ce chauffeur n’a pas encore accepté');
      const row = {
        partner_id: P, source: 'partner', status: 'pending', booked_by: uid,
        from_address: clean(a.from, 200), to_address: clean(a.to, 200), guest_name: clean(a.guest, 80) || null, guest_phone: clean(a.phone, 30) || null,
        room: clean(a.room, 20) || null, flight_number: clean(a.flight, 20) || null, passengers: Math.min(8, Math.max(1, Number(a.passengers) || 1)),
        note: clean(a.note, 300) || null, lang: a.lang === 'en' ? 'en' : 'fr',
      };
      if (!row.from_address || !row.to_address || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new Error('Départ, arrivée, jour et heure obligatoires');
      row.pickup_at = parisToISO(date, time);
      const first = chosen || accepted[0];
      const fm = must(await svc.from('company_members').select('slug, company_id').eq('user_id', first.driver_id).limit(1))[0];
      const d = fm ? await driverBySlug(fm.slug) : null;
      const q = d ? await quote(d, { from: row.from_address, to: row.to_address, date, time, fromLat: a.fromLat, fromLon: a.fromLon, toLat: a.toLat, toLon: a.toLon }).catch(() => null) : null;
      if (q) Object.assign(row, { distance_km: q.km, duration_min: q.min, price_estimate: q.price, price_detail: q.detail, from_lat: q.from.lat, from_lon: q.from.lon, to_lat: q.to.lat, to_lon: q.to.lon });
      if (chosen) { row.driver_id = chosen.driver_id; row.company_id = fm.company_id; }
      const b = must(await svc.from('bookings').insert(row).select('*').single());
      if (chosen) await pushNewBooking(b).catch(() => {});
      if (!chosen) {
        must(await svc.from('booking_offers').insert(accepted.map((x, k) => ({ booking_id: b.id, driver_id: x.driver_id, position: k + 1, status: 'waiting' }))));
        await svc.rpc('advance_offers');
        await pushOffers().catch(() => {});
      }
      break;
    }
    case 'cancel': {
      const b = must(await svc.from('bookings').select('id, status').eq('id', a.id).eq('partner_id', P).maybeSingle());
      if (!b || !['pending', 'accepted'].includes(b.status)) throw new Error('Impossible d’annuler cette course');
      must(await svc.from('bookings').update({ status: 'cancelled' }).eq('id', b.id));
      await svc.from('booking_offers').update({ status: 'expired' }).eq('booking_id', b.id).in('status', ['waiting', 'offered']);
      break;
    }
    case 'message': {
      const b = must(await svc.from('bookings').select('id').eq('id', a.id).eq('partner_id', P).maybeSingle());
      if (!b) throw new Error('Course introuvable');
      const body = clean(a.body, 1000); if (!body) throw new Error('Message vide');
      must(await svc.from('booking_messages').insert({ booking_id: b.id, sender: 'client', body, quick: Boolean(a.quick) }));
      await pushMessage(b.id, 'client', body).catch(() => {});
      break;
    }
    default: throw new Error('Action inconnue');
  }
}
