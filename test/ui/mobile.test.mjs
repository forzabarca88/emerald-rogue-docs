/**
 * Mobile red-first guards for ADR-0024 (PLAN step 7, issue #228) — the
 * Pokedex filters disclosure, the <=350px sticky budget at 390x844, the
 * 44px touch-target floor at <=820px, and the .section-nav single-line
 * range widened from <=560px to <=820px.
 *
 * RED-FIRST: this suite is written against the decision, not the current
 * code. On the pre-implementation tree it must fail for the right
 * reasons — there is no Filters disclosure (`.dex-filters__toggle`,
 * `#dex-filters`, `.dex-active-filters` do not exist), the region chips
 * and the three selects render expanded in the sticky bar, the first
 * tile sits below the fold at 390x844, the header controls and pager
 * buttons are below 44px tall, and the .section-nav strip wraps at
 * 768px. PLAN step 8 implements the CSS/JS that turns these green;
 * do not weaken an assertion here to make it pass early.
 *
 * Viewports (the harness `isMobile`/`hasTouch` passthrough, which
 * defaults off/false for every other suite):
 *   390x844  — the primary phone viewport (EX + Vanilla): the collapsed
 *              state, the disclosure, the tap targets, the sticky
 *              budget and the single-line strip.
 *   768x1024 — tablet spot checks: the disclosure must be collapsed
 *              here too (it is a <=820px behaviour) and the strip must
 *              be a single line (the <=560px rule alone leaves it
 *              wrapping between 561px and 820px).
 *   360x640  — the DESIGN.md §9 regression width: the collapsed state
 *              and no horizontal overflow. The 350px budget is a
 *              390x844-only criterion (ADR-0024 caveats), so it is NOT
 *              asserted at 360px.
 *
 * Selectors verified against the source before writing these guards
 * (the disclosure names are ADR-0024's planned names, not yet present
 * in the tree — that absence is the red):
 *   - region chips `.dex-filter__btn`, selects `#dex-variant` /
 *     `#dex-sort` / `#dex-type`, search `#dex-search`, count
 *     `#dex-count`, pager `#dex-pager` / `.dex-pager__btn`, tiles
 *     `.dex-tile`, overview bar `#dex-overview .dex-browse` and strip
 *     `#dex-overview .section-nav` — site/js/pages/pokedex.js
 *     browseSection()/updateBrowse()/setBrowseTop().
 *   - header `.site-search-trigger`, `.version-toggle__option`,
 *     `.release-toggle__option`, `.site-nav__link` — site/js/nav.js.
 *   - items pager `.items-pager__btn` — site/js/pages/items.js.
 *   - planned disclosure: button `.dex-filters__toggle`
 *     (aria-expanded / aria-controls="dex-filters"), panel
 *     `#dex-filters`, summary `.dex-active-filters`.
 *
 * File shape follows the harness module header (test/ui/harness.mjs):
 * startServer in before(), closeAll + server.close in after(), and each
 * test guards with skipIfNoPlaywright(t).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const READY_TIMEOUT_MS = 10_000; // guard for the settle waits (a bound, not a sleep)

const VERSIONS = [
  { label: 'EX', version: undefined },
  { label: 'Vanilla', version: 'vanilla' },
];

/* The mobile openPage defaults used by every test in this file. */
const mobileOpts = (extra) => ({ isMobile: true, hasTouch: true, ...extra });

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the dist/ build too so a
  // Playwright-less CI job does not race N concurrent builds against the
  // e2e suite's own build.
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/**
 * Waits for webfonts to settle (a promise wait, not a sleep) so a font
 * swap cannot change heights between render and measurement.
 */
async function fontsSettled(page) {
  await page.evaluate(() => document.fonts.ready);
}

/** Waits until the browse end state is live: a count line and a first tile. */
async function waitForDex(page) {
  await page.waitForFunction(
    () => (document.getElementById('dex-count')?.textContent || '').trim().length > 0 && !!document.querySelector('.dex-tile'),
    null,
    { timeout: READY_TIMEOUT_MS }
  );
}

