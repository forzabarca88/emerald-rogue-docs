# ADR-0022: Script the GitHub ship workflow as a zero-dependency Node tool, replacing the manual curl sequence

> The branch → PR → green Actions → merge → delete-branch loop that ADR-0007
> mandates is encoded once, as `scripts/github-workflow.mjs`, instead of being
> re-typed as ad-hoc `curl` commands from `project-maintenance.md` on every
> change. The script is zero-dependency Node, reads `GH_TOKEN` from the
> environment only, honours every verified app-token quirk (branches via
> `POST /git/refs`, GraphQL `mergePullRequest` fallback on a REST merge 404),
> never merges unless CI is `completed` + `success`, and offers a `--dry-run`
> mode that prints the planned calls without executing them. The manual
> sequence stays documented as the fallback the script encodes.

- **Status:** Accepted
- **Date range:** 2026-12-21
- **Category:** ci-cd / process
- **Sources:**
  - GitHub issue #223 ("Operational maintenance - Dec 2026"): "The project
    has an established pattern for pushing to Github. Could this workflow be
    scripted to improve repeatability and reliability?" The issue frames its
    examples as questions, not requirements; the scripted ship workflow is
    the candidate the issue names first.
  - `project-maintenance.md` → "Github Notes": the manual `curl` sequence
    and the verified app-token quirks this record encodes (`POST
    /git/refs` not `/branches`, `PUT /pulls/{n}/merge` may 404 persistently
    → GraphQL `mergePullRequest` fallback, `GET /user` 403 normal, no API
    to delete issues or PRs, never print `$GH_TOKEN`).
  - ADR-0007 (the binding landing workflow this record implements as a
    tool) and ADR-0001 (zero-dependency, zero external runtime requests).
  - `scripts/github-workflow.mjs` and its red-first guard
    `test/github-workflow.test.mjs` (one injectable transport: a fake
    `fetch` + fake `run`).
- **Related:** Assumes ADR-0007 (the branch → PR → green Actions → merge →
  delete-branch loop, with deploys isolated per (event, ref) — this record
  scripts that loop, it does not change it) and ADR-0001 (zero npm
  dependencies; the script uses only Node's built-in `fetch` and
  `AbortSignal.timeout`). Interacts with ADR-0006 (the `test`/`ui` jobs
  are the PR merge gate that `wait-ci` polls for).

## Context

Every change to this repo lands through the ADR-0007 loop, and the loop
was entirely manual: a human (or agent) typed `git push`, then a `curl`
`POST /pulls`, then polled `GET /actions/runs` by hand, then `curl`-merged
with a GraphQL fallback remembered from `project-maintenance.md`, then
deleted the branch and fast-forwarded local `main`. The sequence lived
only as prose in the maintenance doc. That is exactly the shape of work
that drifts: the merge 404s often enough that the GraphQL fallback is a
standing trap, the poll cap ("~60 minutes at 60s, never merge on red CI")
was a discipline rather than a mechanism, and the token-safety rule
("never print `$GH_TOKEN`") depended on every individual command being
typed carefully.

The environment constrains the fix. There is no `gh` CLI installed, and
the project is zero-dependency by contract (ADR-0001), so the tool has
to be Node built-ins only. Node's global `fetch` with
`AbortSignal.timeout(...)` covers the per-request timeouts the manual
sequence got from `curl -m`, and `node:test` covers verification without
new tooling. Issue #223 asked whether the workflow could be scripted;
this record answers yes, and keeps the prose sequence as the fallback
reference the script encodes, so a reader can still audit every call the
script makes against the documented quirk list.

## Decision

- **One script, `scripts/github-workflow.mjs`, zero dependencies.** All
  network calls use the built-in `fetch` with `AbortSignal.timeout`
  (default 30s); no shelling out to `curl`. Git operations go through
  `node:child_process` `execFile` (default 120s timeout). `GH_TOKEN` is
  read from the environment only, sent as a `Bearer` header, and never
  printed or logged: error messages and server responses are scrubbed of
  the token before they surface, and the unit tests pin that a sentinel
  token echoed by a fake server still never reaches an error or log line.
- **Subcommands, one per documented step, plus a composite.** 
  `create-branch` (`POST /git/refs`, never `/branches`), `push` (git),
  `open-pr` (`POST /pulls`, appending `Closes #N` once when `--issue` is
  set), `wait-ci` (poll `GET /actions/runs?head_sha=...&event=pull_request`
  with a capped attempt budget and per-request timeouts), `merge`
  (REST `PUT /pulls/{n}/merge` with a GraphQL `mergePullRequest`
  fallback **only** on a 404), `delete-branch` (`DELETE
  /git/refs/heads/...`), `sync-main` (`git checkout main && git fetch
  origin && git merge --ff-only origin/main`), and `ship`, which runs the
  whole loop: push, open PR, wait for green CI, merge, delete branch,
  fast-forward local `main`.
- **Never merge on red CI, by mechanism not discipline.** `wait-ci`
  treats only `completed` + `success` as green. A terminal non-success
  conclusion (failure, cancelled, neutral, skipped) throws and a poll
  cap of 60 attempts at 60s (about 60 minutes, the documented budget)
  throws `CiTimeoutError`; both exit non-zero and `ship` aborts before
  any merge attempt. Exit codes are 0 on success, 1 on failure, 2 on a
  usage error.
