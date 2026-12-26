/**
 * All-page render + console-error + content-count smoke suite (node --test,
 * zero deps; Playwright resolved by the harness).
 *
 * For each of the 11 served pages, at the site's default version
 * (data/site.json `defaultVersion` — currently "ex"), this asserts:
 *   1. zero console errors and zero pageerrors (a JS crash surfaces as a
 *      pageerror here — the existing e2e suite only fetches raw HTML and
 *      can never see one);
 *   2. the landmarks: `header .site-brand`, a `nav` (the header's
 *      site-nav), `main.page--<stem>` (the class is on the <main> element
 *      itself), exactly one `h1` in main with the page's title, and the
 *      footer inner that nav.js injects (`footer .site-footer__inner`);
 *   3. the data-derived DOM counts as LITERAL numbers — each expectation
 *      was derived from the cited data file AND the page's rendering code
 *      (site/js/pages/*.js), and every assertion message cites its source.
 *
 * The literals are derived for the "ex" default version (e.g. quests shows
 * all 232 records under ex but only the 138 shared ones under vanilla), so
 * the first test pins the default — if data/site.json's defaultVersion ever
 * changes, that test fails with an explanation instead of eight confusing
 * count failures below.
 *
 * Plus one cross-page guard (issue #49): a reloaded page makes ZERO
 * external requests — no fonts.googleapis.com / fonts.gstatic.com traffic
 * — and the two web font families load from the local /fonts/ assets.
 *
 * File shape follows the harness module header (test/ui/harness.mjs):
 * startServer in before(), closeAll + server.close in after(), and each
 * test guards with skipIfNoPlaywright(t) (the suite self-skips on machines
 * without a Playwright install instead of failing `npm test`).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));
const VERSION = site.defaultVersion;

// issue #174: the dex count line counts ENTRIES — each version-scoped
// record's base entry + one entry per form the data flags functional: true
// (the flag is read, never re-derived).
const dex = JSON.parse(readFileSync(path.join(root, 'data', 'pokedex.json'), 'utf8'));
const DEX_RECORDS = Array.isArray(dex.records) ? dex.records : [];
if (DEX_RECORDS.length === 0) throw new Error('data/pokedex.json: no records');
const versionRecords = DEX_RECORDS.filter((r) => Array.isArray(r.versions) && r.versions.includes(VERSION));
const EX_ENTRY_COUNT = versionRecords.length + versionRecords.reduce((n, r) => n + (r.forms ?? []).filter((f) => f.functional === true).length, 0);
const EX_COUNT_LINE = EX_ENTRY_COUNT + ' entries \u00B7 page 1 of ' + Math.max(1, Math.ceil(EX_ENTRY_COUNT / site.dex.pageSize));
if (EX_ENTRY_COUNT !== 1296 || EX_COUNT_LINE !== '1296 entries \u00B7 page 1 of 54') {
  throw new Error(`data/pokedex.json: the pinned EX entry count drifted (${EX_ENTRY_COUNT}) — re-derive the smoke fixture (it is derived for the ${JSON.stringify(VERSION)} default version)`);
}

// issue #172: the items reference — the version-scoped records paged at
// data/site.json items.pageSize (the REWORK's paged sticky browse bar —
// the initial render holds only the stream's FIRST page), and their
// distinct categories (one .item-section each, berries leading with its
// hub-mechanics row).
const items = JSON.parse(readFileSync(path.join(root, 'data', 'items.json'), 'utf8'));
const ITEM_RECORDS = (Array.isArray(items.records) ? items.records : []).filter(
  (r) => Array.isArray(r.versions) && r.versions.includes(VERSION)
);
const ITEM_CATEGORIES = [...new Set(ITEM_RECORDS.map((r) => r.category))];
if (ITEM_RECORDS.length === 0 || ITEM_CATEGORIES.length === 0) throw new Error('data/items.json: no records for the default version');
if (!site.items || !(site.items.pageSize > 0)) throw new Error('data/site.json: no items.pageSize (the items page pages its stream from it)');
const ITEM_PAGE1_CARDS = Math.min(site.items.pageSize, ITEM_RECORDS.length);

// issue #196: the room-type mode chips — one .mode-chip per `modes` entry
// on the version-scoped room-type records (data/adventure.json), rendered
// by the gameplay-local room card renderer (site/js/pages/gameplay.js),
// and one deep-link anchor per rendered room card (the #rec-adventure-<id>
// ids the search palette lands on, issue #45).
const adventure = JSON.parse(readFileSync(path.join(root, 'data', 'adventure.json'), 'utf8'));
const ADVENTURE_ROOMS = (Array.isArray(adventure.records) ? adventure.records : []).filter(
  (r) => r.category === 'room-type' && Array.isArray(r.versions) && r.versions.includes(VERSION)
);
const ROOM_CARD_ANCHORS = ADVENTURE_ROOMS.filter((r) => typeof r.id === 'string' && r.id).length;
const ROOM_MODE_CHIPS = ADVENTURE_ROOMS.reduce(
  (n, r) => n + (Array.isArray(r.modes) ? r.modes.length : 0),
  0
);
if (ROOM_CARD_ANCHORS === 0 || ROOM_MODE_CHIPS === 0) {
  throw new Error(
    `data/adventure.json: the issue #196 room-card fixture drifted (${ROOM_CARD_ANCHORS} rooms, ${ROOM_MODE_CHIPS} modes entries for version ${VERSION})`
  );
}

// issue #221 / ADR-0023: the Battle AI section (the 7th mechanics page
// section) — the version-scoped records of data/ai.json render inside
// #mech-ai, the records carrying a `steps` array also render one numbered
// .step-strip of one .step-strip__step cell per step (mechanics.js aiSteps;
// the contract .step-strip from components.css), and the records carrying a
// `factors` array render stacked .ai-factor rows (mechanics.js aiFactorRows),
// one .ai-factor__delta badge per row, with one row per version-visible
// factor row (a factor row's `versions` absent = both builds).
const ai = JSON.parse(readFileSync(path.join(root, 'data', 'ai.json'), 'utf8'));
const AI_RECORDS = (Array.isArray(ai.records) ? ai.records : []).filter(
  (r) => Array.isArray(r.versions) && r.versions.includes(VERSION)
);
const AI_STEP_RECORDS = AI_RECORDS.filter((r) => Array.isArray(r.steps) && r.steps.length);
const AI_STEPS = AI_STEP_RECORDS.reduce((n, r) => n + r.steps.length, 0);
const AI_FACTOR_RECORDS = AI_RECORDS.filter((r) => Array.isArray(r.factors) && r.factors.length);
const AI_FACTOR_ROWS = AI_FACTOR_RECORDS.reduce(
  (n, r) => n + r.factors.filter((f) => !Array.isArray(f.versions) || f.versions.includes(VERSION)).length,
  0
);
// Vanilla's own factor-row total (derived the same way, for the
// ?version=vanilla check below: the EX-only rows drop out and the
// Vanilla-only rows come in, so the vanilla count differs from EX's).
const AI_FACTOR_ROWS_VANILLA = (Array.isArray(ai.records) ? ai.records : [])
  .filter((r) => Array.isArray(r.versions) && r.versions.includes('vanilla'))
  .filter((r) => Array.isArray(r.factors) && r.factors.length)
  .reduce(
    (n, r) => n + r.factors.filter((f) => !Array.isArray(f.versions) || f.versions.includes('vanilla')).length,
    0
  );
if (AI_RECORDS.length === 0 || AI_STEPS === 0 || AI_FACTOR_RECORDS.length === 0) {
  throw new Error(
    `data/ai.json: the issue #221 Battle AI fixture drifted (${AI_RECORDS.length} records, ${AI_STEPS} steps, ${AI_FACTOR_RECORDS.length} factor records for version ${VERSION})`
  );
}

// The remaining page-size / record / category counts are derived from
// the data files at load (issue #314) instead of hand-typed literals:
// the pokedex region buttons (the "All" button + one per distinct
// region among the version-scoped records), the charms/curses duo
// columns (version-scoped charms.json records by category), and the
// mechanics card total (version-scoped records across every file the
// mechanics grid renders from, plus the Battle AI records above).
const DEX_REGIONS = [...new Set(versionRecords.length ? versionRecords.map((r) => r.region).filter(Boolean) : [])];
const DEX_REGION_BUTTONS = 1 + DEX_REGIONS.length;
const charmsData = JSON.parse(readFileSync(path.join(root, 'data', 'charms.json'), 'utf8'));
const versionScoped = (records) => (Array.isArray(records) ? records : []).filter(
  (r) => Array.isArray(r.versions) && r.versions.includes(VERSION)
);
const CHARM_CARDS = versionScoped(charmsData.records).filter((r) => r.category === 'charm').length;
const CURSE_CARDS = versionScoped(charmsData.records).filter((r) => r.category === 'curse').length;
const MECH_CARD_FILES = ['charms', 'followmons', 'gameshow', 'timeofday', 'unique-mons', 'campaigns'];
const MECH_NON_AI_CARDS = MECH_CARD_FILES.reduce(
  (n, f) => n + versionScoped(JSON.parse(readFileSync(path.join(root, 'data', f + '.json'), 'utf8')).records).length,
  0
);
const MECH_CARDS = MECH_NON_AI_CARDS + AI_RECORDS.length;
if (DEX_REGION_BUTTONS <= 1 || CHARM_CARDS === 0 || CURSE_CARDS === 0 || MECH_CARDS === 0) {
  throw new Error('data drift: the derived pokedex-region / charms / mechanics counts are degenerate');
}

// The renderer's delta-badge formatting contract (mechanics.js aiFactorRows,
// ADR-0023): +N for positive deltas, the U+2212 minus sign + N for negative
// ones, "0" for a zero delta, and the fixed text "No fixed delta" when
// `delta` is absent (the badge is always present; the note carries the wording).
const AI_DELTA_TEXT = (f) =>
  typeof f.delta === 'number' ? (f.delta < 0 ? '\u2212' + Math.abs(f.delta) : f.delta > 0 ? '+' + f.delta : '0') : 'No fixed delta';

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
 * One page spec: the served path, the expected <h1> text, and the
 * data-derived checks. Each check is { sel, expected, why } for a DOM
 * element count, or { sel, text, why } for a live count line's rendered
 * text; `why` is the assertion message citing the data file + version the
 * literal comes from. Pages with no checks in the table are landmark-only
 * (the 404 page is static and renders no data records).
 */
