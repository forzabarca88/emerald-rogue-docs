/**
 * Regression test for the unescaped search query in site/js/pages/items.js
 * `resultCopy()` (audit SITE-05): the live-typing path sets the result
 * line via textContent, but `ROGUE.onChange(renderAll)` rebuilds the
 * whole page through innerHTML on a version toggle, echoing the query
 * raw. node --test, zero deps, no DOM, no mocks: loads data.js,
 * version.js, render.js, search-index.js then pages/items.js into a
 * fresh vm sandbox with a fake window (real data/*.json on disk) and a
 * minimal fake document whose #items-search input records its `input`
 * listener. A poisoned query typed into the input, followed by a
 * version toggle, must render only as escaped entities.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PAYLOAD = '<img src=x onerror="window.__xss=1">';
const PAYLOAD_ESCAPED = '&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;';

function makeInput() {
  return {
    value: '',
    listeners: {},
    addEventListener(type, fn) {
      (this.listeners[type] ??= []).push(fn);
    },
  };
}

/** Render the items page in a fresh vm sandbox. Returns the fake main, input and ROGUE. */
function renderItemsPage() {
  const main = { innerHTML: '', style: { setProperty() {} } };
  const input = makeInput();
  const result = { textContent: '' };
  const win = {
    ROGUE_DATA_SITE: JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8')),
    ROGUE_DATA_ITEMS: JSON.parse(readFileSync(path.join(root, 'data', 'items.json'), 'utf8')),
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
      getElementById: (id) => (id === 'items-search' ? input : id === 'items-result' ? result : null),
    },
    console,
  };
  vm.createContext(sandbox);
  for (const mod of ['data', 'version', 'render', 'search-index']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, {
      filename: mod + '.js',
    });
  }
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', 'items.js'), 'utf8'), sandbox, {
    filename: 'items.js',
  });
  return { main, input, result, rogue: win.ROGUE };
}

test('a poisoned search query is inert when a version toggle re-renders the items page', () => {
  // ARRANGE — the page renders at EX with an empty query
  const { main, input, rogue } = renderItemsPage();
  assert.equal(rogue.version, 'ex');
  assert.ok(main.innerHTML.includes('class="items-result"'), 'items page did not render:\n' + main.innerHTML);
  assert.equal((input.listeners.input || []).length, 1, 'search input listener was not bound');

  // ACT — type a live-HTML payload into the search box, then toggle the version
  input.value = PAYLOAD;
  input.listeners.input[0]();
  rogue.setVersion('vanilla');

  // ASSERT — the innerHTML re-render carries the payload only as escaped entities
  assert.equal(rogue.version, 'vanilla');
  assert.ok(main.innerHTML.includes('class="items-result"'), 'items page did not re-render:\n' + main.innerHTML);
  assert.ok(
    main.innerHTML.includes('No items match \u201C' + PAYLOAD_ESCAPED + '\u201D.'),
    'poisoned query must appear escaped in the result line:\n' + main.innerHTML,
  );
  assert.ok(!main.innerHTML.includes(PAYLOAD), 'raw payload found — unescaped interpolation:\n' + main.innerHTML);
  assert.ok(!/<img[\s>]/.test(main.innerHTML), 'raw <img> tag in re-rendered output:\n' + main.innerHTML);
});

test('live typing writes the RAW query to #items-result via textContent while the innerHTML path stays escaped', () => {
  // ARRANGE — the page renders at EX with an empty query
  const { main, input, result, rogue } = renderItemsPage();
  assert.equal(rogue.version, 'ex');
  assert.ok(main.innerHTML.includes('class="items-result"'), 'items page did not render:\n' + main.innerHTML);

  // ACT — type a poisoned payload (the live-typing path: update() sets textContent)
  input.value = PAYLOAD;
  input.listeners.input[0]();

  // ASSERT — textContent carries the query RAW (escaping it here would
  // display literal &lt; etc.); the payload is inert as text, not entities
  assert.equal(
    result.textContent,
    'No items match \u201C' + PAYLOAD + '\u201D.',
    'update() must assign the raw query via textContent:\n' + result.textContent,
  );
  assert.ok(!result.textContent.includes(PAYLOAD_ESCAPED), 'double-escaped query in textContent:\n' + result.textContent);

  // ACT — re-render through innerHTML (version toggle)
  rogue.setVersion('vanilla');

  // ASSERT — the innerHTML path carries the payload only as escaped entities
  assert.ok(
    main.innerHTML.includes('No items match \u201C' + PAYLOAD_ESCAPED + '\u201D.'),
    'poisoned query must appear escaped in the innerHTML result line:\n' + main.innerHTML,
  );
  assert.ok(!main.innerHTML.includes(PAYLOAD), 'raw payload found in innerHTML render:\n' + main.innerHTML);
});

test('an ordinary search query survives a version toggle unchanged', () => {
  // ARRANGE — the page renders at EX
  const { main, input, rogue } = renderItemsPage();

  // ACT — type a normal query, then toggle the version
  input.value = 'Potion';
  input.listeners.input[0]();
  rogue.setVersion('vanilla');

  // ASSERT — the result line still names the query verbatim
  assert.ok(main.innerHTML.includes('items match \u201CPotion\u201D'), 'query lost or altered on re-render:\n' + main.innerHTML);
  assert.ok(!main.innerHTML.includes('&lt;'), 'unexpected entities for an ordinary query:\n' + main.innerHTML);
});
