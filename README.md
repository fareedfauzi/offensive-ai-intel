# Offensive AI Intelligence

Tracking the evolution of AI-enabled offensive cyber operations. This is a static, open threat intelligence publication for source-backed reporting, infrastructure hunting, indicators, resources, threat actors, and defensive detections.

**Project site** · <https://fareedfauzi.github.io/offensive-ai-intel/>

## Local development

Use Node.js 24 LTS and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:4321/offensive-ai-intel/`.

```sh
npm run validate
npm run check
npm test
npm run build
npm run preview
```

The production build validates all YAML and produces HTML, downloads, and a sitemap in `dist/`. The preview uses the same project base path.

## RSS feeds

Subscribe in an RSS reader to [Articles](https://fareedfauzi.github.io/offensive-ai-intel/articles/rss.xml) or [Knowledge Base](https://fareedfauzi.github.io/offensive-ai-intel/knowledge-base/rss.xml). Both feeds are generated from the editorial dataset on each site build. Entries include a short summary and link to the original publication.

## Repository layout

| Path | Purpose |
| --- | --- |
| `data/` | Editorial records grouped by dataset |
| `src/pages/` | Articles, Dashboard, six intelligence sections, the Directory, and static endpoints |
| `src/components/`, `src/layouts/` | Shared Astro presentation and progressive enhancement |
| `src/lib/` | Zod schemas, validation, search, and export formatting |
| `scripts/`, `tests/` | Validation CLI and regression checks |
| `docs/` | Editorial guidelines, schema reference, and future collection design |
| `.github/workflows/deploy.yml` | Build, validation, and GitHub Pages deployment |

Astro renders the content at build time. Tailwind and shared CSS handle presentation. Small browser scripts enhance pages with filtering, tabs, and clipboard controls. The Directory at `/directory/` collects AI security tooling into categories: offensive agents, commercial platforms, MCP servers, models, benchmarks and guardrails. The index shows the categories with their sizes and opens one page per category, so no single page has to carry the full inventory. It is an inventory rather than an assessment: descriptions are condensed from each project's own README, repository about text or site metadata, inclusion is not an endorsement, and an entry can sit in more than one category. Font licenses are in [public/licenses](public/licenses). The Dashboard has four views: Threat Activity on the homepage, Infrastructure Intelligence at `/dashboard/infrastructure/`, Feed Intelligence at `/dashboard/feeds/`, and Detection Intelligence at `/dashboard/detections/`. Each is a separate static page with its own URL, so loading one never renders the others, and the tab strip plus the `#threat`, `#infrastructure`, `#feeds` and `#detection` aliases move between them. Filters run in the browser, and dashboard links open matching articles with shareable query parameters. Counts represent articles or metadata mentions, and correlation charts report article-level co-occurrence. The article timeline is at `/articles/` under the project base path. There is no database, backend, visitor tracking, external font service, or live scanning.

## Add intelligence

Edit the relevant YAML list in `data/`, validate it, and open a pull request. Stable IDs connect related records. See the [content guide](docs/CONTENT_GUIDE.md), [data schema](docs/DATA_SCHEMA.md), and [contribution guide](CONTRIBUTING.md).

The Adversary directory at `/adversaries/` lists every tracked threat actor with the AI tooling and usage categories its cited reporting documents, and opens a profile page per actor at `/adversaries/<id>/` with an overview, the documented AI use, a dated activity timeline, related articles and knowledge base entries, and references. Country, classification and motivation are shown only where a source states them, and the operation class is derived from the linked reporting. `/threat-actors/` now redirects there. The Detections page at `/detections/` catalogs individual community rules and queries. Open a card to copy or download its content and review pinned source links, authors, and licenses.

Refresh the catalog from local checkouts of the three imported repositories using `node scripts/import-detection-library.mjs /path/to/agentic-attack-detections /path/to/malwaremustdie /path/to/artex-hunting-pack`. The importer merges identical copies, retains distinct engine variants and links to deployment bundles through their source files. Indicator feeds, STIX bundles, test fixtures, and exposure scanners are excluded.

