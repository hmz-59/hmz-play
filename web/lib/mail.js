import { serviceClient } from './supa';

// E-mails automatiques via Resend (RESEND_API_KEY + MAIL_FROM). Sans clé : rien n'est envoyé, l'appli marche quand même.
export const mailOn = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
const SITE = () => process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://hmz-pro-beta.vercel.app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendMail({ to, subject, html, replyTo }) {
  if (!mailOn() || !to) return false;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, html, reply_to: replyTo || undefined }),
  }).catch(() => null);
  return Boolean(r?.ok);
}

const layout = (title, body, cta) => `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#07090b">
<div style="max-width:520px;margin:0 auto;padding:24px"><div style="background:#fff;border-radius:16px;padding:24px">
<h1 style="font-size:22px;margin:0 0 12px">${esc(title)}</h1>${body}
${cta ? `<p style="margin:20px 0 0"><a href="${cta.href}" style="background:#07090b;color:#fff;text-decoration:none;padding:12px 18px;border-radius:12px;display:inline-block;font-weight:bold">${esc(cta.label)}</a></p>` : ''}
</div><p style="font-size:12px;color:#6b7480;text-align:center">Réservation directe avec votre chauffeur · paiement à bord</p></div></body></html>`;

async function context(bookingId) {
  const svc = serviceClient();
  const { data: b } = await svc.from('bookings').select('*').eq('id', bookingId).maybeSingle();
  if (!b) return null;
  let email = b.guest_email;
  if (!email && b.client_id) email = (await svc.from('profiles').select('email').eq('id', b.client_id).maybeSingle()).data?.email;
  if (!email && b.partner_id) email = (await svc.from('partners').select('billing_email').eq('id', b.partner_id).maybeSingle()).data?.billing_email;
  const { data: p } = await svc.from('profiles').select('first_name, email').eq('id', b.driver_id).maybeSingle();
  const when = new Date(b.pickup_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return { b, email, driver: p?.first_name || 'Votre chauffeur', driverEmail: p?.email, when };
}

export async function mailAccepted(bookingId) {
  const c = await context(bookingId); if (!c?.email) return;
  const price = c.b.price_final ?? c.b.price_estimate;
  await sendMail({ to: c.email, replyTo: c.driverEmail, subject: `Course confirmée : ${c.when}`, html: layout('Votre course est confirmée',
    `<p>${esc(c.driver)} viendra vous chercher <b>${esc(c.when)}</b>.</p><p>${esc(c.b.from_address)} → ${esc(c.b.to_address)}</p>${price ? `<p>Prix annoncé : <b>${esc(price)} €</b>, à régler à bord.</p>` : ''}`,
    { href: `${SITE()}/suivi/${c.b.id}`, label: 'Suivre ma course et écrire au chauffeur' }) });
}

export async function mailNote(bookingId) {
  const c = await context(bookingId); if (!c?.email) return;
  const { data: doc } = await serviceClient().from('documents').select('id, number, type, total_ttc').eq('booking_id', bookingId).in('type', ['note', 'facture']).limit(1).maybeSingle();
  if (!doc) return;
  await sendMail({ to: c.email, replyTo: c.driverEmail, subject: `Votre ${doc.type === 'note' ? 'note' : 'facture'} ${doc.number}`, html: layout('Merci et à bientôt !',
    `<p>Voici votre ${doc.type === 'note' ? 'note' : 'facture'} pour la course du ${esc(c.when)} (${esc(doc.total_ttc)} €).</p>`,
    { href: `${SITE()}/note/${doc.id}`, label: 'Voir et télécharger' }) });
}

export async function mailReminder(bookingId) {
  const c = await context(bookingId); if (!c?.email) return false;
  return sendMail({ to: c.email, replyTo: c.driverEmail, subject: `Rappel : votre course demain`, html: layout('À demain !',
    `<p>Rappel : ${esc(c.driver)} vient vous chercher <b>${esc(c.when)}</b>.</p><p>${esc(c.b.from_address)} → ${esc(c.b.to_address)}</p>`,
    { href: `${SITE()}/suivi/${c.b.id}`, label: 'Suivre ma course' }) });
}
