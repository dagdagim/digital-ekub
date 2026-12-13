import { csvCell, toCsv } from '../application/reports.service';
import { CONFIG_KEYS, configDef } from './config-registry';

describe('CSV export', () => {
  it('quotes separators and neutralises spreadsheet formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+251911')).toBe("'+251911");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell('-100.00')).toBe('-100.00');
    expect(csvCell(null)).toBe('');
    expect(csvCell(12n)).toBe('12');
    expect(csvCell(new Date('2026-12-13T00:00:00Z'))).toBe('2026-12-13T00:00:00.000Z');
  });

  it('writes a BOM, a header and CRLF rows', () => {
    expect(toCsv(['a', 'b'], [['1', 'ሰላም']])).toBe('﻿a,b\r\n1,ሰላም\r\n');
  });
});

describe('config registry', () => {
  it('validates values against the key schema', () => {
    expect(configDef('payouts.paused')!.schema.safeParse({ paused: true, reason: 'drill' }).success).toBe(
      true,
    );
    expect(configDef('payouts.paused')!.schema.safeParse({ paused: 'yes' }).success).toBe(false);
    expect(configDef('risk.payment_failure_velocity')!.schema.safeParse(1).success).toBe(false);
    expect(configDef('nope')).toBeUndefined();
  });

  it('applies a payout pause at once but makes resuming a reviewed change', () => {
    const def = CONFIG_KEYS['payouts.paused'];
    expect(def.sensitive).toBe(true);
    expect(def.immediate({ paused: true })).toBe(true);
    expect(def.immediate({ paused: false })).toBe(false);
  });

  it('has defaults that satisfy their own schema', () => {
    for (const [key, def] of Object.entries(CONFIG_KEYS)) {
      expect({
        key,
        ok: (def.schema as { safeParse(v: unknown): { success: boolean } }).safeParse(def.defaultValue)
          .success,
      }).toEqual({ key, ok: true });
    }
  });
});
