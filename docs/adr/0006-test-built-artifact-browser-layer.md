# ADR-0006: Test the built artifact — no mocks, a self-skipping real-browser layer, a deterministic screenshot grid

> The default suite tests the real built output with no mocks; Playwright is added as test tooling
> only — resolved at run time, self-skipping locally but a hard failure in CI — and the
> screenshot grid is a pinned, deterministic visual contract.

- **Status:** Accepted
- **Date range:** 2026-10-19 → 2026-11-16
- **Category:** testing / ci-cd
- **Sources:**
  - digest `…T04-49-19Z…part01` [06:59] — T1 deviations handed to every later task (explicit
    test-glob; "Static fallback strings inside the shell — the e2e test asserts against the static
    HTML").
  - digest `2026-10-29T…` — [08:08] THINK ("Hard rule of zero dependencies — but the issue
    explicitly requests Playwright"), [12:12] `ui` job dispatch ("same triggers as `test`… both
    jobs gate merges"), [04:48] review-fix reasoning (a skip in CI would silently no-op the gate).
  - digest `2026-11-16T00-42` — review cycle 1 Warning 2 (the settle race); final summary
    [2026-11-19]: "92/92 exit 0, deterministic, zero console errors".
  - git `34110fe`, `c358599`/`e2402d0` (PR #25, closes #24), `efb9603`, `019d2e8`, `9be6bc0`;
    `test/ui/{harness,harness-skip,screenshot}.mjs` headers; `AGENTS.md` Core Principles.
- **Related:** Depends on ADR-0001 (zero-dependency rule — Playwright is its single, deliberate
  carve-out) and ADR-0002 (the build is the test target). This ADR also depends on
  ADR-0007 (the `test`/`ui` jobs gate merges) and ADR-0009 (atomic publish enables concurrent
  builds); ADR-0013's screenshot determinism depends on this grid contract.

## Context

With no test framework and no headless browser in the default suite, "does the site work?" cannot
be answered by unit tests of internals. The risk to guard is the delivered artifact, not helper
functions — and `AGENTS.md` already pinned the shape: test the end result, use mocks sparingly,
replicate problems failing-first. The site ships hand-written browser JS on `window.ROGUE` with no
build step, so nothing short of a browser could catch a page that renders wrong.

Issue #24 asked for visual UI/UX testing via Playwright. That collides with the repo's hard,
already-decided zero-npm-dependency rule (ADR-0001): Playwright is installed globally on the dev
machine but not resolvable from the project directory (`require('playwright')` → MODULE_NOT_FOUND).
A declared devDependency would break the rule that gates every other decision in this repo and make
every clone heavier for a tool only CI needs.

Two further forces shaped the layer. First, the self-skip contract that keeps local `npm test` green
is correct locally but dangerous in CI: a silent skip turns the merge gate into a no-op and nobody
notices. Second, installing browsers on every run makes the fast unit job slow and exposes it to
network flakes — the 2026-10-30 security audit observed exactly that (`net::ERR_NETWORK_CHANGED`
from font requests flaking two UI tests). And once 3D landed, the harness had to distinguish "the
3D frame rendered" from "the CSS fallback rendered" — on CI's SwiftShader renderer, timing differs
from a developer machine and a capture can land on the wrong layer.

## Decision

**Layer 1 — the default suite tests the real built output, with no mocks:**

- Spawn `node scripts/build.mjs`, execute the emitted `dist/data/bundle.js` in a `vm` sandbox with
  a fake `window`, serve `dist/` over `node:http` on an ephemeral port, and assert status plus
  per-page static markers for every page and the 404 fallback.
- Because the tests never run browser JS, **every page shell must keep static, no-JS-readable
  content and markers in the HTML**; page scripts replace that markup wholesale.
- Test discovery uses the explicit glob `node --test "test/**/*.test.mjs"` (the bare-directory form
  breaks on Node 24). Any started server must be closed before a task is marked complete.

**Layer 2 — real-browser UI tests are a first-class layer, but Playwright is test tooling only:**

- Never a runtime dependency and never declared in `package.json` — no deps/devDeps keys exist in
  this repo at all. The harness resolves Playwright at run time (local install → global install via
  `createRequire(<npm root -g>/__noop.js)`), a resolution trick verified before it was handed to
  workers, and it is "the single deliberate exception to the project's zero-dependency rule"
  (documented verbatim in `test/ui/harness.mjs`).
- A missing Playwright is never an error: UI tests self-skip with the exact install message so
  `npm test` stays green on machines without it.

**Layer 3 — browser coverage is gated in its own CI job that hard-fails instead of silently
skipping:**

- A separate `ui` job with the same triggers as `test`; both jobs gate merges.
- Playwright pinned (`playwright@1.61.1`, installed via `npx --package=…@1.61.1`) so the browser
  revision cannot silently drift.
- The UI suite self-skips in the fast `test` job; under CI with `PLAYWRIGHT_REQUIRED: "1"` set (the
  `ui` job only), a missing Playwright is a **hard failure, not a skip** — a gate that can silently
  no-op is worse than no gate. The deliberate deviation from the literal review wording ("the skip
  path hard-fails under CI") was taken because a plain "CI set" throw would also fire in the
  deliberately Playwright-less `test` job.

**Layer 4 — the screenshot grid is a pinned, deterministic visual contract:**

- The grid is pages × builds × viewports × search states, plus the empty-query state on index —
  computed by `TOTAL` in `test/ui/screenshot.mjs` (`npm run screenshots`), never quoted as a
  fixed number here — the only harness that sees rendered layout, since the `node --test` suite
  never executes JS.
- The query and viewport matrix are fixed (`SEARCH_QUERY is fixed so the grid is deterministic and
  comparable across runs`); **every** capture emulates `prefers-reduced-motion: reduce`; any
  animated surface (entrance motion, 3D scenes) settles onto its terminal state with a bounded wait
  before capture.
- A capture that can land on the CSS fallback instead of the intended layer is a **harness bug, not
  flake**, and is fixed with an explicit settle — never by loosening the comparison or excluding
  the capture.

## Alternatives considered

- **Mocking the DOM or data layer** — explicitly discouraged by the project's own principles
  (excessive mocking → redesign; test the end result).
- **Vitest + jsdom or Playwright as the default gate** — a heavy UI suite in the default `npm test`
  breaks the zero-dependency rule and slows every run for a tool CI only needs.
- **Testing internal helpers instead of the artifact** — guards the wrong thing.
- **Declaring `playwright` as a devDependency** — breaks ADR-0001's rule; heavier every install;
  a tool only CI needs.
- **Running Playwright inside the single `test` job** — every PR pays the ~2–4 min browser install
  and inherits its flakiness.
- **Making the browser suite non-gating / optional** — a gate that can silently no-op is worse than
  no gate.
- **Relying on the reviewer to eyeball screenshots** instead of a machine check.
- **Threshold/anti-aliasing tolerance in the screenshot diff** — not chosen (see Caveats: the
  framing is partly inference; the only recorded note is a pre-existing, out-of-scope ±1px flake).
- **Letting the CSS fallback stand in for the 3D frame** — rejected: it would silently verify the
  wrong layer.
- **Vendoring/committing browsers** — binary bloat for tooling only CI needs.

## Consequences

- **Positive:** high-confidence signal about what actually ships; zero test dependencies; a fast
  unit job; real-browser coverage enforced per PR; visual regressions that no JS-executing test can
  see are caught (and the grid is trusted enough across CI's software-WebGL runners).
- **Positive:** the silent-skip failure mode is closed by an explicit test
  (`harness-skip.test.mjs`), and the grid forces every surface to honour the reduced-motion
  contract (DESIGN.md §7) because that contract is what makes it reproducible.
- **Trade-offs:** default-suite coverage is marker-level rather than behavioural — interactive
  behaviour only became testable with the browser layer.
- **Trade-offs:** "keep the static markers in the HTML" is an extra constraint every page author must
  respect, because the default suite cannot see JS-rendered output.
- **Trade-offs:** two resolution paths to maintain (`PLAYWRIGHT_GLOBAL_ROOT` override exists for
  exactly this) and two CI jobs to keep in sync.
- **Trade-offs:** the harness must keep knowing about settle states — a new animated surface requires
  a new settle; and the strict comparison leaves a small documented pre-existing flake surface.

## Where it lives today

- `test/e2e.test.mjs`, `test/helpers/static-server.mjs` — layer 1.
- `test/ui/{harness,harness-skip,screenshot}.mjs` plus the suites built on them
  (`smoke`, `version`, `responsive`, `search`, `pokedex-viewer`, …) — layers 2–4.
- `.github/workflows/pages.yml` — `test` job, `ui` job (`PLAYWRIGHT_REQUIRED: "1"`, pinned
  `playwright@1.61.1`, "both jobs gate merges").
- `package.json` — `"screenshots": "node test/ui/screenshot.mjs"`; no dependencies key anywhere.
- `AGENTS.md` Core Principles — mocks sparingly, test the end result, failing test first.

## Caveats

- **The "strict comparison, no tolerance" framing of the screenshot diff is partly inference.** The
  only recorded evidence about the diff mode is a note that a ±1px antialiasing/caret flake in a
  couple of 1280px search-state captures was left "pre-existing, out-of-scope" in the session
  evidence, which is consistent with keeping the comparison strict — but no recorded decision
  about the diff mode exists. Do not present it as documented.
- **Whether `ui` is a *required* branch-protection check is owner-confirmed, not code-enforced**
  (branch protection could not be read from the agent — App token 403). Do not claim it is a
  required check.