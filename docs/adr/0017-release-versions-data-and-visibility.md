# ADR-0017: Treat documented game releases as site data, locked to the baseline and rendered in the footer

> The documented game release is site data: a `releases` block in `data/site.json` (a `list` plus a
> `documented` pointer), locked to `scripts/verify/baseline.json`, rendered as a dedicated footer
> line on all 12 pages, and gated by the build. Future releases are data changes, not code changes.

- **Status:** Accepted (placement and selector-deferral decisions superseded in part by ADR-0018; data-model, lockstep and build-gate decisions remain Accepted)
- **Date range:** 2026-12-14
- **Category:** data-model / ux
- **Sources:**
  - Issue #211 ("Game release version unclear"): "The latest released version of the game is
    `v2.2.1` but it is not clear on the site that the docs are based on that version. Find out
    where this is stored in the source code and make it visible and toggleable on the site (for
    future releases). This also means that the architecture and design must support more than just
    the latest game release."
  - The game repo's `src/data/rogue_strings.h`: L6 `gText_RogueVersion` (v2.2.1a on the vanilla
    branch, v2.2.1 on expansion) and L9 `gText_RogueVersionPrefix` (EX); the version strings as
    recorded in `scripts/verify/baseline.json` (`vanilla.version`, `expansion.version`).
  - git `dd9683b`, git `9316403`, git `5a4de05` (branch `issue-211-release-version`, issue #211):
    the failing guards first (the releases lockstep and the 12-shell footer visibility), then the
    `releases` data block with its `validateReleases` build gate, then the footer rendering in
    `nav.js` and the 12 static shells.
  - git `015c4f6` / PR #212: the ADR-record rule that makes this record mandatory for the
    decision.
- **Related:** Assumes ADR-0002 (the releases block is site data the build validates, never a
  renderer re-derivation) and ADR-0003 (the version strings are cited game facts, locked to the
  recorded baseline the verify scripts diff from); interacts with ADR-0004 (the Vanilla/EX overlay
  axis this release axis sits beside, not inside: the toggle machinery stays untouched).

## Context

Issue #211 put a simple question to the site: which version of the game do these docs describe?
The answer existed, but only where nobody reads it. The game source carries it in
`src/data/rogue_strings.h` (L6 `gText_RogueVersion`, plus the EX prefix at L9), and the docs repo
records it in `scripts/verify/baseline.json` (`vanilla.version: "v2.2.1a"`, `expansion.version:
"EX v2.2.1"`). That file is dev-only: it never ships, and the site itself showed the documented
release nowhere. The only version UI was the Vanilla/EX toggle (ADR-0004), which answers "which
build am I reading" but not "which release is this based on".

The issue asked for three things: find where the version lives, make it visible and toggleable for
future releases, and make the architecture support more than the latest release. The third ask was
the load-bearing one: the site's model assumed a single baseline (two branch SHAs in
`baseline.json`, mirrored into `site.json` `citations.ref` under a lockstep test), so "the
documented release" had no shape at all, let alone one that could grow.

## Decision

- **Documented game releases are site data.** `data/site.json` gains a top-level `releases` block:
  a `list` of release entries (each with an `id`, a display `name`, per-branch `versions`, and a
  `source` citation into the game repo) plus a `documented` pointer naming the entry the site
  shows. The shape is multi-release from day one; today it holds one entry.
- **The release is locked to the baseline.** The documented entry's `versions` must equal
  `scripts/verify/baseline.json`'s per-branch version fields, asserted by the bump-together guard
  in `test/baseline.test.mjs` (the same lockstep pattern as `citations.ref`): the release line the
  site renders can never drift from the baseline the verify scripts diff from.
- **The release line renders on all 12 pages, with and without JS.** The static shells carry the
  line verbatim in their no-JS footer (`<p class="site-footer__release">`), and `nav.js`'s
  `buildFooter` composes it from the data when JS runs (`releaseParagraph`: the documented entry's
  `name` + `versions`, joined through `versions.order`/`versions.labels`, escaped, and omitted
  defensively when the block is absent). No version literal is hardcoded in the JS, so a future
  release is a data change only. The rendered line today reads: "These docs are based on game
  release v2.2.1: Vanilla v2.2.1a, EX v2.2.1."
- **The build is the gate.** `validateReleases` in `scripts/build.mjs` fails loudly naming
  `data/site.json` when the contract breaks (a missing block, a `documented` that names no list id,
  duplicate or empty ids, `versions` not keyed exactly by `versions.order`, a missing `source`),
  proven by the poisoned-releases build test in `test/e2e.test.mjs`. Release ids are plain
  non-empty unique strings, deliberately NOT the `BUNDLE_ID` regex: "2.2.1" legitimately starts
  with a digit, and release ids never become file names, bundle globals or URLs.
