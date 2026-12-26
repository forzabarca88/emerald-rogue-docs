#!/usr/bin/env node
/**
 * GitHub ship-workflow script (issue #223, ADR-0022).
 *
 * Encodes the manual curl sequence documented in `project-maintenance.md`
 * (Github Notes) as a repeatable, zero-dependency Node tool, so the
 * ADR-0007 landing loop (branch -> PR -> green Actions -> merge ->
 * delete branch -> sync main) is driven by one reviewed script instead
 * of ad-hoc shell commands. The `GH_TOKEN` installation token is read
 * from the environment only and is never printed, logged or included in
 * an error message (server responses are scrubbed before they surface).
 *
 * App-token quirks honoured (verified in `project-maintenance.md`):
 *  - branches are created via POST /git/refs, never /branches (404);
 *  - PUT /pulls/{n}/merge may 404 persistently, so merge falls back to
 *    the GraphQL `mergePullRequest` mutation on a 404 only;
 *  - there is no API to delete issues or PRs (close them instead);
 *  - GET /user 403 and all-false repo permissions are normal.
 *
 * Usage:
 *   node scripts/github-workflow.mjs --help
 *   node scripts/github-workflow.mjs create-branch <branch> [--sha <sha>]
 *   node scripts/github-workflow.mjs push <branch>
 *   node scripts/github-workflow.mjs open-pr --head <branch> --title <title> \
 *       --body <body> [--issue <n>] [--base main]
 *   node scripts/github-workflow.mjs wait-ci --head-sha <sha> \
 *       [--max-attempts 60] [--poll-interval-ms 60000]
 *   node scripts/github-workflow.mjs merge <number>
 *   node scripts/github-workflow.mjs delete-branch <branch>
 *   node scripts/github-workflow.mjs sync-main
 *   node scripts/github-workflow.mjs ship --branch <branch> --title <title> \
 *       --body <body> [--issue <n>] [--base main] [--head-sha <sha>] ...
 *   ... any subcommand accepts --dry-run (print planned calls, execute none)
 *
 * Exit codes: 0 success, 1 failure, 2 usage error.
 */
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Centralised configuration; every subcommand default lives here. */
export const DEFAULTS = {
  apiBase: 'https://api.github.com',
  owner: 'forzabarca88',
  repo: 'emerald-rogue-docs',
  base: 'main',
  requestTimeoutMs: 30_000,
  gitTimeoutMs: 120_000,
  ciPollIntervalMs: 60_000,
  ciMaxAttempts: 60, // ~60 minutes at the default interval
  // Transient API failures (5xx / network) are retried this many times
  // with exponential backoff; 4xx errors are permanent and never retried.
  requestRetries: 3,
  requestRetryBaseDelayMs: 250,
};

export class GithubApiError extends Error {
  constructor(method, path, status, detail) {
    super(`GitHub API ${method} ${path} failed with HTTP ${status}${detail ? `: ${detail}` : ''}`);
    this.name = 'GithubApiError';
    this.status = status;
    this.method = method;
    this.path = path;
  }
}

export class GithubNetworkError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GithubNetworkError';
  }
}

export class CiFailedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CiFailedError';
  }
}

export class CiTimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CiTimeoutError';
  }
}

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

export class ShipPostMergeError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'ShipPostMergeError';
  }
}
// Alias: the post-merge follow-up failure is the ship's distinct error.
export const PostMergeError = ShipPostMergeError;

const SHA_RE = /^[0-9a-f]{40}$/;
const REPO_PART_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

/**
 * One branch validator for every entry point that consumes a branch
 * name: reject empty/non-string values, a leading `-` (a git option
 * once interpolated into argv), a leading or embedded `:` (not a legal
 * git ref character), any `..` segment, and a trailing `.lock` (git's
 * lock-file suffix). `forbidMain` additionally rejects `main` itself,
 * for the push/ship/delete paths that must never target the default
 * branch: the comparison normalises first (leading `+` force-push
 * prefixes and `refs/heads/` ref prefixes are stripped, repeatedly),
 * and also rejects the bare spellings `HEAD` and `origin/main`, so a
 * spelling that git resolves to the default branch cannot slip past
 * the `main` check. The branch itself is passed downstream verbatim;
 * only the forbidMain comparison sees the normalised form.
 */
