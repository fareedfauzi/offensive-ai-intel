import { loadData } from '../src/lib/data-loader';

try {
  const data = loadData();
  for (const [name, rows] of Object.entries(data)) console.log(`${name}: ${rows.length} valid records`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
