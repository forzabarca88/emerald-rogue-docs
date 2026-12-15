/**
 * Release-axis behavior suite (node --test, zero deps; Playwright resolved
 * by the harness). Issue #211, round 2: the documented game release must be
 * visible ABOVE THE FOLD (not footer-only) and the releases must be genuinely
 * toggleable, with older releases documented.
 *
 * The surfaces under test, all derived from data/site.json `releases` at
 * load (never hardcoded here, same style as version.test.mjs):
 *
 *   index.html: the hero release line (`.hero__release`): the documented
 *                release's name plus every branch label/version pair
 *                (versions.order), and a link targeting the Versions page
 *                #releases anchor.
 *   versions.html: the #releases section: one chip per `releases.list`
 *                entry (`button[data-release]`, aria-pressed state), the
 *                documented release pressed by default, and the selected
 *                release's detail (name, date, versions, saveVersion).
 *                Selecting a non-documented (historical) release rewrites
 *                the URL to ?release=<id> (history.replaceState), switches
 *                the detail to that release's facts, and shows an honesty
 *                note (`.releases-honesty` inside #releases) naming the
 *                documented release: the guide's records are based on it,
 *                whatever release the selector shows.
 *   every page (all 12 shells): the header release control (issue #211
 *                round 3, the owner's reachability ask): a
 *                `.release-toggle` group in #site-header, one
 *                `.release-toggle__option` button per `releases.list`
 *                entry (label = entry.name, data-release = entry.id),
 *                the documented entry active by default, mirroring the
 *                version toggle's idiom. Clicking an option runs the
 *                SAME ?release= contract from any page (the pages other
 *                than versions carry no #releases section, so the header
 *                control is their only release surface); a non-documented
 *                selection raises the `.release-toggle--historical`
 *                modifier + a group title. The control is nav.js-emitted
 *                (JS-only, like the search trigger + version toggle) and
 *                wraps to its own row at narrow widths (the 360px row-1
 *                budget cannot fit it inline).
 *
 * Precedence mirrors the ?version= contract of site/js/version.js (issue
 * #124): ?release= URL param > localStorage ('emerald-rogue-release') >
 * `releases.documented` default. A ?release= param is a ONE-TIME override
 * (it wins for that load only and is never stored); an explicit chip click
 * persists (a param-less reload keeps it), including a click on the chip a
 * ?release= param already activated (the explicit click is what saves).
 *
 * RED-FIRST (issue #211, round 2, step 2): this suite fails until the data
 * (the multi-entry releases list with date/saveVersion fields), the hero
 * release line, site/js/release.js and the #releases section land. Tests
 * that need a historical entry assert that data contract explicitly first,
 * so the red reason is the missing data, never a vacuous pass.
 *
 * Waiting is always on a release-specific DOM state (the chip press, the
 * URL rewrite, the detail facts), never an arbitrary sleep.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));

/* Every expectation below is derived from data/site.json at load: the
   releases list, the documented pointer, the branch order/labels. The
   "historical" entry is the LAST list entry whose id differs from the
   documented one (the oldest documented release). */
const releases = site.releases || {};
const releasesList = Array.isArray(releases.list) ? releases.list : [];
const documented = releasesList.find((entry) => entry && entry.id === releases.documented);
const historical = [...releasesList].reverse().find((entry) => entry && entry.id !== releases.documented);
const order = (site.versions && site.versions.order) || [];
const labels = (site.versions && site.versions.labels) || {};
const STORAGE_KEY = 'emerald-rogue-release';

const SETTLE_TIMEOUT_MS = 10_000; // guard for the state waits below (a bound, not a sleep)

/* The 12 served shells: the eleven nav pages (data/site.json `nav`, each
   served as ./<id>.html) plus the 404 fallback (a build convention, not a
   nav page — the same set the e2e script-order pins cover). */
const SHELLS = [...site.nav.map((id) => `${id}.html`), '404.html'];

/* Same-row offsetTop tolerance (px), mirroring responsive.test.mjs:
   .site-header__inner vertically centers items of differing heights in a
   row, so one-row items' offsetTop spread stays well under 20px, while a
   wrapped row sits a full row (~40px) lower. */
