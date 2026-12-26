# ADR-0007: Never write to `main` — branch → PR → green Actions → merge → delete branch, with deploys isolated per (event, ref)

> Every change reaches `main` only via a branch → PR → green Actions → merge → delete-branch loop;
> PRs run tests but never deploy; Pages deploys consume the `build` artifact and are serialized only
> against other runs of the same event on the same ref.

- **Status:** Accepted
- **Date range:** 2026-10-22 → 2026-11-25
- **Category:** ci-cd / process
- **Sources:**
  - digest `2026-10-22T11-07-56Z…` [11:12–11:14] — deploy failed with `tar: dist: Cannot open`;
    diagnosis "the `build` job produced `dist/` on its runner, but GitHub Actions jobs don't share
    filesystems".
  - digest `2026-10-23T01-22-20Z…` [01:22–01:27] — user: "Update the github actions workflow to run
    tests for all pull requests targeted to main branch".
  - digest `2026-10-24T03-33-48Z…` [04:12–04:30] — the new Core Principle written and exercised
    end-to-end the same day (PRs #19–#22).
  - digest `2026-11-21T01-51-36Z…` [07:12–09:02] — issue #127 not actually fixed; the ternary
    rejected by GitHub's workflow validator.
  - git `92bf11a`, `9cb1a37`, `a40e308` (PR #1), `37388a5`, `2ae2896`, `561b9cc`, `1d97bc2`,
    `31b2b1a` (PR #170 merge); issues #126, #127.
- **Related:** Assumed by ADR-0009 (deploy consumes the `build` artifact) and later CI edits; the
  workflow rule is recorded in ADR-0015's `project-maintenance.md` extraction. It underpins
  ADR-0006 (the `test`/`ui` jobs are the PR merge gate) — and ADR-0002's build gates only
  mean something when they run on PRs.

## Context

A solo-owner static docs repo has no branch protection — `project-maintenance.md` records
`PUT …/pulls/{n}/merge` may 404 persistently (PR mergeable, **no branch protection**) — so nothing
mechanically stops a direct push to `main`. Direct pushes are the easy default.

CI had just been reshaped so PRs run tests but never deploy. That shape only gives a real merge
signal if changes actually arrive as PRs; a direct push to `main` would both skip the gate and
deploy unreviewed. And GitHub Actions jobs share no filesystems: the initial single-job layout ran
tests only on `main` and the deploy step failed with `tar: dist: Cannot open` because the `build`
job's `dist/` never reached the deploy step.

The concurrency story shows the same lesson in expression-language form: the first fix for
issue #127 used logical operators in `concurrency.group`, which evaluated to the boolean string
`"true"` for every run — one shared group — so PR runs could cancel in-flight push deploys. Issue
#127 was not actually fixed, and neither CI nor review cycle 1 caught it; the "obvious" ternary
fix was then rejected by GitHub's own workflow validator ("Unexpected symbol: ?"), visible only at
workflow validation and never to a plain YAML parser or the test suite.

## Decision

**The landing workflow is binding** (a Core Principle in `AGENTS.md`, constraining every future
task, human or agent):

- No change reaches `main` except through: push a non-default branch → open a PR into `main` →
  confirm the Actions workflow completed successfully (where applicable) → merge the PR → delete
  the merged branch.
- Every PR targeting `main` runs the test suite as its own CI job; `build` and `deploy` are gated
  `if: github.event_name != 'pull_request'` — PRs never trigger a Pages deploy.
- `deploy` consumes the `dist` artifact uploaded by `build` rather than rebuilding — jobs share no
  filesystems, so build output is handed over explicitly.
- Workflow changes update the one-line file description in the governance doc
  (`project-structure.md`) in the same change.
- Merge method stays merge commits, per repo history; squash/fast-forward are not used.

**Deploy isolation:**

- Pages runs are grouped `format('pages-{0}-{1}', github.event_name, github.ref)` —
  `pages-pull_request-<ref>` (cancellable) vs `pages-push-<ref>` (not). The group value is a string
  produced by `format()`, never a logical expression, so collisions are structurally impossible.
- `cancel-in-progress` stays a plain boolean comparison — only the group expression is `format()`.

## Alternatives considered

- **Direct pushes to `main`** — the obvious default for a solo repo; rejected, though still
  possible since nothing enforces this.
- **Squash merges or fast-forward** — rejected: history is all merge commits; the workflow doc
  pins merge commits.
- **Deploying from PRs** — rejected: PR deploys would exercise the deploy path with unmerged
  bytes and make `main`'s deploy history noisy.
- **Rebuilding inside `deploy`** — rejected: rebuilds duplicate `build`, and the single-job layout
  already proved the failure mode of assuming shared filesystems.
- **Job-level concurrency on `deploy` alone** — noted in review cycle 2 as the stricter option if
  strict deploy serialization is ever needed; deferred as a rare, accepted trade-off.
- **The ternary group form (`condition ? a : b`)** — rejected: GitHub's workflow validator rejects
  it in `concurrency.group` ("Unexpected symbol: ?"), in both bare- and parenthesised-condition
  forms.
- **Keeping `&&`/`||` in the group expression** — the original bug: it collapses to one shared
  group silently, passing CI and review.

## Consequences

- **Positive:** every change is reviewable and revertible in isolation; `main` deploys only from
  merged PRs, so what shipped is exactly what passed CI on a PR; PR runs can no longer cancel
  production deploys.
- **Positive:** group isolation is guaranteed by the expression *form*, not by reasoning about
  operator precedence — the class of bug that survived CI once is structurally closed.
- **Trade-offs:** real friction for one-line fixes — the footer disclaimer still cost branch + PR +
  CI poll + merge + delete.
- **Trade-offs:** the rule is convention-enforced with no machine backing (no branch protection
  exists), so it depends on discipline and is easy to violate by accident.
- **Trade-offs:** PR feedback does not exercise the build/deploy path, so deploy regressions surface
  only on `main` — exactly the failure observed on 2026-10-22.
- **Trade-offs:** merge commits accumulate in history.
- **Trade-offs:** documented and accepted — a push-to-main run and a `workflow_dispatch` run can
  now deploy in parallel (last-one-wins) — isolation is per (event, ref), so cross-event runs share a
  slot and race on the same Pages site.

## Where it lives today

- `AGENTS.md` Core Principles — "Never write to `main` branch directly…" (the rule text, added in
  git `37388a5`, landed via PR #19 / merge `2ae2896`).
- `project-maintenance.md` → "Github Notes" → Workflow — the sequence restated, plus "always
  compare branch state against `origin/main`, not a possibly-stale local `main`".
- `.github/workflows/pages.yml` — `on.pull_request`, the `test` job and the
  `ui` job (the real Playwright browser run, with `PLAYWRIGHT_REQUIRED: "1"`
  so a missing install hard-fails instead of self-skipping), the `verify` job
  (clones `references/pokeemerald-rogue` at the two baseline SHAs and asserts
  them before running `verify:citations`), `build`/`deploy` gated on
  `github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`,
  `deploy`'s `needs: [build, test, ui, verify]`, the artifact upload/download
  handoff, and the `format('pages-{0}-{1}', …)` concurrency group with comments
  recording the validator rejection.

## Caveats

- **The parallel-deploy trade-off must be stated, not hidden.** Because isolation is keyed on
  (event, ref), a push-to-main and a `workflow_dispatch` run deploy in parallel, last-one-wins.
  This was documented and accepted at PR #170 time, not fixed — a future change wanting strict
  deploy serialization has to adopt the deferred job-level-concurrency option.
- **No machine enforces the workflow.** No branch protection exists, so direct-to-main remains
  possible; this ADR records a convention, backed only by discipline and review.