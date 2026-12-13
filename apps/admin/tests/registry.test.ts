import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { CONTRACT, render } from '../scripts/gen-operations.mjs';
import { actionLabel, detailOperations, fillPath, OPERATIONS, operation } from '@/lib/operations';
import { ID_LINKS, SECTIONS, section } from '@/lib/sections';

describe('operation registry', () => {
  it('is up to date with the API contract', () => {
    const doc = JSON.parse(readFileSync(CONTRACT, 'utf8'));
    const current = readFileSync(new URL('../src/generated/operations.json', import.meta.url), 'utf8');
    expect(current.replace(/\r\n/g, '\n')).toBe(render(doc));
  });

  it('never exposes the token endpoints to the page', () => {
    expect(OPERATIONS['POST /api/v1/admin/auth/login']).toBeUndefined();
    expect(OPERATIONS['POST /api/v1/admin/auth/refresh']).toBeUndefined();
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
    // Session endpoints are used by the shell itself.
    const own = [
      'GET /api/v1/admin/auth/me',
      'POST /api/v1/admin/auth/step-up',
      'POST /api/v1/admin/auth/logout',
    ];
    const missing = Object.keys(OPERATIONS).filter((k) => !reached.has(k) && !own.includes(k));
    expect(missing).toEqual([]);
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
