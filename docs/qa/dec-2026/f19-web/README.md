# F-19 — contemporary vs integrated candidate, compiled Web UI

**Result: both current builds passed the same public-UI checks.** Final run on 2 December 2026, approximately 17:31–17:32 UTC: contemporary #269 **3 passed (50.2s)**; integrated #268 **3 passed (49.7s)**. This is a synthetic local acceptance observation, **not approval to make a real sale, merge, release, or deploy**.

The normal payment UI already rejects the reported giant tenders on the contemporary source. These observations therefore do **not** establish a new normal-UI regression fix attributable to #268. Its added service/commit-boundary validation must be assessed by separate unit/integration checks; this harness deliberately does not bypass the UI guard to reach that boundary. The previously confirmed historical pre-#230 result was not rerun here.

## Exact source and build identity

| Build | Git commit | Git tree | Compiled POS asset SHA-256 |
|---|---|---|---|
| Contemporary #269 | `e9ba42c87a7cabb63de9b8b1ed4f24c2c4370dab` | `9034ad66511adc572528d25bac77371a04739354` | `8e7ea93b0637d2e0fca995241b96bdafc7a4d50b63e8389ef11bf5188c0ff586` |
| Integrated #268 | `3ba95a1b34a2f79f35271857cb921de3ffb3c42b` | `592560c9b23260451058410f7b4abd6849b94a2c` | `a6109c31ec6d911dd3e59f92ebaf8064b465d0545c701840ef88325446ac6401` |

The contemporary source has the same `src` tree (`af5b4fe4148f4de01472eae65edeb3882c520dad`) as `c633427a45970c1e53ab4eab83961d2b6bc85c50`; `src`, `electron`, `public`, `index.html`, package/lock and Vite configuration diffs between those commits are empty. Both current builds also have byte-identical `PaymentStep.tsx`, `TransactionSuccess.tsx`, and `cashChange.ts`. The candidate changes the checkout-to-service tender handoff and pre-FIFO service validation.

Each build came from its own immutable `git archive` in a private runtime. The unchanged **`npm run build:web`** succeeded for each, including service-worker precache generation. Only **compiled `dist`** was served with `vite preview` on separate loopback ports 4196/4197. All captured loaded `/assets/*.js` response bodies were compared with their corresponding built bytes and matched, including `/assets/POS-fpN_sq4g.js` (contemporary) and `/assets/POS-CC-DZdHh.js` (candidate). No source import or Vite development server was used. No `.env` file was added.

[source-fingerprint.json](source-fingerprint.json) contains exact commit/parent/tree identities, selected source hashes, all built file hashes, and harness hashes. Existing dependencies from the local `before/node_modules` installation were reused; this acceptance did not perform a fresh `npm ci`. Runtime: Node v22.23.4, npm 10.9.9, Playwright 1.58.2, system Chromium 156.0.8078.73, headless Linux, Arabic-Egypt locale and Cairo timezone.

## Observed cases — identical on both builds

Every test used a fresh isolated context with only synthetic records: one phone, stock 2, one active batch remaining 2, zero-balance synthetic cash drawer, no sales/ledger/movements/completed-sale audits, and invoice counter fixture 7. Each scenario's first real application-generated invoice is therefore independently `ACC-000008`; repeated numbers across separate synthetic shops are expected.

| Due | Tender entered exactly | Public result |
|---:|---|---|
| 150 | `999999999`, `999999999999` | Warning “الفكة أكبر من 100,000 ج.م — راجع المبلغ المدفوع”; no giant change panel; disabled confirmation; pointer click and Enter leave payment open with no effects. |
| 180 | `999999999`, `999999999999` | Same warning, no giant change, and no effects. |
| 150 | `100150.01` | One cent above allowed change cap: rejected with warning and no effects. |
| 180 | `100180.01` | One cent above allowed change cap: rejected with warning and no effects. |
| 150 / 180 | `0`, `-1`, `149.99` / `179.99` | Rejected; disabled confirmation and Enter cause no effects. The ordinary underpayment path does not show the giant-change alert. |
| 150 | `200` | Normal cash checkout: change 50; exactly one invoice for 150 and one +150 drawer collection. |
| 180 | `200` | Normal cash checkout: change **20**; exactly one invoice for **180** and one **+180** drawer collection. |
| 180 | `100180` | Inclusive change **100000** accepted; exactly one invoice for 180, drawer collection only +180. |
| 180 | `180.01`, `100179.99` | Enabled-confirmation previews for change 0.01 and 99999.99; not committed. These previews are not additional completed-sale tests. |

For each of the six blocked entries in each due-150/due-180 scenario, the harness makes a real mouse click at the disabled button, then sends real Enter to the tender input. Selected business storage values remain byte-for-byte equal to the pre-attempt values after each action. Published evidence includes **only hashes and sanitized summaries**, not those raw values. Unchanged keys cover sale records, invoice counter, FIFO batch, product stock, drawer metadata and ledger, stock movements, completed-sale audit records, and cart. No print frame, native `beforeprint` event or popup was observed after blocked actions.

After all blocked attempts, the tab is closed. A new tab logs in normally without reseeding or session injection. Public pages show no invoice, drawer zero with statement count 0, product quantity 2, and active batch “2 من أصل 2”. The normal checkout then uses the persisted original cart—no product is re-added.

