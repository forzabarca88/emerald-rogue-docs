/**
 * Cross-check tests for the two independent copies of the Vanilla/EX
 * baseline SHAs, and for the homepage hero stats (node --test, no mocks,
 * no deps — plain file reads of the committed JSON).
 *
 * scripts/verify/baseline.json owns the SHAs that `verify:citations
 * --changed` diffs from, while data/site.json `citations.ref` bakes the
 * same SHAs into every citation permalink the live site renders (the
 * repo + ref in ROGUE.citeHtml). The two files must be bumped in
 * lockstep — if only one moves, every source link silently re-points to
 * the wrong game revision. Nothing else compares them, so these tests do.
 *
 * The documented game release is the third lockstep pair (issue #211):
 * data/site.json `releases` (a `documented` pointer into a `list` of
 * releases) must name an entry whose per-branch versions equal the
 * baseline.json version fields, so the release line the site renders can
 * never drift from the baseline the verify scripts diff from. Because that
 * release line is user-facing, all 12 static shells must also carry it in
 * their static no-JS footer (an element with class `site-footer__release`
 * holding the release name, every branch label and every branch version,
 * all derived from data/site.json at load), pinned to the same 12-shell set
 * test/disclosure.test.mjs guards. The lockstep test also ties the entry's
 * name/id to its own versions, so a self-contradictory release (e.g.
 * name "v9.9.9" over versions v2.2.1a / EX v2.2.1) fails the suite.
 *
 * The hero stats (data/site.json `hero.stats`) are asserted the same way:
 * each stat is derived from the authoritative content data file, so the
 * homepage can't silently go stale when a data file changes:
 *   36 Routes       = data/routes.json record count
 *   14 Bosses       = badge span total of the data/adventure.json boss-ladder
 *                     records (8 gym badges + 4 Elite Four + Champion +
 *                     final; the victory lap carries no badge)
 *   60 Safari slots = regular + legendary slot ranges parsed out of the
 *                     data/safari.json pool-slot-layout record (the same
 *                     parse site/js/pages/safari.js renders the pool from)
 *   9 Quest groups  = data/quests.json display_groups length (the nine
 *                     groups every version renders)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(name) {
  return JSON.parse(readFileSync(path.join(root, name), 'utf8'));
}

/** The hero stat for a given label, asserting it exists exactly once. */
function heroStat(label) {
  const site = readJson('data/site.json');
  const stats = site.hero && Array.isArray(site.hero.stats) ? site.hero.stats : [];
  const matches = stats.filter((s) => s && s.label === label);
  assert.equal(matches.length, 1, `hero.stats has ${matches.length} entries labelled "${label}"`);
  return matches[0];
}

test('citations.ref matches the verify baseline (both branches)', () => {
  // ARRANGE — the two files that must stay in lockstep
  const site = readJson('data/site.json');
  const baseline = readJson('scripts/verify/baseline.json');

  // ACT / ASSERT — each branch's ref equals the baseline SHA, field by field
  for (const branch of ['vanilla', 'expansion']) {
    const ref = site.citations && site.citations.ref ? site.citations.ref[branch] : undefined;
    const base = baseline[branch] && baseline[branch].sha;
    // sanity: both sides are full 40-hex SHAs, so an empty/blanked pair can't pass
    assert.match(ref, /^[0-9a-f]{40}$/, `site.json citations.ref.${branch} is not a 40-hex SHA: ${JSON.stringify(ref)}`);
    assert.match(base, /^[0-9a-f]{40}$/, `baseline.json ${branch}.sha is not a 40-hex SHA: ${JSON.stringify(base)}`);
    assert.equal(
      ref,
      base,
      `data/site.json citations.ref.${branch} (${ref}) != scripts/verify/baseline.json ${branch}.sha (${base}) — bump both files together`
    );
  }
});

