import webpush from 'web-push';
import { serviceClient } from './supa';

// Notifications web push. Les clés VAPID sont créées une seule fois et gardées dans la base (table serveur).
let vapid = null;
export async function vapidKeys() {
  if (vapid) return vapid;
  const svc = serviceClient();
  const { data } = await svc.from('app_secrets').select('key, value').in('key', ['vapid_public', 'vapid_private']);
  const pub = data?.find((x) => x.key === 'vapid_public')?.value, priv = data?.find((x) => x.key === 'vapid_private')?.value;
  if (pub && priv) vapid = { publicKey: pub, privateKey: priv };
  else {
    const k = webpush.generateVAPIDKeys();
    await svc.from('app_secrets').upsert([{ key: 'vapid_public', value: k.publicKey }, { key: 'vapid_private', value: k.privateKey }], { onConflict: 'key', ignoreDuplicates: true });
    const { data: again } = await svc.from('app_secrets').select('key, value').in('key', ['vapid_public', 'vapid_private']);
    vapid = { publicKey: again.find((x) => x.key === 'vapid_public').value, privateKey: again.find((x) => x.key === 'vapid_private').value };
  }
  webpush.setVapidDetails('mailto:contact@hmz-pro.app', vapid.publicKey, vapid.privateKey);
  return vapid;
}

async function send(subs, payload) {
  if (!subs?.length) return 0;
  await vapidKeys();
  const svc = serviceClient();
  let n = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600 });
      n += 1;
    } catch (e) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await svc.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }));
  return n;
}

export async function notifyUser(userId, payload) {
  if (!userId) return 0;
  const { data } = await serviceClient().from('push_subscriptions').select('*').eq('user_id', userId);
  return send(data, payload);
}

export async function notifyBooking(bookingId, payload) {
  const { data } = await serviceClient().from('push_subscriptions').select('*').eq('booking_id', bookingId);
  return send(data, payload);
}

// une seule fois par clé (rappel, alerte…) et par chauffeur
export async function once(driverId, key) {
  const { error } = await serviceClient().from('alert_log').insert({ driver_id: driverId, key });
  return !error;
}
