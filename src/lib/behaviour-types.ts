export const behaviourCategories = {
  cadence: 'Execution cadence',
  adaptation: 'Adaptation and validation',
  discovery: 'Discovery and collection',
  identity: 'Identity and credential activity',
  execution: 'Process and workload execution',
  pivot: 'Cross-system access',
  persistence: 'Persistence and repeat access',
} as const;

export const behaviourEvidence = {
  incident: 'Incident reporting',
  honeypot: 'Honeypot observation',
  lab: 'Controlled exercise',
  research: 'Research assessment',
  hypothesis: 'Hunting hypothesis',
} as const;