const PAGES = [
  {
    stem: 'index',
    h1: site.hero.title, // home's <h1> is the hero title, not a nav page title
    counts: {
      quickLinkCards: {
        sel: 'main a.card--link',
        expected: 10,
        why: `data/site.json nav lists 11 pages; the home page (home.js) renders a quick-link card for every one except itself: 11 − 1 = 10`,
      },
      heroStats: {
        sel: '.hero__stat',
        expected: 4,
        why: 'data/site.json hero.stats has 4 entries (36 routes / 14 bosses / 60 safari slots / 9 quest groups)',
      },
      runPath: {
        sel: '.hero .run-path',
        expected: 1,
        why: 'the home hero carries exactly one run-path signature diagram (DESIGN.md §5.1, home.js HERO_PATH)',
      },
    },
  },
  {
    stem: 'gameplay',
    h1: site.pages.gameplay.title,
    counts: {
      roomCards: {
        sel: '#gp-rooms .grid > article.card',
        expected: 17,
        why: `data/adventure.json has 17 room-type records, all with versions [vanilla, ex] → all 17 render under version ${VERSION} (gameplay.js ROGUE.filter)`,
      },
      bossLadderItems: {
        sel: '.ladder__item',
        expected: 5,
        why: `data/adventure.json has 5 boss-ladder records (the 14-boss ladder grouped: Gym Leaders 8, Elite Four 4, Champion, Final Battle, Victory Lap), all version ${VERSION} (gameplay.js)`,
      },
      placementRows: {
        sel: '.placement__row',
        expected: 17,
        why: `data/adventure.json: all 17 room-type records carry a structured placement field (values re-encoded from each record's cited description), all versions [vanilla, ex] → one .placement__row per record under version ${VERSION} (gameplay.js placementRow)`,
      },
      placementBars: {
        sel: '.placement__bar',
        expected: 28,
        why: 'data/adventure.json: the 17 room-type placement fields hold 28 bars in total — rest stop 100/20/5/1 by count on path, honey tree + dark deal + lab 2 bars each (badge parity), wild den 4 + gap 3 bars (by tier), the other 11 rooms 1 bar each (28 − 17 = 11) (gameplay.js placementBarLine)',
      },
      roomModeChips: {
        sel: '#gp-rooms .grid .mode-chip',
        expected: ROOM_MODE_CHIPS,
        why: `data/adventure.json: the version-${VERSION} room-type records carry ${ROOM_MODE_CHIPS} modes entries in total (team hideout classic/fast/gauntlet + nine single-mode rooms) → one .mode-chip per entry in the room grid (gameplay.js roomCard modeChips, issue #196)`,
      },
      roomCardAnchors: {
        sel: '#gp-rooms .grid > article.card[id^="rec-adventure-"]',
        expected: ROOM_CARD_ANCHORS,
        why: `every room card keeps its #rec-adventure-<id> deep-link anchor (the search palette's record landing, issue #45 — the #196 gameplay-local renderer preserves the ROGUE.cards contract; ${ROOM_CARD_ANCHORS} room-type records carry an id, all under version ${VERSION})`,
      },
    },
  },
  {
    stem: 'versions',
    h1: site.pages.versions.title,
    counts: {
      diffRows: {
        sel: '#version-diffs .diff',
        expected: 19,
        why: 'data/versions.json has 19 records; versions.js renders the whole master list as one .diff row per record, unfiltered by version',
      },
      overviewCells: {
        sel: '#version-overview .voverview__cell',
        expected: 10,
        why: 'data/versions.json: the 19 records span 10 distinct categories → versions.js renders one .voverview__cell per category (the cell set is version-independent; only the counts inside scope to the active build)',
      },
      overviewAnchors: {
        sel: '#version-diffs .diff[id]',
        expected: 19,
        why: 'every difference row carries its per-record deep-link id #rec-versions-<id> (issue #45 — the search palette anchors its record entries at the row; 19 rows from data/versions.json)',
      },
    },
  },
  {
    stem: 'quests',
    h1: site.pages.quests.title,
    counts: {
      displayGroups: {
        sel: '.quest-group',
        expected: 8,
        why: 'data/quests.json display_groups has 9 groups, but starter_challenges holds no quests in either version, so quests.js grouped() renders only the 8 non-empty groups',
      },
      questCards: {
        sel: '.quest-card',
        expected: 232,
        why: `data/quests.json has 232 records and all 232 include version ${VERSION} (138 shared + 94 EX-only) → 232 cards (quests.js ROGUE.filter)`,
      },
      groupChips: {
        sel: '.section-nav a',
        expected: 8,
        why: 'quests.js renders one anchor chip per non-empty display group (8 of the 9 in data/quests.json; starter_challenges is dropped) in the shared .section-nav strip (issue #98)',
      },
      emptyGroups: {
        sel: '.quest-group__empty',
        expected: 0,
        why: 'quests.js grouped() drops zero-count groups, so no "No quests in this group." note renders under any version',
      },
      resultLine: {
        sel: '#quest-result',
        text: '232 quests',
        why: 'the quest log\u2019s live count line shows "232 quests" under version ex (one per rendered card, quests.js bindSearch)',
      },
    },
  },
  {
    stem: 'config',
    h1: site.pages.config.title,
    counts: {
      modeCards: {
        sel: '.mode-card',
        expected: 3,
        why: 'data/game-modes.json has 3 game-mode records, all in both versions → 3 cards (config.js)',
      },
      presetCards: {
        sel: '#config-difficulty .set-grid > article.card',
        expected: 5,
        why: `data/settings.json has 5 preset records, all in both versions → 5 cards under version ${VERSION} (config.js)`,
      },
      toggleCards: {
        sel: '#config-toggles .set-grid > article.card',
        expected: 19,
        why: `data/settings.json has 19 toggle records, all 19 available in version ${VERSION} (12 under vanilla) → 19 cards (config.js ROGUE.filter)`,
      },
      rangeCards: {
        sel: '#config-ranges .set-grid > article.card',
        expected: 9,
        why: `data/settings.json has 9 range records, all in both versions → 9 cards under version ${VERSION} (config.js)`,
      },
      campaignPhrases: {
        sel: '.eggs li',
        expected: 7,
        why: "data/campaigns.json campaign-trigger record lists 7 hidden phrases ('SMALL HOLIDAY'…'PLEASE MISS'), one .eggs row each (config.js parsePhrases)",
      },
      diffLadderCells: {
        sel: '#difficulty-scale .diff-ladder__cell',
        expected: 14,
        why: 'data/settings.json difficulty-scale prose: ladder.stages spans 0–13 → 14 numbered stage cells (config.js difficultyLadder)',
      },
      ruleEligibilityItems: {
        sel: '#rule-application .mode-rules li',
        expected: 4,
        why: 'data/game-modes.json rule-application prose: `eligibility.fixed` (2 items) + `eligibility.live` (2 items) → 4 list items across the two eligibility lists (config.js ruleApplicationBlock; issue #136 replaced the step-strip diagram with this player-facing summary)',
      },
    },
  },
  {
    stem: 'hub',
    h1: site.pages.hub.title,
    counts: {
      areaCards: {
        sel: '.area-card',
        expected: 11,
        why: 'data/hub.json has 60 records split by category: 11 hub-area records → 11 .area-card (hub.js ROGUE.byCategory), all in both versions',
      },
      areaMapBlocks: {
        sel: '#hub-areas .hub-map__block',
        expected: 11,
        why: 'data/hub.json: 11 hub-area records → 11 blocks in the area overview map, one per record across the three access tiers (hub.js areaMap), all in both versions',
      },
      areaMapLinks: {
        sel: '#hub-areas .hub-map__link',
        expected: 3,
        why: 'data/hub.json: the 4 initially-present areas form the starting chain — Square—Labs—Exit—Safari per rogue_hub.c RogueHub_ClearProgress (cited by the area-labs record source) → 3 connecting arrows between the 4 built blocks (hub.js areaMap)',
      },
      gateTags: {
        sel: '#hub-areas .hub-map__gate',
        expected: 1,
        why: 'data/hub.json: exactly one free hub-area record (the Challenge Area) carries a non-empty `gateNote` field → one postgame gate tag in the area overview map (hub.js areaMap renders it from the field — the tag is pinned here so a reworded description can never silently drop it)',
      },
      gateTagText: {
        sel: '#hub-areas .hub-map__gate',
        text: 'after meeting the game’s developer',
        why: 'the gate tag renders the Challenge Area record’s own `gateNote` text verbatim (data/hub.json) — the data field is the contract, not the description’s phrasing',
      },
      upgradeCards: {
        sel: '.hub-upgrade',
        expected: 48,
        why: 'data/hub.json: 48 hub-upgrade records → 48 .hub-upgrade cards (hub.js), all in both versions',
      },
      upgradeBarRows: {
        sel: '#hub-upgrades .hub-bars__row',
        expected: 11,
        why: 'data/hub.json: 11 hub-area records → 11 per-area upgrade-count bars (hub.js upgradeBars, counts from the 48 upgrades\' `area` field, including the 2 areas with no upgrades in the shop list)',
      },
      cycleCells: {
        sel: '.hub-cycles__cell',
        expected: 8,
        why: 'data/hub.json time-weather-season `cycles` field: 4 time-of-day codes + 4 seasons → 8 cycle cells (hub.js cycleStrip)',
      },
      decorCards: {
        sel: '#hub-decor article.card',
        expected: 1,
        why: 'data/hub.json: 1 home-decor record → 1 card in the Home Base section (hub.js); 11 + 48 + 1 = 60 records total',
      },
    },
  },
  {
    stem: 'safari',
    h1: site.pages.safari.title,
    counts: {
      poolCells: {
        sel: '.safari-slots__cell',
        expected: 60,
        why: 'data/safari.json pool-slot-layout: slots 0–44 regular (45) + 45–59 legendary (15) → 60 one-cell-per-slot diagram cells (safari.js slotDiagram parses the ranges from the record)',
      },
      entryCards: {
        sel: '.safari-entry article.card',
        expected: 5,
        why: 'data/safari.json has 4 entry-criterion records + the run-start-ribbon record → 5 stacked cards (safari.js renders the ribbon card last in the same grid)',
      },
      entryFlowEvents: {
        sel: '.safari-entry-flow__event',
        expected: 4,
        why: 'data/safari.json has 4 entry-criterion records → 4 event rows in the entry-flow diagram (safari.js entryFlow, one row per filtered record: name + `short`)',
      },
      scoreTerms: {
        sel: '.equation__term',
        expected: 2,
        why: 'data/safari.json priority-eviction record carries a 2-chip `score.terms` array (level-gain formula, shiny +30) → 2 .equation__term chips (safari.js scoreEquation)',
      },
      evictionSteps: {
        sel: '.step-strip__step',
        expected: 4,
        why: 'data/safari.json priority-eviction record carries a 4-step `eviction` array → 4 numbered step-strip cells (safari.js stepStrip)',
      },
      caveSteps: {
        sel: '.safari-steps li',
        expected: 8,
        why: 'data/safari.json legends-cave record has 8 steps → 8 numbered list items (safari.js stepsList)',
      },
      recordCards: {
        sel: '#safari-pool article.card, #safari-priority article.card, #safari-legends article.card, #safari-sign article.card',
        expected: 4,
        why: 'data/safari.json renders one cited card per record — the 5 entry-section cards above plus one each for pool-slot-layout, priority-eviction, legends-cave and pool-sign (9 cards total; this check covers the 4 non-entry cards)',
      },
    },
  },
  {
    stem: 'routes',
    h1: site.pages.routes.title,
    counts: {
      routeCards: {
        sel: '.route-card',
        expected: 36,
        why: 'data/routes.json has 36 routes (12 Hoenn, 6 Kanto, 6 Johto, 12 Sinnoh), all in both versions → 36 cards under the "all" region filter (routes.js)',
      },
      regionBlocks: {
        sel: '.routes-region',
        expected: 4,
        why: 'data/routes.json uses 4 regions (Hoenn, Kanto, Johto, Sinnoh) → 4 grouped blocks (routes.js uniqueValues("region"))',
      },
      filterButtons: {
        sel: '.routes-filter__btn',
        expected: 5,
        why: 'routes.js renders the "All" filter button plus one per region: 1 + 4 = 5',
      },
      terrainChips: {
        sel: '#routes-types .chip-row .chip',
        expected: 7,
        why: 'data/routes.json records use 7 distinct terrains (Field, Forest, Cave, Mountain, WaterFront, Urban, Island) → one chip each (routes.js uniqueValues("terrain"))',
      },
      matrixCells: {
        sel: '#routes-table .route-matrix__row--region [data-terrain]',
        expected: 28,
        why: 'data/routes.json: 4 regions × the 7 terrain columns from the type-taxonomy block’s structured terrains field ("Field, Forest, Cave, Mountain, WaterFront, Urban, Island") → 28 count cells; the row totals (12/6/6/12) add up to all 36 routes (routes.js routeMatrix)',
      },
      matrixRows: {
        sel: '#routes-table .route-matrix__row',
        expected: 5,
        why: 'the region × terrain matrix renders one head row plus one row per region: 1 + 4 = 5 (routes.js routeMatrix)',
      },
      subTypeRollRows: {
        sel: '.cat-roll__row',
        expected: 2,
        why: 'data/routes.json calm-average-tough block has 2 roll phases (difficulty 0–8: 3/4/1, 9+: 0/1/8) → one stacked bar row each (routes.js catRollVisual)',
      },
      subTypeRollSegments: {
        sel: '.cat-roll__seg',
        expected: 5,
        why: 'the two roll phases render a segment per NON-ZERO weight: 3 (3/4/1) + 2 (0/1/8 — calm 0 renders no segment) = 5 (routes.js catRollVisual)',
      },
      subTypeStripRows: {
        sel: '.cat-strip__row',
        expected: 6,
        why: 'data/routes.json calm-average-tough block has 6 values rows (grass, water, trainer spawn, item drop, item rarity, themed weather) → 6 comparison-strip rows (routes.js catStripVisual)',
      },
      countLine: {
        sel: '#routes-count',
        text: '36 routes across all 4 regions',
        why: 'the routes count line reads "36 routes across all 4 regions" under the "all" filter (routes.js applyRegion)',
      },
    },
  },
  {
    stem: 'pokedex',
    h1: site.pages.pokedex.title,
    counts: {
      dexTiles: {
        sel: '.dex-tile',
        expected: site.dex.pageSize,
        why: `data/site.json dex.pageSize = ${site.dex.pageSize} (the site's tile page — the in-game Overview draws 28) → pokedex.js renders exactly pageSize .dex-tile entries on page 1 of the default ${VERSION} version (issue #174: one tile per entry — base entries + functional-form entries)`,
      },
      dexCount: {
        sel: '#dex-count',
        text: EX_COUNT_LINE,
        why: `data/pokedex.json: all 1025 records include version ${VERSION} (386 shared + 639 EX-only), each yielding its base entry + one entry per form the data flags functional: true (271 forms) → ${EX_ENTRY_COUNT} entries; ceil(${EX_ENTRY_COUNT} / dex.pageSize 24) = ${Math.ceil(EX_ENTRY_COUNT / site.dex.pageSize)} → “page 1 of ${Math.ceil(EX_ENTRY_COUNT / site.dex.pageSize)}” (pokedex.js updateBrowse, issue #174)`,
      },
      regionButtons: {
        sel: '.dex-filter__btn',
        expected: DEX_REGION_BUTTONS,
        why: `data/pokedex.json: the version-${JSON.stringify(VERSION)} records span ${DEX_REGIONS.length} distinct regions (${DEX_REGIONS.join(', ')}) → the “All” button + one .dex-filter__btn per region: 1 + ${DEX_REGIONS.length} = ${DEX_REGION_BUTTONS} (pokedex.js, derived like routes.js)`,
      },
      dexSpecies: {
        sel: '.dex-species',
        expected: 0,
        why: 'no species is selected at load (no #rec-pokedex-<id> hash) → pokedex.js renders only the overview view; the .dex-species detail panel enters the DOM only when a tile or evolution link is opened',
      },
    },
  },
  {
    stem: 'items',
    h1: site.pages.items.title,
    counts: {
      itemCards: {
        sel: '.item-card',
        expected: ITEM_PAGE1_CARDS,
        why: `data/items.json + data/site.json: ${ITEM_RECORDS.length} of the records include the default version ${JSON.stringify(VERSION)}, but the REWORK's browse bar pages that stream at items.pageSize=${site.items.pageSize} → the initial render holds only page 1: min(${site.items.pageSize}, ${ITEM_RECORDS.length}) = ${ITEM_PAGE1_CARDS} .item-card (items.js pageSlice)`,
      },
      itemSections: {
        sel: '.item-section',
        expected: ITEM_CATEGORIES.length,
        why: `data/items.json: the version-${JSON.stringify(VERSION)} records span ${ITEM_CATEGORIES.length} distinct categories, every one present → one .item-section per category (items.js CATEGORY_ORDER — berries leads)`,
      },
    },
  },
  {
    stem: 'mechanics',
    h1: site.pages.mechanics.title,
    counts: {
      charmCards: {
        sel: '.mech-duo__col:nth-child(1) article.card',
        expected: CHARM_CARDS,
        why: `data/charms.json: ${CHARM_CARDS} version-${JSON.stringify(VERSION)} records with category "charm" → ${CHARM_CARDS} cards in the Charms column (mechanics.js duoColumn)`,
      },
      curseCards: {
        sel: '.mech-duo__col:nth-child(2) article.card',
        expected: CURSE_CARDS,
        why: `data/charms.json: ${CURSE_CARDS} version-${JSON.stringify(VERSION)} records with category "curse" → ${CURSE_CARDS} cards in the Curses column (mechanics.js duoColumn)`,
      },
      mechCards: {
        sel: '.mech-card',
        expected: MECH_CARDS,
        why: `every record card on the page under version ${VERSION}: ${MECH_NON_AI_CARDS} version-scoped records across ${MECH_CARD_FILES.join(', ')} plus ${AI_RECORDS.length} Battle AI records from data/ai.json (${AI_RECORDS.length} of the ${ai.records.length} records carry version ${VERSION}) = ${MECH_CARDS} (mechanics.js grid, issue #221)`,
      },
      aiSection: {
        sel: '#mech-ai',
        expected: 1,
        why: `data/ai.json: the Battle AI section is the 7th mechanics page section (#mech-ai, after Legacy Campaigns; mechanics.js ROGUE.section, issue #221)`,
      },
      aiStepStrips: {
        sel: '#mech-ai .step-strip',
        expected: AI_STEP_RECORDS.length,
        why: `data/ai.json: ${AI_STEP_RECORDS.length} of the ${AI_RECORDS.length} version-${VERSION} AI records carry a non-empty \`steps\` array (the move pipeline and the switching decision records) → one numbered .step-strip per such record inside its card (mechanics.js aiSteps, issue #221)`,
      },
      aiStepCells: {
        sel: '#mech-ai .step-strip__step',
        expected: AI_STEPS,
        why: `data/ai.json: the ${AI_STEP_RECORDS.length} step-carrying records' \`steps\` arrays hold ${AI_STEPS} steps in total (${AI_STEP_RECORDS.map((r) => r.steps.length).join(' + ')}) → one .step-strip__step cell per step (mechanics.js aiSteps, issue #221)`,
      },
      aiFactorRows: {
        sel: '#mech-ai .ai-factor',
        expected: AI_FACTOR_ROWS,
        why: `data/ai.json: the ${AI_FACTOR_RECORDS.length} factor-carrying records hold ${AI_FACTOR_ROWS} factor rows the version-${VERSION} build sees (a row scoped to the other build is not rendered) → one stacked .ai-factor row per row inside #mech-ai (mechanics.js aiFactorRows, ADR-0023)`,
      },
      aiFactorBadges: {
        sel: '#mech-ai .ai-factor__delta',
        expected: AI_FACTOR_ROWS,
        why: `data/ai.json: ${AI_FACTOR_ROWS} version-${VERSION}-visible factor rows → one .ai-factor__delta badge per .ai-factor row (the badge always carries the signed text: +N / U+2212−N / 0 / "No fixed delta") (mechanics.js aiFactorRows, ADR-0023)`,
      },
      stackRows: {
        sel: '.stacks__row',
        expected: 10,
        why: `data/charms.json has 10 records with a capped stack field (5 charms + 5 curses: flinch, shed-skin, grace, priority, endure) → 10 stacking/cap chart rows under version ${VERSION} (mechanics.js stacksHtml)`,
      },
      nettingBars: {
        sel: '.netting__bar',
        expected: 2,
        why: `the netting example plots one bar each for the Catching Charm and the Catching Curse records (data/charms.json stack.per 200 / 40) → 2 bars under version ${VERSION} (mechanics.js nettingHtml)`,
      },
    },
  },
  {
    stem: '404',
    h1: 'Page not found', // static shell — not in data/site.json pages
    counts: {},
  },
];