- **"Toggleable" means the pointer, for now.** The data shape supports many releases and the
  `documented` pointer switches which one is shown; a release-selector UI is deliberately deferred
  until a second documented release exists (nothing to select today, and an untestable UI is worse
  than none).
- **Releases are orthogonal to the Vanilla/EX axis.** The toggle machinery (`version.js`,
  `versions.order`/`labels`, the `?version=` precedence chain) stays untouched: a release says
  which version of the game is documented, a branch says which build a record describes
  (ADR-0004). The two axes meet only in the `versions` keying of each release entry.

## Alternatives considered

- **A new `data/releases.json`**, rejected: `site.json` is already bundled (as `ROGUE_DATA_SITE`)
  and is the site-config home, so the block rides the existing plumbing. A new data file would
  churn three guards instead: the prose-style sweep's two-way SWEPT/PENDING accounting (which
  rejects any undeclared data file), the search suite's hardcoded 16-file `CONTENT_FILES` list,
  and the bundle-global set every count and consumer reads.
- **A release chip in the header**, rejected: the header's row-1 contract (brand + search trigger +
  version toggle, DESIGN.md §4) is measured and pinned at 360px, so a chip there is churn-heavy for
  a single fact. The footer is where a reader looks for "what is this based on", and it carries no
  layout contract.
- **A release-selector UI now**, rejected as untestable and pointless with one documented release;
  the pointer-switch data shape lands first, and the selector becomes a real decision (and a real
  test) when a second release exists.
- **Folding the release into the version toggle or `?version=`**, rejected: releases and branches
  are different axes (above); merging them would complicate `version.js`'s precedence chain for no
  user benefit today.
- **JS-only rendering**, rejected: the site's no-JS contract (the disclosure pattern) requires
  user-facing footer content to live in the static shells, and this line is user-facing.
- **Deriving the version strings from the game repo at build time**, forbidden: the build never
  reads `references/` (ADR-0003, ADR-0011). The strings are data, cited like every other fact.

## Consequences

- **Positive:** every reader sees the documented release on every page, in both the JS and no-JS
  renderings, sourced from committed data.
- **Positive:** the release line cannot drift: the lockstep test ties it to `baseline.json`, the
  12-shell visibility guard ties the static mirror to the data, and the build gate plus the poison
  test stop a broken block from shipping.
- **Positive:** the next release is a data edit: add a `list` entry, move `documented`, bump the
  baseline together (the test-enforced pairing), and mirror the new line into the 12 shells.
- **Trade-offs:** the static shells carry the line verbatim (the established no-JS pattern), so a
  release bump touches 12 shells plus `site.json` plus `baseline.json`; the visibility guard keeps
  the mirror honest but does not auto-update it.
- **Trade-offs:** the "toggleable" ask is answered by the data shape and pointer rather than a UI;
  that deferral is a recorded judgement, and superseding this record is the path when a second
  release lands.
- **Trade-offs:** release ids are deliberately exempt from the `BUNDLE_ID` regex, so any future
  surface that turns a release id into a file name, URL or bundle global needs its own validation.

## Where it lives today

- `data/site.json`: the `releases` block (`_comment`, `documented`, `list`).
- `scripts/build.mjs`: `validateReleases` (the contract gate, called after the SEO config check).
- `site/js/nav.js`: `releaseParagraph`, wired into `buildFooter` after the source line.
- `site/*.html`: the 12 static shells, each carrying the mirrored `site-footer__release` line.
- `scripts/verify/baseline.json`: the per-branch version fields the lockstep compares against.
- `test/baseline.test.mjs`: the releases lockstep and the 12-shell footer visibility guard.
- `test/e2e.test.mjs`: the poisoned-releases build test.
- `test/ui/version.test.mjs`: the JS-on footer release line (derived from `site.json` at load).
- `test/ui/responsive.test.mjs`: the no-JS footer paragraph pin (three paragraphs).

## Caveats

- The selector deferral is a judgement, not a measurement: when a second documented release exists,
  "which release does the site show" becomes a real user choice and this record should be revisited
  (superseded, never edited).
- The `releases` block records version strings, not content deltas. Documenting a future release's
  changed records is the per-record `versions`/`differences` overlay work (ADR-0004), not this
  block's job; a release whose content differs beyond the version strings needs that machinery, not
  a new field here.
- The header-chip rejection rests on DESIGN.md §4's measured row-1 contract, not on a user study;
  a future PO direction that wants the release prominent in the header re-opens it with that
  contract in hand.