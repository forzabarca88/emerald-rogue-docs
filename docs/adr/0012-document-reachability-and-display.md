# ADR-0012: Document what the player can reach and what the game shows — not raw internal structure

> The Pokédex documents what a player can actually reach and what the game actually displays,
> proven from the game's own source — never the species enum, never the raw tables, and never the
> planning-phase estimates.

- **Status:** Accepted
- **Date range:** 2026-11-09 → 2026-12-07
- **Category:** data-model
- **Sources:**
  - git `0d56cd2` (2026-11-10, issue #78) — the variant-driven record set and the union arithmetic.
  - git `a7dddf0` (2026-11-14, PR #102 merged `ee51e49`, issue #97) — the `Rogue_ModifyEvolution` port.
  - git `8d48aa8` (2026-11-15, PR #107 merged `58f9e04`) — the u16-faithful profile check, a review CRITICAL.
  - git `516338e` (2026-11-15) — the 8-survivor display bound and the scrollable display list.
  - git `7b9dadc`, `407b81a` (PRs #114/#117, 2026-11-16, issue #108) — the ability display port.
  - git `21252d0`, `5c9fdae`, `d5565e3`, `fd3baef` (PR #182 merged `5039691`, 2026-12-07,
    issues #177/#180) — the playable mega roster.
  - Digest timestamps [2026-11-09 20:42–20:49], `…part02` [10:12, 12:29, 2026-11-15 02:16],
    `2026-11-16T03-33-08Z…` [04:10, 06:05], `2026-12-06T12:48 → 2026-12-07T05:03`.
  - `scripts/extract/{pokedex,evolutions,preprocessor,mega-availability,sprite-forms}.mjs`,
    `data/pokedex.json`, `site/js/pages/pokedex.js`,
    `test/pokedex-evos.test.mjs`, `test/mega-roster.test.mjs`, `test/ui/pokedex-abilities.test.mjs`.
- **Related:** Assumes ADR-0003 (facts are re-derived against `references/` at the pinned baseline;
  a valid citation is not a correct fact) and ADR-0001/ADR-0011 (zero-dependency extractors that
  mirror the game's loaders). ADR-0002 is assumed (the extractor owns the data's meaning). ADR-0004
  is assumed by the per-branch faithful rewrites. Interacts with ADR-0016 (form rosters and
  functional flags) and with ADR-0011's drift guard. ADR-0020 assumes this (the Battle AI
  section documents only the AI a player can reach in a trainer battle: of EX's eighteen AI
  flag bits, only the ones the Rogue build actually sets, and the never-set `NEGATE_UNAWARE`
  only as a documented handicap).

## Context

Four decisions landed over five weeks, and they are not independent. In every case the
question was the same: **what does "document the Pokédex" mean**, when the game's internal data
structures disagree with what a player sees.

First, the count. The extractor produced 1025 records against the planning-phase estimate of ~1672.
The tempting response was to "fix the data". The verifiable answer came from the vendored game
repo: the in-game dex is driven by the variant lists in `rogue_pokedex.h` (37 EX variants, 7
Vanilla variants), not by the `NUM_SPECIES` enum. Re-running the union arithmetic proved vanilla is
a **complete subset** of EX — 386 shared, overlap 386 — so the 647 extra enum species appear in no
dex variant a player can reach.

Second, the tables. The mod rewrites every evolution at runtime (`Rogue_ModifyEvolution` in
`src/rogue_baked.c`, compiled under `ROGUE_EXPANSION`), so the raw `evolution.h` tables describe a
game no player has seen. The owner's own example — Quilava becoming Hisuian Typhlosion via the
Hisui Artefact — was undocumented, and the old single-`next` shape could not express branching
evolutions at all.

Third, the display. `data/pokedex.json`'s 3-slot ability table is a faithful transcription of the
game's raw record — Mega forms really do carry the same ability three times. But the in-game Pokédex
display loop does not print that table: it skips empty slots and compares against the **raw**
previous slot. The obvious fix — "deduplicate the data" — would corrupt the record the citation
model points at.

Fourth, availability. EX's dex profiles listed 96 mega forms; the game itself grants only 84 (82
item-mega plus 2 move-mega form-change entries, with a block of 11 stones hard-disabled in
`src/rogue_controller.c`). `formRosterOf` had trusted the profile list as-is, so 14 name-only
phantom megas shipped while playable Mega Floette and Mega Meowstic (Female) were missing — the
same bug class in both directions.

## Decision

**(a) The Pokédex is the union of in-game dex variants.**

- "The Pokédex" means every species listed in **any** in-game Rogue Pokédex variant — proven from
  `rogue_pokedex.h`, not from the species enum. (1025 species across EX's 37 variants; Vanilla's 7
  reference 386 of them.)
- Dataset scope is decided by **in-game reachability**, and that must be proven from the source
  before it is asserted. A count that disagrees with the planning-phase estimate is a question
  about the planning method, not a bug in the data.

**(b) Evolution data documents what the in-game Pokédex displays.**

- Extractors port the game's runtime rewrites **line-faithfully**: per-species overrides, the
  `ModifyKnowMoveEvo` profile check, the full method switch, `#ifdef ROGUE_EXPANSION` resolved per
  branch.
- `rogue_baked.c` is cited on **every** record, form and overlay that carries an evo.
- Evos are shaped `{ prev?, evos? }` with `{id, method, form?}` entries — because the game shows up
  to 8 branches and `{prev?, next?}` cannot express that.
- Fidelity is proven by pinned end-state tests of the game's own display wording, not by
  transcribing tables.
- Porting is a bug-prone surface: numeric comparisons must mirror the C (`u16 == u16`), and the
  extractor **hard-fails** on divergence beyond the in-game display's 8-survivor bound.

**(c) When the renderer disagrees with the data, port the game's display logic — do not normalise
the data.**

- Leave `data/*.json` as the faithful record the citations point at. Compute "what the player
  sees" in the renderer, mirroring the game's display loop as written.
- The mirrored rule must be the C loop *as written*: `abilitiesHtml` compares against the **raw**
  previous slot (including `ABILITY_NONE`), not against the last entry the renderer kept.

**(d) The Pokédex documents exactly the game's playable mega set.**

- Availability is derived from the game's own sources — item-mega form-change entries, move-mega
  form-change entries, and the disabled-stone block in `src/rogue_controller.c` — by a **shared
  extractor module** (`scripts/extract/mega-availability.mjs`) consumed by both the pokedex and
  sprite extractors.
- It is never hand-edited into the data, and it is never trusted from the dex profile list.
- Hard gates pin the counts (82 item / 2 move / 92 stone / 11 disabled / 81 stone ids / 84 forms),
  and a post-review guard asserts no unexpected form-change file exists anywhere under
  `src/data/pokemon/*.h` — the third-file hole would otherwise pass every gate silently.

## Alternatives considered

- **Documenting the raw tables** — the previous state, rejected by verified evidence that the
  runtime rewrite changes the displayed outcome (the owner's complaint; 15 know-move branches
  silently rewritten to "Level up at 38").
- **Shipping all ~1672 enum species** — the planning-phase estimate, rejected by the union
  arithmetic.
- **Keeping `{prev?, next?}`** — inexpressible; the game shows up to 8 branches (Milcery's 6 cream
  branches are the owner-named example).
- **Trusting a naive port** — rejected by the CRITICAL the first port shipped and review caught.
- **Deduplicating or normalising in the data or the extractor** — would corrupt the record the
  citation model points at and make the data disagree with the game's raw tables.
- **Deduplicating against the last kept entry** — the first shipped `abilitiesHtml` implementation;
  rejected because it diverges from the C loop whenever an empty slot exists, even though it gives
  the right answer today.
- **Hand-fixing the 14 name-only megas** — symptom-only; the class recurs.
- **Gating mega availability on stone presence** — exactly the rule that produced the bug.
- **Name-prefix-based count guards** — a review suggestion, rejected as informational (the module's
  `isMegaFormId` sprite rule covers both naming paths).
- **Documenting the disabled-stone megas as "unplayable (for now)"** — not decided anywhere in the
  evidence; do not present it as a rejected option.

## Consequences

- **Positive:** Counts are provably faithful and are pinned as end states: 1025 species (386
  shared, 639 EX-only, the 25 Vanilla-only legacy Unown letters excluded), EX 1296/54, and 84 megas
  (82 item + 2 move).
- **Positive:** The vanilla-is-a-complete-subset fact underpins the version-toggle UX (ADR-0004)
  and the edition-scoped search (ADR-0008).
- **Positive:** Both builds get their own faithful rewrite (Eevee: 8 EX / 5 Vanilla), and the
  shared `evolutions.mjs`/`preprocessor.mjs` machinery gives both extractors one porting
  implementation.
- **Positive:** The hard-fail guards make future drift impossible to ship silently.
- **Positive:** The display rule is explainable in a comment next to the C line it mirrors, and
  generalises to every future display quirk.
- **Trade-offs:** The extractor now mirrors a substantial body of C — no gate pins the figure —
  and the ported surface must be re-verified whenever the pinned baseline moves.
- **Trade-offs:** A porting bug is a data-correctness bug: the first evolution port shipped one
  (15 wrong branches, caught by review CRITICAL, fixed in `8d48aa8`).
- **Trade-offs:** The renderer now mirrors C display logic that has to be re-read when the baseline
  moves, and the raw-slot rule only matches the last-kept variant while no empty slots exist — so
  the *rule* matters more than the current output does.
- **Trade-offs:** The mega roster inverted a previous invariant: name-only megas no longer exist,
  functional forms went 283 → 271, and a data-driven collision-only display rule (`(<segment>)`,
  applied only when two forms in a record produce the same name — Meowstic Male/Female) had to be
  added.
- **Trade-offs:** Vanilla is untouched by the roster change (every record carries `forms: []`), so
  any future roster change has to be justified per build, not assumed symmetric.

## Where it lives today

- `scripts/extract/mega-availability.mjs` — `itemMegas`, `moveMegas`, `megaStones`,
  `disabledStones`, `available`; wired into `pokedex.mjs` and `sprites.mjs`.
- `scripts/extract/evolutions.mjs` — the `Rogue_ModifyEvolution` port and `exEvoRosters`;
  `scripts/extract/preprocessor.mjs` — the `ROGUE_EXPANSION` resolution.
- `scripts/extract/pokedex.mjs` — the variant-driven record set and citation emission.
- `data/pokedex.json` — the `evo` shape, `catalog`, and `forms[]`.
- `site/js/pages/pokedex.js` — `abilitiesHtml` (the `src/rogue_pokedex.c` comment) and `evoHtml`.
- `test/pokedex-evos.test.mjs`, `test/mega-roster.test.mjs`, `test/ui/pokedex-abilities.test.mjs`,
  `test/ui/pokedex-evos.test.mjs`.

## Caveats

- **The general fidelity-boundary policy is this synthesis, not a repo decision.** Two cases answer
  the same question — "does the game's display transform belong in the data or in the code?" — and
  they answer it *differently*: the evolution port puts the transform in the **extractor**,
  transforming the data (so the cited data is the displayed outcome); the ability port puts the
  transform in the **renderer**, leaving the cited data verbatim. No decision log states where
  display-fidelity transforms are supposed to live, and the evidence explicitly flags that as
  missing. Read these as **a pair of decisions that bracket the boundary**, never as a quoted rule
  of the form "transforms live in the extractor or the renderer". If you are making a new decision
  on this axis, you are making the first one.
- **Session logs for the 2026-12-06 → 12-07 window do not exist in the catalog's coverage map.**
  The mega-roster rationale comes from scout pass 5, the PR's plan and commit messages; re-verify
  against the repo and PR bodies before quoting session intent.
- **Dates:** the planning record uses gitlog dates where they exist; the mega-roster commits are
  2026-12-07 with a merge on the same day, and the scout/planning window opened 2026-12-06. Where a candidate file
  names an earlier date than the commit, the commit wins.