After each accepted sale, there is exactly one sale, invoice counter 8, one stock movement, one completed-sale audit, quantity 1 and batch remaining 1. Cart storage is empty/absent, and the current success region and explicit **“بدء بيع جديد”** button lead to the visible empty cart. Passive observation records one generated print iframe and one native `beforeprint` event; no printer method or DOM insertion method is replaced. After another close/new-tab/login, the public invoice table shows `ACC-000008`, one synthetic phone, cash and the amount due. The public drawer statement shows exactly one collection, `Sale ACC-000008`, for **the amount due**, not the tender or change; stock/batch both remain 1. Sanitized business summaries/hashes remain identical on this reopened readback.

### Example original UI crops

![Candidate twelve-digit rejection at due 180](candidate/due180-blocked-then-normal-blocked-999999999999.png)

![Candidate normal cash checkout, due 180 and change 20](candidate/due180-blocked-then-normal-success.png)

![Reopened drawer: one +180 collection referencing ACC-000008](candidate/due180-blocked-then-normal-sale-reopened-drawer.png)

## Harness changes and reuse

Only `e2e/pos-cash-tender.F24.spec.ts`, `playwright.f24.config.ts`, and this evidence directory were edited by this Web acceptance task. No application source was edited, and no commit/push/merge was made. Other concurrently owned test/docs changes may be present in the shared worktree; they were not included in the immutable source archives used here.

The former F24 harness expected an obsolete success control, literal `[]` cart persistence, and imported `/src/data/walletsData.ts`, which cannot work against compiled output. It also replaced print behavior and attached raw business storage. The replacement uses current success-region/new-sale/cart controls, handles the current absent cart key, reads drawer balance/reference from public UI, records sanitized summaries/hashes, and observes native print events without overriding application or browser methods. Trace, video and automatic failure screenshots are disabled; Playwright failure context and runtime state remain private.

Run against the current checkout, building Web by default:

```sh
# Install the project dependencies and Playwright Chromium as usual first.
npx playwright test --config playwright.f24.config.ts
```

Run a two-commit comparison from repository root, in new immutable private snapshots:

```sh
# Optional on systems using installed Chromium instead of Playwright's browser:
export F24_CHROMIUM_PATH=/usr/bin/chromium
bash docs/qa/dec-2026/f19-web/run-comparison.sh \
  e9ba42c87a7cabb63de9b8b1ed4f24c2c4370dab \
  3ba95a1b34a2f79f35271857cb921de3ffb3c42b
```

Configuration supports `F24_APP_ROOT`, `F24_PORT`, `F24_OUTPUT_DIR`, `F24_EVIDENCE_DIR`, `F24_BUILD_LABEL`, `F24_SOURCE_COMMIT`, `F24_CHROMIUM_PATH`, and `F24_SKIP_BUILD=1` for an already independently built `dist`. Reusing an existing server is forbidden. The comparison runner refuses to overwrite a source snapshot. It never publishes private browser/runtime output automatically.

### File-dependent typechecking / CI boundary

The application `npm run typecheck` uses a tsconfig including only `src`; it does **not** typecheck these e2e files. The F24 configuration now runs strict `tsc` with the actual spec and configuration as explicit file arguments (and therefore their imported helper dependencies) **before** starting the compiled preview. The final executed runs passed that gate. A compiler error stops the preview/test command; this is not a no-op application-only typecheck. To run that gate independently:

```sh
node node_modules/typescript/bin/tsc --noEmit --strict \
  --noUnusedLocals --noUnusedParameters --target ES2022 --module ESNext \
  --moduleResolution bundler --esModuleInterop --skipLibCheck --types node \
  e2e/pos-cash-tender.F24.spec.ts playwright.f24.config.ts
```

No CI workflow file was authorized for modification. Existing frontend-only CI does not automatically invoke the F24 configuration; a CI job must run the above file-dependent typecheck and/or `npx playwright test --config playwright.f24.config.ts`. `playwright --list` alone does not start the server or run this typecheck gate.

## Evidence and limits

`contemporary/` and `candidate/` each contain three small JSON observations and original cropped browser PNGs. [test-contemporary.log](test-contemporary.log), [test-candidate.log](test-candidate.log), and corresponding build logs record final commands' results. Run `python3 docs/qa/dec-2026/f19-web/verify-evidence.py` to verify all six published observations against the recorded source/build and harness hashes. `SHA256SUMS` covers every delivered file except itself.

The initial fresh-context runs completed all business checks but failed a final harness assertion that incorrectly required no *attempted* external host. The app requests Google Fonts. All external requests—including that font request—were already aborted. The assertion now permits only that recorded blocked font host; no external connection is allowed. The final evidence is from complete fresh reruns, not edited failure evidence. Existing PostCSS module-type warnings in build/preview logs are unrelated and were not patched.

These checks prove local Web new-tab persistence, **not browser-process or OS restart**, Electron/SQLite behavior, network-backed shops, multiple cashiers, multi-batch FIFO ordering, printer/paper delivery or release packaging. The single active FIFO fixture batch is checked for no blocked consumption and one ordinary deduction. Invoice list fields do not expose persisted tender/change fields; no assertion about those hidden fields is made. Print observations establish generated iframe and browser print-event requests, not successful physical output. Blocking service-worker registration keeps compiled network identity unambiguous; it does not assess offline/PWA behavior. External network was blocked, including Google Fonts, so screenshots use fallback fonts. No real shop account, production mutation, external payment, card/credit payment, raw authentication/storage dump, trace, browser profile, backup, or fabricated receipt is included. Both loopback preview processes were stopped at handoff.
