export default function robots() {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://hmz-pro-beta.vercel.app';
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/app', '/admin', '/hotel', '/api/', '/client', '/connexion', '/relier', '/voiture', '/doc', '/bon', '/r/'] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
