# Khata Bol

Khata Bol is an offline-first, voice-friendly digital ledger for Indian shopkeepers. Speak or type a full transaction in one line, review what was understood, and confirm before it is saved.

Wispr Flow is used only as a dictation tool that types into the focused input. This project has no Wispr API, external AI/LLM calls, API keys, or required environment variables.

## Run with Docker

Requirements: Docker with the Compose plugin.

```sh
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). The container builds the static site and serves it on port 3000. Stop it with `Ctrl+C`; run `docker compose down` to remove the container.

## Run locally

Requirements: Node.js 22 and npm.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To create and test a production build:

```sh
npm test
npm run build
npm run preview
```

## Use the ledger

1. Type or dictate a complete command into the single entry box.
2. Press Enter or choose **Review entry**.
3. Check the transaction details; nothing is saved until you choose **Haan, confirm & save**. Choose **Nahi, cancel** to discard it.
4. Ask a supported question in the same box, such as “Aaj ka hisaab batao”, “What are today's sales?”, “Aaj kitna profit hua?”, or “How much stock left for chini?”. Answers are calculated locally from saved ledger rows and do not create transactions.
5. Use **Export CSV** for a backup. **Import CSV** validates and reviews rows before appending them.

The app's records are stored in the browser's local storage, not in the Docker container. Export CSV regularly to back up data or move it to another browser/device.

## Current scope and limitations

- Transaction parsing and question answers are deterministic, offline rules; the app does not call an AI service.
- Daily summaries use India Standard Time. Profit is shown only when matching purchase-cost data is available.
- Stock is calculated from recorded purchases minus sales. Stock adjustments and transaction reversals are not yet included in derived balances.
- CSV export is a manual download; this app does not automatically maintain a CSV file on disk.
- Browser data is not synchronized between devices.

See [SPEC.md](SPEC.md) for architecture, parser, ledger, and calculation details.