/* --- page-context facts (self-contained: no Node closures) ---------------- */

/**
 * The collapsed-state end state at the current viewport: which filter
 * controls are visible, whether the Filters disclosure exists, whether
 * the always-visible controls rendered, and the sticky geometry.
 */
const collapsedFacts = () => {
  const isVisible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
  };
  const header = document.getElementById('site-header');
  const browse = document.querySelector('#dex-overview .dex-browse');
  const strip = document.querySelector('#dex-overview .section-nav');
  const firstTile = document.querySelector('#dex-overview .dex-tile');
  const chips = [...document.querySelectorAll('.dex-filter__btn')];
  const selects = {};
  for (const id of ['dex-variant', 'dex-sort', 'dex-type']) {
    const el = document.getElementById(id);
    selects[id] = { exists: !!el, visible: isVisible(el) };
  }
  const toggle = document.querySelector('.dex-filters__toggle');
  const count = document.getElementById('dex-count');
  return {
    chipCount: chips.length,
    visibleChips: chips.filter(isVisible).length,
    selects,
    panel: { exists: !!document.getElementById('dex-filters'), visible: isVisible(document.getElementById('dex-filters')) },
    toggle: toggle
      ? {
          exists: true,
          visible: isVisible(toggle),
          ariaExpanded: toggle.getAttribute('aria-expanded'),
          ariaControls: toggle.getAttribute('aria-controls'),
          text: toggle.textContent.trim(),
        }
      : { exists: false, visible: false, ariaExpanded: null, ariaControls: null, text: null },
    searchVisible: isVisible(document.getElementById('dex-search')),
    countVisible: isVisible(count),
    countText: count ? count.textContent.trim() : '',
    pagerVisible: isVisible(document.getElementById('dex-pager')),
    firstTileTop: firstTile ? firstTile.getBoundingClientRect().top : null,
    headerHeight: header ? header.offsetHeight : null,
    browseHeight: browse ? browse.offsetHeight : null,
    stripHeight: strip ? strip.offsetHeight : null,
    stickyTotal:
      header && browse && strip ? header.offsetHeight + browse.offsetHeight + strip.offsetHeight : null,
  };
};

/** The measured --dex-scroll-clear on <main> (setBrowseTop's publish), or NaN. */
const scrollClearValue = () => {
  const main = document.querySelector('main');
  if (!main) return NaN;
  const inline = (main.style.getPropertyValue('--dex-scroll-clear') || '').trim();
  const raw = inline || getComputedStyle(main).getPropertyValue('--dex-scroll-clear').trim();
  return parseFloat(raw);
};

/** The active-filter summary's end state (planned: .dex-active-filters). */
const summaryFacts = () => {
  const el = document.querySelector('.dex-active-filters');
  if (!el) return { exists: false, visible: false, text: '' };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    exists: true,
    visible: r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden',
    text: el.textContent.trim(),
  };
};

/** The .section-nav strip's height against its first chip (one row + padding). */
const sectionNavFacts = () => {
  const strip = document.querySelector('#dex-overview .section-nav');
  if (!strip) return { exists: false, stripHeight: null, chipHeight: null, flexWrap: null };
  const chip = strip.querySelector('.chip');
  return {
    exists: true,
    stripHeight: strip.offsetHeight,
    chipHeight: chip ? chip.offsetHeight : null,
    flexWrap: getComputedStyle(strip).flexWrap,
  };
};

/** Per-selector bounding-box heights for the tap-target floor. */
const tapTargetFacts = (selectors) =>
  Object.fromEntries(
    selectors.map((sel) => {
      const heights = [...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect().height);
      return [sel, { count: heights.length, minHeight: heights.length ? Math.min(...heights) : null, heights }];
    })
  );

