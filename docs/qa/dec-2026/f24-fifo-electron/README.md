# F24 — final FIFO Electron acceptance

**PASS for the bounded fresh-store create/edit/delete scenario.** AFTER is coordinator-verified commit **`b64e98140c979f0f3e438f0853d0f3f2619e4dbf`**. No new red findings were observed. This does not certify historical data repair or every writeoff path.

[Compact independent summary](summary.json) · [Full synthetic observations](final1-reconciliation.json) · [Exact source/build identity](after-source-identity.json) · [Finding disposition and limits](FINDINGS.md).

## Gate, source, and real runtime

AFTER was not run until `/home/ubuntu/retail-dec/f24-verified-head` supplied the full stable SHA above. The obsolete `f24-fifo-ready` signal was not used. `git archive` exported that immutable commit to the separate private `/home/ubuntu/retail-dec/f24-fifo-electron-runtime/app-after`, followed by a real `vite build --mode electron`. All **1,646 committed regular files** match the immutable commit; there are no extra/missing `src`, `electron`, or `public` files. All **133 compiled artifacts** are SHA-256 fingerprinted. Identity checks passed both before and after acceptance.

The existing installed dependencies were reused, not reinstalled or rebuilt: Electron **33.4.11**, embedded Node **20.18.3**, native ABI **130**, better-sqlite3 **12.6.2**, Vite **5.4.21**, and Playwright **1.58.2**. The native module fingerprint is published in the source identity. The harness asserted the actual app path, isolated profile path, and `app.isPackaged = false` for every launch. This is genuine **Linux unpackaged Electron with native SQLite**, not web/localStorage acceptance.

## Ordinary UI actions and observed business result

Run `final1` was completed **2026-12-02 18:11:45.718–18:12:31.018 UTC**. It used a new private profile, genuine first-run owner/password setup, and normal login. The password existed only in harness process memory and was not recorded in the public evidence or logs. Business actions used visible UI controls with ordinary Playwright clicks/fills/selects; there were no forced clicks, injected events, DB seeds, API/IPC write calls, app-code injection, auth bypasses, settings changes, or licensing/security modifications.

An independent allowlisted Python observer opened only the synthetic native `retail_dev.sqlite` using **`mode=ro`** and **`PRAGMA query_only=ON`**. It selected explicit business columns, including the persisted `damaged_items.stockEffect` allocation provenance. No auth/settings/customer/credential storage was read or dumped. Renderer HTTP(S) requests were blocked during this synthetic acceptance.

| Stage | Product stock | Original batch `remainingQty` | Batch value | Damage quantity / loss | Movement deltas | Report inventory / loss, all-period |
|---|---:|---:|---:|---:|---|---:|
| UI opening stock | 2 | 2 | 50,000 | None / 0 | None | 50,000 / 0 |
| Create linked writeoff | 0 | **0** | **0** | 2 / **50,000** | −2 | **0 / 50,000** |
| Edit quantity to 1 | 1 | **1** | **25,000** | 1 / **25,000** | −2, +1 | **25,000 / 25,000** |
| Confirm deletion | **2** | **2** | **50,000** | No document / 0 | −2, +1, +1 | **50,000 / 0** |

The computer was created at **2 × 25,000**, selling price 30,000. This is opening inventory with a paid unit cost; it is **not** a claim of a supplier purchase invoice, cash payment, or drawer transaction. The writeoff was dated **1 December 2026** while the real runtime date was 2 December: the all-period report included 50,000 loss, and the ordinary **اليوم** report excluded it (loss 0), without changing the clock.

Exact synthetic IDs:

- Product: `7af563eb-d337-4160-83d3-da2cfba66fa3`.
- Original FIFO batch: `197bf000-090f-4690-8193-da17c1a93bcb`.
- Damage document and movement `referenceId`: `d75a8fd2-3256-465d-8968-150eb3b1a685`.

