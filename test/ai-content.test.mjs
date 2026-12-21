/**
 * Battle AI content contract guard (issue #221): the section rework
 * replaces the old architecture-first records (the script table and
 * the flag matrix) with question-first cards that answer what players
 * actually ask ("why did the AI go for THAT move against MY mon?"),
 * plus ONE short orienting prose block, scored-evidence `factors`
 * tables and exactly one worked example (ADR-0010). This guard pins
 * the NEW data contract in data/ai.json so a later edit cannot
 * silently drop a question area, a citation, the step-strip fixture
 * the UI smoke suite derives its counts from, or let the section grow
 * back into a wall of text.
 *
 * Contract (the issue #221 content spec, PLAN-221.md §B):
 *  - 11 records with the exact ordered ids below, covering the
 *    owner's question areas (move choice, the worked example, status
 *    moves, hazards/terrain, the AI's own HP, the player's low-HP
 *    mon, randomness, switching, the switch target, teams, items);
 *  - every record: non-empty `name` + `source` + `versions`; `id`
 *    matches /^[a-z0-9-]+$/ and is unique; `differences` sides are
 *    non-empty STRINGS (ADR-0004 string sides); every record renders
 *    under BOTH builds (no record-level narrowing);
 *  - every record name reads as a player question (a question word or
 *    a trailing "?"), the worked example exempt;
 *  - `factors` rows: non-empty `label`; `delta` absent OR integer;
 *    `note` REQUIRED whenever `delta` is absent; `versions` a subset
 *    of the two builds when present; exactly 6 records carry factors;
 *  - `steps`: exactly 2 records (the move pipeline + the switching
 *    decision) with 5 non-empty steps each = 10 cells, under BOTH
 *    versions (the load-time fixture guard in test/ui/smoke.test.mjs
 *    derives the step-strip counts from this);
 *  - prose: exactly ONE block ("sixty-second-version"), at most 120
 *    words (the wall-of-text guard), non-empty heading + source;
 *  - exactly one `ai-worked-example` record with 4 factor rows, one
 *    of them delta-less (the ADR-0010 one-representative-example pin).
 *
 * Plain file read, no mocks, no server, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ARRANGE — the data file under guard
const ai = JSON.parse(readFileSync(path.join(ROOT, 'data', 'ai.json'), 'utf8'));
const records = Array.isArray(ai.records) ? ai.records : [];

/** The 11 contract record ids, in page order (the owner's question areas). */
const CONTRACT_IDS = [
  'ai-how-moves-are-chosen',
  'ai-worked-example',
  'ai-status-moves',
  'ai-hazards-field',
  'ai-rival-low-hp',
  'ai-your-mon-low-hp',
  'ai-random-ties',
  'ai-switching',
  'ai-switch-target',
  'ai-teams',
  'ai-no-items',
];

/** The 6 records carrying scored-evidence factors tables (the worked example first). */
const FACTOR_IDS = [
  'ai-worked-example',
  'ai-status-moves',
  'ai-hazards-field',
  'ai-rival-low-hp',
  'ai-your-mon-low-hp',
  'ai-random-ties',
];

const ALLOWED_VERSIONS = new Set(['vanilla', 'ex']);

test('data/ai.json carries the 11 question-area records, in page order (issue #221)', () => {
  // ACT — the record ids as they sit in the file
  const ids = records.map((r) => r.id);

  // ASSERT — the exact ordered set: every owner question area has its
  // card, and the old architecture records (script table, flag matrix)
  // are gone for good
  assert.deepEqual(
    ids,
    CONTRACT_IDS,
    'data/ai.json must carry exactly the 11 contract record ids in page order: ' +
      CONTRACT_IDS.join(', ')
  );
  assert.equal(new Set(ids).size, ids.length, 'record ids must be unique');
  for (const id of ids) {
    assert.match(id, /^[a-z0-9-]+$/, `record id "${id}" must match /^[a-z0-9-]+$/`);
  }
});

