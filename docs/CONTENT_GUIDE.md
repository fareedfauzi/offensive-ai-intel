# Content guide

Each dataset is a YAML list. An empty dataset is `[]`. Edit a record in place to correct it and keep its ID so existing links continue to work. Quote dates and indicators, and use YAML block scalars for rules and queries.

## Editorial checks

- **Articles** link to the primary publication and summarize the relevant offensive use of AI in your own words. Use `assisted` for human-led activity using AI, `agentic` for an agent coordinating substantive steps, and `autonomous` only when sources establish independent execution of the operation. Use `uncategorized` when the evidence does not establish a classification.
- **Knowledge Base** entries use `section: knowledge` in `data/articles.yaml` for research, commentary, lab findings, and defensive guidance. Keep incident reports in Articles by omitting `section` or setting it to `intelligence`. Dashboard counts cover the Articles archive. Add one or more `research_categories` and a few grounded `topics` to make research discoverable in the library.
- **Article metadata** records affected sectors and industries, attributed threat actor names, and named AI tools used in the reported activity or described research experiment. Preserve attribution uncertainty. Omit unknown details and distinguish tools used from tools named only in passing.
- **Victim countries** use `affected_countries` for countries the article identifies for victims or organizations subjected to observed attacks. Leave out attacker locations, hosting locations, reconnaissance-only targets, and regions whose countries are unstated.
- **Evidence** distinguishes firsthand observations in the wild, secondary reports, security research, proofs of concept, and unverified claims. Preserve the original source's confidence.
- **Infrastructure** entries document observable signal types for AI red-team frameworks. Record the engine, tool, review date, source, and interpretation limits. An exposed instance alone does not establish malicious use.
- **IOCs** require credible publication references. Store the original value in YAML and let the site defang it for display, copying and download. Keep suspicious addresses out of clickable links and notes. A shared service appearing in a report does not establish that it is malicious.
- **Tools** catalog offensive AI frameworks and other tools relevant to detecting or investigating adversary use. Link to incident reporting or defensive analysis. Use `access` for the verified distribution model, with `Formerly open source` and `Access unverified` available for historical or unclear status. Describe the evidence accurately. Omit `access` for article-linked intelligence records that belong outside the directory.
- **Sources** point to primary reporting, public research, or relevant feeds.
- **Threat actors** summarize the observed AI usage and attribute it to the original researchers. Include only supported aliases and campaign associations.
- **Detections** identify telemetry, technique, platform, authorship, redistribution license, and likely false positives. Verify rules in the intended engine before using them in production.

Review the [schema](DATA_SCHEMA.md), then validate and preview locally. GitHub Actions checks and publishes accepted changes to `main`. Test fixtures belong outside `data/`.
