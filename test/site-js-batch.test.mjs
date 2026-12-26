/**
 * Regression tests for the site-JS batch (issues #232-#245, #247):
 * node --test, zero deps, no DOM, no mocks. Each page / module is loaded
 * out of source into a fresh vm sandbox over the REAL data/*.json files
 * (optionally poisoned), following the config-escape / hub-escape /
 * pokedex-sprite harness pattern, and asserts the rendered end result —
 * never the implementation.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadData(id) {
  return JSON.parse(readFileSync(path.join(root, 'data', id + '.json'), 'utf8'));
}
function siteData() {
  return loadData('site');
}

/** Load modules into a sandbox whose window carries the given data map. */
function loadSandbox(dataById, modules, { timeout } = {}) {
  const win = { console };
  for (const [id, value] of Object.entries(dataById)) {
    win['ROGUE_DATA_' + id.toUpperCase()] = value;
  }
  win.location = { search: '?version=ex', hash: '', href: 'http://localhost/?version=ex', pathname: '/' };
  win.localStorage = { getItem: () => null, setItem: () => {} };
  win.history = { state: null, replaceState() {} };
  win.addEventListener = () => {};
  win.scrollTo = () => {};
  const main = { innerHTML: '', style: { setProperty() {} } };
  const byId = {};
  const sandbox = {
    window: win,
    document: {
      readyState: 'complete',
      addEventListener: () => {},
      querySelector: (sel) => (sel === 'main' ? main : null),
      querySelectorAll: () => [],
      getElementById: (id) => byId[id] ?? null,
    },
    console,
  };
  vm.createContext(sandbox);
  for (const mod of modules) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, {
      filename: mod + '.js',
      ...(timeout ? { timeout } : {}),
    });
  }
  return { main, byId, rogue: win.ROGUE, window: win, sandbox };
}

function renderPage(dataById, page, extraModules = []) {
  const ctx = loadSandbox(dataById, ['data', 'version', 'render', ...extraModules]);
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', page + '.js'), 'utf8'), ctx.sandbox, {
    filename: page + '.js',
  });
  return ctx;
}

/* #232 — safari: a pool slot-range parse failure must not render "null" */
test('#232 safari entry flow omits the pool block (no literal null) when the slot ranges do not parse', () => {
  // ARRANGE — the pool layout description no longer carries the ranges
  const safari = loadData('safari');
  safari.records.find((r) => r.id === 'pool-slot-layout').description = 'The pool layout is described in prose only.';

  // ACT
  const { main } = renderPage({ site: siteData(), safari }, 'safari');

  // ASSERT — entry events still render, and no "null" leaks into the markup
  assert.ok(main.innerHTML.includes('safari-entry-flow__event'), 'entry flow missing:\n' + main.innerHTML);
  assert.ok(!main.innerHTML.includes('null</div>'), 'literal null rendered in place of the pool block:\n' + main.innerHTML);
  assert.ok(!main.innerHTML.includes('>null<'), 'literal null rendered:\n' + main.innerHTML);
});

