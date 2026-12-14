// Mode démo de l'appli chauffeur (/app?demo=1) : fausses données réalistes, rien n'est envoyé au serveur.
// Sert à filmer des pubs et à faire des démonstrations.
const pad = (n) => String(n).padStart(2, '0');
export function demoData() {
  const now = new Date();
  const today = now.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const hm = (min) => { const d = new Date(now.getTime() + min * 60e3); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const iso = (h) => `${today}T${h}:00+01:00`;
  const bk = (o) => ({ date: today, passengers: 1, flight: '', note: '', weekly: false, lang: 'fr', source: 'qr', payment: null, bon: null, noteNum: null, createdAt: now.toISOString(), answeredAt: null, doneAt: null, km: 12, min: 20, estimate: null, detail: null, fromLat: 50.63, fromLon: 3.06, partner: null, room: '', offer: null, payMode: 'driver', network: false, byGuest: false, invoiced: false, messages: [], unread: 0, email: '', stops: [], payWish: 'card', change: null, ...o });
  return {
    demo: true, persistent: true, today, complete: true,
    team: { role: 'owner', companyName: 'HMZ Drive', joinCode: 'HMZ123', fleet: [], fleetSize: 1, colleagues: [] },
    revenue: [...Array(6)].map((_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); return { month: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, invoiced: 620 - i * 40, directNoDoc: 1480 - i * 90, quick: 0, total: 2100 - i * 130, spent: 380 }; }),
    car: null,
    billing: { status: 'active', founder: true, priceCents: 1900, inTrial: false, paying: true, freeForever: false, freeRides: 0, received: 0, ridesLeft: 0, freeUntil: null, duplicate: false, hasPayment: true, code: 'HAMZA19', referred: 2, rewarded: 2, freeMonths: 2, invited: false, daysLeft: 0 },
    verification: { status: 'verified', note: '', verifiedAt: iso('09:00'), missing: 0, list: [] },
    swaps: [], expenses: [{ id: 1, date: today, category: 'carburant', amount: 58, note: 'Plein' }], partners: [],
    profile: { id: 'demo', slug: 'hamza', carKey: '', role: 'owner', firstName: 'Hamza', lastName: '', phone: '06 12 34 56 78', email: 'contact@hmzdrive.com',
      company: { kind: 'vtc', ads: '', adsCommune: '', claimAddress: '', name: 'HMZ Drive', status: 'ei', siret: '91234567800010', address: 'Lille', vat: 'franchise', vatNumber: '' },
      vtcCard: 'VTC-59-2024-0123', evtc: 'EVTC059240001', insurance: 'Allianz', networkOk: true,
      vehicles: [{ id: 'v1', brand: 'Toyota', model: 'Prius', plate: 'GH-482-KL', color: 'Noire', seats: 4, energy: 'hybride' }],
      rates: { pickup: 5, perKm: 1.8, minimum: 15, costPerKm: 0.15, targetHourly: 30, countReturn: false, notesAlways: false, cancelFee: 10, nightPct: 15, bookingFee: 0, sundayPct: 0, appPct: 10, fixed: [] },
      alerts: { trains: true, flights: true, shows: true, matches: true, reminders: true, offsets: [60, 30, 10], reminderOffsets: [1440, 60, 30, 10], push: true },
      goal: 250, googleReview: '', wifiName: '', wifiCode: '', city: 'Lille' },
    day: { total: 168, count: 4, rides: [{ at: iso('07:40'), amount: 42, from: 'resa' }, { at: iso('09:15'), amount: 33, from: 'resa' }, { at: iso('11:30'), amount: 58, from: 'resa' }, { at: iso('13:10'), amount: 35, from: 'resa' }] },
    bookings: [
      bk({ id: 'd-now', time: hm(12), from: '35 Rue de Bolbec, Mons-en-Barœul', to: 'Gare Lille Europe', name: 'Sarah M.', phone: '0611223344', status: 'accepted', price: 24, estimate: 24, km: 7.8, min: 16, answeredAt: new Date(now - 50 * 60e3).toISOString(), bon: { num: 'BC-2026-0042', at: new Date(now - 50 * 60e3).toISOString() }, payWish: 'card', messages: [{ id: 1, sender: 'client', body: 'Je suis devant l’entrée principale', at: now.toISOString(), read: false }], unread: 1 }),
      bk({ id: 'd-2', time: hm(150), from: 'Hôtel de Ville, Roubaix', to: 'Aéroport de Lille-Lesquin', name: 'Karim B.', phone: '0655443322', status: 'accepted', price: 39, estimate: 39, km: 19.4, min: 27, answeredAt: new Date(now - 30 * 60e3).toISOString(), bon: { num: 'BC-2026-0043', at: new Date(now - 30 * 60e3).toISOString() }, payWish: 'cash', flight: 'AF1234', stops: [{ text: 'Grand Place, Lille' }] }),
      bk({ id: 'd-3', time: '07:40', from: 'Villeneuve-d’Ascq', to: 'CHU de Lille', name: 'Julie R.', phone: '0600000001', status: 'done', price: 42, doneAt: iso('08:10'), payment: 'card', noteNum: 'N-2026-0031' }),
      bk({ id: 'd-4', time: '09:15', from: 'Marcq-en-Barœul', to: 'Euralille', name: 'Thomas L.', phone: '0600000002', status: 'done', price: 33, doneAt: iso('09:45'), payment: 'cash', noteNum: 'N-2026-0032' }),
    ],
    docs: [
      { id: 'dd1', num: 'N-2026-0032', type: 'note', date: today, seller: {}, client: { name: 'Thomas L.', address: '', email: '', siret: '' }, lines: [{ label: 'Course Marcq-en-Barœul → Euralille', qty: 1, unit: 33 }], vatRate: 0, totalHT: 33, tva: 0, totalTTC: 33, serviceDate: today, dueDays: 0, pro: false, note: '', status: 'payée', paidAt: now.toISOString(), fromDevis: null, validDays: 30 },
      { id: 'dd2', num: 'N-2026-0031', type: 'note', date: today, seller: {}, client: { name: 'Julie R.', address: '', email: '', siret: '' }, lines: [{ label: 'Course Villeneuve-d’Ascq → CHU de Lille', qty: 1, unit: 42 }], vatRate: 0, totalHT: 42, tva: 0, totalTTC: 42, serviceDate: today, dueDays: 0, pro: false, note: '', status: 'payée', paidAt: now.toISOString(), fromDevis: null, validDays: 30 },
      { id: 'dd3', num: 'F-2026-0012', type: 'facture', date: today, seller: {}, client: { name: 'Hôtel du Centre', address: 'Lille', email: '', siret: '12345678900011' }, lines: [{ label: 'Courses du mois', qty: 1, unit: 260 }], vatRate: 0, totalHT: 260, tva: 0, totalTTC: 260, serviceDate: today, dueDays: 30, pro: true, note: '', status: 'envoyée', paidAt: null, fromDevis: null, validDays: 30 },
    ], stats: { monthInvoiced: 620 },
    reviews: { avg: 4.9, count: 27, items: [{ stars: 5, text: 'Ponctuel, voiture impeccable, je recommande.', name: 'Sarah', at: now.toISOString() }, { stars: 5, text: 'Très pro, réservation simple avec la carte.', name: 'Karim', at: now.toISOString() }] },
    clients: [
      { name: 'Sarah M.', phone: '0611223344', source: 'nfc', created_at: new Date(now - 20 * 864e5).toISOString() },
      { name: 'Karim B.', phone: '0655443322', source: 'qr', created_at: new Date(now - 9 * 864e5).toISOString() },
      { name: 'Julie R.', phone: '0600000001', source: 'nfc', created_at: new Date(now - 3 * 864e5).toISOString() },
      { name: 'Inès D.', phone: '0600000004', source: 'qr', created_at: new Date(now - 3600e3).toISOString() },
    ],
  };
}
// La « nouvelle course » qui sonne quelques secondes après l'ouverture
export function demoIncoming() {
  const d = new Date(Date.now() + 40 * 60e3);
  return { id: `d-new-${Date.now()}`, date: d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }), time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, from: '3 Rue des Hautes Voies, Marcq-en-Barœul', to: 'Aéroport de Lille-Lesquin', name: 'Inès D.', phone: '0600000004', status: 'pending', price: null, estimate: 33, km: 17.6, min: 26, passengers: 2, payWish: 'card', stops: [], flight: 'AF7712', note: '2 valises', weekly: false, lang: 'fr', source: 'nfc', payment: null, bon: null, noteNum: null, createdAt: new Date().toISOString(), messages: [], unread: 0, payMode: 'driver', partner: null, offer: null, change: null, detail: null, email: '' };
}
