import type { APIRoute } from 'astro';
import { loadData } from '../../lib/data-loader';
import { generateExports } from '../../lib/exports';

export const GET: APIRoute = () => new Response(generateExports(loadData().iocs).csv, {
  headers: { 'Content-Type': 'text/csv; charset=utf-8' },
});
