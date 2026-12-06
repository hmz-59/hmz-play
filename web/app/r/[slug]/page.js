import { notFound } from 'next/navigation';
import { driverBySlug } from '@/lib/db';
import { configured } from '@/lib/supa';
import Booking from './Booking';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props) {
  const params = await props.params;
  const d = configured ? await driverBySlug(params.slug) : null;
  return { title: d ? `Réserver ${d.public.name} · chauffeur privé` : 'Chauffeur introuvable' };
}

export default async function Page(props) {
  const params = await props.params;
  const d = configured ? await driverBySlug(params.slug) : null;
  if (!d) notFound();
  return <Booking d={d.public} />;
}
