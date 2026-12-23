/**
 * Battle AI content contract guard (issue #221, ADR-0023): the section
 * rebuild replaces the ADR-0021 11-record card grid and factor tables
 * with a full-width stacked section, stacked factor rows with a signed
 * text delta badge, and two new data-derived visuals, `stages`
 * (sequential pipelines) and `flow` (decision branches). This guard
 * pins the NEW data contract in data/ai.json so a later edit cannot
 * silently drop a question area, a citation, the step-strip fixture
 * the UI smoke suite derives its counts from, the stages/flow
 * allocation, or let the section grow back into a wall of text.
 *
 * Contract (ADR-0023, binding decisions):
 *  - 15 records with the exact ordered ids below: the existing 11
 *    keep their relative order, with ai-forced-switch inserted after
 *    ai-switching and the three EX-only gimmick records inserted
 *    before ai-teams;
 *  - exactly three EX-only records (ai-terastallize-dynamax,
 *    ai-z-moves, ai-mega-ultra-burst) carry versions: ["ex"] and omit
 *    `differences` entirely; every other record carries
 *    versions: ["vanilla", "ex"], in that order;
 *  - every record: non-empty `name` + `description` + `source` +
 *    `versions`; `id` matches /^[a-z0-9-]+$/ and is unique;
 *    `differences` sides are non-empty STRINGS (ADR-0004 string
 *    sides);
 *  - every record name reads as a player question (a question word or
 *    a trailing "?"), the worked example exempt;
 *  - `factors` rows: non-empty `label`; `delta` absent OR integer;
 *    `note` REQUIRED whenever `delta` is absent; `versions` a subset
 *    of the two builds when present; exactly the 6 existing
 *    ADR-0021 records carry factors. ADR-0023 permits `factors` on
 *    the new ai-forced-switch record ("if the record carries
 *    factors") but does not mandate them, so this contract keeps
 *    exactly the existing 6 until a content batch decides;
 *  - `stages`: used by ai-teams only, at least 2 entries of closed
 *    shape { label, detail, versions? }, at least one entry visible
 *    under each build;
 *  - `flow`: used by ai-forced-switch, ai-switch-target,
 *    ai-terastallize-dynamax, ai-z-moves and ai-mega-ultra-burst
 *    only, at least 2 entries of closed shape
 *    { condition, outcome, note?, versions? }, at least one entry
 *    visible under each build for both-builds records and at least
 *    one under "ex" for the EX-only records;
 *  - `steps`: exactly 2 records (the move pipeline + the switching
 *    decision) with 5 unscoped string steps each = 10 cells, under
 *    BOTH versions (the load-time fixture guard in
 *    test/ui/smoke.test.mjs derives the step-strip counts from
 *    this);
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

/** The 15 contract record ids, in page order (ADR-0023). */
const CONTRACT_IDS = [
  'ai-how-moves-are-chosen',
  'ai-worked-example',
  'ai-status-moves',
  'ai-hazards-field',
  'ai-rival-low-hp',
  'ai-your-mon-low-hp',
  'ai-random-ties',
  'ai-switching',
  'ai-forced-switch',
  'ai-switch-target',
  'ai-terastallize-dynamax',
  'ai-z-moves',
  'ai-mega-ultra-burst',
  'ai-teams',
  'ai-no-items',
];

/** The named EX-only set (ADR-0023): versions ["ex"], no `differences`. */
const EX_ONLY_IDS = ['ai-terastallize-dynamax', 'ai-z-moves', 'ai-mega-ultra-burst'];
const EX_ONLY = new Set(EX_ONLY_IDS);

/** The 6 records carrying scored-evidence factors (the ADR-0021 set, unchanged). */
const FACTOR_IDS = [
  'ai-worked-example',
  'ai-status-moves',
  'ai-hazards-field',
  'ai-rival-low-hp',
  'ai-your-mon-low-hp',
  'ai-random-ties',
];