test('releases data matches the verify baseline (the documented release, both branches)', () => {
  // ARRANGE: the two files that must stay in lockstep: site.json's releases
  // block is what the site renders as the documented game release (issue
  // #211), while baseline.json owns the per-branch versions the verify
  // scripts diff from
  const site = readJson('data/site.json');
  const baseline = readJson('scripts/verify/baseline.json');

  // ASSERT: the releases block exists with the documented pointer + list shape
  const releases = site.releases;
  assert.ok(
    typeof releases === 'object' && releases !== null && !Array.isArray(releases),
    'data/site.json is missing the "releases" object (the documented game release the site renders)'
  );
  assert.equal(
    typeof releases.documented,
    'string',
    `data/site.json releases.documented must be a string, got ${JSON.stringify(releases.documented)}`
  );
  assert.ok(
    Array.isArray(releases.list),
    `data/site.json releases.list must be an array, got ${JSON.stringify(releases.list)}`
  );
  assert.ok(releases.list.length >= 1, 'data/site.json releases.list must hold at least one release');

  // ACT: resolve the documented pointer into its list entry
  const documented = releases.list.find((entry) => entry && entry.id === releases.documented);

  // ASSERT: the pointer names a real entry
  assert.ok(
    documented,
    `data/site.json releases.documented (${JSON.stringify(releases.documented)}) does not name an entry in releases.list`
  );

  // That entry's per-branch versions must equal the baseline's. Sanity
  // first: the baseline side must be a non-empty string, so a blanked pair
  // cannot pass vacuously (same spirit as the SHA sanity in the test above)
  for (const branch of ['vanilla', 'expansion']) {
    const version = baseline[branch] && baseline[branch].version;
    assert.equal(typeof version, 'string', `baseline.json ${branch}.version is not a string: ${JSON.stringify(version)}`);
    assert.ok(version.trim().length > 0, `baseline.json ${branch}.version is blank`);
  }
  const vanilla = documented.versions && documented.versions.vanilla;
  const ex = documented.versions && documented.versions.ex;
  assert.equal(
    vanilla,
    baseline.vanilla.version,
    `data/site.json releases.list "${releases.documented}" versions.vanilla (${vanilla}) != scripts/verify/baseline.json vanilla.version (${baseline.vanilla.version}); bump both files together`
  );
  assert.equal(
    ex,
    baseline.expansion.version,
    `data/site.json releases.list "${releases.documented}" versions.ex (${ex}) != scripts/verify/baseline.json expansion.version (${baseline.expansion.version}); bump both files together`
  );

  // ASSERT: the entry's name/id ties to its own versions — a self-
  // contradictory entry (e.g. name "v9.9.9" over versions v2.2.1a /
  // EX v2.2.1) must fail here instead of passing every shape check while
  // rendering a release line that contradicts itself. The name must
  // prefix at least one version string, OR the id must occur within at
  // least one version string (the current data satisfies both: "v2.2.1"
  // prefixes "v2.2.1a"; "2.2.1" occurs in both version strings)
  const versionStrings = Object.values(documented.versions || {}).filter((v) => typeof v === 'string');
  const nameTiesToVersions =
    typeof documented.name === 'string' &&
    documented.name !== '' &&
    versionStrings.some((v) => v.startsWith(documented.name));
  const idTiesToVersions = versionStrings.some((v) => v.includes(documented.id));
  assert.ok(
    nameTiesToVersions || idTiesToVersions,
    `data/site.json releases.list "${releases.documented}" name (${JSON.stringify(documented.name)}) and id (${JSON.stringify(documented.id)}) do not tie to its versions (${JSON.stringify(documented.versions)}): the name must prefix at least one version or the id must occur within one; bump the release name/id together with its versions`
  );
});

/**
 * The 12 static page shells (the same set test/disclosure.test.mjs pins),
 * each with its own static no-JS footer that must carry the documented
 * release line (issue #211).
 */
const SHELLS = [
  'index',
  'gameplay',
  'versions',
  'quests',
  'config',
  'hub',
  'safari',
  'routes',
  'pokedex',
  'items',
  'mechanics',
  '404',
];

