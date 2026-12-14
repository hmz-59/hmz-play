import { notFound } from 'next/navigation';
import { driverBySlug } from '@/lib/db';
import { configured } from '@/lib/supa';
import Booking from './Booking';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props) {
  const params = await props.params;
  const d = configured ? await driverBySlug(params.slug) : null;
  // l'icône ajoutée depuis cette page ouvre l'appli client sur CE chauffeur (et non l'espace chauffeur)
  const slug = String(params.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  return { title: d ? `Réserver ${d.public.name} · chauffeur privé` : 'Chauffeur introuvable', manifest: `/m?d=${slug}`, appleWebApp: { capable: true, title: 'HMZ Drive', statusBarStyle: 'black' } };
}

export default async function Page(props) {
  const params = await props.params;
  const d = configured ? await driverBySlug(params.slug) : null;
  if (!d) notFound();
  return <Booking d={d.public} />;
}
