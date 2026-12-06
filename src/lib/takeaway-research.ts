// Editorial synthesis. Source keys point to existing article records on the page.
export const reportIds = {
  gambit: 'gambit-security-09-22-autonomous-ai-agents-online-retailers-25-a-company',
  roth: 'florian-roth-11-25-aofs-and-defensive-minimalism-slides-en-pdf',
  elastic: 'elastic-security-labs-11-13-agentic-offensive-frameworks-detection-artex',
  siem: 'gabriel-abdelgawad-11-24-what-my-siem-missed-when-i-ran-artex',
  sathye: 'sathye-artex-defenders-field-guide',
  cloudflare: 'cloudflare-11-13-adapting-to-ai-penetration-testing-orchestrators',
  csa: 'cloud-security-alliance-11-06-csa-research-note-agentic-intrusion-financial-api-abuse-2026',
  scanmalware: 'scanmalware-11-07-agentic-hacking-frameworks',
  censys: 'censys-11-05-artex-agentic-asbestos',
  stepsecurity: 'stepsecurity-11-12-artex-ai-pentesting-tool-attackers-leaked-secrets',
  unit42: 'unit-42-11-11-artex-and-ai-powered-red-teaming-tools',
  assisted: 'openai-state-affiliated-actors-2024',
  google: 'google-threat-intelligence-group-10-30-artex-and-friends-enter-agentic-offensive-frameworks',
  tracker: 'google-threat-intelligence-group-11-16-agentic-threat-activity-crosses-a-significant-threshold',
  microsoft: 'microsoft-threat-intelligence-11-25-what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse',
  storm: 'microsoft-threat-intelligence-10-21-storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise',
  huntInfrastructure: 'hunt-io-11-04-artex-south-korea-bank-infrastructure',
  hunt: 'hunt-io-07-14-chinese-operators-claude-deepseek-government-intrusion',
  etugen: 'etugen-11-13-staging-server-llm-token-heist',
  aws: 'datadog-security-labs-11-09-artex-agentic-attacks-aws-environments',
  shadowserver: 'shadowserver-11-25-agentic-ai-attack-frameworks-in-the-wild-what-our-scans-and-honeypots-show',
  fbi: 'fbi-ic3-psa261205',
  malware: 'gtig-ai-threat-tracker-november-2025',
  papercut: 'greynoise-09-09-ai-orchestrated-campaign-against-papercut-ng-mf',
  cisa: 'cisa-11-30-defending-against-malicious-use-agentic-offensive-frameworks',
} as const;

export const overlookedSurfaces = [
  ['Non-production', 'Staging, UAT, development systems and test APIs.'],
  ['Legacy systems', 'Forgotten apps, deprecated APIs, unsupported software and idle admin interfaces.'],
  ['Documentation and data', 'Internal wikis, backups, configs, build logs and archived secrets.'],
  ['Forgotten identities', 'Stale users, idle service accounts, old API keys and unused OAuth grants.'],
  ['Third-party access', 'Supplier portals, SaaS integrations, external support accounts and shared credentials.'],
  ['Software supply chain', 'Unused packages, browser and IDE extensions, build systems and CI/CD credentials.'],
];

export const infrastructureClasses = [
  ['Identified', 'Technical evidence matches a framework.'],
  ['Exposed', 'The framework service is accessible from the internet.'],
  ['Suspicious', 'Additional indicators warrant investigation.'],
  ['Malicious', 'Evidence links the infrastructure to malicious activity.'],
];

export const minimalism = [
  ['Exposure', 'Retire unused public and non-production services. Make private apps private and block direct origin access.'],
  ['Features', 'Disable unused plugins and protocols. Remove deprecated APIs and review defaults.'],
  ['Identities', 'Delete stale users and service accounts. Revoke unused OAuth grants and standing privileges.'],
  ['Secrets', 'Use short-lived, scoped credentials. Revoke exposed keys and remove secrets from code and build logs.'],
  ['Dependencies', 'Remove unused packages and integrations. Review browser and IDE extensions.'],
  ['Internal paths', 'Separate development, test and production. Remove unnecessary trusts, shared credentials and service access.'],
];

export const correlations = [
  ['Authentication probing', 'Repeated failures → request changes → successful sign-in. Compare client diversity and sessions.'],
  ['Business logic abuse', 'Unusual small transaction → related validation → rising transaction volume. Join account and beneficiary.'],
  ['Identity and supply chain', 'New credential → privilege change → sensitive access. Trace unexpected token use into repos and builds.'],
  ['Repeat and distributed activity', 'Check for renewed activity after partial fixes and related sessions sharing an identity or credential across environments.'],
  ['Internal discovery', 'Initial access → service discovery → new access attempts. Pivot on workload and identity.'],
  ['Defense and data changes', 'Join security-tool or logging changes to later bulk or sequential reads. Keep enough history to catch slow activity.'],
];

export const visibilityChecks = [
  ['Application coverage', 'Do internal and undocumented routes log failures, successes, authorization denials and business transactions?'],
  ['Identity and secrets', 'Can you connect service account actions, permission changes and secret reads to later credential use?'],
  ['Internal movement', 'Can you trace connections between internal services and across environments?'],
  ['Audit resilience', 'Are logs forwarded off-host and protected from edits or deletion?'],
  ['Enforcement', 'Do WAF, endpoint and response controls record what they allowed, blocked or changed?'],
  ['Response timing', 'In a controlled test, does the rule fire early enough to act before a sensitive operation?'],
];

export const responseActions = [
  ['Prepare', 'Name owners and critical systems. Define authority, pre-approved actions, escalation and approvals. Rehearse response and evidence collection.'],
  ['Contain', 'Isolate affected systems where appropriate. Restrict accounts and network activity. Revoke sessions, tokens and API keys. Protect unaffected environments.'],
  ['Preserve', 'Keep logs, forensic artifacts and application and identity configs in protected storage. Preserve evidence alongside containment where possible.'],
  ['Investigate', 'Go back before the first alert. Check related accounts and hosts, alternate access paths, credential reuse and incomplete fixes.'],
  ['Validate and recover', 'Close access paths and rotate compromised credentials. Verify old access fails, restore safely and monitor for renewed activity.'],
];
