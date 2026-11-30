export const LEDGER_STORAGE_KEY = 'khata-bol-ledger-v1';

export const ENTRY_TYPES = ['udhar', 'payment', 'sale', 'purchase', 'expense', 'adjustment'] as const;
export const PAYMENT_METHODS = ['cash', 'credit', 'upi', 'other'] as const;

export type EntryType = (typeof ENTRY_TYPES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface LedgerEntry {
  id: string;
  ts: string;
  type: EntryType;
  customer: string;
  amountPaise: number;
  paymentMethod: PaymentMethod | '';
  note: string;
  item?: string;
  quantity?: string;
  unit?: string;
  originalCommand?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const CSV_HEADERS = ['id', 'ts', 'type', 'customer', 'amount_paise', 'payment_method', 'note', 'item', 'quantity', 'unit', 'original_command'];
const REQUIRED_CSV_HEADERS = CSV_HEADERS.slice(0, 7);

export function parseRupeesToPaise(value: string): number {
  const cleaned = value.trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter an amount with up to two decimal places.');
  }
  const [rupees, fraction = ''] = cleaned.split('.');
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new Error('Amount must be greater than zero and within the supported range.');
  }
  return paise;
}

export function formatRupees(amountPaise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amountPaise / 100);
}

export function readEntries(storage: StorageLike): LedgerEntry[] {
  const raw = storage.getItem(LEDGER_STORAGE_KEY);
  if (!raw) return [];

  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries) || !entries.every(isLedgerEntry)) {
    throw new Error('Saved ledger data is invalid. Export or restore a valid CSV before continuing.');
  }
  return entries;
}

export function writeEntries(storage: StorageLike, entries: LedgerEntry[]): void {
  storage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(entries));
}

export function customerBalance(entries: LedgerEntry[], customer: string): number {
  const normalized = customer.trim().toLocaleLowerCase();
  return entries.reduce((balance, entry) => {
    if (entry.customer.trim().toLocaleLowerCase() !== normalized) return balance;
    if (entry.type === 'udhar' || (entry.type === 'sale' && entry.paymentMethod === 'credit')) {
      return balance + entry.amountPaise;
    }
    if (entry.type === 'payment') return balance - entry.amountPaise;
    return balance;
  }, 0);
}

export function exportCsv(entries: LedgerEntry[]): string {
  const rows = [CSV_HEADERS, ...entries.map((entry) => [
    entry.id,
    entry.ts,
    entry.type,
    entry.customer,
    String(entry.amountPaise),
    entry.paymentMethod,
    entry.note,
    entry.item ?? '',
    entry.quantity ?? '',
    entry.unit ?? '',
    entry.originalCommand ?? '',
  ])];
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
}

export function importCsv(text: string, existing: LedgerEntry[]): { entries: LedgerEntry[]; added: number; skipped: number } {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  if (rows.length === 0) throw new Error('This CSV file is empty.');

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  if (REQUIRED_CSV_HEADERS.some((header) => !headers.includes(header))) {
    throw new Error(`CSV must include these columns: ${REQUIRED_CSV_HEADERS.join(', ')}.`);
  }
  const column = Object.fromEntries(headers.map((header, index) => [header, index]));
  const ids = new Set(existing.map((entry) => entry.id));
  const imported: LedgerEntry[] = [];

  for (const [index, row] of rows.slice(1).entries()) {
    if (row.every((value) => value.trim() === '')) continue;
    const line = index + 2;
    const value = (name: string) => row[column[name]]?.trim() ?? '';
    const id = value('id');
    const ts = value('ts');
    const type = value('type');
    const customer = value('customer');
    const amountPaise = Number(value('amount_paise'));
    const paymentMethod = value('payment_method');
    const note = value('note');
    const item = value('item');
    const quantity = value('quantity');
    const unit = value('unit');
    const originalCommand = value('original_command');

    if (!id || !Number.isFinite(Date.parse(ts)) || !ENTRY_TYPES.includes(type as EntryType)
      || !Number.isSafeInteger(amountPaise) || amountPaise <= 0
      || (paymentMethod !== '' && !PAYMENT_METHODS.includes(paymentMethod as PaymentMethod))
      || (quantity !== '' && !/^\d+(?:\.\d{1,6})?$/.test(quantity))
      || ((type === 'udhar' || type === 'payment' || (type === 'sale' && paymentMethod === 'credit')) && !customer)) {
      throw new Error(`Invalid transaction data on CSV row ${line}. No rows were imported.`);
    }
    if (ids.has(id)) continue;
    ids.add(id);
    imported.push({
      id,
      ts: new Date(ts).toISOString(),
      type: type as EntryType,
      customer,
      amountPaise,
      paymentMethod: paymentMethod as PaymentMethod | '',
      note,
      ...(item ? { item } : {}),
      ...(quantity ? { quantity } : {}),
      ...(unit ? { unit } : {}),
      ...(originalCommand ? { originalCommand } : {}),
    });
  }

  return { entries: [...existing, ...imported], added: imported.length, skipped: rows.length - 1 - imported.length };
}

function isLedgerEntry(value: unknown): value is LedgerEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === 'string'
    && typeof entry.ts === 'string'
    && Number.isFinite(Date.parse(entry.ts))
    && typeof entry.type === 'string'
    && ENTRY_TYPES.includes(entry.type as EntryType)
    && typeof entry.customer === 'string'
    && Number.isSafeInteger(entry.amountPaise)
    && Number(entry.amountPaise) > 0
    && typeof entry.paymentMethod === 'string'
    && (entry.paymentMethod === '' || PAYMENT_METHODS.includes(entry.paymentMethod as PaymentMethod))
    && typeof entry.note === 'string'
    && (entry.item === undefined || typeof entry.item === 'string')
    && (entry.quantity === undefined || (typeof entry.quantity === 'string' && /^\d+(?:\.\d{1,6})?$/.test(entry.quantity)))
    && (entry.unit === undefined || typeof entry.unit === 'string')
    && (entry.originalCommand === undefined || typeof entry.originalCommand === 'string');
}

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  row.push(field);
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}
