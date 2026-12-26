/**
 * Containment tests for test/helpers/static-server.mjs (audit TEST-01):
 * the server's traversal guards had no coverage. Raw node:http requests
 * (never fetch, which normalises `..` client-side) against a temp root
 * holding a served `dist/` and a sibling `dist2/secret` sentinel: no
 * traversal form may ever serve the sentinel. Plain `..` and `%2e`
 * dot segments are collapsed by the WHATWG URL parser before the
 * filesystem check, so those land as missing files inside the served
 * root (404); the encoded-slash form reaches the containment check
 * itself (403), and malformed percent-encoding is a 400.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStaticServer } from './helpers/static-server.mjs';

const SENTINEL = 'SENTINEL-SECRET-DO-NOT-SERVE';

const base = mkdtempSync(path.join(os.tmpdir(), 'static-server-containment-'));
const distDir = path.join(base, 'dist');
mkdirSync(distDir, { recursive: true });
mkdirSync(path.join(base, 'dist2'), { recursive: true });
writeFileSync(path.join(distDir, 'index.html'), 'DIST-INDEX');
writeFileSync(path.join(base, 'dist2', 'secret'), SENTINEL);

const server = createStaticServer(distDir);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(base, { recursive: true, force: true });
});

/** One raw GET with the path sent verbatim (no client-side normalisation). */
function rawGet(requestPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: requestPath, method: 'GET' }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('the served root itself still serves its index', async () => {
  // ARRANGE + ACT — a plain in-root request
  const { status, body } = await rawGet('/index.html');

  // ASSERT — the normal path is unaffected by the containment guards
  assert.equal(status, 200);
  assert.equal(body, 'DIST-INDEX');
});

test('dot-segment traversal never serves the sibling dist2 sentinel', async () => {
  // ARRANGE — the traversal forms that name the sibling dist2/secret
  const variants = ['/../dist2/secret', '/%2e%2e/dist2/secret', '/%2e%2e/%2e%2e/dist2/secret', '/dist2/secret'];

  // ACT + ASSERT — each is refused (403 containment or 404 after URL
  // dot-segment collapsing) and the sentinel body never comes back
  for (const variant of variants) {
    const { status, body } = await rawGet(variant);
    assert.ok([403, 404].includes(status), `${variant} returned ${status}, expected 403 or 404`);
    assert.notEqual(body, SENTINEL, `${variant} served the sentinel`);
  }
});

test('encoded-slash traversal is refused by the containment check (403)', async () => {
  // ARRANGE — `..%2f` decodes only after URL parsing, so the filesystem
  // path genuinely escapes the served root
  // ACT
  const { status, body } = await rawGet('/..%2fdist2%2fsecret');

  // ASSERT — 403 and never the sentinel
  assert.equal(status, 403);
  assert.notEqual(body, SENTINEL);
});

test('malformed percent-encoding is a 400', async () => {
  // ARRANGE + ACT — two undecodable request paths
  const bare = await rawGet('/%');
  const badHex = await rawGet('/%zz');

  // ASSERT — both are rejected as bad requests, never served
  assert.equal(bare.status, 400);
  assert.equal(badHex.status, 400);
  assert.notEqual(bare.body, SENTINEL);
  assert.notEqual(badHex.body, SENTINEL);
});
