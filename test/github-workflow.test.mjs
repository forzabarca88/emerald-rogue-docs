/**
 * GitHub ship-workflow script guard (issue #223, ADR-0022): the
 * zero-dependency `scripts/github-workflow.mjs` encodes the manual
 * curl sequence from `project-maintenance.md` (Github Notes) as a
 * repeatable tool. This guard pins its contract against a single
 * injectable transport (a fake `fetch` + fake `run`), ARRANGE-ACT-ASSERT:
 *
 *  - PR creation builds the documented payload (head, base, title,
 *    body) and appends `Closes #N` exactly once when an issue is given;
 *  - the CI predicate treats only `completed` + `success` as green;
 *    `waitForCi` polls until green and throws on a completed
 *    non-success conclusion (failure, cancelled, ...) instead of
 *    merging;
 *  - merging tries the REST endpoint first and falls back to the
 *    GraphQL `mergePullRequest` mutation only on a 404;
 *  - a poll-cap escalation fails the ship before any merge attempt;
 *  - the `GH_TOKEN` sentinel never appears in any error or log output,
 *    even when a server echoes it back;
 *  - `--dry-run` prints the planned calls without executing them.
 *
 * No real network, no real git, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCreateRefPayload,
  buildPrPayload,
  createClient,
  isCiGreen,
  CiFailedError,
  CiTimeoutError,
  GithubApiError,
  UsageError,
  main,
  scrubText,
} from '../scripts/github-workflow.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'github-workflow.mjs');
const execFileAsync = promisify(execFile);

/** Fake `fetch`: records every call, answers via `handler(call)`. */
function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const call = {
      url: String(url),
      method: init.method || 'GET',
      headers: init.headers || {},
      body: init.body ? JSON.parse(init.body) : null,
    };
    calls.push(call);
    const response = handler(call) || {};
    const status = response.status ?? 200;
    const body = response.body ?? {};
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
      json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
    };
  };
  return { fetchImpl, calls };
}

/** Fake `run`: records every argv, always succeeds. */
function fakeRun(stdout = '') {
  const calls = [];
  const run = async (argv) => {
    calls.push(argv);
    return { stdout, stderr: '' };
  };
  return { run, calls };
}

function makeClient(overrides = {}) {
  return createClient({
    env: { GH_TOKEN: 'test-token' },
    log: () => {},
    sleep: () => Promise.resolve(),
    ...overrides,
  });
}

