import crypto from 'crypto';
import { serviceClient } from './supa';

// Pièces demandées pour vérifier un chauffeur. « taxi » et « vtc » ne demandent pas tout à fait les mêmes.
export const DOCS = [
  { kind: 'carte_pro_recto', label: 'Carte professionnelle (recto)', for: ['vtc', 'taxi'], expires: true },
  { kind: 'carte_pro_verso', label: 'Carte professionnelle (verso)', for: ['vtc', 'taxi'] },
  { kind: 'permis', label: 'Permis de conduire', for: ['vtc', 'taxi'] },
  { kind: 'carte_grise', label: 'Carte grise du véhicule', for: ['vtc', 'taxi'] },
  { kind: 'assurance', label: 'Attestation d’assurance transport de personnes', for: ['vtc', 'taxi'], expires: true },
  { kind: 'photo_vehicule', label: 'Photo du véhicule, plaque visible', for: ['vtc', 'taxi'] },
  { kind: 'photo_profil', label: 'Photo de vous (visage)', for: ['vtc', 'taxi'] },
  // anti-usurpation : la personne qui crée le compte tient elle-même sa carte pro
  { kind: 'selfie_carte', label: 'Photo de vous tenant votre carte professionnelle, visage et carte bien lisibles', for: ['vtc', 'taxi'] },
  { kind: 'registre_vtc', label: 'Attestation d’inscription au registre VTC', for: ['vtc'] },
  { kind: 'ads', label: 'Autorisation de stationnement (ADS)', for: ['taxi'] },
  { kind: 'rc_pro', label: 'Attestation RC professionnelle (facultatif)', for: ['vtc', 'taxi'], optional: true },
];
export const docsFor = (kind) => DOCS.filter((d) => d.for.includes(kind === 'taxi' ? 'taxi' : 'vtc'));

const MAX = 8 * 1024 * 1024;
// Reconnaît le vrai type du fichier par ses premiers octets (on ne fait pas confiance au nom ni au navigateur).
export function sniff(buf) {
  const b = buf.subarray(0, 16);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png'];
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return ['image/webp', 'webp'];
  if (b.subarray(0, 5).toString() === '%PDF-') return ['application/pdf', 'pdf'];
  const ftyp = b.subarray(4, 12).toString();
  if (/^ftyp(heic|heix|mif1|msf1|heif)/.test(ftyp)) return ['image/heic', 'heic'];
  return null;
}

export async function saveDocument(uid, kind, file, expires) {
  const def = DOCS.find((d) => d.kind === kind);
  if (!def) throw new Error('Type de pièce inconnu');
  if (!file || typeof file.arrayBuffer !== 'function') throw new Error('Fichier manquant');
  if (file.size > MAX) throw new Error('Fichier trop lourd (8 Mo maximum)');
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > MAX || buf.length < 100) throw new Error('Fichier invalide');
  const type = sniff(buf);
  if (!type) throw new Error('Format accepté : photo (JPG, PNG, HEIC) ou PDF');
  if (type[0] === 'application/pdf' && /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction)\b/.test(buf.toString('latin1'))) throw new Error('Ce PDF contient du contenu actif : envoie une photo ou un PDF simple');
  const exp = def.expires && /^\d{4}-\d{2}-\d{2}$/.test(String(expires || '')) ? expires : null;
  const svc = serviceClient();
  const path = `${uid}/${kind}-${crypto.randomUUID()}.${type[1]}`;
  const { error } = await svc.storage.from('driver-docs').upload(path, buf, { contentType: type[0], upsert: false });
  if (error) throw new Error('Envoi impossible, réessaie');
  const { data: old } = await svc.from('driver_documents').select('path').eq('driver_id', uid).eq('kind', kind).maybeSingle();
  await svc.from('driver_documents').upsert({
    driver_id: uid, kind, path, mime: type[0], size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    expires_on: exp, status: 'pending', reason: null, uploaded_at: new Date().toISOString(), reviewed_at: null, reviewed_by: null,
  }, { onConflict: 'driver_id,kind' });
  if (old?.path && old.path !== path) await svc.storage.from('driver-docs').remove([old.path]);
  await svc.from('driver_verification').upsert({ driver_id: uid, status: 'pending', updated_at: new Date().toISOString() });
}

export async function verificationOf(uid, kind) {
  const svc = serviceClient();
  const [{ data: docs }, { data: v }] = await Promise.all([
    svc.from('driver_documents').select('kind, status, reason, expires_on, uploaded_at').eq('driver_id', uid),
    svc.from('driver_verification').select('status, note, verified_at').eq('driver_id', uid).maybeSingle(),
  ]);
  const list = docsFor(kind).map((d) => ({ ...d, doc: (docs || []).find((x) => x.kind === d.kind) || null }));
  const missing = list.filter((d) => !d.optional && !d.doc).length;
  return { status: v?.status || 'none', note: v?.note || '', verifiedAt: v?.verified_at || null, missing, list };
}
