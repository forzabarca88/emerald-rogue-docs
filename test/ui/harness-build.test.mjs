/**
 * The harness build contract (issue #304), end results only:
 * startServer() must rebuild unconditionally — a dist/index.html left
 * over from an earlier build must never be served when site/ or data/
 * has since changed. The proof uses the dependency-injection seams
 * (buildSite's spawnSyncImpl, startServer's build/cwd/distDir/
 * spawnSyncImpl) so the assertions target the invocation, not a race
 * against the real build, and so neither test depends on a pre-existing
 * dist/ in the checkout.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSite, startServer } from './harness.mjs';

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
  // ARRANGE — a fresh temp dist/ that already looks built, so the test
  // is hermetic: it never reads the repo's (gitignored) dist/. A spy
  // build records the invocation and creates nothing, so anything
  // served must come from this pre-created file.
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'emerald-rogue-startserver-'));
  let server;
  try {
    const targetDist = path.join(tmp, 'dist');
    mkdirSync(targetDist, { recursive: true });
    const preExisting = '<!doctype html>\n<html><body>pre-existing</body></html>\n';
    writeFileSync(path.join(targetDist, 'index.html'), preExisting);
    assert.ok(existsSync(path.join(targetDist, 'index.html')), 'fixture: temp dist/index.html exists before startServer()');
    let calls = 0;

    // ACT — point startServer at the temp dist via its DI seams
    server = await startServer({
      cwd: tmp,
      distDir: targetDist,
      spawnSyncImpl: () => ({ status: 0, stdout: '', stderr: '' }),
      build: () => {
        calls += 1;
      },
    });

    // ASSERT (a) the spy ran despite the pre-existing index.html,
    // and (b) the server still starts and serves that file.
    assert.equal(calls, 1, 'startServer must build unconditionally, even with a dist/ already in place');
    const res = await fetch(`${server.url}/index.html`);
    assert.equal(res.status, 200, 'startServer serves dist/index.html after building');
    assert.equal(await res.text(), preExisting, 'the served index.html is the pre-existing temp file (the spy built nothing)');
  } finally {
    if (server) await server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
