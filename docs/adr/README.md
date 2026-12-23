# ADR index

This directory holds the repo's institutional memory: one file per consequential architecture
decision, recording **why the codebase is the way it is** — the rule that was adopted, the
alternatives weighed (or not), the forces behind the choice, and what must be re-argued to
reverse it. The records were reconstructed from the project's own evidence — the agents' session
logs (mined into timestamped digests), git history, commit messages and issue reports — and were
written by the project's agent sessions, owner-directed work, not by a human design session.
Each record states plainly what is recorded evidence and what is inference (see its `Caveats`).
These are decisions, not changelogs: a new change cites or supersedes an old record rather than
editing it. Every record follows the same template — metadata (`Status` / `Date range` /
`Category` / `Sources` / `Related`, plus `Supersedes` when a record supersedes an earlier one),
then Context, Decision, Alternatives considered, Consequences, Where it lives today and Caveats — so the twenty-four read as one book.

## The records

| ADR | Title | Date range | Category |
|---|---|---|---|
| [0001](0001-dependency-free-self-contained-site.md) | Keep the site dependency-free and fully self-contained | 2026-10-19 → 2026-11-06 | architecture |
| [0002](0002-data-json-single-source-of-truth.md) | Treat committed `data/*.json` as the single source of truth, enforced by the build | 2026-10-19 → 2026-11-25 | architecture / data-model |
| [0003](0003-baseline-citation-provenance.md) | Pin every fact to the game repo at a recorded baseline, and treat accuracy as a separate discipline | 2026-10-19 → 2026-11-06 | data-model |
| [0004](0004-vanilla-ex-version-overlays.md) | Model Vanilla and EX as per-record version overlays in one dataset, not as duplicated pages | 2026-10-19 | data-model |
| [0005](0005-design-md-binding-contract.md) | Treat `site/css/DESIGN.md` as the binding, machine-gated design contract | 2026-10-19 → 2026-12-10 | governance / design |
| [0006](0006-test-built-artifact-browser-layer.md) | Test the built artifact — no mocks, a self-skipping real-browser layer, a deterministic screenshot grid | 2026-10-19 → 2026-11-16 | testing / ci-cd |
| [0007](0007-branch-pr-workflow-deploy-isolation.md) | Never write to `main` — branch → PR → green Actions → merge → delete branch, with deploys isolated per (event, ref) | 2026-10-22 → 2026-11-25 | ci-cd / process |
| [0008](0008-client-side-edition-scoped-search.md) | Search is client-side, data-derived and edition-scoped, with a closed, allow-listed haystack | 2026-10-29 → 2026-11-24 | ux |
| [0009](0009-page-scoped-atomic-delivery-clean-urls.md) | Ship the site page-scoped and atomically, with clean URLs that keep `.html` alive | 2026-10-29 → 2026-12-10 | delivery |
| [0010](0010-data-derived-visuals-one-example.md) | Pages explain structure with data-derived visuals, captions, and exactly one representative example | 2026-10-31 → 2026-11-19 | ux / content |
| [0011](0011-dev-time-extraction-mirrors-loaders.md) | Extract every game artifact at dev time with zero-dependency extractors that mirror the game's own loaders | 2026-11-09 → 2026-11-15 | architecture |
| [0012](0012-document-reachability-and-display.md) | Document what the player can reach and what the game shows — not raw internal structure | 2026-11-09 → 2026-12-07 | data-model |
| [0013](0013-vendored-three-shared-3d-foundation.md) | Vendor the last usable three.js release and share one 3D foundation across the site | 2026-11-10 → 2026-11-17 | ux / 3D |
| [0014](0014-shared-measured-section-nav.md) | Sticky section navigation is a shared, JS-measured component, and in-detail navigation never writes the hash | 2026-11-13 → 2026-11-15 | ux |
| [0015](0015-agents-md-minimal-linked-docs.md) | Keep `AGENTS.md` to the rules needed every time; extract reference docs into linked files | 2026-11-16 → 2026-11-16 | governance |
| [0016](0016-functional-forms-first-class-entries.md) | Make functional forms first-class Pokédex entries, addressed by name-slug entry keys | 2026-11-27 → 2026-12-10 | ux / data-model |
| [0017](0017-release-versions-data-and-visibility.md) | Treat documented game releases as site data, locked to the baseline and rendered in the footer (placement and selector-deferral decisions superseded in part by [0018](0018-release-above-the-fold-and-toggle.md)) | 2026-12-14 | data-model / ux |
| [0018](0018-release-above-the-fold-and-toggle.md) | Put the documented game release above the fold and make the releases toggleable (header-chip rejection and Versions-only selector trade-off superseded in part by [0019](0019-release-toggle-in-the-header.md)) | 2026-12-14 | ux / data-model |
| [0019](0019-release-toggle-in-the-header.md) | Put the game-release toggle in the global header on every page | 2026-12-15 | ux / design |
| [0020](0020-battle-ai-mechanics-section.md) | Document the trainer Battle AI as the mechanics page's seventh section, backed by `data/ai.json` | 2026-12-18 | data-model / ux |
| [0021](0021-battle-ai-section-player-questions.md) | Reframe the Battle AI section around the player's questions, keeping its mechanics-page placement and data-file pattern | 2026-12-20 | data-model / ux |
| [0022](0022-github-ship-workflow-script.md) | Script the GitHub ship workflow as a zero-dependency Node tool, replacing the manual curl sequence | 2026-12-21 | ci-cd / process |
| [0023](0023-battle-ai-decision-flows.md) | Rebuild the Battle AI section as full-width decision flows, adding `stages` and `flow` | 2026-12-22 | data-model / ux |
| [0024](0024-mobile-sticky-budget-and-filters-disclosure.md) | Collapse the Pokedex filters behind a disclosure on narrow screens and hold the mobile sticky budget | 2026-12-22 | ux / design |

## Reading order

ADR-0001 is the root: every other record assumes the zero-dependency, zero-external-request,
hand-written-build site (0002, 0006, 0008, 0009, 0011 and 0013 rest on it directly). ADR-0002 —
committed `data/*.json` as the single source of truth, gated by `scripts/build.mjs` — underpins
most of the rest: 0003 (records must carry `source`), 0004 (versions/differences schema), 0006
(the build is the test target), 0008 (search derives from data), 0009 (`meta.lazy`), 0010
(visuals read data fields), 0012 (data-owned flags) and 0016 (extractor-owned `functional`).
From there the dependency graph lives in each record's `Related:` block; the cleanest first pass
is 0001 → 0002 → 0003 → 0004 (provenance and the version-overlay model), then the record whose
decision you need, following its `Related:` lines in both directions — *is assumed by* shows
what later records rest on, and *Assumes* shows what a record already resolves. 0015 is
independent (its `project-structure.md` index is referenced by every record's "Where it lives
today"), and 0005 is the leaf that every `§N` reference in the set depends on. Reverse a record
only by superseding it with a new one that cites it — history is never edited.

**`Related:` verb legend.** *Assumes* — this record rests on the referenced decision, which is
already settled; *is assumed by* — a later record depends on this one; *interacts with* — the
two decisions constrain each other, but neither rests on the other.

## One honest caveat

`test/design-refs.test.mjs` validates every `§N` reference against DESIGN.md's real headings
for every **tracked** text file — so the ADRs' own `§N` references are gated once they are
committed (they were untracked while this index was written).