const SAME_ROW_PX = 20;

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the dist/ build too (same
  // pattern as version.test.mjs).
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/* --- derived-literal guards (ARRANGE-phase data contracts) --------------- */

/** The documented pointer must name a real entry (the suite's data contract). */
function assertDocumentedEntry() {
  assert.ok(
    documented,
    `data/site.json releases.documented (${JSON.stringify(releases.documented)}) does not name an entry in releases.list, so the expected release facts cannot be derived`
  );
}

/** The entry carries the non-empty fields the #releases detail renders. */
function assertDetailFields(entry, label) {
  for (const field of ['name', 'date', 'saveVersion']) {
    assert.ok(
      entry && typeof entry[field] === 'string' && entry[field] !== '',
      `data/site.json releases.list "${entry && entry.id}" must carry a non-empty ${field} for the #releases detail to render (${label}), got ${JSON.stringify(entry && entry[field])}`
    );
  }
}

/** The historical entry exists and differs from the documented one in the
 * fields the detail-switch assertions key off (date, saveVersion). */
function assertHistoricalEntry() {
  assert.ok(
    historical,
    'data/site.json releases.list must document at least one historical release (an entry whose id differs from releases.documented) for the release selector to have anything to switch to (issue #211)'
  );
  assertDocumentedEntry();
  assertDetailFields(historical, 'the historical release detail');
  assertDetailFields(documented, 'the documented release detail');
  assert.notEqual(
    historical.date,
    documented.date,
    'the historical and documented entries must carry different dates for the detail-switch assertions to be meaningful'
  );
  assert.notEqual(
    historical.saveVersion,
    documented.saveVersion,
    'the historical and documented entries must carry different saveVersion markers for the detail-switch assertions to be meaningful'
  );
}

/* --- shared helpers (all page-context functions must be self-contained) --- */

/** The #releases section's chip state + text + honesty note, or null when
 * the section is absent. */
const chipState = () => {
  const section = document.getElementById('releases');
  if (!section) return null;
  return {
    chips: [...section.querySelectorAll('button[data-release]')].map((b) => ({
      id: b.getAttribute('data-release'),
      pressed: b.getAttribute('aria-pressed'),
      label: b.textContent.trim(),
    })),
    text: section.textContent,
    honesty: section.querySelector('.releases-honesty')?.textContent.trim() ?? null,
  };
};

/** Wait until the chip with id `id` carries the given aria-pressed state. */
const waitForChipPressed = (page, id, pressed) =>
  page.waitForFunction(
    ([chipId, state]) => {
      const chip = document.querySelector(`#releases button[data-release="${chipId}"]`);
      return chip !== null && chip.getAttribute('aria-pressed') === state;
    },
    [id, pressed],
    { timeout: SETTLE_TIMEOUT_MS }
  );

/** The header release control's state (or null when absent): the group's
 * role + accessible label + historical cue (the --historical modifier and
 * the title attribute), and one fact per option keyed by data-release. */
const releaseToggleState = () => {
  const group = document.querySelector('#site-header .release-toggle');
  if (!group) return null;
  return {
    role: group.getAttribute('role'),
    label: group.getAttribute('aria-label'),
    historical: group.classList.contains('release-toggle--historical'),
    title: group.getAttribute('title'),
    options: [...group.querySelectorAll('.release-toggle__option')].map((b) => ({
      tag: b.tagName,
      id: b.getAttribute('data-release'),
      pressed: b.getAttribute('aria-pressed'),
      active: b.classList.contains('release-toggle__option--active'),
      label: b.textContent.trim(),
    })),
  };
};

/** Wait until the header release option with id `id` carries the given
 * aria-pressed state (the header-side twin of waitForChipPressed). */
const waitForReleasePressed = (page, id, pressed) =>
  page.waitForFunction(
    ([optId, state]) => {
      const opt = document.querySelector(`#site-header .release-toggle__option[data-release="${optId}"]`);
      return opt !== null && opt.getAttribute('aria-pressed') === state;
    },
    [id, pressed],
    { timeout: SETTLE_TIMEOUT_MS }
  );

/** The header row geometry for the wrap contract: the offsetTops of the
 * brand, version toggle, release toggle and nav (all relative to the
 * positioned sticky #site-header, so comparable), plus the header's and
 * the document's horizontal overflow facts. */
const headerGeometry = () => {
  const top = (sel) => {
    const el = document.querySelector(sel);
    return el ? el.offsetTop : null;
  };
  return {
    brandTop: top('#site-header .site-brand'),
    toggleTop: top('#site-header .version-toggle'),
    releaseTop: top('#site-header .release-toggle'),
    navTop: top('#site-header .site-nav'),
    headerScrollWidth: document.querySelector('#site-header')?.scrollWidth ?? null,
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
};

/* --- the suite ------------------------------------------------------------ */

test('index.html: the hero carries the documented release line with a link to the Versions #releases anchor (issue #211)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE: the expected fragments, all derived from data/site.json
  assertDocumentedEntry();
  assert.ok(
    typeof documented.name === 'string' && documented.name !== '',
    `data/site.json releases.list "${releases.documented}" must carry a non-empty name for the hero release line, got ${JSON.stringify(documented.name)}`
  );
  for (const id of order) {
    assert.ok(
      typeof documented.versions[id] === 'string' && documented.versions[id] !== '',
      `data/site.json releases.list "${releases.documented}" versions.${id} must be a non-empty string (the hero release line is built from versions.order), got ${JSON.stringify(documented.versions[id])}`
    );
  }

  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // ACT
    const hero = await page.evaluate(() => {
      const el = document.querySelector('.hero__release');
      if (!el) return null;
      const link = el.querySelector('a');
      return { text: el.textContent.trim(), linkHref: link ? link.getAttribute('href') : null };
    });

    // ASSERT: the line exists in the hero and carries the documented
    // release's name plus every branch label/version pair
    assert.ok(
      hero,
      'index.html: the hero must carry a .hero__release element (the above-the-fold documented release line, issue #211)'
    );
    assert.ok(
      hero.text.includes(documented.name),
      `the hero release line must contain the documented release name "${documented.name}" (data/site.json releases.list "${releases.documented}"), got: ${JSON.stringify(hero.text)}`
    );
    for (const id of order) {
      assert.ok(
        hero.text.includes(labels[id]),
        `the hero release line must contain the branch label "${labels[id]}" (data/site.json versions.labels.${id}), got: ${JSON.stringify(hero.text)}`
      );
      assert.ok(
        hero.text.includes(documented.versions[id]),
        `the hero release line must contain the version "${documented.versions[id]}" (data/site.json releases.list "${releases.documented}" versions.${id}), got: ${JSON.stringify(hero.text)}`
      );
    }

    // the link targets the Versions page #releases anchor
    assert.ok(
      hero.linkHref,
      `the hero release line must carry a link to the Versions page releases section (#releases), got: ${JSON.stringify(hero.text)}`
    );
    const linkUrl = new URL(hero.linkHref, page.url());
    assert.ok(
      /\/versions(\.html)?$/.test(linkUrl.pathname),
      `the hero release link must target the Versions page, got href="${hero.linkHref}"`
    );
    assert.equal(
      linkUrl.hash,
      '#releases',
      `the hero release link must target the Versions page #releases anchor, got href="${hero.linkHref}"`
    );
  } finally {
    await close();
  }
});

