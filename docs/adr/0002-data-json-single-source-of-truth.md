# ADR-0002: Treat committed `data/*.json` as the single source of truth, enforced by the build

> Every site fact lives only in committed `data/*.json`, and `scripts/build.mjs` is the machine gate that validates the data contract and fails loudly on violation.

- **Status:** Accepted
- **Date range:** 2026-10-19 → 2026-11-25
- **Category:** architecture / data-model
- **Sources:**
  - digest `…T04-49-19Z…part01` — "the data envelope … is BINDING" in every worker dispatch
    (T1 [05:49], T3 [08:24], T4 [10:43], T5 [12:57], T6 [15:02]); T5 handoff [15:00] "Pages must
    render from the data" (workers told not to hard-code Sinnoh / legendary-cave as EX-only).
  - digest `…T04-49-19Z…part01` [12:56] — 232 quest records: 138 shared + 94 EX-only + 0 vanilla-only.
  - digest audit [2026-10-20 15:44/18:34] — quest data "structurally exhaustive (0/232 field
    mismatches against an independent loader replica)".
  - Final loop summary [2026-10-21 21:20] — "15 committed `data/*.json` files as the single auditable
    source of truth".
  - git `34110fe` — 15 data files + 339-line `scripts/build.mjs`.
  - git `196407a` / PR #62 merged `f996832` — `meta.id` validation; fixes issue #57.
  - git `561b37b` → `cc4966b` → generalized `8de3081` — banned-phrase scan.
  - git `cb03aeb` — PR #170 review cycle; `data/hub.json` `gateNote`.
  - Issues #5, #6–#15, #52, #57.
