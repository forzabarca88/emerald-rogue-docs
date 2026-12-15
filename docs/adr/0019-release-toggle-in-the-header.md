# ADR-0019: Put the game-release toggle in the global header on every page

> The game release is now pickable from any page: the sticky header carries a
> `.release-toggle` segmented group (emitted by `js/nav.js`, one option per
> `releases.list` entry) wired to the same `ROGUE.setRelease` state the
> Versions page `#releases` chips drive, with a `--historical` honesty cue
> for non-documented selections. The control is the last row-1 item and
> wraps to its own row at narrow widths (a three-row header at 360px),
> extending DESIGN.md §4's row contract in a measured, documented way.
> Supersedes ADR-0018's header-chip rejection and its Versions-only selector
> trade-off in part.

- **Status:** Accepted
- **Supersedes (in part):** ADR-0018 (the header-chip rejection in its
  Alternatives and the "the selector lives on the Versions page only"
  trade-off in its Consequences/Caveats; its above-the-fold placement, data
  model, honesty model and citation decisions remain Accepted)
- **Date range:** 2026-12-15
- **Category:** ux / design
- **Sources:**
  - The owner directive (issue #211 round 3, 2026-12-15; delivered through
    the maintainer channel and NEVER posted as a GitHub comment, so it
    carries no comment id), verbatim:
    > Rejected - release version only able to be picked from 'Versions' page is silly. Fix that so that users can change this from any page similar to how they can change between Vanilla/Ex, you have approval to close issue once that is resolved.
  - Issue #211 (the original "visible and toggleable" ask) and its round-1
    rejection comment (comment id 7690412784, author the repo owner,
    2026-12-14), recorded in ADR-0018's Sources.
  - ADR-0017 and ADR-0018 (the release data model, the above-the-fold hero
    line and the Versions page selector this control extends).
  - git `0be45e9` (the failing guards first: the header-control suite, the
    wrap-aware responsive contract, the release.js wiring guard) and git
    `a65e556` (the implementation: the nav.js emission, the base.css rules,
    release.js on all 12 shells), branch `issue-211-r3-global-release-toggle`.
- **Related:** Assumes ADR-0018 (the release axis, the `release.js` state
  module and the honesty model this control renders) and ADR-0004 (the
  Vanilla/EX toggle whose reachability pattern the owner cited: "similar to
  how they can change between Vanilla/Ex"); interacts with ADR-0017 (the
  release data stays the single source: the control reads `releases.list`,
  never a re-derivation); partially supersedes ADR-0018.

## Context

Round 2 answered issue #211 by putting the documented release above the fold
(the hero line) and shipping a working selector, but that selector lives on
the Versions page only (ADR-0018). The owner rejected that reachability
outright:

> Rejected - release version only able to be picked from 'Versions' page is
> silly. Fix that so that users can change this from any page similar to how
> they can change between Vanilla/Ex, you have approval to close issue once
> that is resolved.

The directive has no GitHub comment id: it arrived through the maintainer
channel and was never posted as an issue comment. It is recorded here
verbatim with its date so the record survives the channel.

