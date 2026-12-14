export default function robots() {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.hmzdrive.com';
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/app', '/hotel', '/api/', '/client', '/connexion', '/relier', '/voiture', '/doc', '/bon', '/r/'] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