test('the default version is "ex" (every literal count in this suite is derived from it)', () => {
  assert.equal(
    site.defaultVersion,
    'ex',
    'data/site.json defaultVersion changed — the literal DOM counts in test/ui/smoke.test.mjs are derived for "ex"; re-derive them for the new default before proceeding'
  );
});

for (const spec of PAGES) {
  test(`${spec.stem === '404' ? '404.html' : `${spec.stem}.html`} renders at the default version: no errors, all landmarks, data-derived counts`, async (t) => {
    if (skipIfNoPlaywright(t)) return;
    const { page, errors, close } = await openPage({ path: `${spec.stem}.html` });
    try {
      // Zero console errors + pageerrors first: a pageerror carries the
      // actual JS exception, which is the useful signal when the DOM
      // assertions below would otherwise fail with bare count mismatches.
      assert.deepEqual(
        errors,
        [],
        `${spec.stem}.html (version ${VERSION}): expected zero console errors and pageerrors, got: ${errors.join(' | ')}`
      );

      // Landmarks: the header brand + nav and the footer inner are the
      // shells' static no-JS markup, replaced in place by nav.js when JS
      // runs (its .innerHTML assignment overwrites the static content, so
      // the single-landmark counts below hold for the JS-on DOM);
      // <main class="page page--<stem>"> and the page <h1> belong to the
      // shell (page scripts replace main.innerHTML only, keeping the
      // page--<stem> class on the <main> element itself).
      const landmarkSels = {
        brand: 'header .site-brand',
        nav: 'nav',
        main: `main.page--${spec.stem}`,
        h1: `main.page--${spec.stem} h1`,
        footer: 'footer .site-footer__inner',
      };
      const pageSels = { ...landmarkSels };
      for (const [key, c] of Object.entries(spec.counts)) pageSels[key] = c.sel;
      const result = await page.evaluate((sels) => {
        const out = {};
        for (const [key, sel] of Object.entries(sels)) out[key] = document.querySelectorAll(sel).length;
        const h1 = document.querySelector(sels.h1);
        out.h1Text = h1 ? h1.textContent.trim() : null;
        return out;
      }, pageSels);

      assert.equal(result.brand, 1, `${spec.stem}.html: expected exactly one header .site-brand (nav.js), found ${result.brand}`);
      assert.ok(result.nav >= 1, `${spec.stem}.html: expected at least one <nav> (the header site-nav), found ${result.nav}`);
      assert.equal(result.main, 1, `${spec.stem}.html: expected exactly one main.page--${spec.stem}, found ${result.main}`);
      assert.equal(result.h1, 1, `${spec.stem}.html: expected exactly one <h1> in main, found ${result.h1}`);
      assert.equal(
        result.h1Text,
        spec.h1,
        `${spec.stem}.html: h1 text is ${JSON.stringify(result.h1Text)}, expected ${JSON.stringify(spec.h1)} (from data/site.json)`
      );
      assert.equal(result.footer, 1, `${spec.stem}.html: expected exactly one footer .site-footer__inner (nav.js), found ${result.footer}`);

      // Data-derived DOM counts — literal expectations, each citing its
      // data file + version (see PAGES above).
      for (const [key, c] of Object.entries(spec.counts)) {
        if (typeof c.text === 'string') {
          // live count lines: assert on the rendered text, not a DOM count
          const text = await page.locator(c.sel).first().textContent();
          assert.equal(
            (text || '').trim(),
            c.text,
            `${spec.stem}.html ${c.sel}: expected ${JSON.stringify(c.text)}; ${c.why}`
          );
          continue;
        }
        assert.equal(result[key], c.expected, `${spec.stem}.html ${c.sel}: expected ${c.expected}; ${c.why}`);
      }
    } finally {
      await close();
    }
  });
}

