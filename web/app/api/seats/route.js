import { NextResponse } from 'next/server';
import { seatsLeft } from '@/lib/billing';
import { configured } from '@/lib/supa';

export const revalidate = 60;

export async function GET() {
  const left = configured ? await seatsLeft() : null;
  return NextResponse.json({ left });
}
