# ADR-0021: Reframe the Battle AI section around the player's questions, keeping its mechanics-page placement and data-file pattern

> The Battle AI section is rebuilt around the questions players actually ask about what
> the AI does to their team: every record in `data/ai.json` is now a player-voice question
> with a direct answer, the scored evidence renders as a data-derived `factors` table
> inside the card, and the four prose blocks collapse into one short orienting block.
> The placement ADR-0020 settled is unchanged: the section stays `#mech-ai` on the
> mechanics page, backed by the same per-system data file. Only the presentation and
> the record shape change.

- **Status:** Accepted (presentation and record-visual shape superseded in part by ADR-0023; question-first framing, `data/ai.json` single source, one worked example, one prose block and citation idiom remain Accepted)
- **Supersedes (in part):** ADR-0020 (the record shape and presentation: the
  architecture-first records, the script-table and flag-matrix records, and the four
  prose blocks; its placement decisions, the `#mech-ai` section on the mechanics page,
  the `data/ai.json` bundle, the 7-chip structure and the Vanilla/EX overlay idiom,
  remain Accepted)
- **Date range:** 2026-12-20
- **Category:** data-model / ux
- **Sources:**
  - GitHub issue #221, reopened 2026-12-19T21:48:55Z by the owner: "move selection
    logic is not explained in an useful way - the users care about how the AI picks a
    move against their Pokemon. When is a status move used? When field effects or
    field hazards? Why does the AI pick a random move when the player AI Pokemon is
    low health? ... Also the entire section is implemented as excessive wall of
    text, come up with a better way." The issue's original ask (switching logic, move
    selection logic, team generation/building logic, prioritising UX and visual
    delivery over walls of text) is unchanged; the reopen re-aims it at the
    move-choice story.
  - The vendored game source at the pinned baselines (`references/pokeemerald-rogue`,
    Vanilla working tree and `origin/expansion`, per `scripts/verify/baseline.json`),
    re-located for every number this record relies on: the scoring pipeline
    (`src/battle_ai_script_commands.c`, `data/battle_ai_scripts.s`,
    `include/constants/battle_ai.h`, and the EX rework `src/battle_ai_main.c`,
    `src/battle_ai_util.c`), the switching and switch-in logic
    (`src/battle_ai_switch_items.c`, `src/battle_main.c`,
    `src/battle_controller_opponent.c`, `include/battle_ai_main.h`), the team
    generator and flag assembly (`src/rogue_trainers.c`, `src/rogue_baked.c`,
    `src/rogue_controller.c`), and the move-effect constants whose absence in
    Vanilla bounds several EX-only cases (`include/constants/battle_move_effects.h`,
    `include/constants/moves.h`). The per-question citation table that backs this
    record is the re-verification pass behind the `data/ai.json` rewrite below.
  - `data/ai.json` (1 prose block + 11 records, every record carrying a `source`
    in the house citation idiom; factor rows carry no `source` field of their own
    and cite their line references inside their `note`) and its same-change wiring:
    `site/js/pages/mechanics.js` (the `aiFactors()` helper alongside the existing
    `aiSteps()`), `site/js/search-index.js` (the `ai` extractor folding
    `factors[].label`/`note`), and the guards `test/ai-content.test.mjs` (new),
    `test/ui/smoke.test.mjs` (the factor-table pins), and
    `test/prose-style.test.mjs` (the `factors` text paths).
- **Related:** Supersedes in part ADR-0020 (presentation and record shape only).
  Assumes ADR-0002 (the per-system `data/*.json` file as the single source of truth,
  enforced by the build), ADR-0003 (every fact pinned to the game repo at a recorded
  baseline), ADR-0004 (the per-record Vanilla/EX `versions` + string-sided
  `differences` overlays, extended here to per-row `factors[].versions`),
  ADR-0008 (the closed, edition-scoped search haystack: factor labels and notes are
  indexed, the structured `delta` numbers are not), ADR-0010 (data-derived visuals
  with exactly one representative example, the worked-example record), and
  ADR-0012 (only what the player can reach is documented: flag and script names
  appear only where a player question uses them). Interacts with ADR-0014 (the
  retained 7th `.section-nav` chip is the shared section-navigation component).

## Context

ADR-0020 shipped the Battle AI as the mechanics page's seventh section from a new
`data/ai.json`: four prose blocks (the controller's two questions, the move-scoring
pass, switching, team generation) and seven record cards, six of them carrying a
`steps` strip. The placement was right and the owner kept it, but the content was
written as system architecture. The script-table record and the flag-matrix record
explained how the AI is built (assembly lookup tables, eighteen flag bits, the
per-script dispatch), not what a player experiences when the AI picks a move
against their team. The owner reopened issue #221 the same evening with the verdict
quoted in Sources: the move-selection story was not useful, and the whole section
read as an excessive wall of text.

