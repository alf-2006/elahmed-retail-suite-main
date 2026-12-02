# F24 FIFO Electron — finding disposition

**AFTER `b64e98140c979f0f3e438f0853d0f3f2619e4dbf`: no new red findings in the bounded native Electron acceptance.** The genuine fresh-owner create/edit/delete flow and three full-process restart reconciliations passed. [Independent summary](summary.json) and [full synthetic observations](final1-reconciliation.json) retain the exact IDs and values.

## Earlier red, preserved for reference

The existing [`../f24-electron/FINDINGS.md`](../f24-electron/FINDINGS.md) documented a real stock-linked writeoff that set product quantity to 0 and recorded loss 50,000, but left its FIFO lot at remaining quantity 2/value 50,000. A zero inventory report card did not prove batch correctness. That earlier evidence was not altered or rerun here; its original checksums verified successfully.

## New exact observed effects

Product `7af563eb-d337-4160-83d3-da2cfba66fa3` began at quantity 2/cost 25,000 with original batch `197bf000-090f-4690-8193-da17c1a93bcb` remaining 2. Ordinary UI created stock-linked damage `d75a8fd2-3256-465d-8968-150eb3b1a685`, quantity 2/loss 50,000. Read-only SQLite showed **product 0, that batch remaining 0, a −2 movement (2→0), and persisted allocation of exactly 2 units from that same batch at cost 25,000**. Report inventory/loss was 0/50,000. This directly checks the prior red condition rather than inferring correctness from reports.

After a genuine whole-process restart, the UI edited damage quantity to 1. Product and same batch became 1, loss became 25,000, allocation retained one unit of the original batch, and a +1 movement (0→1) referenced the same damage ID. Report inventory/loss was 25,000/25,000.

After another full restart, ordinary UI deletion and its confirmation removed the damage row, restored product quantity 2 and the **exact original batch** remaining 2/value 50,000, and recorded +1 (1→2) against the same damage ID. Report inventory/loss was 50,000/0. No replacement lot was created. The final state survived a third full restart. All allowlisted rows, allocations, timestamps and integrity observations were equal around each process restart; opening-versus-restored batch comparison excluded only the expected mutable `updatedAt` field.

## Limits that remain explicit

This is one original paid-cost FIFO lot, genuine Linux **unpackaged** Electron/native SQLite, not Windows/package/physical print certification. Mixed-cost multiple lots, relinking/unlinking, concurrency, failure/crash recovery, legacy documents and historical drift repair were not exercised. No historical batch fix, auth/security/licensing manipulation, secret read, DB write, or production change was attempted. Broader acceptance must retain those limits; a passing fresh flow is not a retrospective repair claim.
