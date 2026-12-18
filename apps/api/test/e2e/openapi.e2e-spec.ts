/**
 * OpenAPI contract: generated from the running app's controllers/DTOs and compared with
 * the checked-in packages/api-contracts/openapi/openapi.v1.json (CI fails on drift).
 * Regenerate with: pnpm --filter @digital-ekub/api contracts:generate
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildOpenApiDocument } from '../../src/bootstrap/openapi';
import { ErrorCodes } from '../../src/common/errors/error-codes';
import { createTestApp, TestApp } from '../helpers/test-app';

const CONTRACTS = join(__dirname, '../../../../packages/api-contracts');
const OPENAPI_FILE = join(CONTRACTS, 'openapi/openapi.v1.json');
const ERRORS_FILE = join(CONTRACTS, 'error-codes.json');
const update = process.env.UPDATE_CONTRACTS === '1';

let t: TestApp;
beforeAll(async () => {
  // Contracts describe the production surface: no dev-only routes.
  // Production drivers too (staging refuses test-only storage); neither connects at boot.
  t = await createTestApp({
    SMS_PROVIDER: 'sink',
    NODE_ENV: 'staging',
    STORAGE_DRIVER: 's3',
    MALWARE_SCANNER: 'clamd',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
  });
});
afterAll(async () => {
  await t.close();
});

function check(file: string, generated: string): void {
  if (update) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, generated);
    return;
  }
  expect(existsSync(file)).toBe(true);
  expect(readFileSync(file, 'utf8')).toBe(generated);
}

it('openapi.v1.json matches the code', () => {
  const doc = buildOpenApiDocument(t.app);
  expect(Object.keys(doc.paths).some((p) => p.startsWith('/api/v1/dev/'))).toBe(false);
  check(OPENAPI_FILE, JSON.stringify(doc, null, 2) + '\n');
});

/**
 * `@ApiProperty({ nullable: true })` on a `string | null` property gives Swagger no runtime type,
 * so it documents an untyped `object` and the generated clients lose the field's type. Every
 * nullable property must name its type; free-form objects must say so explicitly here.
 */
const FREE_FORM = new Set([
  'PaymentEventResponse.detail',
  'ReconRunResponse.totals',
  'SubscriptionPaymentRef.nextAction',
]);

it('documents a type for every nullable property', () => {
  const doc = buildOpenApiDocument(t.app);
  const untyped: string[] = [];
  for (const [name, schema] of Object.entries(doc.components?.schemas ?? {})) {
    const props = (schema as { properties?: Record<string, Record<string, unknown>> }).properties ?? {};
    for (const [prop, s] of Object.entries(props)) {
      const bare = s.type === 'object' && !s.properties && !s.additionalProperties && !s.allOf && !s.$ref;
      if (s.nullable === true && bare && !FREE_FORM.has(`${name}.${prop}`)) untyped.push(`${name}.${prop}`);
    }
  }
  expect(untyped).toEqual([]);
});

it('error-codes.json matches the code', () => {
  check(ERRORS_FILE, JSON.stringify(ErrorCodes, null, 2) + '\n');
});
