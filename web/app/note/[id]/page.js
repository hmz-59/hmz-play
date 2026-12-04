'use client';
import { useEffect, useState } from 'react';
import DocView from '@/components/DocView';

export default function PublicDoc({ params }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    fetch(`/api/public-doc?id=${params.id}`).then((r) => r.json()).then(setS).catch(() => setS({ error: 'Pas de connexion' }));
  }, [params.id]);
  if (!s) return null;
  if (s.error) return <div style={{ padding: 24 }}>Document introuvable.</div>;
  return <DocView x={s.doc} sel={s.seller || {}} back={false} />;
}