test('the Battle AI factor rows render signed delta badges (ADR-0023)', async (t) => {
  if (skipIfNoPlaywright(t)) return;

  // ARRANGE — one expected badge text per version-visible factor row,
  // flattened in page order (the stacked rows render inside #mech-ai in
  // data order), derived from data/ai.json through the formatting
  // contract (AI_DELTA_TEXT): +N / U+2212−N / 0 / "No fixed delta" for
  // delta-less rows, with the rows scoped to the other build filtered out.
  const expected = AI_FACTOR_RECORDS.flatMap((r) =>
    r.factors.filter((f) => !Array.isArray(f.versions) || f.versions.includes(VERSION)).map(AI_DELTA_TEXT)
  );

  const { page, errors, close } = await openPage({ path: 'mechanics.html' });
  try {
    // ACT — every factor row's delta badge, in render order
    const badges = await page.locator('#mech-ai .ai-factor__delta').allTextContents();
    const rows = await page.locator('#mech-ai .ai-factor').count();
    const badgesPerRow = await page.evaluate(() =>
      [...document.querySelectorAll('#mech-ai .ai-factor')].map(
        (row) => row.querySelectorAll(':scope .ai-factor__delta').length
      )
    );

    // ASSERT — one stacked row and one badge per version-visible factor
    // row, and each badge byte-exact: the pin a refactor cannot drop
    // the sign, the U+2212 minus or the "No fixed delta" text without
    // reddening here
    assert.equal(
      rows,
      expected.length,
      `mechanics.html: expected ${expected.length} factor rows (#mech-ai .ai-factor) in #mech-ai, found ${rows}`
    );
    assert.deepEqual(
      badgesPerRow,
      expected.map(() => 1),
      `mechanics.html: every .ai-factor row must carry exactly one .ai-factor__delta badge (found ${JSON.stringify(badgesPerRow)})`
    );
    assert.deepEqual(
      badges,
      expected,
      `mechanics.html: factor-row delta badges are ${JSON.stringify(badges)}, expected ${JSON.stringify(expected)} (data-derived: +N / U+2212−N / 0 / "No fixed delta" for delta-less rows)`
    );
    assert.deepEqual(errors, [], `mechanics.html (version ${VERSION}): expected zero console errors and pageerrors, got: ${errors.join(' | ')}`);
  } finally {
    await close();
  }
});

