# Detection Intelligence dashboard

`/dashboard/detections/` is the fourth Dashboard view. It turns the committed detection library into coverage analytics: what the library contains, which frameworks the ecosystem with content, which languages it is written in, how much of it states MITRE ATT&CK techniques, and where upstream exposure runs ahead of published detection content. It is defensive analytics, coloured amber so it is not mistaken for the purple-cyan exposure views.

Every figure is computed at build time from two committed inputs: `data/detection-library.json` (the imported detection library) and the cached infrastructure snapshot. The page embeds one JSON payload and imports the chart bundle on first use, so a visitor never triggers an upstream request. No new workflow, collector or dataset exists for this view; the same daily Pages run already refreshes the library and the snapshot.

## Units

Two units appear across the page and are never mixed:

| Unit | Meaning | Example |
| --- | --- | --- |
| **Entry** | One imported artefact: one file in one language | A Sigma rule and its three converted copies are four entries |
| **Detection** | One piece of content, grouping entries that share an `originalId` | Those four entries are one detection |

KPI tiles, language bars and the framework × language matrix count entries. Content mix, framework coverage, ATT&CK and telemetry panels count detections.

Two exclusions are stated on the page rather than hidden:

- **Retired artefacts** (26) stay in the file but are excluded from every panel.
- **Converted copies without an `originalId`** cannot be grouped with their source. They are counted as their own kind instead of being folded into the unique total, so ATT&CK and telemetry rates use `unique + unlinked conversions` as the denominator.

The library carries no severity, status, confidence or publication date fields, so no such panels are drawn. Severity and triage screenshots in the upstream READMEs are not imported.

## Sections

| Section | Counts | Notes |
| --- | --- | --- |
| KPI strip | Unique detections, rules, hunting queries, languages, frameworks, sources, packs, ATT&CK techniques | Rules and hunting queries are separate tiles; a hunting query is a hypothesis, not an alert |
| Language distribution | Entries per language, plus a values table | Donut; labels are dropped below 480px so the legend stays readable |
| Rules versus hunting queries | Detections per kind, stacked by language | Kinds: rules, hunting queries, signatures, endpoint queries, unlinked conversions |
| Framework coverage | Detections per framework, split by kind | Framework names come from the upstream folder that carried the content, normalised for casing only; folders that describe no single tool are bucketed as generic and kept out of the framework KPI |
| Framework × language coverage | Entries per framework and language | Top 12 frameworks × top 10 languages; the form hides rows and columns and never recalculates a value |
| Detection research opportunities | Active hosts versus unique detections | Table lists every framework the provider tracks, including frameworks with zero detections; the scatter plots only frameworks with both values |
| MITRE ATT&CK | Mapped detections, tactic distribution, most-named techniques | Explicit mappings only, 130 techniques reached; every identifier links to attack.mitre.org |
| Telemetry | Detections per declared log source | Declared sources only (452); format-implied sources are noted, not charted, because the format says which platform a query runs on, not which log it needs |
| Source distribution | Entries per repository, licences, packs | Two repositories, two packs |
| Library growth | Daily aggregate series | Hidden until at least two collection days exist; a single point describes a snapshot, not growth |

Charts that carry a destination are clickable: languages filter the library by `format`, frameworks and matrix cells filter it by `family`. The research-opportunities table sorts client-side on any column.

## ATT&CK mapping

`data/attack-techniques.json` is the vendored ATT&CK Enterprise taxonomy, rebuilt by hand with `npx tsx scripts/refresh-attack-taxonomy.ts`. It holds 15 tactics in kill-chain order and the live technique identifiers with their names; revoked and deprecated techniques are left out so coverage never rests on retired identifiers. The site build never downloads it.

`attackMapping()` in `src/lib/detection-analytics.ts` reads only explicit statements in the rule text:

- Sigma `attack.tXXXX` / `attack.tXXXX.YYY` tags,
- `ATT&CK: TXXXX` annotation lines,
- `attack.mitre.org/techniques/...` links.

Technique names are never inferred from prose. Coverage is reported as `mapped / (unique + unlinked conversions)`, currently 751 of 2,491 detections (30.1%). Tactics overlap for multi-tactic techniques and some techniques carry no tactic, so tactic counts are neither added together nor treated as a partition of the mapped total.

## Exposure versus coverage

The research-opportunities panel joins two independent datasets: cached offensive.agency active hosts (infrastructure the provider observes) and unique detections in this library (content somebody published). A framework with exposure and no detections is a gap in published detection content, not a statement about the framework's risk, its authors, or malicious activity. Framework-level exposure is never attributed to a person or group, and the `offensive.agency, data by ONYPHE` attribution stays on the page.

## Verification

```bash
npm test          # includes tests/detection-analytics.test.ts: units, kinds, matrix sums, ATT&CK, telemetry, history
npm run check     # 0 errors, 0 warnings (one pre-existing hint in scripts/import-detection-library.mjs)
npm run build     # 64 pages
```

Serve the production output under the project base path and run `python3 dashboard-check.py` for the headless pass over all four views. It checks the fourth tab and its eight KPIs, that all nine detection charts draw with the upstream network blocked, that the matrix filter hides columns without recalculating, that the exposure table sorts, that chart clicks land on a filtered library, and that a single history day is declared rather than charted.