test('PR creation builds the documented payload and appends Closes #N exactly once', async () => {
  // ARRANGE — a payload for issue #223, a duplicate-closing body, and a
  // no-issue payload.
  // ACT — build the payloads.
  const withIssue = buildPrPayload({
    head: 'ops-223-github-ship-script',
    base: 'main',
    title: 'Script the GitHub ship workflow (issue #223)',
    body: 'What changed.',
    issue: 223,
  });
  const duplicate = buildPrPayload({
    head: 'ops-223-github-ship-script',
    base: 'main',
    title: 'Script the GitHub ship workflow (issue #223)',
    body: 'What changed.\n\nCloses #223',
    issue: 223,
  });
  const noIssue = buildPrPayload({
    head: 'ops-223-github-ship-script',
    base: 'main',
    title: 'Script the GitHub ship workflow (issue #223)',
    body: 'What changed.',
  });
  // ASSERT — head/base/title pass through, the closing line is appended
  // once and only when an issue is given.
  assert.equal(withIssue.head, 'ops-223-github-ship-script');
  assert.equal(withIssue.base, 'main');
  assert.equal(withIssue.title, 'Script the GitHub ship workflow (issue #223)');
  assert.equal(withIssue.body, 'What changed.\n\nCloses #223');
  assert.equal(duplicate.body, 'What changed.\n\nCloses #223');
  assert.equal(noIssue.body, 'What changed.');

  // ARRANGE — a client whose transport records the wire call.
  const { fetchImpl, calls } = fakeFetch(() => ({
    body: { number: 9, head: { sha: 'deadbeef' } },
  }));
  const client = makeClient({ fetch: fetchImpl });
  // ACT — open the PR through the client.
  const pr = await client.openPr({
    head: 'ops-223-github-ship-script',
    base: 'main',
    title: 'Script the GitHub ship workflow (issue #223)',
    body: 'What changed.',
    issue: 223,
  });
  // ASSERT — one POST to /pulls carrying the built payload.
  assert.equal(pr.number, 9);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.ok(calls[0].url.endsWith('/repos/forzabarca88/emerald-rogue-docs/pulls'));
  assert.equal(calls[0].body.head, 'ops-223-github-ship-script');
  assert.equal(calls[0].body.base, 'main');
  assert.match(calls[0].body.body, /Closes #223/);
});

test('buildPrPayload Closes check is word-boundary: Closes #2230 does not suppress appending Closes #223', () => {
  // ARRANGE — a body that already closes a different (longer) issue.
  // ACT — build the payload for issue #223.
  const longerIssue = buildPrPayload({
    head: 'ops-223-github-ship-script',
    base: 'main',
    title: 't',
    body: 'What changed.\n\nCloses #2230',
    issue: 223,
  });
  const spaced = buildPrPayload({
    head: 'ops-223-github-ship-script',
    base: 'main',
    title: 't',
    body: 'What changed.\n\nCloses   #223',
    issue: 223,
  });
  // ASSERT — the #223 closing line is appended despite #2230, while a
  // spaced existing `Closes #223` still counts as present.
  assert.equal(longerIssue.body, 'What changed.\n\nCloses #2230\n\nCloses #223');
  assert.equal(spaced.body, 'What changed.\n\nCloses   #223');
});

test('createBranch posts the ref payload, and dry-run without --sha prints a plan with a placeholder SHA', async () => {
  // ARRANGE — the pure payload helper and a recording transport.
  assert.deepEqual(buildCreateRefPayload('new-branch', 'abc123'), {
    ref: 'refs/heads/new-branch',
    sha: 'abc123',
  });
  const validSha = '0123456789abcdef0123456789abcdef01234567';
  const { fetchImpl, calls } = fakeFetch(() => ({
    body: { ref: 'refs/heads/new-branch', object: { sha: validSha } },
  }));
  const { run, calls: gitCalls } = fakeRun('ignored\n');
  const client = makeClient({ fetch: fetchImpl, run });
  // ACT — create the branch at an explicit SHA.
  const created = await client.createBranch('new-branch', validSha);
  // ASSERT — one POST /git/refs with the payload, no git lookup needed.
  assert.deepEqual(created.object, { sha: validSha });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.ok(calls[0].url.endsWith('/repos/forzabarca88/emerald-rogue-docs/git/refs'));
  assert.deepEqual(calls[0].body, { ref: 'refs/heads/new-branch', sha: validSha });
  assert.equal(gitCalls.length, 0);

  // ARRANGE — a dry-run client whose transports must stay untouched.
  const logs = [];
  const dryFetch = fakeFetch(() => { throw new Error('fetch must not run in dry-run'); });
  const dryRun = fakeRun('must-not-run');
  const dryClient = createClient({
    fetch: dryFetch.fetchImpl,
    run: dryRun.run,
    env: {},
    log: (line) => logs.push(String(line)),
    dryRun: true,
  });
  // ACT — create without --sha (the case that used to exit 2).
  const planned = await dryClient.createBranch('fresh-branch');
  // ASSERT — success, placeholder SHA in the plan, nothing executed,
  // and the outcome is phrased as hypothetical, not past tense.
  assert.equal(planned.object.sha, '<resolved-local-sha>');
  assert.match(logs.join('\n'), /\[dry-run\] git rev-parse fresh-branch/);
  assert.match(logs.join('\n'), /\[dry-run\] POST \/repos\/forzabarca88\/emerald-rogue-docs\/git\/refs/);
  assert.match(logs.join('\n'), /"sha":"<resolved-local-sha>"/);
  assert.match(logs.join('\n'), /Would have created branch "fresh-branch"/);
  assert.ok(!logs.some((line) => line.startsWith('Created branch')));
  assert.equal(dryFetch.calls.length, 0);
  assert.equal(dryRun.calls.length, 0);
});

test('createBranch rejects a bare --sha (non-string) as a usage error without touching transports', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({
    body: { ref: 'refs/heads/test-branch', object: { sha: 'abc123' } },
  }));
  const { run, calls: gitCalls } = fakeRun('abc123\n');
  const client = makeClient({ fetch: fetchImpl, run });
  // ACT + ASSERT — the client rejects a non-string SHA, not passing
  // `true` through to the POST /git/refs body.
  await assert.rejects(
    client.createBranch('test-branch', true),
    (err) => err instanceof UsageError && /--sha/.test(err.message),
  );
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);

  // ARRANGE — the same bare flag through main() in dry-run mode.
  const errors = [];
  // ACT — run the CLI entry point.
  const code = await main(['--dry-run', 'create-branch', 'test-branch', '--sha'], {
    fetch: fetchImpl,
    run,
    env: {},
    log: () => {},
    err: (line) => errors.push(String(line)),
    sleep: () => Promise.resolve(),
  });
  // ASSERT — exit 2 (usage error), no transport call, message names the flag.
  assert.equal(code, 2);
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);
  assert.match(errors.join('\n'), /--sha/);
});

test('createBranch turns a failed git rev-parse into a usage error, not a generic failure', async () => {
  // ARRANGE — a git transport that fails like a missing local ref.
  const { fetchImpl, calls } = fakeFetch(() => ({
    body: { ref: 'refs/heads/missing-branch', object: { sha: 'abc123' } },
  }));
  const gitCalls = [];
  const run = async (argv) => {
    gitCalls.push(argv);
    const err = new Error('Command failed: git rev-parse missing-branch');
    err.stderr = "fatal: ambiguous argument 'missing-branch': unknown revision";
    throw err;
  };
  const client = makeClient({ fetch: fetchImpl, run });
  // ACT + ASSERT — a missing local ref is an argument error (exit 2
  // via UsageError) pointing at --sha, and no API call is made.
  await assert.rejects(
    client.createBranch('missing-branch'),
    (err) => err instanceof UsageError && /missing-branch/.test(err.message) && /--sha/.test(err.message),
  );
  assert.equal(calls.length, 0);
  assert.deepEqual(gitCalls, [['git', 'rev-parse', 'missing-branch']]);
});

