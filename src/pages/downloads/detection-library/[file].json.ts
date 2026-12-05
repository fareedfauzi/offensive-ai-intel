import type { APIRoute, GetStaticPaths } from 'astro';
import { detectionSummaries, loadDetectionLibrary, rulesPerChunk } from '../../../lib/detection-library-data';

export const getStaticPaths: GetStaticPaths = () => {
  const { repositories, rules } = loadDetectionLibrary();
  const chunks = Array.from({ length: Math.ceil(rules.length / rulesPerChunk) }, (_, index) => ({
    params: { file: String(index) },
    props: { payload: rules.slice(index * rulesPerChunk, (index + 1) * rulesPerChunk) },
  }));
  return [
    { params: { file: 'index' }, props: { payload: { repositories, rules: detectionSummaries(rules) } } },
    ...chunks,
  ];
};

export const GET: APIRoute = ({ props }) => new Response(JSON.stringify(props.payload), {
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
});
