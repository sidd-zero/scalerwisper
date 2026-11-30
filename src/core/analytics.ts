import { formatRupees, type LedgerEntry } from './ledger';
import type { SummaryQuery } from './parser';

const QUANTITY_SCALE = 1_000_000n;

export interface StockBalance {
  item: string;
  unit: string;
  quantityScaled: bigint;
}

export interface AssistantReply {
  title: string;
  lines: string[];
}

interface DailyFigures {
  salesPaise: number;
  cashSalesPaise: number;
  creditSalesPaise: number;
  upiSalesPaise: number;
  otherSalesPaise: number;
  udharPaise: number;
  paymentsPaise: number;
  expensesPaise: number;
  cogsPaise?: number;
  grossProfitPaise?: number;
  netProfitPaise?: number;
  costNotSetItems: string[];
  todayEntries: LedgerEntry[];
}

export function getIndiaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function quantityToScaled(quantity: string): bigint {
  if (!/^\d+(?:\.\d{1,6})?$/.test(quantity)) {
    throw new Error('Quantity must be a decimal value with at most six fractional digits.');
  }
  const [whole, fraction = ''] = quantity.split('.');
  const scaled = BigInt(whole) * QUANTITY_SCALE + BigInt(fraction.padEnd(6, '0'));
  if (scaled <= 0n) throw new Error('Quantity must be greater than zero.');
  return scaled;
}

export function formatScaledQuantity(quantityScaled: bigint): string {
  const sign = quantityScaled < 0n ? '-' : '';
  const absolute = quantityScaled < 0n ? -quantityScaled : quantityScaled;
  const whole = absolute / QUANTITY_SCALE;
  const fraction = (absolute % QUANTITY_SCALE).toString().padStart(6, '0').replace(/0+$/, '');
  return `${sign}${whole}${fraction ? `.${fraction}` : ''}`;
}

export function deriveStockBalances(entries: LedgerEntry[]): StockBalance[] {
  const balances = new Map<string, StockBalance>();
  for (const entry of entries) {
    if ((entry.type !== 'purchase' && entry.type !== 'sale') || !entry.item || !entry.unit || !entry.quantity) continue;
    const key = `${normalizeItem(entry.item)}|${entry.unit.toLocaleLowerCase()}`;
    const current = balances.get(key) ?? { item: entry.item.trim(), unit: entry.unit, quantityScaled: 0n };
    const quantity = quantityToScaled(entry.quantity);
    current.quantityScaled += entry.type === 'purchase' ? quantity : -quantity;
    balances.set(key, current);
  }
  return [...balances.values()].sort((left, right) => left.item.localeCompare(right.item));
}

export function getStockOnHandScaled(entries: LedgerEntry[], item: string, unit: string): bigint {
  const balance = deriveStockBalances(entries).find(
    (stock) => normalizeItem(stock.item) === normalizeItem(item) && stock.unit.toLocaleLowerCase() === unit.toLocaleLowerCase(),
  );
  return balance?.quantityScaled ?? 0n;
}

