# F-07 — restored-store 15,700-value acceptance

**Result: baseline fails; candidate `c633427a45970c1e53ab4eab83961d2b6bc85c50` passes this bounded financial acceptance.** Both completed runs used actual Linux Electron 33.4.11, built file-based renderer code, genuine first-run administrator setup, ordinary synthetic UI, and read-only selected ledger observations. No faults, storage/SQL writes, counter resets, authentication bypasses, or edited backups were injected.

## Fixture and results

In each independent run, the **baseline source** made two cash sales of **100** (`ACC-000001`, `ACC-000002`). The official full-backup UI created the database backup; an ordinary byte-identical file copy transferred it to a fresh destination profile; the official restore UI restored it. The destination was baseline for the baseline run and the exact candidate for the candidate run. These are separate synthetic backups, not one shared profile or database.

The first destination sale was one expensive product at **15,700**. Its stock began at 2; the small product began at 15 and was at 13 after the two source sales. Each destination sale was checked live, after closing the entire Electron process, and after reopening. A following 100 sale was checked the same way.

| Observation | Baseline `132cacaf` | Candidate `c633427a` |
|---|---:|---:|
| Restored sales / saved value / cash | 2 / 200 / 200 | 2 / 200 / 200 |
| Restored renderer sales counter | absent | absent |
| First destination success receipt | **ACC-000001 / 15,700** | **ACC-000003 / 15,700** |
| Counter after first destination sale | 1 | 3 |
| Saved sales after first destination sale | **2 / 200** | **3 / 15,900** |
| Cash after first destination sale | 15,900 | 15,900 |
| Expensive stock after first sale | 1 | 1 |
| Following success receipt | **ACC-000002 / 100** | **ACC-000004 / 100** |
| Final saved sales / value | **2 / 200** | **4 / 16,000** |
| Final cash / cash minus saved sales | **16,000 / 15,800** | **16,000 / 0** |
| Final expensive / small stock | 1 / 12 | 1 / 12 |

All selected ledger values were identical across live → fully closed → reopened observations for each destination sale in both runs. UI sales history agreed with the persisted sale rows, not the baseline's misleading success receipt. Every read-only integrity check returned `ok`, with no reported foreign-key violations; those checks do not establish business-level reconciliation.

**Baseline's missing 15,700 sale is directly observed, not inferred from a later restart.** The success UI confirmed `ACC-000001` for 15,700, but the only stored `ACC-000001` remained the original 100 row, ID `9186f584-e1b6-4a33-a20b-a62d987525c7`. The new 15,700 cash deposit, expensive-stock decrement 2 → 1, and `sale_completed` audit referenced `f62dd9e9-59ce-46f7-8b8e-c9afb0452dff`, which had no sale or sale-item row. The two original rows were not overwritten. The following baseline 100 sale repeated the same mismatch with `ACC-000002`.

**Candidate's 15,700 sale persisted correctly** as `ACC-000003`, ID `abef8744-efe7-46d8-a82f-c1be61b14d62`, with one matching sale item, cash deposit, stock movement, and audit reference. The next 100 sale persisted as `ACC-000004`, ID `5658bb26-eaba-4283-accf-8abeb9561f19`. Neither candidate destination sale left an unmatched cash reference.

## Build identity and execution caveat

Read-only built-code snapshots contained only `dist`, `dist-electron`, and `package.json`, with existing native dependencies reused through a symlink. No application source was modified or rebuilt here. All 120 baseline artifacts and all 132 candidate artifacts in the supplying runtime's recorded manifests matched the private copies. Runtime `appPath`, renderer file URL, distinct profile path, and new process identity were observed at launch.

| Build | Original compiled `main.js` modification time (UTC) | SHA-256 |
|---|---|---|
| Baseline `132cacaf9798341b5632b40df75e19ac4903e0f0` | 2026-12-02 16:51:56.661167 | `b03ab016b37f7f1479db873e18fe9b2829037164f5b6e039842348cc71e8326b` |
| Candidate `c633427a45970c1e53ab4eab83961d2b6bc85c50` (`app-c633427a`) | 2026-12-02 17:02:59.790698 | `aa0b4054430cad9c27432dca7d7e20667e0fc0cea48745758f420b9508801852` |

Baseline completed 17:04:25–17:04:52 UTC; candidate completed 17:05:23–17:05:48 UTC, 2 December 2026. One initial candidate-labeled attempt failed at its **baseline source** renderer mount, before setup or any sale, with `page.waitForFunction: Timeout 20000ms exceeded.` Its candidate destination had not launched. The cause is unknown; simultaneous starting of the baseline run is timing context, not proven causation. One sequential retry, with unchanged code/harness and entirely new profiles, completed. Only that failed attempt's own orphaned Xvfb was stopped.

This demonstrates a **synthetic first-destination 15,700 value missing from sales** on baseline, corrected for this scenario on candidate. It does **not** establish the unknown historical first receipt, reproduce or attribute the reported duplicated **7**, recover historical data, certify a packaged Windows build, or prove general production readiness.

## Evidence and reproducibility

`results.json` contains public-safe synthetic IDs, receipts, counter readings, transaction references, stock movements, compact snapshot reconciliations, and close/reopen equality checks. It contains no raw database, profile, password, trace, or real customer data. `value.cjs` and `observe.py` adapt the accepted move harness and observer. Random setup passwords exist only in process memory. The observer opens SQLite with `mode=ro`; renderer evaluation only reads its counter and runtime metadata. Escape dismisses the print UI only on this run's own display; it does not cancel the sale.

The private built snapshots already exist at `/home/ubuntu/retail-dec/f07-value-runtime/app-base` and `app-candidate`. To rerun **sequentially**, with a fresh run tag and a free private display:

```bash
set -eu
ROOT=/home/ubuntu/retail-dec/f07-value-runtime
DOC=/home/ubuntu/retail-dec/f07-pr/docs/qa/dec-2026/f07-value
# Never reuse/reset an existing profile or kill another run's display.
test ! -e /tmp/.X107-lock
cp "$DOC/value.cjs" "$DOC/observe.py" "$ROOT/"
cd "$ROOT"
RUN="repeat-$(date -u +%Y%m%dT%H%M%SZ)"
F07_VALUE_RUN="$RUN" xvfb-run --server-num=107 \
  --server-args='-screen 0 1280x1024x24 -nolisten tcp' node value.cjs base
F07_VALUE_RUN="$RUN" xvfb-run --server-num=107 \
  --server-args='-screen 0 1280x1024x24 -nolisten tcp' node value.cjs candidate
```

For a clean reconstruction, create `ROOT/app-base` from the supplying `f07-move-runtime/app-base`, and `ROOT/app-candidate` from `f07-move-runtime/app-c633427a`, copying **only** those three built paths, preserving timestamps, and making copied files read-only. Symlink each `node_modules` to the installed `/home/ubuntu/retail-dec/desktop-work/app/node_modules`. Verify the published compiled hashes before running; do not copy any source/destination profile or backup from another acceptance. The harness refuses existing profile names and bounds each complete run at five minutes; individual launch, setup, and UI waits are bounded. Its private selected evidence stays under `ROOT`, never under this public QA folder.

Public changes are confined to this folder. No commits or pushes were made, and no other agent's runtime, profile, document, or branch was changed.
