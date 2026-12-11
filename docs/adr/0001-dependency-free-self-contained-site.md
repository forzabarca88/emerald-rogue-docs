# ADR-0001: Keep the site dependency-free and fully self-contained

> The site ships as hand-written static assets with zero npm dependencies and makes zero external runtime requests; everything else — third-party assets included — is vendored or self-hosted.

- **Status:** Accepted
- **Date range:** 2026-10-19 → 2026-11-06
- **Category:** architecture
- **Sources:**
  - git `34110fe` — initial build loop; 12-line `package.json`.
  - `git log --all -p -- package.json` — no `dependencies`/`devDependencies` key ever added; no `vite*` file ever existed in history.
  - git `129f8f2` / PR #73 merged `9e0d3c7` — vendor the fonts; fixes issue #49.
  - digest `2026-10-19T00-58-39Z…` [01:55] — the Vite/Vitest scaffold dispatch.
  - digest `…T04-49-19Z…part01` [05:49–06:59, 06:59] — zero-dep T1 delivery.
  - digest `2026-11-04T07-42…` [2026-11-06 07:22] — zero-external-request guard; 84-capture pixel-diffed screenshot grid.
  - Final loop summary [2026-10-21 21:20] — "zero npm dependencies, no game assets".
  - `README.md` — "No npm dependencies".
  - `.github/workflows/pages.yml` build-job comment — "The suite is zero-dependency, so a tag bump can only change the runner toolchain, not the build inputs".
- **Related:** This is the root ADR. ADR-0002 (data as source of truth), ADR-0006 (testing the artifact), ADR-0008 (search), ADR-0009 (delivery/URLs), ADR-0011 (extraction), and ADR-0013 (3D) all depend on it: no dependencies, no build step, self-hosted assets.

## Context

The original SPEC (`f17233a`, deleted at `7239b17`) demanded a static, GitHub-Pages-deployable site.
In practice the site is authored by many independent agents against a ~16k-file vendored game repo
(`references/pokeemerald-rogue`), where reproducibility and auditability matter more than developer
convenience: nothing ships that a maintainer cannot read, and nothing builds that a maintainer
cannot run locally with Node alone.

A bundler toolchain was the obvious default — and in fact *was* scaffolded. The first RALPH loop
dispatched a worker to set up `package.json` with `vite` + `vitest` devDependencies, plus
`vite.config.mjs` / `vitest.config.mjs` (`base: './'`, multi-page `rollupOptions.input`). That repo
state was discarded, and the surviving implementation went the other way: hand-written assets, a
hand-written Node build, `node --test`. A `dependencies`/`devDependencies` key has never been added
in any commit, and no `vite*` file ever existed in git history.

The zero-dep promise had a second half that took until 2026-11-06 to close: two web fonts were
served from the Google Fonts CDN — a third-party runtime request on every page load, flagged by the
security audit, and the source of real test flakes (`net::ERR_NETWORK_CHANGED` during the
2026-10-30 audit window). A static docs site should be fully self-contained: the artifact a reader
receives must be complete on its own.

The risks this decision accepts: every capability must be hand-rolled; browser JS stays at ES5-ish
conventions; and any future dependency decision must be argued against this ADR explicitly rather
than slipped in quietly.

The payoff was visible from the first loop onward: the loop summary called the result "zero npm
dependencies, no game assets", and the workflow comment explains the operational consequence that
makes the rule worth its cost — the test suite cannot be poisoned by a toolchain bump.

## Decision

The site ships as hand-written static assets with zero npm dependencies, in five binding rules:

- **No dependencies, ever.** `package.json` carries no `dependencies` or `devDependencies` key;
  Node is the only requirement (`README.md`). This is history-verified, not just current state.
- **No framework, no bundler, no transpile step, no package-manager install.**
  - `site/*.html` shells, plus hand-written ES5-ish IIFE browser scripts hanging off
    `window.ROGUE` (`site/js/{data,nav,render,version,main}.js`).
  - One hand-written Node build (`scripts/build.mjs`) that validates data and copies `site/` + data
    into `dist/`.
  - `node --test` for tests.
