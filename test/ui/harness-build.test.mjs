/**
 * The harness build contract (issue #304), end results only:
 * startServer() must rebuild unconditionally — a dist/index.html left
 * over from an earlier build must never be served when site/ or data/
 * has since changed. The proof uses the dependency-injection seams
 * (buildSite's spawnSyncImpl, startServer's build) so the assertions
 * target the invocation, not a race against the real build.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, startServer } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('buildSite invokes the build even when dist/index.html already exists', () => {
  // ARRANGE — a temp dist/ that already looks built, and a fake builder
  // that records the invocation instead of running the real build
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'emerald-rogue-build-'));
  try {
    const targetDist = path.join(tmp, 'dist');
    mkdirSync(targetDist, { recursive: true });
    writeFileSync(path.join(targetDist, 'index.html'), 'stale');
    let calls = 0;
    const spawnSyncImpl = () => {
      calls += 1;
      return { status: 0, stdout: '', stderr: '' };
    };

    // ACT
    buildSite({ cwd: tmp, distDir: targetDist, spawnSyncImpl });

    // ASSERT — the builder ran despite the pre-existing index.html
    assert.equal(calls, 1, 'buildSite must run the build unconditionally (no early return on an existing dist/index.html)');
    assert.ok(existsSync(path.join(targetDist, 'index.html')), 'dist/index.html is present after the build');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('startServer invokes the build even when dist/index.html exists, then serves', async () => {
  // ARRANGE — the real dist/ exists (the repo ships a built one in
  // this environment, and any prior suite build leaves one too)
  assert.ok(existsSync(path.join(root, 'dist', 'index.html')), 'fixture: dist/index.html exists before startServer()');
  let calls = 0;

  // ACT — a spy build (the real one is not needed: the assertion is the
  // unconditional invocation; the server below serves the existing dist/)
  const server = await startServer({
    build: () => {
      calls += 1;
    },
  });
  try {
    // ASSERT
    assert.equal(calls, 1, 'startServer must build unconditionally, even with a dist/ already in place');
    const res = await fetch(`${server.url}/index.html`);
    assert.equal(res.status, 200, 'startServer serves dist/index.html after building');
    assert.ok((await res.text()).trimEnd().endsWith('</html>'), 'the served index.html is a complete document');
  } finally {
    await server.close();
  }
});
