# ADR-0020: Document the trainer Battle AI as the mechanics page's seventh section, backed by `data/ai.json`

> The AI behind every trainer battle (the controller's two questions, the move-scoring pass,
> switching, and the generated trainer teams) is documented as a SEVENTH mechanics-page section
> (`#mech-ai`) rendered from a new per-system `data/ai.json` — not a new nav page, and not part
> of the gameplay page.

- **Status:** Accepted (record shape and presentation superseded in part by ADR-0021, and presentation and record-visual shape superseded in part by ADR-0023; placement decisions, the `#mech-ai` section on the mechanics page, the `data/ai.json` bundle, the 7-chip structure and the Vanilla/EX overlay idiom remain Accepted)
- **Date range:** 2026-12-18
- **Category:** data-model / ux
- **Sources:**
  - GitHub issue #221 — "add a visual, data-driven Battle AI section covering move selection,
    switching and team generation".
  - The vendored game source at the pinned baseline (`references/pokeemerald-rogue`) — the
    trainer-AI code paths this section documents: the controller (`src/battle_controller_opponent.c`),
    the scoring + scripts (`src/battle_ai_script_commands.c`, `data/battle_ai_scripts.s`), the
    switching logic (`src/battle_ai_switch_items.c`, the EX rework `src/battle_ai_main.c`), and
    the team generator + flag assembly (`src/rogue_trainers.c`, `src/rogue_baked.c`,
    `src/rogue_controller.c`).
  - `data/ai.json` (4 prose blocks + 7 records, every citation re-located against the
    vendored source at the pinned baseline) and its same-change wiring: `site/js/search-index.js`
    (the `ai` entry in `CONTENT_FILES`, the page map, `recordTarget` and `RECORD_EXTRACTORS`),
    `test/search.test.mjs` and `test/prose-style.test.mjs` (the mirrored `ai` guards).
  - `site/js/pages/mechanics.js`, `site/mechanics.html`, `test/ui/smoke.test.mjs`,
    `test/ui/section-nav.test.mjs` (T3b: the section, the 7th nav chip, the derived count pins).
- **Related:** Assumes ADR-0002 (the per-system `data/*.json` file as the single source of
  truth, enforced by the build), ADR-0004 (the per-record Vanilla/EX `versions` + `differences`
  overlays the record cards render), ADR-0010 (the `steps` strips are data-derived visuals, and
  the AI script-table record is the section's one representative example) and ADR-0012 (only
  what the player can reach is documented: of EX's eighteen AI flag bits, only the ones the
  Rogue build actually sets are documented, and `NEGATE_UNAWARE` is documented only as a
  handicap the build never sets). Interacts with ADR-0014 (the 7th chip is the shared
  `.section-nav` component: no new navigation surface).

## Context

Issue #221 asked for a visual, data-driven section on the battle AI: how the AI picks a move,
when and why it switches, and how trainer teams are generated. The facts had to come from the
vendored game source (the AI controller in `src/battle_controller_opponent.c`, the scoring and
scripts in `src/battle_ai_script_commands.c` / `data/battle_ai_scripts.s`, the switching logic
in `src/battle_ai_switch_items.c`, the EX rework in `src/battle_ai_main.c`, and the team
generator + flag assembly in `src/rogue_trainers.c` / `src/rogue_baked.c` /
`src/rogue_controller.c`).

The open question was placement. Three candidates existed:

1. **The mechanics page.** Its documented contract is "one section per system" (Charms &
   Curses, Followmons, Game Show, Time of Day & Seasons, Unique mons, Legacy Campaigns), each
   backed by its own per-system data file (ADR-0002). The AI is exactly such a system, and its
   behaviour is per-record version-dependent (the Vanilla assembly script table vs EX's C
   flag set: the core ADR-0004 overlay case).
2. **The gameplay page.** It owns the run loop: the adventure board, the room types, the boss
   ladder — all from `data/adventure.json`. The AI is what happens INSIDE a trainer battle,
   not how the run is structured; forcing it onto the gameplay page would mix a battle-system
   topic into the run-generator story.
