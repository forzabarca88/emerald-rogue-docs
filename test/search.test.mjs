/**
 * Unit tests for site/js/search-index.js (the pure, version-independent
 * search index + version-scoped query for the search palette) and the two
 * render.js helpers it builds on: ROGUE.resolvePlaceholders and
 * ROGUE.effective(record, keys).
 *
 * node --test, zero deps, no DOM, no mocks: loads site/js/data.js,
 * site/js/render.js then site/js/search-index.js into one shared vm
 * sandbox whose fake `window` carries the REAL data/*.json files (read
 * from disk), and asserts end results — entry completeness and shape
 * (incl. the original-case textCase parallel of the lowercased text),
 * the per-record deep-link anchors (issue #45: record entries anchor at
 * the per-card id, prose entries keep their section anchors), placeholder
 * resolution, the FAIRY-swap union, query-time version scoping (incl.
 * the fuzzy tier), ranking/cap, the pre-cap total and matchIndex (+
 * matchEnd alignment for accented queries), the fuzzy tier's typo
 * matching (issue #46: Levenshtein ≤ 1 on folded tokens, exact matches
 * rank first, the unknown-word guard, accent-insensitivity), the #31
 * structured diagram fields' searchability, and the
 * effective/placeholder helper semantics.
 * ROGUE.version is assigned directly on the sandbox's ROGUE (version.js is
 * NOT loaded — it needs localStorage/document).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The content data files — every data/*.json except site.json,
 * derived from disk so a new data file joins the index (and these
 * completeness assertions) automatically, instead of silently
 * escaping a hand-maintained list. */
const CONTENT_FILES = readdirSync(path.join(root, 'data'))
  .filter((f) => f.endsWith('.json') && f !== 'site.json')
  .map((f) => f.slice(0, -'.json'.length))
  .sort();

const VERSIONS = ['vanilla', 'ex'];

/** The five quest keys quests.js scopes ROGUE.effective to (its DIFF_KEYS). */
const QUEST_KEYS = ['description', 'trigger', 'rewards', 'requirements', 'display_group'];

/** Whole tokens of a string (runs of a-z0-9 after lowercasing). */
function tokensOf(s) {
  return String(s === null || s === undefined ? '' : s).toLowerCase().match(/[a-z0-9]+/g) || [];
}

/** Levenshtein distance, capped at 2 (the fuzzy tier only needs ≤ 1). */
function lev(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 1) return 2;
  const row = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[n];
}

/**
 * The NFD accent fold the module documents (per code unit, combining
 * marks stripped) — the test uses it to verify folded-query assertions
 * independently of the module's internals.
 */
function fold(s) {
  const out = [];
  const str = s === null || s === undefined ? '' : String(s).toLowerCase();
  for (let i = 0; i < str.length; i++) {
    const d = str.charAt(i).normalize('NFD');
    for (let j = 0; j < d.length; j++) {
      const cu = d.charCodeAt(j);
      if (cu >= 0x0300 && cu <= 0x036f) continue;
      out.push(d.charAt(j));
    }
  }
  return out.join('');
}

/** The page each record's card renders on — the deep-link contract the index must honour. */
function expectedPage(fileId, record) {
  switch (fileId) {
    case 'adventure':
      return './gameplay';
    case 'campaigns':
      return record.id === 'campaign-trigger' ? './config' : './mechanics';
    case 'ai':
    case 'charms':
    case 'followmons':
    case 'gameshow':
    case 'timeofday':
    case 'unique-mons':
      return './mechanics';
    case 'game-modes':
    case 'settings':
      return './config';
    case 'hub':
      return './hub';
    case 'items':
      return './items';
    case 'pokedex':
      return './pokedex';
    case 'quests':
      return './quests';
    case 'routes':
      return './routes';
    case 'safari':
      return './safari';
    case 'versions':
      return './versions';
  }
  throw new Error('unknown content file: ' + fileId);
}

/** One shared sandbox: real data/*.json on a fake window, the three modules loaded in order. */
const ctx = (() => {
  const data = { site: JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8')) };
  for (const f of CONTENT_FILES) data[f] = JSON.parse(readFileSync(path.join(root, 'data', f + '.json'), 'utf8'));
  const window = { ROGUE_DATA_SITE: data.site };
  for (const f of CONTENT_FILES) window['ROGUE_DATA_' + f.toUpperCase()] = data[f];
  const sandbox = { window };
  vm.createContext(sandbox);
  for (const mod of ['data', 'render', 'search-index']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, { filename: mod + '.js' });
  }
  return { rogue: sandbox.window.ROGUE, data: data, entries: sandbox.window.ROGUE.buildSearchIndex() };
})();

const { rogue, data, entries } = ctx;
const byId = new Map(entries.map((e) => [e.id, e]));

test('the index has exactly one entry per record, per prose block and per nav page', () => {
  // ARRANGE — expected shapes derived from the data itself
  const nav = data.site.nav;
  // REVERSED PIN (issue #175 D-A/D-E): entry.page carries the CLEAN relative
  // link. The shape of that form is pinned independently by the prose
  // assertion below (^\./[a-z-]+$), so these literals cannot drift into a
  // form this file would still accept
  const navPages = nav.map((id) => './' + id);

  // ASSERT — nav pages: one page- entry per nav item, linking the page itself
  assert.equal(entries.filter((e) => e.id.startsWith('page-')).length, nav.length);
  for (const id of nav) {
    const e = byId.get('page-' + id);
    assert.ok(e, `missing page entry for nav item "${id}"`);
    assert.equal(e.page, './' + id, `page-${id} must link the clean "./${id}" form (issue #175 D-A), got "${e.page}"`);
    assert.equal(e.title, data.site.pages[id].title);
    assert.equal(e.anchor, '');
    // [...]: the entry's arrays live in the vm realm — normalize for deep-equality
    assert.deepEqual([...e.versions], ['vanilla', 'ex']);
  }

  // ASSERT — site.json's own home content (issue #50): the hero block and
  // every site prose block get one entry each, linking the index page
  // (the hero sits at the page top, the prose at its own DOM id)
  assert.equal(entries.filter((e) => e.id.startsWith('prose-site-')).length, 1 + (data.site.prose || []).length);
  const heroE = byId.get('prose-site-hero');
  assert.ok(heroE, 'missing the site.json hero entry');
  assert.equal(heroE.page, './index', 'the hero entry links the index page (clean form, issue #175 D-A)');
  assert.equal(heroE.anchor, '', 'the hero is at the top of the index page');
  assert.equal(heroE.title, data.site.hero.title);
  assert.deepEqual([...heroE.versions], ['vanilla', 'ex']);
  assert.ok(heroE.text.includes(data.site.hero.subtitle.toLowerCase()), 'the hero subtitle must be in the haystack');
  for (const stat of data.site.hero.stats || []) {
    assert.ok(heroE.text.includes(stat.label.toLowerCase()), `the hero stat label "${stat.label}" must be in the haystack`);
  }
  for (const p of data.site.prose || []) {
    const e = byId.get('prose-site-' + p.id);
    assert.ok(e, `missing site.json prose entry for "${p.id}"`);
    assert.equal(e.page, './index', `site.json "${p.id}" links the index page (clean form, issue #175 D-A)`);
    assert.equal(e.anchor, '#' + p.id, `site.json "${p.id}" anchors at its own DOM id`);
    assert.equal(e.title, p.heading);
    assert.deepEqual([...e.versions], ['vanilla', 'ex']);
    assert.ok(e.text.includes(p.text.toLowerCase()), `site.json "${p.id}" text must be in the haystack`);
  }

  // ASSERT — records: exactly one rec- entry per record of each of the 17 files,
  // carrying the record's own versions array and the page that renders it
  let expectedRecs = 0;
  for (const f of CONTENT_FILES) {
    const records = data[f].records;
    expectedRecs += records.length;
    assert.equal(
      entries.filter((e) => e.id.startsWith('rec-' + f + '-')).length,
      records.length,
      `${f}: expected ${records.length} rec- entries, got ${entries.filter((e) => e.id.startsWith('rec-' + f + '-')).length}`
    );
    for (const r of records) {
      const e = byId.get('rec-' + f + '-' + r.id);
      assert.ok(e, `missing rec entry for ${f}/${r.id}`);
      const expectedVersions = Array.isArray(r.versions) ? [...r.versions] : ['vanilla', 'ex'];
      assert.deepEqual([...e.versions], expectedVersions, `${f}/${r.id} versions`);
      assert.equal(e.page, expectedPage(f, r), `${f}/${r.id} page`);
      assert.ok(e.anchor === '' || e.anchor.startsWith('#'), `${f}/${r.id} anchor must be '' or '#<id>', got "${e.anchor}"`);
      assert.ok(navPages.includes(e.page), `${f}/${r.id} page "${e.page}" must be a nav page`);
      assert.equal(e.text.slice(0, e.titleLower.length), e.titleLower, `${f}/${r.id} text must start with its title`);
      assert.equal(e.text, e.text.toLowerCase(), `${f}/${r.id} text must be lowercased`);
      // issue #48: the original-case parallel — lowercasing textCase must
      // reproduce text exactly (1:1 per code unit, so matchIndex/matchEnd
      // slice both identically)
      assert.equal(e.textCase.toLowerCase(), e.text, `${f}/${r.id} textCase must be the 1:1 original-case parallel of text`);
    }
  }
  assert.equal(entries.filter((e) => e.id.startsWith('rec-')).length, expectedRecs);
  // at least some entries actually carry original casing in their haystack
  assert.ok(entries.some((e) => e.textCase !== e.text), 'fixture: mixed-case haystacks are expected');

  // ASSERT — prose: every prose block of every file is indexed with a real page and a section anchor
  let expectedProse = 0;
  for (const f of CONTENT_FILES) {
    const blocks = data[f].prose || [];
    expectedProse += blocks.length;
    for (const b of blocks) {
      const e = byId.get('prose-' + f + '-' + b.id);
      assert.ok(e, `missing prose entry for ${f}/${b.id}`);
      // REVERSED PIN (issue #175 D-E): the clean link SHAPE — a bare relative
      // link, no extension. This regex guards THIS loop (the content files'
      // prose blocks); the other entry kinds are pinned to the same form by
      // literal equality instead — records by expectedPage() + navPages
      // membership, the nav / hero / site.json-prose entries by './<id>' and
      // './index'. So every entry.page this file READS is checked, just not
      // by this one assertion. The regex rejects `.html`, a trailing slash
      // and every other form independently of those literals
      assert.match(e.page, /^\.\/[a-z-]+$/, `${f}/${b.id} page must be a relative clean link ("./<page>"), got "${e.page}"`);
      assert.ok(e.anchor === '' || e.anchor.startsWith('#'), `${f}/${b.id} anchor must be '' or '#<id>', got "${e.anchor}"`);
    }
  }
  // ASSERT — the prose count is EXACT: one primary entry per content
  // prose block, plus the site.json entries (the hero + every site
  // prose block), plus the cross-page duplicates — prose blocks that
  // also render on the gameplay page get a second entry whose id
  // carries the '-gameplay' suffix (search-index.js PROSE_CROSS_PAGES;
  // each is pinned by name in the anchor test below). Counting only
  // `>=` would let a dropped or duplicated prose entry pass.
  const crossPageIds = [
    'prose-hub-what-the-hub-is-gameplay',
    'prose-hub-hub-in-the-loop-gameplay',
    'prose-safari-entry-criteria-gameplay',
  ];
  for (const id of crossPageIds) {
    assert.ok(byId.has(id), `missing cross-page prose entry ${id}`);
  }
  const expectedProseEntries = expectedProse + 1 + (data.site.prose || []).length + crossPageIds.length;
  assert.equal(
    entries.filter((e) => e.id.startsWith('prose-')).length,
    expectedProseEntries,
    `prose entries must be exactly ${expectedProse} content blocks + 1 hero + ${(data.site.prose || []).length} site prose + ${crossPageIds.length} cross-page duplicates = ${expectedProseEntries}`
  );
  // ASSERT — the full index is exactly nav pages + prose + records
  // (no entry kind beyond the three, no missing entry)
  assert.equal(
    entries.length,
    nav.length + expectedProseEntries + expectedRecs,
    'the index must contain exactly one entry per nav page, prose block (with cross-page duplicates) and record'
  );
});

