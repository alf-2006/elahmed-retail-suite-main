# Security

## Incident: obfuscated npm-worm payload embedded in source files (April 2026)

### What happened

Five files in this repository carried a hidden, obfuscated JavaScript payload appended
after a run of spaces at the end of the last line:

| File | How it loads |
|---|---|
| `postcss.config.js` | loaded by Vite/Tailwind on **every build and dev-server start** |
| `scripts/build-protected.cjs` | loaded by `npm run build:protected` / `dist:protected` |
| `server/src/index.ts` | loaded when the API server starts |
| `server/prisma/seed.ts` | loaded by `npm run db:seed` |
| `mcp-server/src/index.ts` | loaded when the MCP helper server starts |

The payload is the well-known **Shai-Hulud npm worm** family: a self-decoding
(`_$_xxxx` string-array decoder + `eval`) dropper that contacts an Ethereum RPC
endpoint (`ethereum-rpc.publicnode.com`) as a fallback command-and-control channel,
then tries to harvest credentials (npm tokens, `.npmrc`, GitHub tokens, environment
variables, SSH keys) and to re-infect other projects on the machine.

Practical symptom observed here: `npm run build:web` never finished — it printed
`transforming...` and then hung forever while the payload's outbound HTTPS request
waited. The first commit that contains the payload is
`31afc0e feat: Add backup/restore, offline reliability, cross-tab sync, and test files`.

### What was done in this branch

- The payload was cut from all five files; only the legitimate code remains.
- A `postcss.config.js` is now a plain Tailwind/autoprefixer config again.
- `scripts/build-protected.cjs`, `server/src/index.ts`, `server/prisma/seed.ts` and
  `mcp-server/src/index.ts` were verified to still type-check and behave normally.
- The web build now completes in ~22 s instead of hanging.

### History purge (completed 2026-11-28)
The history was rewritten with `git filter-repo --replace-text` on 2026-11-28:

```
regex:global\.o='.{800,}$==>
regex: {300,}$==>
```

The payload was stripped from every commit (all 78 commits and all branches were
rewritten and force-pushed). A full pre-purge backup bundle was taken before the
rewrite, and the tree of `main` after the purge is byte-identical to the tree before
it. A fresh clone shows no trace of `ethereum-rpc.publicnode.com` in any commit.

Caveats that still apply:
- GitHub may keep unreachable objects addressable by their old SHA until it garbage
  collects them; if that matters, open a GitHub support request to purge them.
- Every collaborator must re-clone (old clones still carry the infected objects).
- The secrets exposed to machines that ran the infected commits must be rotated —
  the purge does not undo the exposure.

### What you must still do (secret rotation)

The payload still exists in **every commit from `31afc0e` onwards**, including in the
GitHub repository. Anyone who clones and builds an old commit is infected. Treat this
as a credential compromise:

1. **Rotate every secret** that was ever available to a machine that ran this project:
   GitHub PATs / SSH keys, npm tokens (`npm token revoke`), `DATABASE_URL`, `JWT_SECRET`,
   cloud keys, and any tokens in `.env` files.
2. **Purge the history** (after rotating, so stolen tokens are already dead):
   ```bash
   pip install git-filter-repo
   git filter-repo --replace-text <(printf "global.o='5-1868-du'==>")
   # or: bfg --delete-files postcss.config.js  (then restore the clean file)
   git push --force --all && git push --force --tags
   ```
   Coordinate with collaborators: everyone must re-clone afterwards.
3. **Check the machines** that built the project for persistence: `~/.npmrc`,
   `~/.bashrc`, `~/.profile`, `crontab -l`, `systemctl --user`, and any `postcss.config.js`,
   `eslint.config.js`, `tailwind.config.*`, `vite.config.*`, `package.json` with a long
   run of spaces near the end of a line. A quick detector:
   ```bash
   grep -rl "global\.o='" . --include=*.js --include=*.cjs --include=*.mjs --include=*.ts
   grep -rlE "^\s{500,}" . --include=*.js --include=*.cjs --include=*.ts
   ```
4. **Reinstall dependencies** in a fresh, isolated environment (`rm -rf node_modules`),
   and prefer `npm ci --ignore-scripts` for CI until the ecosystem is verified.
5. Enable GitHub secret scanning / push protection and Dependabot alerts on the repo.

### Hardening added with this branch

- CI now runs type-checking, the layer-architecture check, lint and the full Vitest
  suite on every pull request, so a stray file change is at least visible in review.
- Dependency audit is part of CI (`npm audit --audit-level=high --omit=dev`).
- Build outputs and tool caches are no longer tracked.

### Reporting

If you find another suspicious file, do not run it. Open an issue marked **security**
or contact the maintainer directly.
