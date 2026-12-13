import registry from '@/generated/operations.json';

export interface JsonSchema {
  type?: string;
  format?: string;
  enum?: unknown[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  nullable?: boolean;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}

export interface QueryParam {
  name: string;
  required: boolean;
  description: string | null;
  schema: JsonSchema;
}

export interface Operation {
  method: string;
  path: string;
  summary: string | null;
  description: string | null;
  tag: string | null;
  permissions: string[];
  stepUp: boolean;
  idempotent: boolean;
  pathParams: string[];
  query: QueryParam[];
  paginated: boolean;
  body: JsonSchema | null;
}

export const OPERATIONS = registry as unknown as Record<string, Operation>;

export function operation(key: string): Operation {
  const op = OPERATIONS[key];
  if (!op) throw new Error(`unknown operation ${key}`);
  return op;
}

export function allowed(op: Operation, permissions: ReadonlySet<string>): boolean {
  return op.permissions.every((p) => permissions.has(p));
}

/** `/api/v1/admin/users/{id}` + `{ id }` → `/api/v1/admin/users/<id>`; every value is encoded. */
export function fillPath(path: string, params: Record<string, string>): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined || v === '') throw new Error(`missing path parameter ${name}`);
    return encodeURIComponent(v);
  });
}

/** "POST /api/v1/admin/disputes/{id}/block-payout" → "Block payout"; "PATCH …/{id}" → "Edit". */
export function actionLabel(op: Operation): string {
  if (op.summary) return op.summary;
  const last = op.path.split('/').pop() ?? '';
  if (last.startsWith('{')) return op.method === 'DELETE' ? 'Delete' : 'Edit';
  return humanize(last);
}

export function humanize(s: string): string {
  const t = s
    .replace(/[-_]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Actions on one resource: every POST/PUT/PATCH whose path is the detail path or one level below
 * it, plus GET sub-views that need more parameters (view links, raw payloads).
 */
export function detailOperations(detailPath: string): { actions: Operation[]; views: Operation[] } {
  const actions: Operation[] = [];
  const views: Operation[] = [];
  for (const op of Object.values(OPERATIONS)) {
    const below = op.path.startsWith(`${detailPath}/`);
    if (op.path === detailPath && op.method !== 'GET') actions.push(op);
    else if (below && op.method !== 'GET') actions.push(op);
    else if (below && op.method === 'GET') views.push(op);
  }
  return { actions, views };
}
