import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { readHuntHosts } from '../scripts/sync-ioc-feed';

test('ARTEX hunt hosts are attributed per engine and invalid addresses are dropped', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hunt-'));
  const file = join(dir, 'artex-hunt.json');
  await writeFile(file, JSON.stringify({
    hits: [
      { platform: 'Shodan', ip: '125.77.158.64' },
      { platform: 'Shodan', ip: '125.77.158.64' },
      { platform: 'ZoomEye', ip: '8.8.8.8' },
      { platform: 'urlscan', ip: '1.1.1.1' },
      { platform: 'Shodan', ip: '10.0.0.1' },
      { platform: 'Shodan', ip: 'not-an-ip' },
      { platform: 'Shodan', ip: '9.9.9[.]9' },
      { platform: 'Unknown', ip: '4.4.4.4' },
    ],
  }));
  const byEngine = await readHuntHosts(pathToFileURL(file));
  assert.deepEqual([...byEngine.get('artex-hunt-shodan')!], ['125.77.158.64', '9.9.9.9']);
  assert.deepEqual([...byEngine.get('artex-hunt-zoomeye')!], ['8.8.8.8']);
  assert.deepEqual([...byEngine.get('artex-hunt-urlscan')!], ['1.1.1.1']);
  assert.deepEqual([...byEngine.get('artex-hunt-fofa')!], []);
  assert.equal([...byEngine.values()].flatMap((hosts) => [...hosts]).includes('4.4.4.4'), false);
});

test('a missing hunt file yields empty engine sets instead of failing the sync', async () => {
  const byEngine = await readHuntHosts(pathToFileURL(join(tmpdir(), 'no-such-hunt-file.json')));
  assert.equal(byEngine.size, 0);
});
