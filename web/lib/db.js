import crypto from 'crypto';
import { translate } from './ai';
import { serviceClient } from './supa';
import { flag } from './fraud';
import { notifyUser, notifyBooking } from './push';
import { mailAccepted, mailRefused, mailNote, mailInvite } from './mail';
import { pushStatus, pushMessage, pushOffers } from './notify';
import { vehicleSnapshot, vehicleAct } from './vehicle';
import { billingFor } from './billing';
import { verificationOf } from './docs';

// ---------- helpers ----------
const TZ = 'Europe/Paris';
export const clean = (s, max = 120) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, max);
export const num = (v, def = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : def; };
export const today = () => new Date().toLocaleDateString('fr-CA', { timeZone: TZ });
const parisDate = (ts) => new Date(ts).toLocaleDateString('fr-CA', { timeZone: TZ });
const parisTime = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
function tzOffset(d) {
  return new Date(d.toLocaleString('en-US', { timeZone: TZ })) - new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }));
}
export function parisToISO(date, time) {
  const guess = new Date(`${date}T${time}:00Z`);
  return new Date(guess.getTime() - tzOffset(guess)).toISOString();
}
const startOfParisDay = () => parisToISO(today(), '00:00');
const slugify = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'chauffeur';
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

// ---------- the driver's own space (created at first login) ----------
export async function ensureDriver(uid, user) {
  const svc = serviceClient();
  let m = must(await svc.from('company_members').select('*').eq('user_id', uid).eq('active', true).limit(1)).at(0);
  if (m) return m;
  const p = must(await svc.from('profiles').select('*').eq('id', uid).single());
  const meta = user?.user_metadata || {};
  if (p.role === 'client' || (!p.phone && meta.phone)) {
    await svc.from('profiles').update({ role: p.role === 'client' ? 'driver' : p.role, phone: p.phone || clean(meta.phone, 30) || null }).eq('id', uid);
  }
  const base = slugify(p.first_name || (p.email || '').split('@')[0]);
  let slug = base; let i = 2;
  while ((must(await svc.from('company_members').select('slug').eq('slug', slug))).length) slug = `${base}-${i++}`;
  const co = must(await svc.from('companies').insert({ name: `${p.first_name} ${p.last_name}`.trim() || 'Mon entreprise' }).select().single());
  m = must(await svc.from('company_members').insert({ company_id: co.id, user_id: uid, role: 'owner', slug }).select().single());
  await svc.from('rates').upsert({ driver_id: uid });
  const { data: devs } = await svc.from('devices').select('id').eq('driver_id', uid).limit(1);
  if (!devs?.length) await svc.from('devices').insert({ driver_id: uid });
  await svc.from('subscriptions').upsert({ company_id: co.id });
  if (meta.hotel_code) await joinHotel(uid, meta.hotel_code).catch(() => {});
  if (meta.ref_code) await svc.rpc('apply_referral', { cid: co.id, code: clean(meta.ref_code, 12) });
  return m;
}

// Chauffeur invité par un hôtel (lien d'invitation ou code) : relié directement, sans validation.
export async function joinHotel(uid, code) {
  const svc = serviceClient();
  const p = must(await svc.from('partners').select('id, name').eq('invite_code', clean(code, 12).toUpperCase()).maybeSingle());
  if (!p) throw new Error('Code hôtel invalide');
  const n = must(await svc.from('partner_drivers').select('driver_id').eq('partner_id', p.id)).length;
  must(await svc.from('partner_drivers').upsert({ partner_id: p.id, driver_id: uid, position: n + 1, status: 'accepted', via_invite: true }, { onConflict: 'partner_id,driver_id' }));
  // invité par un établissement : essai porté à 30 jours (tant que le paiement n'est pas en place)
  const mem = must(await svc.from('company_members').select('company_id').eq('user_id', uid).eq('role', 'owner').maybeSingle());
  if (mem) {
    const sub = must(await svc.from('subscriptions').select('started_at, trial_ends_at, stripe_subscription').eq('company_id', mem.company_id).maybeSingle());
    if (sub && !sub.stripe_subscription) {
      const end = new Date(Math.max(new Date(sub.trial_ends_at || 0).getTime(), new Date(sub.started_at).getTime() + 30 * 864e5)).toISOString();
      await svc.from('subscriptions').update({ trial_ends_at: end }).eq('company_id', mem.company_id);
    }
  }
  return p;
}

const SOURCE_OUT = { qr: 'qr', nfc: 'nfc', link: 'lien', client_app: 'client', partner: 'hotel', driver: 'chauffeur' };
const docStatus = (d) => (d.type === 'devis'
  ? ({ accepted: 'accepté', refused: 'refusé' }[d.status] || 'envoyé')
  : d.status === 'paid' ? 'payée' : 'à encaisser');

