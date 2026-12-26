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

test('Dependabot watches the github-actions ecosystem weekly', () => {
  // ARRANGE — the dependabot config
  const config = readFileSync(path.join(root, '.github', 'dependabot.yml'), 'utf8');

  // ACT + ASSERT — ecosystem, directory and weekly schedule
  assert.match(config, /package-ecosystem:\s*github-actions/);
  assert.match(config, /directory:\s*\//);
  assert.match(config, /interval:\s*weekly/);
});