test('record entries anchor at the per-card deep-link id (issue #45); prose entries keep section anchors', () => {
  // ARRANGE — the containing section each record's card renders into
  // (recordTarget's mapping — the same-page fallback search.js uses when
  // the card element is absent). The one cardless record (the campaigns
  // trigger) has no section fallback: its anchor IS the section.
  const sectionOf = (f, r) => {
    switch (f) {
      case 'adventure':
        return r.category === 'boss' ? '#gp-boss' : '#gp-rooms';
      case 'campaigns':
        return r.id === 'campaign-trigger' ? undefined : '#mech-campaigns';
      case 'ai':
        return '#mech-ai';
      case 'charms':
        return '#mech-charms';
      case 'followmons':
        return '#mech-followmons';
      case 'game-modes':
        return '#config-modes';
      case 'gameshow':
        return '#mech-gameshow';
      case 'hub':
        if (r.category === 'hub-area') return '#hub-areas';
        if (r.category === 'hub-upgrade') return '#hub-upgrades';
        if (r.category === 'home-decor') return '#hub-decor';
        return undefined;
      case 'quests':
        return '#quest-log';
      case 'items':
        // the card renders in its record's category section (the page is
        // paged — search.js re-pages via ROGUE.itemsNavigate when the card
        // is off the current page)
        return '#items-' + r.category;
      case 'pokedex':
        // the species detail panel renders into the overview section
        return '#dex-overview';
      case 'routes':
        return '#routes-table';
      case 'safari':
        return {
          'pool-slot-layout': '#safari-pool',
          'priority-eviction': '#safari-priority',
          'legends-cave': '#safari-legends',
          'pool-sign': '#safari-sign',
          'run-start-ribbon': '#safari-entry'
        }[r.id] || (r.category === 'entry-criterion' ? '#safari-entry' : '');
      case 'settings':
        if (r.category === 'preset') return '#config-difficulty';
        if (r.category === 'toggle') return '#config-toggles';
        if (r.category === 'range') return '#config-ranges';
        return undefined;
      case 'timeofday':
        return '#mech-timeofday';
      case 'unique-mons':
        return '#mech-uniquemons';
      case 'versions':
        return '#version-diffs';
    }
    throw new Error('unknown content file: ' + f);
  };

  // ASSERT — every record entry anchors at its per-card id (version-
  // independent: derived from the record's identity, not the version) and
  // carries its containing section as the same-page fallback
  for (const f of CONTENT_FILES) {
    for (const r of data[f].records) {
      const e = byId.get('rec-' + f + '-' + r.id);
      const expected =
        f === 'campaigns' && r.id === 'campaign-trigger' ? '#config-campaigns' : '#rec-' + f + '-' + r.id;
      assert.equal(e.anchor, expected, `${f}/${r.id}: record entries anchor at the per-card deep-link id`);
      assert.equal(e.section, sectionOf(f, r), `${f}/${r.id}: the containing section rides along as the same-page fallback`);
    }
  }

  // ASSERT — prose entries keep their section anchors (unchanged by the
  // per-card deep links) and carry no section fallback
  const proseAnchors = {
    'prose-items-intro': '#intro',
    'prose-quests-display-groups': '#quest-log',
    'prose-hub-what-the-hub-is': '#what-the-hub-is',
    'prose-hub-wander-mons': '#hub-wander',
    'prose-safari-entry-criteria': '#safari-entry',
    'prose-pokedex-reading-entries': '#reading-entries',
    'prose-pokedex-sprite-provenance': '#sprite-provenance',
    'prose-routes-naming-scheme': '#routes-naming',
    'prose-adventure-boss-ladder': '#gp-boss',
    'prose-charms-what-they-are': '#mech-charms',
    'prose-site-hero': ''
  };
  for (const [id, anchor] of Object.entries(proseAnchors)) {
    const e = byId.get(id);
    assert.ok(e, `missing prose entry ${id}`);
    assert.equal(e.anchor, anchor, `${id}: prose anchors stay at the section level`);
    assert.equal(e.section, undefined, `${id}: prose entries carry no section fallback`);
  }
  // the cross-page prose entries keep their per-page section anchors
  const cross = byId.get('prose-hub-what-the-hub-is-gameplay');
  assert.ok(cross, 'missing the cross-page hub prose entry');
  assert.equal(cross.anchor, '#gp-hub', 'the cross-page entry anchors at the gameplay section');
  const crossSafari = byId.get('prose-safari-entry-criteria-gameplay');
  assert.ok(crossSafari, 'missing the cross-page safari prose entry');
  assert.equal(crossSafari.anchor, '#gp-post-run', 'the cross-page entry anchors at the gameplay post-run section');
});

test('quest {PKMN}/{POKEBLOCK} placeholders are resolved in the index', () => {
  // ARRANGE — every quest record carrying a raw token in its content fields
  const fields = (r) => [r.name, r.description, r.trigger, r.requirements, r.rewards]
    .map((x) => (x === null || x === undefined ? '' : Array.isArray(x) ? JSON.stringify(x) : String(x)))
    .join(' ');
  const marked = data.quests.records.filter((r) => /\{(PKMN|POKEBLOCK)\}/.test(fields(r)));
  assert.ok(marked.length > 0, 'fixture: at least one placeholder quest is expected');

  // ASSERT — resolved words present, literal tokens absent, from title and text
  for (const r of marked) {
    const e = byId.get('rec-quests-' + r.id);
    assert.ok(e, `missing rec entry for ${r.id}`);
    for (const [token, word] of [
      ['{PKMN}', 'pokémon'],
      ['{POKEBLOCK}', 'pokéblock']
    ]) {
      if (fields(r).includes(token)) {
        assert.ok(e.text.includes(word), `${r.id}: text must contain resolved "${word}"`);
        assert.ok(!e.text.includes(token.toLowerCase()), `${r.id}: text must not carry literal ${token}`);
        assert.ok(!e.title.includes(token), `${r.id}: title must not carry literal ${token}`);
      }
    }
  }
});

test('the on-page quest filter haystack equals the palette quest haystack (issue #50 parity)', () => {
  // ARRANGE — every quest record. The Quests page writes
  // ROGUE.questSearchText(record) into each card's data-search, and the
  // palette indexes that same text for the quest entries, so the two
  // surfaces must agree exactly.
  const flat = (x) => (x === null || x === undefined ? '' : Array.isArray(x) ? x.join(' ') : String(x));
  const groupTitle = (id) =>
    String(id)
      .split('_')
      .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
      .join(' ');
  const resolved = (s) => rogue.resolvePlaceholders(s).toLowerCase();

  // ASSERT — the palette entry text IS the on-page data-search string
  for (const r of data.quests.records) {
    const e = byId.get('rec-quests-' + r.id);
    assert.ok(e, `missing rec entry for ${r.id}`);
    assert.equal(e.text, rogue.questSearchText(r), r.id + ': palette text must equal the on-page data-search');
    // field by field: name, description/trigger/requirements/rewards, flags
    // and the display group(s) as rendered titles are all present
    for (const k of ['name', 'description', 'flags', 'trigger', 'requirements', 'rewards']) {
      const v = flat(r[k]);
      if (v) assert.ok(e.text.includes(resolved(v)), r.id + '/' + k + ' must be in the shared haystack');
    }
    if (r.display_group) assert.ok(e.text.includes(resolved(groupTitle(r.display_group))), r.id + '/display_group');
    // …and BOTH per-version variants (the structured differences sides)
    const diff = r.differences;
    if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
      for (const v of VERSIONS) {
        const side = diff[v];
        if (!side || typeof side !== 'object' || Array.isArray(side)) continue;
        for (const k of ['description', 'trigger', 'requirements', 'rewards']) {
          const sv = flat(side[k]);
          if (sv) assert.ok(e.text.includes(resolved(sv)), r.id + '/' + v + '/' + k + ' (variant side) must be in the shared haystack');
        }
        if (side.display_group) assert.ok(e.text.includes(resolved(groupTitle(side.display_group))), r.id + '/' + v + '/display_group');
      }
    }
  }
});

test('a {PKMN}-templated quest is found by its concrete species name in BOTH surfaces (issue #50)', () => {
  // ARRANGE — Z-A Royale: the {PKMN}-templated quest whose reward list
  // names a concrete species ("a special Trapinch") that its name and
  // description do NOT mention
  const r = data.quests.records.find((x) => x.id === 'Z_A_ROYALE');
  assert.ok(r, 'fixture: the Z-A Royale quest is expected');
  assert.ok(/\{PKMN\}/.test(JSON.stringify([r.name, r.description, r.trigger, r.requirements, r.rewards])), 'fixture: the quest carries a {PKMN} token');
  const word = 'trapinch';
  assert.ok(!r.name.toLowerCase().includes(word) && !(r.description || '').toLowerCase().includes(word), 'fixture: the species name is absent from name/description');

  // ASSERT — the PALETTE finds it by the species name under EX, and the
  // EX-only quest stays absent under Vanilla
  assert.ok(rogue.searchQuery(entries, word, 'ex').results.some((e) => e.id === 'rec-quests-Z_A_ROYALE'), 'the palette must find the quest by "trapinch" under EX');
  assert.ok(
    !rogue.searchQuery(entries, word, 'vanilla').results.some((e) => e.id === 'rec-quests-Z_A_ROYALE'),
    'the EX-only quest must not surface under Vanilla'
  );

  // ASSERT — the ON-PAGE haystack (what quests.js writes into the card's
  // data-search) carries the same word, placeholder-resolved
  assert.ok(rogue.questSearchText(r).includes(word), 'the on-page data-search must carry "trapinch" (from the rewards)');
  assert.ok(rogue.questSearchText(r).includes('pok\u00e9mon'), 'the on-page data-search carries the resolved {PKMN} word');
});

