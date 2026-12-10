/**
 * Clean-URL suite (node --test, zero deps; Playwright resolved by the
 * harness) — issue #175. GitHub Pages already serves an extension-less
 * path for every page (measured against production by the PR 8 T0 probe:
 * all 11 nav ids return 200 byte-identical to their `.html` twin, and
 * bogus paths 404), so this suite pins the LINK side of that fact — the
 * URLs the site emits — plus the two behaviours the rewrite can break
 * silently.
 *
 * What is pinned here, and why each case exists:
 *   (a) every nav id renders AT ITS CLEAN URL — landmarks, zero
 *       console/pageerror, and the page's own nav link marked current.
 *       The active marker is what site/js/nav.js actually emits for the
 *       page named by <body data-page>: `aria-current="page"` AND the
 *       `site-nav__link--active` class (nav.js buildHeader). This case is
 *       GREEN before the link rewrite and must STAY green through it.
 *   (b) the JS-built nav hrefs are `./<id>` and the brand is `./index` —
 *       the ONLY coverage of nav.js's runtime link building (the shells'
 *       static nav is pinned by test/ui/responsive.test.mjs and the raw
 *       markup by test/e2e.test.mjs's drift tripwire).
 *   (c) a palette CROSS-page jump lands on the clean path, keeps the
 *       active version, and puts the deep-link target in view.
 *   (d) ★ a palette SAME-page jump FROM A CLEAN URL does not navigate,
 *       leaves the URL alone and scrolls to the target. Pins the CLEAN
 *       half of search.js's stem comparison: if the comparison stops
 *       agreeing on the clean form, every same-page result takes the
 *       cross-page branch — no console error, a visible quality loss in
 *       the most-used search path.
 *   (e) ★ the same, FROM A `.html` URL. Back-compat is a requirement, not
 *       a courtesy: already-shared links and old search results arrive on
 *       `.html`, so both URL forms must take the same-page branch. THIS is
 *       the case that catches the trap — reverting navigate() to a literal
 *       filename comparison leaves (d) GREEN and turns only this one red.
 *
 * Which mutation reddens what was MEASURED, not guessed (each mutation
 * applied, dist rebuilt, this file run, then reverted and diff-checked):
 *   - pageStem() returning its input unnormalised → (d) AND (e) red
 *   - pageStem() dropping its `.html` strip → (e) red, (d) green
 *   - navigate() reverted to a literal filename comparison → (e) red only
 * So (d) alone does not pin the comparison: only (d)+(e) together do.
 * Also measured: a `^\.\//` strip ahead of pageStem()'s `split('/').pop()`
 * was DEAD — the split already drops a leading `./` — so it has been REMOVED
 * from search.js rather than kept as documentation of a no-op. Verified over
 * every string up to length 7 on a `.`, `/` and page-id-letter alphabet
 * (67,977,560 of them): the two variants agree on all of them. The three
 * mutations above were re-run AFTER the removal and redden exactly the same
 * cases, so (d)/(e) are unaffected by it.
 *   (f) the version toggle on a clean URL keeps the clean path and gains
 *       `?version=` (version.js's replaceState) — green before and after
 *       the rewrite, pinning contract row 6.
 *
 * No page id, record id, anchor or URL form is mirrored here: the nav ids
 * and titles come from data/site.json, and the palette's target page and
 * deep-link anchor are READ OFF THE RUNNING SITE once per file (see
 * crossTarget()). The one literal is QUERY, a search term — nothing in
 * data/site.json can supply one.
 *
 * File shape follows the harness module header (test/ui/harness.mjs):
 * startServer in before(), closeAll + server.close in after(), and each
 * test guards with skipIfNoPlaywright(t).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));

/* --- derived literals (every one read out of data/site.json) -------------- */

/** The eleven nav page ids, in nav order. */
const NAV = site.nav;
/** The home page — nav[0], the directory-index target (data/site.json). */
const HOME = NAV[0];
/** A content page (nav[1]) — used where the case needs a page that is not
 * the home page, so the brand and the self nav link are distinguishable. */
