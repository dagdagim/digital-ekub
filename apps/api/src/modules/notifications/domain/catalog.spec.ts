import { defaultEnabled, isMandatory, render, smsSegments, TemplateDef, TEMPLATES } from './catalog';

const placeholders = (s: string) => [...s.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map((m) => m[1]!);

/** Realistic worst-case values: long names, a 7-figure amount, a full date. */
const SAMPLE: Record<string, string> = new Proxy(
  {
    amount: '1,250,000.00 ETB',
    groupName: 'የመርካቶ ነጋዴዎች እቁብ 2027',
    planName: 'Organizer Pro',
    roundNumber: '12',
    dueAt: '12 Tir 2019 18:00',
    reference: 'DSP-7KQ9X2MA',
    code: '482913',
  },
  { get: (t: Record<string, string>, k: string) => t[k] ?? 'ሰላም ደበበ' },
);

describe('notification template catalog', () => {
  const entries = Object.entries(TEMPLATES as Record<string, TemplateDef>);

  it.each(entries)('%s has all three locales and declares exactly the variables it uses', (_key, def) => {
    for (const part of [def.title, def.body, def.sms].filter((x) => x !== undefined)) {
      expect(part.en.trim()).not.toHaveLength(0);
      expect(part.am.trim()).not.toHaveLength(0);
      expect(part.om.trim()).not.toHaveLength(0);
      // Afaan Oromo uses exactly the placeholders the English text uses.
      expect(new Set(placeholders(part.om))).toEqual(new Set(placeholders(part.en)));
      for (const text of [part.en, part.am, part.om]) {
        for (const p of placeholders(text)) expect(def.vars as readonly string[]).toContain(p);
      }
    }
    // Every declared variable appears somewhere in the English text.
    const used = new Set([def.title.en, def.body.en, def.sms?.en ?? ''].flatMap(placeholders));
    for (const v of def.vars) expect(used).toContain(v);
  });

  it.each(entries)('%s SMS fits in two segments in every locale', (_key, def) => {
    if (!def.sms) return;
    for (const text of [def.sms.en, def.sms.am, def.sms.om]) {
      expect(smsSegments(render(text, SAMPLE))).toBeLessThanOrEqual(2);
    }
  });

  it('render refuses a missing variable rather than sending a blank', () => {
    expect(render('Hi {name}', { name: 'Abebe' })).toBe('Hi Abebe');
    expect(() => render('Hi {name}', {})).toThrow('missing template variable "name"');
  });

  it('counts GSM-7 and UCS-2 segments', () => {
    expect(smsSegments('a'.repeat(160))).toBe(1);
    expect(smsSegments('a'.repeat(161))).toBe(2);
    expect(smsSegments('ሀ'.repeat(70))).toBe(1);
    expect(smsSegments('ሀ'.repeat(71))).toBe(2);
    expect(smsSegments('ሀ'.repeat(135))).toBe(3);
  });

  it('keeps security and payment SMS mandatory and marketing opt-in', () => {
    expect(isMandatory('SECURITY', 'PUSH')).toBe(true);
    expect(isMandatory('PAYMENT', 'SMS')).toBe(true);
    expect(isMandatory('PAYMENT', 'PUSH')).toBe(false);
    expect(isMandatory('ROUND', 'IN_APP')).toBe(true);
    expect(isMandatory('MARKETING', 'SMS')).toBe(false);
    expect(defaultEnabled('MARKETING')).toBe(false);
    expect(defaultEnabled('ROUND')).toBe(true);
  });
});
