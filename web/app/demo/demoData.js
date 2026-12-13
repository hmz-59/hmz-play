// Données fictives de l'aperçu (aucune vraie course, aucun vrai client).
export const DRIVER = {
  slug: 'hamza', name: 'Hamza', city: 'Lille', car: 'Toyota Prius', color: 'Noir', seats: 4, googleReview: '', taxi: false, verified: true, appPct: 10,
  rates: { pickup: 5, perKm: 1.6, minimum: 15, cancelFee: 10, fixed: [{ label: 'Lille → Aéroport de Lesquin', price: 35 }, { label: 'Lille → Gare de Bruxelles-Midi', price: 140 }] },
};
const day = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}, ${h}`; };
export const IDS = { live: '00000000-0000-4000-8000-000000000001', soon: '00000000-0000-4000-8000-000000000002', done1: '00000000-0000-4000-8000-000000000003', done2: '00000000-0000-4000-8000-000000000004' };
export const SEED_MINE = {
  drivers: [{ slug: 'hamza', name: 'Hamza', car: 'Toyota Prius', city: 'Lille', appPct: 10 }],
  bookings: [
    { id: IDS.live, status: 'enroute', from: '12 rue Nationale, Lille', to: 'Gare Lille Flandres', route: '12 rue Nationale, Lille → Gare Lille Flandres', when: day(0, 'dans 15 min'), time: '', slug: 'hamza', driver: 'Hamza', price: 18 },
    { id: IDS.soon, status: 'accepted', from: '12 rue Nationale, Lille', to: 'Aéroport de Lesquin', route: '12 rue Nationale, Lille → Aéroport de Lesquin', when: day(2, '06:10'), time: '06:10', slug: 'hamza', driver: 'Hamza', price: 35 },
    { id: IDS.done1, status: 'done', from: 'Euralille, Lille', to: 'Aéroport de Lesquin', route: 'Euralille → Aéroport de Lesquin', when: day(-5, '07:30'), time: '07:30', slug: 'hamza', driver: 'Hamza', price: 35 },
    { id: IDS.done2, status: 'done', from: '12 rue Nationale, Lille', to: 'Aéroport de Lesquin', route: '12 rue Nationale, Lille → Aéroport de Lesquin', when: day(-12, '06:00'), time: '06:00', slug: 'hamza', driver: 'Hamza', price: 31.5 },
  ],
};
export const SEED_ME = {
  name: 'Sarah Martin', phone: '06 12 34 56 78', email: 'sarah@exemple.fr', prefs: ['calme', 'frais'],
  places: [{ id: 'h', kind: 'home', text: '12 rue Nationale, 59000 Lille', lat: 50.6365, lon: 3.0602 }, { id: 'w', kind: 'work', text: 'Euralille, 59777 Lille', lat: 50.6372, lon: 3.0759 }],
};
export const PLACES = [
  { id: 'a1', name: 'La Petite Cour', kind: 'Restaurant', address: '17 rue du Curé Saint-Étienne, Lille', blurb: 'Cuisine de saison au cœur du Vieux-Lille.', color: '#3b2a1e' },
  { id: 'a2', name: 'Hôtel Carlton', kind: 'Hôtel', address: '3 rue de Paris, Lille', blurb: 'Le palace de la Grand-Place.', color: '#1e2a3b' },
];
