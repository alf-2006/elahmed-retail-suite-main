# F-07 actual desktop POS / SQLite QA

Executed 2 December 2026 on separate synthetic isolated Linux Electron profiles. **The preserved baseline and final candidate `c633427a45970c1e53ab4eab83961d2b6bc85c50` both passed the normal actual-UI 13-sale acceptance scenario.** This continuation executed only the candidate; the earlier complete baseline evidence remains byte-for-byte unchanged. See [machine-readable exact scope](evidence/status.json).

The earlier baseline-only report correctly recorded that the final source marker was not yet available after bounded waits. That historical blocker is now resolved: the ready marker was present, the final commit was frozen, and the stale original-#269 private app was replaced before this candidate run. No original-#269 runtime result is asserted.

## Actual application identity and environment

Baseline: `f07-base` at `132cacaf9798341b5632b40df75e19ac4903e0f0`. Final candidate: immutable commit `c633427a45970c1e53ab4eab83961d2b6bc85c50` (“Verify durable sale acknowledgements and allocate desktop invoice numbers from SQLite”). Both used private application exports, Electron 33.4.11 / native ABI 130, an Electron-mode Vite build, `app.isPackaged = false`, and actual authoritative relational `retail_dev.sqlite`. This is **not** a packaged `retail_prod.sqlite` run, Windows installer acceptance, browser-only test or concurrent checkout test.

Before the candidate build, stale `src`, `electron`, `public`, `dist` and `dist-electron` were removed from `/home/ubuntu/retail-dec/f07-desktop-runtime/candidate/app`, and the exact complete committed archive was exported there. All **1,057 committed regular files** match the private app byte-for-byte; there are no extra files in its `src`, `electron` or `public` trees. All five production-source and three test-source hashes listed in the ready marker match. The verifier was repeated after runtime acceptance. [Complete final source/build fingerprints](evidence/final-candidate-source-identity.json).

| Final candidate artifact | SHA-256 / committed tree ID |
|---|---|
| `src` committed tree | `af5b4fe4148f4de01472eae65edeb3882c520dad` |
| `electron` committed tree | `9e504c06894c3d480b1588c1c866870a408a15b5` |
| `src/repositories/saleRepository.ts` | `c0e4d6e8bf471dd8a4599235146b2acbe8cfb84fdb930898fc4704086b0f3607` |
| `src/services/saleService.ts` | `a512ce6370bd2693eb156f1f4fa107a6f55d183e5f9415d828e4ae50b9661157` |
| `src/components/pos/CheckoutSidebar.tsx` | `8c4c86914b3bec351844ac67b1655ee7a7dc338ef9e5730508b4fdde16c297a6` |
| `src/lib/saleIntegrity.ts` | `9f9011cdd3a2e8a2d8c8ce1107431cd77fc815be40b92e0ae4e74a1070b54598` |
| `electron/ipcHandlers.ts` | `3264a98515d8d6efcea22f63f3f851e653e2afbf579543efcd1c2e87c3846027` |
| Built `dist-electron/main.js` | `aa0b4054430cad9c27432dca7d7e20667e0fc0cea48745758f420b9508801852` |
| Built `dist-electron/preload.js` | `0b436db155d9e06700bbd46e85cac89d41bb9808e6278b4fcd641c62897b5224` |

The actual private Vite package was 5.4.21, Playwright 1.58.2 and better-sqlite3 12.6.2. Both private and prior ABI-correct `better_sqlite3.node` hashes match `9faa5d88f8eaa5f9c5b192434d1dab7ecea5dbe504cd103b53262cc416a06139`. The copied `.bin/vite` entry previously failed relative module resolution, so the package entry was invoked directly. The final candidate build used exactly:

```sh
cd /home/ubuntu/retail-dec/f07-desktop-runtime/candidate/app
node /home/ubuntu/retail-dec/f07-desktop-runtime/node_modules/vite/bin/vite.js build --mode electron
```

This was private environment preparation, not a production source change. Raw build logs remain private; output and log hashes are recorded in the fingerprint evidence.

## Shared normal-UI scenario

The normal first-run owner setup and subsequent logins used the legitimate UI. Two computer products were created using the ordinary inventory modal, not SQL or fixture IPC: “Synthetic Desktop Expensive,” quantity 2, cost 12,000, selling price 15,700; “Synthetic Desktop Small,” quantity 15, cost 60, selling price 100. The category selected was the ordinary first available “جيمينج” category. Each sale contained one unit of one product.

