# ADR-0024: Collapse the Pokedex filters behind a disclosure on narrow screens and hold the mobile sticky budget

> On narrow screens the Pokedex browse toolbar is fully expanded at every
> width: ten region chips and three selects wrap into extra rows inside
> the sticky `.dex-browse` bar, the header and the overview
> `.section-nav` pin above it, and the first tile is pushed down the
> viewport before the player has seen any results. This record makes the
> filters a Pokedex-only, page-scoped disclosure at or below the
> existing 820px breakpoint: the search input, a Filters button, an
> active-filter summary, the count line and the pager stay always
> visible, and the region chips and selects collapse into a
> `#dex-filters` panel behind the button. The same breakpoint gains a
> 44px floor for the shared header controls and pager buttons, and the
> section-nav strip's single-line scroll range widens from 560px to
> 820px. The collapsed state at 390x844 must fit a combined sticky
> budget of 350px with the first tile above the fold.

- **Status:** Accepted
- **Date range:** 2026-12-22
- **Category:** ux / design
- **Sources:**
  - GitHub issue #228, "mobile sticky budget and filters disclosure": the
    sticky header, the always-expanded `.dex-browse` toolbar and the
    overview `.section-nav` together consume too much of a narrow
    viewport on the Pokedex, and the narrow-screen header and pager
    controls sit below a comfortable touch target. The budget target
    and the disclosure shape recorded here are the decision for that
    issue; no game-source fact is at stake, so no baseline citation is
    needed.
  - `PLAN.md` (repo root, branch `ai-221-227-decision-flows`): step 6
    locks this record as the step-5 companion to ADR-0023, step 7
    writes the red-first mobile guards for it, and step 8 implements it.
  - The current `site/js/pages/pokedex.js` (pre-change evidence):
    `browseSection()` emits the toolbar inline, the 10 region chips
    (`All` plus the data-derived region set) and the variant, sort and
    type selects in one flex-wrap row, with no disclosure and no
    `filtersOpen` state; `updateBrowse()` refreshes only the grid,
    count line, empty message and pager, then syncs the region chips'
    `aria-pressed` state; `setBrowseTop()` measures the header and bar
    and publishes `--dex-browse-top`, `--dex-scroll-clear` (header plus
    bar plus 16px, the pin offset for the overview strip) and
    `--dex-section-clear` (header plus bar plus strip plus 16px, the
    scroll margin for the overview sections) on `<main>`. The search
    input, count line and pager already live in the sticky bar, and the
    overview `.section-nav` pins at `top: var(--dex-scroll-clear)`.
  - The current `site/css/base.css` (pre-change evidence): the
    `<=820px` block only shrinks the brand size, and the `<=560px`
    compact band shrinks `.site-search-trigger` to 28px by 28px and
    tightens the toggle options so row 1 fits at 360px.
    `site/css/components.css` gives `.section-nav` its single-line,
    hidden-scrollbar scroll treatment at `<=560px` only. The
    `<=820px` breakpoint already exists in `base.css`, `pages.css`,
    `tokens.css` and `DESIGN.md` §9, so this record needs no new
    breakpoint value.
