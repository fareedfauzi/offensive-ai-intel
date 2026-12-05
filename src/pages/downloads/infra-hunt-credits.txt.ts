import type { APIRoute } from 'astro';
import { loadData } from '../../lib/data-loader';

export const GET: APIRoute = () => {
  const rows = loadData().infrastructure.filter(({ author }) => author);
  const credits = rows.map(({ id, family, name, platform, author, reference, license_url }) =>
    [
      `${family} — ${name} (${platform})`,
      `Catalog ID: ${id}`,
      `Author: ${author}`,
      reference && `Original rule: ${reference}`,
      license_url && `Detection Rule License 1.1: ${license_url}`,
    ].filter(Boolean).join('\n'),
  );
  return new Response(['Infra Hunt rule credits', ...credits].join('\n\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