Create persisted `stockEffect = {version:1, productId:<above>, quantity:2, allocations:[{batchId:<original>, quantity:2, costPrice:25000}], unbatchedQuantity:0}`. Edit retained that **same batch ID**, allocation quantity 1, remaining 1, and loss 25,000. Delete removed the document and restored stock to the **same original batch**, not a replacement lot. Batch ID, product ID, cost, selling price, original quantity, purchase date and creation timestamp matched opening observations; `updatedAt` was intentionally excluded only from the opening-versus-restored batch comparison because a real stock mutation updates it. Persisted snapshots across restarts included `updatedAt` and matched exactly.

All three movements reference the same damage ID and product ID. Their `quantityChange / previousQuantity / newQuantity` values are **−2 / 2 / 0**, **+1 / 0 / 1**, and **+1 / 1 / 2**. No sales or drawer rows were generated. SQLite integrity was `ok`, with no foreign-key violations.

Representative authentic UI crops: [linked 50,000 form](final1-writeoff-form-50000.png), [create report loss](final1-created-all-period-writeoff.png), [edit-to-one form](final1-edit-writeoff-to-one-form.png), [edited document after restart](final1-edited-restart-damage.png), [delete confirmation](final1-delete-confirmation.png), [restored stock after restart](final1-deleted-restart-stock.png), [restored inventory report](final1-deleted-restart-all-period-inventory.png), and [empty damage table after restart](final1-deleted-restart-empty-damage-table.png).

## Whole-process persistence

The main process changed **98583 → 98749 → 98907 → 99064** over three genuine close/relaunch cycles. The app was closed normally after create, after edit, and after delete. Each stage's entire allowlisted product/batch/damage/allocation/movement/sales/drawer/integrity snapshot matched exactly **before close, after process exit, after a new main process launched, and after restarted UI readback**. Reports and stock/document tables were checked again in each new process. Final closed-store state matched the deleted/restored snapshot. All four owned Electron processes were closed; no owned runtime remained.

## Prior RED and bounded acceptance

The earlier [`../f24-electron/FINDINGS.md`](../f24-electron/FINDINGS.md) remains intact as the historical red reference: product stock 0 but FIFO remaining 2/value 50,000 after writeoff. Its original `SHA256SUMS` verified successfully during this task. No earlier red artifact was overwritten, repurposed, or counted as a new run.

This new runtime demonstrates that the fresh native Electron path now actually consumes the original FIFO lot and reverses it on edit/delete. It **does not** assert that old damaged documents or already-stale batch balances are repaired. The source explicitly treats legacy provenance differently; that behavior was not exercised here.

The scope is one original paid-cost FIFO lot and create/edit/delete with three persistence cycles. The optional mixed two-lot extension was **not run**. No Windows installer/package, physical printing, concurrency, crash recovery, forced transactional failure, product relink/unlink, legacy migration/repair, or exhaustive business acceptance is claimed. Separate source-test/browser results must not be attributed to this Electron run.

## Harness and reproduction

- [`acceptance.cjs`](acceptance.cjs): public Electron UI only; fresh-profile guard; exact allocations, batch restoration, movement/report and restart assertions; six-minute bound.
- [`observe.py`](observe.py): confined synthetic runtime, external read-only SQLite, explicit business columns and row bounds.
- [`source-identity.py`](source-identity.py): exact immutable exported source and compiled/native fingerprints, before/after.
- [`reconcile.py`](reconcile.py): independently validates the published event records and produces [`summary.json`](summary.json).

Read-only evidence replay:

```sh
cd /home/ubuntu/retail-dec/f24-pr/docs/qa/dec-2026/f24-fifo-electron
sha256sum -c SHA256SUMS
python3 reconcile.py final1
```

For an authorized new UI run, use a new unique `F24_RUN` value; never remove or reuse a previous profile to make it appear fresh. The exact immutable exported/built app and matching identity are prerequisites:

```sh
F24_VERIFIED_SHA=b64e98140c979f0f3e438f0853d0f3f2619e4dbf \
F24_RUN=NEW_UNIQUE_RUN xvfb-run -a -s '-screen 0 1440x1000x24' node acceptance.cjs
python3 reconcile.py NEW_UNIQUE_RUN
```

Only this new QA folder and the separate private FIFO Electron runtime were written by this acceptance task. No product edits, commits, pushes, production secrets, credential dumps, or package/Windows/print claims were made. Private profiles, native databases, raw runtime logs and failure artifacts are not delivered in the QA folder.