/** `stages` allocation (ADR-0023): ai-teams only. */
const STAGES_IDS = ['ai-teams'];

/** `flow` allocation (ADR-0023): the five branching-decision records. */
const FLOW_IDS = [
  'ai-forced-switch',
  'ai-switch-target',
  'ai-terastallize-dynamax',
  'ai-z-moves',
  'ai-mega-ultra-burst',
];

const ALLOWED_VERSIONS = new Set(['vanilla', 'ex']);

/** A version-scoped entry belongs to a build when it has no `versions` or lists it. */
const entryVisibleUnder = (entry, version) => !Array.isArray(entry.versions) || entry.versions.includes(version);

function assertVersionList(value, where) {
  assert.ok(Array.isArray(value) && value.length > 0, `${where}: versions must be a non-empty array when present`);
  for (const v of value) {
    assert.ok(ALLOWED_VERSIONS.has(v), `${where}: unknown version ${JSON.stringify(v)} (allowed: "vanilla", "ex")`);
  }
}

function assertClosedKeys(entry, allowed, where) {
  for (const key of Object.keys(entry)) {
    assert.ok(allowed.includes(key), `${where}: unexpected key ${JSON.stringify(key)} (allowed: ${allowed.join(', ')})`);
  }
}

function assertNonEmptyString(value, where) {
  assert.ok(typeof value === 'string' && value.trim().length > 0, `${where}: must be a non-empty string`);
}

test('data/ai.json carries the 15 question-area records, in page order (ADR-0023)', () => {
  // ACT — the record ids as they sit in the file
  const ids = records.map((r) => r.id);

  // ASSERT — the exact ordered set: every owner question area has its
  // card, the four new records sit where ADR-0023 inserts them, and
  // the old architecture records (script table, flag matrix) are
  // gone for good
  assert.deepEqual(
    ids,
    CONTRACT_IDS,
    'data/ai.json must carry exactly the 15 contract record ids in page order: ' +
      CONTRACT_IDS.join(', ')
  );
  assert.equal(new Set(ids).size, ids.length, 'record ids must be unique');
  for (const id of ids) {
    assert.match(id, /^[a-z0-9-]+$/, `record id "${id}" must match /^[a-z0-9-]+$/`);
  }
});

test('every AI record carries a name, a source citation and versions (ADR-0023)', () => {
  // ACT + ASSERT — per record: the envelope fields the build + the
  // search index + the citation verifier all depend on
  assert.ok(records.length > 0, 'data/ai.json must carry records');
  for (const r of records) {
    const where = `record ${r.id ?? '(no id)'}`;
    assertNonEmptyString(r.name, `${where}: name`);
    assertNonEmptyString(r.description, `${where}: description (the direct answer to the question)`);
    assertNonEmptyString(r.source, `${where}: source citation`);
    assertVersionList(r.versions, where);
    if (r.differences !== undefined) {
      assert.ok(
        typeof r.differences === 'object' && r.differences !== null && !Array.isArray(r.differences),
        `${where}: differences must be an object`
      );
      for (const [side, text] of Object.entries(r.differences)) {
        assert.ok(ALLOWED_VERSIONS.has(side), `${where}: differences key ${JSON.stringify(side)} must be one of "vanilla", "ex"`);
        assertNonEmptyString(text, `${where}: differences.${side} (ADR-0004 string sides)`);
      }
    }
  }
});

