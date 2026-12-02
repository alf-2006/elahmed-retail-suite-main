# F24 Electron finding — linked writeoff does not consume FIFO

**RED for stock/FIFO consistency on final candidate `aa49a3ae8b43c6468032193c4e916aff11576b9c`.** This is an actual ordinary-UI business failure, not a test-only or injected failure. The identical issue was independently demonstrated on invariant BEFORE `3ba95a1` / `e90d40a`; it is pre-existing, not attributed to the F24 reporting change.

## Reproduction

In a new store, perform genuine first-run owner setup and login. On `/computers`, add “Synthetic F24 Paid Computer,” quantity **2**, cost **25,000**, selling price **30,000**. Its automatically created opening FIFO batch has quantity/remaining **2**, cost **25,000**. `/reports` correctly shows inventory **50,000** and writeoff loss **0**.

On `/damaged`, use **إضافة هالك**, select that real inventory product from the product dropdown, set quantity **2**, retain auto-filled unit cost **25,000**, enter date **2026-12-01**, and document the reason. The actual modal shows loss **50,000** and states that inventory will be deducted. Submit using the ordinary **إضافة الهالك** button.

Candidate native SQLite readback:

| Authoritative record | Persisted result |
|---|---|
| `damaged_items.id` | `cbf5388e-ff83-4945-af1d-8d09c530a68d` |
| `damaged_items.productId` | `ac3e8426-0615-4a25-81d2-eac5f120aaa7` |
| Damage quantity / unit cost / `estimatedLoss` | **2 / 25,000 / 50,000** |
| `products.quantity` | **0**, from 2 |
| One matching `stock_movements` row | `manual_adjustment`, **−2**, previous **2**, new **0** |
| Stock movement `referenceId` | `null`; association demonstrated by matching product, reason and quantities, not an invented damage-ID link |
| FIFO batch ID | `4613ceec-50c6-4042-bb55-1ccb11ca5947` |
| `product_batches.remainingQty` | **2**, unchanged |
| Remaining FIFO cost value | **50,000**, despite on-hand stock 0 |

Closing the entire Electron process and starting a new process against the same store leaves all these selected records identical. Report inventory is **0** because actual product quantity is zero; writeoff KPI is **50,000** for **الكل** and **0** for **اليوم**. Those correct report cards do **not** establish correct FIFO depletion. No subsequent sale/COGS consequence was tested; the proven impact is durable stock-versus-FIFO disagreement and a stale 50,000 batch balance.

## Source path

The unchanged source chain in final candidate is:

- `src/pages/DamagedItemsPage.tsx:224–234`: plans the negative stock movement, calls `updateProductQuantity`, saves the movement and adds the damage row; no batch allocation/depletion is performed.
- `src/repositories/productRepository.ts:342–374`: routes the computer quantity update to `updateComputer`.
- `src/data/computersData.ts:232–238`: updates the product row only.

`git diff 3ba95a1 aa49a3a --` these three files is empty. This makes it a **confirmed existing issue still present in the candidate**, not a candidate regression or a historical-only assumption. No production fix or data repair was made by this desktop acceptance task.

## Evidence

[Independent compact reconciliation](summary.json), [candidate selected read-only SQLite/UI events](after-run2-reconciliation.json), [BEFORE equivalent events](before-run2-reconciliation.json), [genuine linked form](after-run2-linked-writeoff-form-50000.png), [restarted writeoff table](after-run2-after-restart-writeoff-table.png), [candidate exact source/build identity](after-source-identity.json).
