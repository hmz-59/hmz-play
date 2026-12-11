import { randomBytes } from 'crypto';
import { aiOn } from './ai';
import { serviceClient } from './supa';
import { clean, today, parisToISO, driverBySlug } from './db';
import { quote } from './quote';
import { pushNewBooking, pushOffers, pushMessage } from './notify';
import { notifyUser, notifyBooking } from './push';

export const KINDS = ['hotel', 'restaurant', 'bar', 'sante', 'entreprise', 'evenement', 'conciergerie', 'autre'];
export const PAY_MODES = ['driver', 'room', 'account'];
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
  // invité par le lien d'équipe d'un établissement : il rejoint la réception, sans droits d'administration
  const code = clean(meta.staff_code, 16).toUpperCase();
  if (code.length === 16) {
    const team = must(await svc.from('partners').select('id').eq('staff_code', code).maybeSingle());
    if (team) {
      pm = must(await svc.from('partner_members').insert({ partner_id: team.id, user_id: uid, is_admin: false }).select().single());
      await svc.from('profiles').update({ role: 'partner' }).eq('id', uid);
      return pm;
    }
    throw new Error('Votre accès à cet établissement a été retiré. Demandez un nouveau lien à votre responsable.');
  }
  const p = must(await svc.from('partners').insert({ name: clean(meta.partner_name, 100) || 'Mon établissement', kind: KINDS.includes(meta.partner_kind) ? meta.partner_kind : 'hotel' }).select().single());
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
  const staffProfiles = must(await svc.from('profiles').select('id, first_name, last_name, email').in('id', team.map((t) => t.user_id)));
  const reviews = bookings.length ? must(await svc.from('booking_reviews').select('*').in('booking_id', bookings.map((b) => b.id))) : [];
  const month = today().slice(0, 7);
  const prev = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 15)).toISOString().slice(0, 7);
  const gs = must(await svc.from('guide_stats').select('month, views, clicks').eq('partner_id', pm.partner_id).in('month', [month, prev]));
  const guideFor = (m) => { const g = gs.find((x) => x.month === m); return { views: g?.views || 0, clicks: g?.clicks || 0 }; };
  const [requests, ccs] = await Promise.all([
    svc.from('guest_requests').select('*').eq('partner_id', pm.partner_id).order('created_at', { ascending: false }).limit(60).then(must),
    svc.from('concierge_stats').select('*').eq('partner_id', pm.partner_id).in('month', [month, prev]).then(must),
  ]);
  const ccFor = (m) => { const c = ccs.find((x) => x.month === m) || {}; return { questions: c.questions || 0, requests: c.requests || 0, services: c.services || 0, sales: Number(c.sales || 0), transfers: c.transfers || 0, reviews: c.reviews || 0, direct: c.direct_bookings || 0, directSales: Number(c.direct_sales || 0), bookingLinks: c.booking_links || 0 }; };
  const enroute = bookings.filter((b) => b.status === 'enroute').map((b) => b.id);
  const positions = enroute.length ? must(await svc.from('live_positions').select('booking_id, lat, lon, at').in('booking_id', enroute)) : [];
  const offers = bookings.length ? must(await svc.from('booking_offers').select('*').in('booking_id', bookings.map((b) => b.id))) : [];
  const msgs = bookings.length ? must(await svc.from('booking_messages').select('*').in('booking_id', bookings.filter((b) => !['done', 'refused', 'cancelled'].includes(b.status)).map((b) => b.id)).order('created_at')) : [];
  return {
    partner: { id: p.id, name: p.name, kind: p.kind, siret: p.siret || '', address: p.address || '', billingEmail: p.billing_email || '', monthly: p.monthly_billing,
      publicCode: p.public_code || '', qrEnabled: p.qr_enabled !== false, network: p.network_fallback !== false, account: Boolean(p.account_enabled), guideOn: p.guide_on !== false, guideBlurb: p.guide_blurb || '',
      brand: { color: p.brand_color || '', logo: p.logo_url || '', cover: p.cover_url || '', tagline: p.tagline || '' } },
    report: { ...partnerReport(bookings, reviews, who, month), guide: guideFor(month), concierge: ccFor(month) }, lastReport: { ...partnerReport(bookings, reviews, who, prev), guide: guideFor(prev), concierge: ccFor(prev) }, aiOn,
    concierge: { on: p.concierge_on !== false, info: p.concierge_info || '', services: p.concierge_services || [], website: p.website || '', googleReview: p.google_review_url || '', bookingUrl: p.booking_url || '' },
    requests: requests.map((r) => ({ id: r.id, kind: r.kind, body: r.body, original: r.original && r.original !== r.body ? r.original : '', lang: r.lang || '', room: r.room || '', guest: r.guest_name || '', service: r.service_name || '', price: r.price != null ? Number(r.price) : null, status: r.status, reply: r.reply || '', checkin: r.checkin, checkout: r.checkout, guests: r.guests, contact: r.contact || '', amount: r.amount != null ? Number(r.amount) : null, canReply: Boolean(r.guest_token), at: r.created_at })),
    isAdmin: pm.is_admin, me: uid, today: today(), teamCount: team.length, staffCode: pm.is_admin ? p.staff_code || '' : '',
    staff: team.map((t) => { const x = staffProfiles.find((y) => y.id === t.user_id); return { id: t.user_id, name: x ? `${x.first_name || ''} ${x.last_name || ''}`.trim() || x.email : 'Compte', email: x?.email || '', admin: t.is_admin }; }), inviteCode: p.invite_code || '', invited: links.filter((l) => l.via_invite).length,
    drivers: links.map((l) => ({ ...who(l.driver_id), position: l.position, status: l.status, note: l.pro_note || '' })),
    bookings: bookings.map((b) => {
      const o = offers.filter((x) => x.booking_id === b.id);
      const cur = o.filter((x) => x.status === 'offered');
      return {
        id: b.id, date: parisDate(b.pickup_at), time: parisTime(b.pickup_at), from: b.from_address, to: b.to_address,
        guest: b.guest_name || '', phone: b.guest_phone || '', room: b.room || '', flight: b.flight_number || '', passengers: b.passengers, status: b.status,
        price: b.price_final ?? b.price_estimate ?? null, driver: b.driver_id ? who(b.driver_id) : null,
        payMode: b.pay_mode || 'driver', via: b.booked_via || 'desk', network: Boolean(b.network), rating: reviews.find((r) => r.booking_id === b.id)?.rating || null,
        eta: etaMin(positions.find((x) => x.booking_id === b.id), b),
        waiting: cur.length ? (b.network ? 'les chauffeurs du réseau' : cur.length === 1 ? who(cur[0].driver_id).name : `vos ${cur.length} chauffeurs`) : null, offersLeft: o.filter((x) => x.status === 'waiting').length,
        messages: msgs.filter((m) => m.booking_id === b.id).map((m) => ({ id: m.id, sender: m.sender, body: m.body, at: m.created_at, read: Boolean(m.read_at) })),
      };
    }),
    docs: docs.map((d) => ({ id: d.id, num: d.number, type: d.type, status: d.status === 'paid' ? 'payée' : 'à régler', date: parisDate(d.issued_at), total: Number(d.total_ttc), dueDays: d.due_days, paidAt: d.paid_at ? parisDate(d.paid_at) : null })),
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
        billing_email: clean(a.billingEmail, 120) || null, monthly_billing: a.monthly !== false, kind: KINDS.includes(a.kind) ? a.kind : 'hotel',
        qr_enabled: a.qrEnabled !== false, network_fallback: a.network !== false, account_enabled: Boolean(a.account),
        guide_on: a.guideOn !== false, guide_blurb: clean(a.guideBlurb, 120) || null,
      }).eq('id', P));
      break;
    }
    case 'brand': {
      if (!pm.is_admin) throw new Error('Réservé à l’administrateur');
      const color = /^#[0-9a-fA-F]{6}$/.test(a.color || '') ? a.color : null;
      const upd = { brand_color: color, tagline: clean(a.tagline, 90) || null };
      if (a.removeLogo) upd.logo_url = null;
      if (a.removeCover) upd.cover_url = null;
      must(await svc.from('partners').update(upd).eq('id', P));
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
    case 'staffRemove': {
      if (!pm.is_admin) throw new Error('Réservé à l’administrateur');
      if (a.userId === uid) throw new Error('Tu ne peux pas te retirer toi-même');
      must(await svc.from('partner_members').delete().eq('partner_id', P).eq('user_id', a.userId).eq('is_admin', false));
      // l'ancien lien ne marche plus : la personne retirée ne peut pas revenir avec
      must(await svc.from('partners').update({ staff_code: randomBytes(8).toString('hex').toUpperCase() }).eq('id', P));
      break;
    }
    case 'staffAdmin': {
      if (!pm.is_admin) throw new Error('Réservé à l’administrateur');
      if (a.userId === uid) throw new Error('Action impossible sur ton propre compte');
      must(await svc.from('partner_members').update({ is_admin: Boolean(a.admin) }).eq('partner_id', P).eq('user_id', a.userId));
      break;
    }
    case 'staffNewCode': { // l'ancien lien ne marche plus (ex. un employé est parti)
      if (!pm.is_admin) throw new Error('Réservé à l’administrateur');
      const c = randomBytes(4).toString('hex').toUpperCase();
      must(await svc.from('partners').update({ staff_code: c }).eq('id', P));
      break;
    }
    case 'remove': must(await svc.from('partner_drivers').delete().eq('partner_id', P).eq('driver_id', a.driverId)); break;
    case 'book': { await createPartnerBooking(P, uid, a, 'desk'); break; }
    case 'cancel': {
      const b = must(await svc.from('bookings').select('id, status, driver_id, pickup_at, guest_name').eq('id', a.id).eq('partner_id', P).maybeSingle());
      if (!b || !['pending', 'accepted'].includes(b.status)) throw new Error('Impossible d’annuler cette course');
      must(await svc.from('bookings').update({ status: 'cancelled' }).eq('id', b.id));
      await svc.from('booking_offers').update({ status: 'expired' }).eq('booking_id', b.id).in('status', ['waiting', 'offered']);
      // prévenir le chauffeur (s'il avait pris la course) et le client (s'il suit sa course)
      const at = new Date(b.pickup_at).toLocaleString('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      if (b.driver_id) await notifyUser(b.driver_id, { title: 'Course annulée par l’établissement', body: `${b.guest_name || 'Client'} · ${at}`, url: '/app', tag: `suivi-${b.id}` }).catch(() => {});
      await notifyBooking(b.id, { title: 'Votre course a été annulée', body: `${at} · renseignez-vous auprès de l’établissement`, url: `/suivi/${b.id}`, tag: `suivi-${b.id}` }).catch(() => {});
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

// Réservation d'un établissement : par l'accueil ('desk') ou par le client lui-même via le QR / NFC ('guest').
// Liste de l'établissement dans l'ordre, puis réseau de chauffeurs vérifiés si personne ne répond.
// Minutes avant que le chauffeur soit au point de prise en charge (à vol d'oiseau, majoré, en ville).
export function etaMin(pos, b) {
  if (!pos || !b?.from_lat || Date.now() - Date.parse(pos.at) > 10 * 60e3) return null;
  const R = 6371, r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.from_lat - pos.lat), dLon = r(b.from_lon - pos.lon);
  const km = 2 * R * Math.asin(Math.sqrt(Math.sin(dLat / 2) ** 2 + Math.cos(r(pos.lat)) * Math.cos(r(b.from_lat)) * Math.sin(dLon / 2) ** 2));
  return Math.max(1, Math.round((km * 1.35) / 25 * 60));
}

export async function createPartnerBooking(P, uid, a, via) {
  const svc = serviceClient();
  const p = must(await svc.from('partners').select('*').eq('id', P).single());
  const date = clean(a.date, 10), time = clean(a.time, 5);
  const accepted = must(await svc.from('partner_drivers').select('driver_id, position').eq('partner_id', P).eq('status', 'accepted').order('position'));
  if (!accepted.length && !p.network_fallback) throw new Error(via === 'guest' ? 'Service momentanément indisponible, adressez-vous à l’accueil' : 'Ajoute d’abord un chauffeur (il doit accepter ton invitation)');
  const chosen = via === 'desk' && a.driverId ? accepted.find((x) => x.driver_id === a.driverId) : null;
  if (via === 'desk' && a.driverId && !chosen) throw new Error('Ce chauffeur n’a pas encore accepté');
  const pay = via === 'desk' && p.account_enabled && a.pay === 'account' ? 'account' : 'driver';  // par défaut, le client paie son chauffeur
  const row = {
    partner_id: P, source: 'partner', status: 'pending', booked_by: uid || null, booked_via: via, pay_mode: pay,
    from_address: clean(a.from, 200) || p.address || '', to_address: clean(a.to, 200), guest_name: clean(a.guest, 80) || null, guest_phone: clean(a.phone, 30) || null,
    room: clean(a.room, 20) || null, flight_number: clean(a.flight, 20) || null, passengers: Math.min(8, Math.max(1, Number(a.passengers) || 1)),
    note: clean(a.note, 300) || null, lang: a.lang === 'en' ? 'en' : 'fr',
  };
  if (!row.from_address || !row.to_address || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new Error('Départ, arrivée, jour et heure obligatoires');
  if (via === 'guest' && (!row.guest_name || !row.guest_phone)) throw new Error('Votre nom et votre téléphone sont nécessaires pour que le chauffeur vous joigne');
  row.pickup_at = parisToISO(date, time);
  if (Date.parse(row.pickup_at) < Date.now() - 10 * 60e3) throw new Error('Cette heure est déjà passée');
  // estimation avec les tarifs du 1er chauffeur de la liste (ou du chauffeur choisi)
  const first = chosen || accepted[0];
  const fm = first ? must(await svc.from('company_members').select('slug, company_id').eq('user_id', first.driver_id).limit(1))[0] : null;
  const d = fm ? await driverBySlug(fm.slug) : null;
  const q = d ? await quote(d, { from: row.from_address, to: row.to_address, date, time, fromLat: a.fromLat, fromLon: a.fromLon, toLat: a.toLat, toLon: a.toLon }).catch(() => null) : null;
  if (q) Object.assign(row, { distance_km: q.km, duration_min: q.min, price_estimate: q.price, price_detail: q.detail, from_lat: q.from.lat, from_lon: q.from.lon, to_lat: q.to.lat, to_lon: q.to.lon });
  if (chosen) { row.driver_id = chosen.driver_id; row.company_id = fm.company_id; }
  const b = must(await svc.from('bookings').insert(row).select('*').single());
  if (chosen) await pushNewBooking(b).catch(() => {});
  else {
    if (accepted.length) must(await svc.from('booking_offers').insert(accepted.map((x, k) => ({ booking_id: b.id, driver_id: x.driver_id, position: k + 1, status: 'waiting' }))));
    else {
      const { data: n } = await svc.rpc('offer_network', { b: b.id });
      if (!n) { await svc.from('bookings').update({ status: 'refused' }).eq('id', b.id); throw new Error(via === 'guest' ? 'Aucun chauffeur disponible pour le moment, adressez-vous à l’accueil' : 'Aucun chauffeur disponible pour le moment'); }
    }
    await svc.rpc('advance_offers');
    await pushOffers().catch(() => {});
  }
  if (via === 'guest') {
    const staff = must(await svc.from('partner_members').select('user_id').eq('partner_id', P));
    const when = new Date(b.pickup_at).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
    await Promise.all(staff.map((x) => notifyUser(x.user_id, { title: 'Un client a réservé une voiture', body: `${row.guest_name}${row.room ? ` (${row.room})` : ''} · ${when} · vers ${row.to_address}`, url: '/hotel?tab=rides' }).catch(() => {})));
  }
  return b;
}

// Bilan du mois pour l'établissement : courses, dépenses, réactivité, satisfaction, par chauffeur.
export function partnerReport(bookings, reviews, who, month) {
  const inMonth = bookings.filter((b) => b.pickup_at.slice(0, 7) === month || parisDate(b.pickup_at).slice(0, 7) === month);
  const done = inMonth.filter((b) => b.status === 'done');
  const refused = inMonth.filter((b) => b.status === 'refused');
  const served = inMonth.filter((b) => ['accepted', 'enroute', 'arrived', 'done'].includes(b.status));
  const price = (b) => Number(b.price_final ?? b.price_estimate ?? 0);
  const waits = inMonth.filter((b) => b.accepted_at && b.created_at).map((b) => (Date.parse(b.accepted_at) - Date.parse(b.created_at)) / 60e3).filter((m) => m >= 0 && m < 24 * 60);
  const rv = reviews.filter((r) => inMonth.some((b) => b.id === r.booking_id));
  const byDriver = {};
  for (const b of done) {
    const k = b.driver_id || '-'; const x = (byDriver[k] ||= { id: k, name: k === '-' ? 'Chauffeur' : who(k).name, rides: 0, total: 0, ratings: [] });
    x.rides += 1; x.total += price(b);
    const r = reviews.find((y) => y.booking_id === b.id); if (r) x.ratings.push(r.rating);
  }
  const avg = (a) => (a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length * 10) / 10 : null);
  return {
    month, rides: done.length, asked: inMonth.filter((b) => b.status !== 'cancelled').length,
    servedPct: served.length + refused.length ? Math.round(served.length / (served.length + refused.length) * 100) : null,
    total: Math.round(done.reduce((s, b) => s + price(b), 0)),
    onAccount: Math.round(done.filter((b) => b.pay_mode !== 'driver').reduce((s, b) => s + price(b), 0)),
    byGuests: done.filter((b) => b.booked_via === 'guest').length, network: done.filter((b) => b.network).length,
    avgConfirmMin: waits.length ? Math.round(avg(waits)) : null, rating: avg(rv.map((r) => r.rating)), reviews: rv.length,
    comments: rv.filter((r) => r.comment).slice(-5).map((r) => ({ rating: r.rating, comment: r.comment })),
    drivers: Object.values(byDriver).map((x) => ({ ...x, total: Math.round(x.total), rating: avg(x.ratings), ratings: undefined })).sort((a, b) => b.rides - a.rides),
  };
}