test('#232 safari real data still renders the 60-slot pool block', () => {
  // ARRANGE — the real safari.json
  // ACT
  const { main } = renderPage({ site: siteData(), safari: loadData('safari') }, 'safari');
  // ASSERT
  assert.equal((main.innerHTML.match(/safari-slots__cell"/g) || []).length, 60, 'real pool diagram must render 60 cells');
  assert.ok(main.innerHTML.includes('60 slots: 45 regular, 15 legendary'), 'pool block counts missing:\n' + main.innerHTML);
});

/* #233 — mechanics: a poisoned stack record must not hang / break the chart */
function mechanicsData(charms) {
  return {
    site: siteData(),
    charms,
    followmons: loadData('followmons'),
    gameshow: loadData('gameshow'),
    timeofday: loadData('timeofday'),
    'unique-mons': loadData('unique-mons'),
    campaigns: loadData('campaigns'),
    ai: loadData('ai'),
  };
}

test('#233 mechanics stack chart skips records with a missing, zero or non-finite stack', () => {
  // ARRANGE — poisoned charms: a zero `per` (Math.ceil(cap / 0) is
  // Infinity — an unbounded loop before the guard), a missing `per`,
  // and a string cap in `caps`
  const charms = loadData('charms');
  charms.records.push(
    { id: 'poison-zero-per', name: 'Poison Zero', category: 'charm', versions: ['vanilla', 'ex'], description: 'x', stack: { per: 0, cap: 90, unit: '%' } },
    { id: 'poison-no-per', name: 'Poison NoPer', category: 'charm', versions: ['vanilla', 'ex'], description: 'x', stack: { cap: 90, unit: '%' } },
    { id: 'poison-string-cap', name: 'Poison StringCap', category: 'charm', versions: ['vanilla', 'ex'], description: 'x', stack: { per: 10, caps: { vanilla: 90, ex: '150' } } },
  );

  // ACT — the vm timeout turns a hang into a test failure instead of
  // stalling the whole suite
  const ctx = loadSandbox(mechanicsData(charms), ['data', 'version', 'render']);
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', 'mechanics.js'), 'utf8'), ctx.sandbox, {
    filename: 'mechanics.js',
    timeout: 5000,
  });

  // ASSERT — the real 10 capped rows render, the poisoned rows do not
  assert.equal(
    (ctx.main.innerHTML.match(/class="stacks__row"/g) || []).length,
    10,
    'poisoned stack records must not produce chart rows:\n' + ctx.main.innerHTML,
  );
});

/* #245 — mechanics: the stacking caption derives its Grace caps from the data */
test('#245 mechanics stacking caption uses the Grace caps from the data, not hardcoded figures', () => {
  // ARRANGE — Grace caps moved away from the historical 90 / 150
  const charms = loadData('charms');
  for (const r of charms.records) {
    if (r.stack && r.stack.caps) r.stack.caps = { vanilla: 80, ex: 120 };
  }

  // ACT
  const { main } = renderPage(mechanicsData(charms), 'mechanics');

  // ASSERT — the caption names the data's caps and no longer the old ones
  const caption = main.innerHTML.match(/<p class="stacks__caption">([\s\S]*?)<\/p>/)?.[1] || '';
  assert.ok(caption, 'stacking caption missing:\n' + main.innerHTML);
  assert.ok(caption.includes('Vanilla 80'), 'caption must derive the Vanilla Grace cap from the data:\n' + caption);
  assert.ok(caption.includes('EX 120'), 'caption must derive the EX Grace cap from the data:\n' + caption);
  assert.ok(!caption.includes('Vanilla 90') && !caption.includes('EX 150'), 'caption still hardcodes 90 / 150:\n' + caption);
});

/* #239 — items: records without an id / versions array must not throw */
test('#239 items page renders despite records missing id or versions', () => {
  // ARRANGE — a record with no versions array, a record with no id, and a null entry
  const items = loadData('items');
  items.records.push(
    { name: 'Poison NoVersions', category: 'berries', effect: 'A poisoned record.' },
    { name: 'Poison NoId', category: 'berries', versions: ['ex'], effect: 'A poisoned record.' },
    null,
  );

  // ACT
  const { main, rogue } = renderPage({ site: siteData(), items }, 'items', ['search-index']);

  // ASSERT — the real stream still renders and the page re-renders on toggle
  assert.ok(main.innerHTML.includes('class="items-result"'), 'items page did not render:\n' + main.innerHTML);
  rogue.setVersion('vanilla');
  assert.ok(main.innerHTML.includes('class="items-result"'), 'items page did not re-render under Vanilla:\n' + main.innerHTML);
});

/* #240 — config: per-version options win over a top-level options list */
test('#240 config range card prefers optionsByVersion for the active build', () => {
  // ARRANGE — the Pokédex-variant range carries BOTH a top-level list
  // and per-version lists
  const settings = loadData('settings');
  const range = settings.records.find((r) => r.id === 'range-pokedex-variant');
  range.options = ['TopOnly'];
  range.optionsByVersion = { vanilla: ['VanillaOne', 'VanillaTwo'], ex: ['ExOne', 'ExTwo', 'ExThree'] };

  // ACT — render at EX
  const { main } = renderPage({ site: siteData(), settings, 'game-modes': loadData('game-modes'), campaigns: loadData('campaigns') }, 'config');

  // ASSERT — the EX list renders, the top-level list does not
  assert.ok(main.innerHTML.includes('ExOne') && main.innerHTML.includes('ExThree'), 'per-version options missing:\n' + main.innerHTML);
  assert.ok(!main.innerHTML.includes('TopOnly'), 'top-level options wrongly preferred over optionsByVersion:\n' + main.innerHTML);
});

/* #241 — quests: unlisted display groups are appended, not dropped */
test('#241 quests page renders a record whose group is not in display_groups', () => {
  // ARRANGE — a quest in a group the data's display_groups does not declare
  const quests = loadData('quests');
  quests.records.push({
    id: 'poison-unlisted',
    name: 'Unlisted Quest',
    versions: ['vanilla', 'ex'],
    display_group: 'secret_group',
    description: 'A quest in an undeclared group.',
  });

  // ACT
  const { main } = renderPage({ site: siteData(), quests }, 'quests', ['search-index']);

  // ASSERT — the group (title derived from its id) and its card render
  assert.ok(main.innerHTML.includes('id="quest-secret_group"'), 'unlisted group section missing:\n' + main.innerHTML);
  assert.ok(main.innerHTML.includes('Secret Group'), 'unlisted group title must come from ROGUE.groupTitle:\n' + main.innerHTML);
  assert.ok(main.innerHTML.includes('rec-quests-poison-unlisted'), 'unlisted quest card missing:\n' + main.innerHTML);
});

/* #242 — gameplay: weight-bar widths clamp to 100% */
test('#242 gameplay placement bar width clamps at 100% for over-scale weights', () => {
  // ARRANGE — a weight bar above the 0–200 scale
  const adventure = loadData('adventure');
  const legendary = adventure.records.find((r) => r.id === 'room-legendary');
  legendary.placement.bars[0].v = 400;

  // ACT
  const { main } = renderPage({ site: siteData(), adventure, hub: loadData('hub'), safari: loadData('safari') }, 'gameplay');

  // ASSERT — no bar exceeds the track
  assert.ok(!main.innerHTML.includes('width:200%'), 'weight bar width not clamped:\n' + main.innerHTML);
  assert.ok(main.innerHTML.includes('width:100%'), 'clamped bar should fill the track:\n' + main.innerHTML);
});

/* #244 — search-index: haystacks never contain the literal word "undefined" */
test('#244 search haystacks omit missing dexNum and non-string interaction fields', () => {
  // ARRANGE — a pokedex record with no dexNum, an item with non-string
  // interaction fields
  const ctx = loadSandbox({ site: siteData() }, ['data', 'render', 'search-index']);
  const rogue = ctx.rogue;

  // ACT
  const noDex = rogue.pokedexSearchText({ name: 'Testmon' });
  const withDex = rogue.pokedexSearchText({ name: 'Testmon', dexNum: 25 });
  const itemText = rogue.itemsSearchText({ name: 'Test Item', interactions: [{ with: undefined, effect: undefined }, { with: 'Berry', effect: 'Heals' }] });

  // ASSERT — no "undefined" token, real values still present
  assert.ok(!/\bundefined\b/.test(noDex), 'missing dexNum leaked "undefined" into the haystack: ' + noDex);
  assert.ok(withDex.includes('25'), 'a numeric dexNum must still be searchable: ' + withDex);
  assert.ok(!/\bundefined\b/.test(itemText), 'non-string interaction fields leaked "undefined": ' + itemText);
  assert.ok(itemText.includes('berry') && itemText.includes('heals'), 'real interaction fields must stay searchable: ' + itemText);
});

/* #238 — search-index: a missing edition side falls through to the union text */
test('#238 searchQuery does not throw when an entry is missing an edition haystack', () => {
  // ARRANGE — a split entry carrying only its Vanilla edition, queried
  // under EX (both edition lookups must be guarded)
  const ctx = loadSandbox({ site: siteData() }, ['data', 'render', 'search-index']);
  const vanillaEd = {
    text: 'alpha vanilla edition',
    textCase: 'Alpha Vanilla Edition',
    foldedText: 'alpha vanilla edition',
    foldMap: Array.from({ length: 22 }, (_, i) => i),
    tokens: ['alpha', 'vanilla', 'edition'],
    tokenPos: [0, 6, 14],
  };
  const entry = {
    id: 'rec-test-alpha',
    title: 'Alpha',
    titleLower: 'alpha',
    text: 'alpha union text',
    textCase: 'Alpha Union Text',
    page: './index',
    anchor: '',
    versions: ['vanilla', 'ex'],
    editions: { vanilla: vanillaEd },
  };

  // ACT
  const found = ctx.rogue.searchQuery([entry], 'alpha', 'ex');

  // ASSERT — the union result survives, unlabelled, instead of throwing
  assert.equal(found.total, 1, 'the union match must still be returned');
  assert.equal(found.results[0].text, 'alpha union text', 'missing editions must fall through with the union text');
  assert.equal(found.results[0].crossVersion, undefined, 'no cross-version label without edition data');
});

/* #247 — render: a badge with no resolvable label falls back to "Both" */
test('#247 badge with an empty versions array renders the Both fallback, not an empty badge', () => {
  // ARRANGE — site labels present but no entry for the record's (empty) version
  const ctx = loadSandbox({ site: { versions: { labels: { vanilla: 'Vanilla', ex: 'EX', both: 'Both' } } } }, ['render']);

  // ACT
  const html = ctx.rogue.badge({});

  // ASSERT — badgeClass says "both" for a version-less record, so the label must not be empty
  assert.equal(html, '<span class="badge badge--both">Both</span>');
});

/* #235 — pokedex: the onChange radar-compare reset must not throw when
   the compare record has lost its `versions` array. The harness mirrors
   test/pokedex-sprite.test.mjs's fake DOM, plus a #dex-radar container
   whose click handler picks the compare species. */
function renderPokedexDetail(pokedex) {
  const errors = [];
  const makeEl = () => ({
    innerHTML: '', textContent: '', hidden: false, style: { setProperty() {} },
    listeners: {}, addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); },
    querySelector: () => null, focus() {},
  });
  const byId = { 'dex-grid': makeEl(), 'dex-count': makeEl(), 'dex-pager': makeEl(), 'dex-empty': makeEl(), 'dex-radar': makeEl(), 'dex-radar-compare': makeEl(), 'dex-radar-compare-list': makeEl() };
  byId['dex-radar-compare'].value = '';
  const main = makeEl();
  const recordingConsole = { error: (...a) => errors.push(a.map(String).join(' ')), log() {}, warn() {} };
  const win = {
    ROGUE_DATA_SITE: siteData(),
    ROGUE_DATA_POKEDEX: pokedex,
    console: recordingConsole,
    location: { search: '?version=ex', hash: '#rec-pokedex-alpha', href: 'http://localhost/?version=ex#rec-pokedex-alpha', pathname: '/' },
    localStorage: { getItem: () => null, setItem: () => {} },
    history: { state: null, replaceState() {} },
    addEventListener() {},
  };
  const sandbox = {
    window: win,
    document: {
      readyState: 'complete',
      addEventListener: () => {},
      querySelector: (sel) => (sel === 'main' ? main : null),
      querySelectorAll: () => [],
      getElementById: (id) => byId[id] ?? null,
    },
    console: recordingConsole,
  };
  vm.createContext(sandbox);
  for (const mod of ['data', 'version', 'render', 'search-index']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, { filename: mod + '.js' });
  }
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', 'pokedex.js'), 'utf8'), sandbox, { filename: 'pokedex.js' });
  return { main, byId, errors, rogue: win.ROGUE };
}

