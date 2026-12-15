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