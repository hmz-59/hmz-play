import { serviceClient } from './supa';

// E-mails automatiques via Resend (RESEND_API_KEY + MAIL_FROM). Sans clé : rien n'est envoyé, l'appli marche quand même.
export const mailOn = () => Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
const SITE = () => process.env.SITE_URL || 'https://app.hmzdrive.com';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendMail({ to, subject, html, replyTo }) {
  if (!mailOn() || !to) return false;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, html, reply_to: replyTo || undefined }),
  }).catch(() => null);
  return Boolean(r?.ok);
}

// Gabarit des e-mails clients : même univers que l'appli (en-tête nuit, détail champagne, bouton encre).
const layout = (title, body, cta) => `<!doctype html><html lang="fr"><body style="margin:0;background:#eef0f3;font-family:Arial,Helvetica,sans-serif;color:#14181b">
<div style="max-width:540px;margin:0 auto;padding:24px 16px">
<div style="background:#0f1318;border-radius:20px 20px 0 0;padding:26px 26px 22px;border-bottom:2px solid #c8a35f">
<div style="font-size:13px;color:#c8a35f;letter-spacing:.04em;margin-bottom:10px">Votre chauffeur privé</div>
<h1 style="font-size:26px;line-height:1.15;margin:0;color:#f4f1ea;font-weight:bold">${esc(title)}</h1></div>
<div style="background:#ffffff;border-radius:0 0 20px 20px;padding:24px 26px;font-size:15px;line-height:1.55">${body}
${cta ? `<p style="margin:22px 0 0"><a href="${cta.href}" style="background:#0f1318;color:#f4f1ea;text-decoration:none;padding:14px 20px;border-radius:14px;display:inline-block;font-weight:bold">${esc(cta.label)}</a></p>` : ''}
</div><p style="font-size:12px;color:#6f7880;text-align:center;margin:16px 0 0">Réservation directe avec votre chauffeur, paiement à bord</p></div></body></html>`;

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

export async function mailRefused(bookingId, cancelled = false) {
  const c = await context(bookingId); if (!c?.email) return;
  const why = c.b.refuse_reason ? `<p>Motif : <b>${esc(c.b.refuse_reason)}</b></p>` : '';
  await sendMail({ to: c.email, replyTo: c.driverEmail, subject: cancelled ? `Course annulée : ${c.when}` : `Course non disponible : ${c.when}`, html: layout(cancelled ? 'Votre course est annulée' : 'Votre chauffeur n’est pas disponible',
    `<p>${esc(c.driver)} ${cancelled ? 'a dû annuler' : 'ne peut pas assurer'} votre course <b>${esc(c.when)}</b> (${esc(c.b.from_address)} → ${esc(c.b.to_address)}).</p>${why}<p>Vous pouvez faire une nouvelle demande à un autre horaire.</p>`,
    { href: `${SITE()}/suivi/${c.b.id}`, label: 'Voir ma demande' }) });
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
    `<p>Voici votre ${doc.type === 'note' ? 'note' : 'facture'} pour la course du ${esc(c.when)} (${esc(doc.total_ttc)} €).</p><p>Le trajet vous a plu ? <a href="${SITE()}/suivi/${c.b.id}#avis">Notez votre chauffeur en 10 secondes</a> : ça l’aide beaucoup.</p>`,
    { href: `${SITE()}/note/${doc.id}`, label: 'Voir et télécharger' }) });
}

export async function mailReminder(bookingId) {
  const c = await context(bookingId); if (!c?.email) return false;
  return sendMail({ to: c.email, replyTo: c.driverEmail, subject: `Rappel : votre course demain`, html: layout('À demain !',
    `<p>Rappel : ${esc(c.driver)} vient vous chercher <b>${esc(c.when)}</b>.</p><p>${esc(c.b.from_address)} → ${esc(c.b.to_address)}</p>`,
    { href: `${SITE()}/suivi/${c.b.id}`, label: 'Suivre ma course' }) });
}

// Invitation d'un chauffeur dans la flotte : lien pour choisir son mot de passe
export async function mailInvite({ to, firstName, company, link }) {
  await sendMail({ to, subject: 'Votre compte chauffeur HMZ Drive', html: layout('Bienvenue sur HMZ Drive',
    `<p>Bonjour ${esc(firstName || '')},</p><p>${esc(company)} vous a créé votre compte chauffeur HMZ Drive, et vous êtes déjà relié en collègue. Choisissez votre mot de passe pour ouvrir l’appli, puis complétez vos infos pro (SIRET, carte VTC, véhicule) : vous recevrez vos courses, votre bon de commande et vos notes directement dedans.</p><p style="color:#5b636b;font-size:13px">Ce lien est personnel et ne sert qu’une fois.</p>`,
    { href: link, label: 'Choisir mon mot de passe' }) });
}
