/**
 * Unit tests for the quest extractor's rendering/loader helpers
 * (scripts/extract/quests.mjs, imported directly — no mocks).
 * Fail paths use a child process because the extractor's `fail()` exits the
 * process; success paths run in-process. Covers issues #271 (condition /
 * requirement parameter validation), #273 (include cycles and file-named
 * read/parse failures) and #274 (UNLOCKED_BY_DEFAULT over the full list).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import {
  buildForRef,
  describeCondition,
  describeRequirement,
  expandQuestGroups,
  parseHeaderDefines,
  readRefFile,
} from '../scripts/extract/quests.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const questsUrl = path.join(root, '..', 'scripts', 'extract', 'quests.mjs');

/** Run a snippet importing the extractor in a child process; returns spawn result. */
function runSnippet(snippet) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'quests-extract-'));
  try {
    const script = path.join(tmp, 'scenario.mjs');
    writeFileSync(script, `import * as Q from ${JSON.stringify(questsUrl)};\n${snippet}\n`);
    return spawnSync(process.execPath, [script], { encoding: 'utf8' });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

test('#271: describeCondition renders a well-formed trigger end to end', () => {
  // ARRANGE — a DifficultyGreaterThan trigger with a difficulty expression
  const trigger = { condition: 'DifficultyGreaterThan', params: ['ROGUE_GYM_START_DIFFICULTY + 3'] };

  // ACT
  const text = describeCondition(trigger, 'ex');

  // ASSERT
  assert.equal(text, 'difficulty is above 3');
});

test('#271: describeCondition fails loudly on a missing required parameter', () => {
  // ARRANGE + ACT — FlagGet with no params would render "undefined" today
  const result = runSnippet(`Q.describeCondition({ condition: 'FlagGet', params: [] }, 'ex');`);

  // ASSERT — non-zero exit naming the condition, not an "undefined" rendering
  assert.notEqual(result.status, 0, `expected failure, got:\n${result.stdout}`);
  assert.match(result.stderr, /FlagGet/);
  assert.match(result.stderr, /param/i);
});

test('#271: describeCondition fails loudly on an unknown condition', () => {
  // ARRANGE + ACT
  const result = runSnippet(`Q.describeCondition({ condition: 'NoSuchCondition', params: [] }, 'ex');`);

  // ASSERT
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /NoSuchCondition/);
});

test('#271: describeCondition fails on a non-numeric threshold instead of printing NaN', () => {
  // ARRANGE + ACT — PokedexEntryCountGreaterThan needs a count, not a name
  const result = runSnippet(`Q.describeCondition({ condition: 'PokedexEntryCountGreaterThan', params: ['lots'] }, 'ex');`);

  // ASSERT
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /PokedexEntryCountGreaterThan/);
});

test('#271: describeRequirement fails on an unknown operation', () => {
  // ARRANGE + ACT — an operation the game never defines
  const result = runSnippet(`Q.describeRequirement({ item: 'ITEM_POTION', count: '2', operation: 'ALMOST_EQUAL' }, 'ex');`);

  // ASSERT
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ALMOST_EQUAL/);
});

test('#271: describeRequirement fails on an unrecognised shape instead of dumping JSON', () => {
  // ARRANGE + ACT
  const result = runSnippet(`Q.describeRequirement({ teleport: 'MAP_X' }, 'ex');`);

  // ASSERT
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unrecognised requirement/);
});