// ---------- snapshot sent to the phone and the car ----------
export async function snapshot({ sb, uid, user }) {
  const m = await ensureDriver(uid, user);
  const reviewsP = reviewsFor(uid, 30).catch(() => ({ avg: 0, count: 0, items: [] }));
  const svcx = serviceClient();
  // tout ce qui ne dépend de rien d'autre part tout de suite, en parallèle : l'appli s'ouvre plus vite
  const advP = svcx.rpc('advance_offers').then(() => pushOffers().catch(() => {}));
  const offersP = advP.then(async () => {
    const offers = must(await svcx.from('booking_offers').select('booking_id, expires_at').eq('driver_id', uid).eq('status', 'offered'));
    return [offers, offers.length ? must(await svcx.from('bookings').select('*').in('id', offers.map((o) => o.booking_id))) : []];
  });
  const linksP = svcx.from('partner_drivers').select('partner_id, status, position').eq('driver_id', uid).then(must).then(async (links) => [links, links.length ? must(await svcx.from('partners').select('id, name, kind, monthly_billing').in('id', links.map((l) => l.partner_id))) : []]);
  const teamP = Promise.all([
    svcx.from('company_members').select('user_id, role, slug, active').eq('company_id', m.company_id).eq('active', true).then(must),
    svcx.from('colleagues').select('*').or(`requester_id.eq.${uid},addressee_id.eq.${uid}`).then(must),
  ]);
  const sixAgo = `${new Date(new Date().setMonth(new Date().getMonth() - 5)).toLocaleDateString('fr-CA', { timeZone: TZ }).slice(0, 7)}-01`;
  const moneyP = Promise.all([
    sb.from('expenses').select('*').eq('driver_id', uid).gte('spent_on', sixAgo).order('spent_on', { ascending: false }).then(must),
    sb.from('quick_rides').select('amount, at').eq('driver_id', uid).gte('at', sixAgo).then(must),
  ]);
  const swapsP = swapsFor(svcx, uid).catch(() => []);
  const clientsP = svcx.from('client_signups').select('name, phone, source, created_at').eq('driver_id', uid).order('created_at', { ascending: false }).limit(300).then((x) => x.data || [], () => []);
  const carP = vehicleSnapshot(uid).catch(() => null);
  const billingP = billingFor(m.company_id).catch(() => null);
  for (const x of [offersP, linksP, teamP, moneyP]) x.catch(() => {}); // évite les rejets orphelins si la lecture principale échoue
  const since = startOfParisDay();
  const [p, co, vehicles, rates, fixed, device, bookings, docs, quick] = await Promise.all([
    sb.from('profiles').select('*').eq('id', uid).single().then(must),
    sb.from('companies').select('*').eq('id', m.company_id).single().then(must),
    sb.from('vehicles').select('*').eq('company_id', m.company_id).or(`driver_id.eq.${uid},driver_id.is.null`).then(must),
    sb.from('rates').select('*').eq('driver_id', uid).maybeSingle().then(must),
    sb.from('fixed_fares').select('*').eq('driver_id', uid).then(must),
    sb.from('devices').select('*').eq('driver_id', uid).limit(1).then(must),
    sb.from('bookings').select('*').eq('driver_id', uid).order('pickup_at', { ascending: false }).limit(300).then(must),
    (m.role === 'owner' ? sb.from('documents').select('*, document_lines(*)').eq('company_id', m.company_id) : sb.from('documents').select('*, document_lines(*)').eq('company_id', m.company_id).eq('driver_id', uid)).order('created_at', { ascending: false }).limit(500).then(must),
    sb.from('quick_rides').select('*').eq('driver_id', uid).gte('at', since).order('at').then(must),
  ]);
  // offres d'hôtels en attente de réponse de ce chauffeur, et ses hôtels partenaires
  const verificationP = verificationOf(uid, co.kind).catch(() => null);
  const [[offers, offerBookings], [links, partners]] = await Promise.all([offersP, linksP]);
  const partnerName = Object.fromEntries(partners.map((x) => [x.id, x.name]));
  const otherP = [...new Set([...bookings, ...offerBookings].map((b) => b.partner_id).filter((id) => id && !partnerName[id]))];
  if (otherP.length) for (const x of must(await svcx.from('partners').select('id, name').in('id', otherP))) partnerName[x.id] = x.name;
  for (const ob of offerBookings) { ob._offer = offers.find((o) => o.booking_id === ob.id); bookings.unshift(ob); }
  const live = bookings.filter((b) => ['pending', 'accepted', 'enroute', 'arrived'].includes(b.status) || (b.done_at && Date.now() - Date.parse(b.done_at) < 864e5)).map((b) => b.id);
  const msgs = live.length ? must(await serviceClient().from('booking_messages').select('*').in('booking_id', live).order('created_at')) : [];
  const msgBy = {};
  for (const x of msgs) (msgBy[x.booking_id] ||= []).push({ id: x.id, sender: x.sender, body: x.sender === 'client' && x.translated ? x.translated : x.body, orig: x.sender === 'client' && x.translated ? x.body : undefined, at: x.created_at, read: Boolean(x.read_at) });
  let dev = device[0];
  if (!dev) dev = must(await serviceClient().from('devices').insert({ driver_id: uid }).select().single());

  const byBooking = {};
  const numById = Object.fromEntries(docs.map((d) => [d.id, d.number]));
  for (const d of docs) if (d.booking_id) (byBooking[d.booking_id] ||= {})[d.type] = d.number;

  const list = bookings.map((b) => mapBooking(b, byBooking, msgBy, partnerName));

  const docsOut = docs.filter((d) => d.type !== 'bon').map((d) => ({
    id: d.id, num: d.number, type: d.type, date: parisDate(d.issued_at), seller: d.seller,
    client: { name: d.buyer?.name || '', address: d.buyer?.address || '', email: d.buyer?.email || '', siret: d.buyer?.siret || '' },
    lines: (d.document_lines || []).sort((a, b) => a.position - b.position || a.id - b.id).map((l) => ({ label: l.label, qty: Number(l.qty), unit: Number(l.unit_price) })),
    vatRate: Number(d.vat_rate), totalHT: Number(d.total_ht), tva: Number(d.total_tva), totalTTC: Number(d.total_ttc),
    serviceDate: d.service_date, dueDays: d.due_days, pro: Boolean(d.buyer?.siret || d.partner_id), note: d.note || '',
    status: docStatus(d), paidAt: d.paid_at ? parisDate(d.paid_at) : null, fromDevis: d.from_devis_id ? numById[d.from_devis_id] || null : null, validDays: 30,
  }));

  const doneToday = list.filter((b) => b.status === 'done' && b.doneAt && b.doneAt >= since && b.price);
  const rides = [...quick.map((r) => ({ at: r.at, amount: Number(r.amount), from: r.source })), ...doneToday.map((b) => ({ at: b.doneAt, amount: Number(b.price), from: 'resa' }))];

  const clients = {};
  for (const b of list) {
    if (b.status === 'refused') continue;
    const k = b.phone || b.name;
    const c = (clients[k] ||= { name: b.name, phone: b.phone, email: b.email, count: 0, last: b.date, routes: {}, spent: 0 });
    c.count += 1; if (b.date > c.last) c.last = b.date;
    if (b.status === 'done' && b.price) c.spent += Number(b.price);
    const r = `${b.from} → ${b.to}`; c.routes[r] = (c.routes[r] || 0) + 1;
  }

  const month = today().slice(0, 7);
  const profile = {
    id: uid, slug: m.slug, carKey: dev.link_code, role: m.role,
    firstName: p.first_name, lastName: p.last_name, phone: p.phone || '', email: p.email || '',
    company: { kind: co.kind || 'vtc', ads: co.ads_number || '', adsCommune: co.ads_commune || '', claimAddress: co.claim_address || '', name: co.name, status: co.legal_status, siret: co.siret || '', address: co.address || '', vat: co.vat_regime, vatNumber: co.vat_number || '' },
    vtcCard: m.pro_card || '', evtc: co.evtc_number || '', insurance: co.insurance || '', networkOk: p.network_ok !== false,
    vehicles: vehicles.map((v) => ({ id: v.id, brand: v.brand || '', model: v.model || '', plate: v.plate || '', color: v.color || '', seats: v.seats, energy: v.energy || '' })),
    rates: {
      pickup: Number(rates?.pickup ?? 0), perKm: Number(rates?.per_km ?? 1.5), minimum: Number(rates?.minimum ?? 12),
      costPerKm: Number(rates?.cost_per_km ?? 0.15), targetHourly: Number(rates?.target_hourly ?? 30), countReturn: Boolean(rates?.count_return),
      notesAlways: Boolean(rates?.notes_always), cancelFee: Number(rates?.cancel_fee ?? 0), nightPct: Number(rates?.surcharges?.night?.pct ?? 0), bookingFee: Number(rates?.surcharges?.booking ?? 0), sundayPct: Number(rates?.surcharges?.sunday_pct ?? 0), appPct: Number(rates?.surcharges?.app_pct ?? 10), fixed: fixed.map((f) => ({ label: f.label, price: Number(f.price) })),
    },
    alerts: { trains: true, flights: true, shows: true, matches: true, reminders: true, offsets: [60, 30, 10], reminderOffsets: [1440, 60, 30, 10], push: true, ...(m.alerts || {}) },
    goal: m.daily_goal, googleReview: m.google_review_url || '', wifiName: m.wifi_name || '', wifiCode: m.wifi_code || '', city: m.city || '',
  };
  // ---- équipe : flotte et collègues ----
  const [fleetRows, colRows] = await teamP;
  const peopleIds = [...new Set([...fleetRows.map((r) => r.user_id), ...colRows.flatMap((c) => [c.requester_id, c.addressee_id])])].filter((x) => x !== uid);
  const people = peopleIds.length ? must(await svcx.from('profiles').select('id, first_name, last_name').in('id', peopleIds)) : [];
  const nameOf = (id) => { const x = people.find((y) => y.id === id); return x ? `${x.first_name} ${x.last_name}`.trim() : 'Chauffeur'; };
  let fleetStats = [];
  if (m.role === 'owner' && fleetRows.length > 1) {
    const others = fleetRows.filter((r) => r.user_id !== uid).map((r) => r.user_id);
    const [qr, bk] = await Promise.all([
      svcx.from('quick_rides').select('driver_id, amount').in('driver_id', others).gte('at', since).then(must),
      svcx.from('bookings').select('driver_id, status, price_final, price_estimate, done_at').in('driver_id', others).in('status', ['accepted', 'enroute', 'arrived', 'done']).gte('pickup_at', since).then(must),
    ]);
    fleetStats = others.map((id) => ({
      id, name: nameOf(id),
      today: qr.filter((r) => r.driver_id === id).reduce((a, r) => a + Number(r.amount), 0) + bk.filter((b) => b.driver_id === id && b.status === 'done').reduce((a, b) => a + Number(b.price_final ?? b.price_estimate ?? 0), 0),
      active: bk.filter((b) => b.driver_id === id && b.status !== 'done').length,
    }));
  }
  const team = {
    role: m.role, companyName: co.name, joinCode: m.role === 'owner' ? co.join_code : null, fleet: fleetStats,
    fleetSize: fleetRows.length,
    colleagues: colRows.map((c) => { const other = c.requester_id === uid ? c.addressee_id : c.requester_id; return { id: other, name: nameOf(other), status: c.status, incoming: c.addressee_id === uid }; }),
  };
  // ---- dépenses et chiffre du mois ----
  const [exp, qrm] = await moneyP;
  const months = [...Array(6)].map((_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return d.toLocaleDateString('fr-CA', { timeZone: TZ }).slice(0, 7); });
  const revenue = months.map((mo) => {
    const invoiced = docsOut.filter((x) => x.type !== 'devis' && x.status === 'payée' && (x.paidAt || x.date).startsWith(mo)).reduce((a, x) => a + (x.type === 'avoir' ? -x.totalTTC : x.totalTTC), 0);
    const directNoDoc = list.filter((b) => b.status === 'done' && !b.noteNum && b.doneAt && parisDate(b.doneAt).startsWith(mo)).reduce((a, b) => a + Number(b.price || 0), 0);
    const quick = qrm.filter((r) => parisDate(r.at).startsWith(mo)).reduce((a, r) => a + Number(r.amount), 0);
    const spent = exp.filter((e) => e.spent_on.startsWith(mo)).reduce((a, e) => a + Number(e.amount), 0);
    return { month: mo, invoiced, directNoDoc, quick, total: invoiced + directNoDoc + quick, spent };
  });
  const [car, billing, verification, swaps] = await Promise.all([carP, billingP, verificationP, swapsP]);
  return {
    team, revenue, car, billing, verification, swaps,
    expenses: exp.map((e) => ({ id: e.id, date: e.spent_on, category: e.category, amount: Number(e.amount), note: e.note || '' })),
    partners: partners.map((x) => ({ ...x, status: links.find((l) => l.partner_id === x.id)?.status,
      toBill: list.filter((b) => b.partner?.id === x.id && b.status === 'done' && b.payMode !== 'driver' && !b.invoiced).reduce((t, b) => t + Number(b.price || 0), 0) })),
    profile, persistent: true, today: today(), reviews: await reviewsP, clients: await clientsP,
    complete: Boolean(p.first_name && p.last_name && co.siret && m.pro_card && vehicles.length),
    day: { total: rides.reduce((s, r) => s + r.amount, 0), count: rides.length, rides },
    bookings: list,
    docs: docsOut,
    stats: { monthInvoiced: docsOut.filter((x) => x.type !== 'devis' && x.date.startsWith(month)).reduce((s, x) => s + (x.type === 'avoir' ? -x.totalTTC : x.totalTTC), 0) },
    clients: Object.values(clients).map((c) => ({ ...c, route: Object.entries(c.routes).sort((a, b) => b[1] - a[1])[0]?.[0] || '' })).sort((a, b) => b.count - a.count),
  };
}