test('createBranch rethrows non-unknown-revision git failures as generic errors, not usage errors', async () => {
  // ARRANGE — a git transport that fails without an unknown-revision
  // signal (a missing git binary), not a missing local ref.
  const { fetchImpl, calls } = fakeFetch(() => ({
    body: { ref: 'refs/heads/some-branch', object: { sha: 'abc123' } },
  }));
  const run = async () => {
    const err = new Error('spawn git ENOENT');
    err.code = 'ENOENT';
    throw err;
  };
  const client = makeClient({ fetch: fetchImpl, run });
  // ACT + ASSERT — the original generic error surfaces (exit 1 via
  // main), not a UsageError, and no API call is made.
  await assert.rejects(
    client.createBranch('some-branch'),
    (err) => err instanceof Error && !(err instanceof UsageError) && /ENOENT/.test(err.message),
  );
  assert.equal(calls.length, 0);
});

test('bare string flags (--base, --head-sha) are usage errors, not values', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: {} }));
  const { run, calls: gitCalls } = fakeRun('');
  const deps = {
    fetch: fetchImpl,
    run,
    env: { GH_TOKEN: 'test-token' },
    log: () => {},
    err: () => {},
    sleep: () => Promise.resolve(),
  };
  // ACT — a bare --base on open-pr, then a bare --head-sha on wait-ci.
  const baseCode = await main(['open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--base'], deps);
  const headShaCode = await main(['wait-ci', '--head-sha'], deps);
  // ASSERT — both exit 2 and neither reaches a transport.
  assert.equal(baseCode, 2);
  assert.equal(headShaCode, 2);
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);
});

test('buildPrPayload ignores a non-numeric issue instead of corrupting the Closes check', () => {
  // ARRANGE — a non-numeric issue value and a numeric string.
  // ACT — build both payloads.
  const nonNumeric = buildPrPayload({
    head: 'b',
    base: 'main',
    title: 't',
    body: 'What changed.',
    issue: '223(', 
  });
  const numericString = buildPrPayload({
    head: 'b',
    base: 'main',
    title: 't',
    body: 'What changed.',
    issue: '223',
  });
  // ASSERT — no corrupted RegExp / closing line for the non-numeric
  // value; the digit string is coerced to the integer issue.
  assert.equal(nonNumeric.body, 'What changed.');
  assert.equal(numericString.body, 'What changed.\n\nCloses #223');
});

test('buildPrPayload ignores issue 0 and negative issues instead of emitting Closes #0 / Closes #-1', () => {
  // ARRANGE — zero and negative issue values, as direct API callers
  // can pass them (the CLI intFlag rejects negatives separately).
  // ACT — build payloads for each.
  const zero = buildPrPayload({ head: 'b', base: 'main', title: 't', body: 'What changed.', issue: 0 });
  const negative = buildPrPayload({ head: 'b', base: 'main', title: 't', body: 'What changed.', issue: -1 });
  const negativeString = buildPrPayload({ head: 'b', base: 'main', title: 't', body: 'What changed.', issue: '-1' });
  // ASSERT — no closing line for any of them.
  assert.equal(zero.body, 'What changed.');
  assert.equal(negative.body, 'What changed.');
  assert.equal(negativeString.body, 'What changed.');
});

test('CI predicate: only completed + success is green; waitForCi polls then throws on terminal non-success', async () => {
  // ARRANGE — the predicate over the documented states.
  // ACT / ASSERT — completed+success green; everything else not.
  assert.equal(isCiGreen({ status: 'completed', conclusion: 'success' }), true);
  assert.equal(isCiGreen({ status: 'completed', conclusion: 'failure' }), false);
  assert.equal(isCiGreen({ status: 'completed', conclusion: 'cancelled' }), false);
  assert.equal(isCiGreen({ status: 'in_progress', conclusion: null }), false);
  assert.equal(isCiGreen({ status: 'queued', conclusion: null }), false);
  assert.equal(isCiGreen({ status: 'completed', conclusion: 'neutral' }), false);

  // ARRANGE — runs arrive queued, then in progress, then green.
  const sequence = [
    { workflow_runs: [{ id: 1, status: 'queued', conclusion: null }] },
    { workflow_runs: [{ id: 1, status: 'in_progress', conclusion: null }] },
    { workflow_runs: [{ id: 1, status: 'completed', conclusion: 'success' }] },
  ];
  let poll = 0;
  const { fetchImpl } = fakeFetch(() => ({ body: sequence[Math.min(poll++, sequence.length - 1)] }));
  const client = makeClient({ fetch: fetchImpl });
  // ACT — wait for CI.
  const result = await client.waitForCi({ headSha: '0123456789abcdef0123456789abcdef01234567', maxAttempts: 5, intervalMs: 0 });
  // ASSERT — green on the third poll, against the head_sha query.
  assert.equal(result.green, true);
  assert.equal(result.attempts, 3);

  // ARRANGE — a cancelled run, terminal but not green.
  const cancelled = fakeFetch(() => ({
    body: { workflow_runs: [{ id: 2, status: 'completed', conclusion: 'cancelled' }] },
  }));
  const cancelledClient = makeClient({ fetch: cancelled.fetchImpl });
  // ACT + ASSERT — waitForCi refuses to treat it as passable.
  await assert.rejects(
    cancelledClient.waitForCi({ headSha: '0123456789abcdef0123456789abcdef01234567', maxAttempts: 5, intervalMs: 0 }),
    (err) => err instanceof CiFailedError && /cancelled/.test(err.message),
  );
});

