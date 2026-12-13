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
 * PENDING to empty: the DATA-FILE sweep is complete, every data file is
 * SWEPT, and the PENDING list stays in the guard (empty) so the two-way
 * accounting below keeps any FUTURE data file honest.
 *
 * The data-file sweep alone was NOT site-wide coverage (the review of the
 * #197 sweep PRs found user-facing em-dashes surviving outside it), so the
 * guard's scope now spans every layer the ban applies to:
 *   (a) the data layer above (data/*.json prose + record text, field-
 *       targeted, `source` citations excluded);
 *   (b) ALL of site/js (recursively, every .js file), WHOLE FILE, code
 *       comments included (one simple rule, no string-literal parsing) in
 *       both the literal U+2014/U+2015 form AND the \u2014/\u2015 escape
 *       form (escapes render as em-dashes in the browser, e.g. the
 *       count-line joiner that was in search.js);
 *   (c) ALL of site/*.html (the 12 shells), WHOLE FILE, comments and the
 *       no-JS fallback copy included, literal characters plus the
 *       &mdash;/&#8212;/&#x2014;/&#x2015; entity form;
 *   (d) data/site.json's USER-FACING strings (search.* palette copy,
 *       pages.*.description + title, hero, footer, prose.about, ...),
 *       walked recursively with `source` citations and `_`-prefixed
 *       developer annotations (`_comment`) excluded.
 * En-dashes (U+2013) are NOT flagged in any layer: ranges like "0–5" and
 * "1–3 lanes" are the repo's standard range typography.
 *
 * Scope of the DATA-FILE scan, per swept file: the prose blocks (text,
 * list items, trailing, and the structured sub-fields the pages render:
 * PROSE_TEXT_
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
 * Plain file reads (data/*.json + site/js + site/*.html), no mocks, no
 * server, no deps (node:test).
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
 * data files are covered by the DATA-FILE sweep; the site-wide scope
 * guard (the JS/shell/site.json-string tests at the bottom of this file)
 * extends the same ban to the layers the data sweep never read.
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

const JS_DIR = path.join(ROOT, 'site', 'js');
const SITE_DIR = path.join(ROOT, 'site');

/** Every .js file under site/js, recursively (site/vendor/ is NOT under
 * site/js, so the vendored three.js is never in scope). */
function siteJsFiles(dir = JS_DIR) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...siteJsFiles(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

/** The 12 top-level page shells, site/*.html. */
function shellFiles() {
  return readdirSync(SITE_DIR)
    .filter((f) => f.endsWith('.html'))
    .sort()
    .map((f) => path.join(SITE_DIR, f));
}

/**
 * Every line of `text` that matches `re`, labelled `<file>:L<line>` with a
 * ±40-char snippet, for a failure message that points straight at the hit.
 */
function emDashLineHits(file, text, re) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    const m = line.match(re);
    if (m) {
      const at = m.index;
      hits.push(`${file}:L${i + 1}: …${line.slice(Math.max(0, at - 40), at + 41)}…`);
    }
  });
  return hits;
}

/**
 * Collect every USER-FACING string of the parsed site.json, depth-first.
 * Excluded: any key named `source` (citations quote game code and carry
 * the repo's own typography) and any `_`-prefixed key (developer-only
 * annotations like `_comment`). Everything else is user-facing copy: the
 * search palette strings, the page titles/descriptions, the hero, the
 * footer, the about prose, the version labels, ... Numbers/booleans carry
 * no prose and are skipped.
 */
function siteJsonStrings(value, key, out) {
  if (key === 'source' || key.startsWith('_')) return;
  if (typeof value === 'string') {
    out.push([key || '(root)', value]);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v) => siteJsonStrings(v, '', out));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) siteJsonStrings(v, k, out);
  }
}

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

test('every site/js file is em-dash free, whole file (code comments included; literal or \\u2014 escape form)', () => {
  // ARRANGE — the site's own JS (site/vendor/ is outside site/js, so the
  // vendored three.js is never scanned); the ban covers BOTH forms an
  // em-dash can take in source: the literal character and the \u2014 escape
  // (which the browser renders as the character, e.g. the count-line joiner)
  const files = siteJsFiles();
  assert.ok(files.length >= 15, `expected the site's shared + page JS under site/js (found ${files.length} files)`);
  const re = /[\u2014\u2015]|\\u2014|\\u2015/;

  // ACT — scan every line of every file (no string-literal parsing: a
  // comment's em-dash is still an em-dash in the shipped file)
  const hits = [];
  for (const file of files) {
    hits.push(...emDashLineHits(path.relative(ROOT, file), readFileSync(file, 'utf8'), re));
  }

  // ASSERT — zero hits, whole file
  assert.deepEqual(
    hits,
    [],
    'em-dashes in site/js (literal U+2014/U+2015 or \\u2014/\\u2015 escape; code comments count):\n  ' +
      hits.join('\n  ')
  );
});

test('every site/*.html shell is em-dash free, whole file (comments + no-JS fallback copy included)', () => {
  // ARRANGE — the 12 shells (disclosure.test.mjs pins the exact set; here
  // any html under site/ is in scope, comments and fallback copy included);
  // the entity forms (&mdash; etc.) are the HTML way of writing the same glyph
  const files = shellFiles();
  assert.ok(files.length >= 12, `expected the 12 page shells under site/ (found ${files.length})`);
  const re = /[\u2014\u2015]|&mdash;|&#8212;|&#x2014;|&#x2015;/i;

  // ACT + ASSERT — zero hits, whole file
  const hits = [];
  for (const file of files) {
    hits.push(...emDashLineHits(path.relative(ROOT, file), readFileSync(file, 'utf8'), re));
  }
  assert.deepEqual(
    hits,
    [],
    'em-dashes in site/*.html (literal, entity, comment or fallback copy):\n  ' + hits.join('\n  ')
  );
});

test('data/site.json user-facing strings are em-dash free (search copy, page descriptions, hero, footer, ...)', () => {
  // ARRANGE — every user-facing string of the parsed file (`source`
  // citations and `_`-prefixed developer annotations excluded; the parsed
  // values already decode any \u2014 escape, so one character test suffices)
  const data = JSON.parse(readFileSync(path.join(DATA_DIR, 'site.json'), 'utf8'));
  const strings = [];
  siteJsonStrings(data, '', strings);

  // non-vacuity: a walk that yields almost nothing means the scan shape
  // drifted away from the file, which would pass silently
  assert.ok(strings.length >= 40, `the site.json walk yielded only ${strings.length} user-facing strings — the guard went vacuous`);

  // ACT — flag every user-facing string carrying an em-dash
  const hits = [];
  for (const [key, text] of strings) {
    if (hasEmDash(text)) {
      const m = text.match(/.{0,40}[\u2014\u2015].{0,40}/);
      hits.push(`${key}: …${m[0]}…`);
    }
  }

  // ASSERT — zero hits across every user-facing string
  assert.deepEqual(
    hits,
    [],
    'em-dashes in data/site.json user-facing strings (search.*, pages.*, hero, footer, prose):\n  ' +
      hits.join('\n  ')
  );
});