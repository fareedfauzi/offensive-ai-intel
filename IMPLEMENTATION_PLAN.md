# Offensive AI Intelligence — Implementation Plan

## 1. Role

Act as a senior frontend developer, static website architect and cybersecurity threat intelligence engineer.

Your task is to design and implement **Offensive AI Intelligence**, a lightweight, publicly accessible threat intelligence website dedicated to tracking the use of artificial intelligence in offensive cyber operations.

The project must remain simple, maintainable, extensible and inexpensive to operate.

## 2. Project Overview

**Project name:** Offensive AI Intelligence

**GitHub repository:** `fareedfauzi/offensive-ai-intel`

**Deployment URL:** `https://fareedfauzi.github.io/offensive-ai-intel/`

**Tagline:** Tracking the Evolution of AI-Enabled Offensive Cyber Operations.

The website focuses on:

- AI-assisted cyberattacks.
- Agentic offensive operations.
- Autonomous cyberattacks.
- Threat actors abusing AI.
- AI-enabled malware and offensive tools.
- Infrastructure associated with offensive AI operations.
- Detection and threat hunting resources.

The website focuses on adversaries using AI to conduct cyberattacks, rather than general AI security topics such as model poisoning, prompt injection or attacks targeting AI systems.

Include those topics only when directly relevant to an offensive cyber operation.

## 3. Core Architecture

Implement a static, data-driven, multi-page website with lightweight client-side interactivity.

The public website must not require a continuously running backend server.

### Technology Stack

| Component | Technology |
|---|---|
| Static site framework | Astro |
| Styling | Tailwind CSS |
| Language | TypeScript |
| Client-side interactivity | Vanilla JavaScript or TypeScript |
| Content storage | JSON, YAML and Markdown |
| Hosting | GitHub Pages |
| CI/CD | GitHub Actions |
| Future collection scripts | Python |
| Database | None |
| Backend server | None |
| Authentication | None |

Avoid introducing React unless a specific component genuinely requires it.

Do not introduce PostgreSQL, Redis, Elasticsearch, Docker, FastAPI or other unnecessary infrastructure.

### Architecture

```text
Manual Research / Public Intelligence Sources
                    |
                    v
        JSON / YAML / Markdown
                    |
                    v
           GitHub Repository
                    |
                    v
         GitHub Actions Build
                    |
                    v
           Astro Static Site
                    |
                    v
           GitHub Pages
```

All website content must be maintained independently from frontend components.

Adding a new article, tool, IOC or detection must not require modifying frontend code.

## 4. Website Navigation

Implement six primary navigation sections.

| Section | Route |
|---|---|
| Articles | `/` |
| Infrastructure Hunting | `/infrastructure/` |
| IOCs | `/iocs/` |
| Tools & Sources | `/resources/` |
| Threat Actors | `/threat-actors/` |
| Detections | `/detections/` |

All routes must work under the GitHub Pages project base path `/offensive-ai-intel/`.

Use the Articles page as the homepage.

Do not create a separate dashboard or overview page.

## 5. Functional Requirements

### 5.1 Articles

The Articles page is the primary intelligence timeline.

Display a curated collection of publicly available articles documenting AI-enabled offensive cyber operations.

#### Content fields

- Unique ID.
- Article title.
- Publication date.
- Publisher.
- Original URL.
- Short description.
- Attack classification.
- Tags.
- Evidence type.
- Related threat actors, if known.

#### Attack classifications

- AI-Assisted Attack.
- Agentic Offensive Operation.
- Autonomous Attack.
- Uncategorized.

#### Evidence types

- Observed in the wild.
- Reported activity.
- Security research.
- Proof of concept.
- Unverified claim.

Do not automatically classify an operation as autonomous simply because an AI agent was involved.

#### Example data

```yaml
- id: article-0001
  title: "Example AI-enabled cyberattack research"
  date: "2026-12-04"
  publisher: "Example Research Organization"
  url: "https://example.com/research"
  description: "Illustrative article description."
  category: "agentic"
  evidence_type: "observed"
  tags:
    - exploitation
    - malware
  actors: []
```

#### UI requirements

- Chronological timeline.
- Group articles by year and month.
- Latest articles displayed first.
- Keyword search.
- Year filter.
- Attack classification filter.
- Evidence type filter.
- Tags.
- External links to original publications.
- Clear empty states.

Keep article entries compact and readable.