export function assertValidBranch(branch, { forbidMain = false } = {}) {
  if (typeof branch !== 'string' || branch.length === 0) {
    throw new UsageError('branch must be a non-empty string.');
  }
  if (branch.startsWith('-')) {
    throw new UsageError(`branch ${JSON.stringify(branch)} must not start with '-' (it would be parsed as a git option).`);
  }
  if (branch.includes(':')) {
    throw new UsageError(`branch ${JSON.stringify(branch)} must not contain ':' (not a legal git ref character).`);
  }
  if (branch.includes('..')) {
    throw new UsageError(`branch ${JSON.stringify(branch)} must not contain '..'.`);
  }
  if (/\.lock$/i.test(branch)) {
    throw new UsageError(`branch ${JSON.stringify(branch)} must not end with '.lock' (git's lock-file suffix).`);
  }
  if (forbidMain) {
    let normalised = branch;
    let previous;
    do {
      previous = normalised;
      if (normalised.startsWith('+')) normalised = normalised.slice(1);
      if (normalised.startsWith('refs/heads/')) normalised = normalised.slice('refs/heads/'.length);
    } while (normalised !== previous);
    if (normalised === 'main') {
      throw new UsageError('branch must not be "main" for this operation.');
    }
    if (normalised === 'HEAD' || normalised === 'origin/main') {
      throw new UsageError(
        `branch ${JSON.stringify(branch)} resolves to ${normalised === 'HEAD' ? '"HEAD"' : 'the default branch'} and must not be used for this operation.`,
      );
    }
  }
}

/** A consumed SHA must be exactly 40 lowercase hex characters. */
export function assertValidSha(sha, label = 'SHA') {
  if (typeof sha !== 'string' || !SHA_RE.test(sha)) {
    throw new UsageError(`${label} must be a 40-character lowercase hex SHA, got ${JSON.stringify(sha)}.`);
  }
}

/** An --owner / --repo value: a bare GitHub name, never a path or option. */
export function assertValidRepoPart(value, label) {
  if (typeof value !== 'string' || value.length === 0 || !REPO_PART_RE.test(value) || value.includes('..') || value.endsWith('.')) {
    throw new UsageError(`${label} must be a GitHub owner/repo name (letters, digits, '-', '_' and '.'), got ${JSON.stringify(value)}.`);
  }
}

/**
 * Replace every occurrence of the token in `text` with a redaction.
 * The `Bearer <token>` form is redacted first (so it reads
 * `Bearer [redacted]`), then any remaining bare token, then any other
 * `Bearer <…>` credential form, as defence in depth for the single
 * error surface in `main()` and for every throw site that scrubs
 * before surfacing.
 */
