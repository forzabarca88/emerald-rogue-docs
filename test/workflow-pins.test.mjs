/**
 * Guard for the GitHub Actions hardening (audit CI-02): every action
 * in .github/workflows/pages.yml is pinned to a full commit SHA with a
 * `# vX.Y.Z` comment (no mutable `@vN` tags), the workflow defaults to
 * `permissions: contents: read`, the deploy job keeps its scoped
 * `pages: write` + `id-token: write`, and Dependabot watches the
 * github-actions ecosystem weekly. Plain file reads, no YAML parser
 * (zero deps).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflow = readFileSync(path.join(root, '.github', 'workflows', 'pages.yml'), 'utf8');

test('every action use is pinned to a full commit SHA with a version comment', () => {
  // ARRANGE — all `uses:` lines in the workflow
  const uses = workflow.split('\n').filter((line) => line.includes('uses:'));

  // ACT + ASSERT — each is `@<40 hex> # vX.Y.Z`, never a mutable major tag
  assert.ok(uses.length >= 10, 'expected the workflow to use actions: ' + uses.join(' | '));
  for (const line of uses) {
    assert.match(
      line,
      /uses:\s*[\w.-]+\/[\w.-]+@[0-9a-f]{40}\s+#\s*v\d+\.\d+\.\d+/,
      'action not SHA-pinned: ' + line,
    );
    assert.ok(!/@v\d+\s*$/.test(line.trim()), 'mutable major-version tag: ' + line);
  }
});

test('workflow-level permissions are read-only and the deploy job keeps its scoped grants', () => {
  // ARRANGE — the top-level (pre-`jobs:`) block and the deploy job block
  const topLevel = workflow.slice(0, workflow.indexOf('\njobs:'));
  const deployJob = workflow.slice(workflow.indexOf('\n  deploy:'));

  // ACT + ASSERT — default read-only at workflow level; deploy overrides only itself
  assert.match(topLevel, /^permissions:\n  contents: read$/m, 'workflow-level permissions: contents: read missing');
  assert.match(deployJob, /^    permissions:\n      pages: write\n      id-token: write$/m, 'deploy job permissions changed');
});

/** Text of one job block (from its `  <name>:` line to the next job). */
function jobBlock(name) {
  const start = workflow.indexOf(`\n  ${name}:`);
  assert.ok(start >= 0, `job ${name} not found`);
  const rest = workflow.slice(start + 1);
  const next = rest.slice(2).search(/^  [a-z][a-z-]*:$/m);
  return next < 0 ? rest : rest.slice(0, next + 2);
}

test('build and deploy are main-only (issue #336); test/ui/verify run on PRs too', () => {
  // ARRANGE — the five job blocks
  // ACT + ASSERT — build/deploy keep the PR exclusion and add the main
  // ref guard, so a workflow_dispatch from another ref cannot build or
  // deploy unmerged code; the validation jobs carry no `if:` gate at all.
  for (const name of ['build', 'deploy']) {
    const block = jobBlock(name);
    assert.match(block, /^    if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'$/m, `${name} must be gated on main only`);
  }
  for (const name of ['test', 'ui', 'verify']) {
    assert.doesNotMatch(jobBlock(name), /^    if:/m, `${name} must run on pull requests too`);
  }
  assert.match(jobBlock('deploy'), /needs: \[build, test, ui, verify\]/);
});

test('verify asserts the baseline SHAs and fetches commit-pinned SHAs from every data/*.json source field (issue #337)', () => {
  // ARRANGE — the verify job block
  const verify = jobBlock('verify');
  // ACT + ASSERT — the clone is asserted against both baseline SHAs,
  // and the fetch step scans all data/*.json `source` fields (not just
  // site.json releases), deduped and by SHA only.
  assert.match(verify, /rev-parse HEAD\)" != "\$VANILLA_SHA/);
  assert.match(verify, /rev-parse origin\/expansion\)" != "\$EXPANSION_SHA/);
  assert.match(verify, /readdirSync\("data"\)/);
  assert.match(verify, /typeof node\.source === "string"/);
  assert.ok(verify.includes('matchAll(/@[0-9a-f]{40}(?![0-9a-f])/g)'), 'fetch step must use the exactly-40 lookahead regex');
  assert.match(verify, /git -C references\/pokeemerald-rogue fetch --depth 1 origin "\$sha"/);
});

test('every job has a timeout and the ui job caches Playwright keyed by its pinned version (issue #346)', () => {
  // ARRANGE — the five job blocks
  // ACT + ASSERT — timeouts are bounded (10-20 minutes, sized per job)
  // and the ui job restores ~/.cache/ms-playwright via a SHA-pinned
  // actions/cache keyed by playwright@1.61.1.
  const expected = { test: 15, ui: 20, verify: 20, build: 10, deploy: 10 };
  for (const [name, minutes] of Object.entries(expected)) {
    assert.match(jobBlock(name), new RegExp(`^    timeout-minutes: ${minutes}$`, 'm'), `${name} timeout`);
  }
  const ui = jobBlock('ui');
  assert.match(ui, /uses: actions\/cache@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
  assert.match(ui, /path: ~\/\.cache\/ms-playwright/);
  assert.match(ui, /key: playwright@1\.61\.1-/);
});

test('Dependabot watches the github-actions ecosystem weekly', () => {
  // ARRANGE — the dependabot config
  const config = readFileSync(path.join(root, '.github', 'dependabot.yml'), 'utf8');

  // ACT + ASSERT — ecosystem, directory and weekly schedule
  assert.match(config, /package-ecosystem:\s*github-actions/);
  assert.match(config, /directory:\s*\//);
  assert.match(config, /interval:\s*weekly/);
});