Do not reproduce full third-party articles.

### 5.2 Infrastructure Hunting

Provide a curated library of OSINT fingerprints and search queries for identifying infrastructure relevant to offensive AI operations.

Supported platforms may include:

- FOFA.
- Shodan.
- Censys.
- ZoomEye.
- Hunter.
- Other relevant OSINT platforms.

#### Content fields

- Unique ID.
- Fingerprint name.
- Description.
- Associated tool or framework.
- Search platform.
- Query.
- Reference URL.
- Last verified date.
- Notes and limitations.

#### UI requirements

- Searchable listing.
- Filter by platform.
- Filter by associated tool.
- Monospace query display.
- Copy query button.
- Reference links.
- Last verified date.

Clearly distinguish between identifying exposed software and identifying confirmed malicious infrastructure.

Do not perform live scanning or execute search queries from the website.

### 5.3 Indicators of Compromise

Provide a curated collection of publicly reported indicators associated with documented AI-enabled malicious operations.

#### Supported IOC types

- IPv4 and IPv6.
- Domain.
- URL.
- MD5.
- SHA1.
- SHA256.
- Email address.
- Other relevant indicators.

#### Content fields

- Unique ID.
- Indicator.
- Indicator type.
- Associated campaign.
- Associated threat actor.
- Associated malware or tool.
- First seen, if available.
- Date added.
- Reference.
- Notes.

#### UI requirements

- Compact table layout.
- Keyword search.
- IOC type filtering.
- Campaign or actor filtering.
- Copy functionality.
- Defanged display by default.
- CSV and JSON downloads.

Only publish indicators supported by credible references.

Do not classify legitimate AI service endpoints or shared infrastructure as malicious solely because they appeared in an investigation.

### 5.4 Tools & Sources

Implement two subsections within the same page.

#### A. Tools

Maintain a directory of publicly documented offensive AI tools, frameworks and AI-enabled malware.

Categories may include:

- AI penetration testing frameworks.
- Agentic offensive security frameworks.
- Autonomous security research agents.
- AI-assisted vulnerability research tools.
- AI-enabled malware.
- Documented malicious AI services.

#### Content fields

- Unique ID.
- Tool name.
- Description.
- Category.
- Official website or repository.
- First documented date.
- Usage classification.
- Related references.
- Related articles.

Usage classification:

- Legitimate dual-use tool.
- Security research.
- Observed malicious abuse.
- Documented malicious tool.

Do not imply that a legitimate security tool is inherently malicious.

#### B. Intelligence Sources

Maintain a curated directory of relevant intelligence sources.

Categories:

- Threat intelligence research blogs.
- AI security research publications.
- Academic research.
- RSS feeds.
- Public research repositories.
- Other relevant sources.

#### Content fields

- Source name.
- Description.
- Category.
- Website URL.
- RSS URL, if available.
- Tags.

#### UI requirements

- Separate Tools and Sources tabs.
- Search.
- Category filters.
- External links.
- Compact listing.

### 5.5 Threat Actors

Maintain a lightweight directory of threat actors publicly reported to have abused AI in cyber operations.

The purpose is not to create a comprehensive threat actor encyclopedia.

Focus exclusively on documented AI adoption and usage.

#### Content fields

- Unique ID.
- Threat actor name.
- Aliases.
- Motivation, if known.
- Associated AI models or services.
- Documented AI usage.
- First reported date.
- Related campaigns.
- Related articles.
- References.

#### UI requirements

- Searchable directory.
- Compact actor summaries.
- Expandable details where necessary.
- References to original research.
- Related article links.

Distinguish confirmed observations from allegations and unverified claims.

Do not invent attribution or infer actor identity without supporting evidence.

### 5.6 Detections

Maintain a curated collection of defensive detection rules and threat hunting queries relevant to AI-enabled offensive cyber operations.

Supported formats:

- Sigma.
- YARA.
- Elastic KQL.
- Elastic EQL.
- Microsoft Sentinel KQL.
- Splunk SPL.
- Suricata.
- Snort.
- Other defensive detection formats.

#### Content fields

- Unique ID.
- Detection name.
- Description.
- Detection format.
- Platform.
- Required telemetry.
- Rule or query.
- Associated tool or technique.
- Reference.
- Author.
- License.
- Last updated date.

#### UI requirements

