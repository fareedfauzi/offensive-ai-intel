import type { APIRoute } from 'astro';
import { navigation } from '../lib/routes';
import { path } from '../lib/utils';

export const GET: APIRoute = ({ site }) => {
  const urls = navigation.map(([, route]) => `<url><loc>${new URL(path(route), site)}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
