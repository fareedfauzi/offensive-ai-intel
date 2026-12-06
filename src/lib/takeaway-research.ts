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

type Report = keyof typeof reportIds;
export const findings: { title: string; text: string; sources: Report[]; actor?: string }[] = [
  { title: 'Conventional weaknesses still create the opening.', text: 'Datadog documented activity using compromised long-lived AWS keys. Microsoft attributed activity following compromise of ConnectWise Cloud Backup credentials to Storm-0940. Both cases put credential scope and downstream access at the center of the investigation.', sources: ['aws', 'storm'], actor: 'storm-0940' },
  { title: 'The interval between dependent actions can shrink.', text: 'Microsoft observed quick variations after failures and rapid follow-on actions in ARTEX activity. Build timelines across application, identity and endpoint logs so the handoff between stages survives individual alert thresholds.', sources: ['microsoft', 'fbi'] },
  { title: 'General-purpose coding assistants appear in intrusion reporting.', text: 'Hunt.io associated Claude Code and DeepSeek with suspected operators targeting government and financial systems. Separate evidence of how a tool was used from its presence or ordinary legitimate use.', sources: ['hunt'] },
  { title: 'Recovered state can explain what network logs leave out.', text: 'Etugen used operator notes and recovered files in a staging-server investigation involving stolen LLM credentials. The material gave context about the operation’s objective. It establishes a benefit of recovering operator-side evidence, with AI execution requiring its own evidence.', sources: ['etugen'] },
  { title: 'Autonomy is an assessment of a stage and its boundaries.', text: 'Google and Mandiant describe actors delegating discrete tasks and phases during live intrusions. Record what the agent selected and executed, where operator approval was observed, and which parts of the operation the evidence does not cover.', sources: ['google', 'tracker'] },
];

export const surfaces: { name: string; technology: string; observation: string; sources?: Report[] }[] = [
  { name: 'Web applications and APIs', technology: 'Public and internal web apps, API gateways', observation: 'Reported application reconnaissance and exploitation of exposed services. Examine access controls and application audit trails for successful actions.', sources: ['fbi', 'microsoft'] },
  { name: 'Internal servers and databases', technology: 'Server workloads, database services', observation: 'Google and Mandiant describe database exploitation and lateral movement during intrusions. Review service reachability and account privileges along the observed path.', sources: ['google'] },
  { name: 'Network infrastructure', technology: 'Internal routes, network and remote-access services', observation: 'Internal movement is documented. Treat direct compromise of routers or switches as a separate hypothesis until device telemetry supports it.', sources: ['google'] },
  { name: 'Cloud infrastructure and IAM', technology: 'AWS IAM, CloudWatch, workload accounts', observation: 'Compromised long-lived keys preceded searches of cloud logs for sensitive information.', sources: ['aws'] },
  { name: 'Identity and authentication services', technology: 'Amazon Cognito user pools and application identities', observation: 'Datadog documented public self-registration and subsequent attempts to enumerate cloud resources. Verify whether issued identities had access beyond the intended application.', sources: ['aws'] },
  { name: 'Software supply chain and CI/CD', technology: 'Connected backup applications, build and release systems', observation: 'Microsoft documented abuse of trusted backup application credentials. Direct manipulation of a build or release pipeline is a separate investigation path.', sources: ['storm'] },
  { name: 'SaaS applications', technology: 'Cloud backup and connected apps', observation: 'The Storm-0940 case illustrates downstream exposure through a compromised integration credential. Review the permissions and consumers of connected app identities.', sources: ['storm'] },
  { name: 'Container infrastructure', technology: 'Registries, orchestrators, workload identities', observation: 'Collection priority where present. Registry, cluster and cloud audit logs can establish whether an affected identity touched workloads or images.' },
];

export const methods = [
  ['Open directory research', 'Use published case material or evidence recovered with authorization to reconstruct operator objectives from notes, configurations, logs and campaign records. Preserve original timestamps and examine recovered files offline.'],
  ['Infrastructure hunting', 'Track provider-reported exposure and compare historical DNS, certificate and HTTP metadata for assets in scope. Shared hosting and scanner lineage matter when comparing observations.'],
  ['Honeypot intelligence', 'Use authorized decoys to capture action order, attempts, outcomes and changes in behavior. Compare activity against the sensor baseline.'],
  ['Underground monitoring', 'Track legally accessible public actor statements and claims about tools or services. Preserve provenance and seek independent corroboration.'],
  ['Repository monitoring', 'Review public release notes, manifests and documentation for changes in agent features, permissions and integrations. Record availability separately from documented abuse.'],
  ['AI provider disclosures', 'Extract the reported actor, activity, model or service and what the provider directly observed. Capture visibility gaps across execution and outcomes.'],
  ['Malware intelligence', 'Use published sample analysis to distinguish model use at runtime from suspected AI assistance during development.'],
  ['Research monitoring', 'Compare vendor and responder case studies against original sources. Track whether multiple summaries describe the same underlying incident.'],
];

