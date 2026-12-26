/**
 * Regression test for the unescaped day/season caption in
 * site/js/pages/hub.js `cycleStrip()` (audit SITE-06): the cycle rows
 * escape each phase, but the visible caption joined the raw phases and
 * `season.days`. node --test, zero deps, no DOM, no mocks: loads
 * data.js, version.js and render.js then pages/hub.js into a fresh vm
 * sandbox with a fake window (real data/*.json on disk, hub poisoned)
 * and a minimal fake document recording <main>'s innerHTML. The
 * poisoned caption must render only as escaped entities.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const DAY_PAYLOAD = '<img src=x onerror="window.__xss=1">';
const SEASON_PAYLOAD = '<svg onload="window.__xss=2">';
const DAYS_PAYLOAD = '2<img src=x onerror="window.__xss=3">';

function renderHubPage(hub) {
  const main = { innerHTML: '' };
  const win = {
    ROGUE_DATA_SITE: JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8')),
    ROGUE_DATA_HUB: hub,
    console,
    location: { search: '?version=ex', hash: '' },
    localStorage: { getItem: () => null, setItem: () => {} },
    addEventListener() {},
  };
  const sandbox = {
    window: win,
    document: {
      readyState: 'complete',
      addEventListener: () => {},
      querySelector: (sel) => (sel === 'main' ? main : null),
      querySelectorAll: () => [],
      getElementById: () => null,
    },
    console,
  };
  vm.createContext(sandbox);
  for (const mod of ['data', 'version', 'render']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, {
      filename: mod + '.js',
    });
  }
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', 'hub.js'), 'utf8'), sandbox, {
    filename: 'hub.js',
  });
  return { html: main.innerHTML, rogue: win.ROGUE };
}

function poisonedHub() {
  const hub = JSON.parse(readFileSync(path.join(root, 'data', 'hub.json'), 'utf8'));
  const entry = hub.prose.find((p) => p.id === 'time-weather-season');
  entry.cycles.day = [DAY_PAYLOAD, 'Day'];
  entry.cycles.season.phases = [SEASON_PAYLOAD];
  entry.cycles.season.days = DAYS_PAYLOAD;
  return hub;
}

test('a poisoned cycles caption is inert in the rendered hub page', () => {
  // ARRANGE — the poisoned build: day phase, season phase and season.days carry markup
  const hub = poisonedHub();

  // ACT
  const { html } = renderHubPage(hub);

  // ASSERT — the caption renders with every data-derived part escaped
  const captionMatch = html.match(/<p class="hub-cycles__caption">([\s\S]*?)<\/p>/);
  assert.ok(captionMatch, 'cycle caption missing:\n' + html);
  const caption = captionMatch[1];
  assert.ok(caption.includes('&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;'), 'day phase not escaped in caption:\n' + caption);
  assert.ok(caption.includes('&lt;svg onload=&quot;window.__xss=2&quot;&gt;'), 'season phase not escaped in caption:\n' + caption);
  assert.ok(caption.includes('2&lt;img src=x onerror=&quot;window.__xss=3&quot;&gt;'), 'season.days not escaped in caption:\n' + caption);
  assert.ok(!/<img[\s>]/.test(caption) && !/<svg[\s>]/.test(caption), 'raw payload tags in caption:\n' + caption);
});

test('the real (unpoisoned) hub page renders the caption unchanged', () => {
  // ARRANGE — the real hub.json cycles
  const hub = JSON.parse(readFileSync(path.join(root, 'data', 'hub.json'), 'utf8'));

  // ACT
  const { html } = renderHubPage(hub);

  // ASSERT — the caption reads the real phases and day count verbatim
  assert.ok(
    html.includes('The day cycles Dawn \u2192 Day \u2192 Dusk \u2192 Night and the year through Spring \u2192 Summer \u2192 Autumn \u2192 Winter, each lasting 2 in-game days.'),
    'unpoisoned caption altered:\n' + html,
  );
});
