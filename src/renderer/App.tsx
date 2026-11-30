import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  buildAssistantReply,
  deriveStockBalances,
  formatScaledQuantity,
  getIndiaDateKey,
  getStockOnHandScaled,
  quantityToScaled,
  type AssistantReply,
} from '../core/analytics';
import {
  customerBalance,
  exportCsv,
  formatRupees,
  importCsv,
  readEntries,
  writeEntries,
  type EntryType,
  type LedgerEntry,
} from '../core/ledger';
import { parseCommand } from '../core/parser';

const TYPE_LABELS: Record<EntryType, string> = {
  udhar: 'Udhar diya',
  payment: 'Payment mila',
  sale: 'Sale',
  purchase: 'Purchase',
  expense: 'Expense',
  adjustment: 'Adjustment',
};

function newId(): string {
  return globalThis.crypto.randomUUID();
}

export default function App() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [storageUsable, setStorageUsable] = useState(false);
  const [command, setCommand] = useState('');
  const [pendingEntry, setPendingEntry] = useState<LedgerEntry | null>(null);
  const [pendingImport, setPendingImport] = useState<{ entries: LedgerEntry[]; added: number; skipped: number } | null>(null);
  const [assistantReply, setAssistantReply] = useState<AssistantReply | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [clarification, setClarification] = useState('');
  const [message, setMessage] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      setEntries(readEntries(window.localStorage));
      setStorageUsable(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not read the saved ledger.');
    } finally {
      setReady(true);
    }
  }, []);

  const todayKey = getIndiaDateKey(new Date());
  const todayEntries = useMemo(
    () => entries.filter((entry) => getIndiaDateKey(new Date(entry.ts)) === todayKey),
    [entries, todayKey],
  );
  const stockBalances = useMemo(() => deriveStockBalances(entries), [entries]);
  const todaySales = todayEntries
    .filter((entry) => entry.type === 'sale')
    .reduce((sum, entry) => sum + entry.amountPaise, 0);
  const todayPayments = todayEntries
    .filter((entry) => entry.type === 'payment')
    .reduce((sum, entry) => sum + entry.amountPaise, 0);
  const outstanding = entries.reduce((sum, entry) => {
    if (entry.type === 'udhar' || (entry.type === 'sale' && entry.paymentMethod === 'credit')) {
      return sum + entry.amountPaise;
    }
    if (entry.type === 'payment') return sum - entry.amountPaise;
    return sum;
  }, 0);
  const today = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    timeZone: 'Asia/Kolkata',
  }).format(new Date());

  function reviewCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    setClarification('');
    setAssistantReply(null);
    setPendingEntry(null);

    const parsed = parseCommand(command);
    if (parsed.intent === 'summary') {
      setAssistantReply(buildAssistantReply(entries, parsed.queryType ?? 'daily', parsed.item));
      return;
    }
    if (parsed.intent === 'unknown') {
      setClarification('I could not identify the transaction. Say what happened, for example: “Siddharth ne 150 rupaye de diye”.');
      return;
    }
    if (parsed.ambiguities.length > 0) {
      setClarification(parsed.ambiguities.join(' '));
      return;
    }
    if (parsed.missing.length > 0 || parsed.amountPaise === undefined) {
      setClarification(`Please include ${parsed.missing.join(', ')}. Nothing has been saved.`);
      return;
    }

    const type: EntryType = parsed.intent;
    setPendingEntry({
      id: newId(),
      ts: parsed.ts,
      type,
      customer: parsed.customer ?? '',
      amountPaise: parsed.amountPaise,
      paymentMethod: parsed.paymentMethod ?? '',
      note: parsed.note ?? '',
      ...(parsed.item ? { item: parsed.item } : {}),
      ...(parsed.quantity ? { quantity: parsed.quantity } : {}),
      ...(parsed.unit ? { unit: parsed.unit } : {}),
      originalCommand: command.trim(),
    });
  }

  function confirmEntry() {
    if (!pendingEntry || saving) return;
    setSaving(true);
    setError('');
    try {
      if (entries.some((entry) => entry.id === pendingEntry.id)) {
        setPendingEntry(null);
        setMessage('This entry was already saved.');
        return;
      }
      const updatedEntries = [...entries, pendingEntry];
      writeEntries(window.localStorage, updatedEntries);
      setEntries(updatedEntries);
      setPendingEntry(null);
      setCommand('');
      setAssistantReply(null);
      setMessage('Entry saved on this device.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this entry. Your existing records are unchanged.');
    } finally {
      setSaving(false);
    }
  }

  async function reviewImport(file?: File) {
    setPendingImport(null);
    setMessage('');
    setError('');
    if (!file) return;
    try {
      const result = importCsv(await file.text(), entries);
      if (result.added === 0) {
        setMessage(`No new rows to import. ${result.skipped} duplicate row(s) were skipped.`);
      } else {
        setPendingImport(result);
      }
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Could not read this CSV file.');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function confirmImport() {
    if (!pendingImport || saving) return;
    setSaving(true);
    setError('');
    try {
      writeEntries(window.localStorage, pendingImport.entries);
      setEntries(pendingImport.entries);
      setMessage(`Imported ${pendingImport.added} row(s). Skipped ${pendingImport.skipped} duplicate row(s).`);
      setPendingImport(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the imported rows.');
    } finally {
      setSaving(false);
    }
  }

  function downloadCsv() {
    const blob = new Blob([exportCsv(entries)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'khata-bol-ledger.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const overpayment = pendingEntry?.type === 'payment'
    ? pendingEntry.amountPaise - customerBalance(entries, pendingEntry.customer)
    : 0;
  const isCreditSale = pendingEntry?.type === 'sale' && pendingEntry.paymentMethod === 'credit';
  const affectsBalance = pendingEntry?.type === 'udhar' || pendingEntry?.type === 'payment' || isCreditSale;
  const isNewCustomer = Boolean(pendingEntry?.customer)
    && !entries.some((entry) => entry.customer.toLocaleLowerCase() === pendingEntry?.customer.toLocaleLowerCase());
  const stockAfterSale = pendingEntry?.type === 'sale' && pendingEntry.item && pendingEntry.unit && pendingEntry.quantity
    ? getStockOnHandScaled(entries, pendingEntry.item, pendingEntry.unit) - quantityToScaled(pendingEntry.quantity)
    : undefined;
  const warnsLowStock = stockAfterSale !== undefined && stockAfterSale < 0n;

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Khata Bol home">
          <span className="brand-mark" aria-hidden="true">ख</span>
          <span>Khata <strong>Bol</strong></span>
        </a>
        <div className="top-actions">
          <span className="offline-status"><span /> Private on this device</span>
          <button className="button-secondary" type="button" onClick={downloadCsv} disabled={!ready || !storageUsable}>
            Export CSV
          </button>
          <button className="button-secondary" type="button" onClick={() => fileInput.current?.click()} disabled={!ready || !storageUsable}>
            Import CSV
          </button>
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept=".csv,text/csv"
            aria-label="Choose ledger CSV"
            onChange={(event) => void reviewImport(event.target.files?.[0])}
          />
        </div>
      </header>

      <section className="welcome">
        <p className="eyebrow">YOUR SHOP, IN YOUR WORDS</p>
        <h1>Namaste, dukaan ready hai.</h1>
        <p className="subtitle">Say the whole transaction in one go. Review it before anything is saved.</p>
      </section>

      <section className="entry-card" aria-labelledby="entry-heading">
        <div className="entry-heading">
          <div>
            <p className="eyebrow">VOICE ENTRY</p>
            <h2 id="entry-heading">Boliye, ya type kijiye</h2>
          </div>
          <span className="shortcut-hint">One box · One command</span>
        </div>
        <form onSubmit={reviewCommand}>
          <label className="sr-only" htmlFor="voice-command">Say or type a full transaction</label>
          <input
            id="voice-command"
            className="voice-input"
            type="text"
            autoComplete="off"
            autoFocus
            placeholder="2 kilo chini 90 rupaye cash mein bechi"
            value={command}
            onChange={(event) => {
              setCommand(event.target.value);
              setClarification('');
              setAssistantReply(null);
              setMessage('');
            }}
            disabled={!ready || !storageUsable || saving}
          />
          <div className="entry-footer">
            <span>Focus this box, dictate with Wispr Flow, press Enter to review, then click Haan to save.</span>
            <button type="submit" disabled={!ready || !storageUsable || saving || !command.trim()}>
              Review entry <span aria-hidden="true">→</span>
            </button>
          </div>
          <p className="command-examples">
            Try: “Siddharth Dwivedi ke naam 200 rupaye udhar likho” · “Siddharth ne 150 rupaye de diye” · “2 kilo chini 90 rupaye cash mein bechi”
          </p>
        </form>

        {clarification && <p className="clarification" role="status">{clarification}</p>}

        {pendingEntry && (
          <section className="confirmation" aria-label="Confirm transaction">
            <div>
              <p className="eyebrow">PLEASE CONFIRM</p>
              <h3>{TYPE_LABELS[pendingEntry.type]} · {formatRupees(pendingEntry.amountPaise)}</h3>
              <p>{pendingEntry.customer || 'No customer'}</p>
              {(pendingEntry.quantity || pendingEntry.item) && (
                <p>{[pendingEntry.quantity, pendingEntry.unit, pendingEntry.item].filter(Boolean).join(' ')}</p>
              )}
              {pendingEntry.paymentMethod && <p>Payment method: {pendingEntry.paymentMethod}</p>}
              <p className="original-command">“{pendingEntry.originalCommand}”</p>
              {isNewCustomer && <p className="warning">This customer name is new. Confirm to add it to the ledger.</p>}
              {warnsLowStock && stockAfterSale !== undefined && (
                <p className="warning">
                  Low stock: this sale leaves {formatScaledQuantity(stockAfterSale)} {pendingEntry.unit} of {pendingEntry.item}. Confirm only if you want to record a negative stock balance.
                </p>
              )}
              {affectsBalance && <p>Customer balance after saving: {formatRupees(customerBalance(entries, pendingEntry.customer) + (pendingEntry.type === 'payment' ? -pendingEntry.amountPaise : pendingEntry.amountPaise))}</p>}
              {overpayment > 0 && (
                <p className="warning">
                  This payment exceeds the current balance by {formatRupees(overpayment)}. Confirm only if the excess should remain as customer advance.
                </p>
              )}
            </div>
            <div className="confirm-actions">
              <button type="button" className="button-secondary" onClick={() => setPendingEntry(null)} disabled={saving}>Nahi, cancel</button>
              <button type="button" onClick={confirmEntry} disabled={saving || !ready || !storageUsable}>
                {saving ? 'Saving…' : warnsLowStock ? 'Confirm low-stock sale' : 'Haan, confirm & save'}
              </button>
            </div>
          </section>
        )}
      </section>

      {error && <p className="notice error-notice" role="alert">{error}</p>}
      {message && <p className="notice success-notice" role="status">{message}</p>}
      {assistantReply && (
        <section className="assistant-reply" aria-live="polite" aria-label="Khata Bol answer">
          <div className="assistant-reply-heading">
            <span className="reply-mark" aria-hidden="true">ख</span>
            <h2>{assistantReply.title}</h2>
          </div>
          <ul>{assistantReply.lines.map((line) => <li key={line}>{line}</li>)}</ul>
        </section>
      )}

      {pendingImport && (
        <section className="confirmation import-confirmation" aria-label="Confirm CSV import">
          <div>
            <p className="eyebrow">CSV IMPORT REVIEW</p>
            <h3>{pendingImport.added} new record(s) ready to import</h3>
            <p>{pendingImport.skipped} duplicate row(s) will be skipped. Existing records will not be replaced or deleted.</p>
          </div>
          <div className="confirm-actions">
            <button type="button" className="button-secondary" onClick={() => setPendingImport(null)} disabled={saving}>Cancel import</button>
            <button type="button" onClick={confirmImport} disabled={saving || !storageUsable}>{saving ? 'Importing…' : 'Confirm import'}</button>
          </div>
        </section>
      )}

      <section className="empty-overview" aria-label="Today's overview">
        <div className="section-title">
          <div>
            <p className="eyebrow">{today.toUpperCase()}</p>
            <h2>Aaj ka hisaab</h2>
          </div>
        </div>
        <div className="metric-grid">
          <article className="metric-card">
            <span className="metric-icon sales-icon" aria-hidden="true">↗</span>
            <p>Aaj ki bikri</p><strong>{formatRupees(todaySales)}</strong><small>{todayEntries.filter((entry) => entry.type === 'sale').length} sale(s) recorded today</small>
          </article>
          <article className="metric-card">
            <span className="metric-icon udhar-icon" aria-hidden="true">↗</span>
            <p>Baaki udhar</p><strong>{formatRupees(outstanding)}</strong><small>{todayPayments ? `${formatRupees(todayPayments)} payment received today` : 'Across recorded customers'}</small>
          </article>
          <article className="metric-card">
            <span className="metric-icon stock-icon" aria-hidden="true">▤</span>
            <p>Stock items</p><strong>{stockBalances.length}</strong><small>{ready ? 'Based on recorded purchases and sales' : 'Loading saved records…'}</small>
          </article>
        </div>
      </section>

      <section className="history-section" aria-labelledby="stock-heading">
        <div className="section-title">
          <div>
            <p className="eyebrow">CURRENT INVENTORY</p>
            <h2 id="stock-heading">Stock on hand</h2>
          </div>
        </div>
        {stockBalances.length === 0 ? (
          <div className="empty-state">
            <span aria-hidden="true">▤</span>
            <h3>No stock quantities recorded</h3>
            <p>Record a purchase or sale with an item, quantity, and unit to see stock here.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Item</th><th>Unit</th><th className="amount-cell">Quantity left</th></tr></thead>
              <tbody>
                {stockBalances.map((balance) => (
                  <tr key={`${balance.item.toLocaleLowerCase()}-${balance.unit}`}>
                    <td>{balance.item}</td>
                    <td>{balance.unit}</td>
                    <td className={`amount-cell ${balance.quantityScaled < 0n ? 'negative-stock' : ''}`}>
                      {formatScaledQuantity(balance.quantityScaled)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="history-section" aria-labelledby="history-heading">
        <div className="section-title">
          <div>
            <p className="eyebrow">APPEND-ONLY LEDGER</p>
            <h2 id="history-heading">Recent records</h2>
          </div>
          <span className="record-count">{entries.length} total</span>
        </div>
        {entries.length === 0 ? (
          <div className="empty-state">
            <span aria-hidden="true">▤</span>
            <h3>No records yet</h3>
            <p>Add your first transaction above or import an existing ledger CSV.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead><tr><th>Transaction</th><th>Customer</th><th>Note</th><th>Date</th><th className="amount-cell">Amount</th></tr></thead>
              <tbody>
                {[...entries].reverse().slice(0, 50).map((entry) => (
                  <tr key={entry.id}>
                    <td><span className={`type-badge type-${entry.type}`}>{TYPE_LABELS[entry.type]}</span></td>
                    <td>{entry.customer || '—'}</td>
                    <td>{entry.note || [entry.quantity, entry.unit, entry.item].filter(Boolean).join(' ') || entry.originalCommand || '—'}</td>
                    <td>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(entry.ts))}</td>
                    <td className="amount-cell">{formatRupees(entry.amountPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {entries.length > 50 && <p className="table-note">Showing the latest 50 records. All records remain in your CSV export.</p>}
          </div>
        )}
      </section>

      <footer className="app-footer">Made for dukaan owners, with care. <span>Your data stays in this browser. Export CSV regularly as a backup.</span></footer>
    </main>
  );
}
