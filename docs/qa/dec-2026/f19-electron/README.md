# F-19 — actual Electron/Linux cash acceptance

**PASS for the bounded ordinary-business scenario on integrated candidate `3ba95a1b34a2f79f35271857cb921de3ffb3c42b`.** Executed 2 December 2026 against a newly rebuilt, actual Linux Electron app and authoritative native SQLite, not a browser-only simulation. The freshly rebuilt actual `c633427a45970c1e53ab4eab83961d2b6bc85c50` baseline also passes this same scenario: its existing UI guard already rejects these values. This is **not** a candidate-only guard demonstration or a reproduction of the historical incident.

[Compact verified reconciliation](summary.json) · [Candidate step-by-step UI / read-only SQLite evidence](candidate-run3-reconciliation.json) · [Current baseline evidence](baseline-run3-reconciliation.json) · [Exact source/build fingerprints](source-identity.json).

## Exact application and isolation

Both commits were independently exported with `git archive` into new application directories under `/home/ubuntu/retail-dec/f19-desktop-runtime`, then rebuilt with:

```sh
node node_modules/vite/bin/vite.js build --mode electron
```

The real existing dependencies were reused through a `node_modules` symlink to `/home/ubuntu/retail-dec/desktop-work/app/node_modules`; no native mock or alternative persistence backend was used. Runtime observations confirm Electron **33.4.11**, Node **20.18.3**, native ABI **130**, `app.isPackaged = false`, the expected private app path and the isolated `userData` path. Vite is 5.4.21, Playwright 1.58.2 and better-sqlite3 12.6.2. Native `better_sqlite3.node` SHA-256 is `9faa5d88f8eaa5f9c5b192434d1dab7ecea5dbe504cd103b53262cc416a06139`.

The source verifier compares every committed regular file with the actual private app and checks for extra/missing `src`, `electron` or `public` files. All **1,244 candidate** and **1,057 baseline** files match their immutable commits. Both builds' complete compiled-artifact hashes and key production-source hashes are recorded, and identity verification was repeated after acceptance. The candidate's source tree ID is `c842397a720b692873ca346951eb78e3e5c6c962`; its Electron tree is `9e504c06894c3d480b1588c1c866870a408a15b5`.

Each final run used its own new profile, real first-run owner/password setup and ordinary login, with no authentication bypass. A single synthetic computer product, **“Synthetic F19 Cash,” stock 2, cost 100 EGP, selling price 180 EGP**, was created through the inventory modal. Its opening FIFO batch was created naturally by the application. No profile, database, counter or settings were reset, repaired or seeded. The final candidate run was 17:31:55–17:32:19 UTC; baseline was 17:32:20–17:32:41 UTC.

## Cash rejection — actual public input and keyboard

The product was added by normal barcode search/Enter, and the public checkout panel was opened. The same one-unit, 180 EGP cart remained open across all four checks. Each value was filled into the visible cash input and read back exactly. The confirmation button was observed **disabled**, then an ordinary Enter key was pressed while the input was focused. No disabled-button forced click, synthetic event dispatch, handler invocation or service/IPC injection was used.

The cash-change cap is 100,000 EGP. For this bill the maximum tender is 100,180; therefore **100,180.01** is over by one piastre.

| Cash input | Visible feedback on candidate and baseline | Confirm / ordinary Enter | Selected business state |
|---|---|---|---|
| `999999999` | `الفكة أكبر من 100,000 ج.م — راجع المبلغ المدفوع` | Disabled; no completion/print observed | Unchanged |
| `999999999999` | Same warning | Disabled; no completion/print observed | Unchanged |
| `100180.01` | Same warning | Disabled; no completion/print observed | Unchanged |
| `179.99` | `المبلغ غير كافٍ`, visible deficit 0.01 | Disabled; no completion/print observed | Unchanged |

After **each** Enter attempt, an external observer reopened the actual `retail_dev.sqlite` in SQLite `mode=ro`. The full selected snapshot remained identical to the pre-input snapshot: **0 sales, 0 sale items, 0 drawer movements, 0 stock movements, 0 audits; product quantity 2; FIFO remaining 2; wallet raw balance 0; no allowlisted counter-setting rows**. The renderer invoice counter was separately read without alteration and stayed `null` throughout the rejected inputs.

“No print observed” is supported by passive frame-attachment/window observation, no `gx-print-frame`, no new Electron window, identical visible native-window names, no success region and unchanged ledger. No printing function was replaced or spied on by injecting application code. It is a bounded UI observation, not an instrumented proof of every internal function call.

Cropped candidate evidence: [nine digits](candidate-run3-huge-9-digits.png), [twelve digits](candidate-run3-huge-12-digits.png), [one piastre over cap](candidate-run3-cap-plus-one-cent.png), [underpayment](candidate-run3-underpayment.png). Equivalent current-run baseline crops are included with the `baseline-run3-` prefix.

## Normal payment and durable restart reconciliation

The cash input was changed to **200**. The confirmation button became enabled and the panel visibly showed **20.00 change**. One ordinary confirmation click completed the sale. A real native **Print** dialog was observed and cancelled with the ordinary OS Escape key on the private Xvfb display. No printer output, PDF, physical receipt or thermal-printer acceptance is claimed. Cancelling printing did not cancel or repeat the sale.

