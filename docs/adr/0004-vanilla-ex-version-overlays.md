# ADR-0004: Model Vanilla and EX as per-record version overlays in one dataset, not as duplicated pages

> Vanilla and EX live in one dataset and one page set: each record declares which versions it exists for and, where the builds differ, a typed per-version `differences` overlay; the version toggle is global client-side state.

- **Status:** Accepted
- **Date range:** 2026-10-19
- **Category:** data-model
- **Sources:**
  - SPEC line added by git `c6e6515` — "The game has a `Vanilla` and an `EX` version — these are
    represented by different git branches … focus on the `EX` version … the UI should be separated
    accordingly".
  - digest `…part01` T2 [07:01–08:22] — version toggle (Vanilla=emerald / EX=gold).
  - digest T5 handoff [15:00] — "the data records already have the correct `versions`/`differences`
    attached. Pages must render from the data".
  - git `34110fe` — initial data schema.
  - The A1 fix worker and final summary [2026-10-21 21:20] — "the quest page's `differences` were
    restructured from serialized strings to a typed schema so the 81 version-differing cards now
    render cleanly per-version".
- **Related:** Assumed by ADR-0008 (edition-scoped haystacks, per-edition URLs), ADR-0009 (per-page
  chunks are version-agnostic), ADR-0012 (vanilla/EX faithful rewrites), ADR-0016 (vanilla no-op for
  forms), ADR-0020 (the Battle AI section's per-record `versions` + string-sided `differences`
  overlays). Depends on ADR-0002 (the build validates the version shape); depends on ADR-0001
  (client-side version state, no server).

## Context

The game exists as two git branches: `vanilla` (the base Emerald romhack, v2.2.1a) and `expansion`
(EX, the larger v2.2.1 rebuild). Most content is shared — 138 of the 232 quest records are — but a
minority differs (6 of 36 routes, the Grace cap, 81 of 232 quests), and a handful of records exist
in only one build (94 quest records are EX-only; 0 vanilla-only).

Three responses were possible, and the measurements made the choice concrete:

1. A separate page tree (or site) per version would double the surface area of every extraction,
   every citation and every review — and guarantee drift, because two copies of the same facts can
   disagree.
2. EX-only documentation was what the SPEC's "focus on the EX version" line seemed to suggest at
   first glance, but the same line demanded "the UI should be separated accordingly" for both
   versions, so the decision had to cover Vanilla too.
3. Encoding differences as free-form prose inside one description string was the original
   quest-page state — exactly the kind of fact the data contract exists to prevent, and it had to
   be migrated once the mismatch was visible (81 records had to be restructured).

The minority-difference shape meant most records need no special handling at all, so duplication
bought nothing while drift cost everything. The T5 dispatch codified the consequence: content
workers were told the records already carried `versions`/`differences` and that "pages must render
from the data" — pages were never allowed to know which build was which.

## Decision

- **One dataset, one page set.** No duplicate pages per version; no second site.
- **Every record declares `versions`** — a subset of {`vanilla`, `ex`}. A record exists in exactly
  the builds it says it does; no page may assume coverage.
- **Where builds differ, the difference is a typed `differences` overlay keyed by version.** Never
  serialised prose — the original quest page did this and had to be migrated to the typed schema.
- **Version state is global and client-side**, with precedence:
  - `?version=` URL param → `localStorage` → `data/site.json` `defaultVersion` (`ex`);
  - exposed as `ROGUE.version` / `ROGUE.setVersion` / `ROGUE.onChange`;
  - the toggle re-renders every page.
- **Pages scope content with `ROGUE.filter(records)`.** Filtering is mandatory, not optional: any
  page that forgets to filter shows the wrong build's records.
- **The build validates the version shape.** `ALLOWED_VERSIONS` and `validateDifferences` in
  `scripts/build.mjs` mean no record can escape gating and no malformed overlay can ship.
- **Per-version URLs are deep-linkable** — the version param is part of the shareable URL space;
  a reader who plays EX can share a URL that opens exactly the record they were looking at.
- **Differences are schema-checked, not trusted.** The typed `differences` object is validated by
  `validateDifferences` (known fields only), so a difference cannot smuggle an untyped claim into
  the data — the failure mode the free-form-prose state exhibited.

## Alternatives considered

- **Separate Vanilla/EX page trees or separate sites** — doubles maintenance and guarantees drift;
  the data showed most records need no special handling, so duplication buys nothing.
- **EX-only documentation** — the SPEC's "focus on EX" line, read alone; rejected because the same
  line asked for UI separation for both versions.
- **Encoding differences as free-form prose** — the original quest-page state; untyped, unfilterable,
  and required a migration of the 81 version-differing records.

## Consequences

- **Positive:** one content surface; version deltas are data — auditable and countable (138 shared +
  94 EX-only, measured across all 232 quest records; 0 vanilla-only, which the build enforces).
- **Positive:** per-version URLs are deep-linkable; a reader can bookmark exactly the build they
  play.
- **Positive:** the overlay shape made later version-scoped work mechanical — ADR-0008's
  edition-scoped search haystacks and ADR-0016's vanilla no-op for forms both fall out of it.
- **Trade-offs:** every page script must remember to filter through `ROGUE.filter` — a recurring
  source of subtle bugs, including the T8 header-wrap and diff-rendering follow-ups.
- **Trade-offs:** version-conditional rendering is a standing complexity: any UI that shows a record
  must be written twice in the head (what's true in both builds vs. what differs per build).
- **Trade-offs:** Vanilla coverage is thinner than EX by design (94 EX-only quests, 0 vanilla-only
  records), so a Vanilla reader hits gaps the data explicitly encodes rather than papering over.

## Where it lives today

- `site/js/version.js` — `ROGUE.version` / `setVersion` / `onChange`, `ROGUE.filter`, the
  precedence chain, `STORAGE_KEY`.
- `scripts/build.mjs` — `ALLOWED_VERSIONS`, `validateDifferences`, `DIFFERENCE_FIELDS`.
- `versions` / `differences` in every `data/*.json` (e.g. `data/quests.json`, `data/routes.json`).
- `data/site.json` — `defaultVersion: "ex"`.
- `site/css/DESIGN.md` §5.2 — the version-toggle contract.

## Caveats

None. This ADR is recorded in full in the evidence; no inference is carried here.
