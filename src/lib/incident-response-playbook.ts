export const phases = [
  {
    id: 'ir-prepare', label: 'Preparation', heading: 'Prepare before the attack happens.',
    cue: 'Decide who can act, what they can isolate, and how quickly they need to act.',
    groups: [
      { label: 'People', items: ['Name an incident lead, containment decision-makers, and owners for critical systems.', 'Record who can approve high-impact actions and how to reach them in an emergency.'] },
      { label: 'Process', items: ['Inventory business-critical assets and set local response time objectives.', 'Pre-approve reversible actions and rehearse automated playbooks, tabletop exercises, and incident simulations.', 'Test detection coverage, containment effectiveness, and evidence collection.'] },
      { label: 'Technology', items: ['Centralize and protect logs. Prepare tools for forensic collection and secure storage.', 'Test emergency credential revocation, host and network isolation, and identity and cloud response.', 'Verify backups and rehearse restoration.'] },
    ],
  },
  {
    id: 'ir-identify', label: 'Detection & Identification', heading: 'Understand what is happening.',
    cue: 'Set the initial scope by affected identities, assets, and data. Record what is still active.',
    groups: [
      { label: 'Identify', items: ['Record likely initial access and exploited weaknesses. List affected applications, hosts, accounts, credentials, and sensitive data.', 'Capture observed IPs and domains, suspicious processes or scripts, and activity still in progress. Mark what is confirmed.'] },
      { label: 'Assess', items: ['Check for activity across systems, lateral movement, usable credentials, disabled controls, and other open paths.', 'Record possible AI involvement as a separate line of inquiry. Set incident severity from current activity, access, and impact.'] },
      { label: 'Correlate', items: ['Join web, application, endpoint, identity, cloud, and internal network events by time, session, principal, or resource.', 'Use threat intelligence to guide pivots. Validate matches against your own telemetry.'] },
    ],
  },
  {
    id: 'ir-contain', label: 'Containment', heading: 'Contain access, not just the source IP.',
    cue: 'Cut off compromised access across environments and preserve evidence in parallel.',
    groups: [
      { label: 'Endpoint and infrastructure', items: ['Isolate affected endpoints and restrict servers or workloads where appropriate.', 'Limit unnecessary internal connections and keep unaffected environments separate.'] },
      { label: 'Identity and credentials', items: ['Disable or restrict compromised users and service accounts. Revoke sessions, access and refresh tokens, and API keys.', 'Rotate exposed credentials and review suspicious OAuth grants. Verify revocation with the provider and confirm access is denied.'] },
      { label: 'Applications and cloud', items: ['Temporarily restrict affected functions, unauthorized API access, and compromised cloud identities.', 'Protect sensitive resources and limit access between affected environments.'] },
      { label: 'Network', items: ['Block confirmed malicious infrastructure and restrict suspicious outbound connections.', 'Use temporary segmentation to constrain lateral movement. Check for remaining access through other identities and services.'] },
      { label: 'Evidence preservation', items: ['Export relevant logs and configs. Collect volatile evidence when feasible and safe.', 'Record containment changes and timestamps. Protect forensic copies from modification or deletion.'] },
    ],
  },
  {
    id: 'ir-investigate', label: 'Investigation & Forensics', heading: 'Investigate beyond the initial compromise.',
    cue: 'Build a timeline before the first alert and follow identities, credentials, and trust across systems.',
    groups: [
      { label: 'Victim-side', items: ['Reconstruct initial access, commands, generated scripts, credential access, privilege changes, and lateral movement.', 'Check persistence, collection, exfiltration, security-control tampering, and other affected systems. Separate attempts from confirmed outcomes.'] },
      { label: 'Agent-side', items: ['Use only records available through authorized investigation or published intelligence. Identify the framework, model and provider, objective, instructions, and memory.', 'Review session and tool records, planner and worker activity, outcomes, and human approvals. Assess autonomy for the steps the evidence covers.'] },
      { label: 'Expand the scope', items: ['Pivot from the first alert to related applications, servers, identities, cloud and development environments.', 'Check Git, CI/CD, and third-party integrations for shared credentials, permissions, and related events.'] },
    ],
  },
  {
    id: 'ir-eradicate', label: 'Eradication', heading: 'Remove the compromise and close related attack paths.',
    cue: 'Remove persistence and close every identified route that still provides unauthorized access.',
    groups: [
      { label: 'Remove malicious access', items: ['Remove malware, scripts, persistence, unauthorized accounts, services, and scheduled tasks.', 'Remove malicious OAuth apps and unauthorized service-principal credentials. Keep evidence copies.'] },
      { label: 'Fix weaknesses', items: ['Patch exploited vulnerabilities and fix authorization, business rules, and insecure configuration.', 'Retire unnecessary exposed services and restrict internal access.'] },
      { label: 'Invalidate access', items: ['Reset affected passwords. Revoke sessions and tokens, rotate API keys and secrets, and trim permissions.', 'Check shared or reused credentials, connected apps, and trust relationships.'] },
      { label: 'Check alternate paths', items: ['Look for related vulnerabilities and equivalent access through trusted systems, development and production links, and third parties.'] },
    ],
  },
  {
    id: 'ir-recover', label: 'Recovery & Validation', heading: 'Patching does not mean the incident is resolved.',
    cue: 'Restore in stages and verify that old credentials, persistence, and alternate paths are closed.',
    groups: [
      { label: 'Restore', items: ['Rebuild compromised systems where needed. Restore known-good configurations and data from verified backups.', 'Reintroduce isolated systems gradually and confirm sensitive resources remain protected.'] },
      { label: 'Validate before closure', items: ['Retest exploited weaknesses and alternate paths with authorized checks.', 'Confirm old credentials and sessions fail, unauthorized accounts and persistence are gone, and controls enforce restrictions.', 'Generate a test event to confirm logs reach the collector and detections fire.'] },
      { label: 'Watch for return activity', items: ['Monitor renewed sign-in attempts, credential reuse, previously observed infrastructure, and related behavior.', 'Keep monitoring alternate paths after restoring service. Incomplete fixes can leave room for repeat attacks.'] },
    ],
  },
  {
    id: 'ir-learn', label: 'Lessons Learned', heading: 'Turn incident findings into better defenses.',
    cue: 'Feed confirmed findings into threat intelligence, detections, hardening, and response rehearsals.',
    groups: [
      { label: 'Threat intelligence', items: ['Record validated IOCs, infrastructure relationships, attribution confidence, frameworks, techniques, workflows, and observed capabilities or limits.'] },
      { label: 'Detection engineering', items: ['Turn missed sequences into hunting hypotheses and behavioral rules. Improve correlation and test for missed events.'] },
      { label: 'Defensive strategy', items: ['Fix application and identity gaps, remove unnecessary exposure, and improve segmentation, controls, and logging.'] },
      { label: 'Response improvements', items: ['Review delays, approvals, containment results, and evidence gaps. Update playbooks and escalation procedures, and rehearse safe automation.'] },
    ],
  },
];

