/**
 * The Pokedex analytics visualisation (issue #100, PR 4b; node --test,
 * zero deps; Playwright resolved by the harness) — the static-SVG BASE-STAT
 * RADAR the page renders from the records' version-scoped stats.
 *
 *   The BASE-STAT RADAR (#dex-radar, in the species detail, under the stat
 *   bars) — a six-axis polygon (HP/ATK/DEF/SP.A/SP.D/SPE, 0–255 scale,
 *   4 ring guides) in the build's emerald, plus an optional COMPARE polygon
 *   (gold) from the .dex-radar__compare species TYPEAHEAD (issue #110 — a
 *   search input over the active build's dex: accent-insensitive substring
 *   on the shared pokedex haystacks, name-first ranked, a bounded row list).
 *   ONE delegated pointerover listener on the container (the six invisible
 *   hit sectors carry data-axis — pointerover fires for hover AND tap)
 *   writes the mono caption "<STAT>: <value>[ vs <compare>]" — the last axis
 *   read, never auto-cleared.
 *
 * The page's SECOND analytics visualisation — the issue-#100 type matchup
 * heatmap that used to live here — is gone: issue #179 deleted the grid and
 * replaced it with the .dex-match readout (the per-species detail field +
 * the overview lens), whose contract lives in test/ui/pokedex-matchups.test.mjs.
 * This file therefore covers the radar and the 360px page-fit contract only.
 *
 * The block is STATIC SVG (no animation, no transitions —
 * reduced-motion-safe by construction); every version-scoped read (the
 * radar's stats, the option lists) goes through the active build, so a live
 * toggle re-renders it.
 *
 * Every expectation is derived from data/pokedex.json at load — never
 * hardcoded from memory: the records' version-scoped stats and the page's
 * radar geometry re-implemented (same constants) and caption format
 * re-implemented. The fixture guards fail loudly on a degenerate choice (a
 * compare species present in BOTH builds for the survival case, an EX-ONLY
 * one for the re-render-reset case, a detail species whose radar polygon
 * genuinely differs between the builds).
 *
 * Coverage:
 *   1. radar (EX detail) — the derived main polygon (ring/axis/sector
 *      counts), the compare typeahead (empty input by default; a typed
 *      fragment shows a bounded filtered row list containing the species —
 *      not the full dex), the legend, the default caption, no compare polygon.
 *   2. radar compare — picking a typeahead row renders the derived second
 *      polygon, the two-key legend, and the "vs" caption on a sector
 *      pointerover.
 *   3. radar version scope — the polygon re-reads the Vanilla overlay
 *      (derived different points) and the EX-only compare resets (the
 *      typeahead is cleared).
 *   4. 360px — neither the overview nor the detail overflows the page.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const dex = JSON.parse(readFileSync(path.join(root, 'data', 'pokedex.json'), 'utf8'));
const records = Array.isArray(dex.records) ? dex.records : [];
if (records.length === 0) throw new Error('data/pokedex.json: no records');
const byId = {};
for (const r of records) byId[r.id] = r;

const recordsOf = (version) => records.filter((r) => Array.isArray(r.versions) && r.versions.includes(version));
const exRecords = recordsOf('ex');

/* The version-scoped stats (the page's dexVariant overlay rule). */
const variantOf = (r, version, field) =>
  version === 'vanilla' && r.vanilla && typeof r.vanilla === 'object' && r.vanilla[field] !== undefined ? r.vanilla[field] : r[field];
const statsOf = (r, version) => variantOf(r, version, 'stats') || {};

/* The radar geometry (the page's RADAR_GEOM/RADAR_AXES — mirrored). */
const RADAR = { cx: 150, cy: 150, r: 96, max: 255 };
const RADAR_AXES = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const RADAR_LABELS = { hp: 'HP', atk: 'ATK', def: 'DEF', spa: 'SP.A', spd: 'SP.D', spe: 'SPE' };
function radarPolyPointsOf(stats) {
  return RADAR_AXES.map((k, i) => {
    let v = Number(stats ? stats[k] : 0);
    if (!Number.isFinite(v) || v < 0) v = 0;
    if (v > RADAR.max) v = RADAR.max;
    const a = ((-90 + i * 60) * Math.PI) / 180;
    const r = (v / RADAR.max) * RADAR.r;
    return (RADAR.cx + r * Math.cos(a)).toFixed(1) + ',' + (RADAR.cy + r * Math.sin(a)).toFixed(1);
  }).join(' ');
}
const radarCaptionOf = (record, version, axis) => {
  const v = Number(statsOf(record, version)[axis]);
  const n = Number.isFinite(v) && v >= 0 ? v : 0;
  return RADAR_LABELS[axis] + ': ' + n;
};
const RADAR_CAPTION_DEFAULT = 'Hover or tap an axis for its value.';

/* --- fixtures (each guard fails loudly on a degenerate choice) ------------ */

/* The detail species: present in BOTH builds with a radar polygon that
 * genuinely DIFFERS (the version-scoped stats fixture). */
const DETAIL = byId.butterfree;
assert.ok(DETAIL && DETAIL.versions.includes('ex') && DETAIL.versions.includes('vanilla'),
  'the radar fixture needs a species in both builds (butterfree)');