export const defense = [
  { title: 'Reduce exploitation opportunities', rows: [
    ['Exposure monitoring and CVE patching', 'Close reachable, vulnerable services quickly. Prioritize externally exposed systems and administrative interfaces with access to sensitive services.'],
    ['Code review and API authorization', 'Enforce resource-level authorization server-side. Alternate routes and API versions should apply the same checks.'],
    ['Secret scanning and remediation', 'Scan code, build outputs and logs. Remove exposed secrets and verify revocation before a discovered credential can be used again.'],
    ['WAF and adaptive rate limits', 'Slow bursts and repeated failures with limits scoped to identities and routes. Inspect successful follow-on actions and tune against legitimate clients.'],
  ] },
  { title: 'Limit the impact of compromise', rows: [
    ['Phishing-resistant MFA and Conditional Access', 'Constrain interactive sign-ins by device and risk. Apply separate controls to workload credentials and active sessions.'],
    ['Least privilege and privileged access management', 'Keep standing privileges low and use short-lived elevation. This limits what a compromised principal can do before responders intervene.'],
    ['Secret revocation and rotation', 'Revoke exposed keys and associated sessions where supported. Rotate downstream secrets and verify the old credentials fail.'],
    ['Segmentation and east-west controls', 'Restrict service-to-service access from exposed workloads, especially to identity systems, data stores and management planes.'],
    ['Endpoint and cloud hardening, allowlisting and egress filtering', 'Limit what a compromised workload can execute or reach. Keep audit coverage on denied and successful actions.'],
  ] },
  { title: 'Accelerate detection and containment', rows: [
    ['Central telemetry and behavioral detection', 'Preserve timestamps, principal and request identifiers across systems so alerts can follow an action through several stages.'],
    ['Honeypots and honeytokens', 'Use instrumented decoys as high-signal pivots and correlate their use with activity on real workloads.'],
    ['Session revocation, endpoint isolation and SOAR', 'Preauthorize narrowly scoped containment actions and test the playbooks. Keep an approval path for high-impact actions and preserve evidence.'],
    ['Continuous security validation', 'Exercise detection and containment in authorized environments. Measure the time to contain and verify that access was actually removed.'],
  ] },
];

export const hunts: { title: string; hypothesis: string; behavior: string; telemetry: string; correlation: string; verify: string; alternative: string; sources?: Report[]; detection?: string }[] = [
  { title: 'Adaptive execution', hypothesis: 'A workflow changes its next action in response to an outcome.', behavior: 'Errors or blocks are followed by a changed request or tool and continued activity toward the same resource.', telemetry: 'WAF, web server, API gateway, application audit and process execution logs.', correlation: 'Join failure, changed action and outcome by session or trace; use process lineage where available.', verify: 'Confirm that the action changed materially and that any reported success reached a protected resource.', alternative: 'SDK retries, failover or an analyst running an approved test.', sources: ['microsoft'] },
  { title: 'Machine-paced execution', hypothesis: 'Dependent actions are being sequenced automatically.', behavior: 'Distinct stages occur close together, such as credential access followed by authentication under that credential.', telemetry: 'Identity, secrets audit, endpoint and cloud audit logs.', correlation: 'Join by credential ID or authenticated principal and compare event times across systems.', verify: 'Check clock skew, ingestion delay, dependency and successful authentication.', alternative: 'Deployment jobs, credential rotation or service account bootstrap.', sources: ['microsoft', 'fbi'] },
  { title: 'Recursive discovery', hypothesis: 'Newly returned resources drive subsequent enumeration.', behavior: 'Activity spreads across routes and then to resources returned by earlier requests.', telemetry: 'API gateway, application, cloud audit and DNS logs.', correlation: 'Match resource IDs returned in authorized telemetry to later accesses by the same session.', verify: 'Establish that the resources were newly visible and that access exceeded normal workflow boundaries.', alternative: 'Asset inventory or a dependency graph crawler.', detection: '25e92c01ba92aaa5d4da' },
  { title: 'Cross-environment pivoting', hypothesis: 'Initial application access leads to another trust boundary.', behavior: 'Web activity precedes internal, cloud or SaaS access under a related workload or identity.', telemetry: 'Web server, firewall, proxy, identity, cloud, database and container audit logs.', correlation: 'Join application request to workload and principal, then to the downstream event.', verify: 'Confirm the credential or trust path and whether the downstream action succeeded.', alternative: 'Expected application integrations or service-to-service calls.', sources: ['storm', 'aws'], detection: '752cc7867ad8e6323a8f' },
  { title: 'Parallel operations', hypothesis: 'One workflow coordinates activity across assets.', behavior: 'Concurrent sessions repeat a similar sequence across assets that rarely share interactive activity.', telemetry: 'Firewall, proxy, DNS, EDR and cloud audit logs.', correlation: 'Group overlapping activity using identity, workload or job identifiers and compare ordered actions.', verify: 'Check for a common source of control and resolve shared egress or infrastructure.', alternative: 'Fleet management, authorized scanners or distributed jobs.' },
  { title: 'Continuous operations', hypothesis: 'A workflow maintains or resumes state between activity windows.', behavior: 'A similar task sequence recurs or resumes after a pause.', telemetry: 'Endpoint, process, application and Git or CI/CD audit logs.', correlation: 'Link activity windows by task identifier, process lineage or checkpoint artifacts.', verify: 'Look for evidence of progress or retained state across the interruption.', alternative: 'Scheduled maintenance, queue consumers or ordinary job retries.' },
  { title: 'Automated validation', hypothesis: 'The workflow checks the effect of a change before advancing.', behavior: 'A modification or attempt is followed by a read, test or status check against the same resource.', telemetry: 'Cloud, container, application and Git or CI/CD audit logs.', correlation: 'Join change and subsequent check using resource ID, principal and session.', verify: 'Confirm that the outcome of the check preceded a dependent action and compare with expected workflows.', alternative: 'Health checks, deployment smoke tests or configuration reconciliation.', detection: 'b010d60c2795f83937e0' },
];