- **`--dry-run` prints the plan, executes nothing.** Every API call and
  git command is printed as it would run, with the request body, and no
  network or git call is made. Dry-run synthetic responses walk the
  whole `ship` flow so a preview shows every step in order.
- **The transport is injectable for testing.** `createClient({ fetch,
  run, env, sleep, log, dryRun, config })` separates the logic from the
  network and from `git`; pure helpers (`buildPrPayload`,
  `buildCreateRefPayload`, `isCiGreen`) carry the payload and predicate
  rules. `test/github-workflow.test.mjs` pins the payload shape, the CI
  predicate, the REST→GraphQL ordering, the poll-cap escalation and the
  token-safety rule against a single fake transport, written red-first.
- **No npm script entry.** The script is invoked directly as
  `node scripts/github-workflow.mjs ...`. The existing `package.json`
  scripts are build/test/extract/screenshots/verify: the extractors
  regenerate data, they are not operator tooling, and this script is an
  operator tool that needs `GH_TOKEN` in the environment. Adding a
  wrapper would imply the same audience as the build.
- **`--help` documents the flow, and a header comment mirrors it**, so
  the script is self-describing when the maintenance doc is not at hand.

## Alternatives considered

- **The manual curl status quo** — rejected as the primary path: it is
  the drift this record exists to remove. Kept as the documented
  fallback in `project-maintenance.md`, because the prose sequence is
  the audit trail for what the script does, and because the script's
  first live use is deliberately deferred (see Caveats).
- **`gh` CLI** — rejected: it is not available in this environment, and
  adopting it would add a runtime dependency to a zero-dependency
  project (ADR-0001) for a workflow the built-in `fetch` already
  covers.
- **A shell script** — rejected: JSON payload construction, response
  parsing, the REST→GraphQL fallback and token scrubbing are all
  awkward and error-prone in shell, and Node is the project's only
  runtime anyway.
- **An npm script wrapper (`"ship": "node scripts/github-workflow.mjs"`)**
  — rejected: the existing scripts are build/test/extract/screenshots/
  verify, all repo-dev commands; a ship command is operator tooling
  gated on `GH_TOKEN`, and a wrapper would blur that boundary for no
  gain over invoking the script directly.
- **Per-job CI detail polling (`/actions/runs/{id}/jobs`)** — rejected
  for now: the run-level `status` + `conclusion` gate is what the
  merge decision needs, and per-job detail is a diagnostic the operator
  reads from the failing run's log. The script's `CiFailedError` names
  the run id and conclusion, which is the pointer to that log.

## Consequences

- **Positive:** the landing loop is now one reviewed, test-pinned file;
  the quirks (git/refs, the 404 fallback, the no-delete rule) are
  encoded once instead of remembered per run; a `--dry-run` preview
  makes every ship auditable before it touches the remote; and the
  poll cap plus the green-only predicate are enforced by code, not by
  the operator remembering the discipline.
- **Positive:** the token-safety rule is structural: the token lives in
  exactly one place (the request header) and every error path scrubs
  it, pinned by a sentinel test.
- **Trade-offs:** the script is new surface that has not yet driven a
  real merge (see Caveats); the manual flow stays the proven path
  until dogfooding earns trust.
- **Trade-offs:** `wait-ci` takes the latest run for the head SHA, so a
  re-run of a failed workflow on the same SHA is what the poll sees;
  that matches how the manual sequence was documented, but it is a
  simplification of per-job detail.
- **Trade-offs:** the script does not close issues or comment on them
  (the closing comment is owner-facing prose, written per issue), and
  it does not delete PRs or issues, since no such API exists for this
  token.

## Where it lives today

- `scripts/github-workflow.mjs` — the script: `createClient` with the
  subcommands above, the `ship` composite, `--dry-run`, `--help`, the
  `DEFAULTS` configuration block and the error classes (`GithubApiError`,
  `GithubNetworkError`, `CiFailedError`, `CiTimeoutError`, `UsageError`).
- `test/github-workflow.test.mjs` — the red-first guard: PR payload
  construction (including `Closes #N`), the CI predicate and polling,
  the REST→GraphQL fallback ordering, poll-cap escalation with no merge
  attempted, the token-sentinel safety rule, and a subprocess `--dry-run`
  + `--help` check.
- `project-maintenance.md` → "Github Notes" — points at the script as
  the canonical automation, with the manual curl sequence retained as
  the documented fallback.
- `docs/adr/README.md` — the index row for this record.

## Caveats

- **The script has not yet driven a real merge.** It landed through
  the proven manual flow on purpose; dogfooding (running `ship` for a
  real change) is the next step, not this change. Until then, the
  unit tests and dry-run previews are the evidence, not live runs.
- **The quirk list is as verified at this date.** If the app token's
  behaviour changes (for example the merge endpoint stops 404ing), the
  fallback stays harmless (it only fires on a 404), but the script
  should be re-verified against the live API before being trusted with
  a merge.
- **Dry-run responses are synthetic.** They exist so the whole `ship`
  flow can be previewed in order; a dry run proves the plan, not the
  API's acceptance of it.
- **`wait-ci` reads the latest run for the head SHA.** A cancelled or
  failed latest run fails the wait even if an earlier run on the same
  SHA was green; re-run the workflow and wait again rather than
  merging by hand.
