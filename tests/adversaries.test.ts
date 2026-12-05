import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  actorArticles,
  actorFields,
  actorProfile,
  actorSearchText,
  countValues,
  documentedTools,
  operationClass,
  profiles,
} from '../src/lib/adversaries';
import { isCountryCode } from '../src/lib/countries';
import { actorTypes, aiUseCategories, motivations } from '../src/lib/schemas';
import { loadData } from '../src/lib/data-loader';

const data = loadData();
const actors = data['threat-actors'];
const rows = profiles(data);
const articles = new Map(data.articles.map((article) => [article.id, article]));

test('every threat actor keeps a profile with its evidence intact', () => {
  assert.equal(rows.length, actors.length);
  assert.equal(new Set(rows.map(({ actor }) => actor.id)).size, actors.length);
  for (const { actor, reports, first } of rows) {
    assert.ok(reports > 0, `${actor.id} has no linked report`);
    assert.equal(reports, actor.articles.length);
    assert.equal(first, actor.first_reported);
  }
});

test('linked reports resolve, deduplicate and read oldest first', () => {
  for (const { actor, events } of rows) {
    for (const id of actor.articles) assert.ok(articles.has(id), `${actor.id} links missing article ${id}`);
    assert.equal(new Set(events.map(({ id }) => id)).size, events.length);
    assert.deepEqual(events.map(({ date }) => date), [...events.map(({ date }) => date)].sort());
    for (const event of events) assert.ok(event.threat_actors.includes(actor.name) || event.actors.includes(actor.id));
  }
});

test('knowledge base entries are split out of the article timeline', () => {
  for (const { events, knowledge } of rows) {
    assert.equal(knowledge.length, events.filter(({ section }) => section === 'knowledge').length);
    for (const entry of knowledge) assert.equal(entry.section, 'knowledge');
  }
});

test('latest AI usage is only claimed when it post-dates the first report', () => {
  for (const { first, latest, events } of rows) {
    if (latest) {
      assert.ok(latest > first, `${events[0].id} latest ${latest} is not after ${first}`);
      assert.equal(latest, events.at(-1)!.date);
    }
  }
  const single = actorProfile({ ...actors[0], first_reported: '2030-01-01', articles: [actors[0].articles[0]] }, data);
  assert.equal(single.latest, undefined);
});

test('operation class follows the linked reporting and stays unset when unclassified', () => {
  const article = (category: string, id: string) => ({ ...data.articles[0], id, category }) as (typeof data.articles)[number];
  assert.equal(operationClass([article('assisted', 'a')]), 'assisted');
  assert.equal(operationClass([article('agentic', 'a'), article('autonomous', 'b')]), 'agentic');
  assert.equal(operationClass([article('assisted', 'a'), article('agentic', 'b')]), 'mixed');
  assert.equal(operationClass([article('uncategorized', 'a')]), undefined);
  assert.equal(operationClass([]), undefined);
  for (const { operation, events } of rows) {
    const classified = events.some(({ category }) => category !== 'uncategorized');
    assert.equal(!!operation, classified);
  }
});

test('filter fields only carry values that exist in the option lists', () => {
  const validated = new Set((Object.keys(motivations) as string[]));
  for (const row of rows) {
    const fields = actorFields(row);
    assert.equal(typeof fields.name, 'string');
    assert.ok(Array.isArray(fields.country));
    for (const code of fields.country) assert.ok(isCountryCode(code), `${row.actor.id}: ${code}`);
    assert.ok(!fields.type || fields.type in actorTypes);
    assert.ok(!fields.motivation || validated.has(fields.motivation));
    assert.ok(!fields.operation || ['assisted', 'agentic', 'mixed'].includes(fields.operation));
    for (const key of fields.use) assert.ok(key in aiUseCategories, `${row.actor.id}: ${key}`);
    assert.equal(Number(fields.reports), row.reports);
    assert.equal(fields.updated, row.latest ?? row.first);
  }
});

test('search text covers names, aliases, tools and reported titles', () => {
  const muddy = rows.find(({ actor }) => actor.id === 'muddywater')!;
  const text = actorSearchText(muddy).toLowerCase();
  for (const term of [muddy.actor.name, 'temp.zagros', 'muddycoast', 'google gemini']) {
    assert.ok(text.includes(term.toLowerCase()), `missing ${term}`);
  }
  for (const { actor, events } of rows) {
    const haystack = actorSearchText({ actor, events } as (typeof rows)[number]);
    for (const alias of actor.aliases) assert.ok(haystack.includes(alias));
  }
});

test('analytics counts agree with a direct filter over the dataset', () => {
  const uses = countValues(rows, ({ actor }) => actor.ai_use);
  assert.equal(uses.reduce((sum, [, value]) => sum + value, 0), rows.reduce((sum, { actor }) => sum + actor.ai_use.length, 0));
  const [top] = uses;
  assert.equal(top[1], rows.filter(({ actor }) => actor.ai_use.includes(top[0] as never)).length);

  const tools = documentedTools(rows);
  assert.equal([...tools].length, new Set(actors.flatMap(({ services }) => services)).size);
});

test('actor article lookup ignores ids that are not in the archive', () => {
  const actor = { ...actors[0], articles: [...actors[0].articles, 'not-a-real-article'] };
  const found = actorArticles(actor, data.articles);
  assert.equal(found.length, actors[0].articles.length);
  assert.ok(found.every(({ id }) => articles.has(id)));
});