- **Third-party assets are vendored at dev time, never npm-resolved or CDN-served.** Fonts were
  moved into `site/fonts/` (8 per-weight latin-subset woff2 files: IBM Plex Sans 400/500/600/700 +
  Pixelify Sans, static instances — no italics used) with each family's unmodified SIL OFL 1.1
  license; matching `@font-face` rules live at the top of `tokens.css`, and all three Google Fonts
  `<link>` tags were dropped from the shells.
- **The served pages make zero external requests.** This is enforced by tests
  (`test/e2e.test.mjs`, `test/ui/smoke.test.mjs`), not by convention or review.
- **Zero-dependency means zero supply-chain drift.** CI reproducibility is a deliberate consequence:
  with no lockfiles and no package installs, a runner tag bump can only change the runner toolchain,
  never the build inputs.
- **The rule is a hard rule, not a preference.** `project-maintenance.md` lists "zero dependencies"
  among the project's Hard rules; ADR-0006's Playwright carve-out is the single documented
  exception, scoped to test tooling only — never a runtime dependency.

## Alternatives considered

- **Vite multi-page + Vitest** — the toolchain the first RALPH loop actually scaffolded, before
  being abandoned. *(See Caveats: the rejection rationale is inferred, not documented.)*
- **Any server-side rendering or runtime data fetching** — implicitly rejected: forbidden by the
  SPEC's "static web application" requirement.
- **Keeping the fonts on the CDN** — the default practice; it re-introduced a third-party runtime
  request on every page load and was the source of real CI flakes (`net::ERR_NETWORK_CHANGED`
  during the 2026-10-30 security audit).
- **System fonts only** — loses the two families that define the site's identity.

## Consequences

- **Positive:** nothing to install; CI is provably supply-chain-drift-free; the page is
  self-contained and offline-safe; rendering is pinned to local assets (an 84-capture pixel diff
  shows the vendored fonts produce identical output).
- **Positive:** every capability being hand-rolled keeps the artifact inspectable end-to-end — a
  maintainer can read every line that runs, including the build, tests and shipped JS.
- **Trade-offs:** everything must be hand-rolled, and every new capability is a new hand-rolled
  problem (e.g. the three.js UMD vendoring in ADR-0013 exists only because of this rule).
- **Trade-offs:** browser JS is stuck at ES5-ish conventions — no modules, no modern async idioms
  beyond what `window.ROGUE` promises allow.
- **Trade-offs:** the repo grows font binaries, and their license files must be maintained.
- **Trade-offs:** Playwright is the single deliberate exception to the zero-dependency rule (ADR-0006)
  — a documented, gated carve-out (test tooling only, never a runtime dependency), not a general
  license.

## Where it lives today

- `package.json` — 16 lines; no deps/devDeps keys (history-verified via `git log --all -p`).
- `scripts/build.mjs` — the hand-written build; zero-dependency header.
- `site/fonts/` — 10 assets with SIL OFL licenses; `site/css/tokens.css` (`@font-face`,
  `font-display: swap`).
- `site/*.html` — no CDN `<link>` tags anywhere.
- `site/js/{data,nav,render,version,main}.js` — the `window.ROGUE` IIFE convention.
- `test/e2e.test.mjs` — font assets ship + zero external-request/CDN-reference guards;
  `test/ui/smoke.test.mjs` — zero-external-request Playwright guard.
- `README.md`, `.github/workflows/pages.yml` (build-job comment), `project-maintenance.md`
  (Hard rules: "zero dependencies").

## Caveats

- **No digest records an explicit argument for rejecting Vite.** The rationale is *inferred* from
  the SPEC's "static web application" constraint and the CI drift comment — not from a recorded
  discussion. The rejection of Vite must not be presented here as documented.
