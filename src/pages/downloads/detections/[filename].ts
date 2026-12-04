import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { loadData } from '../../../lib/data-loader';
import { formats } from '../../../lib/schemas';

export const getStaticPaths = (() => loadData().detections.map((row) => ({
  params: { filename: `${row.id}.${formats[row.format][1]}` },
  props: { rule: row.rule },
}))) satisfies GetStaticPaths;

export const GET: APIRoute<InferGetStaticPropsType<typeof getStaticPaths>> = ({ props }) =>
  new Response(props.rule, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
