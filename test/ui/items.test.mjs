/**
 * items.test.mjs — the items reference page (issue #172, REWORK PLAN v3 —
 * the IA rework: a PAGED sticky browse bar in the pokedex .dex-browse
 * house pattern, subgrouped sections, replacing the flat 146k-px list).
 *
 * The page renders data/items.json under the site's default version
 * (data/site.json `defaultVersion` — "ex"). The STREAM is the
 * version-scoped records in (category order → data order) — category
 * order being the data's first-appearance category order (berries
 * first) — filtered by a case-insensitive substring over each record's
 * haystack (the same field union the cards' data-search carries) and
 * PAGED at data/site.json `items.pageSize` (24): page 1 is the stream's
 * first page (berries lead), so a page spans one or more sections.
 *
 * The suite pins the contract's nine behaviours (a)–(i):
 *   (a) page 1 renders the derived page-1 slice (card ids, subgroup
 *       block, section/subgroup/strip STREAM counts, the exact result
 *       line, the pager's page-1 state);
 *   (b) paging walks the stream to the end — the per-page card id
 *       sequences reassemble the WHOLE stream in order, the buttons
 *       disable at both edges, the count reads "page X of Y";
 *   (c) the sticky bar (the #items-search) is in view on initial load at
 *       1280 AND 360, and stays in view mid-scroll (the PO's "where is
 *       the search?" fix);
 *   (d) subgroups: #items-held-mega-stones with its derived stream
 *       count, the held subgroup heads in the derived first-appearance
 *       order, #items-field-inert present with its derived slice;
 *   (e) the #rec-items-life-orb deep link (NOT on page 1) lands with
 *       the card visible below the pinned strip and the pager on the
 *       derived page;
 *   (f) a berry deep link robust to paging + the berry DOM (treat chip,
 *       the five taste chips, the yield/stage/firmness meta line);
 *   (g) the version toggle: the Vanilla stream total, the page CLAMPED
 *       to the new stream's last page, the EX-only Life Orb gone, the
 *       URL rewritten;
 *   (h) the filter: the result line = the FULL match total (the exact
 *       copy), the visible slice = min(pageSize, matches), the
 *       no-match sections' .item-empty states, the query surviving a
 *       version toggle;
 *   (i) 360px: no horizontal overflow in either edition.
 *
 * Every expectation is derived at load from data/items.json +
 * data/site.json (the same values items.js renders from) — no hardcoded
 * counts. The whole suite runs under emulated
 * prefers-reduced-motion: reduce (the site's reduced-motion policy then
 * forces scroll-behavior: auto, so every anchor scroll is instant and
 * deterministic). Playwright resolves local-then-global and the suite
 * self-skips when absent (the ci `ui` job installs it, where it is
 * required).
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));
const itemsData = JSON.parse(readFileSync(path.join(root, 'data', 'items.json'), 'utf8'));
if (!Array.isArray(itemsData.records) || itemsData.records.length === 0) {
  throw new Error('data/items.json: no records');
}
if (!site.items || !(site.items.pageSize > 0)) {
  throw new Error('data/site.json: no items.pageSize (the page derives its paging from it)');
}

/* --- the derived expectations (mirror of the page's own construction) */

const VERSION = site.defaultVersion; // the smoke suite pins this to 'ex'
const PAGE_SIZE = site.items.pageSize;

/* the data's first-appearance category order — the page's render AND
 * stream category order (berries first) */
const CATS = [...new Set(itemsData.records.map((r) => r.category))];

/** The page's STREAM: version-scoped records in (category order → data
 *  order) — the same construction items.js performs. */
function streamOf(v) {
  const byCat = {};
  for (const r of itemsData.records) (byCat[r.category] = byCat[r.category] || []).push(r);
  const out = [];
  for (const c of CATS) for (const r of byCat[c] || []) if (Array.isArray(r.versions) && r.versions.includes(v)) out.push(r);
  return out;
}

const EX = streamOf('ex');
const VA = streamOf('vanilla');
const EX_IDS = EX.map((r) => r.id);
const EX_PAGES = Math.max(1, Math.ceil(EX.length / PAGE_SIZE));
const VA_PAGES = Math.max(1, Math.ceil(VA.length / PAGE_SIZE));
const pageOf = (list, i) => Math.floor(i / PAGE_SIZE) + 1;
const sliceOf = (list, p) => list.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);