- **Related:** Refines ADR-0019 (the release toggle stays in the global
  header on every page with no layout change: only the touch-target
  floor at `<=820px` is added) and ADR-0014 (the section-nav strip
  stays a shared, JS-measured component and in-detail navigation still
  never writes the hash: only its single-line scroll range widens from
  `<=560px` to `<=820px`). Assumes ADR-0005 (the `DESIGN.md` §6/§9
  contract that the new page-scoped rules land in) and ADR-0006 (the
  guards run against the built artifact in a real browser). Interacts
  with ADR-0023 (same branch and PR, finalised in the same
  docs-maintenance step; neither record's decision depends on the
  other's). No supersession: every record refined here keeps its
  mechanism and only gains the narrow-screen behaviour stated below.

## Context

The Pokedex browse bar was built for a world where wrapping was cheap.
`browseSection()` lays the search input, the 10 region chips and the
three native selects (variant, sort, type) into one flex-wrap toolbar,
followed by the count line and the pager, all inside the sticky
`.dex-browse` bar. `setBrowseTop()` handles the consequence honestly:
it measures the bar rather than hardcoding it, because the chips wrap
to extra rows at 360px, and the overview `.section-nav` pins at the
measured `--dex-scroll-clear` just under the bar. Measurement keeps the
sticky stack correct, but it does not make it short. At phone widths
the expanded toolbar grows the pinned stack, and the header plus bar
plus strip leave the first `.dex-tile` below the fold on a 390x844
viewport: the player meets a wall of filters before any result.

The narrow-screen chrome has the same shape of problem. The `<=560px`
compact band buys row-1 fit at 360px by shrinking the search trigger to
28px, and the `.section-nav` single-line scroll rule stops at 560px,
so between 561px and 820px the strip wraps into two or three pinned
rows, spending more of the same budget. The 44px touch target is the
floor this record adopts for the primary controls in that range,
rather than a cosmetic preference.

Issue #228 therefore asks for a budget, not a restyle: at 390x844,
collapsed, the header, `.dex-browse` and the overview `.section-nav`
together must measure at most 350px, and the first `.dex-tile` must be
above the fold. Collapsing the filter set is the only lever that buys
that much room without removing anything the player needs to see:
search, the current result count and paging are result-facing, while
the chips and selects are one-time choices that deserve a summary, not
permanent rows.

## Decision

- **Pokedex-only, page-scoped disclosure, at `<=820px` only.** The
  region chips (10, including `All`) and the variant, sort and type
  selects move into one `#dex-filters` panel inside the toolbar, behind
  a Filters button. The disclosure is implemented in
  `site/js/pages/pokedex.js` and `site/css/pages.css` only: it is not
  a shared component, not a generic helper other pages adopt, and not
  `<details>`/`<summary>`. Above 820px the toggle button and the
  active-filter summary are hidden and the panel wrapper uses
  `display: contents`, so the toolbar's children participate in the
  flex layout exactly as they do today and the desktop toolbar layout
  is byte-identical. The wrapper exists in the DOM at every width;
  `display: contents` is what keeps the desktop layout unchanged, and
  visibility is gated by the `<=820px` media query, not by the open
  state alone, so desktop never collapses.
- **Always visible versus collapsed.** Always visible at every width,
  including collapsed at `<=820px`: the search input, the Filters
  disclosure button, the active-filter summary, the count line
  (`#dex-count`) and the pager (`#dex-pager`). Collapsed into
  `#dex-filters` at `<=820px`: the 10 region chips and the variant,
  sort and type selects. The search input stays outside the panel:
  filtering by text is the primary path and must never need an extra
  tap. The count line and pager stay outside the panel for the same
  reason: the player must see how many results the current filters
  produced and be able to page without reopening the panel.
- **Button idiom and state.** The Filters control is a
  `button[type="button"]` using the site's existing toggle idiom:
  `aria-pressed` and `aria-expanded` (both mirroring the open state),
  with `aria-controls` pointing at `#dex-filters`, bound by click in
  `bindToolbar` like the region chips. The state lives in
  `state.filtersOpen`, defaulting to `false`, on the same page state
  object as the query, region, variant, sort and type selections. It
  is preserved across full renders and across `updateBrowse()` swaps:
  opening the panel and then changing a filter, paging, or re-rendering
  must not silently collapse it. The summary is rendered from one
  `activeFilterSummary()` helper used in both `browseSection()` and
  `updateBrowse()`, so the full render and the partial swap can never
  disagree. The helper treats a filter as non-default when
  `state.region !== 'all'`, `state.variant !== 'all'`,
  `state.type !== 'all'` or `state.sort` is not the default
  (`dex-asc`); the search query is not part of the summary. The summary
  is hidden when every filter is default, and shows the non-default
  selections when any is set. There is no auto-collapse on selection:
  picking a chip or changing a select updates the summary and the
  results and leaves the panel as the player left it.
- **Sticky geometry re-measures on toggle.** The toggle handler flips
  `state.filtersOpen`, updates `aria-expanded`/`aria-pressed`, shows or
  hides the panel, and then calls `setBrowseTop()` so
  `--dex-browse-top`, `--dex-scroll-clear` and `--dex-section-clear`
  are re-measured for the new bar height. The overview
  `.section-nav` pins at `top: var(--dex-scroll-clear)` and the
  overview sections take their scroll margin from
  `--dex-section-clear`, so a toggle without a re-measure would pin
  the strip over the bar (expanded) or leave a dead gap under it
  (collapsed). `setBrowseTop()` already runs on load, on every render
  and on resize; the toggle is a new, required call site, not a
  replacement for any of those.
- **Shared chrome at `<=820px`.** In `site/css/base.css`, the
  `<=820px` block gains `min-height: 44px` for `.site-search-trigger`,
  `.version-toggle__option`, `.release-toggle__option` and
  `.site-nav__link`. The `<=560px` 28px search-trigger shrink
  (`width: 28px; height: 28px`) is removed: the trigger takes its base
  sizing with the 44px floor, and the header's row structure and
  wrapping are unchanged (ADR-0019 refinement, no layout change; the
  measured header height is picked up by the existing
  `--site-header-h` and `setBrowseTop()` measurement). In
  `site/css/pages.css`, the pager buttons gain `min-height: 44px` at
  `<=820px`: `.page--pokedex .dex-pager__btn` and
  `.page--items .items-pager__btn`. This is shared chrome, so it
  applies on every page that carries the header or a pager, not only
  on the Pokedex.
- **The section-nav single-line range widens.** In
  `site/css/components.css` the `.section-nav` rule (flex-wrap nowrap,
  horizontal overflow, hidden scrollbar) moves from `<=560px` to
  `<=820px`, so chips scroll on one line through the whole narrow
  range instead of wrapping into two or three pinned rows. The
  hidden-scrollbar treatment is unchanged; only the breakpoint
  boundary moves.
- **The `<=820px` breakpoint is reused.** No new breakpoint value is
  introduced anywhere by this record: the disclosure, the 44px floors
  and the single-line strip all key off the existing `<=820px`
  breakpoint, and `DESIGN.md` §6 (the new page-scoped
  `.dex-filters`/`.dex-filters__toggle`/`.dex-active-filters` rows and
  the updated pager rows) and the §9 `<=820px` row land in the same
  implementation step.
- **The budget target is a testable acceptance criterion.** At
  390x844 with the disclosure collapsed, the combined `offsetHeight`
  of the header, `.dex-browse` and the overview `.section-nav` must
  be at most 350px, and the first `.dex-tile`'s top must be less than
  844px. The guards are written red-first against the current code
  (PLAN step 7) and run against the built artifact in a real browser
  (ADR-0006); a collapsed state that merely looks shorter does not
  count, and neither does one that passes only in the default
  version.

## Alternatives considered

- **A shared disclosure component site-wide.** Rejected: only the
  Pokedex has a sticky filter bar with this geometry problem. A shared
  component would drag a Pokedex-shaped API (panel, summary, sticky
  re-measure) onto pages that do not need it, and the summary and
  re-measure hooks are page-specific by nature. Page-scoped code keeps
  the blast radius at one page's script and CSS.
- **`<details>`/`<summary>`.** Rejected: the site's toggle idiom is
  the `aria-pressed`/`aria-expanded` button (the region chips and both
  header toggles), and the panel's visibility must be gated by the
  `<=820px` media query with the desktop `display: contents`
  treatment. Native details element semantics and keyboard behaviour
  do not carry the `state.filtersOpen` preservation across
  `updateBrowse()` swaps, and styling the summary marker away still
  leaves a second, divergent disclosure idiom in the codebase.
- **Auto-collapse on filter selection.** Rejected: a player tuning
  three selects or scanning region chips needs the panel to stay put;
  collapsing after the first tap trains players to expect the panel to
  vanish and hides the next control they were reaching for. The
  summary, not collapse, is the feedback that a selection landed.
- **Moving the count line or pager behind the disclosure.** Rejected:
  results feedback and paging are the payoff of the filter bar. The
  budget is bought by collapsing the choice controls, not by hiding
  the consequence of choosing.
- **Global `.table` or shared component changes.** Rejected: nothing
  in this record touches `.table`, `.grid` or `.card`. The pager and
  header floors are targeted `min-height` rules on named selectors,
  and the strip change is a breakpoint boundary on an existing rule,
  not a component redesign. ADR-0023 makes the same point for the AI
  section: shared components stay untouched unless the shared
  contract itself is wrong.
- **Hiding the nav scrollbar affordance differently.** Rejected:
  keeping the multi-row wrap and merely hiding scrollbars (or
  replacing the hidden-scrollbar rule with a fade or a custom
  affordance) leaves the pinned strip two or three rows tall, which
  is the budget problem itself. The fix is one scrollable line with
  the existing hidden-scrollbar treatment, through `<=820px`.
- **A new breakpoint.** Rejected: `<=820px` already exists in
  `tokens.css`, `base.css`, `pages.css` and `DESIGN.md` §9 as the md
  boundary. A disclosure-specific breakpoint would create a second
  narrow-screen boundary for the header floors and the strip to
  drift against, for no measured benefit.

## Consequences

- **Positive:** the collapsed Pokedex at 390x844 meets a stated,
  measured budget: header plus bar plus strip at most 350px, first
  tile above the fold, with the search, summary, count and pager
  still visible. The disclosure removes wrapped filter rows, not
  functionality: every filter remains one tap away, and the summary
  keeps non-default selections legible while collapsed.
- **Positive:** the desktop toolbar is unchanged by construction:
  above 820px the wrapper is `display: contents` and the toggle and
  summary are hidden, so no desktop layout, screenshot or smoke pin
  moves. The shared-chrome changes are `min-height` floors and one
  breakpoint boundary, so their effect is confined to `<=820px`.
- **Positive:** sticky correctness survives the new height change:
  the toggle calls the existing `setBrowseTop()`, so
  `--dex-scroll-clear` and `--dex-section-clear` track the bar as it
  expands and collapses, exactly as they already track wrapping and
  resize.
- **Trade-offs:** one more piece of page state, `state.filtersOpen`,
  must survive both render paths, and the summary must be kept
  identical between `browseSection()` and `updateBrowse()`. The
  single `activeFilterSummary()` helper is the mitigation; a second
  copy of the summary logic in either path is a contract violation.
- **Trade-offs:** the 44px floors can raise the header's measured
  height at narrow widths. That is absorbed by the existing
  measurement (`--site-header-h` and `setBrowseTop()`), not by CSS
  offsets, so the sticky stack stays correct, but the budget guard
  must pass with the taller header, not instead of it.
- **Trade-offs:** the `<=820px` single-line strip can scroll
  horizontally where it previously wrapped. Chips are still fully
  reachable by scroll, and the strip's height drops, but a player who
  previously saw two rows of chips now sees one row plus a scroll.
  This is the intended trade, recorded in ADR-0014's terms: the
  component's mechanism is unchanged, only its narrow-screen shape.

## Where it lives today

As implemented: the Pokedex filters are a `<=820px` disclosure
behind a Filters button, the header and pager controls carry a
44px floor at `<=820px`, and the `.section-nav` strip is one
scrolling line through the whole narrow range. Measured collapsed
at 390x844, the header plus `.dex-browse` plus the overview
`.section-nav` total 333px (inside the 350px budget) and the
first `.dex-tile` sits at about 627px, above the 844px fold.

- `site/js/pages/pokedex.js`: the region chips and the variant,
  sort and type selects wrapped in `#dex-filters`, a Filters
  `button` carrying `aria-pressed`/`aria-expanded`/`aria-controls`,
  `state.filtersOpen` (default `false`, preserved across full
  renders and `updateBrowse()` swaps), the single
  `activeFilterSummary()` helper called from both `browseSection()`
  and `updateBrowse()`, and a toggle handler in `bindToolbar()`
  that flips the state, updates the aria attributes and calls
  `setBrowseTop()` to re-measure the sticky clearances.
- `site/css/pages.css`: the `<=820px` `.dex-filters` /
  `.dex-filters__toggle` / `.dex-active-filters` rules (panel
  hidden when collapsed, wrapper `display: contents` above 820px,
  toggle and summary hidden above 820px, collapsed-bar compaction),
  `min-height: 44px` for `.page--pokedex .dex-pager__btn` and for
  `.page--items .items-pager__btn` at `<=820px`.
- `site/css/base.css`: `min-height: 44px` for
  `.site-search-trigger`, `.version-toggle__option`,
  `.release-toggle__option` and `.site-nav__link` at `<=820px`, and
  removal of the `<=560px` 28px search-trigger shrink (the trigger
  keeps its base sizing under the 44px floor).
- `site/css/components.css`: the `.section-nav` single-line,
  hidden-scrollbar rule extended from `<=560px` to `<=820px`.
- `site/css/DESIGN.md`: §6 entries for `.dex-filters` /
  `.dex-filters__toggle` / `.dex-active-filters` (and the
  `.dex-browse` row noting the disclosure), and the §9 `<=820px`
  and `<=560px` rows recording the 44px floors, the widened
  single-line strip and the disclosure.
- `test/ui/mobile.test.mjs`: the guards at 390x844 (collapsed panel
  and summary/count/pager visibility, first tile above the fold,
  the 350px sticky budget, disclosure toggling and re-measurement,
  44px header and pager targets in both builds) and at 768px and
  360px (disclosure, single-line `.section-nav`, no overflow),
  using the harness's `isMobile`/`hasTouch` passthrough; `pokedex`
  and `items` are in the toggle-sensitive set.
- `docs/adr/README.md` and `project-structure.md`: the ADR index
  row for ADR-0024 and one-liners for all touched and new files.

## Caveats

As they read against the implemented, guarded behaviour.

- **The budget is a collapsed-state target at one viewport.** The
  350px combined-height and first-tile-above-the-fold criteria are
  defined at 390x844, collapsed, and the measured collapsed state
  meets them: 333px of sticky chrome with the first `.dex-tile` at
  about 627px. The expanded state is intentionally taller: opening
  the panel pushes the first tile down, and the guard asserts the
  expanded `--dex-scroll-clear` exceeds the collapsed one, so the
  taller expanded bar is the disclosure working, not a failure.
  The 360px regression and 768px spot checks guard overflow and
  single-line behaviour, not the 350px number.
- **Count and pager stay always visible.** At every width, and
  collapsed at `<=820px`, the search input, the Filters button, the
  active-filter summary, the count line (`#dex-count`) and the pager
  (`#dex-pager`) remain visible; only the region chips and the
  variant, sort and type selects collapse into `#dex-filters`.
- **`filtersOpen` is session state, not persisted preference.** It
  survives full renders and `updateBrowse()` swaps within a page
  load because it lives on the page's state object, and it defaults
  to `false` on load. This record does not claim persistence across
  navigation, reload or the version toggle beyond the re-render
  preservation stated in the Decision.
- **The summary is derived, not stored.** `activeFilterSummary()`
  reads `state.region`, `state.variant`, `state.type` and
  `state.sort` on every render; there is no cached summary string to
  go stale. The search query is deliberately excluded from the
  non-default definition, because the input itself is always visible
  and already shows what was typed.
- **`aria-pressed` and `aria-expanded` both track the open state.**
  They are two attributes on one control, not two independent
  states: the pressed ring and the expanded panel always move
  together, and the toggle handler is the only writer.
- **Desktop equivalence means layout, not DOM.** The `#dex-filters`
  wrapper, the toggle button and the summary exist in the markup at
  every width; above 820px the wrapper is `display: contents` and
  the toggle and summary are hidden, so the rendered toolbar layout
  is unchanged. A DOM diff is expected; a layout diff is not.