/**
 * Shared collapsed-state assertions (a). `stickyBudget` is only passed
 * at 390x844 — the 350px budget is a collapsed-state criterion at that
 * one viewport (ADR-0024 caveats); the 768px and 360px spot checks
 * assert the disclosure state and the fold, not the budget.
 */
function assertCollapsed(f, { ctx, viewportHeight, stickyBudget }) {
  assert.equal(f.chipCount, 10, `${ctx}: expected 10 region chips (All + 9 regions), got ${f.chipCount} — the collapsed-state guard must see the controls it hides`);
  assert.equal(f.visibleChips, 0, `${ctx}: region chips must be hidden (collapsed) at <=820px, but ${f.visibleChips} of ${f.chipCount} are visible`);
  for (const [id, sel] of Object.entries(f.selects)) {
    assert.ok(sel.exists, `${ctx}: #${id} must still exist inside the collapsed panel (hidden, not removed)`);
    assert.equal(sel.visible, false, `${ctx}: #${id} must be hidden (collapsed) at <=820px, but it is visible`);
  }
  assert.ok(f.panel.exists, `${ctx}: the #dex-filters panel must exist (ADR-0024 disclosure)`);
  assert.equal(f.panel.visible, false, `${ctx}: the #dex-filters panel must be hidden when collapsed`);
  assert.ok(f.toggle.exists, `${ctx}: the Filters disclosure button (.dex-filters__toggle) must exist — there is no disclosure yet`);
  assert.ok(f.toggle.visible, `${ctx}: the Filters button must be visible when collapsed`);
  assert.equal(f.toggle.ariaExpanded, 'false', `${ctx}: the Filters button must start with aria-expanded="false", got ${JSON.stringify(f.toggle.ariaExpanded)}`);
  assert.equal(f.toggle.ariaControls, 'dex-filters', `${ctx}: the Filters button must carry aria-controls="dex-filters", got ${JSON.stringify(f.toggle.ariaControls)}`);
  assert.match(f.toggle.text, /Filters/, `${ctx}: the disclosure button should read "Filters", got ${JSON.stringify(f.toggle.text)}`);
  assert.ok(f.searchVisible, `${ctx}: the search input (#dex-search) must stay visible when collapsed`);
  assert.ok(f.countVisible && f.countText.length > 0, `${ctx}: #dex-count must stay visible with its count line when collapsed (text: ${JSON.stringify(f.countText)})`);
  assert.ok(f.pagerVisible, `${ctx}: the .dex-pager must stay visible when collapsed`);
  assert.ok(
    typeof f.firstTileTop === 'number' && f.firstTileTop < viewportHeight,
    `${ctx}: the first .dex-tile must be above the fold (top ${f.firstTileTop}px < ${viewportHeight}px viewport)`
  );
  if (stickyBudget !== undefined) {
    assert.ok(
      typeof f.stickyTotal === 'number' && f.stickyTotal <= stickyBudget,
      `${ctx}: sticky budget — header (${f.headerHeight}px) + .dex-browse (${f.browseHeight}px) + overview .section-nav (${f.stripHeight}px) = ${f.stickyTotal}px must be <= ${stickyBudget}px (ADR-0024)`
    );
  }
}

/* --- (a) collapsed Pokedex at 390x844 -------------------------------------- */

for (const v of VERSIONS) {
  test(`390x844 collapsed Pokedex (${v.label}): filters hidden behind a closed Filters disclosure, always-visible controls stay, first tile above the fold, sticky stack <= 350px`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — pokedex.html at 390x844, touch emulation, no interaction
    const { page, errors, close } = await openPage(mobileOpts({ path: 'pokedex.html', version: v.version, width: 390, height: 844 }));
    try {
      await waitForDex(page);
      await fontsSettled(page);

      // ASSERT — the default (collapsed) end state
      const f = await page.evaluate(collapsedFacts);
      assertCollapsed(f, { ctx: `390x844 (${v.label})`, viewportHeight: 844, stickyBudget: 350 });
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });
}

/* --- (b) disclosure toggling + re-measure + summary ------------------------- */

