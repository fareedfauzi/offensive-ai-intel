// Editorial synthesis. Source keys point to existing article records on the page.
export const reportIds = {
  google: 'google-threat-intelligence-group-10-30-artex-and-friends-enter-agentic-offensive-frameworks',
  tracker: 'google-threat-intelligence-group-11-16-agentic-threat-activity-crosses-a-significant-threshold',
  microsoft: 'microsoft-threat-intelligence-11-25-what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse',
  storm: 'microsoft-threat-intelligence-10-21-storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise',
  hunt: 'hunt-io-07-14-chinese-operators-claude-deepseek-government-intrusion',
  etugen: 'etugen-11-13-staging-server-llm-token-heist',
  aws: 'datadog-security-labs-11-09-artex-agentic-attacks-aws-environments',
  shadowserver: 'shadowserver-11-25-agentic-ai-attack-frameworks-in-the-wild-what-our-scans-and-honeypots-show',
  fbi: 'fbi-ic3-psa261205',
  cisa: 'cisa-11-30-defending-against-malicious-use-agentic-offensive-frameworks',
} as const;

export const surfaces = [
  ['Web applications and APIs', 'Exposed services, sign-in portals and protected API routes. Reported activity includes application reconnaissance and exploitation.'],
  ['Internal infrastructure', 'Servers, databases and remote administration. Google and Mandiant documented database exploitation and lateral movement.'],
  ['Cloud and identity', 'IAM keys, self-registration and connected apps. Cases include cloud log searches with stolen keys and abuse of a trusted backup integration.'],
] as const;

export const methods = [
  ['Open directory hunting', 'From published reports or authorized evidence: operator notes, staging files, logs and campaign records.'],
  ['Infrastructure hunting', 'Provider-reported exposure, historical DNS, certificates and HTTP metadata for assets in scope.'],
  ['Threat actor and campaign tracking', 'Actor names, victimology, targeted technology, delegated stages and evidence of operator approvals.'],
  ['Agent and tool monitoring', 'Framework releases, model integrations, tool permissions and skills. Record availability separately from documented use.'],
  ['Honeypot intelligence', 'Action order, retry patterns, outcomes and payloads from authorized decoys.'],
  ['OSINT and underground monitoring', 'Public claims, vendor reports and AI-provider disclosures. Record provenance and corroboration.'],
] as const;

export const defense = [
  ['Exposure and applications', 'Attack surface management, CVE patching, source code review, API authorization and adaptive rate limiting. Prioritize reachable admin services.'],
  ['Identity and secrets', 'Phishing-resistant MFA, Conditional Access, least privilege, secret scanning, revocation and rotation.'],
  ['Infrastructure', 'Network segmentation, endpoint and cloud hardening, egress filtering.'],
  ['Containment', 'Automated session revocation and endpoint isolation. Test playbooks and preserve evidence.'],
] as const;

export const hunts = [
  ['Rapid adaptation after errors', 'Failure → changed action → outcome. Join by trace or session. Check for ordinary client retries.'],
  ['Machine-paced execution', 'Time dependent stages using event timestamps. Check skew and batching.'],
  ['Recursive discovery', 'Resource returned → same session accesses or enumerates it. Compare with inventory jobs.'],
  ['Credential access followed by authentication', 'Secret access → sign-in → sensitive action. Join by key or principal.'],
  ['Cross-environment pivoting', 'Application request → workload identity → internal, SaaS or cloud action.'],
  ['Parallel operations', 'Concurrent sequences across assets. Check shared egress and scheduled jobs.'],
  ['Sustained execution', 'Repeated or resumed task sequence. Look for state carried across gaps.'],
  ['Tool switching', 'Failed attempt → different child process → same objective. Verify process ancestry.'],
  ['Automated validation', 'Change → read or test → dependent action. Join by resource and principal. Check deployment health checks.'],
] as const;

export const telemetry = [
  'WAF and web server logs', 'Application and API gateway logs', 'Firewall, proxy and DNS logs',
  'Identity logs', 'Cloud audit logs', 'Endpoint and process logs', 'Database audit logs', 'CI/CD audit logs',
];