export function buildAssistantReply(
  entries: LedgerEntry[],
  query: SummaryQuery,
  item?: string,
  now: Date = new Date(),
): AssistantReply {
  const todayKey = getIndiaDateKey(now);
  const figures = getDailyFigures(entries, todayKey);

  if (query === 'stock') return stockReply(entries, item);
  if (query === 'sales') {
    return {
      title: 'Today’s sales',
      lines: [
        `Total sales: ${formatRupees(figures.salesPaise)}`,
        `Cash sales: ${formatRupees(figures.cashSalesPaise)}`,
        `Credit sales: ${formatRupees(figures.creditSalesPaise)}`,
        `UPI sales: ${formatRupees(figures.upiSalesPaise)}`,
        `Other sales: ${formatRupees(figures.otherSalesPaise)}`,
      ],
    };
  }
  if (query === 'profit') {
    return {
      title: 'Today’s profit',
      lines: figures.costNotSetItems.length > 0
        ? [
          `Sales: ${formatRupees(figures.salesPaise)}`,
          `Cost not set for: ${figures.costNotSetItems.join(', ')}. Add a purchase with its cost to calculate profit.`,
        ]
        : [
          `COGS: ${formatRupees(figures.cogsPaise ?? 0)}`,
          `Gross profit: ${formatRupees(figures.grossProfitPaise ?? 0)}`,
          `Expenses: ${formatRupees(figures.expensesPaise)}`,
          `Net profit: ${formatRupees(figures.netProfitPaise ?? 0)}`,
        ],
    };
  }
  if (query === 'udhar') {
    return { title: 'Today’s udhar', lines: [`Udhar given today: ${formatRupees(figures.udharPaise)}`] };
  }
  if (query === 'payments') {
    return { title: 'Today’s payments', lines: [`Customer payments received: ${formatRupees(figures.paymentsPaise)}`] };
  }
  if (query === 'expenses') {
    return { title: 'Today’s expenses', lines: [`Expenses recorded: ${formatRupees(figures.expensesPaise)}`] };
  }

  const profitLines = figures.costNotSetItems.length > 0
    ? [`Profit: Cost not set for ${figures.costNotSetItems.join(', ')}.`]
    : [
      `COGS: ${formatRupees(figures.cogsPaise ?? 0)}`,
      `Gross profit: ${formatRupees(figures.grossProfitPaise ?? 0)}`,
      `Net profit: ${formatRupees(figures.netProfitPaise ?? 0)}`,
    ];
  const stock = deriveStockBalances(entries);
  const stockLine = stock.length
    ? `Stock on hand: ${stock.map((balance) => `${balance.item} ${formatScaledQuantity(balance.quantityScaled)} ${balance.unit}`).join('; ')}`
    : 'Stock on hand: No purchase or sale quantities recorded yet.';

  return {
    title: 'Today’s shop summary',
    lines: [
      `Sales: ${formatRupees(figures.salesPaise)} (cash ${formatRupees(figures.cashSalesPaise)}, UPI ${formatRupees(figures.upiSalesPaise)}, credit ${formatRupees(figures.creditSalesPaise)}, other ${formatRupees(figures.otherSalesPaise)})`,
      `Udhar given: ${formatRupees(figures.udharPaise)}`,
      `Customer payments received: ${formatRupees(figures.paymentsPaise)}`,
      `Expenses: ${formatRupees(figures.expensesPaise)}`,
      ...profitLines,
      `Stock changes: ${describeStockMovements(figures.todayEntries)}`,
      stockLine,
    ],
  };
}

function getDailyFigures(entries: LedgerEntry[], todayKey: string): DailyFigures {
  const todayEntries = entries.filter((entry) => getIndiaDateKey(new Date(entry.ts)) === todayKey);
  const sales = todayEntries.filter((entry) => entry.type === 'sale');
  const salesPaise = sumAmounts(sales);
  const cashSalesPaise = sumAmounts(sales.filter((entry) => entry.paymentMethod === 'cash'));
  const creditSalesPaise = sumAmounts(sales.filter((entry) => entry.paymentMethod === 'credit'));
  const upiSalesPaise = sumAmounts(sales.filter((entry) => entry.paymentMethod === 'upi'));
  const otherSalesPaise = sumAmounts(sales.filter((entry) => entry.paymentMethod === 'other' || entry.paymentMethod === ''));
  const udharPaise = sumAmounts(todayEntries.filter((entry) => entry.type === 'udhar'));
  const paymentsPaise = sumAmounts(todayEntries.filter((entry) => entry.type === 'payment'));
  const expensesPaise = sumAmounts(todayEntries.filter((entry) => entry.type === 'expense'));
  const costNotSetItems = new Set<string>();
  let cogsPaise = 0;

  for (const sale of sales) {
    const cogs = costForSale(entries, sale);
    if (cogs === undefined) {
      costNotSetItems.add(sale.item || 'unnamed item');
    } else {
      cogsPaise += cogs;
    }
  }

  const costIsComplete = costNotSetItems.size === 0;
  const grossProfitPaise = costIsComplete ? salesPaise - cogsPaise : undefined;
  return {
    salesPaise,
    cashSalesPaise,
    creditSalesPaise,
    upiSalesPaise,
    otherSalesPaise,
    udharPaise,
    paymentsPaise,
    expensesPaise,
    ...(costIsComplete ? { cogsPaise, grossProfitPaise, netProfitPaise: (grossProfitPaise ?? 0) - expensesPaise } : {}),
    costNotSetItems: [...costNotSetItems],
    todayEntries,
  };
}