test('versions.html: the #releases section lists one chip per release with the documented release pressed and its detail shown (issue #211)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertDocumentedEntry();
  const listIds = releasesList.map((entry) => entry && entry.id);

  const { page, errors, close } = await openPage({ path: 'versions.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // ACT
    const facts = await page.evaluate(chipState);

    // ASSERT: the section exists with one chip per releases.list entry
    assert.ok(
      facts,
      'versions.html: a #releases section must exist (the documented releases selector, issue #211)'
    );
    assert.equal(
      facts.chips.length,
      releasesList.length,
      `the #releases section must carry one chip per releases.list entry (${releasesList.length}), got ${facts.chips.length}`
    );
    assert.deepEqual(
      facts.chips.map((c) => c.id).sort(),
      [...listIds].sort(),
      'the #releases chips must be keyed by exactly the releases.list entry ids (data-release)'
    );
    for (const chip of facts.chips) {
      assert.ok(
        chip.pressed === 'true' || chip.pressed === 'false',
        `the "${chip.id}" chip must carry an aria-pressed state ("true" or "false"), got ${JSON.stringify(chip.pressed)}`
      );
    }

    // the documented release is pressed by default; every other chip is not
    assert.equal(
      facts.chips.find((c) => c.id === releases.documented)?.pressed,
      'true',
      `the documented release "${releases.documented}" chip must be aria-pressed="true" by default`
    );
    for (const chip of facts.chips) {
      if (chip.id !== releases.documented) {
        assert.equal(
          chip.pressed,
          'false',
          `the "${chip.id}" chip must not be pressed while the documented release is the selection`
        );
      }
    }

    // the detail shows the selected (documented) release's facts
    for (const [field, value] of [
      ['name', documented.name],
      ['date', documented.date],
      ['saveVersion', documented.saveVersion],
    ]) {
      assert.ok(
        typeof value === 'string' && value !== '',
        `data/site.json releases.list "${releases.documented}" must carry a non-empty ${field} for the #releases detail to show, got ${JSON.stringify(value)}`
      );
      assert.ok(
        facts.text.includes(value),
        `the #releases detail must show the documented release's ${field} "${value}" (data/site.json releases.list "${releases.documented}"), got: ${JSON.stringify(facts.text)}`
      );
    }
    for (const id of order) {
      assert.ok(
        facts.text.includes(documented.versions[id]),
        `the #releases detail must show the documented release's versions.${id} "${documented.versions[id]}" (data/site.json), got: ${JSON.stringify(facts.text)}`
      );
    }
  } finally {
    await close();
  }
});

test('versions.html: selecting a historical chip rewrites the URL to ?release=<id>, switches the detail and shows the honesty note (issue #211)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE: the historical entry is the data contract this test needs
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'versions.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // ACT: click the historical chip, settle on the URL rewrite AND the
    // detail switch (the historical saveVersion in the section text)
    await page.click(`#releases button[data-release="${historical.id}"]`);
    await page.waitForFunction(
      (id) => new URLSearchParams(window.location.search).get('release') === id,
      historical.id,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    await page.waitForFunction(
      (sv) => (document.getElementById('releases')?.textContent || '').includes(sv),
      historical.saveVersion,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    // ASSERT
    const facts = await page.evaluate(chipState);
    assert.ok(facts, 'the #releases section must exist after the chip click');
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      historical.id,
      `clicking the "${historical.id}" chip must rewrite the URL to ?release=${historical.id} (history.replaceState), got ${page.url()}`
    );
    assert.equal(
      facts.chips.find((c) => c.id === historical.id)?.pressed,
      'true',
      `the "${historical.id}" chip must be aria-pressed="true" once selected`
    );
    assert.equal(
      facts.chips.find((c) => c.id === releases.documented)?.pressed,
      'false',
      'the documented release chip must be aria-pressed="false" while a historical release is selected'
    );
    for (const [field, value] of [
      ['name', historical.name],
      ['date', historical.date],
      ['saveVersion', historical.saveVersion],
    ]) {
      assert.ok(
        facts.text.includes(value),
        `the #releases detail must switch to the historical release's ${field} "${value}" (data/site.json releases.list "${historical.id}"), got: ${JSON.stringify(facts.text)}`
      );
    }
    for (const id of Object.keys(historical.versions || {})) {
      assert.ok(
        facts.text.includes(historical.versions[id]),
        `the #releases detail must show the historical release's versions.${id} "${historical.versions[id]}" (data/site.json), got: ${JSON.stringify(facts.text)}`
      );
    }

    // the detail really switched: the documented release's date and
    // saveVersion markers are gone from the section (the honesty note names
    // the documented RELEASE, it never carries its date/saveVersion)
    assert.ok(
      !facts.text.includes(documented.saveVersion),
      `the #releases detail must not still show the documented release's saveVersion "${documented.saveVersion}" after the switch, got: ${JSON.stringify(facts.text)}`
    );
    assert.ok(
      !facts.text.includes(documented.date),
      `the #releases detail must not still show the documented release's date "${documented.date}" after the switch, got: ${JSON.stringify(facts.text)}`
    );

    // the honesty note names the documented release: the guide's records
    // are based on it, whatever release the selector shows
    assert.ok(
      facts.honesty,
      'selecting a historical release must show an honesty note (.releases-honesty inside #releases) stating the guide records are based on the documented release'
    );
    assert.ok(
      facts.honesty.includes(documented.name),
      `the honesty note must name the documented release "${documented.name}" (data/site.json releases.documented), got: ${JSON.stringify(facts.honesty)}`
    );
  } finally {
    await close();
  }
});

