import type { JsonSchema } from './operations';

export type FieldKind =
  'select' | 'checkbox' | 'number' | 'text' | 'textarea' | 'datetime' | 'json' | 'list' | 'group';

export interface Field {
  /** Dotted path in the body, e.g. `refund.amount`. */
  name: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  options?: string[];
  /** Words for the options, where they differ from the codes. */
  optionLabels?: Record<string, string>;
  description?: string;
  children?: Field[];
  schema: JsonSchema;
}

const LONG_TEXT = /^(description|summary|body|note|reason|message|text|comment)$/i;

/** Words in a field name that are written in capitals: `kycLevel` → "KYC level". */
const INITIALISMS = new Set([
  'id',
  'ids',
  'kyc',
  'sla',
  'url',
  'pin',
  'sms',
  'otp',
  'csv',
  'ip',
  'api',
  'tin',
]);

/**
 * A field name as a label: `contributionDeadline` → "Contribution deadline". A masked field is
 * named after what it holds (`phoneMasked` → "Phone"): the stars already say it is masked.
 */
export function labelOf(name: string): string {
  const last = name.split('.').pop() ?? name;
  const words = last
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .toLowerCase()
    .replace(/(?<=\S) masked$/, '')
    .split(' ')
    .map((w) => (INITIALISMS.has(w) ? w.toUpperCase().replace(/S$/, w === 'ids' ? 's' : 'S') : w));
  const t = words.join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function kindOf(name: string, s: JsonSchema): FieldKind {
  if (s.enum?.length) return 'select';
  if (s.type === 'boolean') return 'checkbox';
  if (s.type === 'number' || s.type === 'integer') return 'number';
  if (s.type === 'string' && s.format === 'date-time') return 'datetime';
  if (s.type === 'string')
    return LONG_TEXT.test(name.split('.').pop() ?? '') || (s.maxLength ?? 0) > 300 ? 'textarea' : 'text';
  if (s.type === 'array' && (s.items?.type === 'string' || s.items?.type === 'number')) return 'list';
  if (s.type === 'object' && s.properties && Object.keys(s.properties).length > 0) return 'group';
  return 'json';
}

/** Form fields for a request schema; nested objects become field groups, anything else JSON. */
export function fieldsOf(schema: JsonSchema | null, prefix = ''): Field[] {
  if (!schema?.properties) return [];
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties).map(([key, s]) => {
    const name = prefix ? `${prefix}.${key}` : key;
    const kind = kindOf(name, s);
    return {
      name,
      label: labelOf(key),
      kind,
      required: required.has(key),
      options: s.enum?.map(String),
      description: s.description,
      children: kind === 'group' ? fieldsOf(s, name) : undefined,
      schema: s,
    };
  });
}

export type FormValues = Record<string, string | boolean>;

export class FormError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

function convert(f: Field, raw: string | boolean | undefined): unknown {
  if (f.kind === 'checkbox') return raw === true;
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (v === '') return undefined;
  switch (f.kind) {
    case 'number': {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new FormError(f.name, 'Must be a number');
      return n;
    }
    case 'datetime': {
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) throw new FormError(f.name, 'Invalid date');
      return d.toISOString();
    }
    case 'list':
      return v
        .split(/[\n,]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => (f.schema.items?.type === 'number' ? Number(x) : x));
    case 'json':
      try {
        return JSON.parse(v) as unknown;
      } catch {
        throw new FormError(f.name, 'Must be valid JSON');
      }
    default:
      return v;
  }
}

/**
 * Turns form values into a request body: empty optional fields are left out (the API applies its
 * defaults); a nested group is left out when none of its fields were filled and it is optional.
 * Checkboxes are sent only when required or ticked, so an untouched optional flag stays unset.
 */
export function buildBody(fields: Field[], values: FormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const key = f.name.split('.').pop()!;
    if (f.kind === 'group') {
      if (!f.required && !anyFilled(f.children ?? [], values)) continue;
      out[key] = buildBody(f.children ?? [], values);
      continue;
    }
    const raw = values[f.name];
    const v = convert(f, raw);
    if (f.kind === 'checkbox' && !f.required && raw !== true) continue;
    if (v === undefined) {
      if (f.required) throw new FormError(f.name, `${f.label} is required`);
      continue;
    }
    out[key] = v;
  }
  return out;
}

export function anyFilled(fields: Field[], values: FormValues): boolean {
  return fields.some((f) => {
    if (f.kind === 'group') return anyFilled(f.children ?? [], values);
    const v = values[f.name];
    return v === true || (typeof v === 'string' && v.trim() !== '');
  });
}

/** Initial form values from a record (e.g. a config row's current value and version). */
export function prefillValues(
  fields: Field[],
  row: Record<string, unknown> | undefined,
  map: Record<string, string> = {},
): FormValues {
  const out: FormValues = {};
  if (!row) return out;
  for (const f of fields) {
    const source = map[f.name];
    if (!source || !(source in row)) continue;
    const v = row[source];
    if (f.kind === 'checkbox') out[f.name] = v === true;
    else if (f.kind === 'json') out[f.name] = JSON.stringify(v, null, 2);
    else if (v !== null && v !== undefined) out[f.name] = String(v);
  }
  return out;
}

/** How one field of a generated form is asked in the customer app. */
export interface FieldCopy {
  label?: string;
  hint?: string;
  /** Not asked at all: the page supplies it, or a person could not know it. */
  hide?: boolean;
  /** The choices, in order, as [value sent, words shown]. Turns any field into a select. */
  options?: ReadonlyArray<readonly [string, string]>;
  /** The answer the form starts with. */
  initial?: string | boolean | (() => string);
}
export interface FormCopy {
  /** One or two sentences above the fields. */
  intro?: string;
  /** The button that sends the form, when it should not repeat the one that opened it. */
  submit?: string;
  fields?: Record<string, FieldCopy>;
}

/** Record ids and raw JSON mean nothing to a customer; ask for them only when the API insists. */
const unknowable = (f: Field) =>
  !f.required &&
  (f.schema.format === 'uuid' ||
    f.kind === 'json' ||
    /(Id|Ids|Hash)$/.test(f.name) ||
    f.schema.format === 'uri');

/**
 * The fields to show once the page's own answers (`given`) and wording are applied. `plain` is the
 * customer app: descriptions written for developers are dropped with the fields nobody can fill.
 */
export function applyCopy(
  fields: Field[],
  { copy, given = {}, plain }: { copy?: FormCopy; given?: Record<string, unknown>; plain: boolean },
): Field[] {
  const out: Field[] = [];
  for (const f of fields) {
    const c = copy?.fields?.[f.name];
    if (c?.hide || f.name in given || (plain && !c && unknowable(f))) continue;
    out.push({
      ...f,
      label: c?.label ?? f.label,
      description: c?.hint ?? (plain ? undefined : f.description),
      kind: c?.options ? 'select' : f.kind,
      options: c?.options?.map(([v]) => v) ?? f.options,
      optionLabels: c?.options ? Object.fromEntries(c.options) : undefined,
      children: f.children && applyCopy(f.children, { copy, plain }),
    });
  }
  return out;
}

/** The answers a form starts with, from its wording. */
export function initialAnswers(copy: FormCopy | undefined): FormValues {
  const out: FormValues = {};
  for (const [name, c] of Object.entries(copy?.fields ?? {})) {
    if (c.initial !== undefined) out[name] = typeof c.initial === 'function' ? c.initial() : c.initial;
  }
  return out;
}