test('merge tries REST first and falls back to GraphQL only on 404', async () => {
  // ARRANGE — REST 404s persistently; the PR fetch yields a node_id;
  // the GraphQL mutation merges.
  const { fetchImpl, calls } = fakeFetch((call) => {
    if (call.url.includes('/pulls/7/merge')) {
      return { status: 404, body: { message: 'Not Found' } };
    }
    if (call.url.endsWith('/pulls/7')) {
      return { body: { node_id: 'PR_node_1' } };
    }
    if (call.url.endsWith('/graphql')) {
      return { body: { data: { mergePullRequest: { pullRequest: { number: 7, state: 'MERGED', merged: true } } } } };
    }
    throw new Error(`unexpected call: ${call.method} ${call.url}`);
  });
  const client = makeClient({ fetch: fetchImpl });
  // ACT — merge PR #7.
  const merged = await client.mergePr(7);
  // ASSERT — REST first, then the node fetch, then the mutation.
  assert.equal(calls[0].method, 'PUT');
  assert.ok(calls[0].url.endsWith('/pulls/7/merge'));
  assert.equal(calls[0].body.merge_method, 'merge');
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[2].method, 'POST');
  assert.ok(calls[2].url.endsWith('/graphql'));
  assert.match(calls[2].body.query, /mergePullRequest/);
  assert.equal(calls[2].body.variables.pullRequestId, 'PR_node_1');
  assert.equal(merged.merged, true);

  // ARRANGE — REST succeeds outright.
  const ok = fakeFetch((call) => {
    if (call.url.includes('/merge')) return { body: { merged: true, sha: 'cafef00d' } };
    throw new Error(`unexpected call: ${call.method} ${call.url}`);
  });
  const okClient = makeClient({ fetch: ok.fetchImpl });
  // ACT + ASSERT — one call, no GraphQL fallback.
  const result = await okClient.mergePr(7);
  assert.equal(result.merged, true);
  assert.equal(ok.calls.length, 1);
});

test('merge rethrows non-404 REST failures without any GraphQL attempt', async () => {
  // ARRANGE / ACT / ASSERT — a 422 is a permanent client error and is
  // never retried; a 500 is transient, so request() retries it (default
  // 3 retries, 4 attempts) and then surfaces the error as-is. Neither
  // ever falls back to GraphQL.
  const cases = [
    { status: 422, expectedCalls: 1 },
    { status: 500, expectedCalls: 4 },
  ];
  for (const { status, expectedCalls } of cases) {
    const { fetchImpl, calls } = fakeFetch((call) => {
      if (call.url.includes('/pulls/7/merge')) {
        return { status, body: { message: `merge rejected with ${status}` } };
      }
      throw new Error(`unexpected call (no GraphQL fallback expected): ${call.method} ${call.url}`);
    });
    const client = makeClient({ fetch: fetchImpl });
    await assert.rejects(
      client.mergePr(7),
      (err) => err instanceof GithubApiError && err.status === status,
    );
    assert.equal(calls.length, expectedCalls, `status ${status} must be attempted ${expectedCalls} time(s)`);
    assert.ok(calls.every((call) => call.method === 'PUT' && call.url.endsWith('/pulls/7/merge')));
  }
});

test('poll-cap escalation fails the ship before any merge is attempted', async () => {
  // ARRANGE — the PR opens, but CI never completes (always queued).
  const { fetchImpl, calls } = fakeFetch((call) => {
    if (call.method === 'POST' && call.url.endsWith('/pulls')) {
      return { body: { number: 42, head: { sha: '0123456789abcdef0123456789abcdef01234567' } } };
    }
    if (call.method === 'GET' && call.url.includes('/actions/runs')) {
      return { body: { total_count: 1, workflow_runs: [{ id: 1, status: 'queued', conclusion: null }] } };
    }
    throw new Error(`unexpected call: ${call.method} ${call.url}`);
  });
  const { run, calls: gitCalls } = fakeRun('0123456789abcdef0123456789abcdef01234567\n');
  const client = makeClient({ fetch: fetchImpl, run });
  // ACT — ship with a two-poll cap.
  const attempt = client.ship({
    branch: 'ops-223-github-ship-script',
    title: 'Script the GitHub ship workflow',
    body: 'What changed.',
    issue: 223,
    maxAttempts: 2,
    intervalMs: 0,
  });
  // ASSERT — the cap escalates as a failure, the branch was pushed, and
  // neither a merge nor a branch deletion was ever attempted.
  await assert.rejects(attempt, (err) => err instanceof CiTimeoutError);
  assert.deepEqual(gitCalls[0], ['git', 'push', 'origin', 'ops-223-github-ship-script']);
  assert.ok(calls.every((call) => call.method !== 'PUT'));
  assert.ok(calls.every((call) => call.method !== 'DELETE'));
});

test('GH_TOKEN sentinel never appears in errors or logs, even when echoed by the server', async () => {
  // ARRANGE — a distinctive token and a leaky server that echoes it.
  const sentinel = 'SENTINEL_TOKEN_9f3c2';
  const logs = [];
  const { fetchImpl, calls } = fakeFetch(() => ({
    status: 500,
    body: `upstream failure while handling ${sentinel}`,
  }));
  const client = createClient({
    fetch: fetchImpl,
    env: { GH_TOKEN: sentinel },
    log: (line) => logs.push(String(line)),
    sleep: () => Promise.resolve(),
  });
  // ACT — open a PR; the request fails with the echoing 500.
  const error = await client
    .openPr({ head: 'b', base: 'main', title: 't', body: 'x' })
    .catch((err) => err);
  // ASSERT — the token was sent, but appears nowhere in the error or logs.
  assert.ok(error instanceof Error);
  assert.equal(calls[0].headers.Authorization, `Bearer ${sentinel}`);
  assert.ok(!error.message.includes(sentinel));
  assert.ok(!String(error.stack || '').includes(sentinel));
  assert.ok(logs.every((line) => !line.includes(sentinel)));
});