test('every AI record carries a name, a source citation and both versions (issue #221)', () => {
  // ACT + ASSERT — per record: the envelope fields the build + the
  // search index + the citation verifier all depend on
  assert.ok(records.length > 0, 'data/ai.json must carry records');
  for (const r of records) {
    const where = `record ${r.id ?? '(no id)'}`;
    assert.ok(
      typeof r.name === 'string' && r.name.trim().length > 0,
      `${where}: name must be a non-empty string`
    );
    assert.ok(
      typeof r.description === 'string' && r.description.trim().length > 0,
      `${where}: description must be a non-empty string (the direct answer to the question)`
    );
    assert.ok(
      typeof r.source === 'string' && r.source.trim().length > 0,
      `${where}: source citation must be a non-empty string`
    );
    assert.ok(Array.isArray(r.versions) && r.versions.length > 0, `${where}: versions must be a non-empty array`);
    for (const v of r.versions) {
      assert.ok(ALLOWED_VERSIONS.has(v), `${where}: unknown version ${JSON.stringify(v)} (allowed: "vanilla", "ex")`);
    }
    // No record-level narrowing: every question card exists under both
    // builds (the version story lives in the factor-row versions and
    // the note text instead)
    assert.ok(
      r.versions.includes('vanilla') && r.versions.includes('ex'),
      `${where}: must render under BOTH versions`
    );
    if (r.differences !== undefined) {
      assert.ok(
        typeof r.differences === 'object' && r.differences !== null && !Array.isArray(r.differences),
        `${where}: differences must be an object`
      );
      for (const [side, text] of Object.entries(r.differences)) {
        assert.ok(ALLOWED_VERSIONS.has(side), `${where}: differences key ${JSON.stringify(side)} must be one of "vanilla", "ex"`);
        assert.ok(
          typeof text === 'string' && text.trim().length > 0,
          `${where}: differences.${side} must be a non-empty string (ADR-0004 string sides)`
        );
      }
    }
  }
});

test('every AI record name reads as a player question, the worked example exempt (issue #221)', () => {
  // ACT + ASSERT — the Q&A framing the owner asked for: each card is
  // named after the question it answers
  const QUESTION = /^(How|When|Why|What|Which|Can|Does|Is|Are)\b/;
  for (const r of records) {
    if (r.id === 'ai-worked-example') continue; // the sanctioned exception
    assert.ok(
      QUESTION.test(r.name) || /\?$/.test(String(r.name).trim()),
      `record ${r.id} name "${r.name}" must read as a question (start with a question word or end with "?")`
    );
  }
});

test('exactly one worked example, with 4 factor rows and one delta-less row (ADR-0010) (issue #221)', () => {
  // ARRANGE — the worked-example records
  const examples = records.filter((r) => r.id === 'ai-worked-example');

  // ASSERT — one representative example only, and its shape: 4 rows,
  // exactly one of them without a delta (the "stays at 100" row is the
  // point), every delta-less row self-explaining via its note
  assert.equal(examples.length, 1, 'exactly one ai-worked-example record (one representative example, ADR-0010)');
  const worked = examples[0];
  assert.ok(Array.isArray(worked.factors) && worked.factors.length === 4, 'the worked example carries exactly 4 factor rows');
  const noDelta = worked.factors.filter((f) => f.delta === undefined);
  assert.equal(noDelta.length, 1, 'exactly one worked-example row has no delta (the "stays at 100" row)');
  assert.ok(
    typeof noDelta[0].note === 'string' && noDelta[0].note.trim().length > 0,
    'the delta-less row still explains itself via its note'
  );
});

