# F-07 — ordinary shop move / restore continuity

The base source `132cacaf` did **not** preserve normal sale continuity after its product-created full SQLite backup was restored into a second fresh synthetic shop profile. Restore itself brought back the two original sales. Two later ordinary cash checkouts displayed “saved” success acknowledgments using the existing numbers `ACC-000001` and `ACC-000002`, while read-only SQLite observations remained at two sales and two sale items. Stock, drawer and sale-completed audit effects nevertheless increased and survived full application process restarts.

This is a synthetic normal upgrade/restore QA finding only. It does not establish the cause, sequence or circumstances of a historical shop incident. A renderer counter observation is not a diagnosis of any historical cause.

## Supported route and isolated conditions

The test used Linux unpackaged Electron 33 through the supplied private working application's unchanged Electron/native dependencies. Application source for the base was copied from `/home/ubuntu/retail-dec/f07-base`, then built in `/home/ubuntu/retail-dec/f07-move-runtime/app-base`. This is not a packaged Windows field test. `source-identity.json` records the full base commit and SHA-256 fingerprints for source files and built artifacts.

All profiles were newly created under `/home/ubuntu/retail-dec/f07-move-runtime`. The accepted run used `base-source-profile-attempt3` and `base-destination-profile-attempt3`. Each profile completed the normal first-run owner-password setup with a randomly generated private password. On later login the ordinary username and password fields were filled. The app's normal trial state was retained; no license or access controls were modified.

The product exposes Settings → Backup → **Full database backup** → **Create full backup now**, with restore buttons for files in that profile's `user-data/backups` directory. It does not expose arbitrary-file selection in that card. Under the expressly permitted migration condition, the actual app-created `.sqlite` file was copied unchanged into the fresh destination profile's backup directory. The SHA-256 before and after that copy was identical: `0e6af33d2174b130f7c7e905984c2b15d77c9095378a8cf95d974d73f9770c22`. The ordinary UI **Restore** button and its confirmation were then used; the product performed the database restore and renderer reload. The database file was never manually replaced.

No direct SQL writes, renderer storage writes, counter resets, database mutations, storage faults, invalid backup content, license manipulation, failure exploitation or bypasses were used. Read-only SQLite observations select only synthetic sale, item, product, stock, drawer, audit and narrowly named counter fields. No authentication rows or whole settings tables are exported. The native print dialog was dismissed normally with Escape after each checkout; this was not a persistence fault.

## Reproduction

1. Build the base source and launch it with a fresh isolated profile. Complete ordinary first-run owner setup.
2. Through the Computers inventory UI create `Synthetic Move Expensive`, barcode `6901234567901`, quantity 2, cost 12000, price 15700, and `Synthetic Move Small`, barcode `6901234567902`, quantity 15, cost 60, price 100.
3. Complete a normal cash sale for one expensive item at 15700, then one small item at 100. Observe success numbers `ACC-000001` and `ACC-000002`.
4. Create a full SQLite backup using the settings UI, close the entire source application process, and launch a second fresh profile. Complete its normal first-run setup.
5. Copy only that unmodified product-created backup into the fresh profile's backup directory, open its Backup settings card, and choose Restore and the ordinary confirmation.
6. Observe both existing sales in Sales history and through the read-only observer. Complete a normal 100 cash checkout for another small item. Record acknowledgment, ledger, stock and drawer; close the whole process.
7. Relaunch the same destination profile, sign in normally, read back history and ledger, and complete a second normal 100 cash checkout. Close and relaunch again, then repeat the read-only readback.

The executed harness is `move.cjs`; it creates fresh named profiles and refuses a silent rerun into an existing profile. Run from the owned runtime with `xvfb-run -a node move.cjs base`. It uses the existing installed Playwright/Electron dependencies and runs UI actions only; `observe.py` opens SQLite with URI `mode=ro` and rejects paths outside the isolated runtime.

## Observed base result

Before backup, SQLite had 2 sales and 2 items totaling 15800, expensive/small stock 1/14, 2 drawer movements totaling 15800, and 2 `sale_completed` audit rows. Both original sales appeared in history. The source renderer's `gx_invoice_counter_sales` value was `2`.

The fresh destination had no sales, products or drawer movements before restore and its renderer counter was absent. After the ordinary restore, both original sales, their two items and the 15800 drawer total were present, with stock 1/14. Its renderer counter was still absent. No test operation reset this value.

The first continuation checkout displayed success with `ACC-000001`, amount 100, and the text stating that the invoice was saved. Its renderer counter read `1`. SQLite remained at the two original sales and items, stock became 1/13, the drawer had 3 movements totaling 15900, and there were 3 sale-completed audit rows. The new drawer/audit sale reference was not among the two committed sale IDs. Closing and reopening the entire process preserved these observations.

The second continuation checkout, after the first restart, displayed success with `ACC-000002`, amount 100, and the same saved-invoice assertion. Its renderer counter read `2`. SQLite still had only the two original sales and items totaling 15800; stock became 1/12, drawer movements became 4 totaling 16000, and sale-completed audit rows became 4. Two drawer/audit sale references had no corresponding committed sale IDs. A second full process restart preserved these values and history still showed only the two original receipts.

All captured SQLite snapshots returned `integrity_check = ok` with no foreign-key violations. Those checks do not prove business-ledger consistency: the compact evidence separately compares sale IDs with drawer and audit references. An execution status of completed means the QA steps finished, not that continuity passed.

## Evidence and limits