const CONTENT = NAV[1];
/** The page's <h1>: the home page renders data/site.json's `hero.title`
 * (site/js/pages/home.js), every other page its `pages.<id>.title`. The
 * same derivation test/ui/responsive.test.mjs and test/ui/smoke.test.mjs
 * use. */
const expectedH1 = (id) => (id === HOME ? site.hero.title : site.pages[id].title);

/** The version the toggle switches AWAY from (the default is the one a
 * fresh context starts on — ?version= is never persisted, issue #124). */
const OTHER_VERSION = site.versions.order.find((v) => v !== site.defaultVersion);

/** The palette query. Row 0 targets a card on a DIFFERENT page than the
 * one this file opens, which is what makes (c) cross-page and (d)/(e)
 * same-page — both derived from that one row, never assumed. */
const QUERY = 'mega evolution';

const SETTLE_TIMEOUT_MS = 10_000; // guard for the state waits (a bound, not a sleep)

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the server too (the harness
  // header's contract, shared with test/ui/search.test.mjs).
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/* --- shared page-context helpers ------------------------------------------ */

/** Wait until the palette is open. */
async function waitForOpen(page, ctx) {
  await page.waitForFunction(
    () => document.getElementById('search-palette') && document.getElementById('search-palette').hidden === false,
    null,
    { timeout: SETTLE_TIMEOUT_MS }
  );
}

/** Type into the palette input and settle on the rendered first row. */
async function openAndQuery(page, ctx) {
  await page.click('#site-search-trigger');
  await waitForOpen(page, ctx);
  await page.fill('.search-palette__input', QUERY);
  await page.waitForSelector('.search-palette__row .search-palette__row-meta', { timeout: SETTLE_TIMEOUT_MS });
}

/** The first row's meta line — search.js renders the target page's NAV
 * TITLE from data/site.json there (never the raw filename). */
async function firstRowMeta(page) {
  return page.$eval('.search-palette__row .search-palette__row-meta', (el) => el.textContent.trim());
}

/** Wait until the anchored element is inside the viewport. */
async function waitForAnchorInViewport(page, anchorId, ctx) {
  await page.waitForFunction(
    (id) => {
      const el = document.getElementById(id);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top >= -1 && r.top <= window.innerHeight;
    },
    anchorId,
    { timeout: SETTLE_TIMEOUT_MS }
  );
  const box = await page.evaluate((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, scrollY: window.scrollY, innerHeight: window.innerHeight };
  }, anchorId);
  assert.ok(box, `${ctx}: the deep-link target #${anchorId} is missing from the loaded page`);
  assert.ok(
    box.top >= -1 && box.top <= box.innerHeight,
    `${ctx}: #${anchorId} is not in the viewport (top ${box.top}, innerHeight ${box.innerHeight})`
  );
}

/* --- the derived palette target ------------------------------------------- */

/**
 * Which page the palette's first row for QUERY targets, and the anchor
 * that row's deep link carries — both READ OFF THE RUNNING SITE, once per
 * file (lazily, memoised): the page from the row's meta line mapped back
 * through data/site.json's nav titles, the anchor from the URL the real
 * cross-page navigation produces. Neither is a mirrored literal, and
 * neither depends on how the site spells a URL.
 */
let crossTargetPromise = null;
function crossTarget() {
  if (!crossTargetPromise) crossTargetPromise = deriveCrossTarget();
  return crossTargetPromise;
}