3. **A new nav page** (e.g. `ai.html`).

Option 3 was ruled out on cost: a new page means a 12th shell (plus the 404 shell stays the
only static one), an 11th nav link on every page, a sitemap entry, a canonical link, a
`data/site.json` pages entry, the AI-disclosure footer check, and a search page-map entry —
all for one system-sized topic, against the site's page-scoped, atomically-delivered shape
(ADR-0009) and its closed eleven-page nav set.

## Decision

- **The Battle AI is the mechanics page's seventh section** (`#mech-ai`, the 7th `.section-nav`
  chip, after Legacy Campaigns), rendered from a new **`data/ai.json`** (`meta.id: "ai"`): the
  per-system data-file pattern (ADR-0002), validated by `scripts/build.mjs` like every other
  content file.
- **The data is prose + record cards, all citation-backed.** Four plain prose blocks (`id` /
  `heading` / `text` / `source`: the controller's two questions, the move-scoring pass,
  switching, team generation) and seven record cards (`name` / `description` / `versions` /
  optional string-sided `differences` / `source`): the AI script table (the section's one
  representative example, per ADR-0010), the trainer-AI flags, the EX-only strategy flags, the
  switching decisions, the switch-in selection, the generated teams, and the no-trainer-items
  override. Six of the seven records carry a `steps: string[]` array.
- **The `steps` arrays render as the contract `.step-strip`** (components.css, the shared
  3–5-step visual), one strip per record inside its card, emitted by a small local `aiSteps()`
  helper in `site/js/pages/mechanics.js` — the `nettingHtml()`/`stacksHtml()` precedent for a
  structured field the generic prose + grid path cannot emit. The step strip is the section's
  data-derived visual (ADR-0010): every label traces to the record's cited source. No new CSS
  and no new component: contract classes only (DESIGN.md §6).
- **The prose blocks' `source` citations render with the block** (the mechanics prose path
  gains a `card__source` line when a block carries `source`; a no-op for the other six data
  files, none of whose prose blocks carry one).
- **The no-JS fallback line names the section** (`site/mechanics.html`): no-JS honesty about
  what the page will show. The `og:description` / meta description are untouched (they mirror
  `data/site.json` `pages.mechanics.description`).
- **Every guard that keys off the file set lands in the same change as the file** (the T3a/T3b
  split of issue #221): the search index's four `ai` wirings, the mirrored `test/search.test.mjs`
  list, the `test/prose-style.test.mjs` `SWEPT` entry (the two-way accounting fails the suite
  the moment the file exists), and the derived `test/ui/smoke.test.mjs` /
  `test/ui/section-nav.test.mjs` counts.

## Alternatives considered

- **A new `ai.html` nav page** — rejected on the 12-shell / nav / sitemap / canonical /
  disclosure cost named in Context, for a topic the mechanics page's "one section per system"
  contract already covers; ADR-0009's page-scoped delivery exists precisely so pages are not
  split by topic size.
- **A section on the gameplay page** — rejected: the gameplay page owns the run loop from
  `data/adventure.json`; the AI's records cite battle and trainer source files with no
  relationship to the run generator, and mixing them would make the page's story (how a run
  is built and played) carry a foreign chapter.