- Keyword search.
- Platform filter.
- Detection format filter.
- Syntax-highlighted code.
- Copy rule button.
- Individual rule download.
- Reference links.

Respect the original licenses and attribution requirements of third-party detection content.

## 6. UI/UX Design Requirements

The website should look like a professional cybersecurity research publication rather than a SaaS dashboard.

### Design direction

- Dark theme by default.
- Minimalist and technical.
- Clean, compact information presentation.
- High readability.
- Consistent typography.
- Subtle borders.
- Restrained accent colors.
- Responsive desktop and mobile layouts.

### Color palette

Use the following palette as a starting point:

| Purpose | Color |
|---|---|
| Primary background | `#0E0B1D` |
| Secondary background | `#181329` |
| Dark indigo | `#2A1E4D` |
| Primary accent | `#5A3B8C` |
| Secondary accent | `#8B7CC7` |
| Primary text | `#C9C2E3` |
| Borders | `#3A3A52` |

Adjust colors where necessary to maintain accessible contrast.

### Typography

- UI and headings: Plus Jakarta Sans.
- Code, queries and IOCs: JetBrains Mono.

### Layout

Use a consistent shared layout:

```text
-------------------------------------------------------
 Offensive AI Intelligence                     GitHub
-------------------------------------------------------
 Articles | Infrastructure | IOCs | Tools & Sources
 Threat Actors | Detections
-------------------------------------------------------

 Page Title
 Short Description

 Search                         Relevant Filters

 Page Content

-------------------------------------------------------
 About | GitHub | Contribute | Last Updated
-------------------------------------------------------
```

### Avoid

- Gradients.
- Glassmorphism.
- Excessive animations.
- Oversized cards.
- Large decorative hero sections.
- Unnecessary charts.
- Dashboard-style statistic cards.
- Complex sidebars.
- Excessive colored badges.
- Loading spinners for locally available content.

Prioritize content density and usability.

## 7. Repository Structure

Use a structure similar to the following:

```text
offensive-ai-intel/
├── .github/
│   └── workflows/
│       └── deploy.yml
│
├── data/
│   ├── articles.yaml
│   ├── infrastructure.yaml
│   ├── iocs.yaml
│   ├── tools.yaml
│   ├── sources.yaml
│   ├── threat-actors.yaml
│   └── detections.yaml
│
├── public/
│   ├── favicon.svg
│   ├── images/
│   └── downloads/
│
├── src/
│   ├── components/
│   │   ├── Header.astro
│   │   ├── Navigation.astro
│   │   ├── Footer.astro
│   │   ├── Search.astro
│   │   ├── Filters.astro
│   │   ├── ArticleTimeline.astro
│   │   ├── DataTable.astro
│   │   ├── CodeBlock.astro
│   │   └── CopyButton.astro
│   │
│   ├── layouts/
│   │   └── BaseLayout.astro
│   │
│   ├── pages/
│   │   ├── index.astro
│   │   ├── infrastructure.astro
│   │   ├── iocs.astro
│   │   ├── resources.astro
│   │   ├── threat-actors.astro
│   │   └── detections.astro
│   │
│   ├── lib/
│   │   ├── data-loader.ts
│   │   ├── schemas.ts
│   │   ├── search.ts
│   │   └── utils.ts
│   │
│   └── styles/
│       └── global.css
│
├── scripts/
│   ├── validate-data.ts
│   └── generate-exports.ts
│
├── docs/
│   ├── CONTENT_GUIDE.md
│   ├── DATA_SCHEMA.md
│   └── AUTOMATION_PLAN.md
│
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── README.md
├── CONTRIBUTING.md
└── LICENSE
```

The exact structure may be adjusted if required by Astro's current conventions.

## 8. Content Management Workflow

Content management must remain straightforward.

### Adding a new article

1. Open `data/articles.yaml`.
2. Add the article metadata.
3. Commit and push the changes.
4. GitHub Actions validates the data.
5. Astro rebuilds the website.
6. GitHub Pages publishes the updated content.

Apply the same workflow to tools, infrastructure fingerprints, IOCs, threat actors and detections.

### Data validation

Implement build-time schema validation.

Validate:

- Required fields.
- Unique IDs.
- Valid date formats.
- Valid HTTP/HTTPS URLs.
- Supported classifications.
- Duplicate article URLs.
- Duplicate IOC records.
- Related record references.

Provide meaningful validation errors identifying the affected file and record.