test('versions.html: a ?release= param wins over the stored choice and is a one-time override that never persists (issue #211)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'versions.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // store the documented release first: the ?release= param below must
    // beat it (param > localStorage > default)
    await page.evaluate(
      ([key, value]) => window.localStorage.setItem(key, value),
      [STORAGE_KEY, releases.documented]
    );

    // ACT 1: reload WITH ?release=<historical>: the param must win over the
    // stored documented choice
    await page.goto(`${server.url}/versions.html?release=${encodeURIComponent(historical.id)}`, {
      waitUntil: 'domcontentloaded',
    });
    await waitForChipPressed(page, historical.id, 'true');

    // ASSERT 1: the param selection won
    const selected = await page.evaluate(chipState);
    assert.ok(selected, 'the #releases section must exist on the ?release= load');
    assert.equal(
      selected.chips.find((c) => c.id === historical.id)?.pressed,
      'true',
      `?release=${historical.id} must select the historical release over the stored documented choice`
    );
    assert.ok(
      selected.text.includes(historical.saveVersion),
      'the ?release= selection must drive the detail (the historical release facts are shown)'
    );
    // the one-time override never stored: the stored choice is untouched
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
    assert.equal(
      stored,
      releases.documented,
      'the ?release= param load must not overwrite the stored choice (the one-time-override contract)'
    );

    // ACT 2: navigate WITHOUT the param: the override was one-time, so the
    // stored choice (the documented release) drives the render
    await page.goto(`${server.url}/versions.html`, { waitUntil: 'domcontentloaded' });
    await waitForChipPressed(page, releases.documented, 'true');

    // ASSERT 2
    const after = await page.evaluate(chipState);
    assert.ok(after, 'the #releases section must exist after the param-less reload');
    assert.equal(
      after.chips.find((c) => c.id === releases.documented)?.pressed,
      'true',
      'without the ?release= param the stored documented choice must drive the selection (the override never persisted)'
    );
    assert.ok(
      after.text.includes(documented.saveVersion),
      'the param-less reload must show the documented release detail again'
    );
    assert.ok(
      !after.text.includes(historical.saveVersion),
      'the param-less reload must not keep the historical selection (the override never persisted)'
    );
    assert.ok(!after.honesty, 'the documented release selected: no honesty note (the note flags a non-documented selection only)');
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      null,
      'the reloaded URL carries no ?release= param'
    );
  } finally {
    await close();
  }
});

test('versions.html: an unknown ?release= value falls back to the documented release (issue #211)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE: an id guaranteed absent from the committed releases data, so
  // the param can only validate to nothing
  assertDocumentedEntry();
  const unknown = '9.9.9';
  assert.ok(
    !releasesList.some((entry) => entry && entry.id === unknown),
    `data/site.json releases.list must not carry "${unknown}" for the unknown-?release= fallback test to be meaningful`
  );

  const { page, errors, close } = await openPage({ path: 'versions.html', query: { release: unknown } });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // ACT: settle on the fallback selection: the documented chip pressed
    await waitForChipPressed(page, releases.documented, 'true');

    // ASSERT: the unknown param was validated against releases.list and
    // discarded, so the default selection (the documented release) drives
    // the render
    const facts = await page.evaluate(chipState);
    assert.ok(facts, 'the #releases section must exist on the unknown-?release= load');
    assert.equal(
      facts.chips.find((c) => c.id === releases.documented)?.pressed,
      'true',
      `an unknown ?release=${unknown} must fall back to the documented release "${releases.documented}" (the param whitelist rejects it)`
    );
    for (const chip of facts.chips) {
      if (chip.id !== releases.documented) {
        assert.equal(
          chip.pressed,
          'false',
          `the "${chip.id}" chip must not be pressed on the unknown-?release= fallback`
        );
      }
    }
    assert.ok(
      facts.text.includes(documented.saveVersion),
      'the fallback detail must show the documented release facts'
    );
    assert.ok(!facts.honesty, 'the documented release selected: no honesty note (the note flags a non-documented selection only)');
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      null,
      'the discarded unknown param must not be stored (the one-time-override contract)'
    );
  } finally {
    await close();
  }
});

test('versions.html: an explicit chip click persists the choice across a reload (issue #211)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'versions.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // ACT: click the historical chip, settle on the URL rewrite + detail switch
    await page.click(`#releases button[data-release="${historical.id}"]`);
    await page.waitForFunction(
      (id) => new URLSearchParams(window.location.search).get('release') === id,
      historical.id,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    await page.waitForFunction(
      (sv) => (document.getElementById('releases')?.textContent || '').includes(sv),
      historical.saveVersion,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    // the explicit click stored the choice
    const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
    assert.equal(stored, historical.id, 'clicking a release chip stores the choice (the explicit-click contract)');

    // ACT: reload WITHOUT the param: the stored choice must drive the render
    await page.goto(`${server.url}/versions.html`, { waitUntil: 'domcontentloaded' });
    await waitForChipPressed(page, historical.id, 'true');

    // ASSERT
    const facts = await page.evaluate(chipState);
    assert.ok(facts, 'the #releases section must exist after the reload');
    assert.equal(
      facts.chips.find((c) => c.id === historical.id)?.pressed,
      'true',
      'the reload without ?release= must keep the clicked release selected (the stored choice)'
    );
    assert.ok(
      facts.text.includes(historical.saveVersion),
      'the reloaded detail shows the stored release facts'
    );
    assert.ok(
      !facts.text.includes(documented.saveVersion),
      'the reloaded detail no longer shows the documented release facts'
    );
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      null,
      'the reloaded URL carries no ?release= param'
    );
  } finally {
    await close();
  }
});