export function scrubText(text, token) {
  if (!text) return text ?? '';
  if (!token) return String(text).replace(/\bBearer\s+\S+/g, 'Bearer [redacted]');
  let result = String(text);
  result = result.split(`Bearer ${token}`).join('Bearer [redacted]');
  result = result.split(token).join('[redacted]');
  return result.replace(/\bBearer\s+\S+/g, 'Bearer [redacted]');
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function defaultRun(argv, { timeoutMs = DEFAULTS.gitTimeoutMs } = {}) {
  return execFileAsync(argv[0], argv.slice(1), { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 });
}

/** Payload for `POST /git/refs` (the only branch-creation endpoint). */
export function buildCreateRefPayload(branch, sha) {
  return { ref: `refs/heads/${branch}`, sha };
}

/**
 * Payload for `POST /pulls`. When `issue` is given, a `Closes #<n>`
 * line is appended to the body (once; an existing one is left alone).
 */
export function buildPrPayload({ head, base, title, body = '', issue }) {
  // Only an integer (or digit-string) issue may reach the RegExp below;
  // a non-numeric value is ignored rather than corrupting the pattern.
  const issueNumber =
    Number.isInteger(issue)
      ? issue
      : typeof issue === 'string' && /^\d+$/.test(issue.trim())
        ? Number.parseInt(issue.trim(), 10)
        : null;
  const closing = issueNumber !== null && issueNumber > 0 ? `Closes #${issueNumber}` : null;
  // Word-boundary check: `Closes #2230` must not suppress appending
  // `Closes #223`, and extra whitespace between `Closes` and `#N`
  // still counts as an existing closing line.
  const hasClosing = closing ? new RegExp(`Closes\\s+#${issueNumber}\\b`).test(body) : false;
  const finalBody = closing && !hasClosing ? `${body}\n\n${closing}` : body;
  return { head, base, title, body: finalBody };
}

/** Green means exactly `completed` + `success`; nothing else merges. */
export function isCiGreen(run) {
  return run?.status === 'completed' && run?.conclusion === 'success';
}

function isCiTerminal(run) {
  return run?.status === 'completed';
}

class GithubWorkflowClient {
  constructor({
    fetch: fetchImpl = globalThis.fetch,
    run = defaultRun,
    env = process.env,
    sleep = defaultSleep,
    log = (line) => console.log(line),
    dryRun = false,
    forceGraphqlMerge = false,
    dryRunForceGraphqlMerge = false,
    config = {},
  } = {}) {
    if (typeof fetchImpl !== 'function') {
      throw new UsageError('No fetch implementation available (Node 18+ required).');
    }
    this.fetch = fetchImpl;
    this.run = run;
    this.env = env;
    this.sleep = sleep;
    this.log = log;
    this.dryRun = dryRun;
    this.config = { ...DEFAULTS, ...config };
    // Dry-run only: simulate a 404 from PUT /pulls/{n}/merge so the
    // GraphQL fallback is previewed instead of the REST success.
    this.forceGraphqlMerge = Boolean(
      forceGraphqlMerge ?? dryRunForceGraphqlMerge ?? config.forceGraphqlMerge ?? config.dryRunForceGraphqlMerge ?? false,
    );
    assertValidRepoPart(this.config.owner, '--owner');
    assertValidRepoPart(this.config.repo, '--repo');
  }

  get token() {
    return this.env.GH_TOKEN;
  }

  scrub(text) {
    return scrubText(text, this.token);
  }

  /** Outcome logs read as hypothetical in dry-run, so a plan is never mistaken for an action taken. */
  logOutcome(wouldHave, done) {
    this.log(this.dryRun ? wouldHave : done);
  }

  repoPath(suffix) {
    return `/repos/${this.config.owner}/${this.config.repo}${suffix}`;
  }

  async request({ method = 'GET', path, query, body }) {
    const queryString = query ? `?${new URLSearchParams(query)}` : '';
    if (this.dryRun) {
      this.log(`[dry-run] ${method} ${path}${queryString}`);
      if (body !== undefined) this.log(`[dry-run] body: ${JSON.stringify(body)}`);
      if (this.forceGraphqlMerge && method === 'PUT' && /\/pulls\/\d+\/merge$/.test(path)) {
        throw new GithubApiError(method, path, 404, 'simulated 404 (dry-run --force-graphql-merge)');
      }
      return this.dryRunResponse(method, path, body);
    }
    const token = this.token;
    if (!token) {
      throw new UsageError(
        'GH_TOKEN is not set in the environment; the GitHub App installation token is injected by the pi-github-app-auth extension.',
      );
    }
    const maxRetries = Number.isInteger(this.config.requestRetries) && this.config.requestRetries >= 0
      ? this.config.requestRetries
      : DEFAULTS.requestRetries;
    const backoff = (attempt) =>
      Math.min((this.config.requestRetryBaseDelayMs ?? DEFAULTS.requestRetryBaseDelayMs) * 2 ** attempt, 5000);
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await this.fetch(`${this.config.apiBase}${path}${queryString}`, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(this.config.requestTimeoutMs),
        });
      } catch (err) {
        // Network / abort failures are transient: retry with backoff,
        // then surface a network error once retries are exhausted.
        if (attempt < maxRetries) {
          await this.sleep(backoff(attempt));
          continue;
        }
        throw new GithubNetworkError(
          this.scrub(`GitHub API ${method} ${path} request failed: ${err?.message ?? err}`),
        );
      }
      const text = await response.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = text;
        }
      }
      if (response.ok) return data;
      // 5xx is transient and retried; 4xx is permanent and surfaces at once.
      if (response.status >= 500 && attempt < maxRetries) {
        await this.sleep(backoff(attempt));
        continue;
      }
      const detail = typeof data === 'string' ? data : data?.message || JSON.stringify(data);
      throw new GithubApiError(method, path, response.status, this.scrub(String(detail ?? '').slice(0, 200)));
    }
  }

  /** Synthetic success payloads so a dry run can walk the whole flow. */
  dryRunResponse(method, path, body) {
    if (method === 'POST' && path.endsWith('/pulls')) {
      return {
        number: 1,
        html_url: '(dry run)',
        head: { sha: '0000000000000000000000000000000000000000' },
      };
    }
    if (method === 'POST' && path.endsWith('/git/refs')) {
      return { ref: body?.ref, object: { sha: body?.sha } };
    }
    if (method === 'GET' && path.includes('/actions/runs')) {
      return { total_count: 0, workflow_runs: [] };
    }
    if (method === 'PUT' && path.includes('/pulls/') && path.endsWith('/merge')) {
      return { merged: true, sha: '0000000000000000000000000000000000000000', dryRun: true };
    }
    if (method === 'GET' && /\/pulls\/\d+$/.test(path)) {
      return { node_id: 'PR_dry_run' };
    }
    if (method === 'POST' && path === '/graphql') {
      return { data: { mergePullRequest: { pullRequest: { number: 1, state: 'MERGED', merged: true } } } };
    }
    return { dryRun: true };
  }

  async exec(argv) {
    if (this.dryRun) {
      this.log(`[dry-run] ${argv.join(' ')}`);
      return { stdout: '', stderr: '' };
    }
    try {
      return await this.run(argv);
    } catch (err) {
      const detail = err?.stderr ? ` ${String(err.stderr).trim()}` : '';
      throw new Error(
        this.scrub(`git ${argv.slice(1).join(' ')} failed: ${err?.message ?? err}${detail}`),
      );
    }
  }

  async createBranch(branch, sha) {
    assertValidBranch(branch);
    if (sha !== undefined && typeof sha !== 'string') {
      throw new UsageError('--sha requires a value; pass --sha <sha> or omit it to resolve the SHA from the local ref.');
    }
    if (sha !== undefined) assertValidSha(sha, '--sha');
    let commitSha = sha;
    if (commitSha === undefined) {
      // Dry-run `exec()` returns empty stdout by design, so synthesise
      // a placeholder rather than failing: the plan still shows the
      // POST /git/refs call, with the SHA marked as unresolved.
      try {
        commitSha =
          (await this.exec(['git', 'rev-parse', branch])).stdout.trim() ||
          (this.dryRun ? '<resolved-local-sha>' : '');
      } catch (err) {
        // Only an unknown revision / ambiguous argument means the local
        // ref does not exist, which is an argument problem: surface it
        // as a usage error. Any other failure (timeout, missing git
        // binary, permission error, ...) is an environment problem and
        // must surface as the original generic error (exit 1), not exit 2.
        // `exec()` folds stderr into the wrapped message, so inspect both.
        const detail = `${err?.message ?? ''} ${err?.stderr ?? ''}`;
        if (!detail.includes('unknown revision') && !detail.includes('ambiguous argument')) {
          throw err;
        }
        throw new UsageError(
          `Could not resolve a commit SHA for branch "${branch}": git rev-parse failed. ` +
            'The local ref may not exist; pass --sha <sha> to branch from an explicit SHA instead.',
        );
      }
    }
    if (!commitSha) throw new UsageError(`Could not resolve a commit SHA for branch "${branch}".`);
    // The dry-run placeholder is synthetic, not a consumed SHA.
    if (commitSha !== '<resolved-local-sha>') assertValidSha(commitSha, '--sha');
    const result = await this.request({
      method: 'POST',
      path: this.repoPath('/git/refs'),
      body: buildCreateRefPayload(branch, commitSha),
    });
    this.logOutcome(
      `Would have created branch "${branch}" at ${commitSha}.`,
      `Created branch "${branch}" at ${commitSha}.`,
    );
    return result;
  }

  async push(branch) {
    assertValidBranch(branch, { forbidMain: true });
    await this.exec(['git', 'push', 'origin', branch]);
    this.logOutcome(`Would have pushed origin/${branch}.`, `Pushed origin/${branch}.`);
  }

  async openPr({ head, base = this.config.base, title, body = '', issue }) {
    if (!head || !title) throw new UsageError('openPr requires a head branch and a title.');
    assertValidBranch(head);
    assertValidBranch(base);
    const result = await this.request({
      method: 'POST',
      path: this.repoPath('/pulls'),
      body: buildPrPayload({ head, base, title, body, issue }),
    });
    this.logOutcome(
      result?.html_url ? `Would have opened PR: ${result.html_url}` : `Would have opened PR #${result?.number}.`,
      result?.html_url ? `Opened PR: ${result.html_url}` : `Opened PR #${result?.number}.`,
    );
    return result;
  }

  async listRuns({ headSha, event = 'pull_request' }) {
    return this.request({
      method: 'GET',
      path: this.repoPath('/actions/runs'),
      query: { head_sha: headSha, event },
    });
  }

  /**
   * Poll `GET /actions/runs?head_sha=...&event=pull_request` until the
   * latest run is green. A terminal non-success conclusion throws
   * `CiFailedError`; exhausting the poll cap throws `CiTimeoutError`.
   * Either way the caller must not merge.
   */
  async waitForCi({ headSha, maxAttempts = this.config.ciMaxAttempts, intervalMs = this.config.ciPollIntervalMs, onPoll } = {}) {
    if (!headSha) throw new UsageError('waitForCi requires a head SHA (--head-sha).');
    assertValidSha(headSha, '--head-sha');
    if (this.dryRun) {
      this.log(
        `[dry-run] poll GET ${this.repoPath('/actions/runs')}?head_sha=${headSha}&event=pull_request up to ${maxAttempts} times, ${intervalMs}ms apart, until status=completed and conclusion=success`,
      );
      return { green: true, dryRun: true, attempts: 1, run: null };
    }
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      let data;
      try {
        data = await this.listRuns({ headSha });
      } catch (err) {
        // Transient API failures (5xx / network, after request() retries)
        // are not CI verdicts: keep polling until the cap, then let the
        // cap escalate as CiTimeoutError. Permanent (4xx / usage) errors
        // surface immediately.
        const transient = err instanceof GithubNetworkError || (err instanceof GithubApiError && err.status >= 500);
        if (!transient) throw err;
        if (attempt >= maxAttempts) break;
        this.log(`CI poll failed transiently (attempt ${attempt}/${maxAttempts}): ${this.scrub(err.message)}; waiting ${intervalMs}ms.`);
        await this.sleep(intervalMs);
        continue;
      }
      const run = Array.isArray(data?.workflow_runs) ? data.workflow_runs[0] : null;
      onPoll?.(attempt, run);
      if (isCiGreen(run)) {
        this.log(`CI green on attempt ${attempt} (run ${run.id}).`);
        return { green: true, run, attempts: attempt };
      }
      if (isCiTerminal(run)) {
        throw new CiFailedError(
          `CI run ${run.id} for ${headSha} completed with conclusion "${run.conclusion}", not "success". Refusing to merge.`,
        );
      }
      if (attempt < maxAttempts) {
        this.log(`CI not green yet (attempt ${attempt}/${maxAttempts})${run ? `: ${run.status}` : ': no run yet'}; waiting ${intervalMs}ms.`);
        await this.sleep(intervalMs);
      }
    }
    throw new CiTimeoutError(
      `CI did not complete successfully within ${maxAttempts} polls for ${headSha}. Refusing to merge.`,
    );
  }

  /**
   * Merge via REST first. The app token's `PUT /pulls/{n}/merge` may
   * 404 persistently; only then fall back to the GraphQL
   * `mergePullRequest` mutation (same merge-commit method).
   */
  async mergePr(number) {
    if (!Number.isInteger(number) || number <= 0) {
      throw new UsageError(`mergePr requires a positive integer PR number, got ${JSON.stringify(number)}.`);
    }
    try {
      const result = await this.request({
        method: 'PUT',
        path: this.repoPath(`/pulls/${number}/merge`),
        body: { merge_method: 'merge' },
      });
      this.logOutcome(`Would have merged PR #${number} via REST.`, `Merged PR #${number} via REST.`);
      return result;
    } catch (err) {
      if (err instanceof GithubApiError && err.status === 404) {
        this.log(`REST merge for PR #${number} returned 404; falling back to the GraphQL mergePullRequest mutation.`);
        return this.graphqlMerge(number);
      }
      throw err;
    }
  }

  async graphqlMerge(number) {
    const pr = await this.request({ method: 'GET', path: this.repoPath(`/pulls/${number}`) });
    const nodeId = pr?.node_id;
    if (!nodeId) {
      throw new Error(`PR #${number} has no node_id, so the GraphQL merge fallback cannot run.`);
    }
    const query =
      'mutation MergePullRequest($pullRequestId: ID!) { mergePullRequest(input: {pullRequestId: $pullRequestId, mergeMethod: MERGE}) { pullRequest { number state merged } } }';
    const result = await this.request({
      method: 'POST',
      path: '/graphql',
      body: { query, variables: { pullRequestId: nodeId } },
    });
    if (Array.isArray(result?.errors) && result.errors.length) {
      throw new Error(this.scrub(`GraphQL merge for PR #${number} failed: ${JSON.stringify(result.errors)}`));
    }
    const merged = result?.data?.mergePullRequest?.pullRequest;
    if (!merged?.merged) {
      throw new Error(`GraphQL merge did not report PR #${number} as merged.`);
    }
    this.logOutcome(
      `Would have merged PR #${number} via GraphQL mergePullRequest.`,
      `Merged PR #${number} via GraphQL mergePullRequest.`,
    );
    return merged;
  }

  async deleteBranch(branch) {
    assertValidBranch(branch, { forbidMain: true });
    // Verified live on 2026-12-26 against the real API: a throwaway
    // `test/delete-branch-probe` branch (created via POST /git/refs) was
    // deleted with the encodeURIComponent form
    // `/git/refs/heads/test%2Fdelete-branch-probe` and returned 204, and
    // a follow-up GET returned 404. So slashes stay %2F-encoded; do not
    // switch to per-segment encoding without re-verifying live.
    await this.request({
      method: 'DELETE',
      path: `${this.repoPath('/git/refs/heads')}/${encodeURIComponent(branch)}`,
    });
    this.logOutcome(`Would have deleted branch "${branch}".`, `Deleted branch "${branch}".`);
  }

  async syncMain() {
    await this.exec(['git', 'checkout', 'main']);
    await this.exec(['git', 'fetch', 'origin']);
    await this.exec(['git', 'merge', '--ff-only', 'origin/main']);
    this.logOutcome(
      'Would have fast-forwarded local main to origin/main.',
      'Local main fast-forwarded to origin/main.',
    );
  }

  async currentHeadSha() {
    return (await this.exec(['git', 'rev-parse', 'HEAD'])).stdout.trim();
  }

  /**
   * The full ADR-0007 loop: push -> open PR -> wait for green CI ->
   * merge -> delete the branch -> fast-forward local main. Any CI
   * failure or cap escalation aborts before the merge.
   */
  async ship({ branch, title, body = '', issue, base = this.config.base, headSha, maxAttempts, intervalMs } = {}) {
    if (!branch || !title) {
      throw new UsageError('ship requires --branch and --title (and --body).');
    }
    assertValidBranch(branch, { forbidMain: true });
    assertValidBranch(base);
    if (headSha !== undefined) assertValidSha(headSha, '--head-sha');
    await this.push(branch);
    const pr = await this.openPr({ head: branch, base, title, body, issue });
    // Never fall back to local HEAD: the CI gate must poll the SHA the
    // PR itself reports (an explicit --head-sha overrides it). A PR
    // response without head.sha is a hard error, not a guess.
    const sha = headSha ?? pr?.head?.sha;
    if (!sha) {
      throw new UsageError(
        `ship: PR #${pr?.number ?? '?'} response did not include pr.head.sha; ` +
          'pass --head-sha <sha> to poll CI against an explicit SHA instead of guessing from local HEAD.',
      );
    }
    const ci = await this.waitForCi({ headSha: sha, maxAttempts, intervalMs });
    const merged = await this.mergePr(pr.number);
    // The merge has already landed by here: a follow-up failure must not
    // read as a merge failure (the PR is merged and must not be retried).
    // Name the merge and the step that failed instead.
    let step = 'deleteBranch';
    try {
      await this.deleteBranch(branch);
      step = 'syncMain';
      await this.syncMain();
    } catch (err) {
      throw new ShipPostMergeError(
        `PR #${pr.number} was merged, but post-merge step ${step} failed: ${err?.message ?? err}`,
        { cause: err },
      );
    }
    return { pr, ci, merged };
  }
}