test('all 12 static shells carry the documented release versions in their static footer', () => {
  // ARRANGE: the required fragments are derived from the committed data at
  // load (never hardcoded here). scripts/verify/baseline.json owns the
  // version strings, and the releases lockstep test above keeps site.json's
  // documented release equal to it, so the release line the shells mirror
  // cannot drift from the baseline without this suite reddening
  const baseline = readJson('scripts/verify/baseline.json');
  const versions = [baseline.vanilla.version, baseline.expansion.version];
  for (const version of versions) {
    assert.ok(
      typeof version === 'string' && version.trim().length > 0,
      `baseline.json must carry non-empty version strings, got ${JSON.stringify(versions)}`
    );
  }

  // The line site/js/nav.js releaseParagraph() renders into the live footer
  // is built from data/site.json: the entry `releases.documented` names in
  // `releases.list` (its name + per-branch versions), with the branch
  // labels supplied by `versions.order`/`versions.labels`. The static shells
  // must carry every one of those fragments, so they cannot drift from the
  // rendered line (wording, release name or labels) without reddening here
  const site = readJson('data/site.json');
  const releases = site.releases || {};
  const documentedEntry =
    Array.isArray(releases.list) && typeof releases.documented === 'string'
      ? releases.list.find((entry) => entry && entry.id === releases.documented)
      : undefined;
  assert.ok(
    documentedEntry,
    `data/site.json releases.documented (${JSON.stringify(releases.documented)}) does not name an entry in releases.list, so the expected release line cannot be derived`
  );
  assert.ok(
    typeof documentedEntry.name === 'string' && documentedEntry.name.trim().length > 0,
    `data/site.json releases.list "${releases.documented}" must carry a non-empty name for the shells to mirror, got ${JSON.stringify(documentedEntry.name)}`
  );
  const order = (site.versions && site.versions.order) || [];
  const labels = (site.versions && site.versions.labels) || {};
  const entryVersions = documentedEntry.versions || {};
  assert.ok(order.length > 0, 'data/site.json versions.order must not be empty (the release line is built from it)');
  const expected = [documentedEntry.name];
  for (const id of order) {
    const label = labels[id];
    assert.ok(
      typeof label === 'string' && label.trim().length > 0,
      `data/site.json versions.labels.${id} must be a non-empty string (the release line's branch label), got ${JSON.stringify(label)}`
    );
    const version = entryVersions[id];
    assert.ok(
      typeof version === 'string' && version.trim().length > 0,
      `data/site.json releases.list "${releases.documented}" versions.${id} must be a non-empty string (the release line's branch version), got ${JSON.stringify(version)}`
    );
    expected.push(label, version);
  }

  // Non-vacuity guard: the shells on disk must be exactly the list checked,
  // so a renamed/added/removed shell cannot slip through untested (the same
  // pin test/disclosure.test.mjs keeps)
  const onDisk = readdirSync(path.join(root, 'site'))
    .filter((name) => name.endsWith('.html'))
    .map((name) => name.replace(/\.html$/, ''))
    .sort();
  assert.deepEqual(
    onDisk,
    [...SHELLS].sort(),
    'the site/*.html shell set drifted from the expected 12 shells'
  );

  for (const stem of SHELLS) {
    const html = readFileSync(path.join(root, 'site', `${stem}.html`), 'utf8');

    // ACT: extract the static footer block, then the element carrying the
    // site-footer__release class from inside it
    const footer = html.match(/<footer id="site-footer">[\s\S]*?<\/footer>/);
    assert.ok(footer, `${stem}.html: no static <footer id="site-footer"> block found`);
    const release = footer[0].match(/<(\w+)[^>]*class="[^"]*\bsite-footer__release\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/);

    // ASSERT: the release element exists and carries every derived piece of
    // the release line — both baseline-owned version strings, then the
    // release name, each branch label and each branch version from
    // data/site.json — so the static footer pins the full line nav.js
    // renders, not just two version substrings
    assert.ok(
      release,
      `${stem}.html: the static footer must carry an element with class "site-footer__release" (the documented game release line, issue #211)`
    );
    for (const version of versions) {
      assert.ok(
        release[2].includes(version),
        `${stem}.html: the site-footer__release element must contain the version "${version}" (derived from scripts/verify/baseline.json), got: ${release[2].trim()}`
      );
    }
    for (const fragment of expected) {
      assert.ok(
        release[2].includes(fragment),
        `${stem}.html: the site-footer__release element must contain "${fragment}" (derived from data/site.json's documented release), got: ${release[2].trim()}; update the shell together with data/site.json`
      );
    }
  }
});