/* (a) the page-1 slice */
const P1 = sliceOf(EX, 1);
const P1_IDS = P1.map((r) => r.id);
const catCount = (list, cat) => list.filter((r) => r.category === cat).length;
const EX_CATS = Object.fromEntries(CATS.map((c) => [c, catCount(EX, c)]));
const VA_CATS = Object.fromEntries(CATS.map((c) => [c, catCount(VA, c)]));

/* (d) subgroup facts, derived the way the page derives them: the
 *  subgroup's first-appearance order in the (version-scoped) data, the
 *  stream count per subgroup */
const subgroupsOf = (list) => {
  const order = [];
  for (const r of list) if (!order.includes(r.subgroup)) order.push(r.subgroup);
  return order;
};
const HELD_EX = EX.filter((r) => r.category === 'held');
const HELD_ORDER = subgroupsOf(HELD_EX);
const HELD_COUNTS = Object.fromEntries(HELD_ORDER.map((sg) => [sg, HELD_EX.filter((r) => r.subgroup === sg).length]));
const MEGA_FIRST = EX.findIndex((r) => r.category === 'held' && r.subgroup === 'mega-stones');
if (MEGA_FIRST === -1) throw new Error('data/items.json: no held mega-stones under EX (the suite derives from them)');
const MEGA_PAGE = pageOf(EX, MEGA_FIRST);
const MEGA_PAGE_SLICE = sliceOf(EX, MEGA_PAGE).filter((r) => r.category === 'held');
const MEGA_SLICE_COUNT = MEGA_PAGE_SLICE.filter((r) => r.subgroup === 'mega-stones').length;
const MEGA_PAGE_HEADS = subgroupsOf(MEGA_PAGE_SLICE);
const FIELD_FIRST = EX.findIndex((r) => r.category === 'field');
const FIELD_PAGE = pageOf(EX, FIELD_FIRST);
const FIELD_SLICE = sliceOf(EX, FIELD_PAGE).filter((r) => r.category === 'field');
const INERT_SLICE_COUNT = FIELD_SLICE.filter((r) => r.subgroup === 'inert').length;
if (INERT_SLICE_COUNT === 0) throw new Error('data/items.json: no field inert records on the first field page');
const FIELD_PAGE_HEADS = subgroupsOf(FIELD_SLICE);

/* the PO-decided subgroup memberships (the binding contract's
 * "required vocabulary (minimum)"): the four gimmick gating items sit
 * in held/key-items and the six repels/lures in field/inert — the
 * lures/repels are documented inert with citations, grouped there */
for (const id of ['mega-ring', 'z-power-ring', 'dynamax-band', 'tera-orb']) {
  const r = itemsData.records.find((x) => x.id === id);
  if (!r || r.subgroup !== 'key-items')
    throw new Error(`data/items.json: ${id} must sit in held/key-items (a gimmick gating item)`);
}
for (const id of ['repel', 'super-repel', 'max-repel', 'lure', 'super-lure', 'max-lure']) {
  const r = itemsData.records.find((x) => x.id === id);
  if (!r || r.subgroup !== 'inert')
    throw new Error(`data/items.json: ${id} must sit in field/inert (documented inert, cited)`);
}

/* (e) the life orb deep link — derived, with the contract's guard: it
 *  must NOT sit on page 1 */
const LIFE_ORB = EX.find((r) => r.id === 'life-orb');
if (!LIFE_ORB) throw new Error('data/items.json: no life-orb record');
const LO_PAGE = pageOf(EX, EX.indexOf(LIFE_ORB));
if (LO_PAGE <= 1) throw new Error('suite guard: life-orb sits on page 1 — the deep-link case needs it off page 1');
const LO_VA_PRESENT = VA.some((r) => r.id === LIFE_ORB.id);
if (LO_VA_PRESENT) throw new Error('suite guard: life-orb is not EX-only — the version toggle case needs it gone under Vanilla');

/* (f) a full-featured berry (treat + flavor + yield + stage +
 *  firmness) that is NOT on page 1 — the berry-DOM-under-paging case */
const BERRY = EX.find(
  (r) =>
    r.category === 'berries' &&
    r.treat &&
    r.flavor &&
    r.yield &&
    typeof r.yield.min === 'number' &&
    typeof r.stageDuration === 'number' &&
    r.firmness &&
    EX.indexOf(r) >= PAGE_SIZE
);
if (!BERRY) throw new Error('data/items.json: no full-featured berry off page 1');
const BERRY_PAGE = pageOf(EX, EX.indexOf(BERRY));

