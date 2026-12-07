import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';
import { partnerSnapshot } from '@/lib/partner';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const MAX = 2 * 1024 * 1024;

// Type réel du fichier (pas celui annoncé par le navigateur) : PNG, JPEG ou WebP uniquement.
function sniff(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ['image/png', 'png'];
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return ['image/webp', 'webp'];
  return null;
}

// Logo ou photo de couverture de l'établissement (administrateur uniquement).
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'brand-upload', 20, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const { data: { user } } = await (await userClient()).auth.getUser();
  if (!user) return unauthorized();
  const svc = serviceClient();
  const { data: pm } = await svc.from('partner_members').select('partner_id, is_admin').eq('user_id', user.id).limit(1).maybeSingle();
  if (!pm?.is_admin) return NextResponse.json({ error: 'Réservé à l’administrateur de l’établissement' }, { status: 403 });
  const form = await req.formData().catch(() => null);
  const kind = form?.get('kind') === 'cover' ? 'cover' : 'logo';
  const file = form?.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') return NextResponse.json({ error: 'Image manquante' }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: 'Image trop lourde (2 Mo maximum)' }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || buf.length > MAX) return NextResponse.json({ error: 'Format accepté : PNG, JPG ou WebP' }, { status: 400 });
  const path = `${pm.partner_id}/${kind}-${randomUUID()}.${type[1]}`;
  const { error } = await svc.storage.from('brand').upload(path, buf, { contentType: type[0], upsert: false, cacheControl: '31536000' });
  if (error) return NextResponse.json({ error: 'Envoi impossible, réessayez' }, { status: 500 });
  const url = svc.storage.from('brand').getPublicUrl(path).data.publicUrl;
  const col = kind === 'cover' ? 'cover_url' : 'logo_url';
  const { data: old } = await svc.from('partners').select(col).eq('id', pm.partner_id).single();
  await svc.from('partners').update({ [col]: url }).eq('id', pm.partner_id);
  const prev = old?.[col] && old[col].split('/brand/')[1];
  if (prev) await svc.storage.from('brand').remove([prev]).catch(() => {});
  return NextResponse.json(await partnerSnapshot(user.id, user));
}
