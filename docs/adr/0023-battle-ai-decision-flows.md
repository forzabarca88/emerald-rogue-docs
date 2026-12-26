# ADR-0023: Rebuild the Battle AI section as full-width decision flows, adding `stages` and `flow`

> The Battle AI section keeps its question-first records, its mechanics-page
> placement and its `data/ai.json` single source, but its presentation is
> rebuilt: the card grid and the factor table that issue #227 shows overflowing
> at every width are replaced by a full-width stacked section, factors render
> as stacked rows with a signed text delta badge, and two new data-derived
> visual fields, `stages` (sequential pipelines) and `flow` (decision
> branches), carry the switching, gimmick and team-generation stories that
> issue #221 still leaves undocumented. The record set grows from 11 to 15
> with a named EX-only set, while exactly one worked example and exactly one
> short prose block are retained.

- **Status:** Accepted
- **Supersedes (in part):** ADR-0021 (the presentation: the
  `.grid.mech-grid` card layout and the `.table` factor rendering, and the
  record-visual shape that went with them; ADR-0021's question-first
  framing, `data/ai.json` single source, one worked example, one prose
  block and citation idiom are retained and restated below) and ADR-0020
  in part (the card-and-table presentation carried forward through
  ADR-0021; its placement decisions, the `#mech-ai` section on the
  mechanics page, the `data/ai.json` bundle, the 7-chip structure and the
  Vanilla/EX overlay idiom, remain Accepted)
