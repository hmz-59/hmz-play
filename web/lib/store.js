// Data storage. On Vercel: an Upstash Redis database (added in one click from the Vercel "Storage" tab).
// Without it (local test), data lives in memory and disappears when the server restarts.
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = globalThis.__hmzMem || (globalThis.__hmzMem = new Map());

export const persistent = Boolean(url && token);

async function redis(...args) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  if (!r.ok) throw new Error(`Base de données : ${r.status}`);
  return (await r.json()).result;
}

export async function getJSON(key, fallback) {
  if (!persistent) return mem.has(key) ? JSON.parse(mem.get(key)) : fallback;
  const v = await redis('GET', key);
  return v ? JSON.parse(v) : fallback;
}

export async function setJSON(key, value) {
  if (!persistent) { mem.set(key, JSON.stringify(value)); return; }
  await redis('SET', key, JSON.stringify(value));
}
