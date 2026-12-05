# Infrastructure Intelligence dashboard

## Implementation plan

1. Extend the existing scheduled collector to normalize the stats, map, timeline and ASN facet aggregates. Persist one validated snapshot with separate ETags, health and last-known-good data for each additional endpoint.
2. Add static Dashboard subroutes for three views: Threat Activity at `/`, Infrastructure Intelligence at `/dashboard/infrastructure/`, and Feed Intelligence at `/dashboard/feeds/`. The tab strip links between them, and `#threat`, `#infrastructure` and `#feeds` redirect to the matching URL, so a visitor loads one view rather than three. Apply filters locally to the charts with the corresponding cached dimensions.
3. Check counting semantics, partial failures, stale data and network isolation using fixtures and a browser with the upstream API blocked. Reuse the existing Pages workflow and verify deployment.

## Views

| View | URL | Scope |
| --- | --- | --- |
| Threat Activity | `/` | Published article metadata, actors and detections |
| Infrastructure Intelligence | `/dashboard/infrastructure/` | offensive.agency aggregates with a country map, framework trends, network classification, detection confidence, C2 co-hosting, deployment clusters and ASN ranks |
| Feed Intelligence | `/dashboard/feeds/` | Cross-source provider coverage, framework comparison, history and collection health |
| Detection Intelligence | `/dashboard/detections/` | Library coverage analytics; see [DETECTION_DASHBOARD.md](DETECTION_DASHBOARD.md) |

`src/lib/intelligence-data.ts` builds both intelligence view models at build time, and `src/lib/intel-charts.ts` renders their charts. Each page embeds one JSON payload and imports the chart bundle on first use. Chart modules load when a panel nears the viewport, so the tab row never renders every view at once.

The `/feeds/` catalog stays a plain source list with formats, terms and attribution; its analytics live at `/dashboard/feeds/` under **View Feed Analytics**.

## Data semantics

The [API reference](https://www.offensive.agency/api) defines the data day and active observation window. The stats endpoint already supplies organization and C2 counts, so separate requests to `/status`, `/agents` and `/c2` are unnecessary for this view. ASN ranks use `/facets?by=asn&top=15`. The map uses `/map` rolling country counts and its country-by-framework series. The timeline uses `/timeline` daily framework sightings and the explicitly deduplicated rolling all-source total. Raw host lists and `/changes` are outside this aggregate view. The change chart shows signed movements in rolling host totals and does not estimate the number of hosts that entered or exited. A falling count does not establish that anything shut down.

The facets endpoint supplies two overlapping classifications that are charted separately and never added together: `kind` (hosting, cloud, cdn) describes the network a host sits in, and `level` (confirmed, probable) describes detection confidence. One host can carry several frameworks, so host-framework associations exceed host totals. The C2 endpoint gives per-software co-hosting against frameworks, and the clusters endpoint gives deployment clusters grouped by framework with the host count recorded across all history. A cluster summary describes shared deployment details such as a reused certificate; it is not an attribution.

Geography shows hosting locations. Framework percentages use the sum of host-framework associations in the selected scope. C2 co-hosting represents upstream observations on the same IP and does not establish ownership or intent. The charts disclose independent data dates and keep filters scoped to supported dimensions. An in-progress observation date is identified on the map.

## Operation and verification

The existing Pages workflow collects these aggregates daily at 11:17 UTC. The committed `data/external-intelligence/snapshot.json` file is the only data input for normal builds. Each panel keeps its own ETag, attempt, successful check, source day and last-good payload. The collector keeps up to 365 daily history points per source, including per-framework counts recorded in each snapshot, and atomically replaces the validated file. Because a source can return `304 Not Modified`, the collector rebuilds today's history point from the last-good payload so framework counts still appear that day. The page surfaces collection failures and uses a 48-hour freshness threshold.

Run `npm test`, `npm run check` and `npm run build` locally. For the network isolation regression, serve the production output under the configured project base path, launch Chrome with remote debugging on port 9224, and run `node tests/browser/infrastructure-dashboard.mjs`. Set `TEST_SITE_URL` or `TEST_CDP_URL` to override the local defaults. The test starts two isolated browser contexts, blocks offensive.agency and fails if a page attempts any request to it.