/* (h) the filter haystack — the SAME field union items.js renders into
 *  each card's data-search (name + effect + every interaction's
 *  with/effect + the price wording) */
const yen = (n) => '\u00A5' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function haystack(r) {
  const parts = [r.name, r.effect];
  if (typeof r.price === 'number' && r.price > 0) parts.push(yen(r.price));
  (Array.isArray(r.interactions) ? r.interactions : []).forEach((ix) => parts.push(ix.with, ix.effect));
  return parts.join(' ').toLowerCase();
}
const QUERY = 'repel';
const EX_MATCHES = EX.filter((r) => haystack(r).includes(QUERY));
const VA_MATCHES = VA.filter((r) => haystack(r).includes(QUERY));
if (!EX_MATCHES.length || !VA_MATCHES.length) throw new Error(`suite guard: "${QUERY}" must match under both versions`);
if (EX_MATCHES.length >= PAGE_SIZE) throw new Error(`suite guard: "${QUERY}" matches \u2265 a page — the slice case is different`);
const EX_MATCH_CATS = new Set(EX_MATCHES.map((r) => r.category));
const EX_EMPTY_CATS = CATS.filter((c) => !EX_MATCH_CATS.has(c));

/* --- file shape follows the harness module header ------------------- */
let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

const SETTLE_TIMEOUT_MS = 5000;

/* openPage + the reduced-motion emulation every test in this suite
 * runs under (the anchor scrolls below must be instant + deterministic). */
async function openItems(options) {
  const ctx = await openPage(options);
  await ctx.page.emulateMedia({ reducedMotion: 'reduce' });
  return ctx;
}

/** A subgroup id’s display label — the same Title Case the page’s
 *  subgroupLabel applies (kebab-case → "Word Words"). */
const titleCase = (sg) => sg.split('-').map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');

/** Read the pager state + the result line + the card ids in DOM order. */
async function browseFacts(page) {
  return page.evaluate(() => {
    const cardIds = [...document.querySelectorAll('.item-card')].map((c) => c.id.replace(/^rec-items-/, ''));
    return {
      cardIds,
      count: (document.querySelector('.items-pager__count')?.textContent ?? '').trim(),
      prevDisabled: document.querySelector('#items-prev')?.disabled ?? null,
      nextDisabled: document.querySelector('#items-next')?.disabled ?? null,
      result: (document.querySelector('#items-result')?.textContent ?? '').trim(),
      searchValue: document.querySelector('#items-search')?.value ?? null,
    };
  });
}

/** Click the pager's Next button (settle on the re-render). */
async function nextPage(page) {
  await page.click('#items-next');
  await page.waitForFunction(
    (n) => document.querySelectorAll('.item-card').length === n,
    null,
    { timeout: SETTLE_TIMEOUT_MS }
  );
}

