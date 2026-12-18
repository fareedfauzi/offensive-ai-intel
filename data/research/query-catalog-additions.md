# Query catalogue additions (this pass)

| Query ID | Framework | Aliases | Provider | Expression | Category | Evidence | Confidence (framework ID) | Status | Enabled | Known false positives | Last validated |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ai-hexstrike-netlas-title | HexStrike | hexstrike-ai | Netlas | `http.title:"hexstrike"` | unverified fingerprint research -> exposed infrastructure | Netlas responses sample | medium (low volume) | validated (2 responses) | yes | none seen | 2026-12-18 |
| ai-antifox-netlas-title | AntiFox | - | Netlas | `http.title:"AntiFox"` | exposed infrastructure | Netlas responses sample, EN and ZH titles | high (title text) | validated (~54) | yes | Cloudflare edge IPs | 2026-12-18 |
| ai-redamon-netlas-title | RedAmon | - | Netlas | `http.title:"RedAmon"` | exposed infrastructure | Netlas responses sample | medium (single word) | validated (6) | yes | review each hit | 2026-12-18 |
| ai-pentagi-netlas-title | PentAGI | - | Netlas | `http.title:"PentAGI"` | exposed infrastructure | Netlas responses sample | high | validated (~123) | yes | confirm title on page | 2026-12-18 |
| ai-cyberstrike-netlas-cert | CyberStrikeAI | CyberStrike is a separate product | Netlas | `certificate.subject.common_name:"CyberStrikeAI"` | historical infrastructure correlation | pre-existing row, not re-validated this pass | unknown | pre-existing, enabled | yes | CyberStrike (distinct) | 2026-12-05 |

Not added (research placeholders, not enabled): ARTEX (title term false positive), BugTraceAI, CyberStrike (distinct product),
Strix, AIDA, ARTEX-CC, AutoCVE, Cairn, CyberHarness, Daybreak, Decepticon, ObsidianStrike, VulnClaw.
None of these has a verified distinctive term on Netlas yet; each needs a validated sample before enabling.
LeakIX queries: none (key blocked).