test('main() scrubs the GH_TOKEN from its single error surface, including the Bearer form', async () => {
  // ARRANGE — the helper itself, then a transport whose response body
  // read throws a sentinel-embedding error, bypassing the scrubbing
  // inside request() (which only wraps the fetch call, not text()).
  const sentinel = 'SENTINEL_MAIN_TOKEN_7e1a';
  assert.equal(
    scrubText(`Bearer ${sentinel} and bare ${sentinel}`, sentinel),
    'Bearer [redacted] and bare [redacted]',
  );
  const errors = [];
  const failingFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => {
      throw new Error(`upstream exploded with Bearer ${sentinel} and token ${sentinel}`);
    },
  });
  // ACT — run open-pr through main() with the leaky transport.
  const code = await main(
    ['open-pr', '--head', 'b', '--title', 't', '--body', 'x'],
    {
      fetch: failingFetch,
      env: { GH_TOKEN: sentinel },
      log: () => {},
      err: (line) => errors.push(String(line)),
      sleep: () => Promise.resolve(),
    },
  );
  // ASSERT — exit 1, and the sentinel never reaches the error surface.
  assert.equal(code, 1);
  const surfaced = errors.join('\n');
  assert.ok(surfaced.startsWith('error: '));
  assert.ok(!surfaced.includes(sentinel));
  assert.match(surfaced, /Bearer \[redacted\]/);
  assert.match(surfaced, /token \[redacted\]/);
});

test('--dry-run prints the planned API calls without executing them', async () => {
  // ARRANGE — no GH_TOKEN in the environment at all.
  const env = { ...process.env };
  delete env.GH_TOKEN;
  // ACT — run the script as a subprocess in dry-run mode, plus --help.
  const dryRun = await execFileAsync(process.execPath, [
    SCRIPT, 'open-pr', '--head', 'ops-223-github-ship-script',
    '--title', 'Script the GitHub ship workflow', '--body', 'What changed.',
    '--issue', '223', '--dry-run',
  ], { env, timeout: 30_000 });
  const help = await execFileAsync(process.execPath, [SCRIPT, '--help'], { env, timeout: 30_000 });
  // ASSERT — exit 0, the planned POST is printed, help lists the commands.
  assert.match(dryRun.stdout, /\[dry-run\] POST \/repos\/forzabarca88\/emerald-rogue-docs\/pulls/);
  assert.match(dryRun.stdout, /Closes #223/);
  assert.match(dryRun.stdout, /Would have opened PR/);
  assert.ok(!dryRun.stdout.split('\n').some((line) => line.startsWith('Opened PR')));
  assert.match(help.stdout, /Usage: github-workflow/);
  assert.match(help.stdout, /sync-main/);
});

test('branch validation rejects option-like, colon, dot-dot, .lock and empty branches without touching transports', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: {} }));
  const { run, calls: gitCalls } = fakeRun('');
  const client = makeClient({ fetch: fetchImpl, run });
  const validSha = '0123456789abcdef0123456789abcdef01234567';

  // ACT + ASSERT — every malformed branch is a usage error at each entry point.
  for (const bad of ['-evil', ':evil', '..', 'a..b', 'foo.lock', '']) {
    await assert.rejects(client.push(bad), (err) => err instanceof UsageError, `push(${JSON.stringify(bad)}) must be rejected`);
    await assert.rejects(client.createBranch(bad, validSha), (err) => err instanceof UsageError, `createBranch(${JSON.stringify(bad)}) must be rejected`);
    await assert.rejects(client.deleteBranch(bad), (err) => err instanceof UsageError, `deleteBranch(${JSON.stringify(bad)}) must be rejected`);
  }
  await assert.rejects(
    client.openPr({ head: '-evil', title: 't', body: 'x' }),
    (err) => err instanceof UsageError,
  );
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);

  // ARRANGE — a well-formed nested branch.
  // ACT — push it.
  await client.push('security/hardening-batch');
  // ASSERT — the git argv carries the branch verbatim.
  assert.deepEqual(gitCalls, [['git', 'push', 'origin', 'security/hardening-batch']]);
});

test('push and ship reject the main branch before any transport or git call', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: { number: 1, head: { sha: '0123456789abcdef0123456789abcdef01234567' } } }));
  const { run, calls: gitCalls } = fakeRun('');
  const client = makeClient({ fetch: fetchImpl, run });

  // ACT + ASSERT — main is rejected for push and for ship.
  await assert.rejects(client.push('main'), (err) => err instanceof UsageError && /main/.test(err.message));
  await assert.rejects(
    client.ship({ branch: 'main', title: 't', body: 'x' }),
    (err) => err instanceof UsageError && /main/.test(err.message),
  );
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);
});