- **Date range:** 2026-12-22
- **Category:** data-model / ux
- **Sources:**
  - GitHub issue #227, "Ugly scroll bars in page": the Mechanics `#mech-ai`
    section shows three AI factor cards, each with a visible horizontal
    scrollbar, squeezed text and a row about 414px tall. Reproduced on the
    built site: `.table` in `site/css/components.css` is
    `display: block; overflow-x: auto` with a constant 329px intrinsic
    width, while the card content box measures 200px at 1056/1280px and
    288px at 360px, so the scrollbar appears at every width. The document
    itself does not scroll horizontally; the scrollbars are internal to
    `.table`. There is no `#mech-ai` override in `site/css/pages.css`.
  - GitHub issue #221, reopened twice. Latest owner direction: the section
    is not comprehensive enough and the UX is cramped; forced switch
    after a faint, Tera, Z moves and the like are missing, and the owner
    prioritised "building the correct thing" and expressly allowed
    changing the ADR and design choices. The original ask (switching,
    move selection, team generation, visual delivery over walls of
    text) is unchanged.
  - Implemented evidence: commit `6c47115` (PR #229, merge `819c791`,
    2026-12-24), "feat: battle AI decision flows and mobile Pokedex
    disclosure (#221, #227, #228)" — the `data/ai.json` rebuild,
    `site/js/pages/mechanics.js` (`aiStages()`, `aiFlow()` and
    `aiFactorRows()`), the page-scoped `#mech-ai` CSS in
    `site/css/pages.css`, and the rewritten `test/ai-content.test.mjs`
    (the 15-record contract) with the new `test/ui/ai-layout.test.mjs`
    layout guard. The root-cause measurements above (329px intrinsic
    table width against 200px/288px card content boxes) are the
    pre-change reproduction that this commit removes.
  - Measured shipped state: `data/ai.json` carries 1 prose block and
    15 records in the Decision's order; 37 `factors` rows on 6 records,
    two 5-step `steps` strips, `stages` only on `ai-teams` (11 stages)
    and `flow` on the five branching-decision records (7, 10, 9, 10 and
    8 branches). `npm run verify:citations` passes over the shipped data
    (2,853 source fields checked, 0 failed). The `ai-layout` guard pins
    the end state: no descendant of `#mech-ai` scrolls horizontally and
    the document does not overflow at 360, 390, 1056 and 1280px in
    either build.
  - The vendored game source at the pinned baselines
    (`references/pokeemerald-rogue`, Vanilla `5ccb74cf1ef2c0349dfa5d70883b030bbc9ff803`
    and `origin/expansion` EX `a6adfcf18d7eaf99c2803e4b0bc04eca7af2f014`,
    per `scripts/verify/baseline.json`) for the switching, gimmick and
    team-generation code behind the new records; every shipped citation
    is re-verified against those baselines by `verify:citations`.
- **Related:** Supersedes in part ADR-0021 and ADR-0020 (presentation and
  record-visual shape only). Assumes ADR-0002 (the per-system
  `data/*.json` file as the single source of truth, enforced by the
  build), ADR-0003 (every fact pinned to the game repo at a recorded
  baseline), ADR-0004 (the per-record Vanilla/EX `versions` plus
  string-sided `differences` overlays, extended here to per-entry
  `versions` on `stages` and `flow` as it already is on `factors`),
  ADR-0008 (the closed, edition-scoped search haystack: `stages` and
  `flow` text is indexed, the structured `delta` numbers are not),
  ADR-0010 (data-derived visuals with exactly one representative
  example, the worked-example record) and ADR-0012 (only what the
  player can reach is documented). Interacts with ADR-0005 (`DESIGN.md`
  §6 entries for the new page-scoped visuals land with the renderer)
  and ADR-0006 (the layout and contract guards run against the built
  artifact in a real browser) and with ADR-0014 (the retained 7th
  `.section-nav` chip is the shared section-navigation component).

## Context

ADR-0021 fixed the framing the owner rejected in ADR-0020: every record
became a player question, scored evidence became a `factors` table
inside the card, and the prose collapsed to one orienting block. The
framing is right and is kept. The presentation is the problem.

Issue #227 is the ADR-0021 presentation failing at its own contract
widths. A factor table has three fixed columns (Factor / Score change /
Notes) and long Notes cells set a 329px intrinsic width that a
`repeat(auto-fill, minmax(240px, 1fr))` card grid cannot give it: the
card content box is 200px on desktop and 288px on a phone, so every
factor card scrolls horizontally internally, at every viewport, in
both builds. The grid has no `min-width: 0` escape, and no
`#mech-ai`-scoped CSS exists to widen the section. Hiding the scrollbar
would hide the symptom and keep the squeezed, unreachable text. The
layout itself has to change, and the table inside a card is the layout
that needs replacing, not the shared table component other pages use
intentionally.

Issue #221 is the content half of the same rebuild. The current 11
records document move choice, status moves, hazards, low HP, randomness,
voluntary switching, switch-in selection, teams in outline, and the
no-trainer-items override. They do not document the forced switch
after a faint (mentioned only as one clause of the switch-target
record), none of the EX gimmick decisions (Tera, Dynamax, Z moves,
Mega and Ultra Burst are absent except for one mention of a gimmick
slot in the teams record), or the team-generation numbers behind the
outline. The owner reopened the issue twice and said to build the
correct thing, which in practice means the switching, gimmick and
team stories need shapes the current data model cannot carry: a
sequential pipeline with detail per stage, and decision branches where
the outcome depends on a condition and a version-scoped threshold. The
current model has short `steps` strings and scored `factors` rows only.
This record adds exactly two fields to carry the missing stories, and
no more.

## Decision

- **Supersession is presentation-scoped; placement is unchanged.**
  `#mech-ai` remains the mechanics page's seventh section with the same
  7-chip `.section-nav` strip (ADR-0014), the same `data/ai.json`
  bundle entry, the same `card()` rendering path (preserving
  `rec-ai-<id>` deep-link ids, the version badge, `diffNote` and
  `citeHtml`), and the same Vanilla/EX overlay idiom (ADR-0004). Only
  how the section lays out its records and visuals changes, plus the
  two new data fields and the expanded record set below. ADR-0020 and
  ADR-0021 are left unedited.
- **The single source and its idioms are retained.** `data/ai.json`
  stays the only source for this section (ADR-0002), validated by
  `scripts/build.mjs` like every other content file. The record idioms
  are unchanged: `id` / `name` / `description` (the direct answer) /
  `versions` / optional string-sided `differences` / `source` in the
  house citation idiom, with factor rows citing their line references
  inside their `note`. `steps` stays `steps: string[]` (a short,
  unscoped label strip); no version-scoped step-object shape is
  introduced by this record (see the `ai-forced-switch` bullet). The
  two new fields are the only data-model additions.
- **Full-width stacked section; factors as stacked rows.** The
  `.grid.mech-grid` wrapper around the `#mech-ai` records is removed.
  Records render as a full-width stacked list inside the section: each
  record is a block-level article at the section's content width, no
  card grid, no `minmax(240px, 1fr)` columns. CSS for the section is
  page-scoped only, under `.page--mechanics #mech-ai` in
  `site/css/pages.css`, with `minmax(0, 1fr)`-style track sizing where
  any inner track is needed. Shared components stay untouched:
  `.table`, `.grid` and `.card` in `site/css/components.css` are not
  modified, and `ROGUE.table` is no longer used for AI factors. This is
  a layout change, not a scrollbar treatment: no `scrollbar-width: none`,
  no `overflow` masking, no type shrinking to squeeze the table into a
  card. The fix is verified by a layout guard (new
  `test/ui/ai-layout.test.mjs`, PLAN step 6): no descendant of
  `#mech-ai` may have `scrollWidth > clientWidth + 1` and the document
  `scrollWidth` must not exceed `innerWidth`, at 360, 1056 and 1280px,
  in both builds.
- **`factors` render as stacked rows with a text delta badge.**
  `aiFactors()` is replaced by `aiFactorRows()` in
  `site/js/pages/mechanics.js`. Each row renders, in order, a signed
  delta badge, the row `label`, and a wrapping `note`. The badge text
  is always present and is the sole carrier of the sign meaning:
  `+N` for a positive integer `delta`, `−N` (U+2212 minus sign, never
  an em-dash) for a negative one, `0` for an explicit zero, and the
  fixed text `No fixed delta` when the row carries no `delta` (the
  coin-flip, guess and simulation rows, whose `note` carries the
  wording instead). A sign-tinted badge class may decorate the badge
  but is redundant: colour alone never carries meaning, and a badge
  with no text, or a bare `+`/`-` glyph, is a contract violation. The
  row shape is unchanged from ADR-0021: `{ label, delta?, note?,
  versions? }`, `delta` an integer when present, `note` required when
  `delta` is absent, `versions` a non-empty subset of `["vanilla",
  "ex"]` when present. Rows are version-filtered exactly as before:
  omit `versions` and the row belongs to both builds; present
  `versions` and the row renders only under the listed builds.
- **`stages` is the sequential-pipeline field.** Added for processes
  that run stage by stage, where each stage needs more than a short
  label. Shape, closed:

  ```
  stages: Array<{
    label: string;    // required, non-empty: the short stage name
    detail: string;   // required, non-empty: what the stage does or produces
    versions?: Array<"vanilla" | "ex">;  // optional, non-empty subset when present
  }>
  ```

  `stages` is an array of at least 2 entries, rendered in array order
  as a numbered, full-width pipeline (label, then wrapping detail).
  No other keys are permitted. Version filtering is identical to
  `factors`: omit `versions` and the stage belongs to both builds;
  present `versions` and the stage renders only under the listed
  builds. If filtering empties the array, no pipeline renders. Every
  `stages`-carrying record that renders under both builds must have at
  least one stage visible under each build. Binding allocation:
  `stages` is used by `ai-teams` (the generation pipeline: trainer
  pick, level, IVs, party count, species query, preset, reorder, flag
  assembly, and the EX special-mon stage scoped `versions: ["ex"]`).
  No other record in the 15-record set carries `stages`. `stages` is
  not a replacement for `steps`: `steps` stays the short label strip
  on the two pipeline records that already use it.
- **`flow` is the decision-branch field.** Added for decisions where
  the outcome depends on a condition (including a version-scoped
  threshold) rather than on a score. Shape, closed:

  ```
  flow: Array<{
    condition: string;  // required, non-empty: the test or trigger
    outcome: string;    // required, non-empty: what happens
    note?: string;      // optional, non-empty when present: qualification
    versions?: Array<"vanilla" | "ex">;  // optional, non-empty subset when present
  }>
  ```

  `flow` is an array of at least 2 entries, rendered in array order
  (decision order, priority, or fallback order) as condition then
  outcome, with the `note` underneath when present. The condition and
  outcome are separate text segments: a decorative arrow may join
  them visually but never replaces the outcome text. No other keys
  are permitted, and `flow` carries no `delta` (scored branches
  belong in `factors`). Version filtering is identical to `factors`:
  omit `versions` and the branch belongs to both builds; present
  `versions` and the branch renders only under the listed builds. If
  filtering empties the array, no flow renders. Binding allocation:
  `flow` is used by `ai-forced-switch`, `ai-switch-target`,
  `ai-terastallize-dynamax`, `ai-z-moves` and `ai-mega-ultra-burst`
  (the five branching-decision records). No other record in the
  15-record set carries `flow`.
- **Card inner order and the two retained step strips.** The card
  inner markup is emitted in one canonical order:
  `aiSteps(r) + aiStages(r) + aiFactorRows(r) + aiFlow(r)`, so a
  pipeline or strip always precedes scored evidence, which precedes
  branch outcomes. The two existing `steps` records keep their 5
  steps each (`ai-how-moves-are-chosen`, `ai-switching`) under both
  builds. `steps` entries stay plain strings: build-specific steps
  are expressed with version-scoped `flow` or `factors` entries, or
  in record `differences`, never by scoping a step string.
- **The record set is 15, in this exact order.** The existing 11 keep
  their relative order; the four new records insert as shown:

  | # | id | New? | Builds |
  |---|---|---|---|
  | 1 | `ai-how-moves-are-chosen` | retained | both |
  | 2 | `ai-worked-example` | retained | both |
  | 3 | `ai-status-moves` | retained | both |
  | 4 | `ai-hazards-field` | retained | both |
  | 5 | `ai-rival-low-hp` | retained | both |
  | 6 | `ai-your-mon-low-hp` | retained | both |
  | 7 | `ai-random-ties` | retained | both |
  | 8 | `ai-switching` | retained | both |
  | 9 | `ai-forced-switch` | new | both |
  | 10 | `ai-switch-target` | new use of `flow` | both |
  | 11 | `ai-terastallize-dynamax` | new | EX only |
  | 12 | `ai-z-moves` | new | EX only |
  | 13 | `ai-mega-ultra-burst` | new | EX only |
  | 14 | `ai-teams` | retained | both |
  | 15 | `ai-no-items` | retained | both |

  Order justification: move choice first (records 1 to 7), because
  that is where players look first and where the worked example and
  the randomness explanation belong, preserving the ADR-0021
  question order that deep links already point at. Switching next
  (records 8 to 10), kept contiguous because the forced switch is
  the same decision as voluntary switching with a different trigger
  and a different switch-in threshold (1 hit to KO after a faint
  versus 2 when voluntary, in EX), and target selection is downstream
  of both: separating the forced switch from its neighbours would
  make the threshold contrast illegible. The EX gimmicks next
  (records 11 to 13), grouped because they are the EX-only block and
  because they are post-choice upgrades the player sees after the
  move decision, not a second move-choice story: Tera and Dynamax
  first as the scored pair with a shared gimmick slot, then Z moves
  (a post-choice upgrade with refusal conditions), then Mega and
  Ultra Burst (bare eligibility that pre-empts the others, with no
  scoring to show). Record order follows player recognition and
  scoring involvement, not controller dispatch order; the dispatch
  order (Z, then Mega, then Ultra Burst, then Dynamax, then Tera)
  is preserved inside the `flow` entries where it belongs. Teams
  before no-items last (records 14 to 15), as before: team generation
  builds the trainer, and the no-items override is the final
  pre-battle adjustment applied to that trainer.
- **The both-builds rule is relaxed for exactly three records.**
  `ai-terastallize-dynamax`, `ai-z-moves` and `ai-mega-ultra-burst`
  carry `versions: ["ex"]` and render only under EX. Every other
  record carries `versions: ["vanilla", "ex"]` (in that order). The
  EX-only records omit `differences` entirely: whole-record absence
  under Vanilla is the difference, and a `vanilla`-sided string would
  have nothing to contrast. Vanilla-absence claims inside their
  descriptions are written only where the research ledger carries
  repo-wide evidence for absence, never from the absence of a Vanilla
  function alone. `ai-forced-switch` is a both-builds record: the
  forced-switch decision exists in both builds, so its
  build-specificity lives in version-scoped `flow` entries (and in
  version-scoped `factors` entries if the record carries factors).
  It carries `flow` as its binding visual; `steps` and `factors` are
  permitted on it only where the ledger supports them, and `steps`
  entries remain unscoped strings per the bullet above.
- **Exactly one worked example, with its arithmetic preserved.**
  `ai-worked-example` stays the section's single representative
  example (ADR-0010) at position 2, with exactly 4 factor rows and
  exactly one delta-less row: Earthquake and Rock Slide each `+5`
  (105 in EX, 104 in Vanilla, carried in their notes, tied at the
  top), Swords Dance `+2` (102), and Toxic with no `delta` (stays at
  100 in both builds). No second worked example is added for
  switching, gimmicks or teams; those stories are told with
  `flow`/`stages` and `factors` only.
- **Exactly one prose block, at most 120 words.** The
  `sixty-second-version` block (id and heading unchanged) stays the
  section's only orienting prose, capped at 120 words by the
  contract test, exactly as in ADR-0021.
- **Search indexing follows the new fields.** The `ai` entry in
  `RECORD_EXTRACTORS` in `site/js/search-index.js` folds
  `stages[].label` and `stages[].detail` and
  `flow[].condition`/`flow[].outcome`/`flow[].note` into the record
  haystack, edition-scoped by each entry's `versions` (omitted
  `versions` indexes under both builds), and keeps the structured
  `delta` numbers out of the haystack (ADR-0008), exactly as it does
  for `factors` today.