The directive names its own precedent: the Vanilla/EX toggle (ADR-0004) is
reachable from every page because `nav.js` emits it into the sticky header
on every page. The release axis needs the same reachability. Round 2 had
considered and rejected a header chip against DESIGN.md §4's measured row-1
contract (brand + search trigger + version toggle, all three pinned to fit
at 360px) and the ≤560px compact header contract, and ADR-0017's Caveats
pre-warned exactly this re-opening ("a future PO direction that wants the
release prominent in the header re-opens it with that contract in hand").
The owner's direction is that re-opening, with the contract in hand: the
question this record answers is how a fourth row-1 item lives inside a
measured header contract without breaking it.

## Decision

- **The global release control lives in the sticky header, on every page.**
  `js/nav.js` emits a `.release-toggle` segmented group after the version
  toggle: one `.release-toggle__option` button per `data/site.json`
  `releases.list` entry (the list's own newest-first order, the entry name
  as the label), the version toggle's segmented idiom with its OWN classes
  (`.release-toggle`/`.release-toggle__option`, never reusing
  `.version-toggle__option`). Clicking an option runs the SAME `?release=`
  contract from any page (`ROGUE.setRelease`: URL rewrite, localStorage
  persistence, one-time-override semantics), which is the owner's ask made
  literal: "change this from any page similar to how they can change
  between Vanilla/Ex".
- **The control is the LAST row-1 item, and it wraps at narrow widths.**
  Flex lines never backfill, so a control placed earlier in the DOM would
  drag the version toggle down with it when row 1 wraps; `nav.js` therefore
  emits the release toggle last. Where row 1 runs out of room the control
  wraps to its own row between row 1 and the nav (measured: inline from
  680px up, plus a 559–560px sliver of the compact band; wrapped at 360px
  and through 561–679px), so the header is two rows at desktop widths and
  three at narrow widths. This consciously extends DESIGN.md §4's "two rows
  at every width" contract (now documented as wrap mechanics, §4/§9) and
  the ≤560px compact row: at 360px the row-1 budget leaves ~25px of
  headroom (the scout measured 24.6px; re-measured ~16.6px counting every
  flex gap) and the control itself measures ~207px, so no real control fits
  inline there and the wrap IS the design, not a break.
- **A non-documented selection carries an honesty cue.** The
  `.release-toggle--historical` modifier drops the active fill from Emerald
  to Ink (the selected-but-distinct semantic) and the group carries a
  `title` naming the documented release: the control never reads as if the
  records were re-extracted from the older release (ADR-0018's honesty
  model, applied to the new surface; the Versions page honesty note carries
  the same fact).
- **The markup stays JS-only** (the search trigger / version toggle pattern:
  omitted from the static shells, never rendered inert), and `release.js`
  now loads on all 12 shells so `ROGUE.release` exists everywhere. The
  no-JS contract is unchanged: the documented release stays in the static
  footer line on every page.
- **The Versions page `#releases` selector stays** as the detail surface
  (the selected release's facts, citation and honesty note); the header
  control and the chips drive one state and stay in sync in both directions
  (pinned by tests).

## Alternatives considered

- **A fourth row-1 item with wrap behaviour at narrow widths (CHOSEN):**
  fits the measured budgets (inline from 680px up), keeps the existing
  nav.js emission pattern and segmented idiom, and the wrap is honest (a
  three-row header at 360px) instead of overflow or clipping. The cost is
  documented, not hidden: DESIGN.md §4/§9 extend, and the header grows a
  row at narrow widths.
- **Shrinking row 1 to fit the control inline at 360px**, rejected against
  measurement: the row-1 budget at 360px is 328px of content, and brand +
  search trigger + version toggle + their flex gaps already occupy ~311px of
  it (the scout measured 24.6px of headroom; 16.6px re-measured counting
  every gap), while the control itself measures ~207px. No padding trim
  closes a ~180px gap without shrinking the brand, trigger or toggles below
  their measured floors.
- **Putting the control on the nav row (row 2)**, rejected: the nav row's
  width is pinned (the eleven links must span the full content width and
  never scroll at ≥821px: the `navWidth` pin in
  `test/ui/responsive.test.mjs`), and a row-2 sibling of the nav would
  either break that pin or inherit the nav's scrollable-nav allowance (the
  invisible-horizontal-scroll failure mode issue #90 exists to prevent).
- **A hamburger / collapsed menu**, rejected: none exists on the site (the
  eleven links are contract-pinned visible at full content width, issue
  #90), and building one for a single control would add a new component
  family and a new signature motif against DESIGN.md §5.3's "do not invent
  new ones".
- **A combined release+branch control** (one segmented group for both
  axes), rejected: it would fuse the two orthogonal axes (ADR-0017: a
  release says which version of the game is documented, a branch says which
  build a record describes), breaking the axis separation the version
  toggle's tests pin, and ADR-0004's toggle machinery is deliberately
  untouched by this work.
- **A dropdown (native `<select>`) instead of a segmented group**, rejected:
  a select would add a new popover/overlay component to the DESIGN.md §6
  class whitelist (the search palette is the site's only overlay idiom),
  while the segmented group reuses the version toggle's existing button +
  `aria-pressed` idiom with no new component family.

## Consequences

- **Positive:** the release axis is reachable from every page, matching the
  Vanilla/EX toggle's reachability (the owner's ask), with no new page and
  no new component family.
- **Positive:** one state, two surfaces: the header control and the
  `#releases` chips share `ROGUE.release`/`setRelease`/`onReleaseChange`,
  so they cannot drift (the two-way sync is pinned by tests).
- **Trade-offs:** DESIGN.md §4's "two rows at every width" becomes "two
  rows at desktop widths, three at narrow widths", §9's breakpoint rows are
  wrap-aware, and the measured crossovers (680px desktop; the 559–560px
  compact sliver) are documented. ADR-0018's header-chip rejection and
  Versions-only trade-off are superseded in part by this record (its
  remainder stays Accepted).
- **Trade-offs:** the header is three rows at 360px (and through
  561–679px), so the sticky header is taller at narrow widths. The strips'
  sticky top reads the MEASURED `--site-header-h` (never hardcoded), so
  nothing clips, and the 360px screenshot-verify rule now covers a
  three-row header.
- **Unchanged:** the hero release line and the footer line stay
  documented-anchored and byte-identical (the above-the-fold fact and the
  no-JS contract); the release data model, lockstep and build gate
  (ADR-0017/0018) are untouched: the control reads `releases.list`, so a
  future release is still a data change only.

## Where it lives today

- `site/js/nav.js`: `releaseOptionsHtml` (the group markup, `''` when the
  releases data is absent: never an inert control) + `syncRelease` (the
  `--active`/`aria-pressed`/`--historical` + title sync, first paint
  included) + the `ROGUE.onReleaseChange` subscription; the group is emitted
  LAST in row 1.
- `site/css/base.css`: the `.release-toggle` family (the segmented idiom,
  the dual-selector active rule, the `--historical` Ink fill, the ≤560px
  compact paddings) + the wrap-aware header comment.
- `site/js/release.js`: the release-axis state, now loaded on all 12 shells
  (the script tag after `version.js`).
- `site/*.html`: the 12 shells, each carrying the `release.js` script tag
  (the control markup itself stays JS-only).
- `site/css/DESIGN.md`: §4 (the wrap mechanics + the measured crossovers),
  §5.1 (the chip-rejection HISTORY + the owner override), §5.4 (the
  control's contract), §6 (the class row), §9 (the wrap-aware breakpoint
  rows + the three-row screenshot rule), §10 (the don't-restyle list).
- `test/ui/release.test.mjs`: the header-control suite (every page: one
  option per list entry, the documented release active by default; the 360px
  wrap + 1280px inline; the `?release=` rewrite + persistence + historical
  cue from a non-versions page; the two-way header/chips sync; the
  already-active no-op; the one-time `?release=` override).
- `test/ui/responsive.test.mjs`: the wrap-aware header contract (the nav
  strictly below EVERY row-1 item, the release toggle included; two rows at
  1280px, three at 360px; no overflow).
- `test/e2e.test.mjs`: the served-page guard (release.js after version.js
  on every page).

## Caveats

- **The semantic gap between the two toggles is deliberate and
  load-bearing.** The Vanilla/EX toggle changes site CONTENT globally
  (`ROGUE.filter()` re-scopes records per build, ADR-0004); a release
  switch CANNOT change records: the guide's records are extracted from the
  2.2.1 baseline and stay so (the honesty model, ADR-0018), so the header
  control switches the displayed release CONTEXT (the `#releases` detail +
  the `--historical` cue), never the records' basis. What WOULD make a
  release content-global is the ADR-0004 overlay path (per-release record
  overlays), not this control.
- **The header is three rows at narrow widths** (360px and through
  561–679px): the measured `--site-header-h` keeps every sticky offset
  honest, but the taller header eats vertical space on small screens; that
  is the accepted cost of global reachability without a hamburger.
- **The "Game release" group label is duplicated** on the Versions page (the
  header control's `aria-label` and the `#releases` chips' `role="group"`
  label): same axis, two surfaces, deliberate (each surface needs its own
  accessible name); the two stay in sync through the shared state.
- **Issue #211's close approval rides with this record:** the owner's
  directive carries "you have approval to close issue once that is
  resolved", so closing #211 is authorised once the global control ships
  (the resolution IS this record's decision).
- The 559–560px inline sliver is a measurement fact, not a designed target:
  the compact band's controls fit row 1 only in its top 2px. Any future
  control added to row 1 moves both crossovers and must re-measure them (the
  360px screenshot-verify rule is the gate).