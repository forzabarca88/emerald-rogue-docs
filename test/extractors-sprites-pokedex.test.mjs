/**
 * Extractor hardening batch (issues #275-#295): unit tests for the
 * shared extract modules and the pokedex string helper, plus
 * repo-gated end-result tests for formRosterDomain against the EX
 * ground truth. Plain imports, no mocks: the stub `pp` in the
 * parseEvoTuples tests is a one-method token->value lookup over the
 * exact tokens under test, and the repo-gated tests feed real game
 * headers with a single mutation.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expandBody, formRosterDomain, stripComments } from '../scripts/extract/sprite-forms.mjs';
import { buildEvoDisplayList, parseEvoTuples } from '../scripts/extract/evolutions.mjs';
import { applyMegaAvailabilityToDomain } from '../scripts/extract/mega-availability.mjs';
import { unescapeC } from '../scripts/extract/pokedex.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.join(root, 'references', 'pokeemerald-rogue');

/** Minimal pp for parseEvoTuples: evalExpr maps the exact tokens used. */
function stubPp(values) {
  return { evalExpr: (expr, where) => {
    if (!values.has(expr)) throw new Error(`${where}: stub pp has no value for ${expr}`);
    return values.get(expr);
  } };
}

test('stripComments throws on an unterminated block comment', () => {
  // ARRANGE
  const text = 'a /* never closed\nb';

  // ACT + ASSERT
  assert.throws(() => stripComments(text), /unterminated block comment/);
  // control: a terminated block comment and a line comment are blanked
  assert.equal(stripComments('a /* ok */ b // x\nc'), 'a         b     c');
});

test('expandBody throws when macro expansion does not converge in 64 rounds', () => {
  // ARRANGE — an object-like macro that expands to itself
  const macros = new Map([['SELF', { params: [], body: 'SELF' }]]);

  // ACT + ASSERT
  assert.throws(() => expandBody('SELF', macros), /did not converge|64 rounds/);
});

test('expandBody converges on a normal function-like macro (control)', () => {
  // ARRANGE
  const macros = new Map([['WRAP', { params: ['x'], body: '{ .v = (x) }' }]]);

  // ACT
  const out = expandBody('WRAP(42)', macros);

  // ASSERT
  assert.equal(out, '{ .v = (42) }');
});

test('parseEvoTuples requires exactly 3 fields per entry', () => {
  // ARRANGE
  const pp = stubPp(new Map([['EVO_LEVEL', 4], ['16', 16], ['SPECIES_X', 99]]));

  // ACT + ASSERT — a 4-field entry fails instead of silently dropping the extra field
  assert.throws(
    () => parseEvoTuples(pp, ['{EVO_LEVEL, 16, SPECIES_X, EXTRA}'], 'test', 0xffff),
    /expected exactly 3 evolution fields/,
  );
});

test('parseEvoTuples fails on a non-terminator entry after the terminator', () => {
  // ARRANGE
  const pp = stubPp(new Map([['EVO_LEVEL', 4], ['16', 16], ['SPECIES_X', 99], ['0xffff', 0xffff], ['0', 0]]));

  // ACT + ASSERT
  assert.throws(
    () => parseEvoTuples(pp, ['{0xffff, 0, 0}', '{EVO_LEVEL, 16, SPECIES_X}'], 'test', 0xffff),
    /after the terminator/,
  );
  // control: a terminator-terminated list parses to the real entries only
  assert.deepEqual(
    parseEvoTuples(pp, ['{EVO_LEVEL, 16, SPECIES_X}', '{0xffff, 0, 0}'], 'test', 0xffff),
    [{ method: 4, param: 16, target: 99 }],
  );
});

test('buildEvoDisplayList drops entries on ctx.evoConsts.EVO_NONE, not a hardcoded sentinel', () => {
  // ARRANGE — EVO_NONE resolved to a non-0xfffe value; other consts unused here
  const ctx = {
    none: -1,
    evoConsts: { EVO_NONE: 999 },
    species: () => -1,
    baseSpecies: () => -1,
    item: () => -1,
    nature: () => -1,
    profileLevelUp: () => null,
  };
  const raw = [
    { method: 999, param: 0, target: 42 },
    { method: 0xfffe, param: 0, target: 43 },
    { method: 4, param: 16, target: 44 },
  ];

  // ACT
  const out = buildEvoDisplayList('ex', ctx, 12345, raw, 'test species');

  // ASSERT — the 999 sentinel is dropped; 0xfffe is not the sentinel here
  assert.deepEqual(out.map((e) => e.target), [43, 44]);
});

