# ADR-0016: Make functional forms first-class Pokédex entries, addressed by name-slug entry keys

> Every Pokédex entry — base record or functional form — is browsable, linkable and deep-linkable
> in its own right, addressed by `#rec-pokedex-<id>~<name-slug>`, with `functional: true` a data
> fact owned by the extractor.

- **Status:** Accepted
- **Date range:** 2026-11-27 → 2026-12-10
- **Category:** ux / data-model
- **Sources:**
  - git `488e9dc` (content), merged `62171df` (PR #176, 2026-11-28, issues #171/#173/#174) —
    the entry-model browse pipeline and the extractor's `functional` flag.
  - git `5c5e3b1` (PR #185 merge, `issues/179-type-matchups`) — the record-keyed design, later
    reversed.
  - git `ba3f157` (PR #187, 2026-12-10) — entry-keyed URLs reversing PR #185's D6.
  - Issue #174 ("current sort is based the base form only"); issue #179 (re-opened: forms "are not
    being treated as individual Pokemon in their own right"; scope widened site-wide).
  - Session digest `2026-11-27T02:05:57Z…part01` (Task 1/2 dispatches); `…part03` [2026-12-08
    09:29 reopen comment → 2026-12-09 PR 7 plan].
  - `site/js/render.js` (`ROGUE.formKey`), `site/js/pages/pokedex.js` (`buildEntries`,
    `entryField`), `test/ui/pokedex-form-detail.test.mjs`, `test/fixtures/`.
- **Related:** Assumes ADR-0004 (Vanilla is a strict no-op — every record carries `forms: []`),
  ADR-0002 (`functional` is a data-owned fact the build validates, not a renderer re-derivation),
  ADR-0011/ADR-0012 (the form sprite/roster pipeline; `exEvoRosters`; the 283→271 functional
  count shift), ADR-0014 (the hash contract this scheme extends — the detail strip must never
  write the hash), and ADR-0008 (search membership was decided against by measurement below).

## Context

The browse pipeline sorted and grouped by base form only (issue #174): alternate forms were
invisible to sorting, grouping and the search results' ordering. And "functionally different from
the base form" had been a judgement that could be re-derived in JS — exactly the kind of fact that
drifts silently from the data (the ADR-0002 lesson). On reopening, issue #179 the owner widened
the scope: forms "are not being treated as individual Pokemon in their own right".

Scout measurements on the December pass proved the pieces were already there and thrown away:
the site computed entry keys (`charizard~0`, present on every tile as `data-dex-entry`) and
discarded them at the `href`. Against the current tree, 271 forms of 474 are flagged
`functional`, and 1025 records + 271 functional forms = 1,296 entries; of those, all 271
functional forms had no reachable detail URL at all. Separately, 135 forms across 87 records are
differently typed from their species — matchups unreachable under PR #185's D6, which keyed the
matchup field to the record rather than to the entry. That design was merged (`5c5e3b1`) and then
reversed by this ADR's implementation (`ba3f157`); the data itself falsified it.

## Decision

- **Browse and detail operate on ENTRIES, not records.** Every functional form yields its own
  entry with its own stats, typing, matchups and description. Species-only facts stay on the
  record; `entryField()` is the single form-inheritance resolver (replacing hand-rolled fallbacks
  in `buildEntries`). Sorting, filtering and grouping operate on entries.
- **A form's URL is `#rec-pokedex-<id>~<name-slug>`.** The slug is derived from the form's display
  name (lowercase, non-`[a-z0-9]`→`-`, collapsed, trimmed) and is **never an array index**:
  `forms[]` order is extractor-determined, and an index in a public URL would silently repoint
  shared links at a different Pokémon if data ever shifts. Injectivity of entry keys is a data
  invariant, guarded per record.
- **Routing is one rule, not two.** A bare `#rec-pokedex-<id>` resolves to the base entry; a key
  the active build's dataset lacks clears to the overview. Vanilla is a strict no-op — proven
  across all 386 vanilla articles (every record carries `forms: []`).
- **`functional: true` is a data fact written by the extractor, never re-derived by the renderer.**
  A form is flagged iff it differs from the base record's top-level (EX) values in the flagged
  field set. The 21 name-only forms (no `types` array, so field equality fails) are flagged by
  rule — an accepted, extractor-documented consequence, not a bug to patch downstream.
- **Search was decided against by measurement.** `pushForms` already pushes every form name
  unfiltered into the haystack, so adding per-form entries would have contributed zero query
  coverage for +27% index size and four reversed test pins. This is the closed-haystack posture
  (ADR-0008) applied to forms: forms are reachable by browsing and deep links; they are not a
  search-index surface.
- **Nine test pins that had pinned the bug were reversed**, each replaced with a
  captured-diff guard. Five pre-change detail captures are committed under `test/fixtures/`
  (192K) as a byte-identity guard, because the generator cannot be re-run after merge —
  mutation-tested in both drift directions.

## Alternatives considered

- **Record-keyed fields** (PR #185's D6) — reversed; the data itself falsified it (135
  differently-typed forms across 87 records had unreachable matchups).
- **Index-based form keys** (`forms[0]`, `forms[3]`) — rejected: would silently remap shared
  links if `forms[]` order ever shifts across a data refresh.
- **The scout's option (b)** — a full information-architecture overhaul — rejected on its
  citation problem: a new IA would not carry the record-level `source` citations the provenance
  contract requires (ADR-0003).
- **Per-form search indexing** (+271 entries) — rejected by measurement: zero coverage gain
  (form names were already unfiltered in the haystack) for +27% index size and four reversed
  pins.
- **Keeping base-form-only sorting** — the original complaint (#174); rejected by the scope
  widening itself.
- **Re-running the generator after merge to regenerate the captures** — impossible post-merge;
  hence the committed fixtures.

## Consequences

- **Positive:** Form-aware sorting, grouping and deep links: a form is now a shareable,
  build-independent destination under either build.
- **Positive:** The extractor is the single authority on form equivalence — testable by stripping
  the flag and deep-diffing `data/pokedex.json`.
- **Trade-offs:** Nine test pins had to be reversed and replaced with captured-diff guards; the
  fixtures are 192K of committed binary that a future data refresh must not silently break.
- **Trade-offs:** The name-only edge is a rule with visible oddity — 21 forms render as
  "differently typed" than their base. Fixing that ad hoc without touching the extractor would
  re-break the single-authority invariant (ADR-0002).
- **Trade-offs:** The entry-key scheme constrains every future detail surface — `#rec-<stem>-…`
  is now two keys in one (record or entry), not one key.

## Where it lives today

- `scripts/extract/pokedex.mjs` — the `functional` rule block and `formIsFunctional` (the
  `isNameOnly` predicate exists only as a local test helper, e.g. `test/ui/form-sprites.test.mjs`).
- `site/js/render.js` — `ROGUE.formKey` (slug derivation; the docblock records the half-one /
  half-two anchor contract).
- `site/js/pages/pokedex.js` — `buildEntries`, `entryField`, form-entry rendering.
- `data/pokedex.json` — `forms[]` with `functional` flags (271 flagged, current tree).
- `test/fixtures/` — the five committed pre-change captures (`pr7-base-detail`).
- `test/helpers/rogue-sandbox.mjs`, `test/ui/pokedex-form-detail.test.mjs` — the entry-model
  surface.

## Caveats

Session logs for the 2026-12-07 → 12-10 window are not covered by the session evidence; the
rationale here rests on digest part03, the reopen comment, scout pass 9 measurements and the
merge-commit message. The drafters re-verified the load-bearing numbers against the current tree
(`ea87a64`, 2026-12-10): 271 `functional` forms of 474; 1025 records + 271 functional forms =
1,296 entries; 135 differently-typed forms across 87 records; PR #185 merged at `5c5e3b1` and was
reversed by `ba3f157` (PR #187). The 271→283 shift between the early drafting passes and the final
count is explained by ADR-0012's mega-roster work (name-only megas no longer exist), landed in
between — the same work reduced the name-only-form count from 35 to 21, and early "283/486"
figures predate it. The "search decided by measurement"
claim rests on the scout measurement as recorded in the digest, not on a re-run in this draft.

One more nuance worth keeping in mind: the entry model landed in two steps nine days apart
(PRs #176 and #187), and PR #185 was merged in between the two — the reversal is therefore a
second decision, not a revert of a single failed change. Future maintainers should read the
sequence (dispatch → D6 design → merge → reopen → entry keys) as two successive judgements
correcting one another, not as one decision that wobbled.