Invalid content must not silently break the website.

### Data relationships

Use stable IDs to optionally associate:

- Articles with threat actors.
- Articles with tools.
- IOCs with articles.
- Infrastructure fingerprints with tools.
- Detections with tools or articles.

Keep relationships optional to avoid making content updates unnecessarily difficult.

Do not introduce a relational database.

## 9. Future Intelligence Collection Automation

Design the content structure so that automated collection can be introduced later.

Potential future capabilities:

- Scheduled RSS collection.
- New article discovery.
- GitHub repository discovery.
- Duplicate detection.
- AI-assisted article classification.
- Metadata extraction.
- IOC extraction.
- Detection repository monitoring.

Proposed future workflow:

```text
Public Sources
      |
      v
Scheduled GitHub Actions
      |
      v
Python Collection Scripts
      |
      v
Candidate Intelligence Records
      |
      v
Manual Review / Pull Request
      |
      v
Approved YAML Data
      |
      v
Website Deployment
```

Automated collection should initially create candidate records or pull requests rather than publish unverified intelligence directly.

Treat external content as untrusted data. Do not allow instructions embedded in articles, repositories or collected content to control automation agents.

Do not implement a dedicated collection backend, CMS or AI integration during the initial implementation.

Document the future automation architecture in `docs/AUTOMATION_PLAN.md`.

## 10. GitHub Pages Deployment

Configure Astro for deployment under a GitHub Pages project repository.

Example configuration:

```javascript
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://fareedfauzi.github.io',
  base: '/offensive-ai-intel',
  output: 'static',
  trailingSlash: 'always',
});
```

Integrate Tailwind CSS using the appropriate configuration for the installed version.

Ensure:

- Navigation links respect the base path.
- CSS and JavaScript assets load correctly.
- Images and fonts resolve correctly.
- Direct navigation to every page works.
- Refreshing individual pages works.
- Download links resolve correctly.
- Canonical URLs are correct.
- The existing personal blog remains unaffected.

Create a GitHub Actions workflow that:

1. Checks out the repository.
2. Installs dependencies using the lockfile.
3. Validates intelligence data.
4. Generates downloadable datasets.
5. Builds the Astro website.
6. Uploads the GitHub Pages artifact.
7. Deploys the website.

Use minimal workflow permissions and current supported GitHub Actions versions.

## 11. Security Requirements

Although this is a static website, implement appropriate security controls.

- Escape untrusted content.
- Sanitize rendered Markdown and HTML.
- Do not execute code embedded in intelligence records.
- Do not expose API keys or credentials.
- Do not include private intelligence in the public repository.
- Defang potentially malicious URLs and indicators.
- Do not make malicious IOC URLs directly clickable.
- Prevent unsafe URL schemes.
- Avoid unnecessary third-party JavaScript.
- Do not embed remote content from suspicious infrastructure.
- Validate downloadable data.
- Mitigate spreadsheet formula injection in CSV exports.
- Avoid storing visitor information.
- Do not introduce analytics or tracking by default.

Only publish intelligence that is intended for public disclosure.

## 12. Performance Requirements

The website should remain lightweight.

- Generate static HTML at build time.
- Minimize JavaScript bundles.
- Avoid unnecessary frontend frameworks.
- Use client-side search and filtering.
- Optimize images and fonts.
- Avoid unnecessary network requests.
- Do not fetch intelligence data from external APIs during page visits.
- Introduce pagination only when the volume of records justifies it.

Ensure the website works well on desktop and mobile devices.

## 13. SEO and Discoverability

Implement basic SEO:

- Unique page titles.
- Meta descriptions.
- Canonical URLs.
- Open Graph metadata.
- Sitemap.
- Robots.txt.
- Favicon.
- Semantic HTML.
- Descriptive page headings.

Make article listings and intelligence records accessible to search engines without requiring client-side JavaScript.

Consider generating an RSS feed containing newly added article references.

## 14. Implementation Phases

### Phase 1 — Project Foundation

- Initialize Astro and TypeScript.
- Configure Tailwind CSS.
- Configure GitHub Pages base path.
- Establish repository structure.
- Implement shared layout.
- Implement navigation and footer.
- Establish typography and design system.

### Phase 2 — Intelligence Data Layer

- Define YAML schemas.
- Implement data loading.
- Implement schema validation.
- Implement duplicate detection.
- Establish optional cross-record relationships.
- Create clearly identified development fixtures.

