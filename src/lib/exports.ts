import type { Intelligence } from './schemas';
import { defang } from './utils';

const columns = [
  'id', 'indicator', 'type', 'campaign', 'actor', 'tool', 'article',
  'first_seen', 'date_added', 'reference', 'notes',
] as const;

function csvCell(value = '') {
  const formula = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value);
  return `"${(formula ? "'" + value : value).replaceAll('"', '""')}"`;
}

export function generateExports(iocs: Intelligence['iocs'], classification?: string) {
  const rows = iocs.map((row) => ({ ...row, indicator: defang(row.indicator, row.type), classification }));
  const fields = classification ? [...columns, 'classification' as const] : columns;
  const csv = [fields.join(','), ...rows.map((row) => fields.map((column) => csvCell(row[column])).join(','))];
  return { csv: csv.join('\r\n') + '\r\n', json: JSON.stringify(rows, null, 2) + '\n' };
}
