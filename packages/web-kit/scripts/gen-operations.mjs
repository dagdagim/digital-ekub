// Builds an app's operation registry (src/generated/operations.json) from the API contract: each
// operation with its permissions, step-up and idempotency flags, parameters and a $ref-free
// request schema. The apps render lists, detail pages and action forms from it.
//
//   node packages/web-kit/scripts/gen-operations.mjs <admin|web> <output.json>
//
// Run after `pnpm contracts:generate`; each app's tests fail when its file is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const CONTRACT = path.join(import.meta.dirname, '../../api-contracts/openapi/openapi.v1.json');

/**
 * Which operations each app may call. Token endpoints are excluded everywhere: the BFF performs
 * them itself and the page never sees a token.
 */
export const PROFILES = {
  admin: {
    include: (p) => p.startsWith('/api/v1/admin/'),
    exclude: new Set([
      'POST /api/v1/admin/auth/login',
      'POST /api/v1/admin/auth/refresh',
      'POST /api/v1/admin/auth/setup',
      // Public staff onboarding: only their own pages call these, through dedicated BFF routes.
      'POST /api/v1/admin/auth/signup',
      'POST /api/v1/admin/auth/invitation',
      'POST /api/v1/admin/auth/invitation/accept',
    ]),
  },
  web: {
    include: (p) =>
      p.startsWith('/api/v1/') &&
      !p.startsWith('/api/v1/admin/') &&
      !p.startsWith('/api/v1/dev/') &&
      !p.startsWith('/api/v1/health') &&
      !p.includes('/webhooks/'),
    exclude: new Set([
      'POST /api/v1/auth/register',
      'POST /api/v1/auth/register/complete',
      'POST /api/v1/auth/verify-otp',
      'POST /api/v1/auth/login',
      'POST /api/v1/auth/login/device-verified',
      'POST /api/v1/auth/refresh',
      'POST /api/v1/auth/logout',
      'POST /api/v1/auth/pin/reset',
      'POST /api/v1/auth/pin/reset/complete',
    ]),
  },
};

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

export function buildOperations(doc, profile) {
  const ops = {};
  for (const [p, methods] of Object.entries(doc.paths)) {
    if (!profile.include(p)) continue;
    for (const [method, op] of Object.entries(methods)) {
      const key = `${method.toUpperCase()} ${p}`;
      if (profile.exclude.has(key)) continue;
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
        // Optimistic locking: the client must send the ETag it last read.
        ifMatch: (op.parameters ?? []).some((x) => x.in === 'header' && x.name.toLowerCase() === 'if-match'),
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

export function render(doc, profileName) {
  const profile = PROFILES[profileName];
  if (!profile) throw new Error(`unknown profile ${profileName}`);
  return JSON.stringify(buildOperations(doc, profile), null, 2) + '\n';
}

export function readContract() {
  return JSON.parse(readFileSync(CONTRACT, 'utf8'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const [profileName, output] = process.argv.slice(2);
  if (!profileName || !output) {
    console.error('usage: gen-operations.mjs <admin|web> <output.json>');
    process.exit(2);
  }
  const text = render(readContract(), profileName);
  writeFileSync(output, text);
  console.log(`wrote ${Object.keys(JSON.parse(text)).length} operations to ${output}`);
}