test('the Battle AI factor rows re-scope to the Vanilla rows under ?version=vanilla (ADR-0023)', async (t) => {
  if (skipIfNoPlaywright(t)) return;

  const { page, errors, close } = await openPage({ path: 'mechanics.html', version: 'vanilla' });
  try {
    // ACT — the factor rows under Vanilla: one .ai-factor per
    // vanilla-visible factor row, one .ai-factor__delta badge per row
    const facts = await page.evaluate(() => ({
      rows: document.querySelectorAll('#mech-ai .ai-factor').length,
      badges: document.querySelectorAll('#mech-ai .ai-factor__delta').length,
      text: document.querySelector('#mech-ai')?.textContent || '',
    }));

    // ASSERT — data-derived Vanilla counts (the same derivation as the
    // default-version pins, with 'vanilla' in place of the default), and
    // the row sets actually swap: a Vanilla-only row renders, an
    // EX-only row does not
    assert.equal(
      facts.rows,
      AI_FACTOR_ROWS_VANILLA,
      `mechanics.html (?version=vanilla): expected ${AI_FACTOR_ROWS_VANILLA} factor rows (#mech-ai .ai-factor) in #mech-ai, found ${facts.rows} (derived from data/ai.json)`
    );
    assert.equal(
      facts.badges,
      AI_FACTOR_ROWS_VANILLA,
      `mechanics.html (?version=vanilla): expected ${AI_FACTOR_ROWS_VANILLA} delta badges (#mech-ai .ai-factor__delta) in #mech-ai, found ${facts.badges} (derived from data/ai.json)`
    );
    assert.ok(facts.text.includes('Healing when the foe does not strike first'), 'mechanics.html (?version=vanilla): the Vanilla-only heal row renders');
    // the label phrase, not "Rapid Spin" alone: the record's source citation names the move under both builds
    assert.ok(!facts.text.includes('Rapid Spin with nothing to clear'), 'mechanics.html (?version=vanilla): the EX-only Rapid Spin row does not render');
    assert.deepEqual(errors, [], `mechanics.html (?version=vanilla): expected zero console errors and pageerrors, got: ${errors.join(' | ')}`);
  } finally {
    await close();
  }
});