- **Rendering the script table with `ROGUE.table`** (the plan's original shape) — rejected at
  render time: T3a's agreed data contract used plain `steps` arrays on every record; no
  structured `table`/`scripts`/`matrix` field exists in `data/ai.json`, and building a table
  path for one record would mean a data-shape change plus new extractor/guard surface while the
  `steps` strip already conveys the order the table would encode. Recorded here so the
  deviation from the plan is a decision, not an oversight (see Caveats).
- **A page-scoped numbered `<ol>` instead of the `.step-strip`** (the longer-sequence escape
  hatch, e.g. the Legends Cave steps) — rejected: the strips are compact per-card visuals of
  3–6 steps each, the step-strip's documented shape, and a card-sized `<ol>` per record would
  need new page-scoped CSS against DESIGN.md §6 for no visual gain.

## Consequences

- **Positive:** the per-system data pattern stays uniform (ADR-0002): the AI is the 17th
  content data file, build-gated, search-indexed and prose-style-gated from its first commit.
- **Positive:** no new page, no new component, no new CSS: the 7th chip is the shared
  `.section-nav` component (ADR-0014), the strips are the contract `.step-strip`, and the
  twelve shells / eleven-nav contract is untouched.
- **Positive:** the Vanilla/EX split renders for free: the 7 records carry `versions`
  (one, the EX strategy flags, is EX-only) and string-sided `differences`, so the version
  toggle re-scopes and re-annotates the section like every other (ADR-0004), and the smoke
  counts are derived from the data at load rather than mirrored.
- **Trade-offs:** the mechanics page is longer and its strip carries a 7th chip (still one
  line at 360px: the strip scrolls horizontally, its ADR-0014 contract).
- **Trade-offs:** the AI is documented as a battle SYSTEM, not walked through as a play: the
  player-reach framing (ADR-0012) means "what the AI does to you in a trainer battle", with
  the one representative example (the script table) standing in for the full flag × script
  matrix.

## Where it lives today

- `data/ai.json` — the prose blocks (each with its `source`) and the 7 records (`name` /
  `description` / `versions` / `differences`? / `source`, six with `steps: string[]`).
- `site/js/pages/mechanics.js` — the 7th section (`#mech-ai` after Legacy Campaigns), the 7th
  section-nav chip, the `aiSteps()` helper, the `card()` `inner` parameter the strips slot
  through, and the prose-blocks `source` line.
- `site/mechanics.html` — the no-JS fallback line naming the Battle AI section.
- `site/js/search-index.js` — the `ai` content-file entry, page map, `recordTarget` case and
  `RECORD_EXTRACTORS` entry (T3a).
- `test/ui/smoke.test.mjs` — the derived `.mech-card` total (98 + the version-scoped AI
  records), the `#mech-ai` section count, and the `.step-strip` / `.step-strip__step` counts
  derived from `data/ai.json` at load; `test/ui/section-nav.test.mjs` — the 7-chip pin.
- `test/search.test.mjs`, `test/prose-style.test.mjs` — the `ai` guard entries (T3a).
- `project-structure.md` — the one-liners for the file, the page script, the shell and this
  index.

## Caveats

- **The render deviates from the initial task spec's idealized shapes, by the agreed data
  contract.** The spec anticipated prose blocks carrying `steps` and a script-table record
  rendered with `ROGUE.table`; the data instead puts the `steps` arrays on the RECORDS (the prose
  blocks are plain `id`/`heading`/`text`/`source`), so the sections' visuals are per-card
  strips, not per-prose-block strips, and no `ROGUE.table` path was built. The data contract
  agreed before rendering is the spec this section was built against; if a structured table is ever
  genuinely needed, add the field to `data/ai.json` plus the matching guard/extractor paths —
  do not reshape the existing fields.
- **The `steps` labels are prose pinned by their record's citation, not machine-checked
  pipelines.** The citation gate (ADR-0003) covers the cited line ranges; nothing re-derives
  the step text itself, and the smoke counts pin only how many strips and steps render, not
  their wording.
- **The record-level facts carry the usual ADR-0012 exposure:** which of EX's eighteen AI flag
  bits the Rogue build actually sets was re-verified against `Rogue_ModifyTrainer` and the EX
  flag setup at the pinned baseline; a baseline move requires the same re-verification pass
  every other cited file gets (project-maintenance.md).
- **The smoke `.mech-card` literal is now 98 + derived, not a fresh single literal:** the
  pre-AI per-file sum (43 + 13 + 10 + 8 + 14 + 10) stays a documented constant in the test,
  and only the AI contribution is re-derived from `data/ai.json` at load, so a drift in the
  older files still fails loudly via the pinned per-column counts (charms 17/26, the other
  grids) while an AI-file change updates its own contribution honestly.