test('push, ship and deleteBranch reject every spelling that resolves to main or HEAD', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: { number: 1, head: { sha: '0123456789abcdef0123456789abcdef01234567' } } }));
  const { run, calls: gitCalls } = fakeRun('');
  const client = makeClient({ fetch: fetchImpl, run });

  // ACT + ASSERT — force-push `+`, full-ref and remote-tracking spellings
  // of main, plus HEAD, are rejected before any transport or git call.
  for (const spelling of ['+main', 'refs/heads/main', 'HEAD', 'origin/main', '+refs/heads/main', 'refs/heads/origin/main']) {
    await assert.rejects(client.push(spelling), (err) => err instanceof UsageError, `push(${JSON.stringify(spelling)}) must be rejected`);
    await assert.rejects(
      client.ship({ branch: spelling, title: 't', body: 'x' }),
      (err) => err instanceof UsageError,
      `ship(${JSON.stringify(spelling)}) must be rejected`,
    );
    await assert.rejects(client.deleteBranch(spelling), (err) => err instanceof UsageError, `deleteBranch(${JSON.stringify(spelling)}) must be rejected`);
  }
  await assert.rejects(client.deleteBranch('main'), (err) => err instanceof UsageError && /main/.test(err.message));
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);

  // ARRANGE — a non-main spelling that merely shares the prefix form.
  // ACT — delete it.
  await client.deleteBranch('feature/main-like');
  // ASSERT — it still reaches the refs endpoint.
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/git/refs/heads/feature%2Fmain-like'));
});

test('SHA validation requires exactly 40 lowercase hex characters where SHAs are consumed', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: {} }));
  const { run, calls: gitCalls } = fakeRun('');
  const client = makeClient({ fetch: fetchImpl, run });

  // ACT + ASSERT — short, uppercase and over-long SHAs are usage errors.
  for (const bad of ['abc123', '0123456789ABCDEF0123456789ABCDEF01234567', '0123456789abcdef0123456789abcdef012345678', '']) {
    await assert.rejects(client.createBranch('ok-branch', bad), (err) => err instanceof UsageError, `createBranch sha ${JSON.stringify(bad)} must be rejected`);
    await assert.rejects(client.waitForCi({ headSha: bad, maxAttempts: 1, intervalMs: 0 }), (err) => err instanceof UsageError, `waitForCi sha ${JSON.stringify(bad)} must be rejected`);
  }
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);

  // ARRANGE — a valid 40-hex head SHA on ship.
  // ACT + ASSERT — a malformed explicit --head-sha is rejected before pushing.
  await assert.rejects(
    client.ship({ branch: 'ok-branch', title: 't', body: 'x', headSha: 'abc123' }),
    (err) => err instanceof UsageError,
  );
  assert.equal(calls.length, 0);
  assert.equal(gitCalls.length, 0);
});

test('mergePr requires a positive integer PR number', async () => {
  // ARRANGE — a recording transport that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: { merged: true } }));
  const client = makeClient({ fetch: fetchImpl });

  // ACT + ASSERT — zero, negative, fractional and string numbers are usage errors.
  for (const bad of [0, -1, 1.5, '7', Number.NaN]) {
    await assert.rejects(client.mergePr(bad), (err) => err instanceof UsageError, `mergePr(${String(bad)}) must be rejected`);
  }
  assert.equal(calls.length, 0);

  // ARRANGE — a real PR number.
  // ACT — merge it.
  const result = await client.mergePr(7);
  // ASSERT — it reaches the REST endpoint.
  assert.equal(result.merged, true);
  assert.ok(calls[0].url.endsWith('/pulls/7/merge'));
});

test('--owner and --repo are validated before any transport runs', async () => {
  // ARRANGE — recording transports that must stay untouched for bad values.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: {} }));
  const deps = {
    fetch: fetchImpl,
    run: fakeRun('').run,
    env: {},
    log: () => {},
    err: () => {},
    sleep: () => Promise.resolve(),
  };

  // ACT — a leading-dash owner, a traversal repo and a whitespace owner.
  const badOwner = await main(['--dry-run', 'open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--owner', '-evil'], deps);
  const badRepo = await main(['--dry-run', 'open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--repo', '../escape'], deps);
  const spacedOwner = await main(['--dry-run', 'open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--owner', 'bad owner'], deps);
  // ASSERT — all usage errors, nothing executed.
  assert.equal(badOwner, 2);
  assert.equal(badRepo, 2);
  assert.equal(spacedOwner, 2);
  assert.equal(calls.length, 0);

  // ARRANGE — valid owner/repo values.
  const logs = [];
  // ACT — a dry-run open-pr against them.
  const ok = await main(
    ['--dry-run', 'open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--owner', 'octocat', '--repo', 'hello-world'],
    { ...deps, log: (line) => logs.push(String(line)) },
  );
  // ASSERT — exit 0 and the planned call targets the validated owner/repo.
  assert.equal(ok, 0);
  assert.ok(logs.some((line) => line.includes('/repos/octocat/hello-world/pulls')), 'planned call must target the validated owner/repo:\n' + logs.join('\n'));
});