test('(a) items.html: page 1 renders the derived page-1 slice, with stream counts + the pager\u2019s page-1 state', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    const facts = await browseFacts(page);
    assert.deepEqual(facts.cardIds, P1_IDS, `page 1 should render the stream\u2019s first ${PAGE_SIZE} records in order (derived), found ${facts.cardIds.length} cards`);
    assert.equal(facts.result, `${EX.length} items`, `the result line should read the full stream total "${EX.length} items", found "${facts.result}"`);
    assert.equal(facts.count, `page 1 of ${EX_PAGES}`, `the pager should read "page 1 of ${EX_PAGES}" (derived), found "${facts.count}"`);
    assert.equal(facts.prevDisabled, true, 'Prev must be disabled on page 1');
    assert.equal(facts.nextDisabled, false, 'Next must be enabled off the last page');

    // every section renders (deep links), with its STREAM count in the head
    const sectionCounts = await page.evaluate((cats) => {
      const out = {};
      for (const c of cats) out[c] = document.querySelector(`#items-${c} [data-count="items-${c}"]`)?.textContent ?? null;
      return out;
    }, CATS);
    for (const c of CATS) {
      assert.equal(sectionCounts[c], String(EX_CATS[c]), `the #items-${c} head count should read its stream total ${EX_CATS[c]}, found ${sectionCounts[c]}`);
    }

    // the strip: one chip per present category (berries first), stream counts
    const strip = await page.evaluate(() => {
      const nav = document.querySelector('.section-nav');
      if (!nav) return null;
      return {
        firstHref: nav.querySelector('a.chip')?.getAttribute('href') ?? null,
        chips: nav.querySelectorAll('a.chip').length,
        counts: [...nav.querySelectorAll('.section-nav__count')].map((s) => ({ id: s.getAttribute('data-count'), n: s.textContent })),
      };
    });
    assert.ok(strip, 'the .section-nav strip is missing');
    assert.equal(strip.chips, CATS.length, `expected ${CATS.length} strip chips (the present categories), found ${strip.chips}`);
    assert.equal(strip.firstHref, '#items-berries', 'berries lead the page — the first chip targets #items-berries');
    for (const c of CATS) {
      const s = strip.counts.find((x) => x.id === 'items-' + c);
      assert.ok(s, `the strip chip for ${c} carries no count`);
      assert.equal(s.n, String(EX_CATS[c]), `the strip\u2019s ${c} count should read ${EX_CATS[c]}, found ${s.n}`);
    }

    // the page-1 subgroups: one block per subgroup in the slice, its
    // count span = the subgroup\u2019s STREAM total (not the slice)
    const p1Groups = await page.evaluate(() =>
      [...document.querySelectorAll('.item-subgroup')].map((g) => ({
        id: g.id,
        subgroup: g.getAttribute('data-subgroup'),
        cards: g.querySelectorAll('.item-card').length,
        count: g.querySelector('.item-subgroup__count')?.textContent ?? null,
      }))
    );
    const expectedGroups = subgroupsOf(P1).map((sg) => {
      const cat = P1.find((r) => r.subgroup === sg).category;
      return {
        sg,
        cat,
        slice: P1.filter((r) => r.subgroup === sg).length,
        stream: EX.filter((r) => r.category === cat && r.subgroup === sg).length,
      };
    });
    assert.deepEqual(
      p1Groups.map((g) => g.subgroup),
      expectedGroups.map((g) => g.sg),
      'the page-1 subgroup blocks should follow the data\u2019s first-appearance order'
    );
    for (const g of p1Groups) {
      const e = expectedGroups.find((x) => x.sg === g.subgroup);
      assert.equal(g.id, `items-${e.cat}-${g.subgroup}`, `the subgroup block id should be items-<cat>-<subgroup> (found ${g.id})`);
      assert.equal(g.cards, e.slice, `the ${g.subgroup} block should hold its ${e.slice} page-1 cards, found ${g.cards}`);
      assert.equal(g.count, String(e.stream), `the ${g.subgroup} count should read its stream total ${e.stream}, found ${g.count}`);
    }
  } finally {
    await close();
  }
});

test('(b) items.html: paging walks the stream to the end — the per-page slices reassemble it, edges disable', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html' });
  try {
    const walked = [];
    for (let p = 1; p <= EX_PAGES; p++) {
      const facts = await browseFacts(page);
      assert.equal(facts.count, `page ${p} of ${EX_PAGES}`, `the pager should read "page ${p} of ${EX_PAGES}", found "${facts.count}"`);
      assert.deepEqual(facts.cardIds, sliceOf(EX, p).map((r) => r.id), `page ${p} should render the stream\u2019s derived slice ${sliceOf(EX, p).length} records, found ${facts.cardIds.length}`);
      walked.push(...facts.cardIds);
      if (p === EX_PAGES) {
        assert.equal(facts.nextDisabled, true, `Next must be disabled on the last page (${EX_PAGES})`);
        assert.equal(facts.prevDisabled, false, 'Prev must be enabled off page 1');
        break;
      }
      assert.equal(facts.nextDisabled, false, `Next must be enabled on page ${p}`);
      await page.click('#items-next');
      await page.waitForFunction(
        (n) => (document.querySelector('.items-pager__count')?.textContent ?? '').trim() === n,
        `page ${p + 1} of ${EX_PAGES}`,
        { timeout: SETTLE_TIMEOUT_MS }
      );
    }
    assert.deepEqual(walked, EX_IDS, 'the cards across ALL pages, in walk order, must reassemble the full stream in order');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(c) items.html: the sticky bar\u2019s search is in view on load at 1280 AND 360, and stays in view mid-scroll', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  for (const [width, height] of [
    [1280, 800],
    [360, 800],
  ]) {
    const { page, errors, close } = await openItems({ path: 'items.html', width, height });
    try {
      assert.deepEqual(errors, [], `unexpected page errors (@${width}): ${errors.join('; ')}`);

      const inView = (box) => box && box.y >= -1 && box.y + box.height <= height + 1;
      const loadBox = await page.locator('#items-search').boundingBox();
      assert.ok(inView(loadBox), `@${width}: on initial load the #items-search must be fully in view (box ${JSON.stringify(loadBox)}) — the PO\u2019s "where is the search?"`);

      // the bar pins: mid-scroll the search is still fully in view
      await page.evaluate(() => window.scrollTo(0, 4000));
      await page.waitForFunction(() => window.scrollY > 3000, null, { timeout: SETTLE_TIMEOUT_MS });
      const midBox = await page.locator('#items-search').boundingBox();
      assert.ok(inView(midBox), `@${width}: after scrolling 4000px the #items-search must still be fully in view (box ${JSON.stringify(midBox)})`);
    } finally {
      await close();
    }
  }
});

