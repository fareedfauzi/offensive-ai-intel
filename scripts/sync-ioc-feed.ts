import { isIP } from 'node:net';
import { rename, unlink, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'csv-parse/sync';
import ipaddr from 'ipaddr.js';

const output = new URL('../data/external-intelligence/ioc.txt', import.meta.url);
const maxBytes = 5 * 1024 * 1024;

const sources = [
  { id: 'offensive-agency', format: 'plain', url: 'https://www.offensive.agency/api/v1/feeds/ips.txt' },
  { id: 'threatbook-artex', format: 'endpoint', url: 'https://threatbook.io/hubfs/Feeds/ARTEX.txt' },
  { id: 'threatbook-csai', format: 'endpoint', url: 'https://threatbook.io/hubfs/Feeds/CSAI.txt' },
  { id: 'artex-and-friends', format: 'plain', url: 'https://raw.githubusercontent.com/brunomarx/artex-and-friends/refs/heads/main/live/all.txt' },
  { id: 'wiz', format: 'wiz', url: 'https://raw.githubusercontent.com/wiz-sec-public/wiz-research-iocs/refs/heads/main/reports/agentic_attacks_in_the_wild_iocs.csv' },
] as const;

function normalizeIP(original: string) {
  const value = original.trim().replaceAll('[.]', '.').replaceAll('(.)', '.');
  if (!isIP(value) || value.includes('%')) return;
  const address = ipaddr.process(value);
  if (address.range() !== 'unicast') return;
  return address.toString();
}

function parsePlain(body: string) {
  return body.split(/\r?\n/).flatMap((line) => {
    const value = line.trim();
    const ip = !value.startsWith('#') && normalizeIP(value);
    return ip ? [ip] : [];
  });
}

function parseEndpoints(body: string) {
  return body.split(/\r?\n/).flatMap((line) => {
    const value = line.trim();
    if (!value || value.startsWith('#')) return [];
    const match = /^(?:\[([^\]]+)\]|([^:]+)):(\d{1,5})$/.exec(value);
    const port = match ? Number(match[3]) : 0;
    const ip = match && port >= 1 && port <= 65535 && normalizeIP(match[1] ?? match[2]);
    return ip ? [ip] : [];
  });
}

function parseWiz(body: string) {
  const [header, ...rows]: string[][] = parse(body, { bom: true, skip_empty_lines: true, max_record_size: 65_536 });
  if (header?.join(',') !== 'Type,Value,Description') throw new Error('Unexpected Wiz CSV header');
  return rows.flatMap(([type, value]) => {
    const ip = /^ip(?: address)?$/i.test(type.trim()) && normalizeIP(value);
    return ip ? [ip] : [];
  });
}

async function download(url: string) {
  const response = await fetch(url, {
    headers: { Accept: 'text/plain, text/csv;q=0.9' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length'));
  if (declared > maxBytes) throw new Error('Response exceeds size limit');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > maxBytes) throw new Error('Response is empty or exceeds size limit');
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function compareIPs(left: string, right: string) {
  const a = ipaddr.parse(left);
  const b = ipaddr.parse(right);
  if (a.kind() !== b.kind()) return a.kind() === 'ipv4' ? -1 : 1;
  const aa = a.toByteArray();
  const bb = b.toByteArray();
  for (let index = 0; index < aa.length; index++) if (aa[index] !== bb[index]) return aa[index] - bb[index];
  return 0;
}

export async function collectIocFeed() {
  const results = await Promise.all(sources.map(async (source) => {
    const body = await download(source.url);
    const values = source.format === 'plain' ? parsePlain(body)
      : source.format === 'endpoint' ? parseEndpoints(body) : parseWiz(body);
    const unique = new Set(values);
    if (!unique.size) throw new Error(`${source.id}: no valid public IP addresses`);
    console.log(`${source.id}: ${unique.size.toLocaleString('en-US')} IPs`);
    return unique;
  }));
  return [...new Set(results.flatMap((values) => [...values]))].sort(compareIPs);
}

async function main() {
  const indicators = await collectIocFeed();
  const temporary = new URL(`./ioc.${process.pid}.tmp`, output);
  try {
    await writeFile(temporary, `${indicators.join('\n')}\n`, { flag: 'wx' });
    await rename(temporary, output);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
  console.log(`combined: ${indicators.length.toLocaleString('en-US')} unique IPs`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