test('a served page makes zero external requests — the fonts load from local /fonts/ (issue #49)', async (t) => {
  if (skipIfNoPlaywright(t)) return;

  // ARRANGE — open the home page, then capture every request during a full
  // reload so the listener sees the complete document + stylesheet + font
  // request graph (the initial goto in openPage() happened before the hook)
  const { page, context, errors, close } = await openPage({ path: 'index.html' });
  try {
    const external = [];
    const localFonts = [];
    context.on('request', (request) => {
      const host = new URL(request.url()).hostname;
      if (host !== '127.0.0.1') external.push(request.url());
      else if (request.url().includes('/fonts/')) localFonts.push(request.url());
    });

    // ACT — a full reload; `load` + document.fonts.ready cover the font fetches
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    // ASSERT — nothing leaves the local origin (no fonts.googleapis.com /
    // fonts.gstatic.com), both families actually loaded from /fonts/, and
    // the reload stayed console-error clean
    assert.deepEqual(external, [], `external requests made: ${external.join(' | ')}`);
    assert.ok(
      localFonts.some((u) => u.includes('ibm-plex-sans')),
      `IBM Plex Sans did not load from /fonts/ (saw: ${localFonts.join(', ') || 'nothing'})`
    );
    assert.ok(
      localFonts.some((u) => u.includes('pixelify-sans')),
      `Pixelify Sans did not load from /fonts/ (saw: ${localFonts.join(', ') || 'nothing'})`
    );
    assert.deepEqual(errors, [], `console errors on reload: ${errors.join(' | ')}`);
  } finally {
    await close();
  }
});