Thirteen **sequential** real POS cash sales used barcode input/Enter, the checkout button, exact cash tender and payment confirmation. Sale #1 was 15,700; sales #2–#13 were 100 each. The native GTK print dialog was cancelled using the ordinary Escape key; no printing or persistence APIs were stubbed. No physical receipt/printer acceptance is claimed.

The application process closed normally immediately after sale #11. External SQLite inspection reopened the actual database in `mode=ro`. A new Electron process then logged in normally and read all 11 invoice numbers independently in the sales-history UI; the final two sales continued in that reopened process. The whole application was closed/reopened after #13, history was checked invoice-by-invoice, stock and drawer were viewed, and history/stock were repeated. A second complete close/reopen after #13 repeated all 13 invoice lookups and inventory verification. Each run records four distinct main-process PIDs, with launches after sale counts `[0, 11, 13, 13]`; this is not merely `page.reload()`.

## Observed acceptance results

| Check | Preserved baseline | Final candidate `c633427` |
|---|---|---|
| Visible successful payments / durable sales | 13 / 13 | 13 / 13 |
| Invoice numbers | `ACC-000001`–`ACC-000013`, 13 distinct | Same sequence, 13 distinct |
| Sale IDs | 13 distinct | 13 distinct |
| Linked sale items | 13, each quantity 1 | 13, each quantity 1 |
| Sales sum | 16,900 | 16,900 |
| Stock | expensive `2 → 1`; small `15 → 3` | expensive `2 → 1`; small `15 → 3` |
| Referenced stock movements | 13, each decrement 1; coherent chain | 13, one per sale ID; each decrement 1; coherent chain |
| Sale audit entries | 13 `sale_completed` | 13 `sale_completed`, one per sale ID |
| Drawer deposits | 13 `deposit / sale_cash`, matching each sale ID and amount | 13 `deposit / sale_cash`, one per sale ID and matching amount |
| Derived drawer / visible UI balance | 16,900 / 16,900 | 16,900 / 16,900 |
| Raw `wallets.balance` | 0, ledger-derived balances | 0, ledger-derived balances |
| Counter after reopen #11 / #13 | `"11"` / `"13"` | `"11"` / `"13"` |
| Counter storage | renderer Chromium `localStorage` | renderer Chromium `localStorage` |
| Allowlisted SQLite counter settings | no rows | no rows |
| Repeated final SQLite reads | unchanged | unchanged headers, items, quantities, stock/audit/drawer rows and derived balance |
| SQLite integrity / foreign keys | `ok` / no violations | `ok` / no violations |
| Full-process launches after sale counts | `[0, 11, 13, 13]` | `[0, 11, 13, 13]` |

Candidate main-process PIDs were `45235`, `48015`, `49164`, `50164`; all four had exited after the run. The renderer counter was read without alteration after every sale and each UI readback; final repeated values were `"13"`. No database, settings or counter repair was performed.

[Candidate per-sale UI/SQL/item/stock/drawer reconciliation](evidence/candidate/reconciliation.json) · [Candidate actual UI steps/process lifetimes/counter readbacks](evidence/candidate/ui-evidence.json) · [Candidate second-reopen read-only snapshot](evidence/candidate/sqlite-second-reopen-after-13.json) · [Candidate acceptance checks](evidence/candidate-acceptance-checks.json).

[Preserved baseline reconciliation](evidence/base/reconciliation.json) · [Preserved baseline UI/process evidence](evidence/base/ui-evidence.json) · [Preserved baseline second-reopen snapshot](evidence/base/sqlite-second-reopen-after-13.json). All 57 pre-existing baseline evidence files were fingerprinted and confirmed unchanged during this continuation.

## Static contracts versus runtime observations

### Final candidate

`src/repositories/saleRepository.ts:164–181` now checks the returned SQLite receipt with `matchesDurableSale`, rather than treating a returned ID or ignored bridge response as acknowledgement. `src/lib/saleIntegrity.ts` compares receipt identity, header values and the item multiset, including applicable batch details. `electron/ipcHandlers.ts:1292–1368` writes the sale header/items in one transaction and returns that receipt; it does not scan every receipt to acknowledge a single write. The checkout only sets `salePersisted = true` after `saveSale` returns. Static review also shows an uncertain-write guard rather than blind retry on an unconfirmed receipt. **These failure paths were not induced or runtime-tested here.** The successful clean-profile run independently confirmed all 13 receipts after complete process exits/reopens.

