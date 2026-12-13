/**
 * Prose-style guard (issue #197): the site's prose is being swept so every
 * sentence earns its place and nothing user-facing carries a banned
 * em-dash (the AGENTS.md writing-style rule; the issue's named example is
 * the `boss-ladder` block in data/adventure.json). This is the style half
 * of the sweep's contract: the banned-phrase scan in test/e2e.test.mjs
 * owns the wrong-claim phrases, this owns the em-dash.
 *
 * The sweep ran as FOUR PRs over disjoint data-file groups (2/4 items,
 * 3/4 config/routes/quests/settings/game-modes/campaigns, 4/4 the
 * remainder + home chrome), so the guard carried a PENDING list: every
 * not-yet-swept data file was skipped, and each later sweep PR removed
 * its own files from the list (red first, then green after the rewrite).
 * Sweep 1/4 swept data/adventure.json + data/hub.json and the hardcoded
 * gameplay.js captions; sweep 2/4 swept data/items.json; sweep 3/4 swept
 * data/routes.json + data/quests.json + data/settings.json +
 * data/game-modes.json + data/campaigns.json and extended the guard to
 * the structured prose-block sub-fields (see PROSE_TEXT_PATHS); sweep
 * 4/4 swept the remaining nine files + site.json's hero/about, draining
 * PENDING to empty. The sweep is now complete site-wide: every data file
 * is SWEPT, and the PENDING list stays in the guard (empty) so the
 * two-way accounting below keeps any FUTURE data file honest.
 *
 * Scope of the scan, per swept file: the prose blocks (text, list items,
 * trailing, and the structured sub-fields the pages render: PROSE_TEXT_
 * PATHS), `meta.description` and the record's user-facing text fields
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
 * The not-yet-swept data files (issue #197). EMPTY since sweep 4/4:
 * that PR swept the last nine files (charms, followmons, gameshow,
 * pokedex, safari, site, timeofday, unique-mons, versions; incl.
 * site.json's hero/about). A file listed here would be skipped by the
 * scan below; the list stays (empty) so the accounting guard still
 * rejects any NEW data file that is neither claimed here nor swept.
 */
const PENDING = [];

/**
 * The data files swept by the #197 prose sweep: 1/4 adventure + hub,
 * 2/4 items, 3/4 routes/quests/settings/game-modes/campaigns, 4/4 the
 * remainder (charms, followmons, gameshow, pokedex, safari, site,
 * timeofday, unique-mons, versions) + site.json's hero/about. All 17
 * data files are covered; the sweep is complete site-wide.
 */
const SWEPT = [
  'adventure.json',
  'hub.json',
  'items.json',
  'routes.json',
  'quests.json',
  'settings.json',
  'game-modes.json',
  'campaigns.json',
  'charms.json',
  'followmons.json',
  'gameshow.json',
  'pokedex.json',
  'safari.json',
  'site.json',
  'timeofday.json',
  'unique-mons.json',
  'versions.json',
];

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
 * Sweep 3/4 fixed the settings notes, the game-modes rules and the
 * routes `differences`; sweep 4/4 fixed the last of these fields in the
 * swept files (safari short/steps, charms/gameshow differences, ...).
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

/**
 * The structured prose-block sub-fields the guard scans, as dotted paths
 * with the same `[]` semantics as RECORD_TEXT_PATHS (sweep 3/4: the
 * gap sweep 2 flagged but could not fix inside a style-only PR). They
 * mirror the user-facing strings of the search index's PROSE_STRUCTURED
 * allow-list (site/js/search-index.js): the settings `ladder` (its
 * `weather` note + tier labels), the routes `terrains` chips, `roll`
 * phase labels and `values` table cells, the hub `cycles` day/season
 * names, and `steps` should a prose block ever grow them. On top of the
 * search allow-list it covers the game-modes `eligibility` lists
 * (config.js ruleApplicationBlock renders their label/detail strings;
 * the search index does NOT fold them yet — flagged for its owner).
 * A prose block's `source` citation stays excluded (citations quote game
 * code), and its `heading` stays out like the record `name` labels:
 * titles, not prose. Paths that resolve to a non-string carry no prose
 * here and are skipped, exactly as for records.
 */
const PROSE_TEXT_PATHS = [
  'ladder.weather',
  'ladder.tiers[].label',
  'eligibility.fixed[].label',
  'eligibility.fixed[].detail',
  'eligibility.live[].label',
  'eligibility.live[].detail',
  'steps[]',
  'cycles.day[]',
  'cycles.season.phases[]',
  'roll[].phase',
  'values[].label',
  'values[].calm',
  'values[].average',
  'values[].tough',
  'terrains[]',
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
 * Resolve each dotted `field` against `holder` and push every string it
 * carries, labelled `<where> <field>` (indexed when one path yields
 * several values). Shared by the record scan (RECORD_TEXT_PATHS) and the
 * structured prose-block scan (PROSE_TEXT_PATHS).
 */
function pushTextPaths(push, where, holder, fields) {
  for (const field of fields) {
    const values = resolveTextPath(holder, field);
    values.forEach((text, i) => {
      push(values.length > 1 ? `${where} ${field}[${i}]` : `${where} ${field}`, text);
    });
  }
}

/**
 * Every user-facing prose target of one data file: meta.description, the
 * prose blocks (text + list items + trailing + the PROSE_TEXT_PATHS
 * structured sub-fields) and the record's text fields (RECORD_TEXT_
 * PATHS). `source` citations and record `name` labels ("Gym Leaders
 * (Badges 0–7)") are not swept prose and stay out.
 */
function proseTargets(file, data) {
  const targets = [];
  const push = (where, text) => {
    if (typeof text === 'string' && text.length > 0) targets.push([where, text]);
  };
  push(`${file} meta.description`, data.meta && data.meta.description);
  for (const block of Array.isArray(data.prose) ? data.prose : []) {
    const where = `${file} prose:${block.id}`;
    push(`${where} text`, block.text);
    if (Array.isArray(block.list)) {
      block.list.forEach((item, i) => push(`${where} list[${i}]`, item));
    }
    push(`${where} trailing`, block.trailing);
    pushTextPaths(push, where, block, PROSE_TEXT_PATHS);
  }
  for (const record of Array.isArray(data.records) ? data.records : []) {
    pushTextPaths(push, `${file} record:${record.id}`, record, RECORD_TEXT_PATHS);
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