test('(d) items.html: subgroups — #items-held-mega-stones with its stream count, heads in first-appearance order, #items-field-inert present', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html' });
  try {
    // walk to the page holding the first mega stone (derived)
    for (let p = 1; p < MEGA_PAGE; p++) {
      await page.click('#items-next');
      await page.waitForFunction(
        (n) => (document.querySelector('.items-pager__count')?.textContent ?? '').trim() === n,
        `page ${p + 1} of ${EX_PAGES}`,
        { timeout: SETTLE_TIMEOUT_MS }
      );
    }

    const mega = await page.evaluate(() => {
      const block = document.getElementById('items-held-mega-stones');
      if (!block) return null;
      return {
        cards: block.querySelectorAll('.item-card').length,
        count: block.querySelector('.item-subgroup__count')?.textContent ?? null,
        heads: [...document.querySelectorAll('#items-held .item-subgroup__head')].map((h) => {
          const c = h.querySelector('.item-subgroup__count');
          if (c) c.remove();
          return h.textContent.trim();
        }),
      };
    });
    assert.ok(mega, `page ${MEGA_PAGE} must render the #items-held-mega-stones block (derived)`);
    assert.equal(mega.count, String(HELD_COUNTS['mega-stones']), `the mega-stones count should read its stream total ${HELD_COUNTS['mega-stones']}, found ${mega.count}`);
    assert.equal(mega.cards, MEGA_SLICE_COUNT, `the mega-stones block should hold its ${MEGA_SLICE_COUNT} page slice, found ${mega.cards}`);
    assert.deepEqual(mega.heads, MEGA_PAGE_HEADS.map(titleCase), 'the held subgroup heads on this page should follow the data\u2019s first-appearance order');

    // walk on to the page holding the first field record (derived)
    for (let p = MEGA_PAGE; p < FIELD_PAGE; p++) {
      await page.click('#items-next');
      await page.waitForFunction(
        (n) => (document.querySelector('.items-pager__count')?.textContent ?? '').trim() === n,
        `page ${p + 1} of ${EX_PAGES}`,
        { timeout: SETTLE_TIMEOUT_MS }
      );
    }
    const field = await page.evaluate(() => {
      const inert = document.getElementById('items-field-inert');
      if (!inert) return null;
      return {
        inertCards: inert.querySelectorAll('.item-card').length,
        inertCount: inert.querySelector('.item-subgroup__count')?.textContent ?? null,
        heads: [...document.querySelectorAll('#items-field .item-subgroup__head')].map((h) => {
          const c = h.querySelector('.item-subgroup__count');
          if (c) c.remove();
          return h.textContent.trim();
        }),
      };
    });
    assert.ok(field, `page ${FIELD_PAGE} must render the #items-field-inert block (derived)`);
    assert.equal(field.inertCards, INERT_SLICE_COUNT, `the field inert block should hold its ${INERT_SLICE_COUNT} page slice, found ${field.inertCards}`);
    assert.equal(field.inertCount, String(EX.filter((r) => r.category === 'field' && r.subgroup === 'inert').length), 'the inert count should read its stream total');
    assert.deepEqual(field.heads, FIELD_PAGE_HEADS.map(titleCase), 'the field subgroup heads on this page should follow the data\u2019s first-appearance order');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(e) items.html: the #rec-items-life-orb deep link (off page 1) renders its page synchronously and lands the card in view', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html#rec-items-' + LIFE_ORB.id });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    await page.waitForFunction(
      (id) => {
        const card = document.getElementById(id);
        if (!card) return false;
        const r = card.getBoundingClientRect();
        const strip = document.querySelector('.section-nav');
        const clear = strip ? strip.getBoundingClientRect().bottom : 0;
        return r.top >= clear - 1 && r.top < window.innerHeight;
      },
      'rec-items-' + LIFE_ORB.id,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    const landed = await page.evaluate((id) => {
      const card = document.getElementById(id);
      const r = card.getBoundingClientRect();
      const strip = document.querySelector('.section-nav');
      return {
        top: r.top,
        stripBottom: strip ? strip.getBoundingClientRect().bottom : 0,
        scrollY: window.scrollY,
        count: (document.querySelector('.items-pager__count')?.textContent ?? '').trim(),
        cards: document.querySelectorAll('.item-card').length,
      };
    }, 'rec-items-' + LIFE_ORB.id);
    assert.ok(landed.scrollY > 100, `the page should have scrolled to the card (scrollY ${landed.scrollY})`);
    assert.ok(landed.top >= landed.stripBottom - 1, `the card must land BELOW the pinned strip (card top ${landed.top}, strip bottom ${landed.stripBottom})`);
    assert.equal(landed.count, `page ${LO_PAGE} of ${EX_PAGES}`, `the deep link should render the page containing the record (derived page ${LO_PAGE}), found "${landed.count}"`);
    assert.equal(landed.cards, PAGE_SIZE, `that page renders a full slice (${PAGE_SIZE} cards)`);
  } finally {
    await close();
  }
});

