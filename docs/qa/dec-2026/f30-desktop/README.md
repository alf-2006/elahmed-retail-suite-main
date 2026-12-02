# F30 — Electron/SQLite path QA, wave #246

**Result: limited desktop acceptance passed — two **sequential, not concurrent** genuine POS UI sales on isolated synthetic Linux Electron data. Not packaged Windows/customer acceptance.**

Executed 2 December 2026, approximately 15:44–15:52 UTC. The immutable baseline is `/home/ubuntu/retail-dec/before` at `fd6a0c6a2c5139335435f229fefb56295630316f`. The application tested was copied from the parent's merging worktree to `/home/ubuntu/retail-dec/desktop-work/app`; the worktree HEAD recorded during preparation was `41f0d37a94be67cd993c1f744576d9a7011eb304`. HEAD is not sufficient to identify that in-progress merged source: `desktop-work/source-identity.txt` records hashes of the actual checkout and Electron files. Those hashes still matched the main worktree at completion, when HEAD was `c0fe8aa357576820ed36c3b1680618f4d4d997a5`.

## Actual production code path

The packaged desktop uses **authoritative relational SQLite**, not a browser-sales mirror. `electron/db.ts:79–92` chooses `userData/retail_prod.sqlite` when `app.isPackaged` and `retail_dev.sqlite` otherwise, enables WAL and foreign keys. `electron/main.ts:210–220` initializes/migrates that database and registers IPC; `:85–108` creates an isolated renderer with the preload and loads either the dev server or built HTML. `electron/preload.ts:19–38` supplies real `invoke` and `sendSync` functions.

`src/repositories/saleRepository.ts:134–167,207–213` reads desktop sales from `db-sync:sales:get` and writes through `db-sync:sales:upsert`. Its module cache is a read cache; browser localStorage is the non-Electron branch (`:169–201`), not desktop sale authority. The desktop upsert (`electron/ipcHandlers.ts:1270–1344`) transactionally persists the **sale header and its items**. That is not the entire checkout transaction.

The actual POS (`src/components/pos/CheckoutSidebar.tsx:109–205`) acquires the browser checkout lock, rereads live inventory, calls `processSale`, then separately calls `saveSale`, `saveMovements`, `saveAuditEntries`, and `incrementProductQuantity`. Cart clear and wallet posting follow those operations; success is set before automatic receipt printing (`:209–230`). `src/services/saleService.ts:126–170` plans and commits FIFO batch changes before the caller saves the sale. Consequently, the live path is **not one SQLite transaction covering FIFO + receipt + inventory + audit + wallet**.

The handler labelled “Atomic Checkout Transaction”, `electron/ipcHandlers.ts:1991–2081`, exists, but a repository-wide `rg 'checkout:process' src electron` found only its definition, not a renderer call site. Its existence must not be presented as proof that ordinary POS uses it. The four Electron core files (`main.ts`, `db.ts`, `preload.ts`, `ipcHandlers.ts`) had no diff against the immutable baseline; the baseline's `CheckoutSidebar.tsx:163–200` already used separate writes, and the merged UI adds serialization rather than routing to that handler.

Other helper-based desktop data uses SQLite `settings` where appropriate: `src/lib/localStorageHelper.ts:9–17,45–55` routes to `store-get/store-set`, implemented at `electron/main.ts:172–207`. Direct localStorage preferences/counters still exist; do not describe every renderer key as a replicated SQL table. Wallet balance is derived from transaction rows (`src/data/walletsData.ts:182–199`), not the raw `wallets.balance` column.

### Source-review risks, not injected failures

`electron/ipcHandlers.ts:331–337` catches synchronous handler errors and returns fallback values. `src/lib/electronDataBridge.ts:10–17` also converts thrown bridge errors to `null`. `saveSale` does not check the upsert result (`saleRepository.ts:162–166`), while the POS immediately marks the sale persisted (`CheckoutSidebar.tsx:168–170`). This merits a follow-up on positive persistence acknowledgements. No disk-full, crash, malformed payload, fault injection, attack, exploit, or crafted bypass was used, so failure-atomicity and error-reporting behavior are **not runtime-verified** here.

## Executed acceptance and evidence

All generated build output and copied dependencies stayed under `desktop-work`, not shared `dist` directories. The first actual launch failed before UI with the copied native module at ABI 127 versus Electron ABI 130. `desktop-work/launch.log` and `desktop-work/profile-attempt1/user-data/startup.log` preserve the failure. One bounded `@electron/rebuild` run against **private copied dependencies only** succeeded; `desktop-work/native-rebuild.log` records it. `desktop-work/shared-native-before.sha256` was checked afterward: the shared native binary was unchanged. This is an environment prerequisite observation, not evidence that a Windows package is defective.

