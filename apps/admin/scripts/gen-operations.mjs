// Builds src/generated/operations.json from the API contract: every /api/v1/admin operation with
// its permissions, step-up and idempotency flags, parameters and a $ref-free request schema.
// The portal renders lists, detail pages and action forms from it. Run after `pnpm contracts:generate`.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
export const CONTRACT = path.join(here, '../../../packages/api-contracts/openapi/openapi.v1.json');
export const OUTPUT = path.join(here, '../src/generated/operations.json');

/** Hidden from the portal: the BFF performs these itself and never exposes refresh tokens. */
const EXCLUDED = new Set(['POST /api/v1/admin/auth/login', 'POST /api/v1/admin/auth/refresh']);

function resolve(schema, doc, depth = 0) {
  if (!schema || typeof schema !== 'object') return schema;
  if (depth > 8) return {};
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop();
    return resolve(doc.components.schemas[name], doc, depth + 1);
  }
  if (Array.isArray(schema.allOf) && schema.allOf.length === 1) {
    const { allOf, ...rest } = schema;
    return { ...resolve(allOf[0], doc, depth + 1), ...strip(rest) };
  }
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'example' || k === 'examples') continue;
    if (k === 'properties') {
      out.properties = Object.fromEntries(Object.entries(v).map(([p, s]) => [p, resolve(s, doc, depth + 1)]));
    } else if (k === 'items') {
      out.items = resolve(v, doc, depth + 1);
    } else {
      out[k] = v;
    }
  }
  return out;
}

const strip = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'example'));

export function buildOperations(doc) {
  const ops = {};
  for (const [p, methods] of Object.entries(doc.paths)) {
    if (!p.startsWith('/api/v1/admin/')) continue;
    for (const [method, op] of Object.entries(methods)) {
      const key = `${method.toUpperCase()} ${p}`;
      if (EXCLUDED.has(key)) continue;
      const params = (op.parameters ?? []).filter((x) => x.in === 'path' || x.in === 'query');
      const body = op.requestBody?.content?.['application/json']?.schema;
      ops[key] = {
        method: method.toUpperCase(),
        path: p,
        summary: op.summary ?? null,
        description: op.description ?? null,
        tag: op.tags?.[0] ?? null,
        permissions: op['x-permissions'] ?? [],
        stepUp: op['x-step-up'] === true,
        idempotent: op['x-idempotent'] === true,
        pathParams: params.filter((x) => x.in === 'path').map((x) => x.name),
        query: params
          .filter((x) => x.in === 'query' && x.name !== 'limit' && x.name !== 'cursor')
          .map((x) => ({
            name: x.name,
            required: x.required === true,
            description: x.description ?? null,
            schema: resolve(x.schema, doc),
          })),
        paginated: params.some((x) => x.name === 'cursor'),
        body: body ? resolve(body, doc) : null,
      };
    }
  }
  return Object.fromEntries(Object.entries(ops).sort(([a], [b]) => a.localeCompare(b)));
}

export function render(doc) {
  return JSON.stringify(buildOperations(doc), null, 2) + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const doc = JSON.parse(readFileSync(CONTRACT, 'utf8'));
  writeFileSync(OUTPUT, render(doc));
  console.log(
    `wrote ${Object.keys(buildOperations(doc)).length} operations to ${path.relative(process.cwd(), OUTPUT)}`,
  );
}