test('a Vanilla-scoped query never surfaces other-edition text unlabeled (issue #151)', () => {
  // ARRANGE — the shared records whose REWARDS differ per edition, straight
  // from the issue (data/quests.json): IRON_KAIZO's EX rewards name a Shiny
  // Kingambit while its Vanilla rewards name a Shiny Togepi; CHARMANDER_
  // MASTERY's EX rewards unlock the Charizardites (Mega Stones) while its
  // Vanilla rewards are ¥1,000 only. Each word lives ONLY in one side's
  // rewards — nowhere in the shared (top-level) fields.
  const kaizo = data.quests.records.find((r) => r.id === 'IRON_KAIZO');
  const charm = data.quests.records.find((r) => r.id === 'CHARMANDER_MASTERY');
  assert.ok(kaizo && charm, 'fixture: the Iron Kaizo and Charmander Mastery quests are expected');
  for (const r of [kaizo, charm]) assert.deepEqual([...r.versions], VERSIONS, `fixture: ${r.id} is shared by both editions`);
  assert.ok(!/kingambit|togepi/i.test(JSON.stringify([kaizo.name, kaizo.description, kaizo.trigger, kaizo.requirements, kaizo.flags])), 'fixture: kingambit/togepi live only in IRON_KAIZO\'s per-side rewards');
  assert.ok(!/charizard/i.test(JSON.stringify([charm.name, charm.description, charm.trigger, charm.requirements, charm.flags])), 'fixture: charizard lives only in CHARMANDER_MASTERY\'s per-side rewards');

  // ACT — the issue's examples, in both directions
  const kaizoUnderVanilla = rogue.searchQuery(entries, 'kingambit', 'vanilla').results.find((r) => r.id === 'rec-quests-IRON_KAIZO');
  const togepiUnderVanilla = rogue.searchQuery(entries, 'togepi', 'vanilla').results.find((r) => r.id === 'rec-quests-IRON_KAIZO');
  const kingambitUnderEx = rogue.searchQuery(entries, 'kingambit', 'ex').results.find((r) => r.id === 'rec-quests-IRON_KAIZO');
  const togepiUnderEx = rogue.searchQuery(entries, 'togepi', 'ex').results.find((r) => r.id === 'rec-quests-IRON_KAIZO');
  const charmUnderVanilla = rogue.searchQuery(entries, 'charizard', 'vanilla').results.find((r) => r.id === 'rec-quests-CHARMANDER_MASTERY');

  // ASSERT — the #50 field coverage is preserved: every edition's reward
  // word still finds the shared quest from either edition
  for (const [row, label] of [
    [kaizoUnderVanilla, 'kingambit under Vanilla'],
    [togepiUnderVanilla, 'togepi under Vanilla'],
    [kingambitUnderEx, 'kingambit under EX'],
    [togepiUnderEx, 'togepi under EX'],
    [charmUnderVanilla, 'charizard under Vanilla']
  ]) assert.ok(row, `${label}: the quest must still match (issue #50 coverage is not narrowed)`);

  // ASSERT — a match that lives ONLY in the other edition's text is
  // explicitly labeled as a cross-version match (issue #151)
  assert.equal(kaizoUnderVanilla.crossVersion, 'ex', '"kingambit" under Vanilla matches only the EX-side reward → labeled as an EX cross-version match');
  assert.equal(togepiUnderEx.crossVersion, 'vanilla', '"togepi" under EX matches only the Vanilla-side reward → labeled as a Vanilla cross-version match');
  assert.equal(charmUnderVanilla.crossVersion, 'ex', '"charizard" under Vanilla matches only the EX-side Charizardite rewards → labeled as an EX cross-version match');

  // ASSERT — a match in the ACTIVE edition's text is never labeled, and the
  // snippet source is the active-edition haystack: it carries the match and
  // NONE of the other edition's reward words
  assert.equal(togepiUnderVanilla.crossVersion, undefined, '"togepi" under Vanilla is the active edition\'s own reward → no label');
  assert.ok(/togepi/i.test(togepiUnderVanilla.textCase) && !/kingambit/i.test(togepiUnderVanilla.textCase), 'the Vanilla snippet source carries the Vanilla reward and no EX-only reward text');
  assert.equal(kingambitUnderEx.crossVersion, undefined, '"kingambit" under EX is the active edition\'s own reward → no label');
  assert.ok(/kingambit/i.test(kingambitUnderEx.textCase) && !/togepi/i.test(kingambitUnderEx.textCase), 'the EX snippet source carries the EX reward and no Vanilla-only reward text');
  // the labeled row's snippet source is the OTHER edition's text (where the
  // match lives) — it still carries the matched word
  assert.ok(/kingambit/i.test(kaizoUnderVanilla.textCase) && !/togepi/i.test(kaizoUnderVanilla.textCase), 'the labeled row shows the EX-side reward text (labeled, not hidden)');

  // ASSERT — the ON-PAGE card haystack (the quests.js data-search) defaults
  // to the ACTIVE edition: each card carries its own edition's reward text
  // only
  const kaizoV = rogue.questSearchText(kaizo, 'vanilla');
  const kaizoE = rogue.questSearchText(kaizo, 'ex');
  assert.ok(kaizoV.includes('togepi') && !kaizoV.includes('kingambit'), 'the on-page Vanilla Iron Kaizo haystack carries the Vanilla reward, not the EX one');
  assert.ok(kaizoE.includes('kingambit') && !kaizoE.includes('togepi'), 'the on-page EX Iron Kaizo haystack carries the EX reward, not the Vanilla one');
  const charmV = rogue.questSearchText(charm, 'vanilla');
  assert.ok(charmV.includes('¥1,000') && !/charizardite/i.test(charmV), 'the on-page Vanilla Charmander Mastery haystack carries only the Vanilla reward');

  // ASSERT — the PALETTE haystack (no edition argument) stays the union:
  // every edition's field values remain indexed and searchable
  const paletteHaystack = rogue.questSearchText(kaizo);
  assert.ok(paletteHaystack.includes('kingambit') && paletteHaystack.includes('togepi'), 'the palette haystack keeps both editions\' rewards indexed');
  assert.equal(byId.get('rec-quests-IRON_KAIZO').text, paletteHaystack, 'the palette entry text stays the union haystack (issue #50 parity)');
});

test('records with per-edition fields carry per-edition haystacks that keep other-edition text out (issue #151)', () => {
  // ARRANGE — a shared species whose vanilla overlay rewrites its fields
  // (data/pokedex.json — Pikachu's Vanilla learnset/description differ), and
  // the one settings range with per-edition options (the Pokédex Variant
  // slider: 7 Vanilla options vs 37 EX options)
  const pikachu = data.pokedex.records.find((r) => r.id === 'pikachu');
  assert.ok(pikachu && pikachu.vanilla, 'fixture: Pikachu carries a vanilla overlay');
  const slider = data.settings.records.find((r) => r.optionsByVersion);
  assert.ok(slider, 'fixture: a settings range with per-edition options is expected');
  const exOnlyOption = slider.optionsByVersion.ex.find((o) => !slider.optionsByVersion.vanilla.includes(o));
  assert.ok(exOnlyOption, 'fixture: an EX-only Pokédex Variant option is expected');

  // a move Pikachu learns in EX that the Vanilla overlay drops (derived
  // from the data, not hardcoded)
  const movesOf = (m) => {
    const out = [];
    if (!m || typeof m !== 'object') return out;
    for (const mv of Array.isArray(m.levelUp) ? m.levelUp : []) out.push(Array.isArray(mv) ? mv[0] : mv);
    for (const k of ['tm', 'tutor']) for (const mv of Array.isArray(m[k]) ? m[k] : []) out.push(mv);
    return out;
  };
  const exOnlyMoves = movesOf(pikachu.moves).filter((m) => !movesOf(pikachu.vanilla.moves).includes(m));
  assert.ok(exOnlyMoves.length > 0, 'fixture: Pikachu learns an EX-only move the Vanilla overlay drops');

  // ACT
  const ePik = byId.get('rec-pokedex-pikachu');
  const eSlider = byId.get('rec-settings-' + slider.id);
  const exOnlyMove = exOnlyMoves[0];

  // ASSERT — the entries carry BOTH edition haystacks, each the
  // edition-scoped search text, while the entry text stays the union
  assert.ok(ePik.editions && ePik.editions.vanilla && ePik.editions.ex, 'the Pikachu entry carries per-edition haystacks');
  assert.ok(eSlider.editions && eSlider.editions.vanilla && eSlider.editions.ex, 'the Pokédex Variant entry carries per-edition haystacks');
  assert.equal(ePik.editions.vanilla.text, rogue.pokedexSearchText(pikachu, 'vanilla'), 'the Vanilla edition haystack is the edition-scoped search text');
  assert.equal(ePik.editions.ex.text, rogue.pokedexSearchText(pikachu, 'ex'), 'the EX edition haystack is the edition-scoped search text');
  assert.equal(ePik.text, rogue.pokedexSearchText(pikachu), 'the entry text stays the union haystack (issue #50 parity)');
  for (const ed of VERSIONS) {
    for (const tok of tokensOf(ePik.editions[ed].text)) {
      assert.ok(ePik.text.includes(tok), `Pikachu ${ed}: edition haystack token "${tok}" is a subset of the union haystack`);
    }
  }

  // ASSERT — the edition haystacks keep the OTHER edition's text out, while
  // the union keeps everything (the #50 learnset coverage)
  assert.ok(!ePik.editions.vanilla.text.includes(exOnlyMove.toLowerCase()), 'the Pikachu Vanilla haystack carries no EX-only move');
  assert.ok(ePik.editions.ex.text.includes(exOnlyMove.toLowerCase()), 'the Pikachu EX haystack carries the move');
  assert.ok(ePik.text.includes(exOnlyMove.toLowerCase()), 'the Pikachu union haystack still indexes the EX-only move');
  assert.ok(!eSlider.editions.vanilla.text.includes(String(exOnlyOption).toLowerCase()), 'the Vanilla slider haystack carries no EX-only option');
  assert.ok(eSlider.editions.ex.text.includes(String(exOnlyOption).toLowerCase()), 'the EX slider haystack carries the EX-only option');

  // ASSERT — query behavior: an other-edition match still surfaces the
  // entry (#50 coverage) but is labeled as a cross-version match, and an
  // active-edition match is never labeled
  const exMoveUnderVanilla = rogue.searchQuery(entries, exOnlyMove, 'vanilla').results.find((r) => r.id === 'rec-pokedex-pikachu');
  assert.ok(exMoveUnderVanilla, 'the EX-only move still finds Pikachu under Vanilla (issue #50 coverage)');
  assert.equal(exMoveUnderVanilla.crossVersion, 'ex', '…and the match is labeled as an EX cross-version match');
  // the slider's per-edition string notes ARE each build's variant text
  // ("Thirty-seven variants: …" vs "Seven variants only: …") — a phrase
  // from one note exists only in that edition's haystack (derived, not
  // hardcoded: the first three words of each note)
  const exNotePhrase = slider.differences.ex.split(' ').slice(0, 3).join(' ').toLowerCase();
  const vaNotePhrase = slider.differences.vanilla.split(' ').slice(0, 3).join(' ').toLowerCase();
  assert.ok(!eSlider.editions.vanilla.text.includes(exNotePhrase), 'the Vanilla slider haystack carries no EX-side note text');
  assert.ok(!eSlider.editions.ex.text.includes(vaNotePhrase), 'the EX slider haystack carries no Vanilla-side note text');
  const exNoteUnderVanilla = rogue.searchQuery(entries, exNotePhrase, 'vanilla').results.find((r) => r.id === 'rec-settings-' + slider.id);
  assert.ok(exNoteUnderVanilla, 'the EX-side note text still finds the range under Vanilla (issue #50 coverage)');
  assert.equal(exNoteUnderVanilla.crossVersion, 'ex', '…and the match is labeled as an EX cross-version match');
  const exNoteUnderEx = rogue.searchQuery(entries, exNotePhrase, 'ex').results.find((r) => r.id === 'rec-settings-' + slider.id);
  assert.ok(exNoteUnderEx, 'the EX-side note text finds the range under EX');
  assert.equal(exNoteUnderEx.crossVersion, undefined, 'under EX the note is the active edition\'s own → no label');
  const vaNoteUnderEx = rogue.searchQuery(entries, vaNotePhrase, 'ex').results.find((r) => r.id === 'rec-settings-' + slider.id);
  assert.ok(vaNoteUnderEx, 'the Vanilla-side note text still finds the range under EX (issue #50 coverage)');
  assert.equal(vaNoteUnderEx.crossVersion, 'vanilla', '…labeled as a Vanilla cross-version match');
});

