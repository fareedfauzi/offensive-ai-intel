import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { parse } from 'yaml';
import { schemas, type Dataset, type Intelligence } from './schemas';

const files = Object.keys(schemas) as Dataset[];

function indicatorKey({ type, indicator }: Intelligence['iocs'][number]) {
  switch (type) {
    case 'url':
      return new URL(indicator).href;
    case 'ipv6':
      return new URL(`http://[${indicator}]`).hostname;
    case 'domain':
      return indicator.toLowerCase().replace(/\.$/, '');
    case 'email': {
      const [local, host] = indicator.split('@');
      return `${local}@${host.toLowerCase()}`;
    }
    case 'other':
      return indicator;
    default:
      return indicator.toLowerCase();
  }
}

export function loadData(directory = pathToFileURL(resolve('data') + '/')): Intelligence {
  const errors: string[] = [];
  const data = Object.fromEntries(files.map((file) => [file, []])) as unknown as Intelligence;
  for (const file of files) {
    const label = `data/${file}.yaml`;
    try {
      const rows: unknown = parse(readFileSync(new URL(`${file}.yaml`, directory), 'utf8'));
      if (!Array.isArray(rows)) {
        errors.push(`${label}: expected a YAML list`);
        continue;
      }
      const seen = new Set<string>();
      for (const [index, row] of rows.entries()) {
        const context = `${label} record ${index + 1}${typeof row?.id === 'string' ? ` (${row.id})` : ''}`;
        const result = schemas[file].safeParse(row);
        if (!result.success) {
          for (const issue of result.error.issues) {
            errors.push(`${context}, ${issue.path.join('.') || 'record'}: ${issue.message}`);
          }
          continue;
        }
        if (seen.has(result.data.id)) errors.push(`${context}: duplicate ID`);
        seen.add(result.data.id);
        (data[file] as (typeof result.data)[]).push(result.data);
      }
    } catch (error) {
      errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const ids = Object.fromEntries(files.map((file) => [file, new Set(data[file].map(({ id }) => id))]));
  const validate = (file: Dataset, id: string, target: Dataset, references: (string | undefined)[]) => {
    for (const reference of references) {
      if (reference && !ids[target].has(reference)) {
        errors.push(`data/${file}.yaml (${id}): unknown ${target} ID "${reference}"`);
      }
    }
  };
  const duplicate = (file: Dataset, id: string, key: string, seen: Set<string>, field: string) => {
    if (seen.has(key)) errors.push(`data/${file}.yaml (${id}): duplicate ${field}`);
    seen.add(key);
  };
  const articleUrls = new Set<string>();
  for (const row of data.articles) {
    if (row.url) {
      const url = new URL(row.url);
      url.hash = '';
      duplicate('articles', row.id, url.href, articleUrls, 'article URL');
    }
    validate('articles', row.id, 'threat-actors', row.actors);
    validate('articles', row.id, 'tools', row.tools);
  }
  const indicators = new Set<string>();
  for (const row of data.iocs) {
    duplicate('iocs', row.id, `${row.type}:${indicatorKey(row)}`, indicators, 'IOC');
    validate('iocs', row.id, 'articles', [row.article, ...row.supporting_articles]);
    validate('iocs', row.id, 'tools', [row.tool]);
    validate('iocs', row.id, 'threat-actors', [row.actor]);
  }
  for (const row of data.infrastructure) validate('infrastructure', row.id, 'tools', [row.tool]);
  const catalogNames = new Set<string>();
  for (const row of data.tools) {
    if (row.access) {
      duplicate('tools', row.id, row.name.toLowerCase(), catalogNames, 'catalog name');
    }
    validate('tools', row.id, 'articles', row.articles);
  }
  const directoryUrls = new Set<string>();
  for (const row of data.directory) {
    const url = new URL(row.url);
    url.hash = '';
    duplicate('directory', row.id, url.href, directoryUrls, 'URL');
  }
  for (const row of data['threat-actors']) validate('threat-actors', row.id, 'articles', row.articles);
  for (const row of data['detection-packs']) validate('detection-packs', row.id, 'tools', row.tools);
  for (const row of data.detections) {
    validate('detections', row.id, 'tools', [row.tool]);
    validate('detections', row.id, 'articles', [row.article]);
  }
  if (errors.length) throw new Error(`Intelligence data validation failed:\n${errors.join('\n')}`);
  return data;
}