// Version légère pour l'actualisation toutes les 10 s : seulement les courses en cours et la journée.
// Le reste (factures, clients, véhicule, abonnement…) est rechargé à l'ouverture et toutes les minutes.
export async function liveSnapshot({ sb, uid, user }) {
  const svcx = serviceClient();
  // en parallèle : chaque aller-retour en moins, c'est l'appli qui répond plus vite
  await Promise.all([ensureDriver(uid, user), svcx.rpc('advance_offers')]);
  pushOffers().catch(() => {});
  const since = startOfParisDay();
  const [bookings, quick, offers] = await Promise.all([
    sb.from('bookings').select('*').eq('driver_id', uid).or(`status.in.(pending,accepted,enroute,arrived),done_at.gte.${new Date(Date.now() - 864e5).toISOString()}`).order('pickup_at', { ascending: false }).limit(100).then(must),
    sb.from('quick_rides').select('*').eq('driver_id', uid).gte('at', since).order('at').then(must),
    svcx.from('booking_offers').select('booking_id, expires_at').eq('driver_id', uid).eq('status', 'offered').then(must),
  ]);
  const offerBookings = offers.length ? must(await svcx.from('bookings').select('*').in('id', offers.map((o) => o.booking_id))) : [];
  for (const ob of offerBookings) { ob._offer = offers.find((o) => o.booking_id === ob.id); bookings.unshift(ob); }
  const ids = bookings.map((b) => b.id);
  const pids = [...new Set(bookings.map((b) => b.partner_id).filter(Boolean))];
  const [msgs, docs, partners, swaps] = await Promise.all([
    ids.length ? svcx.from('booking_messages').select('*').in('booking_id', ids).order('created_at').then(must) : [],
    ids.length ? svcx.from('documents').select('id, number, type, booking_id').in('booking_id', ids).then(must) : [],
    pids.length ? svcx.from('partners').select('id, name').in('id', pids).then(must) : [],
    swapsFor(svcx, uid).catch(() => []),
  ]);
  const msgBy = {};
  for (const x of msgs) (msgBy[x.booking_id] ||= []).push({ id: x.id, sender: x.sender, body: x.sender === 'client' && x.translated ? x.translated : x.body, orig: x.sender === 'client' && x.translated ? x.body : undefined, at: x.created_at, read: Boolean(x.read_at) });
  const byBooking = {};
  for (const d of docs) (byBooking[d.booking_id] ||= {})[d.type] = d.number;
  const partnerName = Object.fromEntries(partners.map((x) => [x.id, x.name]));
  const list = bookings.map((b) => mapBooking(b, byBooking, msgBy, partnerName));
  const doneToday = list.filter((b) => b.status === 'done' && b.doneAt && b.doneAt >= since && b.price);
  const rides = [...quick.map((r) => ({ at: r.at, amount: Number(r.amount), from: r.source })), ...doneToday.map((b) => ({ at: b.doneAt, amount: Number(b.price), from: 'resa' }))];
  return { light: true, today: today(), bookings: list, swaps, day: { total: rides.reduce((a, r) => a + r.amount, 0), count: rides.length, rides } };
}