test('ai factor rows carry edition-scoped haystacks and delta numbers stay out of the index (issue #221)', () => {
  // ARRANGE — factor rows scoped to one build only: the Vanilla-only
  // ability-guess row (ai-random-ties) and the EX-only Rapid Spin row
  // (ai-hazards-field). Their distinctive words live ONLY in those rows
  // (fixture-asserted below), and neither record carries `differences`,
  // so the split must come from the restricted `factors[].versions`
  // alone (hasEditionSplit, site/js/search-index.js).
  const randomTies = data.ai.records.find((r) => r.id === 'ai-random-ties');
  const hazards = data.ai.records.find((r) => r.id === 'ai-hazards-field');
  assert.ok(randomTies && hazards, 'fixture: the ai-random-ties and ai-hazards-field records are expected');
  assert.equal(randomTies.differences, undefined, 'fixture: ai-random-ties has no differences overlay');
  assert.equal(hazards.differences, undefined, 'fixture: ai-hazards-field has no differences overlay');
  const abilityRow = randomTies.factors.find((f) => Array.isArray(f.versions) && f.versions.length === 1 && f.versions[0] === 'vanilla' && /guessing/i.test(f.label));
  const rapidRow = hazards.factors.find((f) => Array.isArray(f.versions) && f.versions.length === 1 && f.versions[0] === 'ex' && /Rapid Spin/i.test(f.label));
  assert.ok(abilityRow, 'fixture: a Vanilla-only factor row about guessing abilities is expected');
  assert.ok(rapidRow, 'fixture: an EX-only Rapid Spin factor row is expected');
  const otherText = (rec, row) => JSON.stringify([rec.name, rec.description, rec.factors.filter((f) => f !== row)]).toLowerCase();
  assert.ok(!/guessing/.test(otherText(randomTies, abilityRow)), 'fixture: "guessing" lives only in the Vanilla-only factor row');
  assert.ok(!/rapid spin/.test(otherText(hazards, rapidRow)), 'fixture: "rapid spin" lives only in the EX-only factor row');

  // ACT — the built entries (and a fresh build after pushing a synthetic
  // record whose deltas appear NOWHERE in its label/note, so any index
  // hit for them could only come from indexing the structured delta)
  const eRandom = byId.get('rec-ai-ai-random-ties');
  const eHazards = byId.get('rec-ai-ai-hazards-field');
  const synthetic = {
    id: 'ai-search-synthetic',
    name: 'Why is this synthetic record here?',
    description: 'A synthetic record for the search edition-split guard.',
    versions: ['vanilla', 'ex'],
    factors: [
      { label: 'Zqxblor vanilla-only factor', delta: 98765, note: 'Wobblefactor note text.', versions: ['vanilla'] },
      { label: 'Wibble ex-only factor', delta: 54321, note: 'Flibber note text.', versions: ['ex'] },
    ],
  };
  let syntheticEntries;
  try {
    data.ai.records.push(synthetic);
    syntheticEntries = rogue.buildSearchIndex();
  } finally {
    data.ai.records.pop();
  }
  const eSynth = new Map(syntheticEntries.map((e) => [e.id, e])).get('rec-ai-ai-search-synthetic');

  // ASSERT — the restricted rows split the haystacks by build, while the
  // union entry text keeps both builds' rows (issue #50 coverage)
  assert.ok(eRandom.editions && eRandom.editions.vanilla && eRandom.editions.ex, 'the ai-random-ties entry carries per-edition haystacks from its restricted factor rows');
  assert.ok(eHazards.editions && eHazards.editions.vanilla && eHazards.editions.ex, 'the ai-hazards-field entry carries per-edition haystacks from its restricted factor rows');
  assert.ok(eRandom.editions.vanilla.text.includes('guessing'), 'the Vanilla haystack carries the Vanilla-only factor row');
  assert.ok(!eRandom.editions.ex.text.includes('guessing'), 'the EX haystack carries no Vanilla-only factor row');
  assert.ok(eRandom.text.includes('guessing'), 'the union haystack still indexes the Vanilla-only factor row');
  assert.ok(eHazards.editions.ex.text.includes('rapid spin'), 'the EX haystack carries the EX-only Rapid Spin row');
  assert.ok(!eHazards.editions.vanilla.text.includes('rapid spin'), 'the Vanilla haystack carries no EX-only Rapid Spin row');
  assert.ok(eHazards.text.includes('rapid spin'), 'the union haystack still indexes the EX-only factor row');

  // ASSERT — query behaviour: an active-edition match is unlabeled, an
  // other-edition match still surfaces (union coverage) but is labeled
  const guessingVanilla = rogue.searchQuery(entries, 'guessing', 'vanilla').results.find((r) => r.id === 'rec-ai-ai-random-ties');
  assert.ok(guessingVanilla, '"guessing" finds ai-random-ties under Vanilla');
  assert.equal(guessingVanilla.crossVersion, undefined, '"guessing" under Vanilla is the active edition\'s own row → no label');
  const guessingEx = rogue.searchQuery(entries, 'guessing', 'ex').results.find((r) => r.id === 'rec-ai-ai-random-ties');
  assert.ok(guessingEx, '"guessing" still finds ai-random-ties under EX (union coverage)');
  assert.equal(guessingEx.crossVersion, 'vanilla', '…and the match is labeled as a Vanilla cross-version match');

  // ASSERT — the synthetic record splits the same way, and its delta
  // numbers (98765 / 54321) are never indexed: they appear in no
  // label, note or description, and in no edition haystack or query hit
  assert.ok(eSynth, 'the synthetic ai record is indexed');
  assert.ok(eSynth.editions && eSynth.editions.vanilla && eSynth.editions.ex, 'the synthetic entry carries per-edition haystacks from its restricted factor rows');
  assert.ok(eSynth.editions.vanilla.text.includes('zqxblor') && !eSynth.editions.ex.text.includes('zqxblor'), 'the synthetic Vanilla-only row is Vanilla-only in the haystacks');
  assert.ok(eSynth.editions.ex.text.includes('wibble') && !eSynth.editions.vanilla.text.includes('wibble'), 'the synthetic EX-only row is EX-only in the haystacks');
  for (const haystack of [eSynth.text, eSynth.editions.vanilla.text, eSynth.editions.ex.text]) {
    assert.ok(!haystack.includes('98765') && !haystack.includes('54321'), 'a factor delta is never folded into a haystack (ADR-0008)');
  }
  assert.equal(rogue.searchQuery(syntheticEntries, '98765', 'vanilla').total, 0, 'the Vanilla-only delta 98765 matches nothing');
  assert.equal(rogue.searchQuery(syntheticEntries, '54321', 'ex').total, 0, 'the EX-only delta 54321 matches nothing');
  assert.ok(rogue.searchQuery(syntheticEntries, 'zqxblor', 'vanilla').total >= 1, 'the synthetic label itself stays searchable');
});

test('ai stages and flow carry edition-scoped haystacks (ADR-0023)', () => {
  // ARRANGE — real records whose distinctive words live ONLY in their
  // `stages`/`flow` entries (fixture-asserted by the probes below), plus
  // a synthetic record carrying ONLY restricted `stages`/`flow` entries
  // and no `differences`/`factors`: its edition split must come from
  // the restricted entry `versions` alone (hasEditionSplit).
  const teams = data.ai.records.find((r) => r.id === 'ai-teams');
  const forced = data.ai.records.find((r) => r.id === 'ai-forced-switch');
  const zMoves = data.ai.records.find((r) => r.id === 'ai-z-moves');
  assert.ok(teams && forced && zMoves, 'fixture: the ai-teams, ai-forced-switch and ai-z-moves records are expected');
  const withoutStagesFlow = (r) => {
    const { stages, flow, ...rest } = r;
    return JSON.stringify(rest).toLowerCase();
  };
  assert.ok(!/ex preset boosts/.test(withoutStagesFlow(teams)), 'fixture: "ex preset boosts" lives only in an EX-only ai-teams stage');
  assert.ok(!/base vanilla ai_script bits/.test(withoutStagesFlow(teams)), 'fixture: the Vanilla stage wording lives only in a Vanilla-only ai-teams stage');
  assert.ok(!/slow revenge killer/.test(withoutStagesFlow(forced)), 'fixture: "slow revenge killer" lives only in an EX-only ai-forced-switch flow branch');
  assert.ok(!/disguise and is a disguised mimikyu/.test(withoutStagesFlow(zMoves)), 'fixture: the Disguise refusal lives only in an ai-z-moves flow branch');

  // ACT — the built entries (and a fresh build after pushing the
  // synthetic stages/flow-only record)
  const synthetic = {
    id: 'ai-search-synthetic-stages-flow',
    name: 'Why is this synthetic stages/flow record here?',
    description: 'A synthetic record for the stages/flow edition-split guard.',
    versions: ['vanilla', 'ex'],
    stages: [
      { label: 'Zqxstage', detail: 'Zqxdetail vanilla-only stage text.', versions: ['vanilla'] },
      { label: 'Wibblestage', detail: 'Wibble detail ex-only stage text.', versions: ['ex'] },
      { label: 'Zqxunscoped', detail: 'Zqxunscoped detail in both builds.' },
    ],
    flow: [
      { condition: 'Zqxcondition', outcome: 'Zqxoutcome', note: 'Zqxflow note vanilla only.', versions: ['vanilla'] },
      { condition: 'Wibblecondition', outcome: 'Wibbleoutcome', note: 'Wibblenote ex only.', versions: ['ex'] },
      { condition: 'Zqxflowboth', outcome: 'Zqxflowboth outcome.' },
    ],
  };
  let syntheticEntries;
  try {
    data.ai.records.push(synthetic);
    syntheticEntries = rogue.buildSearchIndex();
  } finally {
    data.ai.records.pop();
  }
  const eSynth = new Map(syntheticEntries.map((e) => [e.id, e])).get('rec-ai-ai-search-synthetic-stages-flow');

  // ASSERT — real `stages`/`flow` text is indexed, edition-scoped by
  // each entry's `versions` (omitted `versions` = both builds)
  const eTeams = byId.get('rec-ai-ai-teams');
  const eForced = byId.get('rec-ai-ai-forced-switch');
  const eZMoves = byId.get('rec-ai-ai-z-moves');
  assert.ok(eTeams.editions && eTeams.editions.vanilla && eTeams.editions.ex, 'the ai-teams entry carries per-edition haystacks');
  assert.ok(eTeams.editions.ex.text.includes('ex preset boosts') && eTeams.editions.ex.text.includes('times 32 in boosted battles'), 'the EX haystack carries the EX-only stage label and detail');
  assert.ok(!eTeams.editions.vanilla.text.includes('ex preset boosts'), 'the Vanilla haystack carries no EX-only stage');
  assert.ok(eTeams.editions.vanilla.text.includes('base vanilla ai_script bits'), 'the Vanilla haystack carries the Vanilla-only stage detail');
  assert.ok(!eTeams.editions.ex.text.includes('base vanilla ai_script bits'), 'the EX haystack carries no Vanilla-only stage');
  assert.ok(eTeams.editions.vanilla.text.includes('one level for the whole party') && eTeams.editions.ex.text.includes('one level for the whole party'), 'an unscoped stage is indexed under both builds');
  assert.ok(eTeams.text.includes('ex preset boosts') && eTeams.text.includes('base vanilla ai_script bits'), 'the union haystack keeps both builds\' stages (issue #50 coverage)');
  assert.ok(eForced.editions.ex.text.includes('slow revenge killer') && !eForced.editions.vanilla.text.includes('slow revenge killer'), 'an EX-only flow outcome is EX-only in the haystacks');
  assert.ok(eForced.text.includes('slow revenge killer'), 'the union haystack keeps the EX-only flow branch');
  assert.ok(eZMoves.text.includes('disguise and is a disguised mimikyu'), 'an unscoped flow condition is indexed on the EX-only record');

  // ASSERT — the synthetic stages/flow-only record splits the same way
  // (no `differences`/`factors` to trigger the split)
  assert.ok(eSynth, 'the synthetic stages/flow record is indexed');
  assert.ok(eSynth.editions && eSynth.editions.vanilla && eSynth.editions.ex, 'restricted stages/flow entries alone trigger per-edition haystacks');
  for (const [ed, own, other] of [
    ['vanilla', ['zqxstage', 'zqxdetail vanilla-only stage text', 'zqxcondition', 'zqxoutcome', 'zqxflow note vanilla only', 'zqxunscoped', 'zqxflowboth outcome'], ['wibblestage', 'wibblecondition', 'wibbleoutcome', 'wibblenote']],
    ['ex', ['wibblestage', 'wibble detail ex-only stage text', 'wibblecondition', 'wibbleoutcome', 'wibblenote ex only', 'zqxunscoped', 'zqxflowboth outcome'], ['zqxstage', 'zqxdetail vanilla-only stage text', 'zqxcondition', 'zqxoutcome', 'zqxflow note vanilla only']],
  ]) {
    for (const needle of own) assert.ok(eSynth.editions[ed].text.includes(needle), `the ${ed} haystack carries "${needle}"`);
    for (const needle of other) assert.ok(!eSynth.editions[ed].text.includes(needle), `the ${ed} haystack carries no "${needle}"`);
    for (const needle of own) assert.ok(eSynth.text.includes(needle), `the union haystack carries "${needle}"`);
  }

  // ASSERT — query behaviour: an active-edition match is unlabeled, an
  // other-edition match still surfaces (union coverage) but is labeled
  const zqxVanilla = rogue.searchQuery(syntheticEntries, 'zqxcondition', 'vanilla').results.find((r) => r.id === 'rec-ai-ai-search-synthetic-stages-flow');
  assert.ok(zqxVanilla, '"zqxcondition" finds the synthetic record under Vanilla');
  assert.equal(zqxVanilla.crossVersion, undefined, '"zqxcondition" under Vanilla is the active edition\'s own branch → no label');
  const zqxEx = rogue.searchQuery(syntheticEntries, 'zqxcondition', 'ex').results.find((r) => r.id === 'rec-ai-ai-search-synthetic-stages-flow');
  assert.ok(zqxEx, '"zqxcondition" still finds the synthetic record under EX (union coverage)');
  assert.equal(zqxEx.crossVersion, 'vanilla', '…and the match is labeled as a Vanilla cross-version match');
});