export const artifacts: { title: string; rows: { name: string; examples: string[]; value: string; sources?: Report[]; docs?: (keyof typeof artifactDocs)[] }[] }[] = [
  { title: 'Network artifacts', rows: [
    { name: 'HTTP and TLS fingerprints', examples: ['User-Agent', 'Header ordering', 'JA4'], value: 'Victim-side leads for clustering traffic. Capture at a consistent point and account for reverse proxies, baseline clients and spoofable headers.', sources: ['microsoft'] },
    { name: 'DNS and outbound paths', examples: ['DNS query', 'Destination IP', 'Proxy connection'], value: 'Join connection times and destinations to workload identity and sensitive events. Shared egress can hide which process originated a request.', sources: ['aws'] },
  ] },
  { title: 'Host artifacts', rows: [
    { name: 'Files and installed dependencies', examples: ['Generated script', 'Temporary file', 'Package manifest'], value: 'On an affected host, use file timestamps, hashes and creating processes to separate installed tooling from execution. Etugen’s recovered scripts came from staging material.', sources: ['etugen'] },
    { name: 'Execution and persistence', examples: ['argv', 'Process tree', 'Shell history', 'Scheduled task', 'Service'], value: 'Connect a command or persistence change to its process ancestry, account and host. Compare shell history with independent endpoint and service auditing.' },
  ] },
  { title: 'Agent artifacts', rows: [
    { name: 'Instructions and memory', examples: ['CLAUDE.md', 'AGENTS.md', 'MEMORY.md'], value: 'Show available project guidance or recorded state when recovered from an agent workspace. Compare contents with the effective configuration and actual tool calls.', docs: ['claude', 'codex'] },
    { name: 'Configuration and integrations', examples: ['System prompt', 'MCP configuration', 'Tool permissions', 'Agent skill', 'Framework directory'], value: 'Define possible actions and access boundaries. Use recovered agent-side settings to interpret documented capabilities, then verify execution separately.', sources: ['google'] },
  ] },
  { title: 'Operational artifacts', rows: [
    { name: 'Session and invocation records', examples: ['Conversation history', 'Tool result', 'Retry log'], value: 'Agent-side records can reconstruct decisions, approvals, failures and outputs. Match successful tool results to independent victim telemetry when it exists.', sources: ['google'] },
    { name: 'Campaign records and work products', examples: ['Task queue', 'Campaign database', 'Scan result', 'Generated report'], value: 'Authorized copies can reveal queued versus completed work and intended versus observed targets. Etugen’s staging-server material illustrates the value of operator-side records.', sources: ['etugen'] },
  ] },
];

export const artifactDocs = {
  claude: { label: 'Claude Code memory', href: 'https://code.claude.com/docs/en/memory' },
  codex: { label: 'Codex project instructions', href: 'https://learn.chatgpt.com/docs/agent-configuration/agents-md' },
};
