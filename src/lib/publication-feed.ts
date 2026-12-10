import { loadData } from './data-loader';
import { articlesRoute, knowledgeRoute } from './routes';
import { path } from './utils';

export const publicationFeeds = {
  articles: {
    title: 'Offensive AI Threat Intelligence — Articles',
    route: articlesRoute,
    description: 'Incident reports and threat intelligence on AI-enabled offensive cyber operations.',
  },
  knowledge: {
    title: 'Offensive AI Threat Intelligence — Knowledge Base',
    route: knowledgeRoute,
    description: 'Research and defensive analysis on AI-enabled offensive cyber operations.',
  },
} as const;

export type PublicationFeed = keyof typeof publicationFeeds;

export function publicationFeedPath(feed: PublicationFeed) {
  return path(`${publicationFeeds[feed].route}rss.xml`);
}

function xml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function publicationFeedResponse(feed: PublicationFeed, site: URL | undefined) {
  const { title, route, description } = publicationFeeds[feed];
  const channel = new URL(path(route), site);
  const self = new URL(publicationFeedPath(feed), site);
  const entries = loadData().articles
    .filter(({ section }) => (section === 'knowledge') === (feed === 'knowledge'))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  const items = entries.map((entry) => {
    const entryUrl = entry.url ?? new URL(`${path(route)}#${entry.id}`, site).href;
    return `    <item>
      <title>${xml(entry.title)}</title>
      <link>${xml(entryUrl)}</link>
      <guid isPermaLink="false">${xml(`urn:offensive-ai-intel:publication:${entry.id}`)}</guid>
      <pubDate>${new Date(entry.date).toUTCString()}</pubDate>
      <description>${xml(`${entry.publisher} — ${entry.description}`)}</description>
    </item>`;
  }).join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(title)}</title>
    <link>${xml(channel.href)}</link>
    <description>${xml(description)}</description>
    <language>en</language>
    <atom:link href="${xml(self.href)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
