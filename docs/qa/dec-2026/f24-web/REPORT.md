# F-24 — compiled WEB inventory KPI business acceptance

**Result:** the final candidate passes the exercised public-UI business workflows. Two achievable UI cases are red → green: an active zero-cost FIFO batch with a nonzero catalogue fallback, and premature unit-average rounding. The original claim of paid inventory displaying zero and an unsolicited 50,000 loss **was not reproduced** in these isolated shops. Do not substitute these findings for proof of that original incident.

## Exact revisions and build provenance

| Role | Repository | Exact compiled source SHA |
|---|---|---|
| BEFORE | `/home/ubuntu/retail-dec/f19-pr` | `e90d40aba72b4655ef2a911e4cdbb7910d1f2fc3` |
| AFTER | `/home/ubuntu/retail-dec/f24-pr` | `aa49a3ae8b43c6468032193c4e916aff11576b9c` |

Production Vite compilation used `vite build --mode web --outDir /home/ubuntu/retail-dec/f24-web-runtime/{before,after}/www --emptyOutDir`. This is compiled WEB, not Vite dev, E2E mode, Electron, or a component mock. The local HTTP server serves these output files with SPA fallback. Generated service-worker precache was not built, and browser service workers were blocked to exclude cache contamination; ordinary application code was not changed. App trial mode is the normal fresh-browser first-run state, not a seeded demo-shop entry point.

Each revision has source-file SHA-256 and complete compiled-file SHA-256 manifests, build/run logs, and a post-run source verification log. In addition, 59 BEFORE and 63 AFTER JavaScript responses actually loaded in Chromium were hashed and matched byte-for-byte to the compiled output. Tracked source inputs remained unchanged. The earlier `5cdd110…` build was intermediate only and is **not** this AFTER result.

## Test isolation and method

Test date: 2 December 2026, Cairo timezone. Three fresh browser contexts per revision; all external requests were blocked (only Google Fonts requests attempted). No real account, shop, server, payment network, or production customer data was accessed.

Every account and business write was performed through the ordinary public UI: first-run owner password setup, supplier creation, a synthetic 200,000 drawer deposit, accessory inventory forms, linked purchase invoices with full payment, and the Damaged Items form. Passwords were random per context and deliberately excluded from evidence. No imported backups, seeded users, SQL, localStorage writes by the harness, application repository function calls, or business-data injection were used. `page.evaluate` is read-only evidence extraction. Passive Chromium CDP DOMStorage events observe actual application writes without modifying the application.

The final run has no page errors. The independent validator passes all expected AFTER values, expected BEFORE failures, paid journal references, writeoff links and stock movements, and loaded-asset hashes. The harness exit code indicates completed workflows; `verify-evidence.cjs` is the numerical/business acceptance check, including intentional BEFORE red results.

## Concrete displayed results

Amounts are EGP. Numeric values below come from the displayed report cards, not merely from repository calculations. PNG, body-text, and read-only persisted-state JSON evidence accompany each observation.

| Public-UI state | Independent expected value | BEFORE displayed | AFTER displayed |
|---|---:|---:|---:|
| Fresh inventory, after reload | 0 | 0 | 0 |
| Fresh damaged losses / count | 0 / 0 records | 0 / 0 | 0 / 0 |
| Paid stock: 4 × 25,000 | 100,000 | 100,000 | 100,000 |
| After linked writeoff of 2 × 25,000: remaining 2 × 25,000 | 50,000 inventory | 50,000 | 50,000 |
| Free FIFO stock: 5 × 0, catalogue fallback 888 | 0 | **4,440** | **0** |
| Add missing-batch stock: 2 × fallback 250; free stock still zero | 500 | **4,940** | **500** |
| Mixed FIFO: 2 × 100 + 1 × 200, plus another item 2 × 50 | 500 | **499.99** | **500** |

Zero/missing and mixed-cost results survived reload. The paid-stock result was already correct on BEFORE; it is a non-regression business proof, not a red → green reproduction of the originally reported zero-inventory claim.

### Paid receipt and genuine 50,000 writeoff

1. Create `كابل اختبار مدفوع` with opening quantity 0, catalogue cost 25,000 and sale price 30,000. A linked purchase invoice receives 4 units at 25,000. The invoice is `paid`, total/paid 100,000, remaining 0. An actual application treasury transaction of subtype `purchase_payment`, amount 100,000, references that invoice after the synthetic drawer deposit.
2. Confirm inventory quantity 4, report inventory 100,000, and damaged losses/count 0.
3. In **Damaged Items → Add**, select that actual stock product; the UI fills cost 25,000. Enter quantity 2, date **2026-11-15**, and an explicit synthetic-test reason. The form displays 50,000 before Save. The normal save creates exactly one linked writeoff with `quantity=2`, `costPrice=25000`, `totalLoss=50000`, and the real UI-created product ID.
4. Stock changes **4 → 2**. The stock movement records `previousQuantity=4`, `quantityChange=-2`, `newQuantity=2`. Inventory unit cost remains 25,000; the displayed inventory value decreases **100,000 → 50,000**.
5. Today and This Month exclude the November writeoff and show loss **0**. This Year and All include it and show loss **50,000**. Inventory stays **50,000** throughout period changes. Reload retains the exact writeoff record, stock quantity, and year loss.