test('the FAIRY-swap routes index BOTH the EX and the Vanilla wild types', () => {
  // ARRANGE — derive the swapped set from the data; parse the Vanilla note
  // the same way routes.js does ("Wild types: a, b, c" — three types or none)
  const parseWild = (s) => {
    const m = s.match(/Wild types:\s*([^.;]+)/i);
    if (!m) return [];
    const types = m[1].split(',').map((t) => t.trim()).filter(Boolean);
    return types.length === 3 ? types : [];
  };
  const swapped = data.routes.records.filter(
    (r) => r.differences && typeof r.differences === 'object' && typeof r.differences.vanilla === 'string'
  );
  assert.equal(swapped.length, 6, 'fixture: the six FAIRY-swap routes are expected');

  // ASSERT — each swapped route's haystack carries every EX and Vanilla type word
  for (const r of swapped) {
    const exTypes = r.type;
    const vanillaTypes = parseWild(r.differences.vanilla);
    assert.equal(vanillaTypes.length, 3, `${r.id}: the Vanilla wild types must parse`);
    assert.notDeepEqual(vanillaTypes.slice().sort(), exTypes.slice().sort(), `${r.id}: fixture must actually swap`);
    const e = byId.get('rec-routes-' + r.id);
    const text = fold(e.text);
    for (const t of [...exTypes, ...vanillaTypes]) {
      assert.ok(text.includes(fold(t)), `${r.id}: haystack must contain the type "${t}"`);
    }
  }
});

test('the pokedex entries land on the Pokedex page with the shared on-page haystack (issue #50 parity)', () => {
  // ARRANGE — pokedex is a LAZY chunk: only pokedex.html loads it in the
  // browser, but this sandbox loads every data file (the full index). The
  // palette contract: every species record gets one entry that anchors at
  // the species detail panel's per-card id (issue #45) with the overview
  // section as the same-page fallback
  const byPokeId = (id) => byId.get('rec-pokedex-' + id);
  const pikachu = byPokeId('pikachu');
  assert.ok(pikachu, 'fixture: the Pikachu record is expected');
  assert.equal(pikachu.page, './pokedex', `the palette entry must deep-link the Pokedex page in the clean form "./pokedex" (issue #175 D-A), got "${pikachu.page}"`);
  assert.equal(pikachu.anchor, '#rec-pokedex-pikachu', 'the entry anchors at the species detail panel card id');
  assert.equal(pikachu.section, '#dex-overview', 'the containing overview section rides along as the same-page fallback');
  assert.deepEqual([...pikachu.versions], VERSIONS, 'Pikachu is a shared species');

  // ACT + ASSERT — a species name ranks its own card first (tier 0), and a
  // concrete MOVE name — absent from every species NAME — surfaces the
  // species that learn it (the learnset union made moves searchable)
  const byName = rogue.searchQuery(entries, 'pikachu', 'ex');
  assert.equal(byName.results[0].id, 'rec-pokedex-pikachu', '"pikachu" ranks the Pikachu species card first');
  assert.equal(byName.results[0].page, './pokedex');

  // ACT + ASSERT — issue #149: a name-mangled species' entry title is the
  // CANONICAL name, and its in-game spelling (gameName — truncated /
  // word-joined by the game's name tables) still finds the species
  const mangled = data.pokedex.records.filter((r) => r.gameName).length;
  assert.equal(mangled, 33, 'issue #149: 33 species carry an in-game spelling alias (gameName)');
  assert.equal(byPokeId('dudunsparce').title, 'Dudunsparce', 'the entry title is the canonical name, not the in-game "Dudunsprce"');
  assert.equal(rogue.searchQuery(entries, 'dudunsparce', 'ex').results[0].id, 'rec-pokedex-dudunsparce', 'the canonical name ranks the card first');
  assert.ok(
    rogue.searchQuery(entries, 'dudunsprce', 'ex').results.some((r) => r.id === 'rec-pokedex-dudunsparce'),
    'the in-game spelling (gameName) finds the species'
  );
  const byMove = rogue.searchQuery(entries, 'thunderbolt', 'ex');
  assert.ok(byMove.results.some((r) => r.id === 'rec-pokedex-rattata'), '"thunderbolt" surfaces a species that learns it (TM)');
  assert.ok(byMove.results.some((r) => r.id === 'rec-pokedex-pikachu'), '"thunderbolt" surfaces Pikachu');

  // ASSERT — an EX-only species (Turtwig) is scoped out under Vanilla, the
  // same query-time version scoping as the quests
  assert.equal(rogue.searchQuery(entries, 'turtwig', 'vanilla').total, 0, '"turtwig" (EX-only) must not surface under Vanilla');
  assert.equal(rogue.searchQuery(entries, 'turtwig', 'ex').results[0].id, 'rec-pokedex-turtwig');

  // ASSERT — the palette entry text IS ROGUE.pokedexSearchText for every
  // record (the issue-#50 on-page/palette parity for the dex)
  for (const r of data.pokedex.records) {
    const e = byId.get('rec-pokedex-' + r.id);
    assert.ok(e, `missing rec entry for ${r.id}`);
    assert.equal(e.text, rogue.pokedexSearchText(r), r.id + ': palette text must equal the on-page filter haystack');
  }
});