async function deriveCrossTarget() {
  const { page, errors, close } = await openPage({ path: HOME });
  try {
    await openAndQuery(page, `${HOME} (target derivation)`);
    const meta = await firstRowMeta(page);
    const id = NAV.find((navId) => site.pages[navId].title === meta);
    assert.ok(id, `QUERY "${QUERY}" row 0 meta ${JSON.stringify(meta)} matches no data/site.json nav title — re-pick QUERY`);
    const from = page.url();
    await page.keyboard.press('Enter');
    await page.waitForURL((u) => u.href !== from, { timeout: SETTLE_TIMEOUT_MS });
    const hash = new URL(page.url()).hash;
    assert.ok(hash.length > 1, `QUERY "${QUERY}" cross-page deep link carried no #fragment — re-pick QUERY`);
    assert.deepEqual(errors, [], `unexpected page errors while deriving the palette target: ${errors.join('; ')}`);
    return { id, anchorId: hash.slice(1) };
  } finally {
    await close();
  }
}

/**
 * The same-page jump's assertions, shared by (d) and (e) so the two cases
 * really are identical apart from the URL form they start from.
 *
 * The bounded wait for the target comes FIRST: a same-page activation that
 * wrongly navigates would otherwise be read before the navigation had
 * started (page.keyboard.press resolves once the key is dispatched, not
 * once location.href has taken effect). Waiting for the target lets any
 * navigation happen, so the counters below are settled — and the wait
 * still succeeds on a broken build (the navigated page renders the same
 * card), which is exactly why the counter assertions come after it.
 */
async function assertSamePageJump({ page, urlBefore, anchorId, nav, ctx }) {
  await waitForAnchorInViewport(page, anchorId, ctx);
  assert.equal(
    nav.count,
    0,
    `${ctx}: a same-page activation must NOT navigate — the browser navigated to ${page.url()}. The palette's link form and the address bar's form must agree, or a same-page result takes the cross-page branch (issue #175 D-F)`
  );
  assert.equal(page.url(), urlBefore, `${ctx}: a same-page activation must not change the URL`);
  const facts = await page.evaluate(() => ({
    open: document.getElementById('search-palette') ? document.getElementById('search-palette').hidden === false : null,
    focus: document.activeElement ? document.activeElement.id || null : null,
  }));
  assert.equal(facts.open, false, `${ctx}: a successful Enter closes the palette`);
  assert.equal(facts.focus, 'site-search-trigger', `${ctx}: focus returns to #site-search-trigger, got ${facts.focus}`);
}

