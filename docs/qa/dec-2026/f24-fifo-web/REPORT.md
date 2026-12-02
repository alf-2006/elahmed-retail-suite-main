# F-24 — final compiled WEB FIFO acceptance

**Result: PASS for the exercised public-UI lifecycle.** A fresh ordinary owner creates a fully paid stock receipt, saves an official stock-linked writeoff of two units, reduces it to one unit using ordinary Edit, and deletes the same document using the confirmation dialog. Both on-hand stock and the **same original purchase lot** follow **4 → 2 → 3 → 4**. Document allocations, stock-movement references, displayed reports, reloads, and authenticated new-tab reopening agree.

This is AFTER-only acceptance on the coordinator's fixed source. The existing `../f24-web` red evidence was not overwritten, amended, or reclassified. Its entire recorded manifest verifies unchanged; see `original-evidence-verification.log`.

## Exact compiled source and browser fingerprint

- Coordinator handoff and compiled source SHA: **`b64e98140c979f0f3e438f0853d0f3f2619e4dbf`**.
- Production compilation: `vite build --mode web`, output under the separate private runtime `/home/ubuntu/retail-dec/f24-fifo-web-runtime/after/www`.
- This was the compiled WEB application, served locally with SPA fallback, not Vite dev, E2E mode, Electron, a component fixture, or an injected test service.
- **64 JavaScript responses actually loaded by Chromium** were SHA-256 hashed and compared byte-for-byte with the compiled output. The response map is in `after/evidence/results.json` and the independent validation passes.
- Main loaded bundle: `/assets/index-CVUfu4a1.js`, SHA-256 **`35cde01099c0e62e72b26b01baebde925031ac5bccc4e4e1ac3c3b58597ccd93`**.
- Loaded damaged-items bundle: `/assets/DamagedItemsPage-BGJGAuIo.js`, SHA-256 **`4f6c08458d9a4acad1eed7adc9a308dd0641f053e88a92264a806889df59f1a2`**.

Source-file and compiled-file manifests, build log, and source verification both after build and after acceptance are packaged in `after/`. Tracked build inputs remained unchanged. Service workers were blocked to avoid stale-cache substitution; a generated production precache was not exercised.

## Business result

Amounts are EGP. Each valuation is independently calculable at the original receipt cost of 25,000 per unit. Report observations use the ordinary **All** period.

| Public-UI stage | On-hand | Original FIFO lot remaining | Linked document quantity / loss | Displayed inventory / damaged loss |
|---|---:|---:|---:|---:|
| Fresh owner, before business setup | 0 | No lots | No documents / 0 | 0 / 0 |
| Fully paid linked receipt: 4 × 25,000 | 4 | 4 of 4 | No document / 0 | 100,000 / 0 |
| Official linked writeoff saved | 2 | 2 of 4 | 2 / 50,000 | 50,000 / 50,000 |
| Ordinary Edit: quantity 2 → 1 | 3 | 3 of 4 | 1 / 25,000 | 75,000 / 25,000 |
| Ordinary confirmed Delete | 4 | 4 of 4 | No document / 0 | 100,000 / 0 |

The stock receipt is a normal mobile-accessory cable product created with **zero opening quantity**. A normal linked purchase invoice receives four units at 25,000. The invoice is `paid`, paid amount 100,000, remaining zero, with an actual application treasury movement of subtype `purchase_payment`, amount 100,000, referencing that invoice. A clearly synthetic drawer deposit supplies the local test funds; no payment network is contacted.

The Damaged Items form explicitly selects the UI-created stock product. Automatic unit cost is 25,000, entered quantity is two, and the pre-save form displays 50,000. The saved document retains that product ID and records a versioned stock effect allocating two units from the **actual receipt batch ID** at cost 25,000, with `unbatchedQuantity=0`.

Ordinary Edit preserves the document ID and product ID, changes quantity to one, restores one unit to the exact original lot, and reduces that lot's recorded allocation from two units to one. Ordinary Delete then restores the remaining allocated unit to that same lot and removes the document. There is still exactly one original purchase batch; its original quantity four and unit cost 25,000 are preserved. No replacement, backfilled, or synthetic lot is created.

The linked stock-movement triples `(previousQuantity, quantityChange, newQuantity)` are exactly:

```text
writeoff: (4, -2, 2)
edit:     (2, +1, 3)
delete:   (3, +1, 4)
```

All three movements reference the same damaged document ID. The original paid invoice and single linked purchase-payment movement remain present after edit and delete.

## Reload and new-tab verification

