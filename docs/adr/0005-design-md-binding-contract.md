# ADR-0005: Treat `site/css/DESIGN.md` as the binding, machine-gated design contract

> Design authority is a committed, versioned document — not tribal knowledge or an ephemeral
> plan file — and every `§N` cross-reference into it must resolve to a real heading, enforced by CI.

- **Status:** Accepted
- **Date range:** 2026-10-19 → 2026-12-10
- **Category:** governance / design
- **Sources:**
  - digest `…part01` — T2 dispatch [07:01] ("the **design-drift risk** note: your
    `site/css/DESIGN.md` becomes the binding design contract for later page workers"); T7 / T8 / T9
    dispatches [20:07, 21:59, 23:50] ("the binding design contract … Follow it exactly");
    handoff [20:06] ("only contract classes allowed").
  - git `34110fe` — `site/css/DESIGN.md` created (218 lines), opening with "**This file is the
    binding design contract for all page and stylesheet work.**"
  - git `dbf04bd` (2026-11-15) — the offending commit: deleted the `## 7. Motion` heading while
    adding a table row.
  - git `a1cc6cd` / PR #189, issue #188 — the restore + the `test/design-refs.test.mjs` guard.
- **Related:** Assumed by ADR-0010 (DESIGN.md §6 component rows; the §5.1 hand-authored example
  board), ADR-0013 (the §7 motion contract), ADR-0014 (the §6/§9 component contract), and by every
  ADR's `§N` reference syntax — the guard validates them all. The build excludes
  `site/css/DESIGN.md` from `dist/` under ADR-0002's data/bundle boundary.

## Context

Ten pages were built by separate workers who never see each other's output. Visual consistency
cannot be enforced by code review alone across independent dispatches, and design guidance held
only in the ephemeral plan document (which lives in `/tmp`, is never shared with future
contributors, and per this repo's own conventions is never committed) would be lost. The response
was a single committed document, created in the initial commit, that every page and stylesheet
worker must read before writing markup or CSS.

The contract then proved it could rot. Commit `dbf04bd` (2026-11-15) deleted DESIGN.md's
`## 7. Motion` heading while adding a table row, orphaning the motion prose at the tail of §6 and
leaving 27 `§7` references across 10 files pointing at a section that no longer existed. Nothing
was red: a missing heading fails no build gate, no test, no lint. Readers would follow a silently
broken reference to the wrong place — and DESIGN.md is the contract every CSS and component change
is measured against, which made this an easy-to-violate-by-accident constraint rather than one
only an attentive reviewer would ever catch.

There was no mechanism to catch it: DESIGN.md's `§N` references are a convention spanning pages,
stylesheets, tests and this repo's ADRs alike, and the repo had no test that knew about them.

Issue #188 filed the problem; the fix restores the heading and makes the contract machine-checkable,
shipped in `a1cc6cd`/PR #189 on 2026-12-10.

## Decision

`site/css/DESIGN.md` is the binding design contract for all page and stylesheet work:

- It fixes the site's identity, the palette ("six named hex tokens in `tokens.css` — these are the
  only hues on the site"), exactly two web font families, layout, the signature elements ("do not
  invent new ones"), the component class table, motion, accessibility, responsive rules and Do/Don't.
- Stylesheets load in a fixed order — `tokens` → `base` → `components` → `pages` — and must not be
  reordered, removed, or added to. Page-specific CSS stays scoped under `.page--<stem>`.
- Extension is governed by an explicit procedure: a new component, hue or motion must be documented
  **in the same task** (in the palette and components sections).
- After `dbf04bd`: restore the orphaned `## 7. Motion` heading over the prose it owns — never
  renumber §8–§11 to compensate.
- The heading sequence must be contiguous, and every `§N` / `§N.M` reference in every tracked text
  file must resolve to a real heading (valid numbers: 1, 2, 3, 4, 5, 5.1, 5.2, 5.3, 6, 7, 8, 9, 10,
  11), enforced by `test/design-refs.test.mjs`. Vendored three.js and `*.min.js` files are excluded
  from the scan.

## Alternatives considered

- **Per-page styling decided by each worker** — rejected: ten independent dispatches cannot
  converge on one visual identity by review alone.
- **Design rules in the ephemeral `/tmp` plan docs** — rejected: never committed, never shared,
  lost between sessions.
- **Renumbering §8–§11 after the heading deletion** — rejected: larger diff, more churn for the
  same result, while keeping all 27 references valid was a one-line fix.
- **Fixing `dbf04bd` without a guard** — rejected: the silent-rot class had already occurred once
  and is trivially repeatable.
- **A test that judges prose accuracy** — rejected: it would fail on wording rather than on drift;
  judging prose is a review job.

## Consequences

- **Positive:** ten independently authored pages stay visually one product; new contributors get a
  single readable rule set; extension is procedural rather than ad hoc.
- **Positive:** contract drift is now CI-blocking — a deleted or mis-numbered section fails the
  suite, so the 27-reference failure class cannot recur silently. The guard also constrains every
  future `§-numbering` edit in the repo (including edits to ADRs themselves), because the scan
  covers every tracked text file.
- **Trade-offs:** the contract sat unguarded from 2026-10-19 to 2026-12-10; `dbf04bd` is proof that
  the risk was real, not theoretical.
- **Trade-offs:** the guard asserts resolution, not accuracy — a heading can point at the wrong
  content and still pass; semantic review remains a human job.
- **Trade-offs:** "document in the same task" relies on discipline, not enforcement — a new
  component added without a DESIGN.md row passes every gate.
- **Trade-offs:** the scan covers every tracked text file, so an innocuous `§N` mention in a new
  document is now CI-checked too; the guard is precise (resolved headings only) but broad.

## Where it lives today

- `site/css/DESIGN.md` — sections 1–11, including the 5.1–5.3 signature elements and the
  section-11 extension procedure.
- `site/css/{tokens,base,components,pages}.css` — the four-layer cascade in fixed load order.
- `test/design-refs.test.mjs` — the heading-resolution guard (375/375 tests).
- `scripts/build.mjs` — keeps `site/css/DESIGN.md` out of `dist/`.
- `project-structure.md` — its one-line description.

## Caveats

- **The silent-rot risk was not abstract.** It occurred once (`dbf04bd`, 2026-11-15) and was caught
  by review, not by any gate — the gate only exists since `a1cc6cd` (2026-12-10). The guard itself
  was proven RED by re-deleting the heading in a scratch mirror ("numbering has a gap (6 → 8)"), so
  the defect is genuinely covered, not merely asserted by a green test.