- **Related:** Assumed by ADR-0003 (records must carry `source`), ADR-0004 (versions/differences
  schema), ADR-0006 (the build is the test target), ADR-0008 (search derives from data), ADR-0009
  (`meta.lazy` chunking), ADR-0010 (visuals read data fields), ADR-0012 (data-owned flags), ADR-0016
  (extractor-owned `functional`), ADR-0020 (the per-system `data/ai.json` backing the mechanics
  page's Battle AI section). Depends on ADR-0001 (zero dependencies, no build step).

## Context

Content is extracted from a fast-moving game repo by many independent workers, some in the same
session, some weeks apart. Two failure modes follow from that: facts get re-stated in page prose and
silently rot when the wording changes; and the same fact can be asserted in two places that drift
apart. The recorded failure of the second kind happened in practice — the hub "Gate" chip was
regex-matched out of Challenge Area prose (`/the game's developer/`); any rewording of the
description silently removed the tag, and no test pinned it. A UI-visible fact had been placed on an
implicit string-scraping contract.

The remedy was structural, not procedural: the committed `data/*.json` files are the only place a
fact may exist, and the build — the one program every page passes through — is the gate on the
contract. Every dispatch to a content worker opens with the data envelope being BINDING; workers
were explicitly told not to hard-code facts like "Sinnoh is EX-only" into pages.

But a shape contract is not enough, and two later extensions made "the build is the gate" a general
rule:

1. **Ids became code.** The build emits `dist/data/bundle.js` with `window["ROGUE_DATA_<ID>"]`
   lines — ids are interpolated into generated JavaScript, so an id containing quotes, brackets or
   semicolons is an injection vector into shipped code.
2. **Wrong claims needed a durable check.** Nine issues (#6–#15), all the same error class of wrong
   factual claims in data prose, had no check beyond "review caught them once"; review catches once,
   not forever.

## Decision

One auditable surface, enforced by the build, in five binding rules:

- **One auditable surface.** Every fact lives only in committed `data/*.json`. Pages are dumb
  renderers; no fact is duplicated in page HTML/JS or in prose outside the data files.
- **The build is the gate.** `scripts/build.mjs` validates the envelope:
  - `meta.id` matching `/^[a-z][a-z0-9-]*$/` (lowercase start, identifiers only);
  - a `name` + `source` on every record;
  - `versions` ⊆ {`vanilla`, `ex`};
  - typed `differences` keyed by version.
  It aborts non-zero and names the offender.
- **Content ids are code identifiers.** Because ids are interpolated into `dist/data/bundle.js`
  globals, `meta.id` must be a strict safe identifier; the build fails with a clear error naming the
  offending file, and `css/DESIGN.md` is excluded from `dist/`. A poisoned-id build test (a real
  build against a poisoned copy) proves the gate.
- **UI-visible facts are data-owned.** A fact the UI renders must live in the data as an explicit
  field, rendered deterministically, and pinned by a test — `data/hub.json` `gateNote` (byte-
  identical to the previous hard-coded chip) is the model. Deriving such facts in JS at render
  time, or regex-scraping them from prose, is rejected.
- **Known-wrong claims are banned phrases.** Every known-wrong factual claim is encoded as a
  banned-phrase assertion over all content data files (every `data/*.json` except `site.json`;
  plus `meta.description` and every prose block), written failing-first so it goes green only when the data is fixed. A phrase that is
  legitimate elsewhere in the dataset gets a field-scoped ban rather than a global one (e.g.
  `'victory lap'` banned in descriptions only — it is a legitimate ladder label in record names).

## Alternatives considered

- **Facts written into page HTML/JS** — unauditable; this is precisely the drift the rule prevents.
- **Build-time reads of `references/`** — forbidden; the game repo is read-only and out of the
  build (ADR-0003, ADR-0011).
- **Id-convention-only validation** — convention is not enforcement.
- **A map-based bundle instead of interpolated globals** — would close the injection vector
  structurally but is a larger refactor of the bundle format; the strict regex closes the same
  vector cheaply.
- **Deriving "functional"/"gate" facts in JS at render time** — drifts from the data the fact
  belongs to (the `functional` flag later moved into the extractor, ADR-0016).
- **Regex-scraping prose for UI facts** — an implicit, untested contract; the hub chip is the
  recorded failure of exactly this.
- **Relying on review alone for wrong claims** — caught once (issues #6–#15), not durable.
- **Building a semantic verifier for placement rules** — would require modelling game mechanics;
  explicitly recorded as out of scope ("not machine-checkable — read the code").
- **Fixing the data with no test** — violates the project's failing-test-first principle.

## Consequences

- **Positive:** one auditable surface for accuracy review; pages stay dumb renderers; exhaustiveness
  of bulk data is provable (quest data audited 0/232 field mismatches against an independent loader
  replica); the build fails loudly and names the offender.
- **Positive:** data can never become code — the id regex plus the poisoned-id test close an
  injection vector at the data→bundle boundary. Hyphens stay allowed so the bracket-notation
  fallback still serves game-modes/unique-mons.
- **Positive:** UI facts like the gate chip are negative-tested: removing `gateNote` turns the pin
  red, and rewording the prose no longer breaks the chip.
- **Trade-offs:** data files are large (`data/quests.json` ~205 KB / 232 records) and every schema
  change is a breaking change across all of them.
- **Trade-offs:** an extractor is a second implementation that can itself drift from upstream loader
  behaviour; A1 briefly left the quests page showing EX values for both versions between the schema
  change and its degraded-state handoff.
- **Trade-offs:** phrase bans are brittle and can false-positive on legitimate uses (hence field-
  scoped rules); they guard wording, not meaning — a reworded-but-still-wrong claim passes.
- **Trade-offs:** prose and data can now disagree about facts; this is accepted, since data is the
  source of truth and the field is test-pinned.
- **Trade-offs:** one tighter constraint for future content ids (the regex is documented, so friction
  is low, but an invalid id now fails the build).

## Where it lives today

- `data/*.json` — 17 files (15 at founding).
- `scripts/build.mjs` — `ALLOWED_VERSIONS`, `validateDifferences`, `DIFFERENCE_FIELDS`, the
  `records[i].source` check, the `meta.id` regex and bundle emitter, the `cpSync` exclude list.
- `scripts/extract/quests.mjs` header — "DEV-ONLY … the committed data/quests.json is the source of
  truth".
- `data/hub.json` — `gateNote`; `site/js/pages/hub.js` consumes it.
- `test/e2e.test.mjs` — `scanDataFile()` + the banned-phrase tests + the poisoned-id build test.
- `scripts/extract/pokedex.mjs` — `functional` flag (see ADR-0016).
- `site/js/data.js` (`ROGUE.data`) and `README.md` "How it works".

## Caveats

- The banned-phrase scan's generalization to all content data files plus `meta.description` and
  every prose block (`8de3081`) falls outside the session-evidence window mined for this record.
- The *why* of the "Pokabbie" redaction specifically is not recoverable from the evidence (the
  catalog gap asks: legal? taste? anti-impersonation?). State the rule; do not invent a motive.
- Whether the strict `meta.id` regex itself predates issue #57 / commit `196407a` is unclear — the
  injection rationale is explicit in the commit message, but the exact landing history of the regex
  is not documented.
