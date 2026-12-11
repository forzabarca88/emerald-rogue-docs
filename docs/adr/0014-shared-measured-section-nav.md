# ADR-0014: Sticky section navigation is a shared, JS-measured component, and in-detail navigation never writes the hash

> Site-wide section navigation is one shared, JS-measured component; detail-view jump chips are
> buttons that scroll, never hash anchors — the deep-link contract is unbreakable by construction.

- **Status:** Accepted
- **Date range:** 2026-11-13 → 2026-11-15
- **Category:** ux
- **Sources:**
  - git `adf8fc9` (PR #104, 2026-11-14) — shared `.section-nav` + `ROGUE.sectionNav`;
    "publish the measured header height on `<html>` as `--site-header-h` … measured, never
    hardcoded".
  - git `365e5e4` (2026-11-14) — six pages converted; page-scoped chip CSS deleted.
  - git `f6aa252` (2026-11-14) — strips for the three strip-less pages; `home.js` intentionally
    gets none, recorded in DESIGN.md.
  - git `6c9dc75` (PR #109, 2026-11-15) — the `target` item variant: `<button>` chips, no anchors;
    "the hash contract is unbreakable by construction"; measured clearances
    `--dex-section-clear` / `--dex-detail-clear`.
  - git `c6094b4` (2026-11-15) — UI suite asserting zero anchors in the detail strip.
  - git `e3e0190` (2026-11-15) — latest commit in the session evidence window.
  - Session digest `2026-11-11T07:17:12Z…part02` [10:12] (issue #98 scout: "persistent section
    navigation … at any time") and [2026-11-15 09:55] (reopened-#98 scout: the hash-constraint
    analysis).
  - Issues #98 (twice), #109.
- **Related:** Assumes ADR-0005 (the components contract in DESIGN.md; §6/§9 rows). This ADR's
  hash rule is load-bearing for ADR-0016: the detail strip's "never write the hash" invariant is
  what lets the entry-keyed `#rec-pokedex-<id>~<slug>` scheme exist without the detail page ever
  disturbing routing.

## Context

Six pages had static anchor strips, three had none, and there was no quick way to jump between
sections while scrolling (issue #98, filed twice). The obvious fix — a sticky strip — collides
with two constraints:

1. **The Pokédex detail view's deep-link contract.** A hash of any form other than
   `#rec-pokedex-<id>` drops the page back to the overview. Any anchor chip inside the detail
   (`href="#dex-f-abilities"`) would write a hash and destroy the user's entry state on every
   internal jump.
2. **Sticky offsets cannot be hardcoded.** The site header is two rows tall and shrinks at a
   ≤560px viewport; a fixed `top: 88px` (or whatever) silently mispositions on resize. The
   measured-offset pattern existed before this ADR — the browse bar's pin (PR #89, predating this
   ADR's own evidence window) first published a measured header height — but this decision generalises it
   into the shared component.

The detail view had grown to "up to 292 rows on Mew" (forms above the move tables), so a
strip-less detail was no longer acceptable either; it needed to navigate between sections without
touching the URL.

## Decision

- **Site-wide sticky section navigation is ONE shared component**: `ROGUE.sectionNav` in
  `site/js/render.js` plus the `.section-nav` contract in `site/css/components.css`. Chip sets
  are derived from the page's own content — no page hand-types the strip.
- **Offsets are JS-measured, never hardcoded.** `ROGUE.sectionNav`-pinning pages read
  `--site-header-h` (published on `<html>` by `site/js/nav.js`) plus per-page measured clearances
  (`--dex-section-clear`, `--dex-detail-clear`, and the browse stack's `--dex-browse-top`).
- **Every page either ships a strip or records the no-strip decision.** Ten pages have strips;
  `home.js` intentionally gets none, and that decision is recorded in DESIGN.md — silence is a
  decision, not an oversight.
- **In-detail navigation never writes the hash.** The detail strip's jump chips are
  `button.chip[data-target]` action chips (not `<a href="#…">`), wired by ONE delegated
  `scrollIntoView()` listener, with JS-only `dex-f-*` jump ids that are not hash anchors. The
  hash contract is "unbreakable by construction": no click path from within the detail can alter
  the address bar.
- **The zero-anchor invariant is tested.** `test/ui/section-nav.test.mjs` and
  `test/ui/pokedex-detail-nav.test.mjs` assert the layout contracts (pinning, single-line-ness
  at the 360px viewport, scroll clearance) and assert that the detail strip contains no anchors.

## Alternatives considered

- **Per-page static strips** (the prior state) — duplicated styling per page, and three pages
  ended up with none.
- **Hash-anchor chips in the detail** — the obvious implementation, and it would have broken
  `#rec-pokedex-<id>` routing by construction: every internal jump would return the page to the
  overview. This is the one alternative the contract exists to eliminate.
- **Hardcoded sticky offsets** — would break under the two-row header and the ≤560px set; the
  repo had already been burned by hardcoded geometry.

## Consequences

- **Positive:** One navigation contract across ten pages plus one documented exception; the
  component is written and styled once.
- **Positive:** The hash-safe detail strip cannot be violated by a careless future change without
  also editing the component — the button-only markup plus the zero-anchor test close the class.
- **Positive:** Pinning, single-line-ness and scroll clearance are now layout contracts pinned by
  the UI suite rather than by eyeballing screenshots.
- **Trade-offs:** Sticky offsets add JS measurement at load and on resize. The Pokédex page now
  layers three measured clearances plus a page-scoped top override — a stack a new feature could
  get wrong.
- **Trade-offs:** Every future detail view must remember the hash rule. Nothing stops a new detail
  page from reaching for `href="#…"` except review, this ADR, and the detail-nav suite (which is
  pokedex-scoped, so a brand-new detail page's strip would need a new pin).

## Where it lives today

- `site/css/components.css` — the `.section-nav` contract (and its DESIGN.md §6 row).
- `site/js/render.js` — `ROGUE.sectionNav`, including the `target`-item variant that emits
  buttons.
- `site/js/nav.js` — publishing `--site-header-h` on `<html>`.
- `site/js/pages/pokedex.js` — `detailNavItems`, `bindDetailNav`, `setBrowseTop`; the
  `dex-f-*` jump ids.
- `test/ui/section-nav.test.mjs`, `test/ui/pokedex-detail-nav.test.mjs`.
- `site/css/DESIGN.md` §6 (component row; the no-strip exception).

## Caveats

The measured-offset rule originated with the browse bar's pin (PR #89) — earlier evidence than
this ADR's digests cover. This ADR extends that rule to the
shared component and the measured section clearances; it does not retroactively decide PR #89's
pinning mechanics.