After each saved writeoff, edit, and delete, page reload preserves the stock, lot, and document state. Each phase is then reopened in a new tab and the prior tab is closed. The application intentionally scopes authentication per tab: every new tab displays the normal login form and session-scope notice. The harness signs in through that ordinary form with the same fresh owner's ephemeral in-memory credential, then opens Damaged Items again. **No session copying, privilege injection, storage writes, or authentication bypass is used.**

The same document and lot states survive those authenticated reopenings. The final report after reopening displays inventory 100,000 and damaged loss zero. There were **no uncaught page errors**.

## Isolation and public-safe evidence

The fresh first-run owner flow is the application's ordinary browser setup, not a seeded shop. Before business setup, the monitored business stores are empty after initial authentication and reload. Setup, supplier, synthetic funds, product, paid invoice, writeoff, edit, and delete are performed entirely through visible public forms and buttons.

Browser evaluation only reads business stores. Persisted evidence contains small, explicit business projections: record counts, the test product, purchase lot, document/allocation, linked payment, and movements. Passive CDP events record business-key counts for the original setup tab; this audit is supplemental and is **not** claimed to cover every later tab. No raw database, browser profile, auth store, password, token, storage-state export, or trace is packaged. No real customer data, account, or real payment is accessed. External requests are blocked; only Google Fonts requests were attempted. Unrelated sales, returns, expenses, other revenue, maintenance, installments, repairs, and customer stores remain empty.

Two harness preparation attempts remain only in the separate private runtime: one initially expected cross-tab authentication and stopped at the correct login screen; another successful run had an early stock screenshot caught during lazy-route loading. The final packaged run explicitly signs in per tab and waits for the actual stock row before capture. Neither preparation issue was treated as a FIFO defect or repaired by changing application data.

## Evidence map

`verified-summary.json` is the compact independent acceptance result. `verification.log` records the validator PASS. The nine PNGs are real browser screenshots of key states, accompanied by page text and compact business JSON; other JSON checkpoints avoid unnecessary repeated screenshots.

| Evidence stem under `after/evidence/` | Proof |
|---|---|
| `01-fresh-clean-report` | Fresh report inventory and loss both zero |
| `02-fully-paid-linked-invoice` | Paid invoice and linked payment, actual product and lot IDs |
| `03-received-stock-and-fifo-four` | Visible stock row quantity four; JSON confirms original lot remaining four |
| `05-official-linked-form-before-save` | Explicit stock selection, quantity two, automatic cost 25,000, total 50,000 |
| `06-writeoff-stock-and-fifo-two` | Saved document, stock and FIFO both two, exact allocation and linked movement |
| `07-writeoff-reload-retained`, `09-writeoff-new-tab-retained` | Same writeoff/lot survives reload and authenticated new tab |
| `08-writeoff-report-after-reload` | Displayed inventory 50,000 and loss 50,000 |
| `10-edit-restores-original-lot-to-three` | Same document reduced to quantity one, exact lot restored to three |
| `11-edit-reload-retained`, `13-edit-new-tab-retained` | Edited state persists after reload and authenticated reopening |
| `12-edit-report` | Displayed inventory 75,000 and loss 25,000 |
| `14-delete-restores-original-lot-to-four` | Deleted document, exact original lot restored to four |
| `15-delete-reload-retained`, `16-delete-new-tab-retained` | Deletion and restoration persist after reload and authenticated reopening |
| `17-final-report-after-reopen` | Inventory 100,000, loss zero; complete referenced movement history |

FIFO allocations are proven by the compact read-only persisted business projections; the stock and damaged-item screenshots are not misrepresented as an exposed allocation UI.

## Reproduce in the existing sandbox

Reuse the installed project Playwright/Vite dependencies and system Chromium; no dependency install is needed. Archive an existing owned runtime run before rerunning.

```bash
QA=/home/ubuntu/retail-dec/f24-pr/docs/qa/dec-2026/f24-fifo-web
bash "$QA/build-web.sh" after /home/ubuntu/retail-dec/f24-pr b64e98140c979f0f3e438f0853d0f3f2619e4dbf
node "$QA/business-ui.cjs" 5054
node "$QA/verify-evidence.cjs"
```

## Scope and limits

This proves the requested single-lot normal WEB lifecycle on synthetic isolated business records, including reload and authenticated new-tab reopening. It does not claim Electron coverage, restart of the whole browser process, concurrent-writer/crash safety, recovery from storage faults, legacy-document backfill, or every inventory type. Mixed-cost lots were optional and not added; there is no invented mixed-cost acceptance claim. The original reported production incident is not reproduced by inventing customer history.

No product-source edit, commit, push, deployment, historical-data deletion, or security bypass was performed. The finite local server and browser are closed after the run.
