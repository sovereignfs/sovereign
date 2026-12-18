# @sovereignfs/e2e

Phase 1 acceptance: the browser suite for [core-app §3.17](../../docs/specs/core-app.md), run in Playwright's Chromium against a
built core. Each numbered item of §3.17 has one test named `§3.17.N: …`, and a test in `scripts/__tests__/acceptance-map.test.ts`
fails when an item has none.

## Running it

Install the browser once, and again after each Playwright update. Then build core and run the suite from the repository's root:

```bash
pnpm --filter @sovereignfs/e2e exec playwright install chromium
pnpm --filter @sovereignfs/core build
SV_DB_DIALECT=sqlite pnpm e2e
```

`SV_DB_DIALECT` picks the database (`sqlite` by default, with a file of its own). For `sqld` or `postgres`, start the server and set
the variables `pnpm test:db` reads ([CONTRIBUTING.md](../../CONTRIBUTING.md), "Development setup"). CI runs the suite once for each
of the three.

## How it runs

- `support/global-setup.ts` starts the built core on port 3100, on a fresh database, and two apps that sign in through it: an
  off-the-shelf OpenID Connect client (`openid-client`, port 3101) and a minimal public client with PKCE and no library (port 3102).
- The specs in `tests/` run in order, in one worker: later steps rely on earlier ones (the owner exists before the owner invites).
- Every account uses one password (`support/env.ts`). Each person gets an address of their own, because core limits sign-in
  attempts per address. A step that removes an app's access waits out the second in which the revocation was recorded.
- A failing test keeps its trace and a screenshot in `test-results/`
  (`pnpm --filter @sovereignfs/e2e exec playwright show-trace <trace.zip>`).

`scripts/capture-screenshots.ts` is not part of the suite: it makes the pictures core's install sheet shows (see its header).
