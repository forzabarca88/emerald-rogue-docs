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
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkClaim, checkUnattached, formatGitError, parseSource, validateBaseline } from '../scripts/verify/citations.mjs';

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

test('checkClaim fails for a concrete file missing on vanilla (EX-only cite)', () => {
  // ARRANGE — a files stub whose vanilla side is missing the file but
  // whose expansion side has it: the @origin/expansion unit alone would
  // pass, so only the claim check can catch the missing vanilla file.
  const files = {
    vanillaInfo: () => ({ exists: false, lineCount: 0, sha: null }),
    expansionInfo: () => ({ exists: true, lineCount: 10, sha: 'expansion-sha' }),
    expandGlob: () => [],
  };
  const record = { file: 'adventure.json', label: 'test-record' };
  // ACT
  const failures = checkClaim(record, { file: 'src/missing.c', isGlob: false, word: 'identical' }, files);
  // ASSERT — the claim fails, naming the file and the vanilla side.
  assert.equal(failures.length, 1, JSON.stringify(failures));
  assert.match(failures[0], /src\/missing\.c/);
  assert.match(failures[0], /missing on vanilla/);
});

test('checkClaim still fails when vanilla exists but expansion differs', () => {
  // ARRANGE — both sides exist, blob SHAs differ.
  const files = {
    vanillaInfo: () => ({ exists: true, lineCount: 10, sha: 'vanilla-sha' }),
    expansionInfo: () => ({ exists: true, lineCount: 10, sha: 'other-sha' }),
    expandGlob: () => [],
  };
  // ACT + ASSERT
  const failures = checkClaim({ file: 'adventure.json', label: 'test' }, { file: 'src/foo.c', isGlob: false, word: 'identical' }, files);
  assert.equal(failures.length, 1);
  assert.match(failures[0], /differs between the branches/);
});

test('unattached citations are detailed per record and fail only when the record otherwise has units', () => {
  // ARRANGE — a claim on @vanilla (claims attach only on origin/expansion)
  // after a real unit, and a bare continuation with nothing to attach to.
  const withUnits = parseSource('src/foo.c @vanilla L1 (identical @vanilla)');
  const bare = parseSource('(site data) / @origin/expansion L1');
  // ACT / ASSERT — the parse records what was unattached, per match.
  assert.equal(withUnits.units.length, 1);
  assert.equal(withUnits.unattached, 1);
  assert.equal(withUnits.unattachedDetails.length, 1);
  assert.equal(withUnits.unattachedDetails[0].token, 'identical');
  assert.equal(withUnits.unattachedDetails[0].ref, 'vanilla');
  assert.equal(bare.units.length, 0);
  assert.equal(bare.unattached, 1);
  // A record with units plus an unattached citation fails; a record with
  // no units at all (zero-citation, e.g. a method cite) is only listed.
  const record = { file: 'versions.json', label: 'affection' };
  assert.equal(checkUnattached(record, withUnits).length, 1);
  assert.match(checkUnattached(record, withUnits)[0], /unattached/);
  assert.deepEqual(checkUnattached(record, bare), []);
});

test('validateBaseline requires non-empty string version fields for both branches', () => {
  // ARRANGE — the committed baseline, then poisoned variants of it.
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const good = JSON.parse(readFileSync(path.join(root, 'scripts', 'verify', 'baseline.json'), 'utf8'));
  // ACT + ASSERT — the real baseline passes.
  assert.doesNotThrow(() => validateBaseline(good));
  // Poisoned versions fail, naming the branch field.
  assert.throws(() => validateBaseline({ ...good, vanilla: { ...good.vanilla, version: '' } }), /vanilla\.version/);
  assert.throws(() => validateBaseline({ ...good, expansion: { ...good.expansion, version: 42 } }), /expansion\.version/);
  assert.throws(() => validateBaseline({ vanilla: good.vanilla }), /expansion/);
  // The SHA gate from loadBaseline is preserved in the shared validator.
  assert.throws(() => validateBaseline({ ...good, vanilla: { sha: 'short', version: 'v2.2.1a' } }), /vanilla\.sha/);
});

test('formatGitError includes exit status and the first stderr line', () => {
  // ARRANGE — a git failure carrying status and multi-line stderr.
  const err = new Error('Command failed: git -C repo status');
  err.status = 128;
  err.stderr = 'fatal: not a git repository (or any of the parent directories)\nsecond line\n';
  // ACT
  const formatted = formatGitError(['status'], err);
  // ASSERT — status and first stderr line surface; later lines do not.
  assert.match(formatted, /exit status 128/);
  assert.match(formatted, /fatal: not a git repository/);
  assert.ok(!formatted.includes('second line'), formatted);
});

test('star-glob and plus/tilde filenames parse as whole tokens', () => {
  // ARRANGE + ACT — a `*` glob citation and literal `+`/`~` filenames.
  const glob = parseSource('src/data/rogue/trainers/*.json @vanilla (CLASS_RIVAL entries)');
  const plus = parseSource('src/foo+bar.c @vanilla L1');
  const tilde = parseSource('src/foo~1.c @vanilla L1');
  // ASSERT — tokens are not truncated at `*`, `+` or `~`; `*` is a glob.
  assert.equal(glob.units.length, 1);
  assert.equal(glob.units[0].file, 'src/data/rogue/trainers/*.json');
  assert.equal(glob.units[0].isGlob, true);
  assert.equal(plus.units[0].file, 'src/foo+bar.c');
  assert.equal(plus.units[0].isGlob, false);
  assert.equal(tilde.units[0].file, 'src/foo~1.c');
});
