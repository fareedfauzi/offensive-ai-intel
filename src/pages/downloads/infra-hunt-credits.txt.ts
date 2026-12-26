import type { APIRoute } from 'astro';
import { loadData } from '../../lib/data-loader';

const additionalSources = [
  'Additional sources',
  'https://scanmalware.com/blog/agentic-hacking-frameworks',
  'https://blog.gitguardian.com/ai-pentesting-tools-beyond-artex/',
  'https://censys.com/blog/artex-agentic-asbestos/',
  'https://www.offensive.agency/ — RansomLook Team, ONYPHE ctiscan queries from agentlook/signatures/sigs.yaml, CC BY 4.0 (fingerprints taken from the Athar rule set stay under the Detection Rule License 1.1)',
].join('\n');

export const GET: APIRoute = () => {
  const rows = loadData().infrastructure.filter(({ author }) => author);
  const credits = rows.map(({ id, family, name, platform, author, reference, license, license_url }) =>
    [
      `${family} — ${name} (${platform})`,
      `Catalog ID: ${id}`,
      `Author: ${author}`,
      reference && `Original: ${reference}`,
      license_url && `${license ?? 'Detection Rule License 1.1'}: ${license_url}`,
    ].filter(Boolean).join('\n'),
  );
  return new Response(['Infra Hunt rule credits', additionalSources, ...credits].join('\n\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
