# Khata Bol — Browser Ledger Specification

## Product and decisions

Khata Bol is an offline-first ledger for Indian shopkeepers. It is a static React + Vite + TypeScript website, deployable to a static host or runnable locally. Wispr Flow is an external dictation layer only: it types speech into a focused input. There is no Wispr API integration, cloud service, API key, or LLM call.

The user selected a browser app with CSV import/export and browser-local persistence. Records live in this browser's `localStorage`; they are not automatically synchronized across browsers/devices. CSV is the portable backup and transfer format, not a live database file. Import reviews and validates all rows before appending; existing rows are never overwritten. Export includes all records.

## Architecture

- `src/renderer/`: React user interface, responsive styling, and browser interactions.
- `src/core/`: pure TypeScript ledger rules, currency conversion, validation, and CSV serialization; no UI or Electron dependencies.
- Vite builds static files into `dist/`; `npm run dev` starts the local development server.
- A production service worker caches the static app shell and same-origin assets after the first successful visit so the site can reopen offline.
- `localStorage` is the current record store under a versioned key. Every save is explicit and handled in the browser; storage errors are surfaced and do not silently replace records.
- CSV import/export is encoded as UTF-8 CSV with quoted-field support. Import validates the complete file before the user confirms an append; matching IDs are skipped to make repeat imports idempotent.

## Ledger data and invariants

Each record contains `id`, ISO-8601 `ts`, `type`, `customer`, integer `amountPaise`, `paymentMethod`, `note`, and the original dictated command. Sale and purchase rows may also contain `item`, decimal-string `quantity`, and `unit`. Supported record types are `udhar`, `payment`, `sale`, `purchase`, `expense`, and `adjustment`. Sale payment methods are cash, credit, UPI, and other. CSV headers are `id,ts,type,customer,amount_paise,payment_method,note,item,quantity,unit,original_command`; the seven earlier core columns remain accepted when importing older exports.

- Money is stored as integer paise and shown in Indian currency format. Amount input accepts rupees with at most two decimal places.
- Saved rows are append-only. The UI offers no edit or delete operation; imports only append validated, previously unseen IDs.
- Nothing is saved before the separate confirmation action. Canceling a review does not modify browser storage.
- Udhar and credit sales increase outstanding balance. Payments are separate rows and reduce it. A payment exceeding the current customer balance warns that the excess becomes an advance.
- Sales revenue is counted once. Payments are not sales.
- Data stays in the browser profile. Clearing site data or changing browsers can remove or hide records, so users should regularly export a CSV backup.

## Voice command parser

`src/core/parser/` provides a pure, rule-based, table-driven parser. Its output includes intent, optional customer/amount/item/quantity/unit/payment method/note, timestamp, confidence, missing fields, and ambiguities. Intents: `udhar`, `payment`, `sale`, `purchase`, `adjustment`, `expense`, `summary`, and `unknown`.

The interface has one focused, single-line command input. Wispr Flow dictates into that box as ordinary text; Enter parses it and displays a review or a clarification. The parser is not an API and does not save records. Only the explicit Haan/confirm action saves.

Keyword tables and a table-driven test matrix cover Hindi, Hinglish, Marathi, English, Gujarati, Punjabi, and Urdu, including Devanagari and romanized commands. Amounts support digits, grouped digits, and common number words such as `dedh sau` (150), `do sau` (200), `dhai sau` (250), `teen sau` (300), `saade teen sau` (350), and `hazaar`. Missing or ambiguous customer, item, amount, quantity, unit, or sale payment method is shown as a clarification; the parser does not fill in unknown data. Summary questions include daily shop summary, sales, profit, stock (including item-specific lookup), udhar, payments, and expenses. These answers are deterministic local calculations, not AI/LLM responses.

## Inventory and reporting behavior

- Money fields are integer paise; quantity calculations use decimal strings scaled to six fractional digits with `BigInt`.
- Current stock is derived from purchase quantities minus sale quantities, grouped by normalized item name and unit. A proposed sale that would take stock below zero shows a warning that must be explicitly confirmed. The dashboard and stock questions report negative quantities rather than hiding them.
- Daily summaries use the `Asia/Kolkata` calendar day and report sales split by cash, UPI, credit, and other; udhar, customer payments, expenses, stock movements, and current stock are included where applicable.
- Profit is computed only when all sales being summarized have a matching item/unit and a prior purchase row. COGS uses a simple historical weighted average of matching recorded purchase amounts and quantities preceding each sale. If cost data is missing, the answer says “Cost not set” and omits gross/net profit instead of inventing a value.
- CSV export is a manual download; imports are reviewed and appended after validation. The app does not continuously write to a CSV file.
- Stock adjustments are not yet applied to derived inventory, and reversals are not implemented. Those rows must not be treated as supported correction workflows.

## Current working scope

The current website supports one-line spoken-command entry, local rule-based parsing, clarification and explicit confirmation before saving, append-only browser-local records, recent-record history, dashboard totals, outstanding-balance calculation, purchase/sale stock tracking, daily ledger Q&A, and validated CSV import/export. It is an offline static-browser MVP: it has no external AI/API, cloud sync, Wispr API, or automatic CSV disk updates. Full reversal handling, stock adjustments, customer deduplication, richer date-range P&L, and backup/restore beyond CSV import/export are not implemented.