test('exactly the three named EX-only records carry versions ["ex"] and omit differences (ADR-0023)', () => {
  // ACT — the records in the EX-only set, in page order
  const exOnly = records.filter((r) => EX_ONLY.has(r.id));

  // ASSERT — the named set, exactly: these three render only under EX
  // (whole-record absence under Vanilla is the difference), every
  // other record renders under both builds in the pinned order
  assert.deepEqual(
    exOnly.map((r) => r.id),
    EX_ONLY_IDS,
    'the EX-only set is exactly ai-terastallize-dynamax, ai-z-moves and ai-mega-ultra-burst, in page order'
  );
  for (const r of exOnly) {
    assert.deepEqual(r.versions, ['ex'], `record ${r.id}: EX-only records carry versions ["ex"] exactly`);
    assert.ok(!('differences' in r), `record ${r.id}: EX-only records omit differences entirely`);
  }
  for (const r of records) {
    if (EX_ONLY.has(r.id)) continue;
    assert.deepEqual(
      r.versions,
      ['vanilla', 'ex'],
      `record ${r.id}: both-builds records carry versions ["vanilla", "ex"], in that order`
    );
  }
});

test('every AI record name reads as a player question, the worked example exempt (ADR-0023)', () => {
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

test('exactly one worked example, with 4 factor rows and one delta-less row (ADR-0010)', () => {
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

test('every factors row follows the scored-evidence shape, on exactly 6 records (ADR-0023)', () => {
  // ACT — the records carrying a factors array
  const withFactors = records.filter((r) => Array.isArray(r.factors));

  // ASSERT — the exact 6 records the ADR-0021 set names, unchanged by
  // ADR-0023 (ai-forced-switch may carry factors only where a content
  // batch decides, so no new factor record is mandated here), and the
  // row contract: non-empty label; delta absent OR integer; note
  // REQUIRED when delta is absent; versions a subset of the two
  // builds when present; no keys beyond { label, delta, note, versions }
  assert.deepEqual(
    withFactors.map((r) => r.id).sort(),
    [...FACTOR_IDS].sort(),
    'exactly the 6 contract records carry factors'
  );
  for (const r of withFactors) {
    assert.ok(r.factors.length > 0, `record ${r.id}: factors must not be empty when present`);
    // every factor record renders at least one row under EACH build (a
    // missing or non-array `versions` belongs to both builds, the row
    // convention mechanics.js aiFactorRows and the search extractor share)
    for (const v of ALLOWED_VERSIONS) {
      assert.ok(
        r.factors.some((f) => entryVisibleUnder(f, v)),
        `record ${r.id}: at least one factor row must be visible under ${v}`
      );
    }
    for (const [i, f] of r.factors.entries()) {
      const where = `record ${r.id} factors[${i}]`;
      assert.ok(typeof f === 'object' && f !== null, `${where}: must be an object`);
      assertClosedKeys(f, ['label', 'delta', 'note', 'versions'], where);
      assertNonEmptyString(f.label, `${where}: label`);
      if (f.delta !== undefined) {
        assert.ok(Number.isInteger(f.delta), `${where}: delta must be an integer when present`);
      } else {
        assertNonEmptyString(f.note, `${where}: note is REQUIRED when delta is absent (the row still explains itself)`);
      }
      if (f.note !== undefined) {
        assert.ok(typeof f.note === 'string', `${where}: note must be a string when present`);
      }
      if (f.versions !== undefined) {
        assertVersionList(f.versions, where);
      }
    }
  }
});

test('stages is used by ai-teams only, in the closed pipeline shape (ADR-0023)', () => {
  // ACT — the records carrying a `stages` field
  const withStages = records.filter((r) => r.stages !== undefined);

  // ASSERT — the binding allocation, and the entry contract: at
  // least 2 entries, closed { label, detail, versions? } with both
  // text fields non-empty, and at least one entry visible under each
  // build (a filtered-empty pipeline renders nothing)
  assert.deepEqual(
    withStages.map((r) => r.id),
    STAGES_IDS,
    'stages is used by ai-teams only'
  );
  for (const r of withStages) {
    assert.ok(Array.isArray(r.stages), `record ${r.id}: stages must be an array`);
    assert.ok(r.stages.length >= 2, `record ${r.id}: stages must hold at least 2 entries`);
    for (const v of ALLOWED_VERSIONS) {
      assert.ok(
        r.stages.some((s) => entryVisibleUnder(s, v)),
        `record ${r.id}: at least one stage must be visible under ${v}`
      );
    }
    for (const [i, s] of r.stages.entries()) {
      const where = `record ${r.id} stages[${i}]`;
      assert.ok(typeof s === 'object' && s !== null, `${where}: must be an object`);
      assertClosedKeys(s, ['label', 'detail', 'versions'], where);
      assertNonEmptyString(s.label, `${where}: label`);
      assertNonEmptyString(s.detail, `${where}: detail`);
      if (s.versions !== undefined) {
        assertVersionList(s.versions, where);
      }
    }
  }
});

test('flow is used by exactly the five branching-decision records, in the closed branch shape (ADR-0023)', () => {
  // ACT — the records carrying a `flow` field
  const withFlow = records.filter((r) => r.flow !== undefined);

  // ASSERT — the binding allocation, in page order, and the entry
  // contract: at least 2 entries, closed
  // { condition, outcome, note?, versions? } (no delta, no extra
  // keys; `note` is the only optional text field, and it belongs to
  // flow alone), with at least one entry visible under each build
  // for both-builds records and at least one under "ex" for EX-only
  // records
  assert.deepEqual(
    withFlow.map((r) => r.id),
    FLOW_IDS,
    'flow is used by exactly ai-forced-switch, ai-switch-target, ai-terastallize-dynamax, ai-z-moves and ai-mega-ultra-burst, in page order'
  );
  for (const r of withFlow) {
    assert.ok(Array.isArray(r.flow), `record ${r.id}: flow must be an array`);
    assert.ok(r.flow.length >= 2, `record ${r.id}: flow must hold at least 2 entries`);
    const builds = EX_ONLY.has(r.id) ? ['ex'] : ['vanilla', 'ex'];
    for (const v of builds) {
      assert.ok(
        r.flow.some((branch) => entryVisibleUnder(branch, v)),
        `record ${r.id}: at least one flow entry must be visible under ${v}`
      );
    }
    for (const [i, branch] of r.flow.entries()) {
      const where = `record ${r.id} flow[${i}]`;
      assert.ok(typeof branch === 'object' && branch !== null, `${where}: must be an object`);
      assertClosedKeys(branch, ['condition', 'outcome', 'note', 'versions'], where);
      assertNonEmptyString(branch.condition, `${where}: condition`);
      assertNonEmptyString(branch.outcome, `${where}: outcome`);
      if (branch.note !== undefined) {
        assertNonEmptyString(branch.note, `${where}: note must be non-empty when present`);
      }
      if (branch.versions !== undefined) {
        assertVersionList(branch.versions, where);
      }
    }
  }
});

test('exactly 2 step-strip records with 5 unscoped string steps each under both versions (ADR-0023)', () => {
  // ARRANGE — the records carrying a non-empty steps array
  const stepRecords = records.filter((r) => Array.isArray(r.steps) && r.steps.length > 0);

  // ACT + ASSERT — the two pipeline cards, 5 steps each = 10 cells.
  // The UI smoke suite derives its .step-strip / .step-strip__step
  // counts from these, and its load-time fixture guard throws when the
  // total is zero under a version. Steps stay plain strings: no
  // version-scoped step-object shape is introduced (ADR-0023).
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

test('one short prose block, at most 120 words (the wall-of-text guard) (ADR-0023)', () => {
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

test('meta keeps the bundle identity (ADR-0023)', () => {
  // ACT + ASSERT — the bundle id the build validates + the section title
  assert.ok(ai.meta && ai.meta.id === 'ai', 'meta.id must stay "ai" (the bundle id the build validates)');
  assert.equal(ai.meta.title, 'Battle AI', 'the section title is kept');
  assert.ok(
    typeof ai.meta.description === 'string' && ai.meta.description.trim().length > 0,
    'meta.description must be a non-empty string'
  );
});
