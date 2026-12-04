import type { APIRoute } from 'astro';
import { path } from '../lib/utils';

export const GET: APIRoute = ({ site }) => new Response(
  `User-agent: *\nAllow: /\nSitemap: ${new URL(path('sitemap.xml'), site)}\n`,
  { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
);
