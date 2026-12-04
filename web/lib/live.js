import { parisToISO } from './db';

// Sources de demande pour les notifications : spectacles/concerts (OpenAgenda), matchs (LOSC), trains (SNCF), avions (AirLabs).
const BIG = ['pierre-mauroy', 'pierre mauroy', 'decathlon arena', 'zénith', 'zenith', 'grand palais', 'stade bollaert', 'aéronef', 'aeronef',
  'sébastopol', 'sebastopol', 'opéra de lille', 'théâtre du nord', 'le colisée', 'stab vélodrome', 'braderie', 'marché de noël', 'stade lille métropole',
  'splendid', 'zéphyr', 'zephyr', 'tripostal', 'casino barrière', 'kursaal', 'la condition publique', 'le grand bleu', "théâtre de l'idéal", 'colisée', 'gare saint sauveur'];
const NOISE = ['agence ', 'france travail', 'recrutement', 'recrute', "réunion d'information", 'information collective', 'atelier', 'permanence', 'formation',
  'job dating', "forum de l'emploi", 'mission locale', 'crèche', 'médiathèque', 'bibliothèque'];

const j = (url, opt) => fetch(url, { ...opt, cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// grands événements du jour autour d'un point (début et fin = moments où il y a des courses)
export async function shows(lat = 50.63, lon = 3.06) {
  const day = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const d2 = new Date(Date.now() + 2 * 864e5).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const where = `within_distance(location_coordinates, geom'POINT(${lon} ${lat})', 25km) and firstdate_begin >= '${day}' and firstdate_begin < '${d2}'`;
  const r = await j(`https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records?limit=100&order_by=firstdate_begin&where=${encodeURIComponent(where)}`);
  return (r?.results || []).map((e) => {
    const title = e.title_fr || 'Événement'; const place = [e.location_name, e.location_city].filter(Boolean).join(', ');
    const low = `${title} ${place}`.toLowerCase();
    if (NOISE.some((n) => low.includes(n)) || !BIG.some((b) => low.includes(b))) return null;
    let end = e.lastdate_end ? new Date(e.lastdate_end) : null; const begin = new Date(e.firstdate_begin);
    if (!end || end - begin > 12 * 36e5) end = new Date(begin.getTime() + 150 * 60e3);
    return { kind: 'shows', id: `ev:${e.uid || title}:${begin.toISOString()}`, title, place, begin, end };
  }).filter(Boolean);
}

export async function matches() {
  const r = await j('https://www.thesportsdb.com/api/v1/json/123/eventsnext.php?id=133711');
  return (r?.events || []).filter((e) => e.strTimestamp).map((e) => {
    const begin = new Date(`${e.strTimestamp}Z`);
    return { kind: 'matches', id: `match:${e.idEvent}`, title: e.strEvent, place: e.strVenue || 'Stade Pierre-Mauroy', begin, end: new Date(begin.getTime() + 115 * 60e3) };
  });
}

// trains rapides : créneaux de 30 min avec au moins 3 TGV/Eurostar à la même gare
export async function trains() {
  const key = process.env.SNCF_API_KEY; if (!key) return [];
  const out = [];
  for (const [id, name] of [['stop_area:SNCF:87223263', 'Lille-Europe'], ['stop_area:SNCF:87286005', 'Lille-Flandres']]) {
    const r = await j(`https://api.sncf.com/v1/coverage/sncf/stop_areas/${id}/arrivals?count=100&data_freshness=realtime&duration=21600`, { headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}` } });
    const slots = {};
    for (const a of r?.arrivals || []) {
      const mode = a.display_informations?.commercial_mode || '';
      if (!/tgv|eurostar|ouigo|inoui/i.test(mode)) continue;
      const t = a.stop_date_time?.arrival_date_time; if (!t) continue;
      const iso = parisToISO(`${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`, `${t.slice(9, 11)}:${t.slice(11, 13)}`);
      const d = new Date(iso); const slot = new Date(Math.floor(d / 18e5) * 18e5).toISOString();
      (slots[slot] ||= []).push(`${mode} ${a.display_informations?.headsign || ''}`.trim());
    }
    for (const [slot, list] of Object.entries(slots)) if (list.length >= 3) out.push({ kind: 'trains', id: `tr:${name}:${slot}`, title: `${list.length} trains rapides`, place: `Gare ${name}`, begin: new Date(new Date(slot).getTime() + 15 * 60e3) });
  }
  return out;
}

// avions à Lille-Lesquin : créneaux de 30 min avec au moins 2 arrivées (cache 30 min pour rester dans le quota gratuit)
let flightCache = { at: 0, list: [] };
export async function flights() {
  const key = process.env.AIRLABS_API_KEY; if (!key) return [];
  if (Date.now() - flightCache.at < 30 * 60e3) return flightCache.list;
  const r = await j(`https://airlabs.co/api/v9/schedules?arr_iata=LIL&api_key=${encodeURIComponent(key)}`);
  const slots = {};
  for (const f of r?.response || []) {
    const t = f.arr_estimated_utc || f.arr_time_utc; if (!t) continue;
    const d = new Date(`${t.replace(' ', 'T')}Z`); const slot = new Date(Math.floor(d / 18e5) * 18e5).toISOString();
    (slots[slot] ||= []).push(f.flight_iata);
  }
  flightCache = { at: Date.now(), list: Object.entries(slots).filter(([, l]) => l.length >= 2).map(([slot, l]) => ({ kind: 'flights', id: `fl:${slot}`, title: `${l.length} avions arrivent`, place: 'Aéroport de Lesquin', begin: new Date(new Date(slot).getTime() + 15 * 60e3 + 20 * 60e3) })) };
  return flightCache.list;
}

// retard d'un vol : minutes de retard à l'arrivée (AirLabs)
export async function flightDelay(flight) {
  const key = process.env.AIRLABS_API_KEY; if (!key || !flight) return null;
  const r = await j(`https://airlabs.co/api/v9/flight?flight_iata=${encodeURIComponent(flight.replace(/\s/g, '').toUpperCase())}&api_key=${encodeURIComponent(key)}`);
  const f = r?.response; if (!f) return null;
  const sched = f.arr_time_utc ? new Date(`${f.arr_time_utc.replace(' ', 'T')}Z`) : null;
  const est = f.arr_estimated_utc ? new Date(`${f.arr_estimated_utc.replace(' ', 'T')}Z`) : null;
  return sched && est ? { delay: Math.round((est - sched) / 60e3), arrival: est, status: f.status } : null;
}
