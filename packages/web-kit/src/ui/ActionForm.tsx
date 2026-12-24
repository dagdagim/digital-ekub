'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, call, newIdempotencyKey } from '../client/api';
import { humanizeCode } from './format';
import {
  anyFilled,
  applyCopy,
  buildBody,
  fieldsOf,
  FormError,
  initialAnswers,
  labelOf,
  prefillValues,
  type Field,
  type FormCopy,
  type FormValues,
} from './forms';
import { Icon } from './Icon';
import { useCodeStyle, useWords, type Translate } from './kit';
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
  /** Primary button style for the collapsed trigger (the main action of a page). */
  primary?: boolean;
  /** What the confirmation says when the call succeeds (default "Done."). */
  doneText?: string;
  /**
   * Show the API's response under the confirmation (default). Turn it off where the page
   * already shows the updated record, so people are not shown raw fields twice.
   */
  showResult?: boolean;
  /** Wording, choices and starting answers for the fields. */
  copy?: FormCopy;
  /** Parts of the body the page already knows; sent with the form and never asked. */
  given?: Record<string, unknown>;
  /** Runs on the first press: for harmless actions that ask nothing. */
  instant?: boolean;
  /** Shows the API's response in the page's own way instead of as raw fields. */
  renderResult?: (result: unknown) => ReactNode;
}

const DANGER = /(suspend|reject|revoke|discard|block|void|cancel|delete|escalate|exit)/i;

type Errors = Record<string, string>;

function requiredText(f: Field, t: Translate): string {
  if (f.optionLabels) return t('Choose one');
  return f.kind === 'select' ? t('Choose: {what}', { what: f.label }) : t('Enter: {what}', { what: f.label });
}

/** The fields in the app's language: labels, hints and option words. */
function translateFields(fields: Field[], t: Translate): Field[] {
  return fields.map((f) => ({
    ...f,
    label: t(f.label),
    ...(f.description ? { description: t(f.description) } : {}),
    ...(f.optionLabels
      ? { optionLabels: Object.fromEntries(Object.entries(f.optionLabels).map(([k, v]) => [k, t(v)])) }
      : {}),
    ...(f.children ? { children: translateFields(f.children, t) } : {}),
  }));
}

/** Required fields left empty, in form order (only in groups that are sent). */
function missingRequired(fields: Field[], values: FormValues, t: Translate, out: Errors = {}): Errors {
  for (const f of fields) {
    if (f.kind === 'group') {
      if (f.required || anyFilled(f.children ?? [], values))
        missingRequired(f.children ?? [], values, t, out);
      continue;
    }
    if (!f.required || f.kind === 'checkbox') continue;
    const v = values[f.name];
    if (typeof v !== 'string' || v.trim() === '') out[f.name] = requiredText(f, t);
  }
  return out;
}

function collectNames(fields: Field[]): string[] {
  return fields.flatMap((f) => (f.kind === 'group' ? collectNames(f.children ?? []) : [f.name]));
}

/**
 * A form for one API operation, generated from its request schema. The idempotency key is created
 * when the form opens and reused for retries of the same submission (including the retry after a
 * step-up), so a double click or a timeout can never execute the action twice.
 *
 * Validation is inline: a required field left empty says so when you leave it, a submit marks
 * every problem at once and moves focus to the first, and field errors from the API are shown
 * under the field they concern.
 */
