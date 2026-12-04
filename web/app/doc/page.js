'use client';
import { useEffect, useState } from 'react';
import { fetchDriver } from '@/lib/carkey';
import DocView from '@/components/DocView';

export default function Doc() {
  const [s, setS] = useState(null);
  useEffect(() => {
    const n = new URLSearchParams(location.search).get('n');
    fetchDriver().then((r) => {
      if (!r.data) return setS({ error: 'Connecte-toi pour voir ce document.' });
      const x = r.data.docs.find((y) => y.num === n);
      setS(x ? { x } : { error: 'Document introuvable.' });
    });
  }, []);
  if (!s) return null;
  if (s.error) return <div style={{ padding: 24 }}>{s.error}</div>;
  return <DocView x={s.x} sel={s.x.seller || {}} />;
}
