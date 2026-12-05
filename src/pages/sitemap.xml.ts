import type { APIRoute } from 'astro';
import { directoryCategoryRoute, navigation } from '../lib/routes';
import { directoryCategories } from '../lib/schemas';
import { path } from '../lib/utils';

export const GET: APIRoute = ({ site }) => {
  const routes = ['dashboard/infrastructure/', 'feeds/infrastructure/', 'feeds/sources/', ...navigation.map(([, route]) => route), ...Object.keys(directoryCategories).map(directoryCategoryRoute)];
  const urls = routes.map((route) => `<url><loc>${new URL(path(route), site)}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