export function ActionForm({
  op,
  params = {},
  initial,
  prefill,
  onDone,
  collapsed = true,
  label: labelText,
  primary,
  doneText,
  showResult = true,
  copy,
  given,
  instant,
  renderResult,
}: Props) {
  const words = useCodeStyle() === 'words';
  const { code, t } = useWords();
  const qc = useQueryClient();
  const formId = useId();
  const fields = useMemo(
    () => translateFields(applyCopy(fieldsOf(op.body), { copy, given, plain: words }), t),
    [op.body, copy, given, words, t],
  );
  const missing = op.pathParams.filter((p) => !params[p]);
  const [open, setOpen] = useState(!collapsed);
  const [values, setValues] = useState<FormValues>(() => ({
    ...initialAnswers(copy),
    ...prefillValues(fields, initial, prefill),
  }));
  const [pathValues, setPathValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [error, setError] = useState<{ message: string; details?: ApiError['problem'] } | null>(null);
  const [result, setResult] = useState<unknown>(undefined);
  const [busy, setBusy] = useState(false);
  const key = useRef<string>(newIdempotencyKey());
  const form = useRef<HTMLFormElement>(null);
  const label = t(labelText ?? actionLabel(op));
  const danger = DANGER.test(op.path);

  const clearError = (name: string) =>
    setFieldErrors((s) => {
      if (!(name in s)) return s;
      const next = { ...s };
      delete next[name];
      return next;
    });

  const set = (name: string, v: string | boolean) => {
    setValues((s) => ({ ...s, [name]: v }));
    clearError(name);
    // A changed request is a new request: it must not reuse the previous key.
    key.current = newIdempotencyKey();
  };

  const blur = (f: Field) => {
    const v = values[f.name];
    if (f.required && f.kind !== 'checkbox' && (typeof v !== 'string' || v.trim() === '')) {
      setFieldErrors((s) => ({ ...s, [f.name]: requiredText(f, t) }));
    }
  };

  const focusFirst = (errs: Errors) => {
    const first = Object.keys(errs)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      form.current?.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
    });
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setResult(undefined);
    const errs: Errors = {};
    for (const p of missing)
      if (!pathValues[p]) errs[`path:${p}`] = t('Enter: {what}', { what: t(labelOf(p)) });
    if (op.body) Object.assign(errs, missingRequired(fields, values, t));
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return focusFirst(errs);
    }
    let body: Record<string, unknown> | undefined;
    try {
      body = op.body ? { ...buildBody(fields, values), ...given } : undefined;
    } catch (err) {
      if (err instanceof FormError) {
        const one = { [err.field]: err.message };
        setFieldErrors(one);
        return focusFirst(one);
      }
      throw err;
    }
    if (danger && !window.confirm(t('{action}: are you sure?', { action: label }))) return;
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
        const known = new Set(collectNames(fields));
        const byField: Errors = {};
        for (const fe of err.problem.errors ?? []) {
          if (fe.field && known.has(fe.field))
            byField[fe.field] = fe.message ?? humanizeCode(fe.code ?? 'INVALID');
        }
        setFieldErrors(byField);
        setError({ message: err.problem.detail ?? err.problem.title, details: err.problem });
        focusFirst(byField);
      } else {
        setError({ message: err instanceof Error ? err.message : t('Request failed') });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button
        className={`action-trigger ${danger ? 'danger' : primary ? 'primary' : ''}`}
        onClick={() => {
          setOpen(true);
          if (instant) void submit();
        }}
        title={op.stepUp ? t('Asks you to confirm it is you') : undefined}
      >
        {label}
        {op.stepUp && <Icon name="lock" className="lock" />}
      </button>
    );
  }

  const unplaced = (error?.details?.errors ?? []).filter((fe) => !fe.field || !(fe.field in fieldErrors));

  return (
    <form ref={form} className="action-form" onSubmit={submit} noValidate aria-labelledby={`${formId}-title`}>
      <div className="action-head">
        <h3 id={`${formId}-title`}>{label}</h3>
      </div>
      {(copy?.intro ?? (words ? null : op.description)) && (
        <p className="action-desc">{copy?.intro ? t(copy.intro) : op.description}</p>
      )}
      <div className="flags">
        {op.stepUp && (
          <span className="badge warn">
            <Icon name="lock" /> Asks you to confirm it is you
          </span>
        )}
      </div>
      <div className="form-fields">
        {missing.map((p) => {
          const id = `${formId}-path-${p}`;
          const err = fieldErrors[`path:${p}`];
          return (
            <div className="field" key={p}>
              <div className="field-label">
                <label htmlFor={id}>{p === 'id' ? t('Record id') : t(labelOf(p))}</label>
              </div>
              <input
                id={id}
                name={`path:${p}`}
                className="mono"
                required
                aria-invalid={err ? true : undefined}
                aria-describedby={err ? `${id}-err` : undefined}
                value={pathValues[p] ?? ''}
                onChange={(e) => {
                  setPathValues((s) => ({ ...s, [p]: e.target.value.trim() }));
                  clearError(`path:${p}`);
                }}
              />
              {err && (
                <span className="field-error" id={`${id}-err`}>
                  {err}
                </span>
              )}
            </div>
          );
        })}
        <FieldList
          idBase={formId}
          fields={fields}
          values={values}
          set={set}
          blur={blur}
          errors={fieldErrors}
          editing={words && op.method === 'PATCH'}
        />
      </div>
      {error && (
        <div className="error" role="alert">
          <strong>{error.details?.code ? code(error.details.code) : t('Could not complete this')}</strong>
          {': '}
          {error.message}
          {unplaced.length > 0 && (
            <ul>
              {unplaced.map((fe, i) => (
                <li key={i}>
                  {fe.field ? `${labelOf(fe.field)}: ` : ''}
                  {fe.message ?? fe.code}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {result !== undefined && (
        <div className="success action-result" role="status">
          <Icon name="checkCircle" />
          <div>
            <strong>{doneText ?? t('Done.')}</strong>
            {renderResult
              ? renderResult(result)
              : showResult &&
                result !== null && (
                  <div className="action-result-body">
                    <Value value={result} />
                  </div>
                )}
          </div>
        </div>
      )}
      <div className="form-actions">
        <button
          type="submit"
          className={`${danger ? 'danger' : 'primary'} ${busy ? 'busy' : ''}`}
          disabled={busy}
        >
          {busy ? t('Working…') : copy?.submit ? t(copy.submit) : label}
        </button>
        {collapsed && (
          <button type="button" className="ghost" onClick={() => setOpen(false)}>
            {result !== undefined ? t('Close') : t('Cancel')}
          </button>
        )}
      </div>
    </form>
  );
}

function FieldList({
  idBase,
  fields,
  values,
  set,
  blur,
  errors,
  editing,
}: {
  idBase: string;
  fields: Field[];
  values: FormValues;
  set: (name: string, v: string | boolean) => void;
  blur: (f: Field) => void;
  errors: Errors;
  /** Changing a record: every field has its current value, so "optional" would say nothing. */
  editing: boolean;
}) {
  const { code, t } = useWords();
  return (
    <>
      {fields.map((f) => {
        if (f.kind === 'group') {
          return (
            <fieldset key={f.name}>
              <legend>
                {f.label}
                {!f.required && !editing && <span className="optional"> · optional</span>}
              </legend>
              {f.description && <p className="hint">{f.description}</p>}
              <div className="form-fields">
                <FieldList
                  idBase={idBase}
                  fields={f.children ?? []}
                  values={values}
                  set={set}
                  blur={blur}
                  errors={errors}
                  editing={editing}
                />
              </div>
            </fieldset>
          );
        }
        const id = `${idBase}-${f.name}`;
        const v = values[f.name];
        const err = errors[f.name];
        const describedBy = [f.description ? `${id}-hint` : '', err ? `${id}-err` : '']
          .filter(Boolean)
          .join(' ');
        const common = {
          id,
          name: f.name,
          'aria-invalid': err ? true : undefined,
          'aria-describedby': describedBy || undefined,
          required: f.required && f.kind !== 'checkbox',
          onBlur: () => blur(f),
        };
        const hint = f.description && (
          <span className="hint" id={`${id}-hint`}>
            {f.description}
          </span>
        );
        const errorLine = err && (
          <span className="field-error" id={`${id}-err`}>
            {err}
          </span>
        );
        if (f.kind === 'checkbox') {
          return (
            <div className="field wide" key={f.name}>
              <label className="check" htmlFor={id}>
                <input
                  type="checkbox"
                  {...common}
                  checked={v === true}
                  onChange={(e) => set(f.name, e.target.checked)}
                />
                <span>{f.label}</span>
              </label>
              {hint}
              {errorLine}
            </div>
          );
        }
        let input: React.ReactNode;
        switch (f.kind) {
          case 'select':
            input = (
              <select
                {...common}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.name, e.target.value)}
              >
                <option value="">{f.required ? t('Choose…') : '—'}</option>
                {f.options?.map((o) => (
                  <option key={o} value={o}>
                    {f.optionLabels?.[o] ?? code(o)}
                  </option>
                ))}
              </select>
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
                placeholder={f.kind === 'json' ? 'JSON' : f.kind === 'list' ? t('One per line') : ''}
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
                type={f.schema.format === 'date' ? 'date' : undefined}
                inputMode={f.kind === 'number' ? 'decimal' : undefined}
                className={f.kind === 'number' ? 'num' : undefined}
                value={typeof v === 'string' ? v : ''}
                onChange={(e) => set(f.name, e.target.value)}
              />
            );
        }
        const wide = f.kind === 'textarea' || f.kind === 'json' || f.kind === 'list';
        return (
          <div key={f.name} className={`field ${wide ? 'wide' : ''}`}>
            <div className="field-label">
              <label htmlFor={id}>{f.label}</label>
              {!f.required && !editing && <span className="optional">Optional</span>}
            </div>
            {input}
            {hint}
            {errorLine}
          </div>
        );
      })}
    </>
  );
}
