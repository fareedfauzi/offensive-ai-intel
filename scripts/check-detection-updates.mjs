import { execFile } from 'node:child_process';
import { appendFile, readdir, readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const readJson = async (filename) => JSON.parse(await readFile(new URL(`../data/${filename}`, import.meta.url), 'utf8'));
const libraries = (await readdir(new URL('../data/', import.meta.url))).filter((name) => /^detection-library(?:-[\w-]+)?\.json$/.test(name)).sort();
const [libraryParts, references] = await Promise.all([
  Promise.all(libraries.map(readJson)), readJson('detection-references.json'),
]);
const repositories = libraryParts.flatMap((part) => part.repositories);
const shaPattern = /^[a-f0-9]{40}$/;

const results = await Promise.all([...repositories, ...references].map(async ({ repo, commit }) => {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !shaPattern.test(commit)) {
    throw new Error('Invalid detection repository metadata');
  }
  const url = `https://github.com/${repo}`;
  try {
    const { stdout } = await run('git', ['ls-remote', '--exit-code', url, 'HEAD'], {
      timeout: 20000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    const [head] = stdout.trim().split(/\s+/);
    if (!shaPattern.test(head)) throw new Error('Invalid HEAD');
    const compare = `[${commit.slice(0, 7)} → ${head.slice(0, 7)}](${url}/compare/${commit}...${head})`;
    return { repo, url, detail: head === commit ? 'Current' : `Review upstream changes ${compare}` };
  } catch {
    return { repo, url, detail: 'Unable to check upstream HEAD', failed: true };
  }
}));

const summary = [
  '## Detection catalog source checks',
  '',
  '| Repository | Result |',
  '| --- | --- |',
  ...results.map(({ repo, url, detail }) => `| [${repo}](${url}) | ${detail} |`),
  '',
].join('\n');

console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
if (results.some(({ failed }) => failed)) process.exitCode = 1;
