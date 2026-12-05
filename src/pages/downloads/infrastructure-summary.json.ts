import type { APIRoute } from 'astro';
import { publicSummary } from '../../lib/infrastructure-feeds';
import { loadInfrastructureSnapshot } from '../../lib/infrastructure-snapshot';

export const GET: APIRoute = () => new Response(
  JSON.stringify(publicSummary(loadInfrastructureSnapshot()), null, 2),
  { headers: { 'Content-Type': 'application/json; charset=utf-8' } },
);
