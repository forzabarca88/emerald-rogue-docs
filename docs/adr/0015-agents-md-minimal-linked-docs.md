# ADR-0015: Keep `AGENTS.md` to the rules needed every time; extract reference docs into linked files

> `AGENTS.md` carries only the Core Principles plus the rules needed on every task; the repo index
> and the game-repo SME notes live in linked files at the repo root.

- **Status:** Accepted
- **Date range:** 2026-11-16 → 2026-11-16
- **Category:** governance
- **Sources:**
  - Session digest `2026-11-16T02:52:33Z…` [02:54–03:13] — the user request ("Split out the
    project structure and project maintenance sections … Only leave links to the separate files"),
    the boundary analysis, the lossless-reconstruction verification, and the one judgement call
    ("Say the word if you'd rather have them as two separate files").
  - Session digest `2026-11-16T03:23:58Z…` [03:24–03:31] — the four pending files; the mandated
    branch → PR → CI → merge → delete-branch workflow for the doc change itself.
  - git `6007b62` ("Extract project-structure and project-maintenance from AGENTS.md"), merged
    `3c66c83` via PR #113.
- **Related:** Independent of the other ADRs — but `project-structure.md`, produced by this
  decision, is the index every other ADR's "Where it lives today" depends on, and the
  branch→PR→merge→delete workflow rule this ADR keeps is the same contract recorded in ADR-0007.

## Context

`AGENTS.md` is the file an agent is handed first on every task. Everything in it is therefore
always-loaded context, while much of it is only needed on one kind of task. It had grown to 163
lines — roughly 95 lines of one-line descriptions of every file in the repo, and roughly 45 lines
of game-repo SME notes (baseline SHAs, repo access, citation legend, data→game-code map, drift
hotspots, hard rules) plus GitHub access notes.

The doc had grown past the minimality rule it imposes on itself: its own Core Principles say "keep
`AGENTS.md` and all related linked files minimal — **only** keep information which will be required
every time you look at this project". The forcing case was self-referential: the always-loaded
file had become the biggest one in the repo.

Two kinds of content were misfiled. The file index is checkable, per-file maintenance material —
it earns a place, but as its own document that can be verified per change, not as 95 lines of
the file every agent must read. The game-repo SME material (baseline SHAs, repo access, citation
legend, data→game-code map, drift hotspots, hard rules) is needed only when touching the reference
repo, and the GitHub access notes only when touching GitHub at all. Neither belongs in the
every-task file.

## Decision

- **`AGENTS.md` carries only the Core Principles plus the handful of rules needed on every
  task** — the bash-timeout rule, and the branch→PR→CI→merge→delete-branch workflow — and links
  out for everything else.
- **Two extracted docs live at the repo root:**
  - `project-structure.md` — the one-line-per-file index, kept current per the Core Principles;
  - `project-maintenance.md` — the game-repo SME notes plus the agent's GitHub access notes.
- **The two "Project Maintenance" subsections are ONE file, not two.** Raised and declined
  in-session as "one top-level concern"; the offer to reverse it ("say the word") is itself
  evidence this is a judgement call, not a law.
- **Every new tracked file needs a one-line entry in `project-structure.md` in the same task.**
  The index is a first-class, checkable artifact now, not prose.
- **The extraction was lossless** — the original was reconstructed from the pieces and diffed
  byte-for-byte before the change was committed.

## Alternatives considered

- **Keep it all in one file** — rejected on the always-loaded-context cost: ~110 lines of
  single-task material rode into every session.
- **Split the maintenance notes into two files** (SME vs GitHub access) — explicitly raised and
  declined in-session as "one top-level concern"; offered as reversible.
- **Leave the doc as-is** — rejected by the request that produced it.

## Consequences

- **Positive:** Agent context per task drops from 163 to 28 lines of instructions; the minimality
  rule now has teeth ("Do not modify Core Principles, but review and remove anything else").
- **Positive:** The file index becomes a machine-checkable maintenance obligation attached to
  every file-adding change — and it is the index this ADR series' own "Where it lives today"
  bullets and future maintainers' file lookups depend on.
- **Trade-offs:** One missed `project-structure.md` entry silently breaks the doc's contract;
  nothing in CI currently fails on a missing index line.
- **Trade-offs:** Knowledge of where SME material lives is now one hop away rather than inline —
  a reader who never opens `project-maintenance.md` will not find the drift hotspots. Mitigation
  is the Core Principles bullet itself, which now points at the linked docs on every load.

## Where it lives today

- `AGENTS.md` — 28 lines: Core Principles, the bash-timeout rule, the workflow rule, and links to
  the two extracted docs plus `project-structure.md`.
- `project-structure.md` — the one-line-per-file index; every file in this repo has an entry.
- `project-maintenance.md` — game-repo SME notes (baseline, repo access, citation legend,
  data-file→game-code map, drift hotspots, hard rules) + GitHub access notes.
- This ADR set under `docs/adr/` — each entry's file paths are recorded in
  `project-structure.md`, which carries a one-line description of every file here (each ADR
  included).
- The minimality rule itself, as a Core Principles bullet: "Do not modify Core Principles, but
  review and remove anything else from the document which is not required."

## Caveats

None flagged in the session evidence. The single in-session judgement call (one file vs two for
the maintenance notes) is recorded verbatim in the digest and is restated above as such — the
planning document's own note ("which is itself evidence this is a judgement") is carried.
