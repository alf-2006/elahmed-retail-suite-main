# F-19 historical BEFORE — cash tender

The historical public web POS accepted the exact manually typed tenders and displayed huge change without a warning. It saved one cash sale in each fresh synthetic shop. **It did not persist a huge drawer debit or credit:** after closing the tab, reopening and logging in through the public UI, the drawer contained one sale collection for only the amount due.

Observed on 2 December 2026, 17:14:45–17:15:05 UTC. This is historical BEFORE evidence only, not an AFTER result or approval of a future accounting fix.

## Observed cases

- **Due 150; tender `999999999`:** input retained the exact nine digits, confirmation was enabled, and payment/success panels displayed change **999,999,849.00 EGP**. Reopened sales showed one invoice **ACC-000008**, cash, **150.00 EGP**. Reopened drawer showed **150 EGP** balance and **one** “تحصيل بيع / Sale ACC-000008” entry of **+150 EGP**. Product stock changed **2 → 1**; active batch remaining changed **2 → 1**.
- **Due 180; tender `999999999`:** exact input accepted, confirmation enabled, displayed change **999,999,819.00 EGP**. Reopened sales showed one invoice **ACC-000008**, cash, **180.00 EGP**. Drawer showed **180 EGP** balance and **one +180 EGP** sale collection. Product and batch quantities both changed **2 → 1**.
- **Due 180; tender `999999999999`:** exact twelve digits accepted, confirmation enabled, displayed change **999,999,999,819.00 EGP**. Reopened sales showed one invoice **ACC-000008**, cash, **180.00 EGP**. Drawer showed **180 EGP** balance and **one +180 EGP** sale collection. Product and batch quantities both changed **2 → 1**.

Each case used a new isolated browser context, zero starting drawer balance, no existing sales, two synthetic stock units, one synthetic cash drawer, and invoice counter fixture 7. Repeated `ACC-000008` numbers are therefore expected across separate shops, not duplicate invoices in one shop. Invoice numbers are the public business identifiers; internal record UUIDs were not extracted. There was no earlier input maximum blocking these cases: the unmodified input had no `max` attribute and retained every typed digit.

## Source and build identity

An independent clone was fetched directly from `https://github.com/alf-2006/elahmed-retail-suite-main.git` under `/home/ubuntu/retail-dec/f19-history/github`. Its separate detached worktree is `/home/ubuntu/retail-dec/f19-history/historical`.

- Executed commit: **`8b78cd6a3b0bbf69436e7c78a85088cbd77e6e02`**.
- Git tree: **`3ef5f705861b15f93a84d8f536beb4aafbc93cae`**.
- `git show -s --format='%H %P' 7f8b05105` proves that this is the **sole direct parent** of production patch `7f8b051051f37ff9ddd6cfbc1f51f1fac33eed93`; `git merge-base --is-ancestor` returned 0.
- Git history identifies PR #230 merge `00f59338993bcd0a16549a3ebb687efb2a8e948a` with second parent `7f8b051051f37ff9ddd6cfbc1f51f1fac33eed93`.
- Worktree `git status --porcelain` was empty before and after execution; unstaged and staged diffs were empty. No tracked production file was edited. Dependencies and ignored build output exist only in the new historical worktree.
- Installed with `npm ci --ignore-scripts --no-audit --no-fund`; built successfully using the unchanged **`npm run build:web`**, including its service-worker precache generation. No `.env` file was added; only the tracked `.env.example` exists.
- Served **compiled `dist`**, not a Vite source/dev implementation, with `vite preview --host 127.0.0.1 --port 4199 --strictPort`.
- Actual Chromium network response bodies for the compiled POS and other loaded JavaScript were compared with the local build bytes; all captured bodies matched. POS asset `/assets/POS-BF8Z8hw_.js` SHA-256: **`c60c74357545475085e2e4d913b6fc5b4d56753d5076a6994f7c85895022c07a`**.

`source-fingerprint.json` contains the exact source/build hashes and ancestry. The three case JSON files contain only fixture-specific, rendered business-UI observations plus compiled-asset hashes, not raw application storage.

## Reproduction and limits

The harness uses the repository's historical `seedApp` and `loginAsOwner` helpers, and the synthetic product/batch/wallet layout referenced by **#268** via:

```sh
git show origin/fix/tender-validation-at-sale-commit:e2e/pos-cash-tender.F24.spec.ts
```

That reference resolved to branch commit `983b3c00323322d5d7573a1adfcc6f6aaf05c13e`; test-file SHA-256 is `06605b0c2fd0300bfd605d50c8d717a761b82b1b82c6e5928fb86f9d52922726`. It was inspected as a reference only, not executed against an AFTER candidate. Unlike its storage/internal-module assertions and print interception, this historical harness obtains the outcome from public sales, wallet and inventory pages. It does not replace `window.print`, intercept DOM append, import a checkout implementation, call handlers, change validators, or write business records after fixture setup.

After fixture setup and normal UI login, the harness searches barcode `F190001`, enters payment, selects the existing input, types the tender using real sequential key events, and clicks the ordinary confirm button **once**. It closes that tab, opens a new tab in the same isolated context, logs in normally without reseeding or injecting a session, and reads `/sales`, `/wallets` with the statement expanded, `/mobiles`, and the public active-batches modal. This verifies tab close/reopen persistence, **not an OS restart, browser-process restart, desktop SQLite, a server-backed deployment, or real-shop data**. Service-worker registration is blocked in the isolated browser so fresh compiled response identity is unambiguous. Browser: system Chromium 156.0.8078.73, Playwright 1.58.2, headless; Node v22.23.4, npm 10.9.9. Native printer/paper output was not evaluated.

Run `bash evidence/run-historical.sh` from `/home/ubuntu/retail-dec/f19-history` to rebuild the same verified historical commit and repeat the three fresh cases; it refuses a different HEAD or dirty tracked/untracked source worktree. Last final run: **3 passed in 21.8 seconds**. Earlier harness-only attempts encountered response-capture and batch-modal-selector issues; these did not patch application code and their incomplete records were replaced by the successful fresh final run.

The reproduced historical defect is **unbounded tender acceptance and misleading giant change display**. The broader claim of giant lasting drawer entries or an invoice total equal to the tender **was not reproduced in this public commit**. This targeted parent checkout cannot prove whether every earlier public revision or private/released binary behaved identically. Tender/change fields are not shown in the reopened invoice list; no claim is made about their raw persistence. No raw database, authentication dump, browser profile, backup or real customer/shop record is delivered.

No existing PR, main or f07 source tree was changed, no commits or pushes were made, and no AFTER candidate was tested. Only synthetic local cash sales were performed; no card/credit payment, security test, external payment, or paid action was involved. The temporary preview is stopped at handoff.

## Evidence files

Each prefix (`due150-tender999999999`, `due180-tender999999999`, `due180-tender999999999999`) has a small `.json` observation and cropped PNGs for `payment`, `success`, `reopened-sales`, `reopened-drawer`, `reopened-stock`, and `reopened-batch`. Crops are original browser screenshots, not reconstructed UI. `historical-before.spec.ts`, `playwright.config.ts`, and `run-historical.sh` are the external harness. `SHA256SUMS` covers all delivered files except itself.