test('#273: expandQuestGroups fails on an include cycle instead of recursing forever', () => {
  // ARRANGE — a.json includes b.json and b.json includes a.json
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'quests-cycle-'));
  try {
    mkdirSync(path.join(tmp, 'quests'));
    writeFileSync(path.join(tmp, 'quests', 'a.json'), JSON.stringify({ quest_groups: {}, includes: ['b.json'] }));
    writeFileSync(path.join(tmp, 'quests', 'b.json'), JSON.stringify({ quest_groups: {}, includes: ['a.json'] }));
    const script = path.join(tmp, 'scenario.mjs');
    writeFileSync(script, `import { expandQuestGroups } from ${JSON.stringify(questsUrl)};\nexpandQuestGroups(${JSON.stringify(tmp)}, 'vanilla', 'quests/a.json', new Map(), { value: 0 });\n`);

    // ACT
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 20000 });

    // ASSERT — a cycle error naming the file, not a stack overflow / hang
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /cycle/i);
    assert.match(result.stderr, /a\.json/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('#273: a missing vanilla quest file fails naming the file', () => {
  // ARRANGE — an empty repo directory
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'quests-missing-'));
  try {
    // ACT
    const result = runSnippet(`Q.readRefFile(${JSON.stringify(tmp)}, 'vanilla', 'src/data/rogue/quests/nope.json');`);

    // ASSERT
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /src\/data\/rogue\/quests\/nope\.json/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('#273: invalid JSON in a quest file fails naming the file', () => {
  // ARRANGE — a malformed quest file
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'quests-badjson-'));
  try {
    writeFileSync(path.join(tmp, 'bad.json'), '{ not json');
    const script = path.join(tmp, 'scenario.mjs');
    writeFileSync(script, `import { expandQuestGroups } from ${JSON.stringify(questsUrl)};\nexpandQuestGroups(${JSON.stringify(tmp)}, 'vanilla', 'bad.json', new Map(), { value: 0 });\n`);

    // ACT
    const result = spawnSync(process.execPath, [script], { encoding: 'utf8' });

    // ASSERT
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /bad\.json/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('#272: parseHeaderDefines separates literal values from shift/composite defines', () => {
  // ARRANGE — a header with a plain literal, a hex literal, a shift define
  // and a trailing comment
  const text = [
    '#define QUEST_REWARD_SMALL_MONEY 1000',
    '#define SOME_FLAG 0x10',
    '#define QUEST_TRIGGER_RUN_START (1 << 0) // called at run start',
    '#define QUEST_TRIGGER_ANY_BATTLE_START (QUEST_TRIGGER_WILD_BATTLE_START | QUEST_TRIGGER_TRAINER_BATTLE_START)',
  ].join('\n');

  // ACT
  const parsed = parseHeaderDefines(text);

  // ASSERT — numeric defines carry their values; expressions stay name-only
  assert.equal(parsed.literal.get('QUEST_REWARD_SMALL_MONEY'), 1000);
  assert.equal(parsed.literal.get('SOME_FLAG'), 16);
  assert.ok(parsed.nonLiteral.has('QUEST_TRIGGER_RUN_START'));
  assert.ok(parsed.nonLiteral.has('QUEST_TRIGGER_ANY_BATTLE_START'));
});

test('#272: --check-constants passes against the vendored game repo', (t) => {
  // ARRANGE — self-skip when the game repo is not vendored (like sprite-forms)
  const repo = path.join(root, '..', 'references', 'pokeemerald-rogue');
  if (!existsSync(path.join(repo, 'include', 'constants', 'rogue_quests.h'))) {
    t.skip('game repo not vendored');
    return;
  }

  // ACT
  const result = spawnSync(process.execPath, [questsUrl, '--check-constants'], { encoding: 'utf8', timeout: 120000 });

  // ASSERT — the extractor tables match the headers as of the baseline
  assert.equal(result.status, 0, `check-constants failed:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /check-constants ok/);
});

test('#274: UNLOCKED_BY_DEFAULT is computed over the full list, not per build', () => {
  // ARRANGE — B is only unlocked by a reward gated to the expansion build;
  // C is unlocked by nothing; both quests exist in both builds.
  const quests = [
    {
      id: 'A', name: 'A', description: '', displayGroup: 'default_quests', preprocessorCondition: '',
      flags: [], triggers: [],
      rewards: [{ '#if': 'defined(ROGUE_EXPANSION)', quest: 'B' }],
      requirements: [], sourceFile: 'test.json',
    },
    { id: 'B', name: 'B', description: '', displayGroup: 'default_quests', preprocessorCondition: '', flags: [], triggers: [], rewards: [], requirements: [], sourceFile: 'test.json' },
    { id: 'C', name: 'C', description: '', displayGroup: 'default_quests', preprocessorCondition: '', flags: [], triggers: [], rewards: [], requirements: [], sourceFile: 'test.json' },
  ];

  // ACT — build both views from the same unfiltered list
  const vanilla = buildForRef({ ref: 'vanilla', version: 'vanilla', isExpansion: false }, quests);
  const ex = buildForRef({ ref: 'expansion', version: 'ex', isExpansion: true }, quests);

  // ASSERT — B counts as rewarded in vanilla too (GatherQuests semantics),
  // while genuinely unrewarded C is unlocked by default in both
  assert.deepEqual(vanilla.find((q) => q.id === 'B').flags, []);
  assert.deepEqual(ex.find((q) => q.id === 'B').flags, []);
  assert.deepEqual(vanilla.find((q) => q.id === 'C').flags, ['UNLOCKED_BY_DEFAULT']);
  assert.deepEqual(ex.find((q) => q.id === 'C').flags, ['UNLOCKED_BY_DEFAULT']);
});
