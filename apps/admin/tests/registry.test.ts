import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { readContract, render } from '@digital-ekub/web-kit/gen-operations';
import { actionLabel, detailOperations, fillPath, OPERATIONS, operation } from '@/lib/operations';
import { ID_LINKS, SECTIONS, section } from '@/lib/sections';
import { withNested } from '@/components/common';
import { GUIDES } from '@/lib/guides';
import { QUEUES, queueQuery } from '@/lib/queues';
import { layoutRecord } from '@/lib/record';
import { ACTIONS, since } from '@/lib/words';
import { birthDate } from '@/components/IdCheck';
import { guideFor } from '@digital-ekub/web-kit/guide';

describe('operation registry', () => {
  it('is up to date with the API contract', () => {
    const doc = readContract();
    const current = readFileSync(new URL('../src/generated/operations.json', import.meta.url), 'utf8');
    expect(current.replace(/\r\n/g, '\n')).toBe(render(doc, 'admin'));
  });

  it('never exposes the token endpoints to the page', () => {
    expect(OPERATIONS['POST /api/v1/admin/auth/login']).toBeUndefined();
    expect(OPERATIONS['POST /api/v1/admin/auth/refresh']).toBeUndefined();
    expect(OPERATIONS['POST /api/v1/admin/auth/setup']).toBeUndefined();
    for (const p of ['signup', 'invitation', 'invitation/accept']) {
      expect(OPERATIONS[`POST /api/v1/admin/auth/${p}`]).toBeUndefined();
    }
  });

  it('opens every page with nothing filled in', () => {
    // A page loads before staff choose anything, so its read may not need a value they have not given.
    const missing = SECTIONS.filter((s) => s.read)
      .map((s) => ({ page: s.key, needs: operation(s.read!).query.filter((q) => q.required).map((q) => q.name) }))
      .filter((p) => p.needs.length > 0);
    expect(missing).toEqual([]);
  });

  it('resolves request schemas without $ref', () => {
    expect(JSON.stringify(OPERATIONS)).not.toContain('$ref');
  });

  it('marks sensitive operations', () => {
    expect(operation('POST /api/v1/admin/disputes/{id}/resolve')).toMatchObject({
      stepUp: true,
      idempotent: true,
    });
    expect(operation('GET /api/v1/admin/users').permissions).toEqual(['users:read']);
  });
});

describe('sections', () => {
  it('name table columns the contract returns (where it types the rows)', () => {
    const doc = readContract() as {
      paths: Record<
        string,
        Record<string, { responses: Record<string, { content?: Record<string, { schema: unknown }> }> }>
      >;
      components: {
        schemas: Record<string, { properties?: Record<string, unknown>; type?: string; items?: unknown }>;
      };
    };
    type Schema = {
      $ref?: string;
      allOf?: Schema[];
      properties?: Record<string, Schema>;
      type?: string;
      items?: Schema;
    };
    const deref = (x: Schema | undefined): Schema | undefined =>
      x?.$ref
        ? (doc.components.schemas[x.$ref.split('/').pop()!] as Schema)
        : x?.allOf
          ? deref(x.allOf[0])
          : x;
    for (const s of SECTIONS) {
      if (!s.read || !s.columns) continue;
      const [, path] = s.read.split(' ');
      let schema = deref(
        doc.paths[path!]?.get?.responses['200']?.content?.['application/json']?.schema as Schema,
      );
      if (schema?.type === 'array') schema = deref(schema.items);
      else if (schema?.properties?.data?.type === 'array') schema = deref(schema.properties.data.items);
      else if (schema?.properties?.items?.type === 'array') schema = deref(schema.properties.items.items);
      const props = Object.keys(schema?.properties ?? {});
      if (props.length === 0) continue; // untyped rows: nothing to check against
      expect(
        s.columns.filter((c) => !props.includes(c) && !s.nested?.[c]),
        s.key,
      ).toEqual([]);
      for (const path of Object.values(s.nested ?? {})) {
        let at = schema;
        for (const key of path.split('.')) at = deref(at?.properties?.[key]);
        expect(at, `${s.key}: ${path}`).toBeDefined();
      }
    }
  });

  it('show who sent each identity check, so a reviewer can find one', () => {
    const kyc = section('kyc')!;
    const row = withNested(kyc, { id: '1', applicant: { phoneMasked: '+2519****0020' } });
    expect(row.phoneMasked).toBe('+2519****0020');
    expect(withNested(kyc, { id: '2', applicant: null }).phoneMasked).toBeUndefined();
    expect(kyc.columns?.[0]).toBe('phoneMasked');
  });

  it('reference only operations that exist', () => {
    for (const s of SECTIONS) {
      const keys = [
        s.read,
        s.detail,
        ...(s.pageActions ?? []),
        ...(s.rowActions ?? []),
        ...(s.extraActions ?? []).map((x) => x.op),
      ];
      for (const k of keys.filter(Boolean)) expect(() => operation(k!), `${s.key}: ${k}`).not.toThrow();
    }
  });

  it('have unique keys and link targets that exist', () => {
    expect(new Set(SECTIONS.map((s) => s.key)).size).toBe(SECTIONS.length);
    for (const target of Object.values(ID_LINKS)) expect(section(target)?.detail, target).toBeTruthy();
  });

  it('reach every admin operation from some page', () => {
    const reached = new Set<string>();
    for (const s of SECTIONS) {
      for (const k of [
        s.read,
        s.detail,
        ...(s.pageActions ?? []),
        ...(s.rowActions ?? []),
        ...(s.extraActions ?? []).map((x) => x.op),
      ]) {
        if (k) reached.add(k);
      }
      if (s.detail) {
        const { actions, views } = detailOperations(operation(s.detail).path);
        for (const op of [...actions, ...views]) reached.add(`${op.method} ${op.path}`);
      }
    }
    // Session endpoints are used by the shell itself; a sealed ID photo opens from the link its
    // view-url answer gives (see file-links.ts), never from a page.
    const own = [
      'GET /api/v1/admin/auth/me',
      'POST /api/v1/admin/auth/step-up',
      'POST /api/v1/admin/auth/logout',
      'GET /api/v1/admin/kyc-files/{token}',
    ];
    const missing = Object.keys(OPERATIONS).filter((k) => !reached.has(k) && !own.includes(k));
    expect(missing).toEqual([]);
  });
});