The final corrected harness run (`desktop-work/acceptance-final.log`, exit 0) used Electron 33.4.11, ABI 130, `app.isPackaged = false`, built Electron-mode HTML, and a fresh profile at `desktop-work/profile/user-data`. The owner password was configured and authenticated through the normal first-run UI. One synthetic mobile product was prepared through the application's ordinary inventory-add IPC after authentication: stock 5, selling price 100, cost 60. **Neither sale was created through IPC or direct database writes by the harness.** Each sale used barcode search/Enter, checkout, cash tender 100, and the confirmation button, followed by visible success and “new sale.” HTTP(S) requests were blocked in the Electron session before login; no production database or network writes were made.

Automatic printing opened a native GTK dialog outside the renderer DOM. Initial attempts stalled on this normal dialog. The final run used `xdotool key Escape` to cancel it ordinarily, without replacing/stubbing printing or persistence APIs. This is cancellation acceptance, not physical printer acceptance. `desktop-work/ui/native-windows-1.txt` and `native-windows-2.txt` preserve native window evidence.

The final `desktop-work/ui-evidence.json` records both UI sales, native print cancellations, renderer reload with empty cart, application close, and read-only SQLite reopen verification. Screenshots/text are in `desktop-work/ui/`: `01-startup`, `02-authenticated`, `03-pos`, `04-sale-1`, `04-sale-2`, `05-reload`.

Read-only external verification (`desktop-work/sqlite-reopen-evidence.json`) found:

| Check | Observed |
|---|---|
| Receipts | `ACC-000001`, `ACC-000002`, distinct sale IDs |
| Each sale | cash, total 100, cost 60, gross profit 40 |
| Sale items | 2 linked rows, each qty 1 |
| Product stock | 3 remaining |
| Stock movements | 2 linked rows, `5 → 4`, `4 → 3` |
| Audit entries | 2 `sale_completed` rows linked to sale IDs |
| Integrity / foreign keys | `ok` / no violations |

`desktop-work/auxiliary-persistence.json` additionally records two `safe_transactions` cash deposits of 100 to `wallet_cash`. Its raw wallet balance remained 0; this is expected ledger-derived balance storage, not evidence of lost cash.

Earlier attempts and their partial/error evidence remain separately named `*-attempt1`, `*-attempt2`, `*-attempt3`. Attempt 3 completed both UI sales but its original in-process readback tried `require` in the ESM Electron main context and failed. External read-only verification passed, and the corrected final harness then passed completely; do not mislabel that harness error as a POS sale failure.

## Scope still open / next step

**Not run:** packaged `retail_prod.sqlite` branch at runtime, Windows NSIS installation, full desktop process restart followed by UI history verification, physical/thermal printing, split/card tender, real FIFO purchase batches, multi-cashier contention, crash recovery, failure-atomicity, or production/customer field data. No pre-existing browser or Vitest result is claimed as a desktop result.

The existing `scripts/qa/windows-smoke.cjs:35–78` checks renderer startup/preload ping, application DB integrity, and an independent `qa_probe` table transaction/reopen. It is **not two real sales**. Its Windows-only assertion (`:9`) was not run in this Linux task.

Next, repeat this ordinary two-sale workflow against the QA Windows installer in temporary APPDATA/LOCALAPPDATA, use actual packaged `retail_prod.sqlite`, close/reopen the whole application, verify both receipts/stock/ledger in UI and SQLite, and test the intended thermal printer. Separately review/repair the disconnected atomic handler and acknowledgement semantics before claiming transactional reliability.

## Harnesses and rerun

`electron-two-sales.cjs` is the Linux UI harness and `verify-synthetic-sqlite.py` is the read-only verifier, which refuses paths outside `desktop-work`. The harness expects an already-built, privately ABI-rebuilt application at `desktop-work/app` and **a fresh profile**; preserve/rename previous synthetic evidence before rerunning. Invoke from `desktop-work` with:

```sh
xvfb-run -a node /home/ubuntu/retail-dec/repo/docs/qa/dec-2026/f30-desktop/electron-two-sales.cjs
python3 /home/ubuntu/retail-dec/repo/docs/qa/dec-2026/f30-desktop/verify-synthetic-sqlite.py
```

### Evidence retained in GitHub

[Actual UI run and per-sale results](evidence/ui-evidence.json) · [Read-only SQLite verification](evidence/sqlite-reopen-evidence.json) · [Drawer entries](evidence/auxiliary-persistence.json) · [Source hashes](evidence/source-identity.txt) · [Receipt one](evidence/04-sale-1.png) · [Receipt two](evidence/04-sale-2.png). Full user profiles, raw database and login traces are not published. For a different isolated scratch directory, set `F30_DESKTOP_WORK` in both commands and run the harness from this document's directory using `xvfb-run -a node ./electron-two-sales.cjs`.
