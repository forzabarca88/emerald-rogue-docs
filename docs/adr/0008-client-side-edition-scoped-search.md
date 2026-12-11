# ADR-0008: Search is client-side, data-derived and edition-scoped, with a closed, allow-listed haystack

> Site search runs entirely in the browser over the committed `data/*.json`; the haystack must
> cover everything a page renders, deep links land on version-independent record anchors, results
> are scoped to the active edition — and the haystack stays closed, indexing only pinned,
> user-visible strings.

- **Status:** Accepted
- **Date range:** 2026-10-29 → 2026-11-24
- **Category:** ux
- **Sources:**
  - git `840c573` (PR #26, closes #23) — the palette and the client-side index.
  - git `15402e1` (PR #43) — structured diagram fields folded into the haystack.
  - git `57c0353` / `c4ecc2c` (PR #71, fixes #45) — `ROGUE.recId` version-independent anchors.
  - git `a97b26a` / `b4fbdb2` (PR #103, issue #99) — the closed haystack and the catalog trade-off.
  - git `58a1dd5` / `d0d3e5c` (PR #168, issues #151/#152) — per-edition haystacks.
  - Digest timestamps [2026-10-29 15:44–20:36], [2026-10-31 23:39], [2026-11-06 01:37],
    [2026-11-14], [2026-11-24 09:03]; `site/js/search-index.js`, `site/js/search.js`,
    `test/search.test.mjs`; `AGENTS.md` (the trade-off line).
- **Related:** Assumes ADR-0004 (the version-overlay model — edition scoping and per-edition
  record text), ADR-0002 (search derives from the data source of truth), ADR-0001 (zero deps, no
  server), and ADR-0010 (structured diagram fields must stay searchable). ADR-0016's entry-key
  deep links build on this, and ADR-0016's measured per-form search decision interacts with this
  closed-haystack contract.

## Context

The site is a static GitHub Pages bundle: no server, no runtime data fetching, zero external
requests. Issue #23 asked for search over "any information that they need", which rules out
server-side search outright and any hosted index whose terms would leak queries and break the
zero-dependency rule (ADR-0001).

Every record exists in two game versions, encoded as per-record `versions`/`differences` overlays
(ADR-0004). A naive index would therefore either miss Vanilla-only facts or surface the wrong
build's wording — and when the version toggle flips, a build-time index cannot react to it.

Two silent failure modes then hardened the design. When prose was trimmed out of diagrams, the
haystack — indexed prose and record descriptions only — stopped finding "gym bosses", "spring"
and "30 if shiny" even though they were on screen (git `15402e1`); no test failed. And union-text
search preserved recall but silently presented the other edition's content as a match: a Vanilla
quest card matching "kingambit", a vanilla-only "mega evolution" row surfacing as an EX hit
(git `58a1dd5`, issues #151/#152) — readers could not tell a match belonged to the other edition.

## Decision

Search is implemented entirely client-side, under these binding rules:

- **Where it runs:** a pure, DOM-free index builder (`ROGUE.buildSearchIndex()`) runs in the
  browser over the committed `data/*.json`, producing one entry per nav page, prose block and
  record. No index is baked at build time; the index is rebuilt from the data on load.
- **Strings:** all user-facing strings (palette copy, `maxResults`, labels) live in
  `data/site.json`'s `search` block — never hardcoded in JS.
- **Coverage:** the haystack must fold in **every structured field a page renders**, not just
  prose — trimmed-but-rendered content is searchable, so a visual may never be the only place a
  fact exists. New structured fields are a search-index change, not just a page change.
- **Deep links:** every record card emits a stable, version-independent DOM id
  `rec-<filestem>-<recordId>` (`ROGUE.recId` in `render.js` is the single source of the scheme).
  Record hits anchor at the per-card id with the containing section as a same-page scroll
  fallback, so deep links land on the right card under either build.
- **The haystack is closed:** it indexes only the pinned, user-visible strings enumerated in
  `search-index.js`'s allow-lists, and every pinned count is a contract. New content families
  (structured form details, the 848-move / 315-ability catalog) default to **visible but
  unindexed**, recorded as a documented trade-off rather than left implicit.
- **Edition scoping:** records carry **per-edition haystacks** (`entry.editions`) alongside the
  union entry text — the union is kept for recall (the #50 coverage guarantee), while result
  text, case and span are re-scoped to the active edition **at query time, not index time**.
  Matches that exist only in the other edition get an explicit "Match in `<edition>`" marker
  (active-edition matches are never labelled). Quest card `data-search` attributes carry only the
  text the card displays; the FAIRY-swap routes keep their parsed Vanilla types under the vanilla
  edition.

## Alternatives considered

- **A third-party search service (Algolia DocSearch / Google Programmable Search)** — breaks the
  zero-dependency rule, needs an external account, and would leak queries.
- **A build-time index emitted by Node** — adds a second indexing path that must stay in sync with
  the data and cannot react to the live version toggle.
- **Server-side search** — impossible on GitHub Pages.
- **Indexing the rendered DOM at runtime** — impossible: the index is built once from
  `data/*.json` before any page runs.
- **Forbidding visuals from carrying unique facts** — too blunt; it would have undone issue #31.
- **Indexing the catalog text** (the obvious default) — would change every pinned search count and
  blur the "index = user-visible strings" allow-list rule; see Caveats.
- **Fully scoped-only haystacks** — would lose cross-version recall and the #50 coverage guarantee.
- **Section-only anchors, or per-build id schemes for deep links** — cannot target one record, or
  break under the version toggle.
- **Union-only matching with no labels** — the simpler choice, explicitly weighed: it produced
  unlabeled cross-edition hits, which is exactly the #151/#152 complaint.

## Consequences

- **Positive:** zero dependencies, no server, instant client-side results; search coverage is
  guaranteed structurally because it is derived from the same files that are the source of truth.
- **Positive:** honest two-edition search — recall preserved via the union, cross-edition hits
  labelled, every card's deep link works under either build.
- **Trade-offs:** index build cost is paid per page load in the browser.
- **Trade-offs:** snippet text can show the other edition's wording when a union match comes from
  the inactive edition (documented as a known gap; the destination card renders the active
  version's fields).
- **Trade-offs:** every content record now implicitly participates in edition scoping — future
  records must think about side-specific text.
- **Trade-offs:** new content must be reachable through the data model or it silently becomes
  unsearchable; the catalog is findable only by browsing.
- **Trade-offs:** the haystack must keep pace with new structured fields — a new diagram field is a
  search-index change too.

## Where it lives today

- `site/js/search-index.js` — `buildSearchIndex`, the structured-field maps
  (`RECORD_STRUCTURED`/`PROSE_STRUCTURED`, `structuredText()`), `entry.editions` and query-time
  re-scoping (`searchQuery`, `result.crossVersion`, `ROGUE.pokedexSearchText`/`questSearchText`).
- `site/js/search.js` — the palette overlay, `/` shortcut, navigation and the
  "Match in <edition>" row marker.
- `site/js/render.js` — `ROGUE.recId` (the anchor scheme).
- `data/site.json` — the `search` block (shortcut, `maxResults`, strings).
- `site/js/pages/quests.js` — card `data-search` carrying only displayed text.
- `test/search.test.mjs` — vm-sandbox tests over real data fixtures, no mocks, plus the haystack
  parity pins.
- `AGENTS.md` — the "visible but NOT indexed" trade-off line.

## Caveats

- **The closed-haystack rationale is an open, documented trade-off — not settled policy.** The
  decision itself is explicit (commit `a97b26a`, the AGENTS.md line, the closed allow-list), but
  no recorded discussion of the alternatives ("why not index the catalog? why not an opt-in
  switch?") is recoverable from the evidence. The final summary explicitly flags it as "a
  candidate for a future owner decision". Any revisit must re-pin search counts deliberately;
  present the trade-off as open, never as a considered-and-rejected decision.