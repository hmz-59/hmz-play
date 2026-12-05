// Suivi du véhicule : km par jour (comptés par la voiture), compteur, entretiens, échéances,
// et récaps semaine / mois (km, km à vide, temps de conduite, courses, CA, €/km, carburant, coût/km).
import { serviceClient } from './supa';

const TZ = 'Europe/Paris';
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : d; };
export const parisDay = (d = new Date()) => new Date(d).toLocaleDateString('fr-CA', { timeZone: TZ });
const addDays = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 864e5);
const monday = (day) => { const w = new Date(`${day}T12:00:00Z`).getUTCDay(); return addDays(day, -((w + 6) % 7)); };
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

export const PRESETS = [
  ['Vidange', 15000, 12], ['Pneus', 40000, null], ['Plaquettes de frein', 30000, null],
  ['Courroie / distribution', 100000, 72], ['Révision constructeur', 15000, 12], ['Filtre habitacle', 15000, 12],
];

export async function carData(uid, todayStr = parisDay()) {
  const svc = serviceClient();
  const from = addMonths(todayStr.slice(0, 7) + '-01', -12);
  const [tr, days, maint, books, quick, exp] = await Promise.all([
    svc.from('car_tracking').select('*').eq('driver_id', uid).maybeSingle().then(must),
    svc.from('vehicle_days').select('*').eq('driver_id', uid).gte('day', from).order('day').then(must),
    svc.from('maintenance').select('*').eq('driver_id', uid).order('created_at').then(must),
    svc.from('bookings').select('pickup_at, distance_km, approach_km, duration_min, price_final, price_estimate').eq('driver_id', uid).eq('status', 'done').gte('pickup_at', `${from}T00:00:00Z`).then(must),
    svc.from('quick_rides').select('amount, at').eq('driver_id', uid).gte('at', `${from}T00:00:00Z`).then(must),
    svc.from('expenses').select('spent_on, category, amount').eq('driver_id', uid).gte('spent_on', from).then(must),
  ]);
  return { tr, days, maint, books, quick, exp, today: todayStr };
}

export function carSummary({ tr, days, maint, books, quick, exp, today }) {
  const km = (d) => num(d.manual_km ?? d.km);
  const since = tr?.odometer_on;
  const odometer = tr?.odometer != null ? Math.round(tr.odometer + days.filter((d) => since && d.day > since).reduce((s, d) => s + km(d), 0)) : null;

  const period = (a, b) => {
    const ds = days.filter((d) => d.day >= a && d.day <= b);
    const bk = books.filter((x) => { const d = parisDay(x.pickup_at); return d >= a && d <= b; });
    const qk = quick.filter((x) => { const d = parisDay(x.at); return d >= a && d <= b; });
    const ex = exp.filter((x) => x.spent_on >= a && x.spent_on <= b);
    const ride = bk.reduce((s, x) => s + num(x.distance_km) + num(x.approach_km), 0);
    const measured = ds.reduce((s, d) => s + km(d), 0);
    const total = measured || ride; // sans voiture reliée : km des courses
    const revenue = bk.reduce((s, x) => s + num(x.price_final ?? x.price_estimate), 0) + qk.reduce((s, x) => s + num(x.amount), 0);
    const fuel = ex.filter((x) => ['carburant', 'recharge'].includes(x.category)).reduce((s, x) => s + num(x.amount), 0);
    const costs = ex.reduce((s, x) => s + num(x.amount), 0);
    const active = ds.filter((d) => km(d) > 0).length;
    return {
      from: a, to: b, km: Math.round(total), kmRide: Math.round(Math.min(ride, total || ride)), kmEmpty: measured ? Math.max(0, Math.round(total - ride)) : null,
      emptyPct: measured ? Math.round(Math.max(0, total - ride) / total * 100) : null,
      driveMin: ds.reduce((s, d) => s + (d.drive_min || 0), 0), rides: bk.length + qk.length, revenue: r2(revenue),
      perKm: total ? r2(revenue / total) : null, fuel: r2(fuel), costs: r2(costs), costPerKm: total ? r2(costs / total) : null,
      net: r2(revenue - costs), activeDays: active, kmPerDay: active ? Math.round(total / active) : null,
    };
  };

  const wk = monday(today);
  const mo = today.slice(0, 7) + '-01';
  const pmo = addMonths(mo, -1);
  const maintOut = maint.map((m) => {
    const nextKm = m.every_km && m.last_km != null ? m.last_km + m.every_km : null;
    const kmLeft = nextKm != null && odometer != null ? nextKm - odometer : null;
    const nextOn = m.every_months && m.last_on ? addMonths(m.last_on, m.every_months) : null;
    const daysLeft = nextOn ? daysBetween(today, nextOn) : null;
    const late = (kmLeft != null && kmLeft <= 0) || (daysLeft != null && daysLeft <= 0);
    const soon = !late && ((kmLeft != null && kmLeft <= 1000) || (daysLeft != null && daysLeft <= 30));
    return { id: m.id, label: m.label, everyKm: m.every_km, everyMonths: m.every_months, lastKm: m.last_km, lastOn: m.last_on, nextKm, kmLeft, nextOn, daysLeft, state: late ? 'late' : soon ? 'soon' : 'ok' };
  });
  const papers = [['Assurance', tr?.insurance_until], ['Contrôle technique', tr?.ct_until]]
    .filter(([, d]) => d).map(([label, d]) => { const left = daysBetween(today, d); return { label, until: d, daysLeft: left, state: left <= 0 ? 'late' : left <= 30 ? 'soon' : 'ok' }; });

  return {
    odometer, odometerOn: tr?.odometer_on || null, fuelL100: tr?.fuel_l100 != null ? Number(tr.fuel_l100) : null,
    insuranceUntil: tr?.insurance_until || '', ctUntil: tr?.ct_until || '',
    today: period(today, today),
    week: period(wk, today), lastWeek: period(addDays(wk, -7), addDays(wk, -1)),
    month: period(mo, today), lastMonth: period(pmo, addDays(mo, -1)),
    year: period(today.slice(0, 4) + '-01-01', today),
    days: [...Array(14)].map((_, i) => addDays(today, i - 13)).map((d) => {
      const x = days.find((y) => y.day === d);
      return { day: d, km: x ? Math.round(km(x)) : 0, auto: x ? Math.round(num(x.km)) : 0, manual: x?.manual_km != null, min: x?.drive_min || 0 };
    }),
    maintenance: maintOut, papers,
    alerts: [...maintOut, ...papers].filter((x) => x.state !== 'ok').length,
  };
}

