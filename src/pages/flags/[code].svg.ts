import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { loadData } from '../../lib/data-loader';
import feed from '../../../data/external-intelligence/ioc-feed.json';

export const getStaticPaths = (() => {
  const require = createRequire(import.meta.url);
  const flags = join(dirname(require.resolve('flag-icons/package.json')), 'flags', '4x3');
  const data = loadData();
  const codes = new Set([
    ...data.articles.flatMap((article) => article.affected_countries),
    ...data['threat-actors'].flatMap((actor) => actor.countries),
    // Daily IOC feed countries, so the feed's flags resolve too.
    ...feed.indicators.flatMap((indicator) => (indicator.country ? [indicator.country] : [])),
  ]);
  return [...codes].map((country) => {
    const code = country.toLowerCase();
    return {
      params: { code },
      props: { svg: readFileSync(join(flags, `${code}.svg`), 'utf8') },
    };
  });
}) satisfies GetStaticPaths;

export const GET: APIRoute<InferGetStaticPropsType<typeof getStaticPaths>> = ({ props }) =>
  new Response(props.svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