test('request retries transient 5xx and network failures, never 4xx', async () => {
  // ARRANGE — 503 twice, then success; a network throw twice, then success;
  // and a 404 that must surface immediately.
  let attempts = 0;
  const flaky = fakeFetch(() => {
    attempts += 1;
    return attempts < 3 ? { status: 503, body: { message: 'unavailable' } } : { body: { ok: true } };
  });
  const client = makeClient({ fetch: flaky.fetchImpl });
  // ACT — one request through the flaky transport.
  const result = await client.request({ method: 'GET', path: '/repos/forzabarca88/emerald-rogue-docs' });
  // ASSERT — the retry eventually succeeds, after three wire attempts.
  assert.deepEqual(result, { ok: true });
  assert.equal(flaky.calls.length, 3);

  let netAttempts = 0;
  const netFlaky = fakeFetch(() => {
    netAttempts += 1;
    if (netAttempts < 3) throw new Error('socket hang up');
    return { body: { ok: true } };
  });
  const netClient = makeClient({ fetch: netFlaky.fetchImpl });
  const netResult = await netClient.request({ method: 'GET', path: '/repos/forzabarca88/emerald-rogue-docs' });
  assert.deepEqual(netResult, { ok: true });
  assert.equal(netFlaky.calls.length, 3);

  const notFound = fakeFetch(() => ({ status: 404, body: { message: 'Not Found' } }));
  const notFoundClient = makeClient({ fetch: notFound.fetchImpl });
  await assert.rejects(
    notFoundClient.request({ method: 'GET', path: '/repos/forzabarca88/emerald-rogue-docs/nope' }),
    (err) => err instanceof GithubApiError && err.status === 404,
  );
  assert.equal(notFound.calls.length, 1, 'a 4xx must not be retried');
});

test('waitForCi keeps polling through transient 5xx/network failures until green', async () => {
  // ARRANGE — request retries disabled so the poll loop itself must
  // absorb the transient failures: 500, then a network throw, then green.
  const sha = '0123456789abcdef0123456789abcdef01234567';
  let poll = 0;
  const { fetchImpl, calls } = fakeFetch(() => {
    poll += 1;
    if (poll === 1) return { status: 500, body: { message: 'boom' } };
    if (poll === 2) throw new Error('connection reset');
    return { body: { workflow_runs: [{ id: 9, status: 'completed', conclusion: 'success' }] } };
  });
  const client = makeClient({ fetch: fetchImpl, config: { requestRetries: 0 } });
  // ACT — wait for CI.
  const result = await client.waitForCi({ headSha: sha, maxAttempts: 5, intervalMs: 0 });
  // ASSERT — green on the third poll instead of aborting on the first error.
  assert.equal(result.green, true);
  assert.equal(result.attempts, 3);
  assert.equal(calls.length, 3);
});

test('ship requires pr.head.sha and never falls back to local HEAD', async () => {
  // ARRANGE — openPr returns a PR with no head.sha at all; the local
  // rev-parse transport would happily supply one, which must not happen.
  const { fetchImpl, calls } = fakeFetch((call) => {
    if (call.method === 'POST' && call.url.endsWith('/pulls')) return { body: { number: 42 } };
    throw new Error(`unexpected call: ${call.method} ${call.url}`);
  });
  const { run, calls: gitCalls } = fakeRun('0123456789abcdef0123456789abcdef01234567\n');
  const client = makeClient({ fetch: fetchImpl, run });
  // ACT + ASSERT — ship refuses without a PR head SHA, before any CI poll.
  await assert.rejects(
    client.ship({ branch: 'fix/no-head-sha', title: 't', body: 'x' }),
    (err) => err instanceof UsageError && /pr\.head\.sha/.test(err.message),
  );
  assert.deepEqual(gitCalls, [['git', 'push', 'origin', 'fix/no-head-sha']], 'local HEAD must never be consulted');
  assert.ok(calls.every((call) => !call.url.includes('/actions/runs')));
});

test('unknown flags are usage errors, per-command and global', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: {} }));
  const deps = {
    fetch: fetchImpl,
    run: fakeRun('').run,
    env: { GH_TOKEN: 'test-token' },
    log: () => {},
    err: () => {},
    sleep: () => Promise.resolve(),
  };
  const sha = '0123456789abcdef0123456789abcdef01234567';
  // ACT — a wholly unknown flag, a flag valid for another command, and
  // an unknown flag on wait-ci.
  const bogus = await main(['open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--bogus', 'y'], deps);
  const wrongCommand = await main(['push', 'b', '--sha', sha], deps);
  const ciBogus = await main(['wait-ci', '--head-sha', sha, '--bogus'], deps);
  const bareBogus = await main(['--bogus'], deps);
  // ASSERT — all exit 2, nothing executed.
  assert.equal(bogus, 2);
  assert.equal(wrongCommand, 2);
  assert.equal(ciBogus, 2);
  assert.equal(bareBogus, 2);
  assert.equal(calls.length, 0);
});

test('intFlag rejects malformed numbers like 60abc', async () => {
  // ARRANGE — recording transports that must stay untouched.
  const { fetchImpl, calls } = fakeFetch(() => ({ body: {} }));
  const deps = {
    fetch: fetchImpl,
    run: fakeRun('').run,
    env: { GH_TOKEN: 'test-token' },
    log: () => {},
    err: () => {},
    sleep: () => Promise.resolve(),
  };
  const sha = '0123456789abcdef0123456789abcdef01234567';
  // ACT — trailing junk, a decimal, a junky issue and a junky timeout.
  assert.equal(await main(['wait-ci', '--head-sha', sha, '--max-attempts', '60abc'], deps), 2);
  assert.equal(await main(['wait-ci', '--head-sha', sha, '--poll-interval-ms', '1.5'], deps), 2);
  assert.equal(await main(['open-pr', '--head', 'b', '--title', 't', '--body', 'x', '--issue', '223x'], deps), 2);
  assert.equal(await main(['--request-timeout-ms', '30s', 'wait-ci', '--head-sha', sha], deps), 2);
  assert.equal(await main(['merge', '60abc'], deps), 2);
  assert.equal(calls.length, 0);
  // ASSERT — a well-formed integer still works in dry-run mode.
  assert.equal(await main(['--dry-run', 'wait-ci', '--head-sha', sha, '--max-attempts', '60'], deps), 0);
});