export async function vehicleSnapshot(uid) { return carSummary(await carData(uid)); }

export async function vehicleAct(uid, a) {
  const svc = serviceClient();
  switch (a.action) {
    case 'odometer': { // envoyé par l'appli de la voiture : km et minutes de conduite du jour (cumul)
      const day = isDate(a.day) ? a.day : parisDay();
      const cur = must(await svc.from('vehicle_days').select('km, drive_min').eq('driver_id', uid).eq('day', day).maybeSingle());
      const kmv = Math.min(2000, Math.max(num(a.km), num(cur?.km)));
      const min = Math.min(1440, Math.max(Math.round(num(a.min)), cur?.drive_min || 0));
      must(await svc.from('vehicle_days').upsert({ driver_id: uid, day, km: r1(kmv), drive_min: min }));
      return true;
    }
    case 'dayKm': { // correction à la main (vide = revenir au compteur de la voiture)
      if (!isDate(a.day)) throw new Error('Date invalide');
      const v = String(a.km ?? '').trim() === '' ? null : Math.min(2000, Math.max(0, num(a.km)));
      const cur = must(await svc.from('vehicle_days').select('day').eq('driver_id', uid).eq('day', a.day).maybeSingle());
      if (cur) must(await svc.from('vehicle_days').update({ manual_km: v }).eq('driver_id', uid).eq('day', a.day));
      else must(await svc.from('vehicle_days').insert({ driver_id: uid, day: a.day, manual_km: v }));
      return true;
    }
    case 'car': {
      const c = a.car || {};
      const row = { driver_id: uid, updated_at: new Date().toISOString() };
      if (c.odometer !== undefined) { const o = String(c.odometer).trim() === '' ? null : Math.round(num(c.odometer)); row.odometer = o; row.odometer_on = o == null ? null : parisDay(); }
      if (c.fuelL100 !== undefined) row.fuel_l100 = String(c.fuelL100).trim() === '' ? null : Math.min(99, Math.max(0, num(c.fuelL100)));
      if (c.insuranceUntil !== undefined) row.insurance_until = isDate(c.insuranceUntil) ? c.insuranceUntil : null;
      if (c.ctUntil !== undefined) row.ct_until = isDate(c.ctUntil) ? c.ctUntil : null;
      must(await svc.from('car_tracking').upsert(row));
      return true;
    }
    case 'maint': {
      const x = a.item || {};
      const label = String(x.label || '').trim().slice(0, 60);
      if (!label) throw new Error('Nom de l’entretien manquant');
      const row = {
        driver_id: uid, label,
        every_km: x.everyKm ? Math.round(num(x.everyKm)) : null, every_months: x.everyMonths ? Math.round(num(x.everyMonths)) : null,
        last_km: String(x.lastKm ?? '').trim() !== '' ? Math.round(num(x.lastKm)) : null, last_on: isDate(x.lastOn) ? x.lastOn : null,
      };
      if (x.id) must(await svc.from('maintenance').update(row).eq('id', x.id).eq('driver_id', uid));
      else must(await svc.from('maintenance').insert(row));
      return true;
    }
    case 'maintDone': { // « fait aujourd'hui » : repart du compteur actuel
      const s = await vehicleSnapshot(uid);
      must(await svc.from('maintenance').update({ last_km: s.odometer, last_on: parisDay() }).eq('id', a.maintId).eq('driver_id', uid));
      return true;
    }
    case 'maintDelete': must(await svc.from('maintenance').delete().eq('id', a.maintId).eq('driver_id', uid)); return true;
    default: return false;
  }
}

// Texte du récap (notification du lundi et du 1er du mois)
export function recapText(p, label) {
  const parts = [`${p.km} km`, `${p.rides} course${p.rides > 1 ? 's' : ''}`, `${Math.round(p.revenue)} €`];
  if (p.perKm) parts.push(`${String(p.perKm).replace('.', ',')} €/km`);
  if (p.emptyPct != null) parts.push(`${p.emptyPct} % à vide`);
  if (p.costs) parts.push(`dépenses ${Math.round(p.costs)} €`);
  return `${label} : ${parts.join(' · ')}`;
}