test('(f) items.html: a berry deep link off page 1 lands the card and the berry DOM is intact', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html#rec-items-' + BERRY.id });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    await page.waitForFunction(
      (id) => {
        const el = document.getElementById(id);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.top < window.innerHeight;
      },
      'rec-items-' + BERRY.id,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    const facts = await browseFacts(page);
    assert.equal(facts.count, `page ${BERRY_PAGE} of ${EX_PAGES}`, `the berry deep link should render its derived page (${BERRY_PAGE}), found "${facts.count}"`);

    const card = await page.evaluate((id) => {
      const el = document.getElementById('rec-items-' + id);
      if (!el) return null;
      return {
        treat: el.querySelector('.item-card__treatrow .chip')?.textContent ?? null,
        flavors: [...el.querySelectorAll('.item-card__flavor-chip')].map((c) => c.textContent.trim()),
        meta: (el.querySelector('.item-card__meta')?.textContent ?? '').trim(),
      };
    }, BERRY.id);
    assert.ok(card, `the #rec-items-${BERRY.id} berry card is missing`);
    assert.equal(card.treat, 'Treat \u00B7 ' + BERRY.treat, `the treat chip should read "Treat \u00B7 ${BERRY.treat}"`);
    assert.equal(card.flavors.length, 5, `a berry card carries the five taste chips, found ${card.flavors.length}`);
    for (const axis of ['spicy', 'dry', 'sweet', 'bitter', 'sour']) {
      assert.ok(card.flavors.includes(`${axis} ${BERRY.flavor[axis]}`), `the taste strip should carry a "${axis} ${BERRY.flavor[axis]}" chip (data: ${BERRY.name})`);
    }
    assert.ok(card.meta.includes(`yield ${BERRY.yield.min}\u2013${BERRY.yield.max}`), `the meta line should carry the base yield range (got "${card.meta}")`);
    assert.ok(card.meta.includes(`${BERRY.stageDuration} min/stage`), `the meta line should carry the stage duration (got "${card.meta}")`);
    assert.ok(card.meta.includes(BERRY.firmness), `the meta line should carry the firmness (got "${card.meta}")`);
  } finally {
    await close();
  }
});

