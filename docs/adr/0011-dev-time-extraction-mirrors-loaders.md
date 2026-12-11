# ADR-0011: Extract every game artifact at dev time with zero-dependency extractors that mirror the game's own loaders

> The site ships faithful game art and game-faithful data because it converts them at dev time, by
> zero-dependency extractors that mirror the game's own loader semantics and commit their output —
> and `build` and `tests` never read `references/`.

- **Status:** Accepted
- **Date range:** 2026-11-09 → 2026-11-15
- **Category:** architecture
- **Sources:**
  - git `9c812a4` (2026-11-09, PR #78, issue #78) — the zero-dependency sprite extractor, the
    branch-divergence guard, `--check` and the scoped DESIGN.md exception.
  - git `0d56cd2` (2026-11-10) — the pokedex extractor replicating the game's C loader.
  - git `c754189` + `0e7943e` (PR #94, merged `7f34bba`, 2026-11-13, issue #85) — the shared
    form-sprite resolver and the flat-naming contract.
  - git `2a019d1` (2026-11-14) — `exEvoRosters`; the roster rule extended to evo-referenced forms.
  - git `cbbaec5` — DESIGN.md §11 generalises the exception to three self-hosted asset families.
  - Digest timestamps `2026-11-08T22-56-17Z…` [03:48, 20:49],
    `2026-11-11T07-17-12Z…` part02 [11:38, 14:18, 16:27, 22:57].
  - `scripts/extract/{sprites,pokedex,sprite-forms}.mjs`, `site/assets/pokemon/`,
    `package.json` (`extract:*`), `test/sprite-forms.test.mjs`, `test/ui/form-sprites.test.mjs`.
  - Issues #78, #79, #85.
- **Related:** Assumes ADR-0003 (`references/pokeemerald-rogue` is read-only at a pinned baseline;
  extractors cite the pinned SHAs and warn on drift) and ADR-0001 (zero dependencies, no build
  step, self-hosted assets — the reason runtime conversion is impossible at all). ADR-0002 is
  assumed: extractor output is committed `data/*.json`, so it is the source of truth. ADR-0004 is
  assumed by the per-branch preprocessing and the divergence guard. ADR-0012 consumes this
  extractor machinery (and `exEvoRosters`); ADR-0016 builds on the form-roster pipeline.

## Context

The site must ship faithful game art and game-faithful data. Two rules close off the obvious ways
to do it. ADR-0003 makes `references/pokeemerald-rogue` read-only and outside the build — so no
build step and no CI job may parse the game source. ADR-0001 makes the site dependency-free with no
build step at all — so nothing can convert 4bpp GBA art with JASC palettes, or the game's C data
tables, at runtime or at build time.

What remains is dev time. The `.pal` files turned out to be JASC-PAL *text*, not binary RGB555,
which meant the sprite extractor had to mirror the game's own palette parser rather than invent a
format. The same repo also contains 385 species whose shared id has divergent art between the two
branches — a question the site could not answer honestly without recording it somewhere, and
answer-by-omission would have been dishonest.

The contract then got a scope rule from the owner's reopening of #85: "sprites for megas and forms
as a known part of the game — failure to find this in the code means that we have a gap in our
understanding". The scout's root cause was not missing art but missing knowledge of where form art
lives (subdirectory layouts, per-form palettes), and the zero-dependency extractor could not simply
"output everything it finds": unreferenced species-table art would bloat the repo and break the
drift tests, while name-only forms still had to render something.

## Decision

**Where conversion happens:**

- Every derived artifact — site assets and `data/*.json` — is produced by a **zero-dependency**
  extractor run at dev time, and its output is **committed** to the repo.
- `build` and `tests` never read `references/`. There is no runtime conversion and no build-time
  conversion, ever.

**Fidelity:**

- Extractors **mirror the game's own loader/parser semantics** rather than reinterpreting the
  format. Palette files are handled by mirroring the game's parser; the pokedex extractor replicates
  the C loader as a miniature preprocessor carrying the real `ROGUE_EXPANSION` build config
  (resolved per branch).
- Fidelity is proven by committed, deterministic output — not by trusting the extractor.

**Verification:**

- Every extractor has a `--check` mode that proves the committed outputs are current and exits
  **1** on missing, stale or unexpected files.
- Extractors warn on baseline-SHA drift (the pinned baseline from ADR-0003).

**Scope rules (the roster domain):**

- A form ships a file **only when some record's form roster references it** — extended to
  evo-referenced own forms via `exEvoRosters` (ADR-0012). "Emit everything the game has" is banned.
- Form art ships under a **flat** name: `site/assets/pokemon/<formEntryId>.png`. `scripts/extract/
  sprite-forms.mjs` is the single source of that rule and of the base-species candidate order; the
  base extractors import it and keep no local mirror.
- Name-only or no-art forms fall back to the base sprite in the UI — never a blank, never a crash.
- Base-species PNGs stay byte-identical to each other and to their source frames.

**The invariant:** committed data `form.sprite` set == on-disk form-PNG set == rosters ∪
evo-referenced own forms. It is enforced by `--check` plus a cross-extractor drift test, so data,
assets and rosters are a closed system.

**Provenance:** the scoped DESIGN.md exception names `site/assets/pokemon/` as the only
`references/` derivative on the site; §11 later generalises that to the three self-hosted asset
families (`site/fonts/`, `site/assets/pokemon/`, `site/vendor/`).

## Alternatives considered

- **Runtime conversion in the browser** — impossible under ADR-0001 (no build step, no modules,
  zero dependencies; a browser PNG decoder plus palette parser is not a dependency-free option).
- **Build-time conversion** — impossible under ADR-0003 (`references/` is read-only and outside the
  build) and ADR-0001 (there is no build step to hang it on).
- **Emitting all own-art forms regardless of roster** — bloat plus drift-test breakage; documented
  as rule 5 in the module header.
- **Name-only form rows** — the state #85 was reopened over.
- **Compositing palettes in the browser** — the zero-dependency rule bars a compositing path at
  render time.
- **Per-form runtime art lookup** — not possible without a build step; assets are committed files.

## Consequences

- **Positive:** Assets and data are deterministic, diff-able and citable: a reviewer can `git show`
  the committed output and check it against the pinned baseline.
- **Positive:** The divergence guard turned the silent question "which version's art?" into a
  committed list of 385 branch-divergent species, with the shared ids proven byte-identical where
  they are.
- **Positive:** One contract now governs fonts, sprites and the vendored 3D library (§11), so new
  asset families inherit the rule instead of inventing one.
- **Positive:** The drift guard makes data, assets and rosters a closed system — a missing or
  orphaned file fails CI instead of shipping.
- **Trade-offs:** Roughly 1,400 species sprites and 420+ form PNGs are committed to the repo. The
  counts move as the baseline and the roster move; what is binding is the invariant and `--check`,
  not any number.
- **Trade-offs:** Extractors must track the pinned baseline and be re-run when the game repo moves;
  a drift warning is advisory, so a silent move of the baseline is only caught by re-running.
- **Trade-offs:** The roster-domain rule is a deliberate, documented deviation from "extract
  everything" and is easy to violate by accident (a new roster family, a new sprite directory
  layout).
- **Trade-offs:** Form-sprite output now depends on a cross-extractor contract (`exEvoRosters`) —
  changing the evo data changes the sprite manifest.

## Where it lives today

- `scripts/extract/sprites.mjs` — species sprite compositing and the 8 → 5 → 8 GBA LCD round trip.
- `scripts/extract/pokedex.mjs` — the miniature preprocessor and the `--check` gate on data.
- `scripts/extract/sprite-forms.mjs` — `formSpriteFile`, `formSpriteManifest`, `formRosterDomain`,
  `addExtraRosters`, `exEvoRosters`: the single source of the form→art rule (rule 5 lives in its
  header).
- `site/assets/pokemon/` — the only `references/` derivative on the site.
- `data/pokedex.json` — `forms[].sprite` (a bare filestem string) plus the form's cited EX sources.
- `test/sprite-forms.test.mjs`, `test/ui/form-sprites.test.mjs` — the resolver and the drift guard.
- `package.json` — `extract:quests`, `extract:pokedex`, `extract:sprites`.
- `site/css/DESIGN.md` §10 (the scoped exception) and §11 (the three asset families).

## Caveats

- **The runtime-conversion alternatives are inferred, not discussed.** The digest records the
  chosen rule and the forces that forced it (zero dependencies, no build step, read-only
  `references/`, determinism, fidelity) but does not name browser-side or build-time conversion as
  weighed options. They are inferred from those recorded constraints. Present them as the options the
  constraints closed, not as a recorded debate.
- **`package.json` exposes `extract:pokedex` and `extract:sprites`, not a dedicated form-sprite
  target** — form-sprite work runs through the shared resolver imported by both, and `sprites.mjs`
  imports `sprite-forms.mjs`. Check the module before assuming a separate command exists.
