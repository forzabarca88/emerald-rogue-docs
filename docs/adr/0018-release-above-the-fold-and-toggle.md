# ADR-0018: Put the documented game release above the fold and make the releases toggleable

> The documented game release is now a first-class, above-the-fold fact: the home hero carries the
> release line at a measured placement, the Versions page hosts a working release selector over a
> three-release registry (v2.2.1, v2.2.0, v2.1.2), historical releases cite their version-bump
> commits with the new commit-pinned citation form, and the footer line stays on as the secondary
> echo. Supersedes ADR-0017's footer-only placement and deferred-selector judgements in part.

- **Status:** Accepted (the header-chip rejection and the Versions-only selector trade-off superseded in part by ADR-0019; the remainder remains Accepted)
- **Supersedes (in part):** ADR-0017 (the footer-only placement judgement and the deferred-selector
  judgement; its data-model, lockstep and build-gate decisions remain Accepted)
- **Date range:** 2026-12-14
- **Category:** ux / data-model
- **Sources:**
  - The reopen comment on issue #211 (comment id 7690412784, author the repo owner, 2026-12-14),
    verbatim:
    > > These docs are based on game release v2.2.1: Vanilla v2.2.1a, EX v2.2.1.
    >
    > Issue re-opened, implementation is rejected as the requirement was not to slap on a sentence in the footer and hope that the user feels like scrolling all the way to the bottom to look for a key piece of information.
    >
    > If you require another version to complete your implementation in a satisfactory manner, add documentation for older releases such as:
    > - v2.1.2
    >
    > Do not close this until you can demonstrate that the user experience has been considered.
  - The original issue #211 body: "The latest released version of the game is `v2.2.1` but it is not
    clear on the site that the docs are based on that version. Find out where this is stored in the
    source code and make it visible and toggleable on the site (for future releases). This also means
    that the architecture and design must support more than just the latest game release."
  - The four game-repo commits the release registry now cites:
    `2befb5b7d08da5a28fcee35b06a707dbb2fec25b` (the v2.1.2 bump, 2026-05-20),
    `92d5db40f96370b750475d4f2edb8e61980ffa73` (the v2.2.0 bump, 2026-08-29),
    `2063f20073df5658e7c6ce4afdd6883bc149d24d` (the v2.2.1 bump, 2026-09-07) and
    `5ccb74cf1ef2c0349dfa5d70883b030bbc9ff803` (the vanilla-only "a" suffix commit that makes the
    documented release v2.2.1a on vanilla while expansion stays at v2.2.1). No git tag exists for
    any of them (the tags stop at v2.1), so the commit SHA is the only honest handle.
  - git `c689565`, git `a187191`, git `5f94b2b`, git `2370efe` (branch
    `issue-211-r2-release-surface`, issue #211 round 2): the failing guards first (the multi-entry
    lockstep, the extended poison table, the release-axis suite), then the multi-release data model
    and its build gate, then the commit-pinned citation support across verifier, renderer and CI,
    then the hero line and the selector surfaces.
- **Related:** Assumes ADR-0002 (the releases registry is site data the build validates, never a
  renderer re-derivation) and ADR-0003 (every release fact is cited to the game repo at a recorded
  commit, and the build never reads `references/`); interacts with ADR-0004 (the Vanilla/EX branch
  axis this release axis sits beside, not inside: the toggle machinery stays untouched); partially
  supersedes ADR-0017 (the footer-only placement and the deferred selector; its data model,
  lockstep and build-gate decisions stand).

## Context