test('the items entries land on the Items page with the shared on-page haystack (issue #172 parity)', () => {
  // ARRANGE — unlike the LAZY pokedex chunk, items sits in the shared
  // bundle: every page (incl. 404) loads it, so every palette index
  // carries the item entries. The palette contract: one entry per record
  // that anchors at the per-card DOM id (issue #45) with the record's
  // category section as the same-page fallback (the page is PAGED —
  // search.js re-pages through ROGUE.itemsNavigate when the card is off
  // the current page)
  const byItem = (id) => byId.get('rec-items-' + id);
  const wiki = byItem('wiki-berry');
  assert.ok(wiki, 'fixture: the wiki-berry record is expected');
  assert.equal(wiki.page, './items', `the palette entry must deep-link the Items page in the clean form "./items" (issue #175 D-A), got "${wiki.page}"`);
  assert.equal(wiki.anchor, '#rec-items-wiki-berry', 'the entry anchors at the per-card DOM id');
  assert.equal(wiki.section, '#items-berries', 'the record\'s category section rides along as the same-page fallback');

  // ASSERT — one entry per record, carrying the record's own versions,
  // and the entry text IS ROGUE.itemsSearchText — the byte-identical
  // string items.js writes into the card's data-search
  assert.equal(data.items.records.length, 672, 'fixture: the items record set (data/items.json)');
  for (const r of data.items.records) {
    const e = byItem(r.id);
    assert.ok(e, `missing rec entry for ${r.id}`);
    const expectedVersions = Array.isArray(r.versions) ? [...r.versions] : ['vanilla', 'ex'];
    assert.deepEqual([...e.versions], expectedVersions, `${r.id} versions`);
    assert.equal(e.page, './items', r.id);
    assert.equal(e.anchor, '#rec-items-' + r.id, r.id + ': the per-card deep link (issue #45)');
    assert.equal(e.section, '#items-' + r.category, r.id + ': the category section as the same-page fallback');
    assert.equal(e.text, rogue.itemsSearchText(r), r.id + ': palette text must equal the on-page data-search');
  }

  // ASSERT — every items prose block targets the items page at its own
  // DOM id (PROSE_TARGETS.items self: true — the page renders each
  // block through its page-local proseBlockHtml)
  assert.equal((data.items.prose || []).length, 14, 'fixture: the items prose blocks (data/items.json)');
  for (const b of data.items.prose || []) {
    const e = byId.get('prose-items-' + b.id);
    assert.ok(e, `missing prose entry for ${b.id}`);
    assert.equal(e.page, './items', `${b.id} targets the items page (clean form, issue #175 D-A)`);
    assert.equal(e.anchor, '#' + b.id, `${b.id} anchors at its own DOM id`);
  }

  // ASSERT — the haystack's price wording is the shared ROGUE.yen
  // formatter (¥ with thousands separators — the same string the card
  // displays), present only when the price is > 0 (the data convention)
  assert.equal(rogue.yen(2500), '\u00A52,500', 'the shared yen formatter thousands-separates');
  const priced = data.items.records.filter((r) => typeof r.price === 'number' && r.price > 0);
  assert.ok(priced.some((r) => r.price >= 1000), 'fixture: a ¥1,000+ price is expected (the thousands separator)');
  for (const r of priced) {
    assert.ok(byItem(r.id).text.includes(rogue.yen(r.price).toLowerCase()), `${r.id}: the ¥<thousands> price wording is in the haystack`);
  }
  // a ¥0 price contributes nothing to the haystack (the card renders
  // the price only when > 0) — a bare "¥0" substring probe is unsound
  // (safari-ball's own effect prose says "table price ¥0"), so compare
  // the shared formatter directly with and without the price slot
  const zeroPriced = data.items.records.filter((r) => typeof r.price === 'number' && r.price === 0);
  assert.ok(zeroPriced.length > 0, 'fixture: the data carries ¥0 prices that never render');
  for (const r of zeroPriced) {
    assert.equal(rogue.itemsSearchText(r), rogue.itemsSearchText({ ...r, price: undefined }), `${r.id}: a ¥0 price is not a haystack segment`);
  }

  // ASSERT — version scoping: the EX-only mega-ring (the Mega Evolution
  // gate, data/items.json versions ["ex"]) never surfaces under Vanilla
  // and ranks first for its name under EX (tier 0)
  const ring = data.items.records.find((r) => r.id === 'mega-ring');
  assert.ok(ring, 'fixture: the mega-ring record is expected');
  assert.deepEqual([...ring.versions], ['ex'], 'fixture: mega-ring is EX-only');
  assert.ok(
    !rogue.searchQuery(entries, 'mega ring', 'vanilla').results.some((e) => e.id === 'rec-items-mega-ring'),
    'the EX-only mega-ring must not surface under Vanilla'
  );
  assert.equal(rogue.searchQuery(entries, 'mega ring', 'ex').results[0].id, 'rec-items-mega-ring', '"mega ring" under EX ranks the mega-ring card first');

  // ASSERT — string-form per-build notes ride on edition-scoped
  // (issue #151): revive's EX-only note ("In a run it only spawns when
  // fainted Pokémon are released to the hub…") — the entry text is the
  // union (note included), each edition's haystack carries only its own
  // side, and a match that lives ONLY in the other build's note is
  // labeled cross-version
  const revive = data.items.records.find((r) => r.id === 'revive');
  assert.ok(revive && revive.differences && typeof revive.differences.ex === 'string' && revive.differences.vanilla === undefined, 'fixture: revive carries an EX-only string note');
  assert.deepEqual([...revive.versions], VERSIONS, 'fixture: revive is shared by both editions');
  const eRevive = byItem('revive');
  assert.ok(eRevive.editions && eRevive.editions.vanilla && eRevive.editions.ex, 'the revive entry carries per-edition haystacks');
  assert.equal(eRevive.editions.vanilla.text, rogue.itemsSearchText(revive, 'vanilla'), 'the Vanilla edition haystack is the edition-scoped search text');
  assert.equal(eRevive.editions.ex.text, rogue.itemsSearchText(revive, 'ex'), 'the EX edition haystack is the edition-scoped search text');
  const phrase = 'in a run it'; // the note's first three words — absent from every shared field
  assert.ok(!eRevive.editions.vanilla.text.includes(phrase), 'the Vanilla haystack carries no EX-only note text');
  assert.ok(eRevive.editions.ex.text.includes(phrase), 'the EX haystack carries the note');
  assert.ok(eRevive.text.includes(phrase), 'the union haystack keeps the note indexed');
  const reviveUnderVanilla = rogue.searchQuery(entries, phrase, 'vanilla').results.find((e) => e.id === 'rec-items-revive');
  assert.ok(reviveUnderVanilla, 'the EX-only note phrase still finds the record under Vanilla (issue #50 coverage)');
  assert.equal(reviveUnderVanilla.crossVersion, 'ex', '…and the match is labeled as an EX cross-version match');
  const reviveUnderEx = rogue.searchQuery(entries, phrase, 'ex').results.find((e) => e.id === 'rec-items-revive');
  assert.ok(reviveUnderEx, 'the note phrase finds the record under EX');
  assert.equal(reviveUnderEx.crossVersion, undefined, 'under EX the note is the active edition\'s own → no label');
});

test('the #31 structured diagram fields are searchable (trimmed-but-rendered text)', () => {
  // ARRANGE — queries that are user-visible strings the #31 batch moved
  // into structured fields. The first four are absent from the owning
  // block/record's prose text (verified against data/*.json), so a hit
  // proves the structured field made it into the haystack:
  //   "gym bosses"           data/settings.json difficulty-scale
  //                          ladder.tiers[0].label (the ladder visual)
  //   "30 if shiny"          data/safari.json priority-eviction
  //                          score.terms[1].label (the chip equation)
  //   "mid-run: releasing"   data/safari.json entry-released `short`
  //                          (the entry-flow diagram essence; sweep 4 replaced the
  //                          short's em-dash with a colon, and the full-query tiers
  //                          match verbatim, so the query carries the colon the data
  //                          now has)
  //   "spring"               data/hub.json time-weather-season
  //                          cycles.season.phases (the cycle strip)
  //   "hidden-route segments" data/adventure.json room-legendary
  //                          modes[fast].text (the issue #196 mode chip —
  //                          after the #196 card rework no description
  //                          carries the phrase, only the chip does)
  //   "challenge inactive"   data/game-modes.json rule-application
  //                          eligibility.fixed[0].detail (the 'Challenge
  //                          Inactive / Current Mode' popup name — the
  //                          eligibility fold made it searchable; the
  //                          block's own prose only says 'Quests Inactive')
  // "odd badge" is the exception, and after the issue #196 card rework
  // ALL THREE of its hits are placement-bar-sourced: the room
  // descriptions no longer spell out the parity weights ("15 on odd
  // badges"), so room-honey-tree, room-dark-deal and room-lab match
  // ONLY via the structured placement.bars[].l labels — the query still
  // proves the placement bars' conditions made it into the haystack
  // (3 of the 3 hits).
  const structured = [
    { q: 'gym bosses', id: 'prose-settings-difficulty-scale', page: './config', total: 1 },
    { q: '30 if shiny', id: 'rec-safari-priority-eviction', page: './safari', total: 1 },
    { q: 'mid-run: releasing', id: 'rec-safari-entry-released', page: './safari', total: 1 },
    { q: 'spring', id: 'prose-hub-time-weather-season', page: './hub', total: 18 },
    { q: 'hidden-route segments', id: 'rec-adventure-room-legendary', page: './gameplay', total: 1 },
    { q: 'challenge inactive', id: 'prose-game-modes-rule-application', page: './config', total: 1 },
    { q: 'odd badge', id: 'rec-adventure-room-honey-tree', page: './gameplay', total: 3 }
  ];

  // ACT — one query per structured string (EX scope)
  // ASSERT — each surfaces its structured entry at the page that renders
  // the diagram, with the exact result count from the real index
  for (const s of structured) {
    const hits = rogue.searchQuery(entries, s.q, 'ex').results;
    assert.equal(hits.length, s.total, `"${s.q}" under EX: ${s.total} result(s), derived from the real index`);
    const hit = hits.find((e) => e.id === s.id);
    assert.ok(hit, `"${s.q}" must surface ${s.id} (structured field text, absent from the prose)`);
    assert.equal(hit.page, s.page, `${s.id} must deep-link to the page that renders the diagram: expected "${s.page}", got "${hit.page}"`);
    // the fields are version-neutral — the same hit survives Vanilla scope
    assert.ok(
      rogue.searchQuery(entries, s.q, 'vanilla').results.some((e) => e.id === s.id),
      `"${s.q}" also surfaces ${s.id} under Vanilla (the structured field renders identically in both builds)`
    );
  }

  // ASSERT — "odd badge" end result: exactly the three parity-weighted
  // rooms, in index order (the bar conditions each render on the
  // gameplay placement diagram). [...] reconstructs the vm-realm array in
  // the host realm (the same deep-equality rule the other tests use).
  assert.deepEqual([...rogue.searchQuery(entries, 'odd badge', 'ex').results.map((e) => e.id)], [
    'rec-adventure-room-honey-tree',
    'rec-adventure-room-dark-deal',
    'rec-adventure-room-lab'
  ]);

  // ASSERT — "shiny" on the safari priority entry: its score term
  // "30 if shiny" is the new text (the prose says "shinies", which does
  // not contain "shiny"). The query hits 66 entries under EX (61
  // pre-items + the shiny-stone/starf-berry/rogue-pokeblocks records +
  // the berry-pokeblocks & pokeblock-anatomy prose) — past the 30 cap —
  // so the entry's haystack is checked directly.
  assert.ok(
    byId.get('rec-safari-priority-eviction').text.includes('shiny'),
    'the safari priority record\'s haystack carries "shiny" (from the structured score term)'
  );
});

test('version scoping happens at query time', () => {
  // ARRANGE — the EX-only quests (derived, not hardcoded) and a distinctive
  // word from one of their names, so it title-matches its own entry
  const exOnly = data.quests.records.filter((r) => !r.versions.includes('vanilla'));
  assert.ok(exOnly.length > 0, 'fixture: EX-only quests are expected');
  let best = { id: '', word: '' };
  for (const r of exOnly) {
    const w = r.name.toLowerCase().split(/[^a-z]+/).sort((a, b) => b.length - a.length)[0] || '';
    if (w.length > best.word.length) best = { id: r.id, word: w };
  }
  assert.ok(best.word.length >= 4, `fixture: a distinctive EX-only quest word, got "${best.word}"`);
  const entryId = 'rec-quests-' + best.id;

  // ACT
  const underVanilla = rogue.searchQuery(entries, best.word, 'vanilla');
  const underEx = rogue.searchQuery(entries, best.word, 'ex');

  // ASSERT — an entry never surfaces outside its versions
  for (const e of underVanilla.results) assert.ok(e.versions.includes('vanilla'), `${e.id} leaked into vanilla results`);
  for (const e of underEx.results) assert.ok(e.versions.includes('ex'), `${e.id} leaked into ex results`);
  assert.ok(!underVanilla.results.some((e) => e.id === entryId), `the EX-only quest ${entryId} must not surface under vanilla`);
  assert.ok(underEx.results.some((e) => e.id === entryId), `the EX-only quest ${entryId} must surface under ex`);

  // ASSERT — the same query under both versions is deterministic
  assert.deepEqual(rogue.searchQuery(entries, best.word, 'vanilla'), underVanilla);
  assert.deepEqual(rogue.searchQuery(entries, best.word, 'ex'), underEx);
});

test('vanilla-side quest wording (structured differences) is searchable', () => {
  // ARRANGE — the first quest whose structured vanilla side rewrites trigger/description
  const quest = data.quests.records.find((r) => {
    const d = r.differences;
    return (
      d &&
      typeof d === 'object' &&
      d.vanilla &&
      typeof d.vanilla === 'object' &&
      ['trigger', 'description'].some((k) => d.vanilla[k] !== undefined && d.vanilla[k] !== r[k])
    );
  });
  assert.ok(quest, 'fixture: a vanilla-side quest rewrite is expected');
  const key = ['trigger', 'description'].find(
    (k) => quest.differences.vanilla[k] !== undefined && quest.differences.vanilla[k] !== quest[k]
  );
  const vText = fold(quest.differences.vanilla[key]);
  const tText = fold(quest[key]);
  // a word n-gram present ONLY in the vanilla-side wording
  const words = vText.split(/[^a-z0-9]+/).filter(Boolean);
  let gram = null;
  for (let n = 6; n >= 2 && !gram; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const g = words.slice(i, i + n).join(' ');
      if (vText.includes(g) && !tText.includes(g)) {
        gram = g;
        break;
      }
    }
  }
  assert.ok(gram, `fixture: a vanilla-only wording n-gram for ${quest.id}/${key}`);
  assert.ok(!tText.includes(gram), 'fixture sanity: the n-gram must be absent from the top-level (EX) wording');

  // ACT + ASSERT — the vanilla-side wording matches the quest under BOTH versions (the union)
  for (const v of VERSIONS) {
    const hits = rogue.searchQuery(entries, gram, v);
    assert.ok(hits.results.some((e) => e.id === 'rec-quests-' + quest.id), `${quest.id} must match its vanilla-side wording under ${v}`);
  }
});