test('versions.html: clicking the ALREADY-active release (a ?release= override) persists the choice (issue #124 semantics)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'versions.html', query: { release: historical.id } });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // the ?release= override made the historical release active for this
    // load; the stored preference is still unset
    await waitForChipPressed(page, historical.id, 'true');
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      null,
      'the ?release= override alone never stores (the one-time-override contract)'
    );

    // ACT: clicking the ALREADY-active chip is an explicit choice: it must
    // store even though the selection does not change
    await page.click(`#releases button[data-release="${historical.id}"]`);
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      historical.id,
      'clicking the active release chip stores the choice (issue #124 semantics: the same-selection click is an explicit choice)'
    );

    // navigate WITHOUT the param: the stored choice must drive the render
    await page.goto(`${server.url}/versions.html`, { waitUntil: 'domcontentloaded' });
    await waitForChipPressed(page, historical.id, 'true');

    // ASSERT
    const after = await page.evaluate(chipState);
    assert.ok(after, 'the #releases section must exist after the param-less reload');
    assert.equal(
      after.chips.find((c) => c.id === historical.id)?.pressed,
      'true',
      'the param-less reload keeps the clicked release selected (the stored choice)'
    );
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      null,
      'the reloaded URL carries no ?release= param'
    );
  } finally {
    await close();
  }
});

/* --- round 3: the global header release control (issue #211) --------------- */

test('every page header carries the release toggle: one option per releases.list entry, the documented release active by default (issue #211 r3)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE: the data contracts the header control renders from
  assertDocumentedEntry();
  assert.ok(
    releasesList.length > 0,
    'data/site.json releases.list must carry at least one entry for the header release toggle'
  );
  for (const entry of releasesList) {
    assert.ok(
      entry && typeof entry.name === 'string' && entry.name !== '',
      `data/site.json releases.list "${entry && entry.id}" must carry a non-empty name for the header toggle option label, got ${JSON.stringify(entry && entry.name)}`
    );
  }
  const listIds = releasesList.map((entry) => entry && entry.id);

  for (const shell of SHELLS) {
    const { page, errors, close } = await openPage({ path: shell });
    try {
      assert.deepEqual(errors, [], `${shell}: unexpected page errors: ${errors.join('; ')}`);

      // ACT
      const state = await page.evaluate(releaseToggleState);

      // ASSERT: the group exists with the Versions chip row's a11y contract
      assert.ok(
        state,
        `${shell}: #site-header must carry a .release-toggle group (the global release control every page needs, issue #211 r3)`
      );
      assert.equal(
        state.role,
        'group',
        `${shell}: the release toggle must be a role="group" (the version toggle's a11y idiom), got ${JSON.stringify(state.role)}`
      );
      assert.equal(
        state.label,
        'Game release',
        `${shell}: the release toggle group must carry aria-label="Game release" (the same label as the Versions chip row), got ${JSON.stringify(state.label)}`
      );

      // one option per releases.list entry, in the list's own (newest-first) order
      assert.equal(
        state.options.length,
        releasesList.length,
        `${shell}: the release toggle must carry one option per releases.list entry (${releasesList.length}), got ${state.options.length}`
      );
      assert.deepEqual(
        state.options.map((o) => o.id),
        listIds,
        `${shell}: the release toggle options must be keyed by exactly the releases.list entry ids, newest-first (data-release)`
      );
      for (const [i, option] of state.options.entries()) {
        assert.equal(
          option.tag,
          'BUTTON',
          `${shell}: the release toggle options must be <button> elements (the version toggle idiom), got ${JSON.stringify(option.tag)}`
        );
        assert.equal(
          option.label,
          releasesList[i].name,
          `${shell}: the "${option.id}" option label must be the entry name "${releasesList[i].name}" (data/site.json releases.list), got ${JSON.stringify(option.label)}`
        );
        assert.ok(
          option.pressed === 'true' || option.pressed === 'false',
          `${shell}: the "${option.id}" option must carry an aria-pressed state ("true" or "false"), got ${JSON.stringify(option.pressed)}`
        );
      }

      // the documented release is active by default: pressed + --active,
      // every other option off, and no historical cue
      assert.equal(
        state.options.filter((o) => o.pressed === 'true').length,
        1,
        `${shell}: exactly one release option must be aria-pressed="true" by default`
      );
      for (const option of state.options) {
        const isDocumented = option.id === releases.documented;
        assert.equal(
          option.pressed,
          isDocumented ? 'true' : 'false',
          `${shell}: the "${option.id}" option must be aria-pressed="${isDocumented}" with the documented release "${releases.documented}" as the default selection`
        );
        assert.equal(
          option.active,
          isDocumented,
          `${shell}: the "${option.id}" option must carry .release-toggle__option--active exactly when it is the selection`
        );
      }
      assert.equal(
        state.historical,
        false,
        `${shell}: the documented release is the default selection, so the group must NOT carry the .release-toggle--historical modifier`
      );
      assert.equal(
        state.title,
        null,
        `${shell}: the documented release is the default selection, so the group must carry no historical title`
      );
    } finally {
      await close();
    }
  }
});