test('(g) items.html: the version toggle — the Vanilla total, the page clamped, the EX-only Life Orb gone, the URL rewritten', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html#rec-items-' + LIFE_ORB.id });
  try {
    // the EX deep link lands on page LO_PAGE (> VA_PAGES — the clamp case)
    let facts = await browseFacts(page);
    assert.equal(facts.count, `page ${LO_PAGE} of ${EX_PAGES}`, 'sanity: the EX deep link renders its derived page');

    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      (n) => (document.querySelector('#items-result')?.textContent ?? '').trim() === n,
      `${VA.length} items`,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    facts = await browseFacts(page);
    assert.equal(facts.result, `${VA.length} items`, `under Vanilla the result line should read the Vanilla stream total "${VA.length} items", found "${facts.result}"`);
    assert.equal(facts.count, `page ${VA_PAGES} of ${VA_PAGES}`, `the page must CLAMP from ${LO_PAGE} to the Vanilla stream\u2019s last page (${VA_PAGES}), found "${facts.count}"`);
    assert.deepEqual(facts.cardIds, sliceOf(VA, VA_PAGES).map((r) => r.id), 'the clamped page renders the Vanilla stream\u2019s derived last slice');
    assert.equal(facts.nextDisabled, true, 'Next is disabled on the clamped last page');
    assert.ok(!(await page.evaluate((id) => !!document.getElementById(id), 'rec-items-' + LIFE_ORB.id)), 'the EX-only Life Orb card must be gone under Vanilla');
    assert.ok(page.url().includes('version=vanilla'), 'the toggle rewrites the URL to ?version=vanilla');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(h) items.html: the filter — the full-match total, the min(pageSize, matches) slice, the empty sections, the query surviving a version toggle', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openItems({ path: 'items.html' });
  try {
    await page.fill('#items-search', QUERY);
    await page.waitForFunction(
      (n) => (document.querySelector('#items-result')?.textContent ?? '').trim() === n,
      `${EX_MATCHES.length} items match \u201C${QUERY}\u201D`,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    const facts = await browseFacts(page);
    assert.equal(facts.result, `${EX_MATCHES.length} items match \u201C${QUERY}\u201D`, 'the result line is the FULL filtered-stream total in the exact copy (curly quotes)');
    assert.deepEqual(facts.cardIds, EX_MATCHES.map((r) => r.id), `the visible slice is the matches\u2019 derived order (\u2264 a page here: ${EX_MATCHES.length} < ${PAGE_SIZE})`);
    assert.equal(facts.count, `page 1 of 1`, `a sub-page match set is one page, found "${facts.count}"`);
    assert.equal(facts.nextDisabled, true, 'Next is disabled on the single match page');

    /* the empty states vs the sections' OWN rendered labels (the label
     * table is a page literal — the live h2 text is the source the
     * contract's copy uses) */
    const empties = await page.evaluate((cats) => {
      const out = [];
      for (const c of cats) {
        const sec = document.getElementById('items-' + c);
        const p = sec ? sec.querySelector('.item-empty') : null;
        let label = null;
        const h2 = sec ? sec.querySelector('.section__head h2') : null;
        if (h2) {
          const cnt = h2.querySelector('[data-count]');
          if (cnt) cnt.remove();
          label = h2.textContent.trim();
        }
        out.push({ c, empty: p ? p.textContent.trim() : null, label });
      }
      return out;
    }, CATS);
    assert.equal(
      empties.filter((e) => e.empty !== null).length,
      EX_EMPTY_CATS.length,
      `the ${EX_EMPTY_CATS.length} no-match categories should each render their .item-empty state, found ${empties.filter((e) => e.empty !== null).length}`
    );
    for (const e of empties) {
      if (EX_EMPTY_CATS.includes(e.c)) {
        assert.equal(e.empty, `No ${e.label} match.`, `the #items-${e.c} empty state should read "No ${e.label} match." (found: "${e.empty}")`);
      } else {
        assert.equal(e.empty, null, `the #items-${e.c} section matches the query — it must NOT render an empty state`);
      }
    }

    // the query survives a version re-render (state is authoritative;
    // the fresh input is restored from it)
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      (n) => (document.querySelector('#items-result')?.textContent ?? '').trim() === n,
      `${VA_MATCHES.length} items match \u201C${QUERY}\u201D`,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    const after = await browseFacts(page);
    assert.equal(after.searchValue, QUERY, 'the query is restored to the re-rendered input');
    assert.deepEqual(after.cardIds, VA_MATCHES.map((r) => r.id), `under Vanilla the same query renders its ${VA_MATCHES.length} matches`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(i) items.html @360px: no horizontal overflow in either edition', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  for (const v of ['ex', 'vanilla']) {
    const { page, errors, close } = await openItems({ path: 'items.html', version: v, width: 360, height: 800 });
    try {
      assert.deepEqual(errors, [], `unexpected page errors (${v}): ${errors.join('; ')}`);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth + 1,
        `items.html @360px (${v}): the page overflows horizontally (scrollWidth ${overflow.scrollWidth} > ${overflow.innerWidth} + 1)`
      );
    } finally {
      await close();
    }
  }
});