/** Run (d)/(e)'s body: open `urlPath`, query, and assert the same-page jump. */
async function samePageJumpCase({ urlPath, ctx }) {
  const { id: targetId, anchorId } = await crossTarget();
  const { page, errors, close } = await openPage({ path: urlPath });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on ${urlPath}: ${errors.join('; ')}`);
    await openAndQuery(page, ctx);
    const meta = await firstRowMeta(page);
    assert.equal(
      meta,
      site.pages[targetId].title,
      `${ctx}: row 0 must target the page we are ON, got ${JSON.stringify(meta)} — the premise of a same-page jump`
    );

    await page.evaluate(() => window.scrollTo(0, 0));
    const urlBefore = page.url();
    const nav = { count: 0 };
    page.on('framenavigated', () => {
      nav.count += 1;
    });

    await page.keyboard.press('Enter');
    await assertSamePageJump({ page, urlBefore, anchorId, nav, ctx });
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
}

/* --- (a) every nav id renders at its clean URL ---------------------------- */

for (const id of NAV) {
  test(`${id} at its clean URL renders cleanly and marks its own nav link current`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    const { page, errors, close } = await openPage({ path: id });
    try {
      // Zero console errors + pageerrors first: a pageerror carries the
      // actual JS exception, the useful signal when the DOM assertions
      // below would otherwise fail with bare mismatches.
      assert.deepEqual(errors, [], `GET /${id}: expected zero console errors and pageerrors, got: ${errors.join(' | ')}`);

      const facts = await page.evaluate(() => {
        const nav = document.querySelector('#site-header .site-nav');
        const h1 = document.querySelector('main h1');
        return {
          url: window.location.pathname,
          brand: document.querySelectorAll('#site-header .site-brand').length,
          nav: nav ? nav.querySelectorAll('a.site-nav__link').length : 0,
          main: document.querySelectorAll('main').length,
          h1Text: h1 ? h1.textContent.trim() : null,
          footer: document.querySelectorAll('#site-footer .site-footer__inner').length,
          // the active marker nav.js emits: aria-current="page" AND the
          // --active class, on the link for <body data-page>
          current: [...document.querySelectorAll('#site-header .site-nav a[aria-current="page"]')].map((a) => ({
            text: a.textContent.trim(),
            activeClass: a.classList.contains('site-nav__link--active'),
          })),
          bodyPage: document.body.getAttribute('data-page'),
        };
      });

      assert.equal(facts.url, `/${id}`, `GET /${id} must not be redirected — the address bar should still read /${id}, got ${facts.url}`);
      assert.equal(facts.brand, 1, `/${id}: expected exactly one header .site-brand (nav.js), found ${facts.brand}`);
      assert.equal(facts.nav, NAV.length, `/${id}: expected ${NAV.length} nav links (data/site.json nav), found ${facts.nav}`);
      assert.equal(facts.main, 1, `/${id}: expected exactly one <main>, found ${facts.main}`);
      assert.equal(
        facts.h1Text,
        expectedH1(id),
        `/${id}: h1 should read ${JSON.stringify(expectedH1(id))} (data/site.json ${id === HOME ? 'hero.title' : `pages.${id}.title`}), got ${JSON.stringify(facts.h1Text)}`
      );
      assert.equal(facts.footer, 1, `/${id}: expected exactly one footer .site-footer__inner (nav.js), found ${facts.footer}`);
      assert.equal(facts.bodyPage, id, `/${id}: <body data-page> should name the page, got ${JSON.stringify(facts.bodyPage)}`);
      assert.equal(
        facts.current.length,
        1,
        `/${id}: exactly one nav link must be marked current via aria-current="page" (nav.js), found ${facts.current.length}`
      );
      assert.equal(facts.current[0].text, site.pages[id].title, `/${id}: the current nav link should be the page's own (${JSON.stringify(site.pages[id].title)}), got ${JSON.stringify(facts.current[0].text)}`);
      assert.equal(facts.current[0].activeClass, true, `/${id}: the current nav link must also carry the site-nav__link--active class (nav.js)`);
    } finally {
      await close();
    }
  });
}

/* --- (b) the JS-built nav href form --------------------------------------- */

test('the JS-built nav hrefs are the clean ./<id> form and the brand links ./index', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // CONTENT, not HOME: on the home page the brand and the self nav link
  // are the same string, so a brand bug would hide behind a nav bug.
  const { page, errors, close } = await openPage({ path: CONTENT });
  try {
    const facts = await page.evaluate(() => ({
      hrefs: [...document.querySelectorAll('#site-header .site-nav a')].map((a) => a.getAttribute('href')),
      brand: document.querySelector('#site-header .site-brand').getAttribute('href'),
    }));
    assert.deepEqual(errors, [], `unexpected page errors on /${CONTENT}: ${errors.join('; ')}`);
    assert.deepEqual(
      facts.hrefs,
      NAV.map((id) => `./${id}`),
      `nav.js must build every nav href as the clean "./<id>" link (issue #175 D-A); expected ${JSON.stringify(NAV.map((id) => `./${id}`))}, got ${JSON.stringify(facts.hrefs)}`
    );
    assert.equal(
      facts.brand,
      `./${HOME}`,
      `nav.js must build the brand href as the clean home link "./${HOME}" (data/site.json nav[0] is "${HOME}", issue #175 D-A), got ${JSON.stringify(facts.brand)}`
    );
  } finally {
    await close();
  }
});

/* --- (c) the palette CROSS-page jump -------------------------------------- */

