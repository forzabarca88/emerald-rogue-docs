/*
 * section-nav.test.mjs — the shared .section-nav strip component
 * (issue #98, PR 3/4).
 *
 * Every section strip on the site — the six converted pages (quests,
 * config, hub, safari, routes, mechanics), the three added pages
 * (gameplay, versions, pokedex overview) and the items page (issue
 * #172, its chips are the present item categories with live counts) —
 * is the ONE .section-nav
 * component (components.css) rendered by ROGUE.sectionNav
 * (render.js), pinned below the sticky site header (`top:
 * var(--site-header-h)` — the header's measured height, published by
 * nav.js on <html>) — the pokedex overview strip excepted, which pins
 * under the sticky .dex-browse bar (`top: var(--dex-scroll-clear)`,
 * measured by pokedex.js). The home page carries NO strip by design
 * (documented in DESIGN.md §6 — its quick-link cards are the
 * navigation).
 *
 * Per strip page:
 *   1. (1280px) the strip exists with the expected chip count —
 *      data-derived where the page derives it (versions = distinct
 *      difference categories, quests = the display groups, pokedex =
 *      Grid + the issue-#179 "Type matchups" lens + the prose blocks)
 *      and pinned to the page's own section list otherwise —
 *      and clicking the FIRST chip updates
 *      the hash, keeps the page alive (a window sentinel survives —
 *      no full reload) and lands its target BELOW the strip (the
 *      measured scroll-margin clears header + strip + gap).
 *      items.html is the one ACTION-CHIP strip (issue #184 — its chips
 *      are `button.chip[data-target]` category FILTERS, so its first
 *      chip is the "All" reset and the click is exercised on the
 *      SECOND chip, the first category)
 *   2. (1280px) mid-scroll the strip is pinned at its sticky `top`
 *      (the computed style's resolved px value — the measured header
 *      bottom for the eight pages, the measured bar bottom + 16px on
 *      pokedex) and never overlaps the sticky header
 *   3. (360px) the strip stays a SINGLE line (its overflow scrolls
 *      horizontally inside the strip, it does not wrap to a second
 *      line), it is still pinned mid-scroll, and the page itself
 *      does not overflow horizontally
 *
 * All chip counts and anchors are derived from the data files at load
 * (the same values the page scripts render from) — no hardcoded
 * literals except the static per-page section lists.
 *
 * Every page is opened under emulated prefers-reduced-motion: reduce —
 * the site's documented reduced-motion policy (base.css) then forces
 * scroll-behavior: auto, so the programmatic and anchor scrolls these
 * tests drive are INSTANT and deterministic (no smooth-scroll
 * animation races). Every assertion here is a motion-independent
 * layout contract.
 *
 * Playwright resolves local-then-global and the suite self-skips when
 * absent (the ci `ui` job installs it, where it is required).
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

// File shape follows the harness module header (test/ui/harness.mjs):
// startServer in before() (skipped entirely when Playwright is absent,
// so a self-skipping suite never builds dist/ or races the e2e suite),
// closeAll + server.close() in after(), and each test guarded with the
// harness's skipIfNoPlaywright(t).
let server;
before(async () => {
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

const readData = (file) =>
  JSON.parse(fs.readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8'));

const versionsData = readData('versions.json');
const questsData = readData('quests.json');
const pokedexData = readData('pokedex.json');
const itemsData = readData('items.json');
const siteJson = readData('site.json');

/* The items strip's expected category chips — ONE derived list feeding
 * both the chip COUNT and the first/second chip's target, so the two can
 * never disagree with each other. First-appearance order in the data,
 * kept to the categories the default version has records for (the strip
 * renders one chip per PRESENT category).
 *
 * The page renders in its OWN CATEGORY_ORDER literal (items.js), not in
 * the data's order, so this list doubles as the pin on the two agreeing:
 * a category the data gains that CATEGORY_ORDER does not list is silently
 * dropped from the strip (the page's documented fragility), and the
 * deep-equal assertion below then fails naming BOTH candidate causes. */