test('applyMegaAvailabilityToDomain rebuilds referenced from the final rosters', () => {
  // ARRANGE — a dropped mega sits in the input referenced set and roster;
  // an available mega is a candidate for record b but not in its roster
  const domain = {
    records: ['a', 'b'],
    donorOf: new Map(),
    entryFormTable: new Map([['a', 'sA'], ['b', 'sB']]),
    formTables: new Map([['sA', ['a', 'a_mega']], ['sB', ['b', 'b_mega']]]),
    rosters: new Map([['a', ['a', 'a_mega']], ['b', ['b']]]),
    referenced: new Set(['a', 'a_mega', 'b']),
  };
  const available = new Set(['b_mega']);

  // ACT
  const out = applyMegaAvailabilityToDomain(domain, { available, label: 'test' });

  // ASSERT — a_mega is gone from rosters AND referenced; b_mega was added
  assert.deepEqual(out.rosters.get('a'), ['a']);
  assert.deepEqual(out.rosters.get('b'), ['b', 'b_mega']);
  assert.equal(out.referenced.has('a_mega'), false, 'dropped mega must not linger in referenced');
  assert.equal(out.referenced.has('b_mega'), true);
  assert.deepEqual([...out.referenced].sort(), ['a', 'b', 'b_mega']);
  // input is not mutated
  assert.deepEqual(domain.rosters.get('a'), ['a', 'a_mega']);
  assert.equal(domain.referenced.has('a_mega'), true);
});

test('unescapeC unescapes in a single pass (a literal backslash-n stays literal)', () => {
  // ARRANGE — the source characters: backslash, backslash, n (String.raw)
  // ACT + ASSERT
  assert.equal(unescapeC(String.raw`\\n`), String.raw`\n`, 'escaped backslash + n must not become a newline');
  assert.equal(unescapeC(String.raw`a\nb`), 'a\nb');
  assert.equal(unescapeC(String.raw`\\`), '\\');
  assert.equal(unescapeC(String.raw`say \"hi\"`), 'say "hi"');
});

/* --- repo-gated formRosterDomain checks (skip when the game repo is
 * absent or off-baseline, as sprite-forms.test.mjs does) --- */

function git(...gitArgs) {
  const r = spawnSync('git', ['-C', repoDir, ...gitArgs], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${gitArgs.join(' ')} failed: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

function guard(t) {
  if (!existsSync(repoDir)) { t.skip('references/pokeemerald-rogue not vendored (CI has no game repo)'); return true; }
  const baseline = JSON.parse(readFileSync(path.join(root, 'scripts', 'verify', 'baseline.json'), 'utf8'));
  if (git('rev-parse', 'HEAD') !== baseline.vanilla.sha || git('rev-parse', 'origin/expansion') !== baseline.expansion.sha) {
    t.skip('game repo has moved off the recorded baseline'); return true;
  }
  return false;
}

let rosterCtx = null;
function loadRosters() {
  if (rosterCtx) return rosterCtx;
  const genTableTexts = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => git(`show`, `origin/expansion:src/data/pokemon/species_info/gen_${g}.h`));
  const speciesTableTexts = [...genTableTexts, git('show', 'origin/expansion:src/data/pokemon/species_info.h')];
  // empty profiles: rosters then fall back to family form tables, which
  // is all these two checks exercise
  rosterCtx = {
    pokedexH: git('show', 'origin/expansion:include/constants/pokedex.h'),
    speciesTableTexts,
    formTableTexts: [
      git('show', 'origin/expansion:src/data/pokemon/form_species_tables.h'),
      git('show', 'origin/expansion:src/data/pokemon/form_change_tables.h'),
    ],
    profiles: new Map(),
  };
  return rosterCtx;
}

test('formRosterDomain fails on a form-table member with no species entry, naming table and member', (t) => {
  if (guard(t)) return;
  // ARRANGE — real EX headers, one member swapped for a nonexistent species
  const ctx = loadRosters();
  const formTableTexts = ctx.formTableTexts.map((text, i) =>
    i === 0 ? text.replace('SPECIES_VENUSAUR_MEGA', 'SPECIES_NO_SUCH_FORM') : text);

  // ACT + ASSERT
  assert.throws(
    () => formRosterDomain({ ...ctx, formTableTexts, label: 'test' }),
    /sVenusaurFormSpeciesIdTable.*SPECIES_NO_SUCH_FORM|SPECIES_NO_SUCH_FORM.*sVenusaurFormSpeciesIdTable/,
  );
});

test('formRosterDomain parses explicit = N dex initializers and asserts the full 1-1025 set', (t) => {
  if (guard(t)) return;
  // ARRANGE — an explicit initializer that displaces every following value
  const ctx = loadRosters();
  const pokedexH = ctx.pokedexH.replace('NATIONAL_DEX_BULBASAUR,', 'NATIONAL_DEX_BULBASAUR = 1025,');

  // ACT + ASSERT — the displaced sequence is not the 1..1025 set
  assert.throws(() => formRosterDomain({ ...ctx, pokedexH, label: 'test' }), /1-1025|dex.*1025|1025.*dex/);
  // control: the unmutated headers parse to exactly the 1..1025 set
  const domain = formRosterDomain({ ...ctx, label: 'test' });
  assert.equal(domain.records.length, 1025);
  assert.deepEqual([...domain.dexValue.values()].sort((a, b) => a - b), Array.from({ length: 1025 }, (_, i) => i + 1));
});