function costForSale(entries: LedgerEntry[], sale: LedgerEntry): number | undefined {
  if (!sale.item || !sale.quantity || !sale.unit) return undefined;
  const saleQuantity = quantityToScaled(sale.quantity);
  let purchasedQuantity = 0n;
  let purchaseCostPaise = 0n;
  for (const entry of entries) {
    if (entry.type !== 'purchase' || !entry.item || !entry.quantity || !entry.unit || entry.ts > sale.ts) continue;
    if (normalizeItem(entry.item) !== normalizeItem(sale.item) || entry.unit.toLocaleLowerCase() !== sale.unit.toLocaleLowerCase()) continue;
    purchasedQuantity += quantityToScaled(entry.quantity);
    purchaseCostPaise += BigInt(entry.amountPaise);
  }
  if (purchasedQuantity === 0n) return undefined;

  const roundedCogs = (purchaseCostPaise * saleQuantity + purchasedQuantity / 2n) / purchasedQuantity;
  const cogs = Number(roundedCogs);
  return Number.isSafeInteger(cogs) ? cogs : undefined;
}

function stockReply(entries: LedgerEntry[], item?: string): AssistantReply {
  const stock = deriveStockBalances(entries);
  if (item) {
    const matches = stock.filter((balance) => normalizeItem(balance.item) === normalizeItem(item));
    if (matches.length === 0) {
      return {
        title: `Stock: ${item}`,
        lines: [`No recorded stock found for “${item}”. Record a purchase to start tracking it.`],
      };
    }
    return {
      title: `Stock: ${item}`,
      lines: matches.map((balance) => `${balance.item}: ${formatScaledQuantity(balance.quantityScaled)} ${balance.unit}${balance.quantityScaled < 0n ? ' (below zero)' : ''}`),
    };
  }
  if (stock.length === 0) {
    return { title: 'Stock on hand', lines: ['No stock quantities recorded yet. Dictate a purchase with item, quantity, unit, and cost.'] };
  }
  return {
    title: 'Stock on hand',
    lines: stock.map((balance) => `${balance.item}: ${formatScaledQuantity(balance.quantityScaled)} ${balance.unit}${balance.quantityScaled < 0n ? ' (below zero)' : ''}`),
  };
}

function describeStockMovements(entries: LedgerEntry[]): string {
  const movements = new Map<string, { item: string; unit: string; purchased: bigint; sold: bigint }>();
  for (const entry of entries) {
    if ((entry.type !== 'purchase' && entry.type !== 'sale') || !entry.item || !entry.unit || !entry.quantity) continue;
    const key = `${normalizeItem(entry.item)}|${entry.unit.toLocaleLowerCase()}`;
    const movement = movements.get(key) ?? { item: entry.item, unit: entry.unit, purchased: 0n, sold: 0n };
    if (entry.type === 'purchase') movement.purchased += quantityToScaled(entry.quantity);
    else movement.sold += quantityToScaled(entry.quantity);
    movements.set(key, movement);
  }
  if (movements.size === 0) return 'No purchase or sale quantities recorded today.';
  return [...movements.values()]
    .map((movement) => `${movement.item}: +${formatScaledQuantity(movement.purchased)} purchased, -${formatScaledQuantity(movement.sold)} sold ${movement.unit}`)
    .join('; ');
}

function sumAmounts(entries: LedgerEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.amountPaise, 0);
}

function normalizeItem(item: string): string {
  return item.trim().toLocaleLowerCase();
}
