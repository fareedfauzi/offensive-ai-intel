import type { APIRoute } from 'astro';
import { actorRoute, directoryCategoryRoute, navigation } from '../lib/routes';
import { directoryCategories } from '../lib/schemas';
import { loadData } from '../lib/data-loader';
import { path } from '../lib/utils';

export const GET: APIRoute = ({ site }) => {
  const routes = [
    'dashboard/infrastructure/', 'dashboard/feeds/', 'dashboard/detections/',
    // External links (the IOC feed on GitHub Pages) belong to another site, so they stay out of this sitemap.
    ...navigation.map(([, route]) => route).filter((route) => !/^https?:\/\//.test(route)),
    ...Object.keys(directoryCategories).map(directoryCategoryRoute),
    ...loadData()['threat-actors'].map(({ id }) => actorRoute(id)),
  ];
  const urls = routes.map((route) => `<url><loc>${new URL(path(route), site)}</loc></url>`);
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