Round 1 answered issue #211 with a footer line and a data shape that could grow, and it recorded
those two judgements in ADR-0017: the release lives in the footer on all 12 pages, and the selector
waits until a second release exists. The owner rejected that delivery outright and re-opened the
issue. The comment's three demands were explicit: the key information must not require a scroll to
the bottom of the page, older releases must be documented (v2.1.2 named as the example), and the
user experience must be demonstrated, not asserted ("Do not close this until you can demonstrate
that the user experience has been considered").

The original issue had asked for the release to be "visible and toggleable". Round 1 shipped the
data model and the pointer but deferred the toggle, and put the version nowhere above the fold. The
rejection re-opened both questions at once: where the release lives on the page, and what a reader
can actually do with more than one release. ADR-0017's own Caveats pre-warned exactly this re-opening
("when a second documented release exists, 'which release does the site show' becomes a real user
choice and this record should be revisited"), so this record supersedes those two judgements rather
than editing them away.

## Decision

- **The documented release lives above the fold, in the home hero.** The hero's `.section__head`
  carries a `.hero__release` line: the same factual sentence the footer carries, composed at runtime
  from `data/site.json` through the shared composers (`ROGUE.documentedRelease`,
  `ROGUE.releaseParts`, `ROGUE.releaseSentence`), plus a link to the Versions page's `#releases`
  selector. Its placement is MEASURED, not guessed: at 360x640 the subtitle alone runs ~300px tall,
  so a line after it falls below the fold; between the h1 and the subtitle it lands at 330-402px
  down the page, inside the first viewport (this round's placement gate). The line is JS-only like
  the search trigger and the version toggle (omitted, never rendered inert), so it needs no shell
  mirroring; no-JS readers keep the line in the static footer, whose contract is unchanged.
- **The release axis is genuinely toggleable.** A new `site/js/release.js` mirrors `version.js`'s
  semantics exactly: precedence `?release=` URL param > localStorage (`emerald-rogue-release`) >
  `releases.documented`; `ROGUE.release` / `ROGUE.setRelease(id)` / `ROGUE.onReleaseChange(fn)`;
  `?release=` is a one-time override that never persists, and an explicit chip click is what
  persists (the issue #124 contract). The selector UI is the `#releases` section, the first content
  block on the Versions page: one chip per registry entry with `aria-pressed`, the selected
  release's detail (name, date, save-version marker, per-branch versions, source citation via
  `ROGUE.citeHtml`), and a synthesized honesty note whenever the selection is not the documented
  release.
- **The registry holds three releases, each a fact record.** `releases.list` is newest-first:
  v2.2.1 (documented), v2.2.0 (2026-08-29) and v2.1.2 (2026-05-20). Each entry carries `date` and
  `saveVersion` alongside the existing `id`/`name`/`versions`/`source`, and the historical entries
  cite their version-bump commits with the new commit-pinned citation form. No release notes are
  invented: the game repo's CHANGELOG is stale and nothing else is verifiable, so the registry
  records only what the cited commits show.
- **Citations gained a third ref form: commit-pinned.** `path @<40-hex-sha> L<n>` now parses
  everywhere the grammar lives. The verifier (`scripts/verify/citations.mjs`) fetches the cited
  blobs through the same long-lived `git cat-file --batch` mechanism, gates every cited SHA's
  existence (`cat-file -e`, failing with the fetch command when it is missing), checks line ranges
  against the fetched blob, refuses to attach byte-identity claims to a SHA unit (a historical blob
  has no other branch to compare against), and skips SHA units in `--changed` impact mode (historical
  blobs are immutable). The renderer (`site/js/render.js` `citeHtml`) mirrors the grammar: `shaFor`
  returns the ref itself when it is a 40-hex SHA, building `/blob/<sha>/<file>` permalinks with the
  same anchor conventions as the branch forms. Both grammars carry keep-in-sync comments, and the CI
  verify job (`.github/workflows/pages.yml`) extracts every 40-hex SHA cited in `releases[].source`
  and fetches each at depth 1 before verifying.
- **The gates went multi-entry.** `validateReleases` in `scripts/build.mjs` now requires: a real
  calendar `date` (YYYY-MM-DD shape, unique across the list and strictly descending, so "older
  release" is data, not luck), a `saveVersion` SAVE_VER_ID-style marker (format only; the build
  never reads `references/`), `versions` keyed exactly by `versions.order` for the documented entry
  and by a non-empty subset for historical ones (their evidence may cover fewer branches), and
  `documented` naming `list[0]` (the documented release leads the newest-first list, so a newer
  release can only enter together with the baseline bump). The baseline lockstep and the 12-shell
  footer pin stay exactly as they were.
- **The footer line stays, as the secondary echo.** Byte-identical on all 12 shells and the JS
  chrome ("These docs are based on game release v2.2.1: Vanilla v2.2.1a, EX v2.2.1."), composed
  through the same shared composer the hero uses (`nav.js` `releaseParagraph` now delegates to
  `ROGUE.releaseSentence`). The no-JS contract keeps the documented release on every page without
  the hero line, and the footer needed no churn for zero new information.
- **The honesty model is settled.** The guide's records are extracted from the 2.2.1 baseline and
  stay so. Older releases are historical fact records: their own registry entries with verifiable
  facts, nothing more. The selector switches the DISPLAYED release context (the `#releases` detail),
  never the content's basis; the honesty note says exactly that, naming the documented release and
  carrying only its name (never its date or saveVersion, while another release is on display). The
  site never implies records re-extract per release.

## Alternatives considered

- **A release chip in the header**, rejected against measurement: the header's row-1 contract
  (brand + search trigger + version toggle, DESIGN.md §4) and the ≤560px compact header contract
  are both measured and pinned so all three fit at 360px (DESIGN.md §9), and
  `test/ui/responsive.test.mjs` pins zero horizontal overflow at 360x640. A fourth row-1 item
  overflows that contract. Both contracts are UNCHANGED by this work; the chip was rejected against
  them, not by re-opening them.
- **A page-level release banner**, rejected: it would be a new component in the DESIGN.md §6 class
  whitelist and a new signature motif against §5.3's "do not invent new ones", plus 12-shell
  mirroring churn, for one sentence the hero now carries.
- **A twelfth nav page for releases**, rejected: the eleven-link nav is pinned across the test
  suites, the build's nav validation, the search index and the sitemap; a new page would churn all
  of them, and the Versions page is thematically exact (it already compares what the two builds
  are).
- **Per-release content re-extraction** (every record carrying a per-release dimension), rejected
  as architecturally huge: a per-release extraction pipeline, a per-record release dimension across
  the 17 data files, and search re-scoping, all while the CI verify job stays baseline-pinned. The
  registry shape leaves the door open: a future content delta is ADR-0004 overlay work, not a new
  axis through every file.

## Consequences

- **Positive:** the reader lands on the answer: the documented release is in the first viewport on
  the landing page, and the footer echo keeps the no-JS contract intact.
- **Positive:** "toggleable" is now a real UI, not a pointer: three releases, a working selector,
  URL-shareable state (`?release=`), and an honesty note that never lets the site imply more than
  it documents.
- **Positive:** historical releases are verifiable facts, not lore: every entry cites its bump
  commit, the verifier checks the cited blobs, and CI fetches every cited SHA before verifying.
- **Trade-offs:** the hero line is JS-only (the established pattern for hero chrome), so no-JS
  readers get the release from the footer instead; the two surfaces share one composer, so they
  cannot drift apart.
- **Trade-offs:** the selector lives on the Versions page only; a future surface that wants the
  release axis elsewhere reuses `site/js/release.js` and the shared composers rather than
  re-deriving state.
- **Trade-offs:** a future release enters the registry by adding a list entry AND bumping the
  baseline together (the lockstep test enforces the pairing), which is deliberate friction, not
  overhead.

## Where it lives today

- `data/site.json`: the `releases` block (`documented: "2.2.1"`, three newest-first entries with
  `date`/`saveVersion`/commit-pinned `source`).
- `scripts/build.mjs`: `validateReleases` (the multi-entry gate, fails loudly naming
  `data/site.json`).
- `scripts/verify/citations.mjs`: the `@[0-9a-f]{40}` ref form in `CITATION_RE`, `fetchBlobs`
  (`<sha>:<path>` blob fetches through the one long-lived `git cat-file --batch`), the per-SHA
  existence gate, and the `--changed` skip for SHA units.
- `site/js/render.js`: `ROGUE.documentedRelease` / `ROGUE.releaseParts` / `ROGUE.releaseSentence`
  (the shared release composers) and `citeHtml`'s commit-pinned permalinks (`shaFor`).
- `site/js/nav.js`: `releaseParagraph` (delegates to the shared composer; footer byte-identical).
- `site/js/release.js`: the release-axis state (`ROGUE.release`, `ROGUE.setRelease`,
  `ROGUE.onReleaseChange`; `?release=` > localStorage > documented, inert when the data is absent).
- `site/js/pages/home.js`: `heroReleaseHtml` (the `.hero__release` line between the h1 and the
  subtitle, with the link to `./versions#releases`).
- `site/js/pages/versions.js`: the `#releases` section (`releaseChipsHtml`, `releaseDetailHtml`,
  `releasesHonestyHtml`, re-rendered on `ROGUE.onReleaseChange`; delegated chip click calls
  `ROGUE.setRelease`).
- `site/versions.html`: the `release.js` script tag (after `version.js`).
- `site/css/pages.css`: `.page--index .hero__release` + the `.page--versions .releases-*`
  scaffolds + the `#releases` scroll-margin.
- `site/css/DESIGN.md`: the §5.1 hero release line bullet, the §6 `.hero__release` row and the §11
  page-scoped note for the releases scaffolds.
- `.github/workflows/pages.yml`: the verify job's "Fetch commit-pinned release SHAs" step.
- `test/baseline.test.mjs` (the multi-entry lockstep), `test/e2e.test.mjs` (the nine-case poison
  table), `test/ui/release.test.mjs` (the release-axis suite), `test/ui/harness.mjs` (the additive
  `query` option) and `test/cite-html.test.mjs` (the SHA-ref permalink case).
- `site/*.html`: the 12 shells, each carrying the unchanged footer release line.

## Caveats

- The selector UI lives on the Versions page only today; the state module is page-agnostic, so
  extending it is a rendering decision, not an architectural one.
- A future release enters by adding a `list` entry and bumping `scripts/verify/baseline.json`
  together; the lockstep test and the build gate make the pairing unavoidable, and the documented
  entry must lead the list (`documented` === `list[0]`).
- The release axis and the Vanilla/EX branch axis (ADR-0004) are orthogonal: a release says which
  version of the game is documented, a branch says which build a record describes. They meet only
  in each entry's `versions` keying.
- The pre-existing `--changed` expansion-tagging quirk is untouched by this work (out of scope):
  the impact report indexes citation units under their raw ref (`origin/expansion`) while its
  affected-record hit check compares against the literal `expansion`, so EX-only citations surface
  only through byte-identical claims. That predates this record and is deliberately left as it is;
  the SHA units this round adds are excluded from the impact index on purpose, because historical
  blobs are immutable and indexing them would report false "affected" hits.
