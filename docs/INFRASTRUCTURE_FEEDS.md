# Infrastructure feed integration

## Implementation plan

1. Validate the six fixed sources and their terms. Publish source-specific aggregates, health, and attribution. Keep source classifications distinct and keep raw host and victim addresses out of public snapshots and exports.
2. Fetch approved source URLs through a bounded collector with conditional requests, conservative classification, and per-source last-good retention. Write one validated static JSON snapshot and a bounded history of aggregate counts.
3. Add an Exposure view and a separate Dashboard summary. Keep the existing Infra Hunt catalog, curated IOCs, and Directory records independent.
4. Run collection in the existing Pages workflow, then build and deploy that same validated revision. Use local fixtures for parser, deduplication, request and failure tests and exercise a manual synchronization before relying on the schedule.

## Source mappings

| Source | Published information | Classification and redistribution |
| --- | --- | --- |
| offensive.agency | ONYPHE-backed published active, historical, new, and framework counts | Exposed software. Use the documented aggregate endpoint and credit offensive.agency and ONYPHE. Confirmed in the upstream API describes a framework match. |
| ThreatBook ARTEX | Count of distinct public addresses and address/port pairs, plus feed timestamp when present | Reported infrastructure with unclear operational role. Count within the source only. |
| ThreatBook CyberStrikeAI | Same parsing and interpretation as ARTEX | Reported infrastructure with unclear operational role. |
| artex-and-friends | Published Shodan-derived current and historical statistics | Exposed software. Some source statistics count sightings over a rolling window. No bulk redistribution license was identified. |
| Wiz Research | Counts of validated distinct indicators by type | Reported attack context. The source includes mixed roles and confidence levels. The aggregate describes reporting and assigns no malicious verdict. |
| Defensive Networks | Source link, methodology and licensing information | Source-only. The feed data uses CC BY-NC 4.0, separate from the code license. Review permission before importing it. |

Counts are reported per source. Providers use different scopes and can draw on the same underlying data. These counts cannot be added to obtain a unique global host total. Loss of a sighting does not establish that a service shut down. Exposed offensive AI software does not necessarily indicate malicious activity.

## Collection and deployment

Run the collector from the repository root using Node.js 24.

```sh
npm ci
npm test
npm run sync:infrastructure -- --require-success
npm run build
```

The Pages workflow attempts collection daily at 11:17 UTC (19:17 Malaysia time). This slot follows the feed update times observed during initial testing. ThreatBook and artex-and-friends omit timezone offsets from their source timestamps, so the site displays those timestamps as supplied. Publication times and UTC collection times are recorded independently. Providers can publish later or change their cadence.

In **Actions → Build and deploy to GitHub Pages → Run workflow**, select `main` and check the dry-run option to test collection and the static build without committing or deploying. Scheduled runs and manual runs with dry run unchecked write the validated snapshot to `main` only when it changes. The same workflow builds and deploys the resulting SHA. GitHub does not require a separate push-triggered workflow from the automation token. Pushes to `main` continue to deploy the checked-in snapshot. Pull requests only build and test.

Collection requests use fixed HTTPS URLs and reject redirects. Each request has a 12-second deadline and a 2 MiB body ceiling. A transient failure gets one retry. ETags skip unchanged payloads when supported. Validation errors preserve the source's last good snapshot and its history. A successful check and a changed collection have different timestamps, and repeated equivalent checks on the same UTC date leave them unchanged. If every collectable source fails, the workflow leaves the currently published site in place.

## Snapshot and exports

`data/external-intelligence/snapshot.json` is a versioned object with one entry per source. Each entry has a health state, attempted and successful check times, HTTP status where available, and up to 90 daily aggregate points. The last good observation contains the source update time when provided, collection time, and supported counts by type, country, or framework. A no-data value is distinct from a published zero. The two ThreatBook feeds retain the address/port pairing during counting so multiple ports on one address contribute separate endpoints exactly once. Wiz counts canonical indicators by type internally. The snapshots and exports contain aggregate counts, source lineage and reporting context. They carry no raw indicators, host listings, or original row descriptions.

The static JSON download omits transport cache metadata. Defensive Networks is listed for attribution only. Curated indicators remain separately managed in `data/iocs.yaml`. Exposure data is unsuitable as an automatic blocklist. Archive sources or newly onboarded collectors must have their licence, reporting context and field semantics reviewed before being added. Add any new endpoint to the fixed source registry alongside a schema, local fixture and provenance notes.

## Source documentation

- [offensive.agency API and OpenAPI specification](https://www.offensive.agency/api)
- [ONYPHE](https://www.onyphe.io/)
- [ThreatBook ARTEX](https://threatbook.io/hubfs/Feeds/ARTEX.txt) and [CyberStrikeAI](https://threatbook.io/hubfs/Feeds/CSAI.txt)
- [artex-and-friends and its Shodan collection methodology](https://github.com/brunomarx/artex-and-friends)
- [Wiz Research report](https://www.wiz.io/blog/agentic-attacks-artex-offensive-ai-frameworks) and [published source CSV](https://github.com/wiz-sec-public/wiz-research-iocs/blob/main/reports/agentic_attacks_in_the_wild_iocs.csv)
- [Defensive Networks methodology](https://github.com/Defensive-Networks/ARTEX_IOC_FEED/blob/main/docs/METHODOLOGY.md), [sources](https://github.com/Defensive-Networks/ARTEX_IOC_FEED/blob/main/docs/SOURCES.md), and [data license](https://github.com/Defensive-Networks/ARTEX_IOC_FEED/blob/main/LICENSE-DATA.md)

## Feeds interface

The top-level Feeds module opens the Threat IOCs list at /feeds/ and has separate Infrastructure and Sources tabs. The previous /feeds/iocs/ route redirects to /feeds/. Infrastructure shows provider coverage in source-specific units and links to the original providers. Full exposure analytics are in the Dashboard. The previous /infrastructure/exposure/ route redirects to /feeds/.

Threat IOCs uses the existing curated malware hash records and displays their cited research context. The search, detail panel, pagination and filtered CSV, JSON and TXT exports run in the browser using the built page. TXT contains hashes only. CSV and JSON retain source and research fields. Source coverage, attribution and redistribution terms sit in the Sources table. Wiz remains aggregate-only and Defensive Networks remains source-only. The daily workflow and its committed last-good snapshots serve all feed views.
