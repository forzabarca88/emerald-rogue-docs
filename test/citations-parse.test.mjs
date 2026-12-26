/**
 * Unit tests for the citation verifier's parser (audit DEV-02):
 * scripts/verify/citations.mjs must reject citation tokens that are
 * absolute paths or contain `..` segments (they would read outside the
 * game repo via the vanilla working-tree lookup), while keeping the
 * normal relative-path and bare-`/` continuation grammar intact.
 * node --test, zero deps, no mocks — parseSource is imported directly.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSource } from '../scripts/verify/citations.mjs';

test('citation tokens with .. segments or absolute paths are rejected, not units', () => {
  // ARRANGE + ACT — three escaping token shapes
  const parent = parseSource('../secret.c @vanilla L1');
  const inner = parseSource('src/a/../b.c @vanilla L1');
  const absolute = parseSource('/abs/path.c @vanilla L1');

  // ASSERT — none becomes a unit that could be read from the working tree
  for (const parsed of [parent, inner, absolute]) {
    assert.equal(parsed.units.length, 0, 'escaping token must not become a unit: ' + JSON.stringify(parsed));
    assert.equal(parsed.invalid.length, 1, 'escaping token must be reported invalid: ' + JSON.stringify(parsed));
  }
});

test('normal relative citations and bare-slash continuations still parse', () => {
  // ARRANGE + ACT — a concrete citation followed by a continuation
  const parsed = parseSource('src/foo.c @vanilla L1-2; / @origin/expansion L3');

  // ASSERT — the path unit and the continuation both survive, nothing invalid
  assert.equal(parsed.invalid.length, 0);
  assert.equal(parsed.units.length, 2);
  assert.equal(parsed.units[0].file, 'src/foo.c');
  assert.equal(parsed.units[0].ref, 'vanilla');
  assert.deepEqual(parsed.units[0].lineRefs.map((r) => [r.a, r.b]), [[1, 2]]);
  assert.equal(parsed.units[1].file, 'src/foo.c');
  assert.equal(parsed.units[1].ref, 'origin/expansion');
  assert.equal(parsed.units[1].continued, true);
});

test('a filename containing dot-dot as part of a segment is not rejected', () => {
  // ARRANGE + ACT — `a..b.c` has no `..` path segment
  const parsed = parseSource('src/a..b.c @vanilla L1');

  // ASSERT — it parses as a normal unit
  assert.equal(parsed.invalid.length, 0);
  assert.equal(parsed.units.length, 1);
  assert.equal(parsed.units[0].file, 'src/a..b.c');
});