This 50,000 is a genuine persisted **synthetic business document created by the public UI**, not an unsolicited phantom amount, not an injected fixture, and not a record to remove or classify as demo based on its amount. No historical records were deleted.

**Stock/FIFO caveat:** damaged entry updates on-hand quantity and the stock movement but leaves the purchase batch `remainingQty=4` on both revisions. The report values actual on-hand quantity 2 using the available cost distribution. These runs prove linked on-hand stock and report valuation, **not** FIFO batch depletion by damaged-item entry. No production source change was made to that behavior.

### Achievable zero-cost versus missing-batch diagnostic

No separate injected edge fixture was needed:

- **Active zero-cost FIFO:** create an accessory with opening quantity 0 and catalogue cost **888**. Receive **5 units at zero** in a linked purchase-invoice line. The invoice UI requires a positive total, so include a separate **unlinked 1 EGP service line** and pay the 1 EGP invoice. That service creates no stock. The persisted active batch has `remainingQty=5`, `costPrice=0`; the catalogue still has cost 888. BEFORE incorrectly falls back to 888 and shows 4,440; AFTER correctly uses the legitimate zero batch cost and shows 0.
- **Missing batch:** create another accessory with opening quantity 0 and cost **250**, then use public **Edit quantity → 2**. This ordinary manual quantity-edit path does not create a FIFO batch; evidence confirms no batch exists for its product ID. Its fallback contribution must be 2 × 250 = 500. AFTER correctly shows total 500 while preserving the free batch at zero. BEFORE shows 4,940 because it also incorrectly values the free stock. This missing-batch state is a manual opening-stock edit, **not** a purchase receipt; that distinction is intentional and documented.

### Mixed-cost monetary precision

In a separate fresh shop, create one item at quantity 0, then receive 2 units at 100 and 1 unit at 200. Receive another item, 2 units at 50. Pay the linked 500 invoice through the normal UI. The exact inventory cost is **400 + 100 = 500**. BEFORE rounds the first item's weighted unit cost to 133.33 and multiplies by 3, yielding **499.99** total. AFTER values the available stock in cents and displays **500**. Both screenshots and reload observations preserve that difference.

## No demo writes / retention evidence

Before any business setup, startup/reload/report navigation leaves all 30 monitored business stores empty. The damaged screen explicitly displays zero registered records. Passive CDP audit observes **46 business-store events per revision**, no storage clears or removals, and no unexpected inventory, FIFO, damaged, sales, return, expense, maintenance, installment, repair, or customer records. Every nonempty monitored inventory/batch record matches the explicitly created synthetic products; the only damaged record is the deliberately saved linked 50,000 writeoff. The sale store stays empty. Expected supplier, funding, payment, purchase and stock-movement writes are retained.

This is observed ordinary-flow behavior on the tested browser shops, not a universal assertion about every demo route, every browser API, or every historical customer database. The exact retained writeoff is compared before/after report reload. Amount alone is never used as a provenance heuristic.

## Evidence map

- `verified-summary.json`: compact independent acceptance result and decisive values.
- `before/evidence/results.json`, `after/evidence/results.json`: run observations, compiled response hashes, passive storage audit.
- `*/evidence/core-paid-writeoff-paid-purchase-invoice.*`: fully paid receipt and persisted treasury movement.
- `*/evidence/core-paid-writeoff-paid-stock-kpi.*`: actual displayed 100,000 inventory and zero loss.
- `*/evidence/core-paid-writeoff-public-ui-before-save.png`: real linked Damaged Items form before save.
- `*/evidence/core-paid-writeoff-genuine-writeoff-created.*`: saved stock-linked 50,000, quantity and stock movement.
- `*/evidence/core-paid-writeoff-period-{today,month,year,all}.*`, `core-paid-writeoff-reload-retains-real-50000.*`: period and reload retention.
- `*/evidence/zero-versus-missing-active-zero-batch-kpi.*`, `zero-versus-missing-missing-fallback-plus-zero.*`: zero versus absent-batch contrast.
- `*/evidence/mixed-fifo-precision-mixed-value-kpi.*`, `mixed-fifo-precision-mixed-value-reload.*`: 499.99 versus 500.

All packaged evidence is synthetic and excludes credentials, auth stores, session tokens and login traces. Development selector/timing attempts and the intermediate build remain outside this public-safe final evidence directory.

## Reproduce

Run from the existing sandbox with its installed project dependencies and `/usr/bin/chromium`. The helper refuses a mismatched SHA or modified tracked build inputs. Builds write only to the owned runtime tree. Archive previous runtime evidence before rerunning if it must be retained.

```bash
QA=/home/ubuntu/retail-dec/f24-pr/docs/qa/dec-2026/f24-web
bash "$QA/build-web.sh" before /home/ubuntu/retail-dec/f19-pr e90d40aba72b4655ef2a911e4cdbb7910d1f2fc3
bash "$QA/build-web.sh" after /home/ubuntu/retail-dec/f24-pr aa49a3ae8b43c6468032193c4e916aff11576b9c
node "$QA/business-ui.cjs" before 5044
node "$QA/business-ui.cjs" after 5045
node "$QA/verify-evidence.cjs"
```

The finite harness starts/stops its local static server and Chromium. No services were left running. No product source, existing E2E files or Playwright configuration was modified by this work. No commits, pushes, or next-wave work were performed.
