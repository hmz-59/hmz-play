import { notFound } from 'next/navigation';
import { driver } from '@/lib/driver';
import Booking from './Booking';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const d = driver();
  return { title: `Réserver ${d.name} · chauffeur VTC` };
}

export default function Page({ params }) {
  const d = driver();
  if (params.slug.toLowerCase() !== d.slug) notFound();
  return <Booking d={{ name: d.name, car: d.car, city: d.city, slug: d.slug }} />;
}
