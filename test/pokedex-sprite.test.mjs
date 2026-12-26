/**
 * Regression test for the unvalidated sprite path components in
 * site/js/pages/pokedex.js `spriteSrc()` / `formSpriteSrc()` (audit
 * SITE-08): a record id or form sprite carrying `../` must never reach
 * an <img> src. node --test, zero deps, no DOM, no mocks: loads data.js,
 * version.js, render.js and search-index.js then pages/pokedex.js into
 * a fresh vm sandbox with a fake window (real site.json, synthetic
 * one-record pokedex data) and a minimal fake document whose
 * #dex-grid / #dex-count / #dex-pager record the updateBrowse() output.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeElement() {
  return { innerHTML: '', textContent: '', hidden: false, addEventListener() {} };
}

function renderPokedexPage(pokedex) {
  const main = { innerHTML: '', style: { setProperty() {} } };
  const grid = makeElement();
  const count = makeElement();
  const pager = makeElement();
  const empty = makeElement();
  const byId = { 'dex-grid': grid, 'dex-count': count, 'dex-pager': pager, 'dex-empty': empty };
  const win = {
    ROGUE_DATA_SITE: JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8')),
    ROGUE_DATA_POKEDEX: pokedex,
    console,
    location: { search: '?version=ex', hash: '', href: 'http://localhost/?version=ex' },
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
    console,
  };
  vm.createContext(sandbox);
  for (const mod of ['data', 'version', 'render', 'search-index']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, {
      filename: mod + '.js',
    });
  }
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', 'pokedex.js'), 'utf8'), sandbox, {
    filename: 'pokedex.js',
  });
  return { main, grid, rogue: win.ROGUE };
}

function basePokedex(record) {
  return {
    meta: { id: 'pokedex', title: 'Pokédex' },
    records: [record],
    prose: [],
    typeChart: { types: ['Normal'], mult: [[1]] },
  };
}

test('a record id with a traversal segment never reaches a tile sprite src', () => {
  // ARRANGE — a poisoned record id and form sprite, both carrying ../ segments
  const pokedex = basePokedex({
    id: '../secret',
    name: 'Testmon',
    dexNum: 1,
    versions: ['vanilla', 'ex'],
    types: ['Normal'],
    region: 'Hoenn',
    description: 'A synthetic test species.',
    forms: [{ name: 'Bad Form', functional: true, sprite: '../../secret' }],
  });

  // ACT
  const { grid } = renderPokedexPage(pokedex);

  // ASSERT — both tiles render (2 entries), but with no valid sprite stem
  // the <img> is omitted entirely: never a traversal src, never src=""
  assert.equal((grid.innerHTML.match(/<a class="dex-tile/g) || []).length, 2, 'expected base + form tiles:\n' + grid.innerHTML);
  assert.ok(!grid.innerHTML.includes('<img'), 'invalid sprite stem must omit the <img> tag:\n' + grid.innerHTML);
  assert.ok(!grid.innerHTML.includes('src=""'), 'empty src emitted:\n' + grid.innerHTML);
  assert.ok(!grid.innerHTML.includes('src="../') && !grid.innerHTML.includes('src="../../'), 'traversal reached a sprite src:\n' + grid.innerHTML);
});

test('a poisoned record id emits no <img src=""> for its tile', () => {
  // ARRANGE — a traversal-carrying record id, no forms
  const pokedex = basePokedex({
    id: '../secret',
    name: 'Testmon',
    dexNum: 1,
    versions: ['vanilla', 'ex'],
    types: ['Normal'],
    region: 'Hoenn',
    description: 'A synthetic test species.',
    forms: [],
  });

  // ACT
  const { grid } = renderPokedexPage(pokedex);

  // ASSERT — the tile still renders, but with the sprite tag omitted
  assert.equal((grid.innerHTML.match(/<a class="dex-tile/g) || []).length, 1, 'expected one tile:\n' + grid.innerHTML);
  assert.ok(!grid.innerHTML.includes('<img src=""'), 'empty-src <img> emitted for a poisoned id:\n' + grid.innerHTML);
  assert.ok(!grid.innerHTML.includes('src=""'), 'empty src emitted:\n' + grid.innerHTML);
  assert.ok(!grid.innerHTML.includes('src="../') && !grid.innerHTML.includes('src="../../'), 'traversal reached a sprite src:\n' + grid.innerHTML);
});

test('a bad form sprite falls back to the base record sprite', () => {
  // ARRANGE — a valid record id with a traversal-carrying form sprite
  const pokedex = basePokedex({
    id: 'testmon',
    name: 'Testmon',
    dexNum: 1,
    versions: ['vanilla', 'ex'],
    types: ['Normal'],
    region: 'Hoenn',
    description: 'A synthetic test species.',
    forms: [{ name: 'Bad Form', functional: true, sprite: '../secret' }],
  });

  // ACT
  const { grid } = renderPokedexPage(pokedex);

  // ASSERT — the form tile uses the base sprite, never the poisoned form sprite
  assert.ok(grid.innerHTML.includes('src="./assets/pokemon/testmon.png"'), 'base sprite fallback missing:\n' + grid.innerHTML);
  const srcs = [...grid.innerHTML.matchAll(/<img[^>]* src="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(srcs.every((src) => !src.includes('..')), 'poisoned form sprite reached a tile: ' + srcs.join(', '));
});