| Check | Exact integrated candidate | Freshly rebuilt actual `c633427` baseline |
|---|---|---|
| Visible receipt | `ACC-000001`, total 180, cash, change 20 | Same |
| Durable sale headers / linked items | 1 / 1, item qty 1, unit price 180 | Same |
| Total cost / gross profit | 100 / 80 | Same |
| Unique linked drawer posting | 1 `deposit / sale_cash`, **+180**, related to actual sale ID | Same |
| Ledger-derived / visible drawer balance | 180 / 180 | Same |
| Raw `wallets.balance` | 0; UI balance is ledger-derived | Same |
| Product quantity | **2 → 1** | Same |
| Sale-linked stock movement | Exactly 1, −1, previous 2 / new 1 | Same |
| FIFO batch remaining | **2 → 1**, one matching item batch allocation, qty 1, cost 100 | Same |
| Sale-completion audit | Exactly 1 matching `sale_completed` | Same |
| Renderer counter after sale / after full restart | `"1"` / `"1"` | Same |
| SQLite integrity / foreign keys | `ok` / no violations | Same |
| Main-process PIDs | 68681 → 69280 | 69478 → 69759 |

Candidate sale ID is `3d9529a9-e921-4650-af3e-6dd5670bcdb4`; its one drawer transaction is `1c84387a-3f68-4950-83c3-42591cdc72c7`, linked to that exact sale ID. Baseline sale ID is `51b0f376-ae22-4013-97af-952566366052` in its independent store; identical receipt numbers across independent fresh stores are expected and are not duplicate receipts within a store.

The app was closed normally, its main process was confirmed exited, and the database was read again externally. A **different complete Electron process** launched against the same isolated profile, logged in normally, and displayed the same one invoice, stock 1 and drawer balance 180. This was not `page.reload()`. Five snapshots—before close, after main-process exit, after full restart, after the restarted UI readback, and after the final close—match the live post-sale selected ledger exactly. Both processes in each final run have exited.

Cropped candidate evidence: [200 tender / 20 change](candidate-run3-normal-payment-change20.png), [unique success receipt](candidate-run3-normal-sale-success.png), [restarted history](candidate-run3-after-restart-history.png), [restarted stock](candidate-run3-after-restart-stock.png), [restarted drawer](candidate-run3-after-restart-drawer.png).

## Honest attempt history and scope gaps

Initial `run1` attempts on both builds completed the rejection and normal-sale checks, but the QA driver incorrectly called Playwright's disposed `ElectronApplication.process()` after `close()`. These were stopped and were **not** counted as completed restart acceptance. Candidate run1's native Print dialog also held the renderer; it was cancelled with ordinary external Escape on that run's private display. The harness now keeps the child-process reference before closing and schedules ordinary print cancellation from an independent Node timer.

Candidate `run2` completed rejection, sale, whole-process restart and matching database readback. A transient React inventory-row replacement detached the element during QA screenshot capture, stopping that attempt before the remaining evidence steps. Crops now use visible bounding geometry rather than holding an element-screenshot handle. No product behavior was changed to resolve either QA issue. The published **`run3`** results come from wholly new profiles; earlier incomplete evidence, raw logs and stores remain private.

This is sequential ordinary cash acceptance on **Linux, unpackaged Electron, `retail_dev.sqlite`**. It does not certify packaged `retail_prod.sqlite`, Windows installers, concurrent cashiers, physical printing, a specific historical customer record, exact-cap successful tender, card/split tender, service-boundary bypass attempts, injected storage/acknowledgement faults, crash recovery or all-inclusive transactional failure atomicity. Both UI baselines already contain this cash-change guard; successful ordinary UI rejection alone does not runtime-test the candidate's additional service-boundary revalidation.

## Files and reproducibility

- [`acceptance.cjs`](acceptance.cjs): real Electron ordinary-UI driver. Requires the private exact builds and refuses any existing target profile. Set a **new** `F19_RUN` for another execution; never reuse or delete an existing store to make it fresh.
- [`observe.py`](observe.py): allowlisted SQLite reads only, restricted to the private F-19 runtime, opened with `mode=ro`; selects no credentials or arbitrary settings.
- [`source-identity.py`](source-identity.py): verifies exact committed source exports and records dependency/native/build fingerprints.
- [`reconcile.py`](reconcile.py): independent assertions against the published selected evidence; produces [`summary.json`](summary.json).

Final driver commands used `F19_RUN=run3 xvfb-run -a -s '-screen 0 1440x1000x24' node ./acceptance.cjs candidate`, then `baseline`, followed by the identity and reconciliation scripts.

Only this QA folder and the private `/home/ubuntu/retail-dec/f19-desktop-runtime` were written by this desktop task. No commit, push, production edit, real financial account, external payment, forced event, SQL write, counter manipulation, backup manipulation or injected fault was used. Outbound HTTP(S) was blocked in the synthetic renderer session; local file assets and native persistence were left intact. Other agents' existing/unrelated working-tree changes were not altered. This folder contains only cropped synthetic UI evidence, selected safe reconciliation, fingerprints, this README and working QA harnesses—**no raw profiles, databases, backups, logs or secrets**.