for (const v of VERSIONS) {
  test(`390x844 disclosure (${v.label}): Filters flips aria-expanded, reveals the panel, re-measures --dex-scroll-clear, and a chip pick updates the summary without a full render`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — pokedex.html at 390x844, collapsed
    const { page, errors, close } = await openPage(mobileOpts({ path: 'pokedex.html', version: v.version, width: 390, height: 844 }));
    try {
      await waitForDex(page);
      await fontsSettled(page);
      const collapsed = await page.evaluate(collapsedFacts);
      const collapsedClear = await page.evaluate(scrollClearValue);
      assert.ok(collapsed.toggle.exists, `390x844 (${v.label}): the Filters button must exist before it can be toggled`);
      assert.equal(collapsed.toggle.ariaExpanded, 'false', `390x844 (${v.label}): the disclosure starts collapsed (aria-expanded="false")`);
      assert.ok(Number.isFinite(collapsedClear), `390x844 (${v.label}): --dex-scroll-clear must be measured before the toggle, got ${collapsedClear}`);

      // ACT — open the disclosure
      await page.click('.dex-filters__toggle');
      await page.waitForFunction(
        () => document.querySelector('.dex-filters__toggle')?.getAttribute('aria-expanded') === 'true',
        null,
        { timeout: READY_TIMEOUT_MS }
      );

      // ASSERT — expanded: panel + controls visible, geometry re-measured
      const expanded = await page.evaluate(collapsedFacts);
      const expandedClear = await page.evaluate(scrollClearValue);
      assert.equal(expanded.toggle.ariaExpanded, 'true', `390x844 (${v.label}): clicking Filters must flip aria-expanded to "true"`);
      assert.ok(expanded.panel.visible, `390x844 (${v.label}): clicking Filters must reveal the #dex-filters panel`);
      assert.equal(expanded.visibleChips, expanded.chipCount, `390x844 (${v.label}): opening the disclosure must reveal all ${expanded.chipCount} region chips (got ${expanded.visibleChips} visible)`);
      for (const [id, sel] of Object.entries(expanded.selects)) {
        assert.ok(sel.visible, `390x844 (${v.label}): opening the disclosure must reveal #${id}`);
      }
      assert.ok(Number.isFinite(expandedClear), `390x844 (${v.label}): --dex-scroll-clear must be measured after the toggle, got ${expandedClear}`);
      assert.notEqual(expandedClear, collapsedClear, `390x844 (${v.label}): toggling must re-measure --dex-scroll-clear (was ${collapsedClear}px, still ${expandedClear}px)`);
      assert.ok(expandedClear > collapsedClear, `390x844 (${v.label}): the expanded bar must push --dex-scroll-clear up (was ${collapsedClear}px, now ${expandedClear}px)`);

      // ARRANGE — the summary before any non-default selection, and the
      // search input's identity (updateBrowse swaps only grid/count/pager;
      // a full render would replace the toolbar nodes outright)
      const beforeSummary = await page.evaluate(summaryFacts);
      await page.evaluate(() => { window.__mobileSearchEl = document.getElementById('dex-search'); });

      // ACT — pick a region chip (Paldea exists in every build's chip set)
      await page.click('.dex-filter__btn[data-region="Paldea"]');
      await page.waitForFunction(
        (before) => {
          const el = document.querySelector('.dex-active-filters');
          return !!el && el.textContent.trim().length > 0 && el.textContent.trim() !== before;
        },
        beforeSummary.text,
        { timeout: READY_TIMEOUT_MS }
      );

      // ASSERT — the summary appears/updates in place, panel stays open
      const afterSummary = await page.evaluate(summaryFacts);
      assert.ok(afterSummary.exists, `390x844 (${v.label}): the .dex-active-filters summary must exist after a filter pick`);
      assert.ok(afterSummary.visible, `390x844 (${v.label}): the active-filter summary must be visible after a filter pick`);
      assert.ok(afterSummary.text.length > 0 && afterSummary.text !== beforeSummary.text, `390x844 (${v.label}): the summary must change after picking Paldea (was ${JSON.stringify(beforeSummary.text)}, now ${JSON.stringify(afterSummary.text)})`);
      const sameSearchNode = await page.evaluate(() => window.__mobileSearchEl === document.getElementById('dex-search'));
      assert.ok(sameSearchNode, `390x844 (${v.label}): picking a chip must refresh the browse end state without a full render (the #dex-search node must survive)`);
      assert.equal(
        await page.evaluate(() => document.querySelector('.dex-filters__toggle')?.getAttribute('aria-expanded')),
        'true',
        `390x844 (${v.label}): picking a chip must not auto-collapse the disclosure`
      );
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });
}

