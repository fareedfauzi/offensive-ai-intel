# Framework fingerprint research (2026-12-18)

Scope: 16 named frameworks, 8 providers. AntiFox is included as a separate framework.
Status key: **validated** = query run and the sampled results read; **partial** = count
only, or a title term that also matches unrelated sites; **not checked** = not run this pass.
Only Netlas was probed live: LeakIX was blocked (see Blockers) and the other six
providers were not probed in this pass. Every count comes from Netlas `responses_count`
on 2026-12-18 and is a rough upper bound, not a unique host count.

| Framework | Netlas title (count) | Netlas body (count) | Status | Notes |
|---|---|---|---|---|
| ARTEX | 732 | 3404 | partial | Title term hits a UK decorating firm ("Artex Repairs"). Existing rows use a Next.js asset pair. |
| BugTraceAI | 2 | 5 | partial | Title is "BugStore | The Hive — A BugTraceAI Playground", a playground, not a deployment. Too few hits. |
| CyberStrikeAI | 445 | 3584 | partial | Clean titles seen but the space form also matches CTF boards. Existing cert row kept. |
| CyberStrike (distinct product) | 32 | 575 | partial | Titles include "CyberStrike CTF" and "Agentic AI Penetration Testing". Must not merge with CyberStrikeAI. |
| PentAGI | 123 | 236 | **validated** | Title PentAGI, mostly on 8443/8444. Row added. |
| RedAmon | 6 | 24 | **validated** | Title RedAmon on 443/3000. Row added (small set). |
| Strix | 163 | 4770 | partial | Title term matches "Strix Game", "Strix Publishing", "STRIX" crypto. Not usable as a bare title term. |
| AIDA | 1562 | 36703 | **not usable** | Title matches personal names and an unrelated association. |
| ARTEX-CC | 0 | 1 | not checked | Zero title hits; no usable term. |
| AutoCVE | 7 | 15 | partial | Titles on 3000/8088. Auto CVE (space) gives 0 title hits. Too few to enable. |
| Cairn | 458 | 6661 | **not usable** | Title matches Cairn Terrier dogs, biosciences, hotels. |
| CyberHarness | 0 | 0 | not checked | No hits. |
| Daybreak | 273 | 9093 | not checked | Common word; needs a verified distinctive title before any query. |
| Decepticon | 2 | 699 | partial | "Decepticon — Autonomous Red Team Platform" on 3000. Polish login page also matches. |
| ObsidianStrike | 1 | 2 | partial | "ObsidianStrike C2" on 9000. One host; C2 framing, needs review. |
| VulnClaw | 1 | 5 | partial | "VulnClaw · Autonomous Security Intelligence" on 8080. One host. |
| HexStrike | 2 | 98 | **validated** | Title hexstrike on 3000. Row added (low volume). |
| AntiFox | 54 | 78 | **validated** | Title "AntiFox — Autonomous Pentest Console" and Chinese variant. Row added. Some hits are Cloudflare edge IPs. |

## Provider coverage

| Provider | Framework coverage this pass | Status |
|---|---|---|
| Netlas | rows for HexStrike, AntiFox, RedAmon, PentAGI (plus existing CyberStrikeAI cert row) | live, validated titles |
| LeakIX | none | key rejected (302 to login); no rows |
| Shodan, FOFA, ZoomEye, Censys, urlscan.io, Etugen | existing rows only | not probed in this pass |

AntiFox fingerprints on the other providers were not checked. The catalogue's existing AntiFox
rows (Etugen tag hunt, FOFA favicon) remain as they were.

## Blockers
- **LeakIX**: the vaulted key returns 302 to `/auth/login` on `/host/` and `/search`, with no
  auth-header variant accepted. Re-entry of the key timed out. The adapter and tests are in
  place; the LeakIX query rows are not added, because they cannot be validated.
- **Upstream keys (not this change)**: Shodan HTTP 401, Censys HTTP 403, ZoomEye HTTP 402 in run #206.

## Known false positives
- `http.title:"ARTEX"`: UK decorating firm "Artex Repairs in Exeter" (G H K Decorators). Not added as a query.
- Title-only terms for Strix, AIDA, Cairn and Daybreak match unrelated sites; not enabled.
- Netlas AntiFox hits include Cloudflare edge addresses; the IP is the front, not the origin.
