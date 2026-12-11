# ADR-0009: Ship the site page-scoped and atomically, with clean URLs that keep `.html` alive

> GitHub Pages ships one static tree and controls nothing about it, so the build publishes it by
> rename only, oversized datasets ship as page-scoped chunks, and clean URLs are earned by
> rewriting links — never by moving files.

- **Status:** Accepted
- **Date range:** 2026-10-29 → 2026-12-10
- **Category:** delivery
- **Sources:**
  - git `c358599` (PR #24, 2026-10-30) — the temp-dir assembly, with the atomic-swap rationale stated verbatim at dispatch.
  - git `019d2e8` (2026-11-10) — hardening 1: double-rename swap.
  - git `e2dd1bc` (2026-11-10) — hardening 2: per-file atomic renames.
  - git `c1f37f9` (2026-11-09, issue #78) — `meta.lazy` data chunks.
  - git `62c7b81` (2026-11-10) — per-page index scoping falls out of chunk loading.
  - git `038ef7d` (2026-11-10) — the reserved-stem guard.
  - git `ea87a64` (merge of PR #190, 2026-12-10, issue #175) — clean URLs; follow-up issue #191 (canonical-link cleanup).
  - Digest timestamps `2026-10-29T07-46-17Z…` [08:42], `2026-11-08T22-56-17Z…` [03:49], `2026-12-10T11:37 → 18:09`.
  - `scripts/build.mjs`, `site/js/render.js`, `site/js/search.js`, `test/e2e.test.mjs`,
    `test/ui/clean-urls.test.mjs`, `test/helpers/static-server.mjs`.
- **Related:** Assumes ADR-0001 (zero dependencies, no build step, self-hosted assets — the site is
  one static tree with nothing else to fall back on) and ADR-0002 (`data/*.json` is the source of
  truth, so `meta.lazy` is a data-file decision, not a bundler decision). ADR-0004 is assumed
  (per-page chunks are version-agnostic). ADR-0007 is assumed by the deploy: Pages consumes the
  build artifact. ADR-0006's concurrent-build safety and ADR-0010's screenshot determinism both
  rest on this; ADR-0016's fixtures do too.

## Context

GitHub Pages ships whatever bytes the build leaves in `dist/`. There is no server, no redirect
primitive, no cache-control to tune and no lock — which means the delivery contract is entirely a
property of the build script and of the URLs the build and the runtime agree on.

That contract was written three times, for three different reasons. First, the test infrastructure
builds `dist/` itself: the e2e suite rebuilds mid-suite and the UI harness pre-builds when
`dist/index.html` is missing. Two Node processes writing into one directory can be observed
mid-write, producing failures that look like product bugs but are really half-written output
(ADR-0006 depends on being able to rebuild `dist/` concurrently). Second, `data/pokedex.json` is
roughly 5.4 MB. Folding it into the shared `bundle.js` would load it on all 11 pages and destroy
the load profile of the other ten — on a site with no module system, where `import()` and runtime
JSON fetching are not available. Third, issue #175 asked for clean URLs and proposed moving
`gameplay.html` → `gameplay/index.html`.

Scout pass 10 said "do not implement": 303 shell refs, 57 JS lines and 629 test occurrences at two
depths, a frozen PR-7 fixture blocker, and unverified platform behaviour. The scout evaluated the
proposed *method*. Measurement overturned it: production already served `/gameplay` → 200,
byte-identical to `/gameplay.html`, for all 11 nav pages, with bogus paths correctly 404ing. One
`curl` plus `cmp` inverted the whole cost/benefit.

## Decision

Three binding rules govern what bytes GitHub Pages ships and how readers reach them.

**Atomic publish.**

- Every build assembles into a gitignored `dist.tmp-<pid>` and publishes by rename only — never by
  writing files in place into `dist/`.
- A build that cannot win the race cleans up its temp directory and throws rather than leaving
  partial state behind.
- Rename-only means no lock file is needed: the primitive already provides the coordination.

**Page-scoped payloads.**

- A data file flagged `meta.lazy: true` is emitted as its own `dist/data/<name>.js` chunk and is
  `<script>`-referenced only by the pages that render it. The shared `bundle.js` stays slim.
- No data file may use a stem that collides with one of the build's own fixed outputs (the
  reserved stem `bundle` — `RESERVED_DATA_STEMS` in `scripts/build.mjs`) — the guard fails the
  build rather than clobbering it.
- Chunk loading is the scoping contract: e2e asserts which chunks a page loads and that per-page
  derived counts match the data actually present (1602 entries on `pokedex.html`, 573 elsewhere).

**Clean URLs by link rewrite, not by relocation.**

- Measure the platform before any migration. Do not move files to get extension-less URLs.
- `ROGUE.pageHref` (in `site/js/render.js`) is the **single owner** of the `./<id>` form. Every
  page link, `data-dex-entry`, `og:url` and sitemap entry is produced through it; nothing else
  constructs page URLs.
- Files stay where they are. Both URL spaces (`./gameplay` and `./gameplay.html`) must remain live
  for the life of the site — back-compat is a requirement, not a courtesy, because Pages has no
  redirect primitive.
- The sitemap and `og:url` declare the clean form; the served tree keeps answering both.
- Runtime navigation compares **page stems** on both sides (`pageStem()` in `site/js/search.js`),
  never raw filenames — a filename comparison would silently full-navigate on every same-page
  palette jump the moment links went clean.

## Alternatives considered

- **Direct writes into `dist/`** — cheapest, and exactly the failure mode being prevented.
- **A lock file around builds** — adds coordination machinery for something rename already gives
  free.
- **Keeping the pokedex in the shared bundle** — the commit message's own rationale is the
  recorded force: "so the nine existing pages stay light".
- **`import()` or runtime JSON fetch** — unavailable on a zero-build, ES5 site (inferred from the
  constraint, not from recorded discussion — see Caveats).
- **Moving `gameplay.html` into `gameplay/index.html`** — unnecessary (the platform already
  resolves); would break asset paths, frozen PR-7 fixtures and every shared link.
- **`<base>` tags** — measured fatal to fragment navigation.
- **Service-worker redirects** — same cost as the move, plus a runtime failure mode.
- **`_redirects`** — does not exist on GitHub Pages.
- **Abandoning clean URLs entirely, as scout pass 10 recommended** — overturned by measurement:
  the scout had evaluated the method, not the goal.

## Consequences

- **Positive:** Concurrent builds are safe; half-written-output flakiness is eliminated and the
  temp directory is invisible to git.
- **Positive:** The other 10 pages keep a 573-entry index and a slim bundle; page weight is a
  property of the data's `meta` block, not of the bundler.
- **Positive:** Readers get shareable, extension-less URLs on the same page, and both URL spaces
  keep working.
- **Positive:** The deploy consumes a single, complete artifact (ADR-0007's contract stays
  honest).
- **Trade-offs:** The build, e2e, screenshot and UI suites all have to know which chunks each page
  loads; page weight and search counts are now per-page, so a new data-heavy file is a delivery
  decision, not just a data decision.
- **Trade-offs:** The publish mechanism was re-hardened twice as concurrency requirements grew —
  "atomic" needed a double-rename swap and then per-file renames before it was actually race-free
  under POSIX semantics. Assume the first version is not the final version.
- **Trade-offs:** Both URL spaces stay live indefinitely; there is no mechanism to retire
  `*.html`, so canonical handling is a tripwire (follow-up issue #191) rather than a one-off.
- **Trade-offs:** `pageStem` is now load-bearing for palette navigation: any future nav change
  that compares filenames instead of stems reintroduces a full reload.

## Where it lives today

- `scripts/build.mjs` — temp-dir assembly and rename publish; `meta.lazy` chunk emission; the
  reserved-stem guard; sitemap and `og:url` generation.
- `.gitignore` — `/dist.tmp-*/`.
- `site/pokedex.html` — the lazy chunk `<script>` after `./data/bundle.js`, with a comment
  explaining it.
- `site/js/render.js` — `ROGUE.pageHref` (the only owner of the `./<id>` form).
- `site/js/search.js` — `pageStem()` and the stem-vs-stem comparison in `navigate()`.
- `data/pokedex.json` — `meta.lazy: true`.
- `test/e2e.test.mjs` — chunk assertions, the served clean-URL/byte-identity/404 check and the
  sitemap + `og:url` drift tripwire.
- `test/ui/clean-urls.test.mjs` and `test/helpers/static-server.mjs` — the served-tree surface.

## Caveats

- **The alternatives weighed for lazy chunks are inferred, not documented.** The digest records
  the chosen rule and its rationale ("so the nine existing pages stay light") but does not name
  dynamic `import()` / runtime JSON fetch as weighed options; those are inferred from the
  zero-build/ES5 constraint, not from recorded discussion. Do not present them as considered-and-
  rejected.
- **Cite the clean-URL merge, not its branch commits.** The mined-log note said the
  clean-URL commits `1313695` and `c83561c` were absent from the log; in the current repo
  they are present but are *not* ancestors of `ea87a64` (author date 2026-12-11, after the merge).
  `ea87a64` is the citable unit of record.
- **Session logs for the 2026-12-07 → 12-10 window do not exist in the catalog's coverage map.**
  The clean-URL rationale comes from digest part04 and commit messages only; re-verify against the
  repo and PR bodies before quoting session intent.
- **An early planning note recorded "127 `openPage({path})` `.html` literals stay as proof
  back-compat works".**
  That figure is traceable to the evidence, but as of the current tree the `openPage` symbol no
  longer exists anywhere under `site/js` and only a handful of `.html` literals remain in the site
  source. The back-compat guarantee today rests on `ROGUE.pageHref`'s purity and on the served
  assertions in `test/e2e.test.mjs`, not on preserved literals — check before quoting the number.
