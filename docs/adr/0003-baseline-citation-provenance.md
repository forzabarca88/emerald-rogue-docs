# ADR-0003: Pin every fact to the game repo at a recorded baseline, and treat accuracy as a separate discipline

> Every record cites its source at a recorded, machine-readable baseline SHA, and factual accuracy is a distinct, source-driven review axis — a valid citation does not make a fact correct.

- **Status:** Accepted
- **Date range:** 2026-10-19 → 2026-11-06
- **Category:** data-model
- **Sources:**
  - git `5d333a0` — baseline pinned in `scripts/verify/baseline.json`; the commit message records
    explicitly that "2.2.1" is an in-game version, not a GitHub release.
  - git `257e8c5` — issue #2; `ROGUE.citeHtml` + `data/site.json` `citations` (12 files,
    +362/−17).
  - git `f566a71` / PR #29 — issue #28; cross-branch derivation via `git show`.
  - git `0f61234` / PR #64 merged `ad847ba` — issue #53; baseline lockstep + derived hero stats.
  - git `c1b664c` / `64df514` / PR #74 merged `3daad99` — issue #55; CI `verify` job, proven by a
    deliberate stale-citation commit and a restore.
  - digest `…part01` [2026-10-19 10:41] — "citation conventions have been established";
    [2026-10-20 04:13] — the accuracy-auditor dispatch request; [04:16–04:28] — the
    `src/rogue_charms.c:211` ground-truth check; [04:28 → 18:34] — four read-only auditors,
    32 confirmed criticals + ~40 warnings across 14 files.
  - digest `…T04-23-34…` / `…T04-38-23…` [04:31, 04:41] — the no-checkout EX-read rule.
  - digest `…part01` [2026-10-21 21:20] — "Game repo left clean on `vanilla` (EX read via `git
    show` only)".
  - digest `…part02` [2026-10-22 13:10] — baseline: vanilla `5ccb74cf…` = v2.2.1a; expansion
    `a6adfcf…` = EX.
  - digest [2026-11-04 11:16] (PR #64), [2026-11-06 09:11] (verify-job design notes: depth-1 clone
    + depth-1 SHA fetch, ~17s, "proven by a deliberate-fail/restore CI run").
  - Issues #2, #28, #53, #55.
- **Related:** Assumed by ADR-0011 (extractors pin baseline SHAs; `--check` drift warnings) and
  ADR-0012 (re-derivation against `references/`); the CI `verify` job referenced by ADR-0006/ADR-0007's
  topology is this decision's merge gate. Depends on ADR-0002 (every record must carry a `source`);
  depends on ADR-0001 (zero-dep verifier and tests).

## Context

The site documents a fan game whose source keeps moving, and there is no stable release to cite:
the in-game version string "2.2.1" is not a GitHub tag, and the two builds the site covers live on
different git branches of `references/pokeemerald-rogue` — a repo the site never modifies and
never publishes.

That raises two distinct questions the site must answer for every documented fact, and they are not
the same thing:

- **Provenance** — *where does this come from?* This is fully mechanical: line-level cites into
  recorded SHAs.
- **Accuracy** — *is the claim right, given that source?* This is not mechanical at all. The
  recorded failure mode conflated them: the code-quality review had passed the site while a headline
  game mechanic was documented with the wrong magnitude. The ground-truth check on
  `src/rogue_charms.c:211` (`min(itemCount * (isCurse ? 3 : 5), 15); // 5 means 50%`, consumed as
  damage × `(15 + value)/10`) showed the exact error class: **the citation was right, the
  interpretation was wrong.**

Provenance alone also has a practical problem: line-number citations rot silently when the upstream
repo moves. A verifier that only runs on a developer's machine catches nothing if nobody runs it.
And because the site is dependency-free with a read-only game repo, the baseline cannot be vendored
or baked into the shipped build without violating other rules (ADR-0001, ADR-0009).

## Decision

Provenance and accuracy are separate contracts, both binding:

- **Pin to a recorded baseline.** The documented revision is machine-readable in
  `scripts/verify/baseline.json` (two branch SHAs), mirrored into `data/site.json` `citations.ref`.
- **One citation grammar, two consumers.** Every record's `source` is a citation into
  `references/pokeemerald-rogue` in the fixed grammar
  `file @vanilla L123-125 (note) (identical @origin/expansion) / @origin/expansion L125-127`.
  - Dual citations never assume line parity.
  - A no-`L` file-level cite is drift-proof but unreviewable; line ranges are the trade-off
    accepted because they are auditable.
- **Citations are clickable.** `ROGUE.citeHtml` renders them as GitHub permalinks at the pinned
  SHAs, parsing the *same grammar* as `scripts/verify/citations.mjs`. If the config is missing or a
  source field cannot be parsed, the string falls back to escaped plain text — a page can never
  break on a source field.