/* --- (c) tap targets at 390px ------------------------------------------------ */

for (const v of VERSIONS) {
  test(`390x844 tap targets (pokedex, ${v.label}): header controls and .dex-pager__btn are >= 44px tall`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — pokedex.html at 390x844
    const { page, errors, close } = await openPage(mobileOpts({ path: 'pokedex.html', version: v.version, width: 390, height: 844 }));
    try {
      await waitForDex(page);
      await fontsSettled(page);

      // ASSERT — every primary control meets the 44px floor (ADR-0024)
      const selectors = ['.site-search-trigger', '.version-toggle__option', '.release-toggle__option', '.site-nav__link', '.dex-pager__btn'];
      const facts = await page.evaluate(tapTargetFacts, selectors);
      for (const sel of selectors) {
        assert.ok(facts[sel].count > 0, `390x844 (${v.label}): expected at least one ${sel} to measure`);
        assert.ok(
          facts[sel].minHeight >= 44,
          `390x844 (${v.label}): ${sel} must be >= 44px tall — shortest is ${facts[sel].minHeight}px (heights: ${facts[sel].heights.join(', ')})`
        );
      }
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });

  test(`390x844 tap targets (items, ${v.label}): header controls and .items-pager__btn are >= 44px tall`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — items.html at 390x844
    const { page, errors, close } = await openPage(mobileOpts({ path: 'items.html', version: v.version, width: 390, height: 844 }));
    try {
      await page.waitForFunction(
        () => !!document.querySelector('#items-pager .items-pager__btn'),
        null,
        { timeout: READY_TIMEOUT_MS }
      );
      await fontsSettled(page);

      // ASSERT — every primary control meets the 44px floor (ADR-0024)
      const selectors = ['.site-search-trigger', '.version-toggle__option', '.release-toggle__option', '.site-nav__link', '.items-pager__btn'];
      const facts = await page.evaluate(tapTargetFacts, selectors);
      for (const sel of selectors) {
        assert.ok(facts[sel].count > 0, `390x844 items (${v.label}): expected at least one ${sel} to measure`);
        assert.ok(
          facts[sel].minHeight >= 44,
          `390x844 items (${v.label}): ${sel} must be >= 44px tall — shortest is ${facts[sel].minHeight}px (heights: ${facts[sel].heights.join(', ')})`
        );
      }
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });
}

/* --- (c2) items pager border + search-trigger width (issues #315/#334) ---- */