test('the release toggle wraps below brand + version toggle at 360×640 (nav below it, no overflow) and shares row 1 at 1280×800 (issue #211 r3)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE: the measured 360px row-1 budget (~25px of headroom beside
  // the 14px-floor brand + search trigger + version toggle) cannot fit
  // the control inline, so at 360px it wraps to its own row BETWEEN the
  // row-1 items and the nav; at 1280px the row has ~700px free and the
  // control shares row 1 with the version toggle.
  assertDocumentedEntry();

  // ACT + ASSERT at 360×640: the wrap order + no overflow
  const narrow = await openPage({ path: 'index.html', width: 360, height: 640 });
  try {
    assert.deepEqual(narrow.errors, [], 'index.html at 360×640: unexpected page errors: ' + narrow.errors.join('; '));
    await narrow.page.evaluate(() => document.fonts.ready);
    const f = await narrow.page.evaluate(headerGeometry);
    for (const [name, value] of Object.entries({ brandTop: f.brandTop, toggleTop: f.toggleTop, releaseTop: f.releaseTop, navTop: f.navTop })) {
      assert.ok(typeof value === 'number', `360×640: missing header item for ${name} (the .release-toggle is not in the header yet? nav.js markup changed?)`);
    }
    // the release toggle wraps to its own row, strictly BELOW both row-1
    // items …
    assert.ok(
      f.releaseTop > f.brandTop,
      `360×640: the release toggle (offsetTop ${f.releaseTop}) must wrap strictly below the brand (offsetTop ${f.brandTop}) — row 1 cannot fit it at 360px; DESIGN.md §9`
    );
    assert.ok(
      f.releaseTop > f.toggleTop,
      `360×640: the release toggle (offsetTop ${f.releaseTop}) must wrap strictly below the version toggle (offsetTop ${f.toggleTop}); DESIGN.md §4`
    );
    // …and the nav stays strictly below it (the control never lands
    // between the toggle and the nav's row)
    assert.ok(
      f.navTop > f.releaseTop,
      `360×640: the nav (offsetTop ${f.navTop}) must sit strictly below the wrapped release toggle (offsetTop ${f.releaseTop}); DESIGN.md §4`
    );
    // no overflow: the header and the document both stay inside 360px
    assert.ok(
      f.headerScrollWidth <= 360,
      `360×640: the header overflows horizontally (header.scrollWidth ${f.headerScrollWidth}px > 360px); DESIGN.md §9`
    );
    assert.ok(
      f.scrollWidth <= f.innerWidth,
      `360×640: the document overflows horizontally (scrollWidth ${f.scrollWidth}px > innerWidth ${f.innerWidth}px); DESIGN.md §9`
    );
  } finally {
    await narrow.close();
  }

  // ACT + ASSERT at 1280×800: row-1 sharing with the version toggle
  const wide = await openPage({ path: 'index.html', width: 1280, height: 800 });
  try {
    assert.deepEqual(wide.errors, [], 'index.html at 1280×800: unexpected page errors: ' + wide.errors.join('; '));
    await wide.page.evaluate(() => document.fonts.ready);
    const f = await wide.page.evaluate(headerGeometry);
    assert.ok(typeof f.releaseTop === 'number', '1280×800: missing #site-header .release-toggle (nav.js markup changed?)');
    assert.ok(typeof f.toggleTop === 'number', '1280×800: missing header .version-toggle (nav.js markup changed?)');
    assert.ok(
      Math.abs(f.releaseTop - f.toggleTop) <= SAME_ROW_PX,
      `1280×800: the release toggle (offsetTop ${f.releaseTop}) must share row 1 with the version toggle (offsetTop ${f.toggleTop}) within ${SAME_ROW_PX}px — desktop row 1 has the headroom; DESIGN.md §4`
    );
  } finally {
    await wide.close();
  }
});