const ITEM_CATS = [...new Set(itemsData.records.map((r) => r.category))].filter((c) =>
  itemsData.records.some((r) => r.category === c && Array.isArray(r.versions) && r.versions.includes(siteJson.defaultVersion))
);

/** The ten strip pages: the expected chip count (derived where the
 *  page derives it) and the FIRST chip's href (its deep-link target —
 *  every one of them an element that exists on the page). */
const PAGES = [
  { path: 'gameplay.html', chips: 7, firstHref: '#gp-hub' },
  {
    path: 'versions.html',
    chips: new Set(versionsData.records.map((r) => r.category)).size,
    firstHref: '#rec-versions-' + versionsData.records.find((r) => r.category === [...new Set(versionsData.records.map((x) => x.category))][0]).id,
  },
  {
    path: 'quests.html',
    /* quests.js grouped() drops zero-count groups (starter_challenges
     * holds no quests in the default version), so the strip derives
     * from the groups that actually hold version-filtered records —
     * effective display_group, the structured differences override
     * applied on top of the top-level field, as quests.js does */
    chips: (() => {
      const v = siteJson.defaultVersion;
      const seen = new Set();
      for (const r of questsData.records) {
        if (!Array.isArray(r.versions) || !r.versions.includes(v)) continue;
        const side = r.differences && typeof r.differences === 'object' ? r.differences[v] : null;
        seen.add((side && typeof side === 'object' && side.display_group) || r.display_group || 'default_quests');
      }
      return seen.size;
    })(),
    firstHref: '#quest-' + questsData.display_groups[0].id,
  },
  { path: 'config.html', chips: 5, firstHref: '#config-modes' },
  { path: 'hub.html', chips: 6, firstHref: '#hub-areas' },
  { path: 'safari.html', chips: 5, firstHref: '#safari-pool' },
  { path: 'routes.html', chips: 5, firstHref: '#routes-naming' },
  {
    path: 'pokedex.html',
    /* Grid + the issue-#179 "Type matchups" lens section (#dex-typechart,
     * the 2nd chip since the lens moved above the prose blocks) + the prose
     * blocks — the COUNT is unchanged by that move */
    chips: 2 + pokedexData.prose.length,
    firstHref: '#dex-browse',
  },
  { path: 'mechanics.html', chips: 7, firstHref: '#mech-charms' }, // issue #221: the Battle AI section is the 7th chip
  {
    path: 'items.html',
    /* the ACTION-CHIP variant (issue #184): the category chips are
     * category FILTERS, not anchors — a leading "All" reset plus one
     * button per category PRESENT under the default version (the suite
     * opens the page without a ?version= override), and the page owns the
     * click + the hash. */
    actionChips: true,
    chips: ITEM_CATS.length + 1,
    cats: ITEM_CATS,
    firstHref: '#items-' + ITEM_CATS[0],
  },
];

/* openPage + the reduced-motion emulation every test in this suite
 * runs under (see the file header). */
async function openStripPage(options) {
  const ctx = await openPage(options);
  await ctx.page.emulateMedia({ reducedMotion: 'reduce' });
  return ctx;
}

/* Let the (instant under reduced motion) anchor scroll + its sticky
 * reflow land: one full animation-frame round-trip. */
async function waitForScrollSettle(page) {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  );
}

/* Scroll the page so the strip is 100px INSIDE its pinned range
 * (enough that sticky applies, not enough to release at the section
 * end — the strip's section is always taller than the viewport on
 * these pages) and report whether it pinned at its computed sticky
 * top. Under the suite's reduced-motion emulation the scroll is
 * instant (scroll-behavior: auto), but a single frame is not always
 * enough for it (and the sticky reflow it drives) to LAND under a
 * loaded machine: a full parallel run once measured scrollY 1045
 * short of the target (the same timing-sensitive settle class the
 * items suite's deep-link comment block discloses). The scroll is
 * therefore re-issued until the position lands, bounded, so the
 * returned facts always describe a SETTLED page. Returns { pinned,
 * stripTop, stickyTop, headerBottom, scrollY, scrolledEnough,
 * target }. */