// Bourse : courses que mes collègues proposent (je peux les prendre) et celles que je propose
async function swapsFor(svc, uid) {
  const mates = await colleaguesOf(svc, uid);
  const rows = must(await svc.from('ride_swaps').select('booking_id, from_driver, created_at').is('taken_by', null).in('from_driver', [uid, ...mates]));
  if (!rows.length) return [];
  const bk = must(await svc.from('bookings').select('id, pickup_at, from_address, to_address, price_estimate, price_final, status, passengers, driver_id').in('id', rows.map((r) => r.booking_id)));
  const names = Object.fromEntries(must(await svc.from('profiles').select('id, first_name').in('id', [...new Set(rows.map((r) => r.from_driver))])).map((p) => [p.id, p.first_name]));
  return rows.map((r) => {
    const b = bk.find((x) => x.id === r.booking_id);
    if (!b || !['pending', 'accepted'].includes(b.status) || b.driver_id !== r.from_driver) return null;
    return { id: b.id, mine: r.from_driver === uid, from: names[r.from_driver] || 'Un collègue', date: parisDate(b.pickup_at), time: parisTime(b.pickup_at),
      pickup: b.from_address, dropoff: b.to_address, price: b.price_final ?? b.price_estimate, passengers: b.passengers };
  }).filter(Boolean).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// Facture d'un établissement : il est prévenu quand elle arrive et quand le chauffeur la marque réglée
async function notifyPartnerDoc(docId, kind) {
  const svc = serviceClient();
  const d = must(await svc.from('documents').select('number, total_ttc, partner_id').eq('id', docId).single());
  if (!d.partner_id) return;
  const staff = must(await svc.from('partner_members').select('user_id').eq('partner_id', d.partner_id));
  const msg = kind === 'paid' ? { title: `Facture ${d.number} réglée`, body: `Le chauffeur a bien reçu votre paiement de ${d.total_ttc} €.` }
    : { title: `Nouvelle facture ${d.number}`, body: `${d.total_ttc} € · retrouvez-la dans votre espace, onglet Bilan.` };
  await Promise.all(staff.map((x) => notifyUser(x.user_id, { ...msg, url: '/hotel?tab=report' }).catch(() => {})));
}

// Collègues acceptés d'un chauffeur
async function colleaguesOf(svc, uid) {
  const rows = must(await svc.from('colleagues').select('requester_id, addressee_id').or(`requester_id.eq.${uid},addressee_id.eq.${uid}`).eq('status', 'accepted'));
  return rows.map((c) => (c.requester_id === uid ? c.addressee_id : c.requester_id));
}
async function isColleague(svc, a, b) { return (await colleaguesOf(svc, a)).includes(b); }

// Passe une course d'un chauffeur à un autre (pas encore commencée) : bon de commande au nouveau, tout le monde prévenu.
async function handOver(svc, b, from, to, how) {
  if (!['pending', 'accepted'].includes(b.status)) throw new Error('On ne peut plus confier une course déjà commencée');
  if (from === to) throw new Error('Choisis un autre chauffeur');
  const tm = must(await svc.from('company_members').select('company_id').eq('user_id', to).eq('active', true).limit(1))[0];
  if (!tm) throw new Error('Ce chauffeur n’a plus de compte actif');
  const [fp, tp] = await Promise.all([from, to].map(async (id) => must(await svc.from('profiles').select('first_name').eq('id', id).single())));
  if (b.status === 'accepted') {
    // course déjà confirmée : le nouveau chauffeur reçoit son propre bon de commande (obligatoire pour lui)
    must(await svc.from('bookings').update({ driver_id: to, company_id: tm.company_id, status: 'pending' }).eq('id', b.id));
    must(await svc.from('bookings').update({ status: 'accepted' }).eq('id', b.id));
  } else must(await svc.from('bookings').update({ driver_id: to, company_id: tm.company_id }).eq('id', b.id));
  const at = new Date(b.pickup_at).toLocaleString('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  if (how === 'pris') await notifyUser(from, { title: `${tp.first_name} a pris ta course`, body: `${at} · ${b.from_address} → ${b.to_address}`, url: '/app', tag: `suivi-${b.id}` }).catch(() => {});
  else await notifyUser(to, { title: `${fp.first_name} te confie une course`, body: `${at} · ${b.from_address} → ${b.to_address}`, url: '/app', tag: `suivi-${b.id}` }).catch(() => {});
  await svc.from('booking_events').insert({ booking_id: b.id, type: 'transferred', by_user: from, data: { from, to } });
  await svc.from('booking_messages').insert({ booking_id: b.id, sender: 'system', body: `Votre course est assurée par ${tp.first_name}, chauffeur de confiance.` });
}

function mapBooking(b, byBooking, msgBy, partnerName) {
  return {
    id: b.id, date: parisDate(b.pickup_at), time: parisTime(b.pickup_at),
    // course proposée mais pas encore acceptée : coordonnées du client masquées (protège le client et évite le démarchage)
    change: b.change_request ? { stops: (b.change_request.stops || []).map((x) => ({ text: x.text })), price: b.change_request.price, was: b.change_request.was, km: b.change_request.km } : null,
    from: b.from_address, to: b.to_address, stops: (b.stops || []).map((x) => ({ text: x.text, lat: x.lat ?? null, lon: x.lon ?? null })), name: b._offer ? (b.guest_name || 'Client').split(' ')[0] : b.guest_name || 'Client', phone: b._offer ? '' : b.guest_phone || '', email: b._offer ? '' : b.guest_email || '',
    passengers: b.passengers, flight: b.flight_number || '', note: b.note || '', weekly: b.weekly || Boolean(b.recurrence_id),
    lang: b.lang, source: SOURCE_OUT[b.source] || b.source, status: b.status === 'no_show' ? 'cancelled' : b.status,
    price: b.price_final ?? b.price_estimate ?? null, payment: b.payment_method,
    bon: byBooking[b.id]?.bon ? { num: byBooking[b.id].bon } : null,
    noteNum: byBooking[b.id]?.note || byBooking[b.id]?.facture || null,
    createdAt: b.created_at, answeredAt: b.accepted_at, doneAt: b.done_at,
    km: b.distance_km != null ? Number(b.distance_km) : null, min: b.duration_min, estimate: b.price_estimate != null ? Number(b.price_estimate) : null,
    detail: b.price_detail || null, fromLat: b.from_lat, fromLon: b.from_lon,
    partner: b.partner_id ? { id: b.partner_id, name: partnerName[b.partner_id] || 'Hôtel' } : null, room: b.room || '',
    offer: b._offer ? { expiresAt: b._offer.expires_at } : null, payMode: b.pay_mode || 'driver', payWish: b.pay_wish || null, network: Boolean(b.network), byGuest: b.booked_via === 'guest', invoiced: Boolean(b.invoiced_in),
    messages: msgBy[b.id] || [], unread: (msgBy[b.id] || []).filter((x) => x.sender === 'client' && !x.read).length,
  };
}

// ---------- actions ----------
const PAY = ['cash', 'card', 'transfer', 'other'];

async function newDocument(sb, uid, m, type, input) {
  const co = must(await sb.from('companies').select('vat_regime').eq('id', m.company_id).single());
  const vatRate = co.vat_regime === 'assujetti' ? 10 : 0;
  const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 30)
    .map((l) => ({ label: clean(l.label, 200), qty: Math.max(0, num(l.qty, 1)), unit: Math.max(0, num(l.unit, 0)) }))
    .filter((l) => l.label && l.qty > 0);
  if (!lines.length) throw new Error('Ajoute au moins une ligne');
  const r2 = (x) => Math.round(x * 100) / 100;
  const ht = r2(lines.reduce((s, l) => s + l.qty * l.unit, 0));
  const tva = r2(ht * vatRate / 100);
  const buyer = { name: clean(input.client?.name, 100), address: clean(input.client?.address, 200), email: clean(input.client?.email, 120), siret: clean(input.client?.siret, 20) };
  if (!buyer.name) throw new Error('Nom du client obligatoire');
  const number = must(await sb.rpc('next_doc_number', { c: m.company_id, t: type }));
  const seller = must(await sb.rpc('seller_snapshot', { c: m.company_id, d: uid }));
  const doc = must(await sb.from('documents').insert({
    company_id: m.company_id, driver_id: uid, type, number, status: 'issued', seller, buyer,
    service_date: clean(input.serviceDate, 10) || today(), booking_id: input.bookingId || null,
    vat_rate: vatRate, total_ht: ht, total_tva: tva, total_ttc: r2(ht + tva),
    due_days: Math.min(60, Math.max(0, Number(input.dueDays ?? 0))), note: clean(input.note, 300) || null,
    from_devis_id: input.fromDevisId || null,
  }).select('id').single());
  must(await sb.from('document_lines').insert(lines.map((l, i) => ({ document_id: doc.id, position: i, label: l.label, qty: l.qty, unit_price: l.unit }))));
  return doc.id;
}

export async function act(ctx, a) {
  const { sb, uid } = ctx;
  const m = await ensureDriver(uid, ctx.user);
  const booking = async () => {
    const b = must(await serviceClient().from('bookings').select('*').eq('id', a.id).eq('driver_id', uid).maybeSingle());
    if (!b) throw new Error('Réservation introuvable');
    return b;
  };
  const setStatus = async (id, patch) => { must(await sb.from('bookings').update(patch).eq('id', id).eq('driver_id', uid)); if (patch.status) await pushStatus(id, patch.status).catch(() => {}); };
  const pos = async (id) => {
    // position impossible (plus de 250 km/h entre deux points) : GPS truqué
    if (a.lat && a.lon) {
      const { data: prev } = await serviceClient().from('live_positions').select('lat, lon, at').eq('booking_id', id).maybeSingle();
      if (prev) {
        const R = 6371, rad = (x) => (x * Math.PI) / 180;
        const h = Math.sin(rad(num(a.lat) - prev.lat) / 2) ** 2 + Math.cos(rad(prev.lat)) * Math.cos(rad(num(a.lat))) * Math.sin(rad(num(a.lon) - prev.lon) / 2) ** 2;
        const km = 2 * R * Math.asin(Math.sqrt(h)), hours = Math.max(1 / 3600, (Date.now() - Date.parse(prev.at)) / 36e5);
        if (km > 1 && km / hours > 250) await flag('gps-jump', { userId: uid, bookingId: id, detail: `${km.toFixed(1)} km en ${Math.round(hours * 3600)} s` });
      }
    }
    if (a.lat && a.lon) must(await sb.from('live_positions').upsert({ booking_id: id, lat: num(a.lat), lon: num(a.lon), at: new Date().toISOString() }));
  };

  if (await vehicleAct(uid, a)) return;
  // mois offert terminé sans paiement : plus de nouvelles courses acceptées (les courses en cours continuent)
  if (['accept', 'offer'].includes(a.action) && (a.action !== 'offer' || a.accept)) {
    const bill = await billingFor(m.company_id).catch(() => null);
    if (bill?.locked) throw new Error('Ton essai gratuit est terminé : ajoute ton moyen de paiement (Moi, puis Abonnement) pour accepter des courses.');
  }
  switch (a.action) {
    case 'joinHotel': await joinHotel(uid, a.code); break;
    case 'referral': {
      if (m.role !== 'owner') throw new Error('Seul le patron du compte peut saisir un code');
      const ok = must(await serviceClient().rpc('apply_referral', { cid: m.company_id, code: clean(a.code, 12) }));
      if (!ok) throw new Error('Code invalide, ou un parrain est déjà enregistré');
      break;
    }
    case 'accept': {
      const b = await booking();
      if (b.status !== 'pending') throw new Error('Déjà traitée');
      const patch = { status: 'accepted' };
      if (a.price !== undefined && a.price !== '') patch.price_estimate = Math.max(0, num(a.price));
      // protection des clients : prix relevé de plus de 50 % au moment d'accepter
      if (patch.price_estimate && b.price_estimate && patch.price_estimate > Number(b.price_estimate) * 1.5) await flag('price-hike', { userId: uid, bookingId: b.id, detail: `${b.price_estimate} € → ${patch.price_estimate} € à l’acceptation` });
      await setStatus(b.id, patch); // le bon de commande est créé par la base
      await mailAccepted(b.id).catch(() => {});
      break;
    }
    case 'refuse': {
      const b = await booking();
      if (b.partner_id && b.status === 'pending') {
        // course d'un établissement : le client ne reste pas sans voiture, elle passe aux autres chauffeurs puis au réseau
        const svc = serviceClient();
        const others = must(await svc.from('partner_drivers').select('driver_id').eq('partner_id', b.partner_id).eq('status', 'accepted').neq('driver_id', uid).order('position'));
        const done = new Set(must(await svc.from('booking_offers').select('driver_id').eq('booking_id', b.id)).map((x) => x.driver_id));
        must(await svc.from('bookings').update({ driver_id: null, company_id: null }).eq('id', b.id));
        await svc.from('booking_offers').upsert({ booking_id: b.id, driver_id: uid, position: 0, status: 'declined' }, { onConflict: 'booking_id,driver_id' });
        const fresh = others.filter((x) => !done.has(x.driver_id));
        if (fresh.length) must(await svc.from('booking_offers').insert(fresh.map((x, k) => ({ booking_id: b.id, driver_id: x.driver_id, position: 100 + k, status: 'waiting' }))));
        await svc.rpc('advance_offers');   // personne d'autre : réseau de secours si l'établissement l'a activé, sinon « indisponible » await pushOffers().catch(() => {});
        break;
      }
      const reason = clean(a.reason, 200) || null;
      await setStatus(b.id, { status: 'refused', refuse_reason: reason });
      await mailRefused(b.id).catch(() => {});
      break;
    }
    case 'cancel': {
      // annulation par le chauffeur d'une course déjà acceptée : motif obligatoire, le client est prévenu (notif + e-mail)
      const b = await booking();
      if (!['accepted', 'enroute'].includes(b.status)) throw new Error('Seule une course acceptée et pas encore commencée peut être annulée');
      const reason = clean(a.reason, 200);
      if (!reason) throw new Error('Indiquez le motif de l’annulation');
      await setStatus(b.id, { status: 'cancelled', refuse_reason: reason });
      await serviceClient().from('ride_swaps').delete().eq('booking_id', b.id);
      await mailRefused(b.id, true).catch(() => {});
      break;
    }
    case 'enroute': { const b = await booking(); await setStatus(b.id, { status: 'enroute' }); await pos(b.id); break; }
    case 'position': { const b = await booking(); if (b.status === 'enroute') await pos(b.id); break; }
    case 'arrived': { const b = await booking(); await setStatus(b.id, { status: 'arrived' }); break; }
    case 'done': {
      const b = await booking();
      const price = a.price !== undefined && a.price !== '' ? Math.max(0, num(a.price)) : (b.price_final ?? b.price_estimate);
      if (price && b.price_estimate && Number(price) > Number(b.price_estimate) * 1.5) await flag('price-hike', { userId: uid, bookingId: b.id, detail: `${b.price_estimate} € annoncé → ${price} € facturé` });
      await setStatus(b.id, { status: 'done', price_final: price, payment_method: PAY.includes(a.payment) ? a.payment : b.payment_method });
      await mailNote(b.id).catch(() => {});
      break; // la note client est créée par la base (dès 25 €, ou toujours si le chauffeur l'a choisi)
    }
    case 'expense': {
      const amount = Math.round(num(a.amount) * 100) / 100;
      if (!(amount > 0 && amount < 100000)) throw new Error('Montant invalide');
      const cats = ['carburant', 'recharge', 'peage', 'parking', 'entretien', 'lavage', 'assurance', 'telephone', 'autre'];
      must(await sb.from('expenses').insert({ company_id: m.company_id, driver_id: uid, amount, category: cats.includes(a.category) ? a.category : 'autre',
        spent_on: /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : today(), note: clean(a.note, 160) || null }));
      break;
    }
    case 'expenseDelete': must(await sb.from('expenses').delete().eq('id', a.expenseId).eq('driver_id', uid)); break;
    case 'fleetCode': {
      if (m.role !== 'owner') throw new Error('Réservé au patron');
      must(await serviceClient().from('companies').update({ join_code: crypto.randomBytes(3).toString('hex').toUpperCase() }).eq('id', m.company_id)); break;
    }
    case 'inviteDriver': {
      // le patron crée le compte d'un chauffeur, déjà relié à sa flotte ; le chauffeur choisit son mot de passe par e-mail
      if (m.role !== 'owner') throw new Error('Réservé au patron');
      const email = clean(a.email, 120).toLowerCase();
      const first = clean(a.firstName, 40), last = clean(a.lastName, 40), phone = clean(a.phone, 30);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !first) throw new Error('Prénom et e-mail du chauffeur obligatoires');
      const svc = serviceClient();
      const { data: gl, error: ge } = await svc.auth.admin.generateLink({ type: 'invite', email, options: { data: { first_name: first, last_name: last, phone, invited_by: uid } } });
      if (ge) throw new Error(/already|registered|exists/i.test(ge.message) ? 'Ce chauffeur a déjà un compte : donne-lui plutôt le code de flotte (Moi → Mon équipe).' : 'Impossible de créer le compte, réessaie.');
      const nid = gl.user.id;
      await svc.from('profiles').upsert({ id: nid, email, first_name: first, last_name: last || null, phone: phone || null, role: 'driver' });
      const base = slugify(first); let slug = base; let i = 2;
      while ((must(await svc.from('company_members').select('slug').eq('slug', slug))).length) slug = `${base}-${i++}`;
      must(await svc.from('company_members').insert({ company_id: m.company_id, user_id: nid, role: 'driver', slug, active: true }));
      await svc.from('rates').upsert({ driver_id: nid });
      await svc.from('devices').insert({ driver_id: nid }).then(() => {}, () => {});
      const co = must(await svc.from('companies').select('name').eq('id', m.company_id).single());
      const link = `${process.env.SITE_URL || 'https://app.hmzdrive.com'}/connexion/nouveau?token_hash=${gl.properties.hashed_token}&type=invite`;
      await mailInvite({ to: email, firstName: first, company: co.name, link }).catch(() => {});
      return { invited: { email, slug, link } };
    }
    case 'joinFleet': {
      const svc = serviceClient();
      const co = must(await svc.from('companies').select('id, name').eq('join_code', clean(a.code, 12).toUpperCase()).maybeSingle());
      if (!co) throw new Error('Code de flotte invalide');
      if (co.id === m.company_id) throw new Error('Tu fais déjà partie de cette flotte');
      const mine = must(await svc.from('company_members').select('user_id').eq('company_id', m.company_id).eq('active', true));
      if (m.role === 'owner' && mine.length > 1) throw new Error('Tu as déjà des chauffeurs dans ta flotte');
      must(await svc.from('company_members').update({ active: false, slug: null }).eq('company_id', m.company_id).eq('user_id', uid));
      must(await svc.from('company_members').upsert({ company_id: co.id, user_id: uid, role: 'driver', slug: m.slug, pro_card: m.pro_card, google_review_url: m.google_review_url, wifi_name: m.wifi_name, wifi_code: m.wifi_code, daily_goal: m.daily_goal, city: m.city, active: true }));
      must(await svc.from('vehicles').update({ company_id: co.id }).eq('driver_id', uid));
      break;
    }
    case 'colleague': {
      const svc = serviceClient();
      if (a.accept !== undefined) {
        if (a.accept) must(await svc.from('colleagues').update({ status: 'accepted' }).eq('requester_id', a.userId).eq('addressee_id', uid));
        else must(await svc.from('colleagues').delete().or(`and(requester_id.eq.${a.userId},addressee_id.eq.${uid}),and(requester_id.eq.${uid},addressee_id.eq.${a.userId})`));
        break;
      }
      const slug = clean(String(a.code || '').split('/r/').pop().split('?')[0], 40).toLowerCase();
      const d = await driverBySlug(slug);
      if (!d || d.member.user_id === uid) throw new Error('Collègue introuvable : colle son lien de réservation');
      must(await svc.from('colleagues').upsert({ requester_id: uid, addressee_id: d.member.user_id, status: 'pending' }, { onConflict: 'requester_id,addressee_id', ignoreDuplicates: true }));
      break;
    }
    case 'transfer': {
      const svc = serviceClient();
      const b = must(await svc.from('bookings').select('*').eq('id', a.id).maybeSingle());
      const mineOrFleet = b && (b.driver_id === uid || (m.role === 'owner' && b.company_id === m.company_id));
      if (!mineOrFleet) throw new Error('Réservation introuvable');
      const to = a.toDriverId;
      const sameFleet = must(await svc.from('company_members').select('company_id').eq('user_id', to).eq('company_id', m.company_id).eq('active', true)).length > 0;
      if (!sameFleet && !(await isColleague(svc, uid, to))) throw new Error('Ce chauffeur n’est ni dans ta flotte ni dans tes collègues');
      await handOver(svc, b, uid, to, 'confie');
      await svc.from('ride_swaps').delete().eq('booking_id', b.id);
      break;
    }
    // Bourse : la course est proposée à tous mes collègues, le premier qui la prend l'a.
    case 'swap': {
      const svc = serviceClient();
      const b = must(await svc.from('bookings').select('*').eq('id', a.id).eq('driver_id', uid).maybeSingle());
      if (!b || !['pending', 'accepted'].includes(b.status)) throw new Error('On ne peut proposer qu’une course pas encore commencée');
      const mates = (await colleaguesOf(svc, uid));
      if (!mates.length) throw new Error('Ajoute d’abord des collègues (Moi → Mes collègues)');
      must(await svc.from('ride_swaps').upsert({ booking_id: b.id, from_driver: uid, taken_by: null, created_at: new Date().toISOString() }, { onConflict: 'booking_id' }));
      const me = must(await svc.from('profiles').select('first_name').eq('id', uid).single());
      const at = new Date(b.pickup_at).toLocaleString('fr-FR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      await Promise.all(mates.map((x) => notifyUser(x, { title: `${me.first_name} propose une course`, body: `${at} · ${b.from_address} → ${b.to_address}${b.price_estimate ? ` · ${b.price_estimate} €` : ''}`, url: '/app', tag: `swap-${b.id}` }).catch(() => {})));
      break;
    }
    case 'swapCancel': must(await serviceClient().from('ride_swaps').delete().eq('booking_id', a.id).eq('from_driver', uid)); break;
    case 'swapTake': {
      const svc = serviceClient();
      const sw = must(await svc.from('ride_swaps').select('*').eq('booking_id', a.id).is('taken_by', null).maybeSingle());
      if (!sw || !(await isColleague(svc, uid, sw.from_driver))) throw new Error('Course déjà prise ou retirée');
      const b = must(await svc.from('bookings').select('*').eq('id', a.id).eq('driver_id', sw.from_driver).maybeSingle());
      if (!b || !['pending', 'accepted'].includes(b.status)) { await svc.from('ride_swaps').delete().eq('booking_id', a.id); throw new Error('Course déjà prise ou retirée'); }
      // le premier qui clique l'a : la ligne n'est prise qu'une fois
      const won = must(await svc.from('ride_swaps').update({ taken_by: uid }).eq('booking_id', a.id).is('taken_by', null).select('booking_id'));
      if (!won.length) throw new Error('Un collègue a été plus rapide');
      await handOver(svc, b, sw.from_driver, uid, 'pris');
      await svc.from('ride_swaps').delete().eq('booking_id', a.id);
      break;
    }
    case 'change': {
      const b = await booking();
      const c = b.change_request;
      if (!c) throw new Error('Plus de demande en attente');
      const names = (c.stops || []).map((x) => x.text).join(' · ') || 'aucun arrêt';
      if (a.accept) {
        must(await sb.from('bookings').update({ stops: c.stops || [], distance_km: c.km, duration_min: c.min, price_estimate: c.price, price_detail: c.detail || b.price_detail, change_request: null }).eq('id', b.id).eq('driver_id', uid));
        await serviceClient().from('booking_messages').insert({ booking_id: b.id, sender: 'system', body: `Changement accepté : ${names}. Nouveau prix : ${c.price} €.` });
        await notifyBooking(b.id, { title: 'Arrêt accepté', body: `${names} · nouveau prix ${c.price} €, à régler à bord.`, url: `/suivi/${b.id}`, tag: `suivi-${b.id}` }).catch(() => {});
      } else {
        must(await sb.from('bookings').update({ change_request: null }).eq('id', b.id).eq('driver_id', uid));
        await serviceClient().from('booking_messages').insert({ booking_id: b.id, sender: 'system', body: 'Changement refusé par le chauffeur : le trajet prévu reste le même.' });
        await notifyBooking(b.id, { title: 'Arrêt refusé', body: 'Votre chauffeur ne peut pas ajouter cet arrêt : le trajet prévu reste le même. Écrivez-lui pour en parler.', url: `/suivi/${b.id}`, tag: `suivi-${b.id}` }).catch(() => {});
      }
      break;
    }
    case 'offer': {
      const svc = serviceClient();
      const o = must(await svc.from('booking_offers').select('*').eq('booking_id', a.id).eq('driver_id', uid).eq('status', 'offered').maybeSingle());
      if (!o) throw new Error('Offre expirée ou déjà prise');
      must(await svc.from('booking_offers').update({ status: a.accept ? 'accepted' : 'declined' }).eq('booking_id', a.id).eq('driver_id', uid));
      if (!a.accept) { await svc.rpc('advance_offers'); await pushOffers().catch(() => {}); }
      else await pushStatus(a.id, 'accepted').catch(() => {});
      break;
    }
    case 'partner': {
      const svc = serviceClient();
      if (a.accept) must(await svc.from('partner_drivers').update({ status: 'accepted' }).eq('partner_id', a.partnerId).eq('driver_id', uid));
      else must(await svc.from('partner_drivers').delete().eq('partner_id', a.partnerId).eq('driver_id', uid));
      break;
    }
    case 'billPartner': {
      const month = /^\d{4}-\d{2}$/.test(a.month || '') ? `${a.month}-01` : `${today().slice(0, 7)}-01`;
      if (ctx.car) throw new Error('À faire depuis le téléphone');
      const doc = must(await sb.rpc('bill_partner_month', { p: a.partnerId, month }));
      await notifyPartnerDoc(doc, 'new').catch(() => {});
      break;
    }
    case 'message': {
      const b = await booking();
      const body = clean(a.body, 1000);
      if (!body) throw new Error('Message vide');
      // client étranger : il reçoit le message traduit dans sa langue
      const { data: bl } = await serviceClient().from('bookings').select('client_lang').eq('id', b.id).maybeSingle();
      const translated = bl?.client_lang && bl.client_lang !== 'fr' ? await translate(body, bl.client_lang).catch(() => null) : null;
      must(await serviceClient().from('booking_messages').insert({ booking_id: b.id, sender: 'driver', body, translated, quick: Boolean(a.quick) }));
      await pushMessage(b.id, 'driver', translated || body).catch(() => {});
      break;
    }
    case 'read': {
      const b = await booking();
      must(await serviceClient().from('booking_messages').update({ read_at: new Date().toISOString() }).eq('booking_id', b.id).eq('sender', 'client').is('read_at', null));
      break;
    }
    case 'ride': {
      const amount = Math.round(num(a.amount));
      if (!(amount > 0 && amount < 5000)) throw new Error('Montant invalide');
      must(await sb.from('quick_rides').insert({ driver_id: uid, amount, source: a.from === 'car' ? 'car' : 'phone' })); break;
    }
    case 'undo': {
      const last = must(await sb.from('quick_rides').select('id').eq('driver_id', uid).gte('at', startOfParisDay()).order('at', { ascending: false }).limit(1))[0];
      if (last) must(await sb.from('quick_rides').delete().eq('id', last.id));
      break;
    }
    case 'profile': {
      const p = a.profile || {};
      const svc = serviceClient(); // écritures limitées à ce chauffeur et à son entreprise
      // anti-fraude : une identité (SIRET, registre VTC, carte pro, téléphone) ne sert qu'à un seul compte
      const idNow = { siret: m.role === 'owner' && p.company ? clean(p.company.siret, 20).replace(/\s/g, '') : null, evtc: m.role === 'owner' && p.company ? clean(p.evtc, 40) : null, card: clean(p.vtcCard, 40), phone: clean(p.phone, 30) };
      const { data: clash } = await svc.rpc('identity_conflict', { u: uid, c: m.company_id, siret: idNow.siret, evtc: idNow.evtc, card: idNow.card, phone: idNow.phone });
      if (clash) {
        await flag('identity-clash', { userId: uid, detail: clash });
        throw new Error({ siret: 'Ce SIRET est déjà utilisé par un autre compte.', evtc: 'Ce numéro de registre VTC est déjà utilisé par un autre compte.', card: 'Cette carte professionnelle est déjà utilisée par un autre compte.', phone: 'Ce numéro de téléphone est déjà utilisé par un autre compte.' }[clash] + ' Un seul compte par chauffeur : contacte le support si c’est une erreur.');
      }
      // changer son identité après vérification oblige à repasser la vérification
      {
        const [{ data: pr0 }, { data: co0 }] = await Promise.all([
          svc.from('profiles').select('first_name, last_name').eq('id', uid).maybeSingle(),
          svc.from('companies').select('siret, evtc_number').eq('id', m.company_id).maybeSingle(),
        ]);
        const norm = (x) => String(x || '').replace(/\s/g, '').toUpperCase();
        // compléter un champ vide n'est pas un changement d'identité ; modifier une valeur déjà vérifiée, si
        const diff = (old, now) => Boolean(norm(old)) && norm(old) !== norm(now);
        const changed = diff(pr0?.first_name, clean(p.firstName, 40)) || diff(pr0?.last_name, clean(p.lastName, 40)) || diff(m.pro_card, idNow.card)
          || (idNow.siret !== null && diff(co0?.siret, idNow.siret)) || (idNow.evtc !== null && diff(co0?.evtc_number, idNow.evtc));
        if (changed) {
          const { data: was } = await svc.from('driver_verification').update({ status: 'pending', note: 'Identité modifiée : vérification à refaire', updated_at: new Date().toISOString() }).eq('driver_id', uid).eq('status', 'verified').select('driver_id');
          if (was?.length) await flag('doc-renamed', { userId: uid });
        }
      }
      must(await svc.from('profiles').update({ first_name: clean(p.firstName, 40), last_name: clean(p.lastName, 40), phone: clean(p.phone, 30) || null }).eq('id', uid));
      must(await svc.from('company_members').update({
        pro_card: clean(p.vtcCard, 40) || null, google_review_url: clean(p.googleReview, 300) || null, wifi_name: clean(p.wifiName, 60) || null,
        wifi_code: clean(p.wifiCode, 60) || null, daily_goal: Math.max(10, Math.min(5000, Math.round(num(p.goal, 250)))), city: clean(p.city, 60) || null,
      }).eq('company_id', m.company_id).eq('user_id', uid));
      if (m.role === 'owner' && p.company) {
        const c = p.company;
        must(await svc.from('companies').update({
          name: clean(c.name, 100) || `${clean(p.firstName)} ${clean(p.lastName)}`.trim(), legal_status: c.status === 'societe' ? 'societe' : 'micro',
          siret: clean(c.siret, 20).replace(/\s/g, '') || null, address: clean(c.address, 200) || null,
          vat_regime: c.vat === 'assujetti' ? 'assujetti' : 'franchise', vat_number: clean(c.vatNumber, 20) || null,
          evtc_number: clean(p.evtc, 40) || null, insurance: clean(p.insurance, 160) || null,
          kind: c.kind === 'taxi' ? 'taxi' : 'vtc', ads_number: clean(c.ads, 30) || null, ads_commune: clean(c.adsCommune, 80) || null, claim_address: clean(c.claimAddress, 200) || null,
        }).eq('id', m.company_id));
      }
      if (Array.isArray(p.vehicles)) {
        must(await svc.from('vehicles').delete().eq('company_id', m.company_id).eq('driver_id', uid));
        const vs = p.vehicles.slice(0, 5).map((v) => ({
          company_id: m.company_id, driver_id: uid, brand: clean(v.brand, 30), model: clean(v.model, 40), plate: clean(v.plate, 12).toUpperCase(),
          color: clean(v.color, 20), seats: Math.min(8, Math.max(1, Number(v.seats) || 4)), energy: clean(v.energy, 20),
        })).filter((v) => v.brand || v.plate);
        if (vs.length) must(await svc.from('vehicles').insert(vs));
      }
      if (p.rates) {
        const r = p.rates;
        const taxi = (p.company?.kind || (await svc.from('companies').select('kind').eq('id', m.company_id).single()).data?.kind) === 'taxi';
        // taxi : plafonds nationaux 2026 (prise en charge 4,48 €, km 1,30 €, course minimum 8 €)
        const cap = (v, max) => (taxi ? Math.min(max, v) : v);
        must(await svc.from('rates').upsert({
          driver_id: uid, pickup: cap(Math.max(0, num(r.pickup)), 4.48), per_km: cap(Math.max(0, num(r.perKm, taxi ? 1.3 : 1.5)), 1.3), minimum: Math.max(0, num(r.minimum, taxi ? 8 : 12)),
          cost_per_km: Math.max(0, num(r.costPerKm, 0.15)), target_hourly: Math.max(0, num(r.targetHourly, 30)),
          count_return: Boolean(r.countReturn), notes_always: Boolean(r.notesAlways), cancel_fee: Math.max(0, num(r.cancelFee)),
          surcharges: { night: { from: '22:00', to: '06:00', pct: Math.min(taxi ? 50 : 100, Math.max(0, num(r.nightPct))) }, sunday_pct: Math.min(100, Math.max(0, num(r.sundayPct))), taxi, booking: taxi ? Math.min(20, Math.max(0, num(r.bookingFee))) : 0, app_pct: Math.min(50, Math.max(0, Math.round(num(r.appPct, 10)))) },
        }));
        must(await svc.from('fixed_fares').delete().eq('driver_id', uid));
        const ff = (r.fixed || []).slice(0, 12).map((f) => ({ driver_id: uid, label: clean(f.label, 60), price: Math.max(0, num(f.price)) })).filter((f) => f.label);
        if (ff.length) must(await svc.from('fixed_fares').insert(ff));
      }
      break;
    }
    case 'alerts': {
      const x = a.alerts || {};
      const pick = (arr, allowed) => [...new Set((Array.isArray(arr) ? arr : []).map(Number).filter((n) => allowed.includes(n)))].sort((p, q) => q - p);
      must(await serviceClient().from('company_members').update({ alerts: {
        trains: x.trains !== false, flights: x.flights !== false, shows: x.shows !== false, matches: x.matches !== false,
        reminders: x.reminders !== false, push: x.push !== false,
        offsets: pick(x.offsets, [120, 90, 60, 30, 15, 10, 5]), reminderOffsets: pick(x.reminderOffsets, [1440, 120, 60, 30, 15, 10, 5]),
      } }).eq('company_id', m.company_id).eq('user_id', uid));
      break;
    }
    case 'carkey': {
      const key = crypto.randomBytes(4).toString('hex').toUpperCase();
      must(await serviceClient().from('devices').update({ link_code: key }).eq('driver_id', uid)); break;
    }
    case 'doc': {
      await newDocument(sb, uid, m, a.type === 'devis' ? 'devis' : 'facture', a); break;
    }
    case 'convert': {
      const q = must(await sb.from('documents').select('*, document_lines(*)').eq('company_id', m.company_id).eq('number', clean(a.num, 30)).eq('type', 'devis').maybeSingle());
      if (!q) throw new Error('Devis introuvable');
      must(await sb.from('documents').update({ status: 'accepted' }).eq('id', q.id));
      await newDocument(sb, uid, m, 'facture', {
        client: q.buyer, lines: q.document_lines.map((l) => ({ label: l.label, qty: l.qty, unit: l.unit_price })),
        serviceDate: q.service_date, dueDays: q.due_days, note: q.note, bookingId: q.booking_id, fromDevisId: q.id,
      });
      break;
    }
    case 'docStatus': {
      const x = must(await sb.from('documents').select('*').eq('company_id', m.company_id).eq('number', clean(a.num, 30)).maybeSingle());
      if (!x) throw new Error('Document introuvable');
      if (x.type === 'devis') {
        const map = { accepté: 'accepted', refusé: 'refused', envoyé: 'issued' };
        if (map[a.status]) must(await sb.from('documents').update({ status: map[a.status] }).eq('id', x.id));
      } else {
        const paid = x.status !== 'paid';
        must(await sb.from('documents').update({ status: paid ? 'paid' : 'issued', paid_at: paid ? new Date().toISOString() : null }).eq('id', x.id));
        if (paid && x.partner_id) await notifyPartnerDoc(x.id, 'paid').catch(() => {});
      }
      break;
    }
    case 'noop': break;
    case 'network': must(await serviceClient().from('profiles').update({ network_ok: Boolean(a.on) }).eq('id', uid)); break;
    default: throw new Error('Action inconnue');
  }
}

// Avis clients d'un chauffeur : moyenne, nombre, derniers commentaires (prénom + initiale du client).
export async function reviewsFor(driverId, max = 3) {
  const { data } = await serviceClient().from('booking_reviews').select('rating, comment, created_at, bookings!inner(driver_id, guest_name)')
    .eq('bookings.driver_id', driverId).order('created_at', { ascending: false }).limit(500);
  const all = data || [];
  if (!all.length) return { avg: 0, count: 0, items: [] };
  const who = (n) => { const [a, b] = String(n || 'Client').trim().split(/\s+/); return b ? `${a} ${b[0].toUpperCase()}.` : a; };
  return {
    avg: Math.round((all.reduce((t, r) => t + r.rating, 0) / all.length) * 10) / 10,
    count: all.length,
    items: all.filter((r) => r.comment).slice(0, max).map((r) => ({ rating: r.rating, comment: r.comment, name: who(r.bookings?.guest_name), at: r.created_at })),
  };
}

// ---------- public side (booking page, client follow-up) ----------
export async function driverBySlug(slug) {
  const svc = serviceClient();
  const m = must(await svc.from('company_members').select('*').eq('slug', clean(slug, 40).toLowerCase()).eq('active', true).maybeSingle());
  if (!m || m.suspended_at) return null; // compte suspendu : page de réservation fermée
  const [p, vehicles, rates, fixed, ver, reviews] = await Promise.all([
    svc.from('profiles').select('first_name').eq('id', m.user_id).single().then(must),
    svc.from('vehicles').select('*').eq('driver_id', m.user_id).limit(1).then(must),
    svc.from('rates').select('*').eq('driver_id', m.user_id).maybeSingle().then(must),
    svc.from('fixed_fares').select('label, price').eq('driver_id', m.user_id).then(must),
    svc.from('driver_verification').select('status').eq('driver_id', m.user_id).maybeSingle().then((x) => x.data),
    reviewsFor(m.user_id, 3).catch(() => ({ avg: 0, count: 0, items: [] })),
  ]);
  const v = vehicles[0];
  return {
    member: m, rates,
    public: {
      slug: m.slug, name: p.first_name || 'Chauffeur', city: m.city || '',
      car: v ? `${v.brand || ''} ${v.model || ''}`.trim() : '', color: v?.color || '', seats: v?.seats || 4,
      googleReview: m.google_review_url || '', taxi: Boolean(rates?.surcharges?.taxi), verified: ver?.status === 'verified', appPct: Number(rates?.surcharges?.app_pct ?? 10), reviews,
      rates: { pickup: Number(rates?.pickup ?? 0), perKm: Number(rates?.per_km ?? 0), minimum: Number(rates?.minimum ?? 0), cancelFee: Number(rates?.cancel_fee ?? 0), fixed: fixed.map((f) => ({ label: f.label, price: Number(f.price) })) },
    },
  };
}
