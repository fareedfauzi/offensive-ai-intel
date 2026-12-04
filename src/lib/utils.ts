import type { Intelligence } from './schemas';
import { articlesRoute } from './routes';

export function path(relative = '') {
  return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${relative}`;
}

export function dateLabel(date: string, monthOnly = false) {
  return new Intl.DateTimeFormat('en', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
    ...(monthOnly ? {} : { day: 'numeric' }),
  }).format(new Date(date));
}

export function defang(value: string, type: string) {
  if (['md5', 'sha1', 'sha256'].includes(type)) return value;
  return value.replace(/^https?:/i, (scheme) => scheme.replace(/^http/i, 'hxxp'))
    .replaceAll('.', '[.]').replaceAll('@', '[@]')
    .replace(/:/g, (colon, offset, input) => input.slice(offset + 1, offset + 3) === '//' ? colon : '[:]');
}

export function lastUpdated(data: Intelligence) {
  const dates = [
    ...data.articles.map((row) => row.date),
    ...data.infrastructure.map((row) => row.last_verified),
    ...data.iocs.map((row) => row.date_added),
    ...data.tools.flatMap((row) => row.first_documented ? [row.first_documented] : []),
    ...data['threat-actors'].map((row) => row.first_reported),
    ...data.detections.map((row) => row.last_updated),
  ];
  return dates.sort().at(-1);
}

export function options(values: string[]): [string, string][] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b)).map((value) => [value, value]);
}

export function articleLink(fragment = '') {
  return path(articlesRoute + fragment);
}

export function articleQueryLink(filters: Partial<Record<string, string>>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return articleLink(params.size ? `?${params}` : '');
}

export function toolLink(tool: Intelligence['tools'][number]) {
  return tool.access ? path(`resources/#tool-${tool.id}`) : tool.url;
}