async function pinState(page) {
  return page.evaluate(async () => {
    const strip = document.querySelector('.section-nav');
    const header = document.getElementById('site-header');
    const stickyTop = parseFloat(getComputedStyle(strip).top);
    const naturalTop = strip.getBoundingClientRect().top + window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const target = Math.min(naturalTop - stickyTop + 100, max);
    // Settle + stabilise the scroll position: re-issue the instant
    // (reduced-motion) scrollTo until it lands. A no-op in the normal
    // case (the first frame lands it); a recovery under load. The
    // bound keeps a genuinely short page falling through, so
    // scrolledEnough still fails with its original signal.
    for (let i = 0; i < 30; i++) {
      window.scrollTo(0, target);
      // one frame so the sticky reflow lands
      await new Promise((r) => requestAnimationFrame(r));
      if (window.scrollY >= target - 1) break;
    }
    const rect = strip.getBoundingClientRect();
    return {
      pinned: Math.abs(rect.top - stickyTop) <= 2,
      stripTop: rect.top,
      stickyTop,
      headerBottom: header.getBoundingClientRect().bottom,
      scrollY: window.scrollY,
      target,
      scrolledEnough: window.scrollY >= target - 1,
    };
  });
}

test('the home page carries no section strip (documented decision)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openStripPage({ path: 'index.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    const strip = await page.evaluate(() => document.querySelector('.section-nav'));
    assert.equal(strip, null, 'index.html: the home page has no .section-nav (DESIGN.md §6 — the quick-link cards are its navigation)');
  } finally {
    await close();
  }
});

