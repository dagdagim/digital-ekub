import { detailOperations as detailsIn, type Operation } from '@digital-ekub/web-kit/ui';
import registry from '@/generated/operations.json';

export { actionLabel, allowed, fillPath, humanize } from '@digital-ekub/web-kit/ui';
export type { JsonSchema, Operation, QueryParam } from '@digital-ekub/web-kit/ui';

/** The staff operations from the API contract (scripts in packages/web-kit generate the file). */
export const OPERATIONS = registry as unknown as Record<string, Operation>;

export function operation(key: string): Operation {
  const op = OPERATIONS[key];
  if (!op) throw new Error(`unknown operation ${key}`);
  return op;
}

/** Actions and lookups on one record of the staff API. */
export function detailOperations(detailPath: string) {
  return detailsIn(OPERATIONS, detailPath);
}