test('every factors row follows the scored-evidence shape, on exactly 6 records (issue #221)', () => {
  // ACT — the records carrying a factors array
  const withFactors = records.filter((r) => Array.isArray(r.factors));

  // ASSERT — the exact 6 records the spec names, and the row contract:
  // non-empty label; delta absent OR integer; note REQUIRED when delta
  // is absent; versions a subset of the two builds when present
  assert.deepEqual(
    withFactors.map((r) => r.id).sort(),
    [...FACTOR_IDS].sort(),
    'exactly the 6 contract records carry factors tables'
  );
  for (const r of withFactors) {
    assert.ok(r.factors.length > 0, `record ${r.id}: factors must not be empty when present`);
    // every factor record renders at least one row under EACH build (a
    // missing or non-array `versions` belongs to both builds, the row
    // convention mechanics.js aiFactors and the search extractor share)
    for (const v of ALLOWED_VERSIONS) {
      assert.ok(
        r.factors.some((f) => !Array.isArray(f.versions) || f.versions.includes(v)),
        `record ${r.id}: at least one factor row must be visible under ${v}`
      );
    }
    for (const [i, f] of r.factors.entries()) {
      const where = `record ${r.id} factors[${i}]`;
      assert.ok(typeof f === 'object' && f !== null, `${where}: must be an object`);
      assert.ok(
        typeof f.label === 'string' && f.label.trim().length > 0,
        `${where}: label must be a non-empty string`
      );
      if (f.delta !== undefined) {
        assert.ok(Number.isInteger(f.delta), `${where}: delta must be an integer when present`);
      } else {
        assert.ok(
          typeof f.note === 'string' && f.note.trim().length > 0,
          `${where}: note is REQUIRED when delta is absent (the row still explains itself)`
        );
      }
      if (f.note !== undefined) {
        assert.ok(typeof f.note === 'string', `${where}: note must be a string when present`);
      }
      if (f.versions !== undefined) {
        assert.ok(
          Array.isArray(f.versions) && f.versions.length > 0,
          `${where}: versions must be a non-empty array when present`
        );
        for (const v of f.versions) {
          assert.ok(ALLOWED_VERSIONS.has(v), `${where}: unknown version ${JSON.stringify(v)} (allowed: "vanilla", "ex")`);
        }
      }
    }
  }
});

test('exactly 2 step-strip records with 5 steps each under both versions (issue #221)', () => {
  // ARRANGE — the records carrying a non-empty steps array
  const stepRecords = records.filter((r) => Array.isArray(r.steps) && r.steps.length > 0);

  // ACT + ASSERT — the two pipeline cards, 5 steps each = 10 cells.
  // The UI smoke suite derives its .step-strip / .step-strip__step
  // counts from these, and its load-time fixture guard throws when the
  // total is zero under a version.
  assert.equal(stepRecords.length, 2, 'exactly 2 records carry a steps array (the move pipeline + the switching decision)');
  assert.deepEqual(
    stepRecords.map((r) => r.id).sort(),
    ['ai-how-moves-are-chosen', 'ai-switching'],
    'the step-strip records are the pipeline + switching cards'
  );
  let cells = 0;
  for (const r of stepRecords) {
    assert.equal(r.steps.length, 5, `record ${r.id}: the step strip holds exactly 5 steps`);
    for (const [i, s] of r.steps.entries()) {
      assert.ok(typeof s === 'string' && s.trim().length > 0, `record ${r.id} steps[${i}]: each step is a non-empty string`);
    }
    assert.ok(
      r.versions.includes('vanilla') && r.versions.includes('ex'),
      `record ${r.id}: step records render under BOTH versions (the smoke fixture guard derives from this)`
    );
    cells += r.steps.length;
  }
  assert.equal(cells, 10, '10 step cells in total (5 + 5)');
});

test('one short prose block, at most 120 words (the wall-of-text guard) (issue #221)', () => {
  // ARRANGE — the prose blocks
  const prose = Array.isArray(ai.prose) ? ai.prose : [];

  // ACT + ASSERT — exactly one orienting block, capped at 120 words
  // (the old section carried four multi-paragraph blocks; the owner's
  // reopen complaint was walls of text)
  assert.equal(prose.length, 1, 'the section keeps exactly ONE orienting prose block');
  const block = prose[0];
  assert.equal(block.id, 'sixty-second-version', 'the prose block keeps its id');
  assert.equal(block.heading, 'The sixty-second version', 'the prose block keeps its heading');
  assert.ok(typeof block.text === 'string' && block.text.trim().length > 0, 'the block needs text');
  assert.ok(
    typeof block.source === 'string' && block.source.trim().length > 0,
    'the block carries its pipeline citations (house style)'
  );
  const words = block.text.trim().split(/\s+/).length;
  assert.ok(words <= 120, `the prose block runs to ${words} words; the wall-of-text guard caps it at 120`);
});

test('meta keeps the bundle identity (issue #221)', () => {
  // ACT + ASSERT — the bundle id the build validates + the section title
  assert.ok(ai.meta && ai.meta.id === 'ai', 'meta.id must stay "ai" (the bundle id the build validates)');
  assert.equal(ai.meta.title, 'Battle AI', 'the section title is kept');
  assert.ok(
    typeof ai.meta.description === 'string' && ai.meta.description.trim().length > 0,
    'meta.description must be a non-empty string'
  );
});