A fourth source, the [offensive.agency](https://www.offensive.agency/rules) rule library (RansomLook Team, CC BY 4.0: 429 Sigma, 616 Suricata and 220 YARA rules, one set per tracked agent), has its own importer and file: `node scripts/import-offensive-agency-rules.mjs /path/to/OffensiveAgency` writes `data/detection-library-offensive-agency.json`. The loader reads every `data/detection-library*.json`.

The same checkout also feeds the infrastructure catalogue: `node scripts/import-offensive-agency-queries.mjs /path/to/OffensiveAgency` appends the 205 ONYPHE ctiscan queries from `agentlook/signatures/sigs.yaml` as `ONYPHE` reference rows (`enabled: false`, no ONYPHE key in the daily hunt) and one Shodan and FOFA translation per tracked agent for the indicators the engines can express (59 rows, 30 agents). Hand-written rows are kept; the generated block at the end of the file is replaced on every run.

The `/detections/artifacts/` page also carries the [AOF User-Agent Tracker](https://github.com/SakshamInABox/aof-ua-tracker) dataset (MIT; portions derived from ThreatDefence/agentic-attack-detections, MIT). `npm run sync:aof-ua` (`scripts/import-aof-user-agents.ts`) fetches `https://aof.s4.nz/data/user-agents.json` and writes `data/external-intelligence/aof-user-agent-artifacts.json`: 492 user-agent strings across 90 tools, each tagged hard-coded, dynamic or unknown, with confidence, where it was seen, first-seen date and the source link. The two heuristic patterns upstream hides by default are left out. A tracker hit names a framework whose user agent was sent, not that the traffic was malicious.

## Deploy

In the project repository, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. Push or merge to `main`, or run the workflow manually from `main`. Pull requests run checks without publishing. GitHub Pages serves the project under `/offensive-ai-intel/`. [Astro GitHub Pages deployment guide](https://docs.astro.build/en/guides/deploy/github/)

The project publishes its own sitemap and a project-path `robots.txt`. Crawlers read robots policies at the host root, which is controlled by the personal blog.

See the [implementation plan](IMPLEMENTATION_PLAN.md) and the [future automation plan](docs/AUTOMATION_PLAN.md).

## Infrastructure exposure feeds

The Feeds catalog brings together provider links, published formats, terms and attribution, and links to the Feed Intelligence view for cross-source analytics. The Pages workflow refreshes the cached snapshot daily. Exposed offensive AI software does not necessarily indicate malicious activity. See the [feed integration guide](docs/INFRASTRUCTURE_FEEDS.md) for source coverage, local sync, workflow testing, and redistribution details.

## Detection catalog updates

The **Check detection catalog updates** workflow runs daily at 11:37 UTC (19:37 Malaysia time) and can also run manually. Its Actions summary compares the cataloged revisions with the current upstream default branches and links to changes for review. The check reads Git references and leaves the published catalog untouched.

The [Infrastructure Intelligence dashboard](docs/INFRASTRUCTURE_DASHBOARD.md) uses the same daily workflow and serves precomputed offensive.agency aggregates. Its browser regression runs with the upstream site blocked.

The [Detection Intelligence dashboard](docs/DETECTION_DASHBOARD.md) turns the same imported detection library into coverage analytics: content mix, framework and language coverage, framework × language density, MITRE ATT&CK mappings read only where a rule states one, declared telemetry, and the gap between exposed frameworks and published detection content. Its charts are computed at build time from `data/detection-library.json` and the cached snapshot, so no visitor request reaches a provider.

The Detections catalog imports MIT-licensed behavioral KQL and Suricata content from Secure Data Solutions. The mrvcode playbook has an upstream link index for behavioral queries, templates, and its analytics rule. Linked items are counted separately in Detection Intelligence.