test('results rank title-starts before title-includes before body (before the fuzzy tier), stable within a tier', () => {
  // ARRANGE — a query (derived) hitting all three exact tiers without
  // exceeding the cap
  const maxResults = data.site.search.maxResults;
  const tierOf = (e, q) => {
    const ft = fold(e.titleLower);
    if (ft.startsWith(q)) return 0;
    if (ft.includes(q)) return 1;
    if (fold(e.text).includes(q)) return 2;
    return -1;
  };
  const scoped = entries.filter((e) => e.versions.includes('ex'));
  const query = ['boss', 'safari', 'charm', 'wild', 'calm', 'the'].find((q) => {
    const tiers = new Set(scoped.map((e) => tierOf(e, q)).filter((t) => t >= 0));
    return tiers.size === 3 && scoped.filter((e) => tierOf(e, q) >= 0).length <= maxResults;
  });
  assert.ok(query, 'fixture: a query hitting all three tiers within the cap');

  // ARRANGE — the fuzzy tier (issue #46) re-derived independently: the
  // query's folded tokens must be KNOWN words (present as whole tokens in
  // the index) so the unknown-word guard keeps tier 3 empty for this
  // query — the fuzzy tier itself is exercised by the dedicated tests
  const qTokens = tokensOf(query);
  const present = new Set();
  for (const e of entries) for (const t of tokensOf(fold(e.text))) present.add(t);
  assert.ok(qTokens.every((t) => present.has(t)), 'fixture: every query token is a known index word (no tier 3)');

  // ACT
  const res = rogue.searchQuery(entries, query, 'ex').results;

  // ASSERT — complete for this query (no cap), tiers in 0 < 1 < 2 < 3
  // order (tier 3 empty here), and each tier keeps the index order
  assert.equal(res.length, scoped.filter((e) => tierOf(e, query) >= 0).length);
  for (let i = 1; i < res.length; i++) assert.ok(res[i - 1].tier <= res[i].tier, `tier out of order at position ${i}`);
  for (const t of [0, 1, 2, 3]) {
    // [...] on both sides: results and entries live in the vm realm
    const expected = [...scoped.filter((e) => tierOf(e, query) === t).map((e) => e.id)];
    const got = [...res.filter((r) => r.tier === t).map((r) => r.id)];
    assert.deepEqual(got, expected, `tier ${t} must keep index order`);
  }
  // the fuzzy flag tracks the tier: no fuzzy rows for a known-word query
  for (const r of res) assert.equal(r.fuzzy, false, `${r.id}: a known-word query yields no fuzzy rows`);
});

test('typo queries (Levenshtein ≤ 1, folded) surface the relevant entries in the fuzzy tier 3 (issue #46)', () => {
  // ARRANGE — the expected set derived from the index itself: every
  // entry (scoped per version) whose folded text carries the whole token
  // "pokemon" — the word the typos are one edit away from. (One more
  // entry contains "pokemon" only inside a longer token —
  // rec-quests-Z_A_ROYALE's "uniquepokemon", more than 1 edit from every
  // typo — and stays out of the fuzzy tier.)
  const expected = (version) =>
    entries.filter((e) => e.versions.includes(version) && tokensOf(fold(e.text)).includes('pokemon'));

  // ACT + ASSERT — each typo: exactly the expected set (the pre-cap
  // total; the capped rows are its first maxResults in stable index
  // order), every result tier 3 + fuzzy-flagged, and the span folds to
  // a token exactly one edit from the query token
  const maxResults = data.site.search.maxResults;
  for (const typo of ['pokeman', 'pokmon', 'Pok\u00e9monn']) {
    const qTok = fold(typo);
    for (const version of VERSIONS) {
      const found = rogue.searchQuery(entries, typo, version);
      const exp = expected(version);
      assert.equal(found.total, exp.length, `${typo}/${version}: total is the pre-cap match count`);
      // [...] on both sides: the expected list lives in the vm realm
      assert.deepEqual(
        [...found.results.map((r) => r.id)],
        [...exp.slice(0, maxResults).map((e) => e.id)],
        `${typo}/${version}: the capped rows are the expected set's first ${maxResults} in index order`
      );
      for (const r of found.results) {
        assert.equal(r.tier, 3, `${typo}/${version}/${r.id}: fuzzy-only results rank in tier 3`);
        assert.equal(r.fuzzy, true, `${typo}/${version}/${r.id}: tier-3 results are fuzzy-flagged`);
        assert.ok(r.matchEnd > r.matchIndex && r.matchEnd <= r.text.length, `${typo}/${version}/${r.id}: fuzzy span in range`);
        const span = fold(r.textCase.slice(r.matchIndex, r.matchEnd));
        assert.equal(lev(qTok, span), 1, `${typo}/${version}/${r.id}: the span folds to a token one edit from the query token`);
      }
    }
  }

  // ASSERT — the two ASCII typos agree exactly (same candidate token,
  // same stable order) — the "same relevant results" the clean word finds
  assert.deepEqual(
    [...rogue.searchQuery(entries, 'pokeman', 'ex').results.map((r) => r.id)],
    [...rogue.searchQuery(entries, 'pokmon', 'ex').results.map((r) => r.id)],
    'pokeman and pokmon surface the identical relevant set, in order'
  );

  // ASSERT — nonsense beyond distance 1 matches nothing (no tier 3)
  for (const noise of ['zzqxwvnotthere', 'zzzzqqqq']) {
    for (const version of VERSIONS) {
      const found = rogue.searchQuery(entries, noise, version);
      assert.equal(found.total, 0, `${noise}/${version}: no tier-3 match beyond distance 1`);
    }
  }
});

test('exact matches for the same root word rank strictly before fuzzy-only ones (tiers 0<1<2<3, issue #46)', () => {
  // ARRANGE — the clean word "pokemon" (exact tiers) vs the typo
  // "pokeman" (fuzzy tier): same root, same relevant entries — the
  // exact query fills tiers 0–2, the typo's matches all sit in tier 3,
  // after every exact match of the clean word.
  const exact = rogue.searchQuery(entries, 'pokemon', 'ex');
  const fuzzy = rogue.searchQuery(entries, 'pokeman', 'ex');

  // ASSERT — the exact query: tiers 0/1/2 only (the unknown-word guard
  // keeps a known word out of tier 3), fuzzy flag off, monotone order
  assert.ok(exact.total > exact.results.length, 'fixture: the exact query overflows the cap');
  assert.ok(exact.results.some((r) => r.tier === 0) && exact.results.some((r) => r.tier === 1) && exact.results.some((r) => r.tier === 2),
    'fixture: the exact query fills all three exact tiers');
  for (const r of exact.results) {
    assert.ok(r.tier <= 2, `${r.id}: a known word never gains tier-3 rows (unknown-word guard)`);
    assert.equal(r.fuzzy, false, r.id);
  }
  for (let i = 1; i < exact.results.length; i++) assert.ok(exact.results[i - 1].tier <= exact.results[i].tier, 'exact tiers stay in 0 < 1 < 2 order');

  // ASSERT — the typo query: every result tier 3 (after every exact
  // tier), and the typo returns the same relevant set minus the one
  // entry where the word is embedded in a longer token (> 1 edit away)
  for (const r of fuzzy.results) assert.equal(r.tier, 3, `${r.id}: the typo's matches rank in tier 3, after every exact match`);
  assert.equal(fuzzy.total, exact.total - 1, 'the typo returns every relevant entry except the one with the word embedded in a longer token');
});

test('exact and fuzzy rows for one root word: the exact row ranks first in one result list (tier order 0<1<2<3, issue #46)', () => {
  // ARRANGE — a minimal synthetic index of PLAIN entries (no precomputed
  // fuzzy fields — searchQuery derives them, so the fixture pins the
  // query contract, not the build): one entry matches the query as an
  // exact SUBSTRING inside a longer word ("pokemans" carries "pokeman"
  // without making it a whole token, so the unknown-word guard stays
  // active), one matches only at Levenshtein 1 ("pokemon" vs "pokeman")
  const mk = (id, text) => ({
    id,
    title: id,
    titleLower: id.toLowerCase(),
    text: text.toLowerCase(),
    textCase: text,
    // not a pin — a synthetic entry's page is an INPUT to searchQuery and
    // no assertion below reads it; spelled in the clean form so the fixture
    // matches what a real entry carries (issue #175 D-E)
    page: './index',
    anchor: '',
    versions: ['vanilla', 'ex']
  });
  const exactEntry = mk('exact-hit', 'the pokemans gather');
  const fuzzyEntry = mk('fuzzy-hit', 'many pokemon around');

  // ACT
  const mixed = rogue.searchQuery([exactEntry, fuzzyEntry], 'pokeman', 'ex');

  // ASSERT — the exact-substring entry (tier 2) ranks BEFORE the
  // fuzzy-only one (tier 3) in the same result list
  assert.deepEqual([...mixed.results.map((r) => r.id)], ['exact-hit', 'fuzzy-hit'], 'exact tier 2 before fuzzy tier 3');
  assert.deepEqual([...mixed.results.map((r) => r.tier)], [2, 3]);
  assert.deepEqual([...mixed.results.map((r) => r.fuzzy)], [false, true]);
  const f = mixed.results[1];
  assert.equal(f.textCase.slice(f.matchIndex, f.matchEnd), 'pokemon', 'fuzzy matchIndex/matchEnd point at the aligned token occurrence');
  // and a nonsense token (no distance-1 neighbour in this index) matches nothing
  assert.equal(rogue.searchQuery([exactEntry, fuzzyEntry], 'zzzqq', 'ex').total, 0, 'no tier-3 match for a token with no neighbour');
});

test('fuzzy matching is accent-insensitive: fold first, then distance (issue #46)', () => {
  // ARRANGE — "Pokémon" (exact after folding) vs "Pokémonn" (one edit
  // after folding) vs "Pokémann" (two edits — beyond distance 1)
  const exact = rogue.searchQuery(entries, 'Pok\u00e9mon', 'ex');
  const typo1 = rogue.searchQuery(entries, 'Pok\u00e9monn', 'ex');
  const typo2 = rogue.searchQuery(entries, 'Pok\u00e9mann', 'ex');

  // ASSERT — the clean accented word stays exact (no tier 3 for a known
  // word), the one-edit accented typo is fully fuzzy and identical to
  // its unaccented twin, the two-edit one matches nothing
  for (const r of exact.results) assert.equal(r.fuzzy, false, `${r.id}: the clean accented word is exact-only`);
  assert.equal(typo2.total, 0, '"Pokémann" is two edits from "pokemon" — beyond distance 1');
  assert.deepEqual(
    [...typo1.results.map((r) => r.id)],
    [...rogue.searchQuery(entries, 'pokmon', 'ex').results.map((r) => r.id)],
    'the accented typo folds to the same candidate as the unaccented one'
  );
  for (const r of typo1.results) assert.equal(r.tier, 3, `${r.id}: the accented typo ranks in tier 3`);

  // ASSERT — the fuzzy span centres on the ACCENTED word in the
  // original casing (the snippet stays original-cased around it)
  assert.ok(
    typo1.results.some((r) => r.textCase.slice(r.matchIndex, r.matchEnd) === 'Pok\u00e9mon'),
    'a capped fuzzy result centres its span on the accented "Pokémon"'
  );
});

