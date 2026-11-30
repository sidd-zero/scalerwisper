import { describe, expect, it } from 'vitest';
import {
  buildAssistantReply,
  deriveStockBalances,
  formatScaledQuantity,
  getIndiaDateKey,
  quantityToScaled,
} from './analytics';
import type { LedgerEntry } from './ledger';

const today = new Date('2026-11-30T03:00:00.000Z');

function entry(overrides: Partial<LedgerEntry> & Pick<LedgerEntry, 'id' | 'type' | 'amountPaise'>): LedgerEntry {
  return {
    ts: '2026-11-30T02:00:00.000Z',
    customer: '',
    paymentMethod: '',
    note: '',
    ...overrides,
  };
}

describe('ledger question answers', () => {
  it('uses the India calendar day and keeps UPI separate from cash sales', () => {
    expect(getIndiaDateKey(new Date('2026-11-29T20:00:00.000Z'))).toBe('2026-11-30');
    const reply = buildAssistantReply([
      entry({ id: 'cash-sale', type: 'sale', amountPaise: 10000, paymentMethod: 'cash', ts: '2026-11-30T01:00:00.000Z' }),
      entry({ id: 'upi-sale', type: 'sale', amountPaise: 5000, paymentMethod: 'upi', ts: '2026-11-30T02:00:00.000Z' }),
    ], 'sales', undefined, today);

    expect(reply.lines).toContain('Cash sales: ₹100.00');
    expect(reply.lines).toContain('UPI sales: ₹50.00');
    expect(reply.lines).toContain('Other sales: ₹0.00');
  });

  it('calculates decimal-safe stock from purchases and sales', () => {
    const stock = deriveStockBalances([
      entry({ id: 'purchase', type: 'purchase', amountPaise: 10000, item: 'Sugar', quantity: '2.75', unit: 'kg' }),
      entry({ id: 'sale', type: 'sale', amountPaise: 5000, item: 'sugar', quantity: '1.125', unit: 'kg' }),
    ]);

    expect(stock).toMatchObject([{ item: 'Sugar', unit: 'kg', quantityScaled: 1_625_000n }]);
    expect(formatScaledQuantity(quantityToScaled('1.625'))).toBe('1.625');
  });

  it('answers today sales, COGS, gross and net profit from recorded purchase costs', () => {
    const entries = [
      entry({ id: 'purchase', type: 'purchase', amountPaise: 50000, item: 'sugar', quantity: '10', unit: 'kg', ts: '2026-11-30T01:00:00.000Z' }),
      entry({ id: 'sale', type: 'sale', amountPaise: 18000, item: 'sugar', quantity: '2', unit: 'kg', paymentMethod: 'cash', ts: '2026-11-30T02:00:00.000Z' }),
      entry({ id: 'expense', type: 'expense', amountPaise: 2000, ts: '2026-11-30T02:30:00.000Z' }),
      entry({ id: 'udhar', type: 'udhar', amountPaise: 20000, customer: 'Siddharth', ts: '2026-11-30T02:40:00.000Z' }),
      entry({ id: 'payment', type: 'payment', amountPaise: 15000, customer: 'Siddharth', ts: '2026-11-30T02:50:00.000Z' }),
    ];

    const reply = buildAssistantReply(entries, 'daily', undefined, today);
    expect(reply.lines).toContain('Sales: ₹180.00 (cash ₹180.00, UPI ₹0.00, credit ₹0.00, other ₹0.00)');
    expect(reply.lines).toContain('COGS: ₹100.00');
    expect(reply.lines).toContain('Gross profit: ₹80.00');
    expect(reply.lines).toContain('Net profit: ₹60.00');
    expect(reply.lines).toContain('Udhar given: ₹200.00');
    expect(reply.lines).toContain('Customer payments received: ₹150.00');
  });

  it('answers a specific stock question and reports when an item has no stock rows', () => {
    const entries = [
      entry({ id: 'purchase', type: 'purchase', amountPaise: 50000, item: 'sugar', quantity: '10', unit: 'kg' }),
      entry({ id: 'sale', type: 'sale', amountPaise: 9000, item: 'sugar', quantity: '2', unit: 'kg' }),
    ];

    expect(buildAssistantReply(entries, 'stock', 'Sugar', today).lines).toEqual(['sugar: 8 kg']);
    expect(buildAssistantReply(entries, 'stock', 'rice', today).lines[0]).toMatch(/no recorded stock/i);
  });

  it('never invents profit when the sold item has no recorded purchase cost', () => {
    const reply = buildAssistantReply([
      entry({ id: 'sale', type: 'sale', amountPaise: 9000, item: 'rice', quantity: '1', unit: 'kg', paymentMethod: 'cash' }),
    ], 'profit', undefined, today);

    expect(reply.lines).toContain('Cost not set for: rice. Add a purchase with its cost to calculate profit.');
    expect(reply.lines.some((line) => /gross profit|net profit/i.test(line))).toBe(false);
  });
});