The reopened complaints decompose into concrete player questions, and each one has a
real code path behind it:

- "How does the AI pick a move?" is a pipeline with numbers: every usable move
  starts at 100 points, the trainer's flagged review passes add and subtract points,
  the highest score wins, and exact ties are settled by a coin flip
  (`Random() % numOfBestMoves`: EX `src/battle_ai_main.c` L611, Vanilla
  `src/battle_ai_script_commands.c` L475).
- "When is a status move used?" is not a status-move rule at all: a status move
  starts at the same 100, and points move only when the status cannot land, is
  already up, or the moment is wrong (the `AI_CheckBadMove` /
  `AI_CBM_*` cases in `src/battle_ai_main.c` L783-2767 and
  `data/battle_ai_scripts.s` L49-648).
- "When do field effects or hazards matter?" is the same scoring against what is
  already on the field (Rapid Spin, Defog, Spikes, Stealth Rock, terrain, Trick
  Room), plus an EX-only switch gate that refuses to switch in a mon the hazards
  would knock out (`src/battle_ai_switch_items.c` L810-872).
- "Why does the AI pick what looks random when a mon is low?" covers both readings
  of low health: the AI hunting a knockout when the player's mon is low
  (`AI_TryToFaint`: EX +5/+4, Vanilla +4) and the AI's own mon being hurt, where
  healing is only penalised near full health. The "random" feeling has three
  distinct, citable sources (top-score ties, coin flips embedded inside scoring,
  and Vanilla's per-turn damage-simulation re-roll), not one mystery.

ADR-0020's data shape could not carry that story. Its prose blocks were the
explanation, and its records were reference tables about the machinery. Rewriting
the prose harder would have left the framing the owner rejected; the section needed
a new shape that puts a question, a direct answer and the scored evidence in the
same card.

## Decision

- **Every record is a player question, in page order.** `data/ai.json` now holds 11
  records, all present under both builds, named as questions ("How does the AI pick
  a move?", "When does the AI use a status move?", "Why didn't the AI heal when it
  was hurt?", "Why did the AI go for the KO when my mon was low?", "Why does the AI
  sometimes pick what looks random?", "When does the AI switch out?", "Which mon
  does it switch to?", "How are trainer teams built?", "Can the AI use items?").
  The only non-question name is the worked example, "One turn, scored: a worked
  example". Each record's `description` answers its question directly before any
  supporting detail. The two pipeline questions (the move pipeline, the switching
  decision) keep a `steps` array, rendered as the contract `.step-strip`; the other
  records are answer cards without one.
- **Scored evidence renders as a `factors` table inside the card.** Six records
  (the worked example, status moves, hazards/terrain, the AI's low HP, your low-HP
  mon and the randomness record) carry a new `factors` field: rows of
  `{ label, delta?, note?, versions? }`, 37 rows in total, 31 carrying an integer
  `delta` and 6 without one (coin flips, guesses and simulation jitter, where the
  `note` carries the wording instead of a score change). The renderer is a small
  local `aiFactors(record)` helper in `site/js/pages/mechanics.js`, beside the
  existing `aiSteps()`, emitting one contract `.table` (Factor / Score change /
  Notes) via `ROGUE.table`. It filters rows by `ROGUE.version` (a row with no
  `versions` belongs to both builds, the record-badge overlay idiom at row scope),
  formats `delta` signed (`+N`, or `-N` with the U+2212 minus sign, never an
  em-dash), and renders an empty Score change cell for a delta-less row. No new
  CSS and no new component: `.card`, `.table` and `.step-strip` only (DESIGN.md
  §6).
- **Exactly one worked example, and exactly one prose block.** The worked example
  (`ai-worked-example`) is the section's one representative example per ADR-0010: a
  hand-authored, rule-valid turn (Earthquake, Rock Slide, Swords Dance, Toxic
  against a 25%-HP mon) whose four factor rows carry the arithmetic and the
  Vanilla number in each note, ending in a top-score tie that the coin flip
  settles. It is written to work under both builds, with the build-specific
  numbers in the row notes rather than a build-specific record. The four prose
  blocks collapse to one, `sixty-second-version` (115 words, under the 120-word
  test cap): what the section is, in one breath, before the question cards.
- **The architecture records are dropped, their facts folded into the questions.**
  The script-table record and the flag-matrix record of ADR-0020 are gone: their
  useful residue (the pipeline, the tie-break, which flags gate which pass) is
  named in player terms inside the records that use it, and the flag names appear
  only where a question needs them (ADR-0012). Team generation, switch-in
  selection and the no-trainer-items override survive, condensed into the
  question-framed records that answer them.
- **The placement, data file, chip structure and overlay idiom are unchanged.**
  `#mech-ai` remains the mechanics page's seventh section with the same 7-chip
  `.section-nav` strip (ADR-0014), the same `data/ai.json` bundle entry and the
  same `card()` rendering path, now slotting `aiSteps(r) + aiFactors(r)` through
  the card's `inner` parameter. Build-specificity lives in row-level
  `factors[].versions`, in `note` text carrying the other build's number, and in
  record-level string-sided `differences` (ADR-0004, unchanged). The search index
  folds `factors[].label` and `factors[].note` into the record haystack,
  edition-scoped, and keeps the structured `delta` numbers out of it (ADR-0008).
- **The new shape is pinned by a data-level contract test.** `test/ai-content.test.mjs`
  pins the 11 question-named records, the 2 step strips of 5, the 6 factor tables
  and their row rules (non-empty `label`, integer `delta` or a required `note`,
  optional `versions` subset), the single worked example and the single short
  prose block, written red-first against the old data. The smoke pins derive their
  expected counts from `data/ai.json` at load, as ADR-0020 established.

## Alternatives considered

- **A new `ai.html` nav page** — rejected again, for the same reasons ADR-0020
  recorded: a 12th shell, an 11th nav link on every page, sitemap, canonical,
  disclosure and search page-map upkeep for one system-sized topic. The
  mechanics page's "one section per system" contract already covers it, and the
  owner kept the placement.
- **Keeping the ADR-0020 shape and trimming the prose** — rejected: the owner's
  complaint was the framing, not the volume alone. Shorter prose about the
  script table and the flag matrix would still not answer "why did it use THAT
  move on MY mon", and the factor numbers the questions turn on had nowhere to go
  in the old shape.
- **A bespoke chart or 3D visual for move selection** — rejected: the scored
  evidence is a handful of signed deltas per question, which a `.table` inside the
  card states exactly, at 360px, with no new component, no WebGL discipline and
  no numbers carried by a visual alone (ADR-0010). The site's 3D foundation
  (ADR-0013) exists for spatial surfaces, not for arithmetic. A factor table also
  degrades honestly under the version toggle, which a bespoke chart would have to
  re-implement.
- **An interactive move simulator or chatbot** — rejected: the site is
  zero-dependency, build-time rendered and deterministic by contract
  (ADR-0001, ADR-0010). A simulator would need a damage model the data does not
  carry and would turn cited facts into computed claims.
- **An EX-only worked example** — rejected: the example works under both builds
  once the row notes carry the Vanilla numbers (the KO bonus is +5 EX / +4
  Vanilla; the first-turn setup bonus is deterministic in EX and a coin flip in
  Vanilla), so a single example teaches both builds and keeps the ADR-0010
  one-example rule honest. An EX-only example would also have forced an
  `ex`-only record into a section whose other ten records span both builds.
- **Keeping the script-table record rendered with `ROGUE.table`** — rejected:
  ADR-0020 already recorded why the step strip won over a table for that record,
  and this record drops the architecture record outright rather than re-litigating
  its rendering. The `ROGUE.table` path now serves the factor tables, which are
  the shape the questions need.

## Consequences

- **Positive:** every reopen complaint has a deep-linkable card (`#rec-ai-<id>`):
  status-move timing, field effects and hazards, the low-HP behaviour in both
  readings, and the random-looking picks each get a question card whose factor
  table shows the numbers that decided the move. The section scans in one pass
  (one orienting block, then eleven question cards) instead of reading as four
  prose walls, and the numbers are data-derived, citable and version-filtered by
  construction.
- **Positive:** the data-file pattern, the build gate, the search indexing and
  the prose-style sweep stay uniform (ADR-0002): the redesign is a data rewrite
  plus one local renderer helper and a contract test, with no new page, no new
  component and no new CSS.
- **Trade-offs:** the record count grows 7 to 11, so the card grid is longer;
  the architecture reference (the script table, the flag matrix) is gone by
  design, not by accident, and readers who want the machinery now follow the
  record citations into the vendored source. ADR-0020's "Where it lives today"
  list is partly stale as a result (four prose blocks, seven records, six step
  strips): that is the standard supersession caveat, and ADR-0020 is left
  unedited.
- **Trade-offs:** row-level `versions` add a second filtering layer beside the
  record-level one. The fixture guard in `test/ui/smoke.test.mjs` now requires at
  least one factor record under the active version, so a refactor cannot silently
  hide the factor visual in either build, but the two layers must be read
  together when editing a record.

## Where it lives today

- `data/ai.json` — the single `sixty-second-version` prose block (115 words) and
  the 11 question-named records: 6 carrying scored-evidence `factors` (37 rows:
  31 with an integer `delta`, 6 delta-less; 16 EX-only rows, 11 Vanilla-only
  rows, 10 unscoped rows visible under both builds) and 2 carrying `steps`
  (5 + 5 = 10 step cells), every record carrying a `source` in the house
  citation idiom (factor rows cite their line references inside their `note`),
  all 11 present under both builds with
  string-sided `differences` where the builds diverge.
- `site/js/pages/mechanics.js` — the 7th section (`#mech-ai` after Legacy
  Campaigns), the 7th section-nav chip, the `aiSteps()` helper and the new
  `aiFactors(record)` helper (row-level `ROGUE.version` filtering, signed delta
  formatting, empty cell for delta-less rows, `ROGUE.table` with the Factor /
  Score change / Notes columns), slotted into the card via
  `card(r, 'ai', aiSteps(r) + aiFactors(r))`.
- `site/js/search-index.js` — the `ai` entry in `RECORD_EXTRACTORS`, folding
  `description`, `steps` and the edition-scoped `factors[].label`/`note` (delta
  numbers stay out of the haystack, ADR-0008).
- `test/ai-content.test.mjs` — the red-first data contract: question-named
  records, the factors row rules, exactly 2 step strips of 5, exactly 6 factor
  tables, the single worked example and the single prose block capped at 120
  words.
- `test/ui/smoke.test.mjs` — the derived pins: `mechCards` (98 + the version-scoped
  AI records), `aiStepStrips` / `aiStepCells` (derived from the `steps` arrays),
  `aiFactorTables` (`#mech-ai .table`, expected derived from the factors-carrying
  records), `aiFactorRows` (`#mech-ai .table tbody tr`, edition-filtered rows),
  plus the load-time fixture guard requiring records, steps and factor records
  under the active version and the byte-level Score change cell check. The
  `test/ui/section-nav.test.mjs` 7-chip pin is unchanged.
- `test/prose-style.test.mjs` — `ai.json` stays in the `SWEPT` list, with
  `factors[].label` and `factors[].note` in `RECORD_TEXT_PATHS`.
- `project-structure.md` — the one-liners for `data/ai.json`, the page script,
  the new contract test and this index.

## Caveats

- **Many factor rows are EX-only, and several absence claims are Vanilla-specific.**
  Defog, Stealth Rock, Toxic Spikes, Sticky Web, terrain and Trick Room do not
  exist in the Vanilla build, and Rapid Spin is never evaluated by the Vanilla
  scripts, so the hazards/terrain card's EX-only rows are the rule rather than
  the exception. The reverse holds for the Vanilla-only rows (the Quick Attack
  KO bonus, the heal penalty when the foe does not strike first, the
  ability-guess coin, the damage-sim re-roll): a reader on the other build sees a different row set by design, and
  the record `description` carries the build that the missing row belongs to.
- **Vanilla is a script-only AI, EX is a C rework.** The two builds share the
  scoring shape (start at 100, flagged passes, top score, tie coin flip) but
  differ in where the numbers live and in several scoring rules: EX has the
  below-threshold switch escape hatch, the 90%-HP heal band, the deterministic
  first-turn setup bonus and hazard-survival switching; Vanilla decides switching
  before move selection, re-rolls a random 85-100% damage multiplier per move
  slot each turn, and rolls several decisions on coin flips that EX makes
  deterministic. A row scoped with `versions` states the build it belongs to;
  an unscoped row is either a rule whose delta is the same in both builds or
  (in the worked example, which is framed in EX terms) a row whose note carries
  the Vanilla number. The
  `differences` sides state the headline divergence per record. Neither build's
  numbers should be read as the other's.
- **The worked example is hand-authored, not generated.** Its arithmetic traces
  line by line to the cited rules (the KO and first-turn bonuses, the tie coin
  flip), but it is one representative turn, not a simulation: other flag
  combinations, doubles interactions and the viability pass can move the same
  moves differently. It exists to teach the scoring shape (ADR-0010), not to
  predict a specific battle.
- **The factor deltas are the cited rule values, not a net score.** A card shows
  what each factor does in isolation (for example, "+5 for a first-strike KO");
  the rendered score is the opening 100 plus every pass that fired, including
  passes the card does not itemise. The worked example is the one record that
  totals the arithmetic out loud, and it does so for its four stated moves only.
- **The coin-flip rows are honest randomness, not imprecision.** Where a `delta`
  is absent the `note` names the actual random source (the tie array, the Protect
  streak flip, the ability guess, the simulation re-roll). Nothing in this
  section smooths those over: if the AI's choice looks random, the record says
  which of the real randomness sources fired.
