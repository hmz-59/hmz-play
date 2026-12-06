export default function sitemap() {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://hmz-pro-beta.vercel.app';
  return ['', '/chauffeurs', '/etablissements', '/particuliers', '/tarifs', '/mentions-legales', '/conditions', '/confidentialite'].map((p, i) => ({ url: `${site}${p}`, changeFrequency: 'weekly', priority: i === 0 ? 1 : 0.8 }));
}
