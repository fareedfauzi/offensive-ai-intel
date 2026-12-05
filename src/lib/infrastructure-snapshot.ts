import snapshot from '../../data/external-intelligence/snapshot.json';
import { snapshotSchema } from './infrastructure-feeds';

export function loadInfrastructureSnapshot() {
  return snapshotSchema.parse(snapshot);
}