describe('plain words', () => {
  /** A filter the API would ignore or refuse must not be offered as a button. */
  const accepts = (op: string, query: Record<string, string>) =>
    Object.entries(query).filter(([name, value]) => {
      const param = operation(op).query.find((q) => q.name === name);
      return !param || (param.schema.enum && !param.schema.enum.includes(value));
    });

  it('offer only filters the API knows', () => {
    for (const s of SECTIONS) {
      for (const q of s.quick ?? []) expect(accepts(s.read!, q.query), `${s.key}: ${q.label}`).toEqual([]);
      if (s.search) expect(accepts(s.read!, { [s.search.param]: 'x' }), s.key).toEqual([]);
    }
    for (const q of QUEUES) {
      expect(accepts(q.op, q.query), q.many).toEqual([]);
      expect(section(q.section)?.read, q.many).toBe(q.op);
    }
  });

  it('name and explain every staff action, with fields that exist', () => {
    const actions = Object.keys(OPERATIONS).filter((k) => !k.startsWith('GET') && !k.includes('/auth/'));
    expect(actions.filter((k) => !ACTIONS[k])).toEqual([]);
    for (const [key, copy] of Object.entries(ACTIONS)) {
      const props = operation(key).body?.properties ?? {};
      for (const [field, c] of Object.entries(copy.fields ?? {})) {
        expect(props[field], `${key}: ${field}`).toBeDefined();
        const known = props[field]?.enum;
        if (known && c.options)
          expect(c.options.map(([v]) => v).filter((v) => !known.includes(v))).toEqual([]);
        if (known && c.options) expect(c.options).toHaveLength(known.length);
      }
      if (copy.instant) expect(operation(key).body, `${key} asks nothing`).toBeNull();
    }
  });

  it('give every page a guide', () => {
    for (const s of SECTIONS) {
      expect(guideFor(GUIDES, `/${s.key}`)?.id, s.key).toBe(s.key);
      if (s.detail) expect(guideFor(GUIDES, `/${s.key}/some-id`)?.id).toBe(`${s.key}-one`);
    }
    for (const path of ['/', '/login']) expect(guideFor(GUIDES, path)).not.toBeNull();
  });

  it('tell how long something has waited', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(since('2026-12-21T11:59:40Z', now)).toBe('just now');
    expect(since('2026-12-21T11:59:00Z', now)).toBe('1 minute');
    expect(since('2026-12-21T07:00:00Z', now)).toBe('5 hours');
    expect(since('2026-12-18T11:00:00Z', now)).toBe('3 days');
  });

  it('write a birth date with the age on that day', () => {
    expect(birthDate('1990-12-22', new Date('2026-12-21T12:00:00Z'))).toBe('22 December 1990 (35 years old)');
    expect(birthDate('1990-12-21', new Date('2026-12-21T12:00:00Z'))).toBe('21 December 1990 (36 years old)');
  });
});