test('the palette cross-page jump lands on the clean page path with the active version and the target in view', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { id: targetId, anchorId } = await crossTarget();
  const { page, errors, close } = await openPage({ path: HOME });
  try {
    await openAndQuery(page, `${HOME} (cross-page jump)`);
    const meta = await firstRowMeta(page);
    assert.equal(
      meta,
      site.pages[targetId].title,
      `${HOME} (cross-page jump): row 0 must target the ${JSON.stringify(site.pages[targetId].title)} page, got ${JSON.stringify(meta)}`
    );

    await page.keyboard.press('Enter');
    await page.waitForURL((u) => u.pathname !== `/${HOME}`, { timeout: SETTLE_TIMEOUT_MS });

    const url = new URL(page.url());
    assert.ok(
      !url.pathname.endsWith('.html'),
      `the cross-page deep link must use the clean path: expected "/${targetId}", got "${url.pathname}" (issue #175 D-A — the link the palette emits is a link like every other)`
    );
    assert.equal(url.pathname, `/${targetId}`, `the cross-page jump must land on the ${JSON.stringify(site.pages[targetId].title)} page, got pathname "${url.pathname}"`);
    assert.equal(
      url.searchParams.get('version'),
      site.defaultVersion,
      `the cross-page jump must carry the active version (issue #122), got ?version=${url.searchParams.get('version')}`
    );
    assert.equal(url.hash, `#${anchorId}`, `the cross-page jump must carry the per-card deep link (issue #45), got "${url.hash}"`);

    await page.waitForFunction(() => typeof window.ROGUE !== 'undefined' && (document.querySelector('main')?.textContent || '').trim().length > 0, null, { timeout: SETTLE_TIMEOUT_MS });
    await waitForAnchorInViewport(page, anchorId, `${targetId} after the cross-page jump`);
    assert.equal(
      await page.evaluate(() => (document.getElementById('search-palette')?.hidden === false)),
      false,
      'a successful Enter closes the palette'
    );
    assert.deepEqual(errors, [], `unexpected page errors after the cross-page jump: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

/* --- (d) ★ the palette SAME-page jump from a CLEAN URL -------------------- */

test('the palette same-page jump from a CLEAN url does not navigate and leaves the url alone', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { id: targetId } = await crossTarget();
  await samePageJumpCase({ urlPath: targetId, ctx: `same-page jump from /${targetId} (clean)` });
});

/* --- (e) ★ the palette SAME-page jump from a `.html` URL ------------------ */

test('the palette same-page jump from a .html url behaves identically (back-compat)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // The `.html` form is not legacy noise: already-shared links and old
  // search results arrive on it, and Pages serves it 200 (measured —
  // byte-identical to the clean URL, PR 8 T0 probe), so it must keep
  // working. Same body as (d), only the URL form differs.
  const { id: targetId } = await crossTarget();
  await samePageJumpCase({ urlPath: `${targetId}.html`, ctx: `same-page jump from /${targetId}.html` });
});

/* --- (f) the version toggle on a clean URL -------------------------------- */

test('the version toggle on a clean url keeps the clean path and gains ?version=', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const ctx = `/${CONTENT} (clean) version toggle`;
  const { page, errors, close } = await openPage({ path: CONTENT });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on /${CONTENT}: ${errors.join('; ')}`);
    await page.click(`.version-toggle__option[data-version="${OTHER_VERSION}"]`);
    await page.waitForFunction((v) => window.ROGUE.version === v, OTHER_VERSION, { timeout: SETTLE_TIMEOUT_MS });

    const url = new URL(page.url());
    assert.ok(
      !url.pathname.endsWith('.html'),
      `${ctx}: the clean path must survive the toggle — expected "/${CONTENT}", got "${url.pathname}" (issue #175 contract row 6)`
    );
    assert.equal(url.pathname, `/${CONTENT}`, `${ctx}: replaceState must keep the clean path "/${CONTENT}", got "${url.pathname}"`);
    assert.equal(
      url.searchParams.get('version'),
      OTHER_VERSION,
      `${ctx}: the toggle must record the choice in the URL (?version= is never persisted, issue #124), got ?version=${url.searchParams.get('version')}`
    );
    assert.deepEqual(errors, [], `unexpected page errors after the toggle: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});