import { serviceClient } from './supa';
import { notifyUser, notifyBooking } from './push';

const svc = () => serviceClient();
const when = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

async function partnerUsers(partnerId) {
  if (!partnerId) return [];
  const { data } = await svc().from('partner_members').select('user_id').eq('partner_id', partnerId);
  return (data || []).map((x) => x.user_id);
}

// au chauffeur : nouvelle demande directe
export async function pushNewBooking(b) {
  const price = b.price_estimate ? ` · ${Number(b.price_estimate)} €` : '';
  return notifyUser(b.driver_id, { title: 'Nouvelle réservation', body: `${when(b.pickup_at)} · ${b.from_address} → ${b.to_address}${b.stops?.length ? ` (via ${b.stops.length} arrêt${b.stops.length > 1 ? 's' : ''})` : ''}${price}`, url: '/app?tab=resa', tag: `resa-${b.id}`, kind: 'resa' });
}

// offres d'hôtel nouvellement proposées (cascade) : une notification par chauffeur concerné
export async function pushOffers() {
  const { data: offers } = await svc().from('booking_offers').select('booking_id, driver_id, expires_at').eq('status', 'offered').eq('notified', false);
  for (const o of offers || []) {
    const { data: b } = await svc().from('bookings').select('*, partners(name)').eq('id', o.booking_id).maybeSingle();
    if (b) await notifyUser(o.driver_id, { title: `Offre de ${b.partners?.name || 'un hôtel'}`, body: `${when(b.pickup_at)} · ${b.to_address} · 5 min pour répondre`, url: '/app?tab=resa', tag: `offre-${b.id}`, kind: 'resa' });
    await svc().from('booking_offers').update({ notified: true }).eq('booking_id', o.booking_id).eq('driver_id', o.driver_id);
  }
}

const STATUS_TXT = {
  accepted: 'Votre course est confirmée', refused: 'Le chauffeur n’est pas disponible', enroute: 'Votre chauffeur est en route',
  arrived: 'Votre chauffeur est arrivé', done: 'Course terminée, merci !', cancelled: 'Course annulée',
};

// au client (sa course) et à l'hôtel qui a réservé
export async function pushStatus(bookingId, status) {
  const txt = STATUS_TXT[status]; if (!txt) return;
  const { data: b } = await svc().from('bookings').select('id, partner_id, guest_name, pickup_at, driver_id, price_estimate, price_final, refuse_reason').eq('id', bookingId).maybeSingle();
  if (!b) return;
  const done = status === 'done';
  // le client voit tout de suite qui vient, et avec quelle voiture
  let who = '', car = '';
  try {
    const [{ data: p }, { data: v }] = await Promise.all([
      svc().from('profiles').select('first_name').eq('id', b.driver_id).maybeSingle(),
      svc().from('vehicles').select('brand, model, color, plate').eq('driver_id', b.driver_id).limit(1).maybeSingle(),
    ]);
    who = p?.first_name || '';
    car = v ? [[v.brand, v.model].filter(Boolean).join(' '), v.color, v.plate].filter(Boolean).join(' · ') : '';
  } catch { /* rien */ }
  const price = b.price_final ?? b.price_estimate;
  const body = {
    accepted: `${who || 'Votre chauffeur'} vous prend en charge ${when(b.pickup_at)}${price ? ` · ${Number(price)} €, à régler à bord` : ''}.`,
    enroute: `${who || 'Votre chauffeur'} part vous chercher.${car ? ` ${car}.` : ''} Suivez-le en direct.`,
    arrived: `${who || 'Votre chauffeur'} vous attend.${car ? ` ${car}.` : ''}`,
    done: 'Comment s’est passé le trajet ? Touchez pour noter votre chauffeur.',
    cancelled: `${who || 'Votre chauffeur'} a dû annuler votre course ${when(b.pickup_at)}${b.refuse_reason ? ` : ${b.refuse_reason}` : ''}. Toutes nos excuses.`,
    refused: `${who || 'Votre chauffeur'} ne peut pas assurer votre course ${when(b.pickup_at)}${b.refuse_reason ? ` : ${b.refuse_reason}` : ''}.`,
  }[status] || when(b.pickup_at);
  await notifyBooking(b.id, { title: txt, body, url: `/suivi/${b.id}${done ? '#avis' : ''}`, tag: `suivi-${b.id}`, kind: status === 'arrived' ? 'resa' : undefined });
  for (const u of await partnerUsers(b.partner_id)) await notifyUser(u, { title: `${b.guest_name || 'Client'} : ${txt.toLowerCase()}`, body: when(b.pickup_at), url: '/hotel', tag: `suivi-${b.id}` });
}

// message dans la discussion d'une course
export async function pushMessage(bookingId, from, body) {
  const { data: b } = await svc().from('bookings').select('id, driver_id, partner_id, guest_name').eq('id', bookingId).maybeSingle();
  if (!b) return;
  if (from === 'driver') {
    await notifyBooking(b.id, { title: 'Message de votre chauffeur', body, url: `/suivi/${b.id}`, tag: `msg-${b.id}` });
    for (const u of await partnerUsers(b.partner_id)) await notifyUser(u, { title: 'Message du chauffeur', body, url: '/hotel', tag: `msg-${b.id}` });
  } else {
    await notifyUser(b.driver_id, { title: `Message de ${b.guest_name || 'votre client'}`, body, url: '/app?tab=resa', tag: `msg-${b.id}` });
  }
}