describe('a record', () => {
  const id = '01a28fbc-2d3c-7162-8e54-bbedacf87343';

  it('offers an action only when it works', () => {
    const kyc = section('kyc')!;
    expect(kyc.when!.claim!({ status: 'SUBMITTED' })).toBe(true);
    expect(kyc.when!.approve!({ status: 'SUBMITTED' })).toBe(false);
    expect(kyc.when!.approve!({ status: 'IN_REVIEW' })).toBe(true);
    const groups = section('groups')!;
    expect(groups.when!['revoke-verification']!({ status: 'ACTIVE', verificationStatus: 'VERIFIED' })).toBe(
      true,
    );
    expect(groups.when!['revoke-verification']!({ status: 'ACTIVE', verificationStatus: 'UNVERIFIED' })).toBe(
      false,
    );
  });

  it('offers company-Ekub and hand-checked money actions only where they work', () => {
    const groups = section('groups')!;
    expect(groups.when!.publish!({ status: 'DRAFT', managedByPlatform: true })).toBe(true);
    expect(groups.when!.publish!({ status: 'DRAFT', managedByPlatform: false })).toBe(false);
    expect(groups.when!.activate!({ status: 'RECRUITING', managedByPlatform: true })).toBe(true);
    expect(groups.when!.activate!({ status: 'ACTIVE', managedByPlatform: true })).toBe(false);
    const manual = section('manual-payments')!;
    expect(manual.when!.decision!({ status: 'PENDING' })).toBe(true);
    expect(manual.when!.decision!({ status: 'APPROVED' })).toBe(false);
    expect(manual.when!['evidence-url']!({ hasEvidence: false })).toBe(false);
    expect(section('deposits')!.when!.decision!({ status: 'PENDING_ATTESTATION' })).toBe(true);
    const payouts = section('company-payouts')!;
    expect(payouts.rowKey).toBe('roundId');
    expect(payouts.when!['{roundId}']!({ stage: 'READY' })).toBe(true);
    expect(payouts.when!['{roundId}']!({ stage: 'COLLECTING' })).toBe(false);
  });

  it('shows facts first, links other records, and keeps every field somewhere', () => {
    const record = {
      id,
      status: 'FAILED',
      amount: { amount: '100.00', currency: 'ETB' },
      roundNumber: 2,
      groupId: id,
      decisionNote: null,
      attempts: [{ attemptNumber: 1 }],
      approvals: [],
    };
    const out = layoutRecord(section('payouts')!, record);
    expect(out.facts).toEqual({ roundNumber: 2 });
    expect(out.links).toEqual([{ field: 'groupId', href: `/groups/${id}` }]);
    expect(out.parts.map(([name]) => name)).toEqual(['attempts']);
    expect(Object.keys(out.technical)).toEqual(['id', 'decisionNote', 'approvals']);
  });
});

describe('operation helpers', () => {
  it('fills and encodes path parameters', () => {
    expect(fillPath('/api/v1/admin/config/{key}', { key: 'payouts.paused' })).toBe(
      '/api/v1/admin/config/payouts.paused',
    );
    expect(fillPath('/x/{id}', { id: '../a b' })).toBe('/x/..%2Fa%20b');
    expect(() => fillPath('/x/{id}', {})).toThrow('missing path parameter id');
  });

  it('labels actions from their path', () => {
    expect(actionLabel(operation('POST /api/v1/admin/disputes/{id}/block-payout'))).toBe('Block payout');
    expect(actionLabel(operation('PATCH /api/v1/admin/risk-events/{id}'))).toBe('Edit');
  });

  it('finds the actions of a record', () => {
    const { actions, views } = detailOperations('/api/v1/admin/kyc/{id}');
    expect(actions.map((a) => a.path.split('/').pop()).sort()).toEqual([
      'approve',
      'claim',
      'reject',
      'request-info',
    ]);
    expect(views.map((v) => v.path)).toEqual(['/api/v1/admin/kyc/{id}/documents/{docId}/view-url']);
  });
});

describe('home queues', () => {
  it('ask each list only with parameters it accepts (a page size only where it pages)', () => {
    for (const q of QUEUES) {
      const op = operation(q.op);
      const known = new Set([...op.query.map((p) => p.name), ...(op.paginated ? ['limit', 'cursor'] : [])]);
      for (const key of Object.keys(queueQuery(q, op.paginated))) {
        expect(known.has(key), `${q.op} does not take "${key}"`).toBe(true);
      }
    }
  });

  it('counts turn swaps without a page size', () => {
    const swaps = QUEUES.find((q) => q.section === 'swaps')!;
    expect(queueQuery(swaps, operation(swaps.op).paginated)).toEqual({ status: 'AWAITING_APPROVAL' });
  });
});