test('390x844 items pager (issue #315): .items-pager__btn has a visible (non-none) border, not the undefined --color-line-strong token', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE — items.html at 390x844
  const { page, errors, close } = await openPage(mobileOpts({ path: 'items.html', width: 390, height: 844 }));
  try {
    await page.waitForFunction(() => !!document.querySelector('#items-pager .items-pager__btn'), null, { timeout: READY_TIMEOUT_MS });
    await fontsSettled(page);
    // ACT — read the computed border of the first pager button
    const border = await page.evaluate(() => {
      const btn = document.querySelector('#items-pager .items-pager__btn');
      const cs = getComputedStyle(btn);
      return { style: cs.borderTopStyle, width: cs.borderTopWidth };
    });
    // ASSERT — a real border (var(--color-line)), not borderless
    assert.notEqual(border.style, 'none', `items pager button must have a border (issue #315), got border-top-style: ${border.style}`);
    assert.ok(parseFloat(border.width) > 0, `items pager button border width must be > 0, got ${border.width}`);
    const triggerWidth = await page.evaluate(() => document.querySelector('.site-search-trigger').getBoundingClientRect().width);
    assert.ok(triggerWidth >= 44, `390x844: .site-search-trigger must be >= 44px wide at <=820px (issue #334), got ${triggerWidth}px`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

/* --- (d) .section-nav single-line at 390 and 768 ----------------------------- */

for (const [width, height] of [[390, 844], [768, 1024]]) {
  test(`${width}x${height} .section-nav single-line: the overview strip is one chip row tall (no wrap)`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — pokedex.html at this width
    const { page, errors, close } = await openPage(mobileOpts({ path: 'pokedex.html', width, height }));
    try {
      await waitForDex(page);
      await fontsSettled(page);

      // ASSERT — one chip row + the strip's own padding (12px + 8px) and
      // hairline, with the same +25px slack section-nav.test.mjs uses at
      // 360px (a wrapped second row is ~2x the chip height). The <=44px
      // formulation would be wrong here: chip + padding alone exceeds it.
      const f = await page.evaluate(sectionNavFacts);
      assert.ok(f.exists, `${width}x${height}: the overview .section-nav must exist`);
      assert.ok(f.chipHeight !== null && f.chipHeight > 0, `${width}x${height}: the strip must render a chip to measure against`);
      assert.equal(f.flexWrap, 'nowrap', `${width}x${height}: the .section-nav must not wrap (flex-wrap ${f.flexWrap}) — single-line through <=820px (ADR-0024)`);
      assert.ok(
        f.stripHeight <= f.chipHeight + 25,
        `${width}x${height}: the strip wrapped to a second line (strip ${f.stripHeight}px vs one chip ${f.chipHeight}px + 25px padding slack)`
      );
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });
}

/* --- 768x1024 spot check: disclosure collapsed, no overflow ----------------- */

for (const v of VERSIONS) {
  test(`768x1024 spot check (${v.label}): Pokedex disclosure collapsed, first tile above the fold, no horizontal overflow`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — pokedex.html at 768x1024, no interaction
    const { page, errors, close } = await openPage(mobileOpts({ path: 'pokedex.html', version: v.version, width: 768, height: 1024 }));
    try {
      await waitForDex(page);
      await fontsSettled(page);

      // ASSERT — collapsed (the disclosure is a <=820px behaviour), no 350px
      // budget at this width, and the page itself does not overflow
      const f = await page.evaluate(collapsedFacts);
      assertCollapsed(f, { ctx: `768x1024 (${v.label})`, viewportHeight: 1024 });
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(scrollWidth <= 768, `768x1024 (${v.label}): horizontal overflow — scrollWidth ${scrollWidth}px > 768px viewport`);
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });
}

/* --- 360x640 regression: collapsed disclosure, no overflow ------------------- */

for (const v of VERSIONS) {
  test(`360x640 regression (${v.label}): Pokedex disclosure collapsed, first tile above the fold, no horizontal overflow`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    // ARRANGE — pokedex.html at 360x640, no interaction
    const { page, errors, close } = await openPage(mobileOpts({ path: 'pokedex.html', version: v.version, width: 360, height: 640 }));
    try {
      await waitForDex(page);
      await fontsSettled(page);

      // ASSERT — collapsed at the DESIGN.md §9 width (no 350px budget
      // here — that criterion is 390x844-only) and nothing overflows
      const f = await page.evaluate(collapsedFacts);
      assertCollapsed(f, { ctx: `360x640 (${v.label})`, viewportHeight: 640 });
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(scrollWidth <= 360, `360x640 (${v.label}): horizontal overflow — scrollWidth ${scrollWidth}px > 360px viewport`);
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  });
}