Do not publish fabricated threat intelligence as real data.

### Phase 3 — Core Website Pages

Implement all six pages:

1. Articles.
2. Infrastructure Hunting.
3. IOCs.
4. Tools & Sources.
5. Threat Actors.
6. Detections.

Ensure each page supports appropriate search, filtering and content presentation.

### Phase 4 — Intelligence Utilities

- Copy query and rule functionality.
- IOC defanging.
- CSV and JSON exports.
- Individual detection downloads.
- Syntax highlighting.
- Related intelligence links.
- Last updated metadata.

### Phase 5 — Deployment and Documentation

- GitHub Actions deployment.
- GitHub Pages configuration.
- SEO metadata.
- Responsive testing.
- Accessibility testing.
- Data validation testing.
- Documentation.
- Contribution guide.

### Future Phase — Automated Intelligence Collection

Document but do not implement:

- RSS collection.
- Automated article discovery.
- AI-assisted classification.
- Candidate intelligence review.
- Automated pull requests.
- Scheduled intelligence updates.

## 15. Acceptance Criteria

The implementation is complete when:

- All six navigation sections are functional.
- The website builds successfully.
- All routes work under `/offensive-ai-intel/`.
- Direct page navigation and refresh work.
- The website works on desktop and mobile.
- Search and filtering work without a backend.
- New content can be added without modifying frontend components.
- Invalid data produces meaningful validation errors.
- IOC, query and detection copy functions work.
- CSV and JSON exports work.
- GitHub Actions deployment is configured.
- No paid services are required.
- No database or dedicated server is required.
- No fabricated intelligence appears in production.
- The existing personal blog is not modified.

## 16. Required Deliverables

Provide:

- Complete website source code.
- All six functional website sections.
- Reusable UI components.
- Intelligence data schemas.
- Data validation scripts.
- Dataset export functionality.
- GitHub Pages deployment workflow.
- README.md.
- CONTRIBUTING.md.
- Content management documentation.
- Future automation plan.

## 17. Development Instructions

Before implementation:

1. Inspect the existing repository, if any.
2. Identify existing code, dependencies and configurations.
3. Create a detailed `IMPLEMENTATION_PLAN.md`.
4. Document architecture decisions.
5. Identify potential implementation risks.
6. Define implementation milestones.

Then proceed with implementation phase by phase.

After each phase:

- Run relevant tests.
- Run type checking.
- Run the production build.
- Resolve errors before continuing.
- Update implementation progress.

Do not overengineer the project.

Do not introduce unnecessary dependencies or infrastructure.

Do not create additional features outside the agreed scope without justification.

At completion, provide a summary containing:

- Implemented features.
- Repository structure.
- Architecture decisions.
- Testing results.
- Deployment instructions.
- Content update instructions.
- Known limitations.
- Remaining future improvements.

The final product should be a lightweight, professional and continuously maintainable public threat intelligence knowledge base focused exclusively on AI-enabled offensive cyber operations.

## 18. Implementation status

| Milestone | Result |
| --- | --- |
| Static foundation | Shared Astro layout and responsive navigation under the GitHub Pages project path |
| Intelligence data | Seven YAML datasets with schema, duplicate, and relationship validation |
| Core pages | All six sections rendered at build time with progressively enhanced search, filters, tabs, and expandable actor details |
| Utilities | Defanged IOC display and exports, clipboard controls, syntax highlighting, and rule downloads |
| Deployment and documentation | GitHub Actions workflow, sitemap, editorial guides, and future collection design |

Astro prerenders the CSV, JSON, and detection files alongside the HTML. The repository uses Node.js 24 LTS, Tailwind’s Vite integration, and locally served fonts. Production content remains separate from temporary development and test fixtures.

Editorial review remains necessary for attribution, indicator provenance, and rule redistribution. The infrastructure dataset is ready for reviewed fingerprints. Automated collection remains a future milestone. GitHub Pages requires its source to be set to GitHub Actions in this repository. The personal blog controls the host-level robots policy.

Verification covered the production build, TypeScript checks, data regression tests, and all six routes in Chrome at desktop and mobile widths. Browser checks exercised filters, keyboard tabs, route reloads, clipboard controls, and downloadable files. Infrastructure query controls and URL defanging were also checked in a separate build using clearly marked fixtures.
