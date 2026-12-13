/**
 * Prose-style guard (issue #197): the site's prose is being swept so every
 * sentence earns its place and nothing user-facing carries a banned
 * em-dash (the AGENTS.md writing-style rule; the issue's named example is
 * the `boss-ladder` block in data/adventure.json). This is the style half
 * of the sweep's contract: the banned-phrase scan in test/e2e.test.mjs
 * owns the wrong-claim phrases, this owns the em-dash.
 *
 * The sweep runs as FOUR PRs over disjoint data-file groups (2/4 items,
 * 3/4 config/routes/quests/settings/game-modes/campaigns, 4/4 the
 * remainder + home chrome), so the guard carries a PENDING list: every
 * not-yet-swept data file is skipped, and each later sweep PR removes its
 * own files from the list (red first, then green after the rewrite).
 * Sweep 1/4 swept data/adventure.json + data/hub.json and the hardcoded
 * gameplay.js captions; sweep 2/4 swept data/items.json.
 *
 * Scope of the scan, per swept file: the prose blocks (text, list items,
 * trailing), `meta.description` and the record's user-facing text fields
 * (see RECORD_TEXT_PATHS: descriptions, the items one-line effects and
 * interaction effects, the per-build `differences` notes, and the
 * structured chip/bar/steps/label strings the pages render). Record
 * `source` citations are EXCLUDED: they quote game code and carry the
 * repo's own typography. En-dashes are NOT flagged: ranges
 * like "badges 0–5" and "1–3 lanes" are the repo's standard range
 * typography (test/room-types.test.mjs keeps them too); only the em-dash
 * (U+2014) and the horizontal bar (U+2015) are banned.
 *
 * Plain file reads of data/*.json, no mocks, no server, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');

/**
 * The not-yet-swept data files (issue #197). Each later sweep PR removes
 * its group from this list: 3/4 routes/quests/settings/game-modes/
 * campaigns; 4/4 the rest (incl. site.json's hero/about). A file listed
 * here is never scanned.
 */
const PENDING = [
  'campaigns.json',
  'charms.json',
  'followmons.json',
  'game-modes.json',
  'gameshow.json',
  'pokedex.json',
  'quests.json',
  'routes.json',
  'safari.json',
  'settings.json',
  'site.json',
  'timeofday.json',
  'unique-mons.json',
  'versions.json',
];

/** The data files already swept by the #197 prose sweep (1/4: gameplay + hub, 2/4: items). */
const SWEPT = ['adventure.json', 'hub.json', 'items.json'];

/**
 * The record text fields the guard scans, as dotted paths; a segment
 * ending in `[]` means "every element of that array". This is the
 * user-facing record text beyond the bare `description`: the items
 * cards' one-line effect + interaction effects, the string-form
 * per-build `differences` notes, the safari one-liners/steps, the
 * settings note, the hub gate note, the game-modes rule steps, the
 * adventure `modes` chips and `placement` bars (sweep 1/4), and the
 * remaining structured fields the search index folds into record text
 * (short/score/eviction/stack). Paths that resolve to a non-string
 * (an object side of `differences`, say) carry no prose here and are
 * skipped. `source` is never a target: citations quote game code.
 * Sweeps 3/4 and 4/4 own the PENDING files whose records still carry
 * em-dashes in these fields (safari short/steps, settings note,
 * game-modes rules, routes/charms/gameshow differences, ...).
 */
const RECORD_TEXT_PATHS = [
  'description',
  'effect',
  'short',
  'note',
  'gateNote',
  'steps[]',
  'rules[].label',
  'rules[].detail',
  'interactions[].effect',
  'differences.vanilla',
  'differences.ex',
  'modes[].mode',
  'modes[].text',
  'placement.note',
  'placement.bars[].t',
  'placement.bars[].l',
  'score.terms[].label',
  'score.result',
  'score.note',
  'eviction[]',
  'stack.unit',
];

const hasEmDash = (text) => /[\u2014\u2015]/.test(String(text ?? ''));

