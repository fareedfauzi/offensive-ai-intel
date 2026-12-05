# Infrastructure Intelligence dashboard

## Implementation plan

1. Extend the existing scheduled collector to normalize the stats, map, timeline and ASN facet aggregates. Persist one validated snapshot with separate ETags, health and last-known-good data for each additional endpoint.
2. Add a static Dashboard subroute with separate Threat Activity and Infrastructure Intelligence tabs. Apply filters locally to the charts with the corresponding cached dimensions.
3. Check counting semantics, partial failures, stale data and network isolation using fixtures and a browser with the upstream API blocked. Reuse the existing Pages workflow and verify deployment.

## Data semantics

The [API reference](https://www.offensive.agency/api) defines the data day and active observation window. The stats endpoint already supplies organization and C2 counts, so separate requests to `/status`, `/agents` and `/c2` are unnecessary for this view. ASN ranks use `/facets?by=asn&top=15`. The map uses `/map` rolling country counts and its country-by-framework series. The timeline uses `/timeline` daily framework sightings and the explicitly deduplicated rolling all-source total. Raw host lists and `/changes` are outside this aggregate view. The change chart shows signed movements in rolling host totals and does not estimate the number of hosts that entered or exited. A falling count does not establish that anything shut down.

Geography shows hosting locations. Framework percentages use the sum of host-framework associations in the selected scope. C2 co-hosting represents upstream observations on the same IP and does not establish ownership or intent. The charts disclose independent data dates and keep filters scoped to supported dimensions. An in-progress observation date is identified on the map.

## Operation and verification

The existing Pages workflow collects these aggregates daily at 11:17 UTC. The committed `data/external-intelligence/snapshot.json` file is the only data input for normal builds. Each panel keeps its own ETag, attempt, successful check, source day and last-good payload. The collector bounds the chart series to 180 days and atomically replaces the validated file. The page surfaces collection failures and uses a 48-hour freshness threshold.

Run `npm test`, `npm run check` and `npm run build` locally. For the network isolation regression, serve the production output under the configured project base path, launch Chrome with remote debugging on port 9224, and run `node tests/browser/infrastructure-dashboard.mjs`. Set `TEST_SITE_URL` or `TEST_CDP_URL` to override the local defaults. The test starts two isolated browser contexts, blocks offensive.agency and fails if a page attempts any request to it.
