import { notFound } from 'next/navigation';
import { driverBySlug, publicDriver } from '@/lib/db';
import Booking from './Booking';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const d = await driverBySlug(params.slug);
  return { title: d ? `Réserver ${d.firstName} · chauffeur privé` : 'Chauffeur introuvable' };
}

export default async function Page({ params }) {
  const d = await driverBySlug(params.slug);
  if (!d) notFound();
  return <Booking d={publicDriver(d)} />;
}