function dataFiles() {
  return readdirSync(DATA_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
}

/**
 * Resolve one dotted record path (segments may end in `[]` to mean
 * "every element") to the values it carries, in data order. An absent
 * path simply yields nothing.
 */
function resolveTextPath(record, path) {
  let values = [record];
  for (const part of path.split('.')) {
    const next = [];
    const isArrayStep = part.endsWith('[]');
    const key = isArrayStep ? part.slice(0, -2) : part;
    for (const value of values) {
      if (value === null || typeof value !== 'object') continue;
      if (isArrayStep) {
        const arr = key === '' ? value : value[key];
        if (Array.isArray(arr)) next.push(...arr);
      } else {
        next.push(value[key]);
      }
    }
    values = next;
  }
  return values;
}

/**
 * Every user-facing prose target of one data file: meta.description, the
 * prose blocks (text + list items + trailing) and the record's text
 * fields (RECORD_TEXT_PATHS). `source` citations and record `name` labels
 * ("Gym Leaders (Badges 0–7)") are not swept prose and stay out.
 */
function proseTargets(file, data) {
  const targets = [];
  const push = (where, text) => {
    if (typeof text === 'string' && text.length > 0) targets.push([where, text]);
  };
  push(`${file} meta.description`, data.meta && data.meta.description);
  for (const block of Array.isArray(data.prose) ? data.prose : []) {
    push(`${file} prose:${block.id} text`, block.text);
    if (Array.isArray(block.list)) {
      block.list.forEach((item, i) => push(`${file} prose:${block.id} list[${i}]`, item));
    }
    push(`${file} prose:${block.id} trailing`, block.trailing);
  }
  for (const record of Array.isArray(data.records) ? data.records : []) {
    for (const field of RECORD_TEXT_PATHS) {
      const values = resolveTextPath(record, field);
      values.forEach((text, i) => {
        push(values.length > 1 ? `${file} record:${record.id} ${field}[${i}]` : `${file} record:${record.id} ${field}`, text);
      });
    }
  }
  return targets;
}

test('every data file is accounted for: swept, or explicitly PENDING for a later sweep', () => {
  // ARRANGE — the data files on disk vs the two sweep lists
  const files = dataFiles();
  assert.ok(files.length >= 2, 'expected the content data files in data/');

  // ACT + ASSERT — full accounting in both directions: nothing on disk is
  // unlisted (a new file must be claimed by PENDING until its sweep gets
  // to it), and nothing is listed that is not on disk
  const accounted = new Set([...PENDING, ...SWEPT]);
  for (const file of files) {
    assert.ok(
      accounted.has(file),
      `data/${file} is in neither SWEPT nor PENDING — a new data file must be added to ` +
        'PENDING (a later #197 sweep owns it) or swept before it can ship'
    );
  }
  for (const file of PENDING) {
    assert.ok(files.includes(file), `PENDING lists data/${file}, which is not on disk`);
  }
  for (const file of SWEPT) {
    assert.ok(files.includes(file), `SWEPT lists data/${file}, which is not on disk`);
    assert.ok(!PENDING.includes(file), `data/${file} cannot be both SWEPT and PENDING`);
  }
});

test('every swept data file is free of em-dashes in its prose (issue #197)', () => {
  // ARRANGE — the swept files' user-facing prose targets (source citations
  // and name labels excluded, en-dash ranges kept)
  for (const file of SWEPT) {
    const data = JSON.parse(readFileSync(path.join(DATA_DIR, file), 'utf8'));
    const targets = proseTargets(file, data);

    // non-vacuity: a swept file that yields no targets means the scan shape
    // drifted away from the data, which would pass silently
    assert.ok(targets.length > 0, `data/${file} yielded no prose targets — the guard went vacuous`);

    // ACT — flag every target that still carries an em-dash, with a snippet
    const hits = [];
    for (const [where, text] of targets) {
      if (hasEmDash(text)) {
        const m = text.match(/.{0,40}[\u2014\u2015].{0,40}/);
        hits.push(`${where}: …${m[0]}…`);
      }
    }

    // ASSERT — the sweep is done for this file, field by field
    assert.deepEqual(
      hits,
      [],
      `em-dashes still in data/${file} (issue #197 sweep):\n  ${hits.join('\n  ')}`
    );
  }
});