`base-evidence.json` contains compact synthetic before/after snapshots, success text, explicit renderer read observations, profile launch/process-close events, backup filename/hash and UI history rows. The four adjacent `base-*.png` images show both continuation success screens and both restarted sales-history views. No database files, raw backups, authentication data, console traces or private login screenshots are included in this evidence directory.

Two earlier harness-only attempts are retained privately in the runtime, not exported as findings: the initial read-only observer used a nonexistent `createdAt` ordering column on the audit/stock schema; another attempt omitted the required ordinary username at restart. Both were corrected without changing their database contents, and the complete accepted run used entirely new profiles. The ordinary restore/continuation result was repeated in the completed run, not inferred from those harness stops.

At the original baseline closeout, candidate coverage was pending because the READY marker was absent. Candidate-only coverage was subsequently completed on 2026-12-02 after READY, using exact candidate commit `c633427a45970c1e53ab4eab83961d2b6bc85c50`. The baseline evidence above remains unchanged. The observed candidate result and its narrower limits are below.

The core evidence is [the compact base JSON](base-evidence.json), with [the first post-restore success acknowledgment](base-continuation-sale-1.png), [history after the first restart](base-after-restart-1-history.png), [the second success acknowledgment](base-continuation-sale-2.png) and [history after the second restart](base-after-restart-2-history.png). Raw traces, backups, database files and passwords remain excluded from delivery.

## Candidate result — normal restore continuity passed

The candidate was exported with `git archive` from exact commit `c633427a45970c1e53ab4eab83961d2b6bc85c50` and built independently under the private move runtime in `app-c633427a`. The five production source fingerprints in the READY marker matched both the working source and private build copy. The private candidate build did not reuse the desktop or browser agent's output. [Candidate source/build identity](candidate-source-identity.json) records source, renderer/main/preload artifact hashes and the real Electron executable hash. Captured launches record that executable, candidate app path, isolated user-data path and local built renderer URL. The preinstalled npm `.bin/vite` shim was broken; the equivalent `node node_modules/vite/bin/vite.js build --mode electron` command succeeded without source or dependency edits.

The accepted candidate run used entirely new `candidate-source-profile-attempt4` and `candidate-destination-profile-attempt4` profiles. It repeated the baseline workflow: ordinary owner setup, two source sales of 15700 and 100 in the baseline app, product-created full SQLite backup, unchanged copy into the fresh candidate profile's backup directory, ordinary Restore and confirmation, ordinary authentication, then two further 100 cash sales separated by full application process restarts. This is a newly product-created backup from the same baseline source and same synthetic scenario, not a fabricated database or the original baseline run's private backup.

The copied backup `manual_2026-12-02T17-04-17-034Z.sqlite` had SHA-256 `2a1f365d8060a1d3bae151861944c9ffae56bd873ea99fbcca2a47be36c079fe` in both source and destination. No manual database replacement, data/counter writes, forced failures, activation bypass, production data or historical-incident reconstruction was used.

| Observation | Restored, before checkout | First continuation, after restart | Second continuation, after restart |
| --- | ---: | ---: | ---: |
| Latest saved receipt | ACC-000002 | ACC-000003 | ACC-000004 |
| Sales / sale items | 2 / 2 | 3 / 3 | 4 / 4 |
| Receipt total / cash drawer balance | 15800 / 15800 | 15900 / 15900 | 16000 / 16000 |
| Expensive / small stock | 1 / 14 | 1 / 13 | 1 / 12 |
| Sale stock movements / drawer deposits / sale-completed audits | 2 / 2 / 2 | 3 / 3 / 3 | 4 / 4 / 4 |
| Unmatched item, stock, drawer or audit sale references | 0 | 0 | 0 |

Both continuation success screens acknowledged the new numbers `ACC-000003` and `ACC-000004`, and the normal Sales history showed every receipt after each restart. Read-only snapshots matched exactly between each live checkout, whole-process close and relaunch. Every sale's item amount, cash deposit, stock quantity change and sale-completed audit reference reconciled; product quantities also matched the complete stock movement chain. All captured candidate SQLite integrity checks were `ok`, with no foreign-key violations. The restored original ledger matched the source ledger.

The [candidate compact UI/ledger evidence](candidate-evidence.json) and [deterministic reconciliation](candidate-reconciliation.json) contain the actual observations and checks. Screenshots show [receipt #3 success](candidate-continuation-sale-1.png), [history after the first restart](candidate-after-restart-1-history.png), [receipt #4 success](candidate-continuation-sale-2.png), and [history after the second restart](candidate-after-restart-2-history.png). Only synthetic evidence is delivered; databases, raw backups, passwords, login screenshots, failure screenshots and logs stay private.

A first candidate harness attempt stopped after source backup creation because the backup-success locator matched both a toast and its accessibility announcement. It had not launched the restore destination. The private harness was changed only to disambiguate that read-only wait, add launch provenance observations and use new attempt4 profiles; the UI workflow and read-only observer remained otherwise identical. `move.cjs`, `observe.py`, `source-identity.json` and all `base-*` artifacts were preserved byte-for-byte.

This is a successful finite synthetic Linux unpackaged Electron 33 move/restore usability test, not a packaged Windows field test or a proof of global transaction atomicity. It does not test concurrent checkouts, storage failures, forced save failures or other recovery paths, and it does not establish any historical incident's cause. Receipt, FIFO stock, audit and wallet writes may still be separate transactions; normal-path reconciliation here must not be read as crash-atomicity coverage.