const EX_POINTS = radarPolyPointsOf(statsOf(DETAIL, 'ex'));
const VAN_POINTS = radarPolyPointsOf(statsOf(DETAIL, 'vanilla'));
assert.notEqual(EX_POINTS, VAN_POINTS, 'the radar fixture needs version-differing stats');

/* The compare species: in BOTH builds (survives a re-render). */
const COMPARE = byId.beedrill;
assert.ok(COMPARE && COMPARE.versions.includes('ex') && COMPARE.versions.includes('vanilla'),
  'the compare fixture needs a species in both builds (beedrill)');
const COMPARE_POINTS = radarPolyPointsOf(statsOf(COMPARE, 'ex'));

/* The re-render-reset compare: EX-ONLY. */
const EX_ONLY_COMPARE = byId.wormadam;
assert.ok(EX_ONLY_COMPARE && EX_ONLY_COMPARE.versions.includes('ex') && !EX_ONLY_COMPARE.versions.includes('vanilla'),
  'the re-render fixture needs an EX-only species (wormadam)');

const SETTLE_TIMEOUT_MS = 10_000; // guard for the settle waits (a bound, not a sleep)

let server;
before(async () => {
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/* --- the suite ------------------------------------------------------------
 * Every page function below is SELF-CONTAINED (it references only the
 * DOM and its arguments) — page.evaluate / waitForFunction serialize
 * the function source into the page context, so no node-side free
 * variables.
 * -------------------------------------------------------------------------- */

test('radar (EX detail): the derived polygon, the rings/axes/sectors, and the compare typeahead', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html#rec-pokedex-' + DETAIL.id });
  try {
    const facts = await page.evaluate((points) => {
      const radar = document.getElementById('dex-radar');
      if (!radar) return { present: false };
      const svg = radar.querySelector('svg');
      const compareSel = document.getElementById('dex-radar-compare');
      return {
        present: true,
        viewBox: svg ? svg.getAttribute('viewBox') : null,
        rings: radar.querySelectorAll('.dex-radar__ring').length,
        axes: radar.querySelectorAll('.dex-radar__axis').length,
        labels: [...radar.querySelectorAll('.dex-radar__label')].map((x) => x.textContent),
        sectors: [...radar.querySelectorAll('.dex-radar__hit')].map((x) => x.getAttribute('data-axis')),
        mainPoints: radar.querySelector('.dex-radar__poly--main')?.getAttribute('points') || null,
        comparePoly: !!radar.querySelector('.dex-radar__poly--compare'),
        legend: [...radar.querySelectorAll('.dex-radar__key')].map((x) => x.textContent.trim()),
        caption: (document.getElementById('dex-radar-caption')?.textContent || '').trim(),
        compareTag: compareSel ? compareSel.tagName : null,
        compareValue: compareSel ? compareSel.value : null,
      };
    }, EX_POINTS);

    // ASSERT — the radar renders in the detail with the derived polygon
    assert.ok(facts.present, 'the #dex-radar block renders in the species detail (issue #100)');
    assert.equal(facts.viewBox, '0 0 300 300', 'the radar viewBox (the page geometry)');
    assert.equal(facts.rings, 4, 'the 4 ring guides (25/50/75/100% of 255)');
    assert.equal(facts.axes, 6, 'the 6 axis lines');
    assert.deepEqual(facts.labels, RADAR_AXES.map((k) => RADAR_LABELS[k]), 'the 6 mono axis labels');
    assert.deepEqual(facts.sectors, RADAR_AXES, 'the 6 hit sectors (data-axis, in axis order)');
    assert.equal(facts.mainPoints, EX_POINTS, 'the main polygon is the derived EX-stat points (version-scoped)');
    assert.equal(facts.comparePoly, false, 'no compare polygon until one is picked');
    assert.deepEqual(facts.legend, [DETAIL.name], 'the legend keys the selected species');
    assert.equal(facts.caption, RADAR_CAPTION_DEFAULT, 'the default caption');
    assert.equal(facts.compareTag, 'INPUT', 'the compare control is a search input (issue #110 — the full-dex native select is gone)');
    assert.equal(facts.compareValue, '', 'the typeahead is empty by default (no compare)');

    // ACT — type a distinctive fragment: a bounded filtered list, not the full dex
    await page.fill('#dex-radar-compare', COMPARE.name);
    const rows = await page.evaluate(() => {
      const list = document.getElementById('dex-radar-compare-list');
      if (!list) return { hidden: true, rows: [] };
      return {
        hidden: list.hidden,
        rows: [...list.querySelectorAll('.dex-radar__compare-row')].map((x) => ({
          id: x.getAttribute('data-id'),
          text: x.textContent.trim()
        }))
      };
    });
    assert.equal(rows.hidden, false, 'the typeahead shows its result list while typing');
    assert.ok(rows.rows.length >= 1 && rows.rows.length < exRecords.length, 'the result list is a bounded filtered list — not the full dex');
    assert.equal(rows.rows[0].id, COMPARE.id, 'the name match ranks first');
    assert.equal(rows.rows[0].text, COMPARE.name, 'the first row shows the species display name');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('radar compare: the derived second polygon, the two-key legend, and the "vs" caption', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html#rec-pokedex-' + DETAIL.id });
  try {
    // ACT — pick the compare species through the typeahead (present in
    // both builds): type the name, click the row
    await page.fill('#dex-radar-compare', COMPARE.name);
    await page.evaluate((id) => {
      const row = document.querySelector('#dex-radar-compare-list .dex-radar__compare-row[data-id="' + id + '"]');
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }, COMPARE.id);
    const facts = await page.evaluate((points) => {
      const radar = document.getElementById('dex-radar');
      return {
        mainPoints: radar.querySelector('.dex-radar__poly--main')?.getAttribute('points') || null,
        comparePoints: radar.querySelector('.dex-radar__poly--compare')?.getAttribute('points') || null,
        legend: [...radar.querySelectorAll('.dex-radar__key')].map((x) => x.textContent.trim()),
        compareValue: document.getElementById('dex-radar-compare').value,
        listHidden: document.getElementById('dex-radar-compare-list').hidden,
      };
    }, COMPARE_POINTS);
    assert.equal(facts.mainPoints, EX_POINTS, 'the main polygon is untouched by a compare');
    assert.equal(facts.comparePoints, COMPARE_POINTS, 'the compare polygon is the derived compare-stat points');
    assert.deepEqual(facts.legend, [DETAIL.name, COMPARE.name], 'the legend keys both species (emerald + gold)');
    assert.equal(facts.compareValue, COMPARE.name, 'the input holds the picked species');
    assert.equal(facts.listHidden, true, 'the result list hides after a pick');

    // ACT — pointerover the HP hit sector (hover AND tap share the
    // one delegated listener)
    await page.evaluate(() => {
      const sector = document.querySelector('#dex-radar .dex-radar__hit[data-axis="hp"]');
      sector.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    });
    const caption = await page.evaluate(() => document.getElementById('dex-radar-caption').textContent);
    assert.equal(caption, radarCaptionOf(DETAIL, 'ex', 'hp') + ' vs ' + Number(statsOf(COMPARE, 'ex').hp),
      'the caption is the derived "<STAT>: <value> vs <compare>" (last read, never cleared)');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('radar version scope: the polygon re-reads the Vanilla overlay and the EX-only compare resets', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html#rec-pokedex-' + DETAIL.id });
  try {
    // ARRANGE — EX, the EX-ONLY compare picked through the typeahead
    await page.fill('#dex-radar-compare', EX_ONLY_COMPARE.name);
    await page.evaluate((id) => {
      const row = document.querySelector('#dex-radar-compare-list .dex-radar__compare-row[data-id="' + id + '"]');
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }, EX_ONLY_COMPARE.id);
    await page.waitForFunction(
      () => !!document.querySelector('#dex-radar .dex-radar__poly--compare'),
      null,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    // ACT — the LIVE toggle to Vanilla
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      (points) => document.querySelector('#dex-radar .dex-radar__poly--main')?.getAttribute('points') === points,
      VAN_POINTS,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    // ASSERT — the polygon re-read the overlay stats; the EX-only
    // compare reset (the typeahead cleared)
    const facts = await page.evaluate(() => {
      const radar = document.getElementById('dex-radar');
      return {
        mainPoints: radar.querySelector('.dex-radar__poly--main')?.getAttribute('points') || null,
        comparePoly: !!radar.querySelector('#dex-radar .dex-radar__poly--compare'),
        compareValue: document.getElementById('dex-radar-compare').value,
      };
    });
    assert.equal(facts.mainPoints, VAN_POINTS, 'the main polygon is the derived Vanilla-overlay points (genuinely different from EX)');
    assert.equal(facts.comparePoly, false, 'the EX-only compare\u2019s polygon is gone');
    assert.equal(facts.compareValue, '', 'the EX-only compare reset (the typeahead is cleared) under Vanilla');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('360px: neither the overview nor the detail overflows the page', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html', width: 360, height: 800 });
  try {
    // ASSERT — the overview (the issue-#179 lens included) fits: the readout
    // needs no min-width floor and no scroll container of its own (DESIGN.md
    // §9 — the site must not break at 360px; the only horizontal scroller in
    // the overview is the sanctioned .section-nav strip)
    const ov = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      lensVisible: !!document.querySelector('#dex-typechart .dex-match__btns'),
    }));
    assert.equal(ov.lensVisible, true, 'the type-matchup lens renders at 360px');
    assert.ok(ov.scrollWidth <= 360, `no page overflow at 360px (scrollWidth ${ov.scrollWidth}px)`);

    // ACT — the detail view (the radar fits without its own scroll)
    await page.evaluate((id) => { window.location.hash = '#rec-pokedex-' + id; }, DETAIL.id);
    await page.waitForFunction(
      () => !!document.getElementById('dex-radar'),
      null,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    const det = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth }));
    assert.ok(det.scrollWidth <= 360, `the detail (radar + the matchup field included) never overflows at 360px (scrollWidth ${det.scrollWidth}px)`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
