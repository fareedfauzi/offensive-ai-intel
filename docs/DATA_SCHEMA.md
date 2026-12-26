# Data schema

The [Zod definitions](../src/lib/schemas.ts) and [cross-record checks](../src/lib/data-loader.ts) are authoritative. All records require a dataset-unique lowercase hyphenated `id`. Dates use `YYYY-MM-DD`. Reference links use HTTP(S) with no embedded credentials. Unknown fields fail validation. Fields marked optional can be omitted. Optional array fields default to empty arrays.

| YAML file | Required fields in addition to ID | Optional fields |
| --- | --- | --- |
| `articles.yaml` | `title`, `date`, `publisher`, `url`, `description`, `category`, `evidence_type` | `section`, `research_categories[]`, `topics[]`, `sectors[]`, `industries[]`, `threat_actors[]`, `ai_tools[]`, `actors[]`, `tools[]`, `affected_countries[]` |
| `infrastructure.yaml` | `name`, `family`, `platform`, `signal`, `query`, `last_verified`, `notes`, `scope` | `tool`, `reference`, `author`, `license`, `license_url`, `enabled` |
| `iocs.yaml` | `indicator`, `type`, `date_added`, `reference` | `campaign`, `actor`, `tool`, `article`, `first_seen`, `notes` |
| `tools.yaml` | `name`, `category`, `url` | `access`, `description`, `first_documented`, `usage`, `references[]`, `articles[]` |
| `sources.yaml` | `name`, `description`, `category`, `url` | `rss`, `tags[]` |
| `threat-actors.yaml` | `name`, `usage`, `evidence_type`, `first_reported`, `references[]` | `aliases[]`, `countries[]`, `actor_type`, `motivation`, `ai_use[]`, `services[]`, `campaigns[]`, `articles[]` |
| `directory.yaml` | `name`, `url`, `categories[]`, `description` | |
| `detection-packs.yaml` | `name`, `publisher`, `url`, `license`, `license_url`, `version`, `released`, `reviewed`, `commit`, `summary`, `scope`, `formats[]`, `frameworks[]` | `writeup`, `first_released`, `indicators`, `highlights[]`, `tiers[]`, `quickstart`, `deploy[]`, `exposure_as_of`, `tools[]` |
| `detections.yaml` | `name`, `description`, `format`, `platform`, `telemetry`, `rule`, `technique`, `reference`, `author`, `license`, `last_updated` | `tool`, `article` |

Article categories are `assisted`, `agentic`, `autonomous`, and `uncategorized`. Evidence types are `observed`, `reported`, `research`, `poc`, and `unverified`. Infrastructure scope is either `exposed software` or `confirmed malicious infrastructure`. A row with `enabled: false` is published for reference only and is never sent to an engine by the daily hunt.

IOC types are `ipv4`, `ipv6`, `domain`, `url`, `md5`, `sha1`, `sha256`, `email`, and `other`. A reference should link to a report on a different host than the network indicator. Detection formats are `sigma`, `yara`, `elastic-kql`, `elastic-eql`, `sentinel-kql`, `splunk`, `suricata`, `snort`, and `other`. Pack formats add `zeek`, `osquery`, `elastic`, `waf`, `stix`, `attack`, and `iocs`. Directory categories are `ai-pentesting`, `commercial`, `commercial-china`, `skills`, `mcp`, `models`, `vulnerability-discovery`, `recon`, `soc-dfir`, `reversing`, `fuzzing`, `llm-red-teaming`, `agent-scanners`, `runtime-guardrails`, `supply-chain`, `honeypots`, `benchmarks`, `frameworks`, `reporting`, and `awesome-lists`. An entry may hold several categories; it appears on each of those category pages, and the Directory index counts it in each one. Each URL appears only once in the dataset. Tool usage values are `Legitimate dual-use tool`, `Security research`, `Observed malicious abuse`, and `Documented malicious tool`.

A detection pack records an external rules project: what it covers, the formats and counts it publishes, how to deploy it, and the frameworks it names. Each framework carries its own `status` (`attacks`, `experimentation`, or `source`), its rule counts and, where the pack measures it, the number of exposed consoles. The dataset is currently empty of first-party rules; `detections.yaml` holds none.

Adversary classification and motivation are recorded only where the cited reporting states them: `actor_type` is `state-linked`, `criminal`, `hacktivist`, or `researcher`, and `motivation` is `espionage`, `financial`, `hacktivism`, or `influence`. `countries` holds the attributed actor country, not victim geography; an empty array means no source names one, never "unknown but assumed". `ai_use` lists documented AI usage categories — `reconnaissance`, `vulnerability-research`, `exploit-development`, `malware-development`, `scripting`, `social-engineering`, `translation`, `credentials`, `automation`, `agent-orchestration`, `post-exploitation`, `data-analysis`, `media-generation`, `research`, `tooling-development`, `evasion`, `fraud`, and `malware-ai-integration` — one per activity the sources describe. `services` are the named tools or models. The operation class on a profile (`assisted`, `agentic`, or `mixed`) is derived at build time from the categories of the linked articles and is not stored in YAML.

`actor(s)`, `tool(s)`, and `article(s)` reference IDs in the corresponding dataset. URLs inside `references[]` are original sources. A single article URL cannot appear twice, including when only the fragment differs. An indicator and type identify an IOC record across campaigns.

`affected_countries` accepts unique uppercase ISO 3166-1 alpha-2 codes for victim countries supported by the article. Omit the field when country-level locations are unspecified. The map counts each article once per country.

`sectors` are broad victim categories such as Financial services. `industries` are more specific activities such as Banking. `threat_actors` and `ai_tools` use display names reported by the source. The `actors` and `tools` ID arrays still connect articles to directory records.