test('dry-run ship previews a plausible PR number and the forced GraphQL fallback', async () => {
  // ARRANGE — a dry-run client whose transports must never run.
  const logs = [];
  const client = createClient({
    fetch: async () => { throw new Error('fetch must not run in dry-run'); },
    run: async () => { throw new Error('git must not run in dry-run'); },
    env: {},
    log: (line) => logs.push(String(line)),
    dryRun: true,
  });
  // ACT — ship the whole loop in dry-run.
  const shipped = await client.ship({ branch: 'fix/dry-run', title: 't', body: 'x' });
  // ASSERT — the synthetic PR is #1, not #0, and the merge is previewed.
  assert.equal(shipped.pr.number, 1);
  assert.ok(logs.some((line) => line.includes('Would have merged PR #1 via REST')), logs.join('\n'));
  assert.ok(!logs.some((line) => line.includes('PR #0')), logs.join('\n'));

  // ARRANGE — a dry-run client that forces the 404 -> GraphQL path.
  const gqlLogs = [];
  const gqlClient = createClient({
    fetch: async () => { throw new Error('fetch must not run in dry-run'); },
    run: async () => { throw new Error('git must not run in dry-run'); },
    env: {},
    log: (line) => gqlLogs.push(String(line)),
    dryRun: true,
    forceGraphqlMerge: true,
  });
  // ACT — merge in forced-GraphQL dry-run mode.
  const merged = await gqlClient.mergePr(1);
  // ASSERT — the fallback is previewed end to end, with no real calls.
  assert.equal(merged.merged, true);
  assert.ok(gqlLogs.some((line) => /returned 404; falling back to the GraphQL/.test(line)), gqlLogs.join('\n'));
  assert.ok(gqlLogs.some((line) => line.includes('[dry-run] GET') && line.includes('/pulls/1')), gqlLogs.join('\n'));
  assert.ok(gqlLogs.some((line) => line.includes('[dry-run] POST /graphql')), gqlLogs.join('\n'));
  assert.ok(gqlLogs.some((line) => line.includes('Would have merged PR #1 via GraphQL')), gqlLogs.join('\n'));

  // ARRANGE — the CLI flag that forces the fallback needs dry-run mode.
  const cliDeps = {
    fetch: async () => { throw new Error('fetch must not run'); },
    run: async () => { throw new Error('git must not run'); },
    env: {},
    log: () => {},
    err: () => {},
    sleep: () => Promise.resolve(),
  };
  assert.equal(await main(['merge', '1', '--force-graphql-merge'], cliDeps), 2);
  assert.equal(await main(['--dry-run', 'merge', '1', '--force-graphql-merge'], cliDeps), 0);
});

test('ship post-merge failures say the merge completed and which follow-up failed', async () => {
  // ARRANGE — a ship that merges cleanly, then fails on branch deletion.
  const sha = '0123456789abcdef0123456789abcdef01234567';
  const failingDelete = fakeFetch((call) => {
    if (call.method === 'POST' && call.url.endsWith('/pulls')) return { body: { number: 42, head: { sha } } };
    if (call.method === 'GET' && call.url.includes('/actions/runs')) return { body: { workflow_runs: [{ id: 1, status: 'completed', conclusion: 'success' }] } };
    if (call.method === 'PUT' && call.url.includes('/merge')) return { body: { merged: true, sha } };
    if (call.method === 'DELETE') return { status: 403, body: { message: 'Forbidden' } };
    throw new Error(`unexpected call: ${call.method} ${call.url}`);
  });
  const { run, calls: gitCalls } = fakeRun('');
  const client = makeClient({ fetch: failingDelete.fetchImpl, run });
  // ACT + ASSERT — the error is a post-merge error, not a merge failure.
  await assert.rejects(
    client.ship({ branch: 'fix/post-merge', title: 't', body: 'x' }),
    (err) => /merged/i.test(err.message) && /deleteBranch/.test(err.message),
  );
  assert.deepEqual(gitCalls, [['git', 'push', 'origin', 'fix/post-merge']], 'syncMain must not run after a failed deleteBranch');

  // ARRANGE — deletion succeeds, but syncing main fails.
  const okApi = fakeFetch((call) => {
    if (call.method === 'POST' && call.url.endsWith('/pulls')) return { body: { number: 43, head: { sha } } };
    if (call.method === 'GET' && call.url.includes('/actions/runs')) return { body: { workflow_runs: [{ id: 1, status: 'completed', conclusion: 'success' }] } };
    if (call.method === 'PUT' && call.url.includes('/merge')) return { body: { merged: true, sha } };
    if (call.method === 'DELETE') return { body: {} };
    throw new Error(`unexpected call: ${call.method} ${call.url}`);
  });
  const syncGitCalls = [];
  const syncRun = async (argv) => {
    syncGitCalls.push(argv);
    if (argv[1] === 'checkout') throw new Error('git checkout main failed');
    return { stdout: '', stderr: '' };
  };
  const syncClient = makeClient({ fetch: okApi.fetchImpl, run: syncRun });
  await assert.rejects(
    syncClient.ship({ branch: 'fix/post-merge-2', title: 't', body: 'x' }),
    (err) => /merged/i.test(err.message) && /syncMain/.test(err.message),
  );
});