`src/services/saleService.ts:39–76` now combines the renderer counter with a confirmed relational SQLite invoice highwater for the active prefix; `electron/ipcHandlers.ts:1263–1280` computes that highwater from actual invoice numbers across dates/statuses. It is not a reservation or proof of multi-cashier safety. This QA retained the counter naturally and did not delete, rewind or manipulate it, import historical numbering, or exercise counter recovery.

Normal checkout still separately commits FIFO preparation, the sale, stock/audit, product quantities and wallet posting. The `db-sync:checkout:process` atomic handler remains defined, but a repository-wide source search found no invocation from normal renderer POS. This successful scenario is **not** proof of one all-inclusive checkout transaction, failure atomicity, or resolution of a historical customer incident.

### Baseline and original #269 historical comparison

Original candidate `5353e78d24a51aae8f98056bc295feeb232ad0a7` changes only the browser branch of `saveSale`, plus tests/config. The original baseline and candidate have identical hashes for all eight Electron source files, `CheckoutSidebar`, `saleService`, the Electron bridge, local-storage helper, invoice-numbering module, wallet data and POS/history/inventory pages. Their Electron branch of `saveSale` and freshly built original main/preload outputs were identical. [Preserved original-source comparison](evidence/original-source-identity.json). **This static identity does not apply to final `c633427`, whose exact source/build hashes are separately recorded above.** No original-#269 runtime result is asserted.

In baseline/original #269, `saveSale` ignored the bridge return value; bridge/handler errors could become `null`, while checkout set `salePersisted = true` after a normal return. A visible success therefore was not, by that static contract alone, proof of a checked positive SQLite acknowledgement. Independent read-only observations did confirm all 13 clean-baseline receipts were durable. Its number generator read the renderer counter and a settings-backed sales copy, not actual relational invoice highwater. No failure or missing-counter case was exercised in that run either.

## Evidence handling and excluded scope

Only this QA directory and `/home/ubuntu/retail-dec/f07-desktop-runtime` were written by this desktop QA task; sibling `f07-move` was not changed. No commit, push, source patch or release operation was performed. Existing unrelated working-tree edits were not changed.

A first earlier baseline harness attempt completed 11 genuine UI sales but its external verifier used the nonexistent `createdAt` column for stock/audit tables. That QA verifier error was corrected to `timestamp`; the initial read-only database showed all 11 matching sales/stock/drawer rows. That attempt remains private; the preserved published baseline comes from the subsequent complete fresh-profile run. The candidate used the already-corrected harness and passed its first run from a fresh profile.

All HTTP(S) requests were cancelled in the synthetic Electron session. No real/customer data, production database, activation or credential bypass, malformed payload, crafted crash, synthetic fault injection, attack, factory reset, SQL write, database edit, GitHub mutation or external spending was used. Normal visible 14-day trials were left intact. Full profiles, databases, authentication data and raw application logs remain private and are not included in publish-safe evidence; screenshots start after successful legitimate setup and contain only synthetic application data. Published SQLite fields are allowlisted and select no authentication data or full settings table.

Not runtime-tested: packaged `retail_prod.sqlite`, Windows installation, customer historical incident, simultaneous/multiple-cashier contention, quota/disk-full/crash recovery, migrations/backup restore, negative/missing/mismatched acknowledgements, manipulated or migrated numbering, physical/thermal printing, card/split tender, FIFO purchase-batch scenarios, boundary-value limits or failure atomicity. The 15,700 / 100 / 16,900 scenario is well below configured money/quantity limits; no maximum-limit acceptance is claimed.

## Reproducibility files

- [`electron-pos-restarts.cjs`](electron-pos-restarts.cjs): actual Electron UI driver; requires a private prebuilt application and refuses an existing profile.
- [`verify-synthetic-sqlite.py`](verify-synthetic-sqlite.py): read-only actual SQLite snapshots; refuses paths outside the private QA runtime and selects no authentication data or full settings table.
- [`publish-evidence.py`](publish-evidence.py): verifies per-sale UI/SQL/item/stock/drawer linkage and stable repeated snapshots; exports only allowlisted evidence.
- [`source-identity.py`](source-identity.py): preserved original-source comparison.
- [`candidate-source-identity.py`](candidate-source-identity.py): compares every committed regular file with the actual private final app and records source/build/dependency fingerprints.

The completed candidate run used `xvfb-run -a node ./electron-pos-restarts.cjs candidate`, followed by `python3 ./publish-evidence.py candidate`. Do not rerun the UI driver against an existing profile. Build output, profiles, databases and raw logs remain under the private runtime root.