/** Factory: the injectable transport seam the unit tests exercise. */
export function createClient(deps = {}) {
  return new GithubWorkflowClient(deps);
}

/** Flags accepted for every command. */
const GLOBAL_FLAGS = new Set(['dry-run', 'help', 'h', 'owner', 'repo', 'base', 'request-timeout-ms']);
/** Flags accepted per command, on top of GLOBAL_FLAGS. */
const COMMAND_FLAGS = {
  'create-branch': new Set(['sha']),
  push: new Set(),
  'open-pr': new Set(['head', 'title', 'body', 'issue']),
  'wait-ci': new Set(['head-sha', 'max-attempts', 'poll-interval-ms']),
  merge: new Set(['force-graphql-merge']),
  'delete-branch': new Set(),
  'sync-main': new Set(),
  ship: new Set(['branch', 'title', 'body', 'issue', 'head-sha', 'max-attempts', 'poll-interval-ms', 'force-graphql-merge']),
};

export function parseArgs(argv) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run' || arg === '--help' || arg === '-h') {
      flags[arg.slice(2)] = true;
    } else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        flags[arg.slice(2)] = argv[++i];
      } else {
        flags[arg.slice(2)] = true;
      }
    } else if (arg.startsWith('-') && arg !== '-') {
      throw new UsageError(`Unknown flag: ${arg}. Run with --help.`);
    } else {
      positionals.push(arg);
    }
  }
  const command = positionals[0];
  // Unknown commands are reported by main(); only validate flags once
  // the command (and therefore its allowlist) is known. With no command,
  // only global flags are meaningful.
  const allowed = command && COMMAND_FLAGS[command] ? new Set([...GLOBAL_FLAGS, ...COMMAND_FLAGS[command]]) : GLOBAL_FLAGS;
  if (!command || COMMAND_FLAGS[command]) {
    for (const name of Object.keys(flags)) {
      if (!allowed.has(name)) {
        throw new UsageError(`Unknown flag --${name}${command ? ` for command ${command}` : ''}. Run with --help.`);
      }
    }
  }
  return { command, flags, positionals: positionals.slice(1) };
}

