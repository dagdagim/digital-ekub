'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { ApiError, call, newIdempotencyKey } from '../client/api';
import { buildBody, fieldsOf, FormError, prefillValues, type Field, type FormValues } from './forms';
import { actionLabel, fillPath, type Operation } from './operations';
import { Value } from './Value';

interface Props {
  op: Operation;
  /** Known path parameters (e.g. the record id); missing ones become inputs. */
  params?: Record<string, string>;
  /** Pre-filled body values. */
  initial?: Record<string, unknown>;
  prefill?: Record<string, string>;
  onDone?: (result: unknown) => void;
  /** Collapsed into a button until opened. */
  collapsed?: boolean;
  /** Button and heading text; defaults to a label derived from the operation. */
  label?: string;
}

const DANGER = /(suspend|reject|revoke|discard|block|void|cancel|delete|escalate|exit)/i;

/**
 * A form for one API operation, generated from its request schema. The idempotency key is created
 * when the form opens and reused for retries of the same submission (including the retry after a
 * step-up), so a double click or a timeout can never execute the action twice.
 */
export function ActionForm({
  op,
  params = {},
  initial,
  prefill,
  onDone,
  collapsed = true,
  label: labelText,
}: Props) {
  const qc = useQueryClient();
  const fields = useMemo(() => fieldsOf(op.body), [op.body]);
  const missing = op.pathParams.filter((p) => !params[p]);
  const [open, setOpen] = useState(!collapsed);
  const [values, setValues] = useState<FormValues>(() => prefillValues(fields, initial, prefill));
  const [pathValues, setPathValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<{
    message: string;
    field?: string;
    details?: ApiError['problem'];
  } | null>(null);
  const [result, setResult] = useState<unknown>(undefined);
  const [busy, setBusy] = useState(false);
  const key = useRef<string>(newIdempotencyKey());
  const label = labelText ?? actionLabel(op);
  const danger = DANGER.test(op.path);

  const set = (name: string, v: string | boolean) => {
    setValues((s) => ({ ...s, [name]: v }));
    // A changed request is a new request: it must not reuse the previous key.
    key.current = newIdempotencyKey();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(undefined);
    let body: Record<string, unknown> | undefined;
    try {
      body = op.body ? buildBody(fields, values) : undefined;
    } catch (err) {
      if (err instanceof FormError) return setError({ message: err.message, field: err.field });
      throw err;
    }
    if (danger && !window.confirm(`${label}: are you sure?`)) return;
    setBusy(true);
    try {
      const path = fillPath(op.path, { ...params, ...pathValues });
      const res = await call(op.method, path, {
        body,
        idempotencyKey: op.idempotent ? key.current : undefined,
        ifMatch: op.ifMatch && typeof initial?.etag === 'string' ? initial.etag : undefined,
      });
      setResult(res);
      key.current = newIdempotencyKey();
      await qc.invalidateQueries();
      onDone?.(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.problem.detail ?? err.problem.title, details: err.problem });
      } else {
        setError({ message: err instanceof Error ? err.message : 'Request failed' });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button className={danger ? 'danger' : ''} onClick={() => setOpen(true)}>
        {label}
        {op.stepUp && (
          <span className="lock" title="Asks you to confirm it is you">
            {' '}
            🔒
          </span>
        )}
      </button>
    );
  }

  return (
    <form className="action-form" onSubmit={submit}>
      <div className="action-head">
        <h3>{label}</h3>
        {collapsed && (
          <button type="button" className="link" onClick={() => setOpen(false)}>
            Close
          </button>
        )}
      </div>
      {op.description && <p className="muted">{op.description}</p>}
      <div className="flags">
        {op.stepUp && <span className="badge warn">asks you to confirm it is you</span>}
        {/* Technical detail only staff need; customer operations carry no permissions. */}
        {op.idempotent && op.permissions.length > 0 && <span className="badge">idempotent</span>}
        {op.permissions.map((p) => (
          <span key={p} className="badge mono">
            {p}
          </span>
        ))}
      </div>
      {missing.map((p) => (
        <label key={p}>
          {p === 'id' ? 'Record id' : p}
          <input
            required
            value={pathValues[p] ?? ''}
            onChange={(e) => setPathValues((s) => ({ ...s, [p]: e.target.value.trim() }))}
          />
        </label>
      ))}
      <FieldList fields={fields} values={values} set={set} errorField={error?.field} />
      {error && (
        <div className="error" role="alert">
          <strong>{error.details?.code ?? 'Error'}</strong>: {error.message}
          {error.details?.errors && (
            <ul>
              {error.details.errors.map((fe, i) => (
                <li key={i}>
                  {fe.field}: {fe.message ?? fe.code}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {result !== undefined && (
        <div className="success" role="status">
          <strong>Done.</strong>
          {result !== null && <Value value={result} />}
        </div>
      )}
      <div className="row">
        <button type="submit" className={danger ? 'danger' : 'primary'} disabled={busy}>
          {busy ? 'Working…' : label}
        </button>
      </div>
    </form>
  );
}

function FieldList({
  fields,
  values,
  set,
  errorField,
}: {
  fields: Field[];
  values: FormValues;
  set: (name: string, v: string | boolean) => void;
  errorField?: string;
}) {
  return (
    <>
      {fields.map((f) => {
        if (f.kind === 'group') {
          return (
            <fieldset key={f.name}>
              <legend>
                {f.label}
                {!f.required && <span className="muted"> (optional)</span>}
              </legend>
              {f.description && <p className="hint">{f.description}</p>}
              <FieldList fields={f.children ?? []} values={values} set={set} errorField={errorField} />
            </fieldset>
          );
        }
        const v = values[f.name];
        const invalid = errorField === f.name;
        const common = {
          name: f.name,
          'aria-invalid': invalid || undefined,
          required: f.required && f.kind !== 'checkbox',
        };
        let input: React.ReactNode;
        switch (f.kind) {
          case 'select':
            input = (
              <select
                {...common}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.name, e.target.value)}
              >
                <option value="">{f.required ? 'Choose…' : '—'}</option>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            );
            break;
          case 'checkbox':
            input = (
              <input
                type="checkbox"
                {...common}
                checked={v === true}
                onChange={(e) => set(f.name, e.target.checked)}
              />
            );
            break;
          case 'textarea':
          case 'json':
          case 'list':
            input = (
              <textarea
                {...common}
                rows={f.kind === 'json' ? 5 : 3}
                className={f.kind === 'json' ? 'mono' : ''}
                placeholder={f.kind === 'json' ? 'JSON' : f.kind === 'list' ? 'One per line' : ''}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.name, e.target.value)}
              />
            );
            break;
          case 'datetime':
            input = (
              <input
                type="datetime-local"
                {...common}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.name, e.target.value)}
              />
            );
            break;
          default:
            input = (
              <input
                {...common}
                inputMode={f.kind === 'number' ? 'decimal' : undefined}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.name, e.target.value)}
              />
            );
        }
        return (
          <label key={f.name} className={f.kind === 'checkbox' ? 'check' : ''}>
            <span>
              {f.label}
              {f.required && <span className="req"> *</span>}
            </span>
            {input}
            {f.description && <span className="hint">{f.description}</span>}
          </label>
        );
      })}
    </>
  );
}
