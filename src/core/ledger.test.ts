import { describe, expect, it } from 'vitest';
import {
  customerBalance,
  exportCsv,
  importCsv,
  parseRupeesToPaise,
  readEntries,
  writeEntries,
  type LedgerEntry,
} from './ledger';

const sample: LedgerEntry = {
  id: 'entry-1',
  ts: '2026-11-30T12:00:00.000Z',
  type: 'udhar',
  customer: 'Siddharth, Dwivedi',
  amountPaise: 20000,
  paymentMethod: '',
  note: 'sugar "packet"',
};

describe('ledger values and CSV', () => {
  it('converts rupees to integer paise without accepting extra precision', () => {
    expect(parseRupeesToPaise('1,500.25')).toBe(150025);
    expect(() => parseRupeesToPaise('10.999')).toThrow(/two decimal places/i);
    expect(() => parseRupeesToPaise('0')).toThrow(/greater than zero/i);
  });

  it('computes customer balance from credit and payment rows', () => {
    const payment = { ...sample, id: 'entry-2', type: 'payment' as const, amountPaise: 15000 };
    expect(customerBalance([sample, payment], 'siddharth, dwivedi')).toBe(5000);
  });

  it('round-trips CSV fields containing commas, quotes, and newlines', () => {
    const entry = {
      ...sample,
      note: 'line one,\nline "two"',
      item: 'sugar',
      quantity: '2.5',
      unit: 'kg',
      originalCommand: '2.5 kilo sugar 90 rupaye bechi',
    };
    const result = importCsv(exportCsv([entry]), []);
    expect(result.entries).toEqual([entry]);
  });

  it('skips duplicate IDs and rejects a bad row without partially importing', () => {
    const csv = exportCsv([sample, { ...sample, id: 'bad', amountPaise: 0 }]);
    expect(() => importCsv(csv, [])).toThrow(/row 3/i);
    expect(importCsv(exportCsv([sample]), [sample]).added).toBe(0);
  });

  it('persists and validates records through browser storage', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
    };
    writeEntries(storage, [sample]);
    expect(readEntries(storage)).toEqual([sample]);
    data.set('khata-bol-ledger-v1', '{"not":"an array"}');
    expect(() => readEntries(storage)).toThrow(/invalid/i);
  });
});