/** String flag value, or a usage error when a bare flag parsed as `true`. */
function stringFlag(flags, name) {
  const value = flags[name];
  if (value !== undefined && typeof value !== 'string') {
    throw new UsageError(`--${name} requires a value.`);
  }
  return value;
}

export function intFlag(flags, name, fallback) {
  const value = flags[name];
  if (value === undefined) return fallback;
  // Digits only: parseInt alone would accept "60abc" as 60 and "1.5" as 1.
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new UsageError(`--${name} must be a non-negative integer, got ${JSON.stringify(value)}.`);
  }
  return Number.parseInt(value, 10);
}

const HELP = `Usage: github-workflow <command> [options]

Drives the ADR-0007 landing loop for this repo (branch -> PR -> green
Actions -> merge -> delete branch -> sync main) against the GitHub API.
Zero dependencies. GH_TOKEN is read from the environment only and is
never printed. Exit codes: 0 success, 1 failure, 2 usage error.

Commands:
  create-branch <branch> [--sha <sha>]
      Create a branch via POST /git/refs (the /branches endpoint 404s
      for this token). Without --sha, the SHA is resolved from the
      local ref, so that local ref must already exist. For a fresh
      remote branch, pass --sha <base-sha> (the SHA to branch from).
  push <branch>
      git push origin <branch>.
  open-pr --head <branch> --title <title> --body <body>
           [--issue <n>] [--base main]
      POST /pulls; appends "Closes #<n>" to the body when --issue is set.
  wait-ci --head-sha <sha> [--max-attempts 60] [--poll-interval-ms 60000]
      Poll GET /actions/runs?head_sha=...&event=pull_request until
      status=completed and conclusion=success. Fails (non-zero) on any
      terminal non-success conclusion or when the poll cap is hit.
  merge <number>
      PUT /pulls/<n>/merge (merge commit). On a persistent 404, falls
      back to the GraphQL mergePullRequest mutation. In --dry-run,
      --force-graphql-merge previews that fallback (simulated 404).
  delete-branch <branch>
      DELETE /git/refs/heads/<branch>.
  sync-main
      git checkout main && git fetch origin && git merge --ff-only origin/main.
  ship --branch <branch> --title <title> --body <body> [--issue <n>]
       [--base main] [--head-sha <sha>] [--max-attempts 60]
       [--poll-interval-ms 60000]
      The full loop: push, open PR, wait for green CI, merge, delete
      the branch, fast-forward local main. Never merges on red CI.

Global options:
  --dry-run        Print the planned API calls and git commands without executing them.
  --owner <name>   GitHub owner (default: forzabarca88).
  --repo <name>    GitHub repo (default: emerald-rogue-docs).
  --base <branch>  PR base branch (default: main).
  --request-timeout-ms <n>
                   Per-request AbortSignal.timeout (default: 30000).

Examples:
  node scripts/github-workflow.mjs open-pr --head ops-223-github-ship-script \\
      --title "Script the GitHub ship workflow" --body "What changed." --issue 223
  node scripts/github-workflow.mjs ship --branch ops-223-github-ship-script \\
      --title "..." --body "..." --issue 223
  node scripts/github-workflow.mjs wait-ci --head-sha <sha> --dry-run
`;