test('clicking the header release control on a non-versions page rewrites ?release=, persists the choice, moves the active state and raises the historical cue (issue #211 r3)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE: the historical entry is the data contract this test needs;
  // quests.html carries no #releases section, so the header control is
  // the page's ONLY release surface (the owner's reachability ask)
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));
    assert.equal(
      await page.evaluate(() => document.getElementById('releases')),
      null,
      'quests.html must carry no #releases section (this test needs a NON-versions page, where the header control is the only release surface)'
    );

    // the default state: documented active, no historical cue
    const before = await page.evaluate(releaseToggleState);
    assert.ok(
      before,
      'quests.html: #site-header must carry a .release-toggle group (the global release control, issue #211 r3)'
    );
    assert.equal(
      before.options.find((o) => o.id === releases.documented)?.pressed,
      'true',
      `the documented release "${releases.documented}" must be the default header selection`
    );
    assert.equal(before.historical, false, 'the default (documented) selection carries no historical cue');

    // ACT: click the historical option in the HEADER, settle on the URL
    // rewrite AND the option press
    await page.click(`#site-header .release-toggle__option[data-release="${historical.id}"]`);
    await page.waitForFunction(
      (id) => new URLSearchParams(window.location.search).get('release') === id,
      historical.id,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    await waitForReleasePressed(page, historical.id, 'true');

    // ASSERT: the URL + storage moved, the pressed state moved, and the
    // group raised the historical cue
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      historical.id,
      `clicking the "${historical.id}" header option must rewrite the URL to ?release=${historical.id} (history.replaceState), got ${page.url()}`
    );
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      historical.id,
      'the header click must persist the choice (the explicit-click contract)'
    );
    const after = await page.evaluate(releaseToggleState);
    assert.ok(after, 'the release toggle must still exist after the click');
    assert.equal(
      after.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      `the "${historical.id}" header option must be aria-pressed="true" once selected`
    );
    assert.equal(
      after.options.find((o) => o.id === historical.id)?.active,
      true,
      `the "${historical.id}" header option must carry .release-toggle__option--active once selected`
    );
    assert.equal(
      after.options.find((o) => o.id === releases.documented)?.pressed,
      'false',
      'the documented option must be aria-pressed="false" while a historical release is selected'
    );
    assert.equal(
      after.options.find((o) => o.id === releases.documented)?.active,
      false,
      'the documented option must not carry .release-toggle__option--active while a historical release is selected'
    );
    assert.equal(
      after.historical,
      true,
      'a non-documented selection must raise the .release-toggle--historical modifier on the group (the honesty cue)'
    );
    assert.ok(
      typeof after.title === 'string' && after.title !== '',
      'a non-documented selection must put a title on the release toggle group (the hover honesty cue)'
    );
    assert.ok(
      after.title.includes(documented.name),
      `the group title must name the documented release "${documented.name}" (the records are extracted from it), got ${JSON.stringify(after.title)}`
    );
    assert.deepEqual(errors, [], 'unexpected page errors after the click: ' + errors.join('; '));
  } finally {
    await close();
  }
});

test('the header control and the #releases chips stay in sync in both directions on versions.html (issue #211 r3)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'versions.html' });
  try {
    assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));

    // both surfaces start on the documented release
    await waitForChipPressed(page, releases.documented, 'true');
    const header0 = await page.evaluate(releaseToggleState);
    assert.ok(
      header0,
      'versions.html: #site-header must carry a .release-toggle group (the global release control, issue #211 r3)'
    );
    assert.equal(
      header0.options.find((o) => o.id === releases.documented)?.pressed,
      'true',
      'the header must start on the documented release'
    );
    assert.equal(header0.historical, false, 'the default (documented) selection carries no historical cue');

    // ACT 1: click the historical option in the HEADER — the #releases
    // chips (versions.js re-renders on onReleaseChange) must follow
    await page.click(`#site-header .release-toggle__option[data-release="${historical.id}"]`);
    await page.waitForFunction(
      (id) => new URLSearchParams(window.location.search).get('release') === id,
      historical.id,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    await waitForChipPressed(page, historical.id, 'true');

    // ASSERT 1: the chips moved (header -> chips direction)
    const chips = await page.evaluate(chipState);
    assert.ok(chips, 'the #releases section must exist after the header click');
    assert.equal(
      chips.chips.find((c) => c.id === historical.id)?.pressed,
      'true',
      `clicking the "${historical.id}" header option must press the matching #releases chip`
    );
    assert.equal(
      chips.chips.find((c) => c.id === releases.documented)?.pressed,
      'false',
      'the documented chip must unpress when the header selects a historical release'
    );
    assert.ok(
      chips.text.includes(historical.saveVersion),
      'the #releases detail must switch to the historical release facts (the chip row follows the header selection)'
    );
    assert.ok(chips.honesty, 'the honesty note must appear once the selection is historical');

    // …and the header reflects the same state (one ROGUE.release drives both)
    const header1 = await page.evaluate(releaseToggleState);
    assert.equal(
      header1.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      'the clicked header option stays pressed'
    );
    assert.equal(header1.historical, true, 'the historical cue must be raised on the group');

    // ACT 2: click the DOCUMENTED chip in #releases — the header control
    // must follow back (chips -> header direction)
    await page.click(`#releases button[data-release="${releases.documented}"]`);
    await waitForChipPressed(page, releases.documented, 'true');

    // ASSERT 2: the header moved (chips -> header direction), cue dropped
    const header2 = await page.evaluate(releaseToggleState);
    assert.ok(header2, 'the release toggle must still exist after the chip click');
    assert.equal(
      header2.options.find((o) => o.id === releases.documented)?.pressed,
      'true',
      'clicking the documented #releases chip must re-press the documented header option'
    );
    assert.equal(
      header2.options.find((o) => o.id === releases.documented)?.active,
      true,
      'the documented header option must carry .release-toggle__option--active again'
    );
    assert.equal(
      header2.options.find((o) => o.id === historical.id)?.pressed,
      'false',
      'the historical header option must unpress when the chips move back to the documented release'
    );
    assert.equal(
      header2.historical,
      false,
      'the .release-toggle--historical modifier must be removed once the documented release is selected again'
    );
    assert.equal(
      header2.title,
      null,
      'the group title must be removed once the documented release is selected again'
    );
    const after = await page.evaluate(chipState);
    assert.ok(
      after.text.includes(documented.saveVersion),
      'the #releases detail must show the documented release again'
    );
    assert.ok(!after.honesty, 'the honesty note must clear when the documented release is selected again');
    assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));
  } finally {
    await close();
  }
});