test('version scoping applies to the fuzzy tier (issue #46)', () => {
  // ARRANGE — the typo query under both versions; the EX-only entries
  // carrying the "pokemon" token (derived from the index)
  const underEx = rogue.searchQuery(entries, 'pokmon', 'ex');
  const underVanilla = rogue.searchQuery(entries, 'pokmon', 'vanilla');
  const exOnlyCount = entries.filter((e) => e.versions.length === 1 && e.versions[0] === 'ex' && tokensOf(fold(e.text)).includes('pokemon')).length;
  assert.ok(exOnlyCount > 0, 'fixture: some EX-only entries carry the "pokemon" token');

  // ASSERT — no entry leaks outside its versions; exactly the EX-only
  // "pokemon" entries drop the Vanilla-scoped total; deterministic
  for (const r of underVanilla.results) assert.ok(r.versions.includes('vanilla'), `${r.id} leaked into vanilla fuzzy results`);
  assert.equal(underVanilla.total, underEx.total - exOnlyCount, 'exactly the EX-only "pokemon" entries drop out under Vanilla');
  assert.deepEqual(rogue.searchQuery(entries, 'pokmon', 'vanilla'), underVanilla, 'the fuzzy query is deterministic');
});

test('known words never gain fuzzy matches (the unknown-word guard, issue #46)', () => {
  // ARRANGE — words the index actually contains: their distance-1
  // neighbours ("mega"→"meta", "spring"→"string") must NOT count, or
  // every broad query would flood tier 3 and break the pinned counts
  const pinned = [
    // pre-items this was the screenshot literal (5 EX = 4 on the pages
    // without the lazy dex chunk + 1 pokedex record); post-items the 93
    // EX-only mega-stone/mega-ring records (effect names Mega Evolution)
    // join it: 99 EX = 98 non-dex + 1 pokedex (the non-dex set includes
    // the ADR-0023 ai-mega-ultra-burst record)
    ['mega evolution', 99],
    // issue #153: the versions quest-availability record now names the quest
    // ("…e.g. Iron Kaizo and The Final Run…"), one more body match than the
    // old 2 — the tier-0 title match (the quest) still ranks first
    ['the final run', 3],
    ['spring', 18] // the 5 pre-pokedex hits + 13 pokedex species with spring-season dex text
  ];

  // ACT + ASSERT — each stays at its pinned exact count, fuzzy-free
  for (const [query, expected] of pinned) {
    const found = rogue.searchQuery(entries, query, 'ex');
    assert.equal(found.total, expected, `"${query}" under EX stays at its pinned exact count`);
    for (const r of found.results) assert.equal(r.fuzzy, false, `"${query}"/${r.id}: a known-word query yields no fuzzy rows`);
  }

  // ASSERT — "meta" is one edit from "mega", but the "meta" entries
  // (prose-hub-hub-in-the-loop) never surface for it
  assert.ok(
    !rogue.searchQuery(entries, 'mega', 'ex').results.some((r) => r.id === 'prose-hub-hub-in-the-loop'),
    '"mega" must not pull in the "meta" entries'
  );
});

test('results are capped at search.maxResults (total carries the pre-cap count) and matchIndex points at a real occurrence', () => {
  // ARRANGE — a query with far more matches than the cap
  const maxResults = data.site.search.maxResults;
  const query = 'the';
  const q = fold(query);
  const totalMatches = entries.filter((e) => e.versions.includes('ex') && fold(e.text).includes(q)).length;
  assert.ok(totalMatches > maxResults, `fixture: "${query}" must overflow the cap of ${maxResults}`);

  // ACT
  const found = rogue.searchQuery(entries, query, 'ex');
  const res = found.results;

  // ASSERT — exactly the cap, and the pre-cap total is the full match count
  assert.equal(res.length, maxResults);
  assert.equal(found.total, totalMatches, `"${query}": total must be the pre-cap match count`);
  for (const r of res) {
    assert.ok(r.matchIndex >= 0 && r.matchIndex + q.length <= r.text.length, `${r.id}: matchIndex out of range`);
    assert.ok(
      fold(r.text.slice(r.matchIndex, r.matchIndex + q.length)).startsWith(q),
      `${r.id}: text.slice(matchIndex, +${q.length}) must start with the folded query`
    );
    // the original-case parallel slices at the same span: the highlight
    // span [matchIndex, matchEnd) folds to exactly the query
    assert.ok(r.matchEnd > r.matchIndex && r.matchEnd <= r.textCase.length, `${r.id}: matchEnd out of range`);
    assert.equal(fold(r.textCase.slice(r.matchIndex, r.matchEnd)), q, `${r.id}: textCase.slice(matchIndex, matchEnd) must fold to the query`);
  }
});

test('accented queries keep matchIndex/matchEnd aligned with the original-case textCase', () => {
  // ARRANGE — "Pokémon" (data/quests.json {PKMN} resolution + hub upgrade
  // names): a folded query ("pokemon") that matches the accented
  // original-case text. Fixture: at least one capped result per version
  // highlights the accented word itself
  const q = fold('Pokémon');
  const accentedAtMatch = (version) =>
    rogue.searchQuery(entries, 'Pokémon', version).results.some(
      (r) => r.textCase.slice(r.matchIndex, r.matchIndex + q.length) === 'Pokémon'
    );
  assert.ok(accentedAtMatch('ex'), 'fixture: at least one capped EX result highlights the accented "Pokémon"');
  assert.ok(accentedAtMatch('vanilla'), 'fixture: at least one capped Vanilla result highlights the accented "Pokémon"');

  // ACT + ASSERT — for every capped result under both versions, the
  // original-case slice at [matchIndex, matchEnd) folds to the exact
  // folded query (no off-by-one, accents intact)
  for (const version of VERSIONS) {
    for (const r of rogue.searchQuery(entries, 'Pokémon', version).results) {
      assert.ok(r.matchEnd > r.matchIndex && r.matchEnd <= r.textCase.length, `${version}/${r.id}: matchEnd out of range`);
      assert.equal(fold(r.textCase.slice(r.matchIndex, r.matchEnd)), q, `${version}/${r.id}: the highlighted original-case span must fold to the query`);
      assert.equal(fold(r.text.slice(r.matchIndex, r.matchEnd)), q, `${version}/${r.id}: the same span in the lowercased text must fold to the query`);
    }
  }
});

test('searchQuery reports the pre-cap total alongside the capped results', () => {
  // ARRANGE — a broad query with far more matches than the cap and a
  // narrow one that stays within it (both against the real index)
  const maxResults = data.site.search.maxResults;
  const totalMatches = (query, version) =>
    entries.filter((e) => e.versions.includes(version) && fold(e.text).includes(fold(query))).length;
  assert.ok(totalMatches('masteries', 'ex') > maxResults, 'fixture: "masteries" must overflow the cap under EX');
  // 'the final run' (3 EX entries) stays within the cap — post-items the
  // former narrow fixture ('mega evolution') overflowed to 99 EX entries
  assert.ok(totalMatches('the final run', 'ex') <= maxResults, 'fixture: "the final run" must stay within the cap');

  // ACT + ASSERT — the broad query: the list stays capped, and total is the
  // full pre-cap match count (the UI can distinguish "30 of 135" from "30 of 30")
  const broad = rogue.searchQuery(entries, 'masteries', 'ex');
  assert.equal(broad.results.length, maxResults, '"masteries": the list stays capped at search.maxResults');
  assert.equal(broad.total, totalMatches('masteries', 'ex'), '"masteries": total is the pre-cap match count');
  assert.ok(broad.total > broad.results.length, '"masteries": total must exceed the rows shown');

  // ACT + ASSERT — the narrow query: no overflow — total === rows shown
  const narrow = rogue.searchQuery(entries, 'the final run', 'ex');
  assert.equal(narrow.total, totalMatches('the final run', 'ex'), '"the final run": total matches the real index');
  assert.equal(narrow.results.length, narrow.total, '"the final run": uncapped — every match is shown');
});

test('ROGUE.effective applies the active version side over the quest keys for every quest', () => {
  // ARRANGE
  const check = (record, version) => {
    const side = record.differences && typeof record.differences === 'object' ? record.differences[version] : null;
    const effSide = side && typeof side === 'object' ? side : null;
    const eff = rogue.effective(record, QUEST_KEYS);
    assert.deepEqual(Object.keys(eff).sort(), Object.keys(record).sort(), `${record.id}: field set`);
    for (const k of Object.keys(record)) {
      const expected = effSide && QUEST_KEYS.includes(k) && effSide[k] !== undefined ? effSide[k] : record[k];
      assert.deepEqual(eff[k], expected, `${record.id}/${version}/${k}`);
    }
  };

  // ACT + ASSERT — field by field, against values computed from the raw record
  try {
    rogue.version = 'ex';
    for (const r of data.quests.records) check(r, 'ex');
    rogue.version = 'vanilla';
    for (const r of data.quests.records) check(r, 'vanilla');
  } finally {
    delete rogue.version;
  }
});

test('ROGUE.effective passes string/absent differences through untouched', () => {
  // ARRANGE — non-quest samples: string-form differences (charms, routes) and none (adventure)
  const samples = [
    data.charms.records.find((r) => r.differences && typeof r.differences === 'object' && typeof r.differences.ex === 'string'),
    data.routes.records.find((r) => r.differences && typeof r.differences === 'object' && typeof r.differences.vanilla === 'string'),
    data.adventure.records.find((r) => r.differences === undefined)
  ];
  assert.ok(samples.every(Boolean), 'fixture: string-diff and no-diff samples are expected');

  // ACT + ASSERT — a copy with exactly the record's fields, nothing overridden
  try {
    for (const version of VERSIONS) {
      rogue.version = version;
      for (const r of samples) {
        const eff = rogue.effective(r, QUEST_KEYS);
        assert.notStrictEqual(eff, r, `${r.id}: must be a copy, not the record itself`);
        assert.deepEqual(Object.keys(eff).sort(), Object.keys(r).sort(), `${r.id}: field set`);
        for (const k of Object.keys(r)) assert.deepEqual(eff[k], r[k], `${r.id}/${k}`);
      }
    }
  } finally {
    delete rogue.version;
  }
});

test('ROGUE.resolvePlaceholders resolves the game tokens and leaves everything else alone', () => {
  // ACT + ASSERT
  assert.equal(rogue.resolvePlaceholders('Catch a {PKMN}!'), 'Catch a Pokémon!');
  assert.equal(rogue.resolvePlaceholders('Eat a {POKEBLOCK}'), 'Eat a Pokéblock');
  assert.equal(rogue.resolvePlaceholders('{PKMN} and {POKEBLOCK} and {PKMN}'), 'Pokémon and Pokéblock and Pokémon');
  assert.equal(rogue.resolvePlaceholders('no tokens here'), 'no tokens here');
  assert.equal(rogue.resolvePlaceholders('keep {UNKNOWN} tokens'), 'keep {UNKNOWN} tokens');
  assert.equal(rogue.resolvePlaceholders(null), '');
  assert.equal(rogue.resolvePlaceholders(undefined), '');
  assert.equal(rogue.resolvePlaceholders(''), '');
});