export async function main(argv, deps = {}) {
  const log = deps.log || ((line) => console.log(line));
  const err = deps.err || ((line) => console.error(line));
  // Defence in depth: the single error surface below scrubs the token
  // even for errors that bypassed a throw site's own scrubbing. Mirror
  // the client's env choice (deps.env when given, else process.env).
  const scrubToken = (deps.env ?? process.env)?.GH_TOKEN;
  try {
    const { command, flags, positionals } = parseArgs(argv);
    if (flags.help || !command) {
      log(HELP.trimEnd());
      return flags.help ? 0 : 2;
    }
    const config = {};
    const owner = stringFlag(flags, 'owner');
    if (owner !== undefined) config.owner = owner;
    const repo = stringFlag(flags, 'repo');
    if (repo !== undefined) config.repo = repo;
    const baseFlag = stringFlag(flags, 'base');
    if (baseFlag !== undefined) config.base = baseFlag;
    if (flags['request-timeout-ms'] !== undefined) {
      config.requestTimeoutMs = intFlag(flags, 'request-timeout-ms', DEFAULTS.requestTimeoutMs);
    }
    if (flags['force-graphql-merge'] && !flags['dry-run']) {
      throw new UsageError('--force-graphql-merge only applies to --dry-run (it previews the GraphQL fallback without executing it).');
    }
    const client = createClient({
      ...deps,
      dryRun: Boolean(flags['dry-run']),
      forceGraphqlMerge: Boolean(flags['force-graphql-merge']),
      log,
      config,
    });
    const commonCi = {};
    if (flags['max-attempts'] !== undefined) {
      commonCi.maxAttempts = intFlag(flags, 'max-attempts', DEFAULTS.ciMaxAttempts);
    }
    if (flags['poll-interval-ms'] !== undefined) {
      commonCi.intervalMs = intFlag(flags, 'poll-interval-ms', DEFAULTS.ciPollIntervalMs);
    }
    switch (command) {
      case 'create-branch': {
        if (!positionals[0]) throw new UsageError('create-branch requires a <branch> argument.');
        await client.createBranch(positionals[0], stringFlag(flags, 'sha'));
        break;
      }
      case 'push': {
        if (!positionals[0]) throw new UsageError('push requires a <branch> argument.');
        await client.push(positionals[0]);
        break;
      }
      case 'open-pr': {
        const head = stringFlag(flags, 'head');
        const title = stringFlag(flags, 'title');
        const body = stringFlag(flags, 'body') ?? '';
        if (!head || !title) throw new UsageError('open-pr requires --head and --title.');
        await client.openPr({
          head,
          base: baseFlag,
          title,
          body,
          issue: flags.issue !== undefined ? intFlag(flags, 'issue', 0) : undefined,
        });
        break;
      }
      case 'wait-ci': {
        const headSha = stringFlag(flags, 'head-sha');
        if (!headSha) throw new UsageError('wait-ci requires --head-sha.');
        await client.waitForCi({ headSha, ...commonCi });
        break;
      }
      case 'merge': {
        if (!positionals[0]) throw new UsageError('merge requires a PR <number> argument.');
        if (!/^\d+$/.test(positionals[0])) {
          throw new UsageError(`merge requires a positive integer PR number, got ${JSON.stringify(positionals[0])}.`);
        }
        const number = Number.parseInt(positionals[0], 10);
        if (!number) throw new UsageError('merge requires a positive integer PR number.');
        await client.mergePr(number);
        break;
      }
      case 'delete-branch': {
        if (!positionals[0]) throw new UsageError('delete-branch requires a <branch> argument.');
        await client.deleteBranch(positionals[0]);
        break;
      }
      case 'sync-main': {
        await client.syncMain();
        break;
      }
      case 'ship': {
        const branch = stringFlag(flags, 'branch');
        const title = stringFlag(flags, 'title');
        const body = stringFlag(flags, 'body') ?? '';
        if (!branch || !title) throw new UsageError('ship requires --branch and --title.');
        await client.ship({
          branch,
          title,
          body,
          issue: flags.issue !== undefined ? intFlag(flags, 'issue', 0) : undefined,
          base: baseFlag,
          headSha: stringFlag(flags, 'head-sha'),
          ...commonCi,
        });
        break;
      }
      default:
        throw new UsageError(`Unknown command: ${command}. Run with --help.`);
    }
    return 0;
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    err(`error: ${scrubText(rawMessage, scrubToken)}`);
    return error instanceof UsageError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