test('#235 pokedex version toggle does not throw when the radar-compare record lacks a versions array', () => {
  // ARRANGE — two species at EX; open the alpha detail and pick beta as
  // the radar compare through the real click handler
  const stats = { hp: 10, attack: 10, defense: 10, 'special-attack': 10, 'special-defense': 10, speed: 10 };
  const pokedex = {
    meta: { id: 'pokedex', title: 'Pokédex' },
    records: [
      { id: 'alpha', name: 'Alpha', dexNum: 1, versions: ['vanilla', 'ex'], types: ['Normal'], region: 'Hoenn', description: 'Alpha.', forms: [], stats },
      { id: 'beta', name: 'Beta', dexNum: 2, versions: ['vanilla', 'ex'], types: ['Normal'], region: 'Hoenn', description: 'Beta.', forms: [], stats },
    ],
    prose: [],
    typeChart: { types: ['Normal'], mult: [[1]] },
  };
  const { byId, errors, rogue } = renderPokedexDetail(pokedex);
  const click = byId['dex-radar'].listeners.click?.[0];
  assert.equal(typeof click, 'function', 'radar click handler was not bound');
  click({ target: { getAttribute: (k) => (k === 'data-id' ? 'beta' : null) } });

  // ACT — the compare record loses its versions array, then toggle
  pokedex.records[1].versions = undefined;
  rogue.setVersion('vanilla');

  // ASSERT — no listener error, and the page re-rendered under Vanilla
  assert.deepEqual(errors, [], 'onChange must not throw on a versions-less compare record');
  assert.equal(rogue.version, 'vanilla');
});

test('#247 badge with an unknown version renders the Both fallback', () => {
  // ARRANGE — a version id the labels do not know (badgeClass falls back to badge--both)
  const ctx = loadSandbox({ site: { versions: { labels: { vanilla: 'Vanilla', ex: 'EX', both: 'Both' } } } }, ['render']);

  // ACT
  const html = ctx.rogue.badge({ versions: ['unknown'] });

  // ASSERT
  assert.equal(html, '<span class="badge badge--both">Both</span>');
});