test('measured --section-nav-clear (issue #317): nav.js publishes header + strip + 16px and sections use it', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openStripPage({ path: 'gameplay.html', width: 1280, height: 800 });
  try {
    await page.waitForFunction(() => !!document.querySelector('.section-nav') && document.documentElement.style.getPropertyValue('--section-nav-clear').trim() !== '', null, { timeout: 10000 });
    const facts = await page.evaluate(() => {
      const header = document.getElementById('site-header');
      const strip = document.querySelector('.section-nav');
      const section = document.querySelector('.page--gameplay .section[id]');
      return {
        headerH: header.offsetHeight,
        stripH: strip.offsetHeight,
        published: document.documentElement.style.getPropertyValue('--section-nav-clear').trim(),
        scrollMargin: getComputedStyle(section).scrollMarginTop,
      };
    });
    assert.equal(facts.published, `${facts.headerH + facts.stripH + 16}px`, `--section-nav-clear must be measured header (${facts.headerH}) + strip (${facts.stripH}) + 16, got ${facts.published}`);
    assert.equal(facts.scrollMargin, facts.published, `.section[id] scroll-margin-top must use --section-nav-clear (${facts.published}), got ${facts.scrollMargin}`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('search-palette deep link (issue #316): a rec- card lands below the sticky header + strip', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openStripPage({ path: 'quests.html', width: 1280, height: 800 });
  try {
    await page.click('#site-search-trigger');
    await page.waitForFunction(() => !!document.querySelector('.search-palette__input') && !document.getElementById('search-palette').hidden, null, { timeout: 10000 });
    await page.fill('.search-palette__input', 'the final run');
    await page.waitForFunction(() => (document.querySelector('.search-palette__count')?.textContent || '').includes('3'), null, { timeout: 10000 });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !!document.getElementById('rec-quests-THE_FINAL_RUN'), null, { timeout: 10000 });
    await waitForScrollSettle(page);
    const landed = await page.evaluate(() => {
      const card = document.getElementById('rec-quests-THE_FINAL_RUN');
      const strip = document.querySelector('.section-nav');
      const header = document.getElementById('site-header');
      return { cardTop: card.getBoundingClientRect().top, stripBottom: strip.getBoundingClientRect().bottom, headerBottom: header.getBoundingClientRect().bottom };
    });
    assert.ok(landed.cardTop >= landed.headerBottom - 2, `deep-linked card (top ${landed.cardTop}) must be below the sticky header (bottom ${landed.headerBottom})`);
    assert.ok(landed.cardTop >= landed.stripBottom - 2, `deep-linked card (top ${landed.cardTop}) must be below the sticky strip (bottom ${landed.stripBottom}) — the 112px clearance is too small`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

for (const p of PAGES) {
  test(`${p.path}: the strip renders its ${p.chips} chips and the first chip deep-links without a reload`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    const { page, errors, close } = await openStripPage({ path: p.path, width: 1280, height: 800 });
    try {
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

      const chipSel = p.actionChips ? 'button.chip' : 'a.chip';
      const present = await page.evaluate((a) => {
        const strip = document.querySelector('.section-nav');
        if (!strip) return { exists: false, expected: a.expected, chips: 0 };
        const first = strip.querySelector(a.chipSel);
        return {
          exists: true,
          expected: a.expected,
          chips: strip.querySelectorAll(a.chipSel).length,
          hrefs: [...strip.querySelectorAll('a')].map((x) => x.getAttribute('href')),
          targets: [...strip.querySelectorAll('button.chip')].map((b) => b.getAttribute('data-target')),
          firstLabel: first ? first.textContent.trim() : null,
          firstPressed: first ? first.getAttribute('aria-pressed') : null,
        };
      }, { expected: p.chips, chipSel });
      assert.ok(present.exists, `${p.path}: the .section-nav strip is missing`);
      assert.equal(present.chips, p.chips, `${p.path}: ${present.chips} chips (expected ${p.chips} — derived from the data the page renders)`);
      if (p.actionChips) {
        /* the action-chip variant (issue #184): the strip is ALL action
         * chips (no anchors), "All" leads it pressed, and the category
         * chips behind it are the derived present categories, in order. */
        assert.deepEqual(present.hrefs, [], `${p.path}: an action-chip strip carries no anchors — the page owns the click and writes the hash itself`);
        assert.equal(present.targets[0], 'all', `${p.path}: the "All" reset chip leads the strip`);
        assert.match(present.firstLabel, /^All$/, `${p.path}: the first chip is the "All" reset (found "${present.firstLabel}")`);
        assert.equal(present.firstPressed, 'true', `${p.path}: the "All" reset is pressed on the default (unscoped) view`);
        /* the WHOLE chip order, not just the second chip: the page renders
         * in its CATEGORY_ORDER literal while this list is the data's
         * first-appearance order, so a mismatch means the two have
         * diverged (or a data category is missing from CATEGORY_ORDER and
         * never reaches the strip at all) — the message names both. */
        assert.deepEqual(
          present.targets.slice(1),
          p.cats,
          `${p.path}: the category chips must be exactly the data\u2019s present categories in order (${p.cats.join(', ')}), found ${present.targets.slice(1).join(', ')} — either the page\u2019s CATEGORY_ORDER literal has diverged from the data\u2019s order, or a data category is missing from it and is silently dropped from the strip`
        );
        assert.ok(await page.$(p.firstHref), `${p.path}: the chip's target ${p.firstHref} — the "${p.cats[0]}" section its data-target scopes — does not exist on the page`);
      } else {
        assert.equal(present.hrefs[0], p.firstHref, `${p.path}: the first chip targets ${p.firstHref}`);
      }

      // no full reload: the sentinel survives the hash navigation
      await page.evaluate(() => { window.__snSentinel = true; });
      await page.locator(`.section-nav ${chipSel}`).nth(p.actionChips ? 1 : 0).click();
      await page.waitForFunction((href) => window.location.hash === href, p.firstHref);
      await waitForScrollSettle(page);

      const landed = await page.evaluate((href) => {
        const target = document.querySelector(href);
        const strip = document.querySelector('.section-nav');
        const sRect = strip.getBoundingClientRect();
        const tRect = target.getBoundingClientRect();
        return {
          sentinel: window.__snSentinel === true,
          targetExists: target !== null,
          targetTop: tRect.top,
          stripTop: sRect.top,
          stripBottom: sRect.bottom,
          // the target is HIDDEN when its top edge sits inside the
          // strip's band (below the strip's top, above its bottom).
          // At the scroll top the first sections can sit ABOVE the
          // still-unpinned strip (its natural position) — that is fine.
          hidden: tRect.top > sRect.top + 2 && tRect.top < sRect.bottom - 2,
        };
      }, p.firstHref);
      assert.ok(landed.sentinel, `${p.path}: clicking the first chip navigated the page (the window sentinel was lost)`);
      assert.ok(landed.targetExists, `${p.path}: the chip's target ${p.firstHref} does not exist on the page`);
      assert.ok(
        !landed.hidden,
        `${p.path}: the target (top ${landed.targetTop}) is hidden under the strip (top ${landed.stripTop}, bottom ${landed.stripBottom}) — the scroll-margin clearance is broken`
      );
    } finally {
      await close();
    }
  });

  test(`${p.path}: the strip pins below the header at 1280px`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    const { page, errors, close } = await openStripPage({ path: p.path, width: 1280, height: 800 });
    try {
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
      const s = await pinState(page);
      assert.ok(s.scrolledEnough, `${p.path}: the page was not tall enough to exercise the pinned range (scrollY ${s.scrollY})`);
      assert.ok(s.pinned, `${p.path} @1280: the strip is not pinned at its sticky top (top ${s.stripTop}, sticky top ${s.stickyTop})`);
      assert.ok(s.stripTop >= s.headerBottom - 2, `${p.path} @1280: the pinned strip (top ${s.stripTop}) overlaps the sticky header (bottom ${s.headerBottom})`);
    } finally {
      await close();
    }
  });

  test(`${p.path}: at 360px the strip is a single line, pins, and the page does not overflow`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    const { page, errors, close } = await openStripPage({ path: p.path, width: 360, height: 720 });
    try {
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

      const singleLine = await page.evaluate(() => {
        const strip = document.querySelector('.section-nav');
        const chip = strip.querySelector('.chip');
        return {
          stripH: strip.offsetHeight,
          chipH: chip.offsetHeight,
          // single line: the strip's height is one chip + its own
          // padding (12 top + 8 bottom) + the 2px hairline — never a
          // wrapped second line (~2x the chip)
          singleLine: strip.offsetHeight <= chip.offsetHeight + 25,
          pageOverflows: document.documentElement.scrollWidth > window.innerWidth + 1,
          scrollWidth: document.documentElement.scrollWidth,
        };
      });
      assert.ok(singleLine.singleLine, `${p.path} @360: the strip wrapped to a second line (strip ${singleLine.stripH}px, chip ${singleLine.chipH}px)`);
      assert.ok(!singleLine.pageOverflows, `${p.path} @360: the page overflows horizontally (scrollWidth ${singleLine.scrollWidth} > ${360} + 1)`);

      const s = await pinState(page);
      assert.ok(s.scrolledEnough, `${p.path}: the page was not tall enough to exercise the pinned range (scrollY ${s.scrollY})`);
      assert.ok(s.pinned, `${p.path} @360: the strip is not pinned at its sticky top (top ${s.stripTop}, sticky top ${s.stickyTop})`);
      assert.ok(s.stripTop >= s.headerBottom - 2, `${p.path} @360: the pinned strip (top ${s.stripTop}) overlaps the sticky header (bottom ${s.headerBottom})`);
    } finally {
      await close();
    }
  });
}