- **Content is ledger-only, and the guards are red-first.** Every
  content claim in the four new records and the rewrites of
  `ai-switching`, `ai-switch-target` and `ai-teams` is written only
  from the research ledgers for steps 2 to 4, each ledger entry
  verified against `references/pokeemerald-rogue` at the pinned
  baselines. Unverified details stay qualitative or are omitted;
  research gaps block the content batch, not the renderer. The
  contract test (`test/ai-content.test.mjs`) is rewritten to pin the
  15-record order, the named EX-only set, the `stages` and `flow`
  shapes and allocation, and the retained factor/step/example/prose
  rules, and the UI smoke pins move from `.table` selectors to
  factor-row and delta-badge selectors; both are written red-first
  against the pre-change data and renderer, as is the new
  `test/ui/ai-layout.test.mjs` layout guard. The renderer skeleton
  (PLAN step 8) is proven green on the existing 11 records before
  any content batch lands.

## Alternatives considered

- **Splitting into one issue per PR (fix #227 first, then #221).**
  Rejected: a #227-only PR would build a card-and-table fix that the
  #221 rebuild then discards, doubling the renderer and contract
  work and shipping a presentation this record deliberately removes.
  One branch, one PR, one renderer, one contract rewrite closes both
  issues against the same final shape.
- **A scoped `.table` CSS fix under `#mech-ai`.** Rejected: the
  329px intrinsic width is set by the long Notes cells, so shrinking
  type or forcing table layout still squeezes the notes at 360px and
  keeps the horizontal-scroll model the player sees. The defect is
  the three-column table inside a narrow card, not a missing
  override; the stacked row removes the fixed-column pressure at the
  source.
- **Hiding the scrollbars (`scrollbar-width: none` or similar).**
  Rejected: cosmetic only. The content remains clipped and
  unreachable by scrolling, and the layout guard (no descendant with
  `scrollWidth > clientWidth + 1`) still fails. A fix that passes by
  hiding the evidence is not a fix.
- **A global `.table` change.** Rejected: `.table` and `.grid` in
  `components.css` are used intentionally by other pages (for
  example the Pokedex), where the auto-scroll table is the contract.
  Changing their intrinsic or overflow behaviour to suit one section
  risks regressions everywhere else. The AI section opts out of the
  component for its factors; the component itself is untouched.
- **A new `ai.html` nav page.** Rejected again, for the same
  reasons ADR-0020 and ADR-0021 recorded: a 12th shell, an 11th
  nav link on every page, sitemap, canonical, disclosure and search
  page-map upkeep for one system-sized topic. The owner kept the
  mechanics-page placement, and the presentation rebuild does not
  reopen it.
- **An interactive move simulator or chatbot.** Rejected: the site
  is zero-dependency, build-time rendered and deterministic by
  contract (ADR-0001, ADR-0010). A simulator would need a damage
  model the data does not carry and would turn cited facts into
  computed claims. `flow` and `stages` state the decisions as data;
  they do not simulate them.
- **Giving every record a `stages` or `flow` array, or reusing
  `steps` with objects.** Rejected: the fields exist for the stories
  that need them. A uniform visual on all 15 records would repeat
  content, bloat the data file, and dilute the pipeline and branch
  shapes into generic lists. `steps` stays the short label strip it
  already is.

## Consequences

- **Positive:** issue #227 is fixed by construction, not by
  cosmetics: there is no internal scroller left to hide, and the
  layout guard fails the suite if one returns at any tested width
  or in either build. Factor rows read as signed badges with
  wrapping notes at 360px, with the sign carried by text rather
  than colour.
- **Positive:** issue #221's missing stories become
  deep-linkable, data-derived visuals: the forced switch and its
  version-scoped thresholds, the switch-in fallback chain, the three
  EX gimmick decisions, and the team-generation pipeline each get a
  `flow` or `stages` visual instead of a paragraph. The section
  answers "what happens when..." as well as "how much did that
  move score".
- **Positive:** the data-file pattern, the build gate, the search
  indexing and the prose-style sweep stay uniform (ADR-0002): the
  redesign is a data rewrite plus local renderer helpers
  (`aiFactorRows`, `aiStages`, `aiFlow`) and page-scoped CSS, with
  no new page, no new shared component and no new CSS contract
  beyond the DESIGN.md §6 entries added with the renderer.
- **Trade-offs:** the record count grows 11 to 15, and three
  records disappear under Vanilla, so the Vanilla view is shorter
  than the EX view by design; the toggle now changes the record
  set, not just row sets, which the smoke fixture guard and the
  responsive toggle-sensitive pins must account for.
- **Trade-offs:** a second and third per-entry filtering layer
  (`stages` and `flow` `versions`, beside `factors` and the record
  level) must be read together when editing a record. The contract
  test pins at least one visible entry per field per build for
  both-builds records, so a refactor cannot silently hide a visual
  in either build.
- **Trade-offs:** ADR-0021's "Where it lives today" is partly stale
  as a result (11 records, `.table` factor rendering, 6 factor
  tables, `aiFactors()`): that is the standard supersession caveat,
  and ADR-0021 is left unedited. This record's "Where it lives
  today" below describes the implemented tree.

## Where it lives today

As implemented: 15 records in the Decision's order, full-width
stacked factor rows, `stages` on `ai-teams` only, `flow` on the
five branching-decision records, and the three EX-only gimmick
records rendering only under EX. `npm run verify:citations`
passes over the shipped data (2853 source fields checked).

- `data/ai.json`: the one `sixty-second-version` prose block (at
  most 120 words) and the 15 records in the Decision's order:
  `ai-how-moves-are-chosen`, `ai-worked-example`, `ai-status-moves`,
  `ai-hazards-field`, `ai-rival-low-hp`, `ai-your-mon-low-hp`,
  `ai-random-ties`, `ai-switching`, `ai-forced-switch`,
  `ai-switch-target`, `ai-terastallize-dynamax`, `ai-z-moves`,
  `ai-mega-ultra-burst`, `ai-teams`, `ai-no-items`. Six records
  carry 37 `factors` rows in total and two carry 5-step `steps`
  strips each; `stages` appears only on `ai-teams` (11 stages) and
  `flow` only on the five branching-decision records (7, 10, 9, 10
  and 8 branches respectively). The three EX-only records
  (`ai-terastallize-dynamax`, `ai-z-moves`, `ai-mega-ultra-burst`)
  carry `versions: ["ex"]` and omit `differences`; every other
  record carries `versions: ["vanilla", "ex"]`. Every record
  carries a `source` in the house citation idiom.
- `site/js/pages/mechanics.js`: the 7th section (`#mech-ai` after
  Legacy Campaigns) rendered as a full-width `.mech-ai__list`, with
  `aiFactorRows()` (signed text delta badge, wrapping note),
  `aiStages()` and `aiFlow()` beside the retained `aiSteps()`,
  slotted into the card via
  `card(r, 'ai', aiSteps(r) + aiStages(r) + aiFactorRows(r) + aiFlow(r))`.
  The `.grid.mech-grid` wrapper and `ROGUE.table` factor rendering
  are gone.
- `site/css/pages.css`: page-scoped `#mech-ai` stacked record,
  factor-row (`.ai-factors` / `.ai-factor` / `.ai-factor__delta`),
  pipeline (`.ai-stages` / `.ai-stage`) and flow (`.ai-flow` /
  `.ai-flow__branch`) styles under `.page--mechanics #mech-ai`
  only. `site/css/components.css` (`.table`, `.grid`, `.card`) is
  intentionally untouched.
- `site/css/DESIGN.md` §6: entries for `.mech-ai__list`, the
  `.ai-factors` / `.ai-factor` / `.ai-factor__delta` rows, the
  `.ai-stages` / `.ai-stage` pipeline and the `.ai-flow` /
  `.ai-flow__branch` visuals.
- `site/js/search-index.js`: the `ai` extractor folding
  edition-scoped `stages` (`label` + `detail`) and `flow`
  (`condition` / `outcome` / `note`) text into the record haystack,
  keyed by each entry's `versions`; the structured `delta` numbers
  stay out of the haystack.
- `test/ai-content.test.mjs`: the 15-record contract in page
  order, the named EX-only set, the `stages`/`flow` shapes and
  allocation, and the retained factor, step, worked example and
  prose rules.
- `test/ui/ai-layout.test.mjs`: no descendant of `#mech-ai` with
  `scrollWidth > clientWidth + 1` and no document horizontal scroll
  at 360, 390, 1056 and 1280px in both builds, plus the 390x844
  first factor-row / stage / flow-branch visibility check.
- `test/ui/smoke.test.mjs` and `test/ui/responsive.test.mjs`:
  factor-row (`.ai-factor`) and delta-badge (`.ai-factor__delta`)
  pins replacing the `.table` pins, derived from `data/ai.json` in
  both builds, and `mechanics` in the toggle-sensitive set.
- `docs/adr/README.md` and `project-structure.md`: the ADR index
  row for ADR-0023 and one-liners for all touched and new files.

## Caveats

The ADR-0021 caveats that stay true by design, as they read
against the implemented data.

- **Factor deltas are isolated rule values, not net scores**
  (carried forward from ADR-0021). A stacked factor row shows what
  each rule does in isolation (for example, "+5 for a first-strike
  KO"); the rendered score is the opening 100 plus every pass that
  fired, including passes the card does not itemise. The worked
  example is framed the same way: its description states that the
  numbers show what the stated rules alone do to the opening 100,
  not the final score after every pass runs, and each row says
  "on the KO bonus alone" / "from the setup bonus alone" (105 in
  EX, 104 in Vanilla for Earthquake and Rock Slide; Swords Dance
  `+2`; Toxic keeping its opening 100 from the rules shown), so
  the arithmetic is presented as isolated rule values, not as
  totals.
- **Vanilla versus EX differences are handled by `versions`
  scoping, at record, row, stage and branch level.** An omitted
  `versions` means both builds; a present `versions` means only the
  listed builds. A reader on the other build sees a different entry
  set by design, and the record `description` and string-sided
  `differences` carry the headline divergence. The three EX-only
  records carry `versions: ["ex"]` at record level and omit
  `differences` entirely; every other record carries
  `versions: ["vanilla", "ex"]`. Neither build's numbers should
  be read as the other's, and several absence claims are
  Vanilla-specific: moves and effects that do not exist in
  Vanilla cannot have Vanilla rows, and `stages`/`flow` entries
  scoped `versions: ["ex"]` are the rule for those, not the
  exception.
- **Content claims come only from research ledgers verified
  against `references/pokeemerald-rogue` at the pinned baselines.**
  The four new records and the `ai-switching`, `ai-switch-target`
  and `ai-teams` rewrites cite ledger-verified locations, in
  particular the forced-switch KO threshold (1 after a faint
  versus 2 when voluntary, EX), the gimmick score tables, and the
  team-generation numbers (level formulas, IVs, party count,
  species query, presets, reorder, flag assembly). Anything a
  ledger does not pin is written qualitatively or omitted, and
  `npm run verify:citations` passes over the shipped data.
- **The EX gimmick records are bounded by what the code does.**
  Mega and Ultra Burst are bare eligibility decisions with no
  scoring, so `ai-mega-ultra-burst` carries `flow` only and no
  factor deltas are invented for it. Z moves are a post-choice
  upgrade only, so `ai-z-moves` documents refusal and upgrade
  conditions, not a Z-move scoring pass. Vanilla gimmick absence
  is claimed only where a ledger carries repo-wide evidence for it;
  the absence of a Vanilla function on its own is not evidence.
  All three gimmick records are EX-only (`versions: ["ex"]`).
- **`stages` and `flow` entries are prose pinned by their record's
  citation, not machine-checked pipelines.** As with `steps` in
  ADR-0020, the citation gate covers the cited line ranges; nothing
  re-derives stage or branch text, and the contract and smoke pins
  count entries rather than checking their wording. A stage or
  branch whose citation moves with a baseline change needs the
  same re-verification pass every other cited file gets
  (project-maintenance.md).
- **Delta-less rows are honest non-scores, not missing data.** Where
  a `factors` row has no `delta`, the badge reads `No fixed delta`
  and the `note` names the real source (a tie coin flip, a Protect
  streak coin, an ability guess, a damage-simulation re-roll). The
  section does not smooth these over: if the AI's choice looks
  random, the record says which real randomness source fired.
