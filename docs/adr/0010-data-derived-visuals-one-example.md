# ADR-0010: Pages explain structure with data-derived visuals, captions, and exactly one representative example

> Prose is a short summary and structure lives in visuals computed at render time from
> `data/*.json`; a visual may never carry information alone; and any explanatory example must be
> **one** representative, rules-valid instance of how the game is actually played — never an
> enumeration of the generator's outputs.

- **Status:** Accepted
- **Date range:** 2026-10-31 → 2026-11-19
- **Category:** ux / content
- **Sources:**
  - git `c69dd93` … `eebf1a0` (PRs #34–#41, one per page area) — the data-derived visual refactor.
  - git `b8ef319` / `43d7564` (PR #42) — captions must carry meaning (issue #31 review, warning 2).
  - git `43bc9d9`, `dbf04bd` (PR #106, issue #100) — hand-rolled static inline-SVG analytics.
  - git `de8b0df` (attempt 1), `57669f6` (attempt 2), `57edcf3` (final), merge `0d52ffb` (PR #121)
    — the run-path example.
  - Digest timestamps `2026-10-31T06-17-56Z…` [09:29, 22:45, 23:39],
    `2026-11-16T07-38-25Z…` [07:41, 12:36], owner messages [2026-11-18 07:15, 07:26].
  - `site/js/pages/*.js`, `test/ui/smoke.test.mjs`, `test/gameplay-run-data.test.mjs`,
    `data/pokedex.json` `typeChart`, `site/css/DESIGN.md` §5.1, §6, §8.
  - Issues #4, #31, #100, #119.
- **Related:** Assumes ADR-0002 (visuals read data fields, never hand-typed numbers — the data file
  is what a rendered value traces back to, and therefore its citation) and ADR-0005 (§6 component
  rows, §5.1's hand-authored board). Read ADR-0006 for the screenshot grid contract. ADR-0008 depends on this: structured diagram fields must stay in the haystack, so
  a visual is never the only place a fact lives. ADR-0020 assumes this: the Battle AI section's
  per-card step strips render from the records' own `steps` arrays, and its AI script-table
  record is the section's one representative example.

## Context

Issue #31 — "Less words, more diagrams", high priority — asked for a site-wide refactor of seven
prose-heavy pages. Issue #4 was then REOPENED by the owner because a diagram had been generic and
the prose verbose. The site's promise is accuracy against the vendored game code, so every new
visual had to be trustworthy; and because the site has no build step for JS/CSS, "just draw it in
the page script" was always available and always the cheap option.

Three forces then shaped the rule set. A hand-drawn graphic silently drifts from `data/*.json` and
from the cited game code — which is precisely what the citation model exists to prevent, and
nothing would have caught it. Decorative grids marked `aria-hidden="true"` deleted content for
non-visual readers *and* removed those words from the search haystack, and a reviewer had to catch
it (the hub cycle-strip phase names existed only in `aria-hidden` rows). The owner then wanted
statistical analysis "accounting for Emerald Rogue gameplay specifically" — on a zero-dependency
ES5 site with deterministic screenshot CI and a motion contract, chart libraries and animation
were simply unavailable.

The hardest force was #119. "What a run looks like" had been written from the generator's data
structure rather than from the experience. The first fix took the issue literally and rendered one
representative chain; the issue itself said that was not representative. The second fix went the
other way and enumerated all 14 badge steps as separate columns × lanes mini-grids — technically
more faithful, but "10 billion diagrams to express a fundamentally simple concept … an absolute
mess", in the owner's words. Both attempts shipped from a fully autonomous loop that never
questioned the framing, which is the real forcing case. The owner's own reference screenshot
(11-17) was then attached to #119 and the scout established it is a window onto the generated
`Rogue_AdventurePaths` board.

## Decision

**Visuals, generally:**

- **Prose is a short summary; structure lives in visuals** — and every visual is computed at render
  time from `data/*.json` fields. Never hand-typed numbers in a page script.
- Every rendered value must be traceable to the record/field it came from, and therefore to that
  record's citation (ADR-0003).
- Hand-authoring a graphic is allowed **only** when it is deterministic and re-validated against
  the data's rules by a test. Determinism is the precondition, not a bonus: it keeps the screenshot
  grid stable (ADR-0009, ADR-0006).

**Captions:**

- A decorative visual may be `aria-hidden`, but **every fact it shows must also appear in visible
  caption or prose text**, data-sourced from the same field. Decorative markup is presentation,
  never the sole carrier of information.

**Analytics visuals** (same rules, extended):

- Hand-rolled **static inline SVG**: no chart library, no animation or transitions (reduced-motion-
  safe and screenshot-deterministic).
- Colours only from tokens; all geometry derived from data at render time, never hardcoded.
- Interaction is a couple of delegated listeners with data-attributes.
- Analytics data ships as per-version diff-only overlays on a single EX-level dataset (ADR-0004).
- New browse controls keep the **default view byte-identical** to the data order (default sort =
  data order), so pinned search and screenshot contracts survive.
- Narrow viewports get block-scroll wrappers, never page overflow.

**Explanatory examples:**

- Explanatory content must be written as **one** representative, rules-valid example of **how the
  game is actually played** — not as an enumeration of every generated outcome, and not as a
  transcription of the generator's internals.
- For the run path: one example board for one Classic segment (badge 1 → Gym 2), laid out the way
  the in-game board is laid out (start line, room columns of 1–3 branching lanes, the always-empty
  split column, the boss), with prose describing the player's own loop — a segment rolls per badge,
  you walk left → right choosing lanes, rooms are optional, the board re-rolls after each boss.
- The example is hand-authored, contains no RNG, and is machine-validated against
  `data/adventure.json`'s `placement` rules (lane wiring, one-per-path caps, dens bounds, badge
  gating) so it can never drift into an illegal draw.

## Alternatives considered

- **Keep prose as the carrier of structure and add charts alongside** — loses the point of #31 and
  doubles maintenance.
- **Hand-draw each visual in the page script / inline SVG literals** — silently drifts from
  `data/*.json` and from the cited game code.
- **Generate visuals at build time** — barred by the zero-dependency / no-build-step rule (ADR-0001).
- **A chart library** (Chart.js, D3) — barred by zero-dependency, ES5 and screenshot determinism.
  Recorded as a constraint, not as a discussion (see Caveats).
- **Animated visuals** — would break the reduced-motion and screenshot policy (§7).
- **Drop `aria-hidden` and let screen readers walk the grid** — noisy and unreadable for an 8-cell
  cycle strip; **`role="img"` + alt text instead of captions** — does not help, because the
  information is structural, not a single description.
- **Per-page chart viewers** instead of one hand-rolled component.
- **Index-deriving or deriving everything into the default view** — would break the pinned literals
  and the default-view contract.
- **A third scatter chart** — deferred; the issue asked for two (scope guard).
- **Dumping the full placement table** instead of an example — rejected by the same owner directive.
- **Attempt 1, a single representative-looking static chain per segment** — rejected by the issue
  itself as "not representative".
- **Attempt 2, 14 rows of columns × lanes mini-grids** — rejected as an "absolute mess" that
  re-committed the enumeration error; it read "like data, not like a path".
- **A live, RNG-generated path in the page** — not recorded as proposed, but it would break the
  deterministic screenshot grid and every pinned count.

## Consequences

- **Positive:** Every number on screen is reproducible from a data field and its citation.
- **Positive:** Version overlays fall out for free, because rendering reads the active edition's
  fields (ADR-0004).
- **Positive:** Screen-reader users and search users see every visual's content (ADR-0008's
  coverage rule depends on it).
- **Positive:** The example can never silently become an illegal path.
- **Positive:** Seven pages' prose shrank hard.
- **Trade-offs:** Page scripts grew substantially (e.g. `+164` lines in `safari.js`), and each new
  visual is now paid for per feature: a DESIGN.md §6 component row, a smoke assertion, and a
  caption.
- **Trade-offs:** Captions duplicate what the graphic shows — deliberate, small visible redundancy.
- **Trade-offs:** Representativeness is a product judgement, not a property of the code. The owner
  rejected two competent (agent-driven) answers to #119; this ADR is what remains of the argument.
- **Trade-offs:** The single example must be re-derived and re-validated whenever the placement
  rules change.
- **Trade-offs:** The loop will still happily over-produce diagrams unless this rule is written
  down and read every time.

## Where it lives today

- `site/js/pages/*.js` — each visual reads named data fields (`placement`, `ladder.stages`,
  `cycles`, `score.terms`, `eviction`, `stack.caps`, `typeChart`); `gameplay.js` carries the
  example path board; `pokedex.js` carries `#dex-typechart` and `#dex-radar`.
- `site/js/pages/hub.js` — `cycleStrip()`, whose caption is built from the same `cycles` field as
  the `aria-hidden` rows, with a comment saying why.
- `test/ui/smoke.test.mjs` — every selector assertion carries a `why:` string naming the source
  field and the expected count, so drift fails the suite.
- `test/gameplay-run-data.test.mjs` — the rules-validation guard over the example draw.
- `test/ui/pokedex-analytics.test.mjs`, `test/pokedex-typechart.test.mjs`,
  `test/pokedex-catalog.test.mjs`, `test/ui/pokedex-viz.test.mjs`.
- `data/pokedex.json` — top-level `typeChart` with its `vanilla` diff-only overlay.
- `site/css/DESIGN.md` §5.1 (the one hand-authored board), §6 (component rows), §7 (no motion),
  §8 (accessibility).

## Caveats

- **The library alternatives are constraints, not a discussion.** Chart.js/D3 and animation were
  ruled out by the repo's own recorded constraints (zero dependencies, ES5, screenshot determinism,
  reduced motion) — no digest records anyone arguing them out. Present them as the options the
  constraints closed, not as considered-and-rejected decisions.
- **The heatmap layer itself is not the surviving decision.** It was later replaced by the numeric
  readout (issues #179/#185), which is why catalog entry ADR-20 did not become an ADR. The rule that
  survives is "data-derived, static, tokens-only, no motion" — **not** "heatmap". Do not cite the
  heatmap as the thing this ADR decided.