- **The two copies of the baseline are locked.** `data/site.json` `citations.ref` must match
  `scripts/verify/baseline.json` field-by-field, asserted by `test/baseline.test.mjs` —
  "bumping only one would silently repoint every citation permalink". Homepage hero stats are
  derived from the content data and pinned the same way; summary numbers may not drift from the
  data either.
- **CI gates every merge on the pinned tree.** A `verify` job builds the game repo at run time
  (depth-1 clone + depth-1 fetch of the two baseline SHAs parsed from `baseline.json`, upstream URL
  from `data/site.json`), runs `verify:citations`, and gates every merge. Proven end-to-end by a
  deliberate stale-citation commit (`data/versions.json` ex-build L206-207 → L206-9999) followed by
  a restore commit, both exercising the PR's CI.
- **Never mutate the game repo.** `references/` is read-only; EX is read with
  `git show origin/expansion:<path>` / `git grep … origin/expansion`, never by checking out a
  branch. Before asserting a range applies to both builds, derive it from
  `git show origin/expansion:<path>` and prove identity claims by sha256, not line parity (the
  verifier proved 122 such parity claims false).
- **Accuracy is a separate review axis.** Dedicated read-only auditors re-derive each claim from the
  game source — the formula, its consumer, the in-game string — over *every* data file. A valid
  citation does not make a fact correct. Findings become permanent banned-phrase checks (ADR-0002)
  or are fixed facts-first-then-cites; auditor findings themselves can be wrong and must also be
  re-derived (two were, by counting the code: the vanilla ability pool is 44, and the EX mega hook
  is dead code).

## Alternatives considered

- **Citing files without line numbers** — drift-proof but unreviewable; a reader cannot check
  anything.
- **Asserting cross-branch parity** — the verifier proved 122 such claims false.
- **Recording the baseline in prose only** — not machine-checkable.
- **Checking out `expansion`** — mutates a repo the agent doesn't own.
- **Vendoring the game repo** — breaks the read-only/never-published rule and ships a huge tree.
- **Generating `citations.ref` at build time** — would change the data-file shape and citation
  grammar (single source of truth, but a schema change).
- **Nightly citation checks** — doesn't gate merges; a check nobody sees gates nothing.
- **Trusting the local verifier alone** — exactly the failure mode the audit had already observed.
- **Spot-checking user-reported errors only** — the audit found 32 criticals across 14 files that no
  user had reported.
- **Trusting reviewer findings without re-derivation** — two auditor findings were themselves wrong.

## Consequences

- **Positive:** provenance is machine-checkable; upstream drift produces an immediate, exact impact
  list rather than silent rot.
- **Positive:** the baseline SHAs are now user-visible on every citation, so drift is visible to
  readers, not only to CI.
- **Positive:** every data PR is mechanically proven against the pinned tree before merge (~17s of
  CI).
- **Trade-offs:** line-range citations still rot between baseline bumps — that is what the `verify`
  job exists to catch, but every baseline move still requires re-auditing affected content.
- **Trade-offs:** the citation grammar now exists twice (Node verifier + shipped ES5 browser JS),
  with "keep in sync with `scripts/verify/citations.mjs`" comments as the primary guard; a baseline
  bump touches two files.
- **Trade-offs:** a malformed `source` degrades silently to plain text instead of failing (deliberate:
  pages must never break on data, at the cost of a silent degradation path).
- **Trade-offs:** CI gains a clone step (~17s) and depends on `baseline.json` staying authoritative.
- **Trade-offs:** semantic errors are not mechanisable — `project-maintenance.md` records "wrong-unit
  formula misreads (not machine-checkable — read the code)" — so every content change must trigger
  a source-driven re-audit.

## Where it lives today

- `scripts/verify/baseline.json` — the pinned branch SHAs; `scripts/verify/citations.mjs` —
  verify + `--changed` mode.
- `site/js/render.js` — `ROGUE.citeHtml` (15 call sites across `site/js/pages/*.js`).
- `data/site.json` — `citations` block (baseline SHAs + upstream URL).
- `test/citations.test.mjs` — self-skips without `references/`; `test/baseline.test.mjs`;
  `test/cite-html.test.mjs`.
- `.github/workflows/pages.yml` — the `verify` job.
- `project-maintenance.md` — "Citation legend" and the facts-first-then-cites maintenance workflow.

## Caveats

- The runtime-vs-build-time choice for linkification (parsing the citation grammar in the browser
  rather than transforming `source` at build time) has **no recorded rationale anywhere in the
  evidence**. It is flagged as a gap, not inferred; do not invent one.
- The "audit → file issues → ban the phrase" loop is folded into this ADR as philosophy only; the
  durable enforcement half of it lives in ADR-0002.