test('hero stat "Routes" equals the routes record count', () => {
  // ARRANGE
  const routes = readJson('data/routes.json');
  const stat = heroStat('Routes');

  // ACT
  const expected = routes.records.length;

  // ASSERT
  assert.equal(stat.value, String(expected), `hero Routes=${stat.value} but data/routes.json has ${expected} records`);
});

test('hero stat "Bosses" equals the boss-ladder badge span total', () => {
  // ARRANGE — the five boss-ladder records; each name carries its badge
  // span ("Badges 0–7", "Badges 8–11", "Badge 12", "Badge 13"). The
  // victory lap is the post-ladder endless mode and carries no badge, so
  // the ladder's boss count is the number of distinct badge numbers its
  // records span.
  const adventure = readJson('data/adventure.json');
  const stat = heroStat('Bosses');

  // ACT — expand each boss record's badge span into badge numbers
  const badges = new Set();
  for (const record of adventure.records) {
    if (!String(record.id || '').startsWith('boss-')) continue;
    const range = /Badges (\d+)\s*[–—-]\s*(\d+)/.exec(record.name);
    const single = /\(Badge (\d+)\)/.exec(record.name);
    if (range) {
      for (let badge = Number(range[1]); badge <= Number(range[2]); badge++) badges.add(badge);
    } else if (single) {
      badges.add(Number(single[1]));
    } else if (record.id !== 'boss-victory-lap') {
      assert.fail(`boss record ${record.id} carries no parseable badge span: "${record.name}"`);
    }
  }
  // the ladder must start at badge 0 and have no gaps or shared badges
  const sorted = [...badges].sort((a, b) => a - b);
  assert.equal(sorted[0], 0, `boss ladder starts at badge ${sorted[0]}, expected 0`);
  for (let i = 1; i < sorted.length; i++) {
    assert.equal(sorted[i], sorted[i - 1] + 1, `boss ladder gap or overlap at badge ${sorted[i]}`);
  }
  const total = badges.size;

  // ASSERT
  assert.equal(stat.value, String(total), `hero Bosses=${stat.value} but the data/adventure.json boss ladder spans badges ${sorted[0]}–${sorted[sorted.length - 1]} (${total} bosses)`);
});

test('hero stat "Safari slots" equals the parsed pool slot total', () => {
  // ARRANGE — the pool-slot-layout record; the page renders the pool from
  // the "N–M are regular" / "N–M are legendary" ranges in its description
  // (site/js/pages/safari.js does the same parse), so derive it the same way.
  const safari = readJson('data/safari.json');
  const stat = heroStat('Safari slots');
  const layout = safari.records.find((r) => r && r.id === 'pool-slot-layout');
  assert.ok(layout && layout.description, 'data/safari.json has no pool-slot-layout record with a description');

  // ACT — parse both ranges and sum their slot counts
  function slotRange(role) {
    const m = new RegExp('(\\d+)\\s*[–—-]\\s*(\\d+)\\s+are ' + role).exec(layout.description);
    assert.ok(m, `could not parse "N–M are ${role}" from the pool-slot-layout description`);
    return Number(m[2]) - Number(m[1]) + 1;
  }
  const total = slotRange('regular') + slotRange('legendary');

  // ASSERT
  assert.equal(stat.value, String(total), `hero Safari slots=${stat.value} but the pool-slot-layout ranges sum to ${total}`);
});

test('hero stat "Quest groups" equals the display_groups length', () => {
  // ARRANGE — display_groups is the shared top-level list; both versions
  // render all nine groups (empty groups included).
  const quests = readJson('data/quests.json');
  const stat = heroStat('Quest groups');

  // ACT
  const expected = quests.display_groups.length;

  // ASSERT
  assert.equal(stat.value, String(expected), `hero Quest groups=${stat.value} but data/quests.json has ${expected} display groups`);
});