export const scenarios = [
  ['Web application', 'Restrict affected functions. Preserve web and app logs. Trace app credentials into internal services and fix the exploited and related paths.'],
  ['Identity', 'Restrict compromised identities and revoke sessions and tokens. Check OAuth grants, service principals, connected apps, and credential reuse.'],
  ['Cloud', 'Restrict cloud identities and revoke keys. Preserve cloud audit logs. Trace IAM changes into workloads and storage.'],
  ['Internal infrastructure', 'Isolate hosts and limit lateral movement. Check privileged accounts, collect endpoint and network evidence, and identify related systems.'],
  ['Software supply chain', 'Restrict affected pipelines, revoke build credentials, and preserve Git and build logs. Identify affected artifacts and downstream consumers.'],
  ['AI agent discovered', 'Isolate unauthorized execution environments. Preserve agent state and logs. Check objectives, completed tasks, reachable credentials and resources, affected systems, and human involvement.'],
];

export const principles = [
  ['Act on confirmed activity', 'Start incident response while AI involvement is still being assessed.'],
  ['Contain access', 'Revoke compromised identities and sessions and close alternate paths alongside network blocks.'],
  ['Scope beyond the first alert', 'Connect related applications, identities, endpoints, and cloud resources.'],
  ['Preserve evidence while acting', 'Collect and protect critical evidence alongside containment when feasible.'],
  ['Watch for resumed activity', 'Monitor for retries, credential reuse, and access through a different path.'],
  ['Validate before closure', 'Confirm unauthorized access, persistence, and identified weaknesses are addressed.'],
];

export const metrics = [
  ['Detection and scope', 'Measure first observed activity to detection, then detection to identification of affected assets.'],
  ['Decision and containment', 'Track detection to decision, decision to effective containment, and credential discovery to verified revocation.'],
  ['Evidence and recovery', 'Track time to collect critical evidence and time to validate fixes.'],
  ['Coverage and recurrence', 'Measure logging and detection coverage in exercises and track repeat compromise after remediation.'],
];