test('clicking the ALREADY-active header release option persists the choice without changing the selection (issue #124 semantics, issue #211 r3)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'versions.html', query: { release: historical.id } });
  try {
    assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));

    // the ?release= override made the historical release active for this
    // load on BOTH surfaces; the stored preference is still unset
    await waitForChipPressed(page, historical.id, 'true');
    const header0 = await page.evaluate(releaseToggleState);
    assert.ok(
      header0,
      'versions.html: #site-header must carry a .release-toggle group (the global release control, issue #211 r3)'
    );
    assert.equal(
      header0.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      'the header must reflect the ?release= override (the historical option pressed)'
    );
    assert.equal(
      header0.options.find((o) => o.id === historical.id)?.active,
      true,
      'the historical header option must carry .release-toggle__option--active under the ?release= override'
    );
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      null,
      'the ?release= override alone never stores (the one-time-override contract)'
    );

    // ACT: clicking the ALREADY-active header option is an explicit choice:
    // it must store even though the selection does not change
    await page.click(`#site-header .release-toggle__option[data-release="${historical.id}"]`);
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      historical.id,
      'clicking the active header release option stores the choice (issue #124 semantics: the same-selection click is an explicit choice)'
    );
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      historical.id,
      'the click keeps the URL on ?release=<id> (the explicit-click rewrite)'
    );

    // ASSERT: the selection is unchanged on BOTH surfaces
    const header1 = await page.evaluate(releaseToggleState);
    assert.equal(
      header1.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      'the historical header option stays pressed (the same-selection click changes nothing)'
    );
    assert.equal(
      header1.options.find((o) => o.id === releases.documented)?.pressed,
      'false',
      'the documented header option stays unpressed'
    );
    assert.equal(header1.historical, true, 'the historical cue stays (the selection truly did not change)');
    const chips1 = await page.evaluate(chipState);
    assert.equal(
      chips1.chips.find((c) => c.id === historical.id)?.pressed,
      'true',
      'the #releases chips stay on the historical release'
    );
    assert.equal(
      chips1.chips.find((c) => c.id === releases.documented)?.pressed,
      'false',
      'the documented chip stays unpressed'
    );

    // navigate WITHOUT the param: the stored choice must drive the render
    await page.goto(`${server.url}/versions.html`, { waitUntil: 'domcontentloaded' });
    await waitForReleasePressed(page, historical.id, 'true');

    // ASSERT
    const after = await page.evaluate(releaseToggleState);
    assert.ok(after, 'the release toggle must exist after the param-less reload');
    assert.equal(
      after.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      'the param-less reload keeps the clicked release selected in the header (the stored choice)'
    );
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      null,
      'the reloaded URL carries no ?release= param'
    );
  } finally {
    await close();
  }
});

test('a ?release= param drives the header control for one load only and a param-less reload keeps the stored choice (issue #211 r3)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE
  assertHistoricalEntry();

  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));

    // store the documented release first: the ?release= param below must
    // beat it (param > localStorage > default), same setup as the existing
    // precedence test — but observed through the HEADER control on a page
    // with no #releases section
    await page.evaluate(
      ([key, value]) => window.localStorage.setItem(key, value),
      [STORAGE_KEY, releases.documented]
    );

    // ACT 1: reload WITH ?release=<historical>: the header control must
    // reflect the param selection
    await page.goto(`${server.url}/quests.html?release=${encodeURIComponent(historical.id)}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('#site-header .release-toggle', { timeout: SETTLE_TIMEOUT_MS });
    await waitForReleasePressed(page, historical.id, 'true');

    // ASSERT 1: the param selection won, and the one-time override never
    // stored: the stored documented choice is untouched
    const header = await page.evaluate(releaseToggleState);
    assert.ok(header, 'the release toggle must exist on the ?release= load');
    assert.equal(
      header.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      `?release=${historical.id} must select the historical release in the header over the stored documented choice`
    );
    assert.equal(
      header.options.find((o) => o.id === historical.id)?.active,
      true,
      'the historical header option must carry .release-toggle__option--active under the ?release= override'
    );
    assert.equal(
      header.options.find((o) => o.id === releases.documented)?.pressed,
      'false',
      'the documented header option must be unpressed under the ?release= override'
    );
    assert.equal(
      header.historical,
      true,
      'the ?release= override selects a non-documented release: the historical cue must be raised'
    );
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      releases.documented,
      'the ?release= param load must not overwrite the stored choice (the one-time-override contract)'
    );

    // ACT 2: the explicit click is what persists (the #124 gesture): click
    // the active header option so the stored choice becomes the selection
    await page.click(`#site-header .release-toggle__option[data-release="${historical.id}"]`);
    assert.equal(
      await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
      historical.id,
      'the explicit header click persists the selection (the stored choice updates)'
    );

    // ACT 3: reload WITHOUT the param: the stored choice must drive the
    // header (the param override itself was one-time)
    await page.goto(`${server.url}/quests.html`, { waitUntil: 'domcontentloaded' });
    await waitForReleasePressed(page, historical.id, 'true');

    // ASSERT 3
    const after = await page.evaluate(releaseToggleState);
    assert.ok(after, 'the release toggle must exist after the param-less reload');
    assert.equal(
      after.options.find((o) => o.id === historical.id)?.pressed,
      'true',
      'the param-less reload keeps the stored release selected in the header'
    );
    assert.equal(
      after.options.find((o) => o.id === releases.documented)?.pressed,
      'false',
      'the documented header option must stay unpressed (the stored choice drives)'
    );
    assert.equal(after.historical, true, 'the stored historical selection keeps the historical cue raised');
    assert.equal(
      new URL(page.url()).searchParams.get('release'),
      null,
      'the reloaded URL carries no ?release= param'
    );
    assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));
  } finally {
    await close();
  }
});