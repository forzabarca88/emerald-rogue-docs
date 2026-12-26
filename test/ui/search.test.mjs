/**
 * Site-wide search overlay suite (node --test, zero deps; Playwright
 * resolved by the harness) — the command-palette dialog that site/js/search.js
 * appends to <body>, fed by the version-independent index of
 * site/js/search-index.js. Plus the pre-existing in-page search regressions
 * (quests/hub filters, routes region chips) which no other UI suite exercises.
 *
 * DOM contract (stable ids documented in site/js/search.js):
 *   #site-search-trigger    the header button nav.js emits (aria-label "Search
 *                           the site") — click TOGGLES the palette
 *   #search-palette         the root (hidden attr + .search-palette--open)
 *   .search-palette__input  the input (focused on open; aria-activedescendant)
 *   .search-palette__count  the live count line (role="status")
 *   .search-palette__empty  the empty state (role="status"; the config hint)
 *   #search-palette-list    the results list (role="listbox")
 *   .search-palette__row    rows #search-result-<i> (role="option";
 *                           .search-palette__row-name / -snippet / -meta;
 *                           [data-active] on the active row; a .badge--ex /
 *                           .badge--vanilla when the entry is single-version).
 *                           The -snippet carries a .search-palette__highlight
 *                           mark around the matched substring — the original
 *                           casing from the entry's textCase parallel,
 *                           never the lowercased haystack
 * Interaction: open via trigger or the search.shortcut key ("/" — suppressed
 * while a text entry holds focus, and while open it simply types "/" into the
 * already-focused input); ArrowUp/Down move the active row with wrap-around;
 * Enter on a cross-page entry sets location.href to the relative
 * "page?version=<active>#rec-…" (the per-card deep link, issue #45,
 * clean link form per issue #175 D-A,
 * with the active version preserved via ?version=, issue #122 — the stored
 * preference is untouched), on the SAME page it scrolls to the CARD (the
 * element with the anchor id) without a reload or URL change — falling back
 * to the entry's section anchor only when the card element is absent, EXCEPT
 * a Pokédex species deep link with no selection open, whose deep-link hash
 * OPENS the species detail (issue #123); Escape / backdrop / trigger / a
 * successful Enter close
 * (resetting the query and restoring focus to the element focused before the
 * open — the trigger in every session this suite drives: a trigger click, or
 * the "/" shortcut with the body focus, which falls back to the trigger);
 * an open palette
 * re-scopes live on a version toggle (it is z-ordered BELOW the sticky
 * header, so the toggle stays clickable while open).
 *
 * Every expectation is a literal derived from the cited data file + the real
 * index (the same ROGUE.buildSearchIndex/ROGUE.searchQuery the browser runs,
 * verified against data/*.json at test-authoring time — see the "Derived
 * literals" block). The index is built per page: the pokedex file is a
 * LAZY chunk, so the eleven pages without it index the non-dex index and
 * pokedex.html alone indexes the full index (the extra 1030 = the 1025
 * species records + the 5 pokedex prose blocks). The index sizes and the
 * query totals quoted in this header are DERIVED at load by building
 * both indexes with the real ROGUE.buildSearchIndex (see
 * NONDEX_INDEX_COUNT / FULL_INDEX_COUNT / MEGA_VANILLA_TOTAL below) and
 * pinned by load-time assertions, so a data change that moves them
 * fails loudly instead of leaving this header stale. T5 (issue #172) added the
 * items page to every index: 686 entries — the 672 item records
 * (ROGUE.itemsSearchText — the byte-identical string the cards' data-search
 * carries) + the 14 items prose blocks.
 *   "mega evolution"  — under EX: 98 index entries (30 rows + the overflow
 *                       suffix, 68 more — post-items the 93 EX-only
 *                       mega-stone/mega-ring records' effects name Mega
 *                       Evolution; 4 pre-items + the ADR-0023 ai-mega-ultra-burst record), row 0 still the EX-only
 *                       quest "Mega Evolution" (data/quests.json versions
 *                       ["ex"]) → ./quests#rec-quests-MEGA_EVOLUTION
 *                       (the per-card deep link, issue #45), its snippet
 *                       highlighting the title match "Mega Evolution" in
 *                       its original casing; under Vanilla: 2 rows, none of
 *                       them that quest row, and row 0 is the BST Cup
 *                       campaign record (data/campaigns.json) →
 *                       ./mechanics#rec-campaigns-campaign-bst-cup.
 *                       Under "mega": 108 index entries in EX (30 rows + 78
 *                       more — post-items; row 0 is now the mega-ring card,
 *                       the tier-0 title match), 7 under Vanilla.
 *   "kingambit" /     — Iron Kaizo's per-edition rewards (data/quests.json
 *   "togepi" /        IRON_KAIZO: the Vanilla reward is Shiny Togepi, the EX
 *   "charizard"       reward Shiny Kingambit; CHARMANDER_MASTERY's
 *                       Charizardite rewards are EX-only). quests.html (no
 *                       pokedex chunk): under Vanilla "kingambit" → 1 row
 *                       labeled "Match in EX" (the snippet is the EX
 *                       edition's text), "togepi" → 1 row UNLABELED (the
 *                       active Vanilla reward), "charizard" → 1 row labeled
 *                       "Match in EX"; under EX the mirror — "togepi" → 1 row
 *                       labeled "Match in Vanilla", "kingambit" → 1 row
 *                       unlabeled. The on-page filter is edition-scoped
 *                       (issue #151): Vanilla "kingambit" → 0 cards /
 *                       "togepi" → 1 (Iron Kaizo); EX "togepi" → 0 cards.
 *   "the final run"   — 3 rows under BOTH versions (issue #153: the
 *                       quest-availability record now names the quest, one
 *                       more body match than the old 2), row 0 the shared quest
 *                       "The Final Run." (data/quests.json — its display
 *                       group differs per build, but its card id
 *                       #rec-quests-THE_FINAL_RUN is the same in both,
 *                       so the deep link lands on the card under either)
 *   "pokmon"          — the fuzzy tier (issue #46): one edit from
 *                       "pokemon". 497 index entries carry the whole token
 *                       "pokemon" under EX (338 pre-items + the 158 item
 *                       entries that carry it) → the list caps at the 30-row
 *                       maxResults with the overflow suffix (467 more);
 *                       every row is FUZZY (no exact substring) so NO row
 *                       carries a .search-palette__highlight mark, and row
 *                       0 is the first such entry in index order (the home
 *                       page, "Home"). The clean word "pokemon" (498
 *                       entries, 340 pre-items) is exact-only: capped too
 *                       (468 more), and (issue #153 copy: the
 *                       unique-mon-pools record's phantom "Unique Pokémon
 *                       page" reference became the real "Unique mons"
 *                       section label — one fewer entry carries the token:
 *                       340→339 / 339→338 pre-items; issue #221 copy: the
 *                       Battle AI rewrite took the ai.json user-facing copy
 *                       from six token-carrying entries (3 prose blocks +
 *                       3 records) to none, 344→338 / 345→339 pre-items),
 *                       and its tier-0 row 0
 *                       (the site hero, title "Pokémon Emerald Rogue")
 *                       highlights "Pokémon" in its original casing.
 *                       "zzzzqqqq" (beyond distance 1) → 0 rows under both
 *                       versions.
 *   "national gen3"   — the Vanilla-side description of "The Final Run."
 *                       (data/quests.json differences.vanilla: "…National
 *                       Gen3…"; the EX description says Gen9). The only entry
 *                       in the whole non-dex index (the pages without the
 *                       lazy pokedex chunk) containing "gen3" → exactly 1 row
 *                       under BOTH versions; its snippet highlights the BODY
 *                       match "National Gen3" in its original casing.
 *   "pikachu"         — pokedex.html ONLY (the lazy-chunk page): 7 rows —
 *                       the species card first (tier 0 → the same-page
 *                       #rec-pokedex-pikachu deep link) + the 4 pika items
 *                       (Pikanium Z, Pikashunium Z, Light Ball, Alola
 *                       Artefact — data/items.json) + 2 non-pokedex, non-item
 *                       entries (a quest, a mechanics record). The other 12
 *                       pages index the 6 non-dex entries (the 4 items +
 *                       quest + mechanics record) — 6 rows.
 *   "mega ring"       — the new items coverage (issue #172): 98 index
 *                       entries under EX (the mega-ring card first — the
 *                       tier-0 title match — with the 97 entries that name
 *                       it in their effect/note text) → 30 rows + 68 more.
 *                       0 under Vanilla (EX-only). On items.html, Enter on
 *                       row 0 re-pages to the card (page 8 of 28 of the EX
 *                       stream — 661 records at 24/page) WITHOUT a reload or
 *                       URL change (search.js's same-page branch calls
 *                       ROGUE.itemsNavigate); from any other page it is a
 *                       cross-page deep link to items?version=ex
 *                       #rec-items-mega-ring (the items page's load-time
 *                       hash routing renders the record's page synchronously,
 *                       so the card is in view on load).
 *   "turtwig"         — pokedex.html ONLY: 1 row under EX (the EX-only
 *                       starter, badge--ex), 0 rows under Vanilla (the live
 *                       re-scope drops it out).
 *   "thunderbolt"     — pokedex.html: a MOVE name (absent from every species
 *                       NAME) — 257 entries under EX (the 255 species with a
 *                       Thunderbolt learnset — the learnset union made moves
 *                       searchable — + 2 item records: Pikashunium Z, TM 24,
 *                       data/items.json); the SAME 255 records on-page (the
 *                       dex filter shares ROGUE.pokedexSearchText with the
 *                       palette — the on-page/palette parity), which render
 *                       as 365 ENTRIES (issue #174: each matching record plus
 *                       its functional forms; the palette stays record-based),
 *                       first grid tile Rattata (#19, the first TM-86 learner
 *                       in dex order).
 *   "/" (a second press while open) — 104 index entries contain a "/"
 *                       (40 pre-items + the 63 item entries whose text
 *                       carries a "/" + the ai-teams stage's "/4") → the search.maxResults cap
 *                       (data/site.json: 30) applies (30 rows + the
 *                       moreResults overflow suffix, 74 more).
 *   "masteries"       — 135 index entries match under EX → the cap (30
 *                       rows + the moreResults overflow suffix, 105 more);
 *                       a narrow query ("the final run", 3 rows) keeps the
 *                       unchanged count line (total ≤ cap).
 *   "zzqxwvnotthere"  — 0 rows under both versions.
 *
 * In-page literals (the active version's rendered card text):
 *   quests.html EX  "mega evolution" → 2 cards ("Post Game?" — its EX reward
 *   unlocks the quest — and the "Mega Evolution" quest itself; the same two
 *   quest rows the site-wide palette surfaces), groups starter_quests +
 *   default_challenges the only visible ones (7 of 9 hidden);
 *   "wobbuffet" (issue #50 parity) → 1 card ("The Final Run." — the word is
 *   in its REWARD, absent from every quest's name + description);
 *   hub.html "unique" → 8 of 48 upgrades; routes.html Hoenn → 12 of 36;
 *   pokedex.html EX "thunderbolt" → "365 entries · page 1 of 16" (the
 *   count line — the 255-record match of the palette's "thunderbolt"
 *   expanded to its functional forms; issue #174), first tile Rattata;
 *   "pikachu" → "1 entries · page 1 of 1"; clearing restores
 *   "1296 entries · page 1 of 54" (EX) / "386 entries · page 1 of 17"
 *   (Vanilla — its `forms: []` overlays keep it at 386 base entries).
 *
 * Waiting is always on a DOM state (the count line, aria-activedescendant,
 * the anchor's bounding box) with a bounded timeout — no arbitrary sleeps;
 * the css `scroll-behavior: smooth` (base.css, prefers-reduced-motion:
 * no-preference) makes scroll assertions waits, not instant reads.
 *
 * Viewports: the open/type/navigate/close cycle runs at both 1280×800 (the
 * default openPage size — the cross-page test) and 360×640 (the explicit
 * mobile cycle, which also asserts no horizontal overflow with the palette
 * open). One shared browser launch per the harness.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));

/* issue #174 — the pokedex on-page filter's count line counts ENTRIES:
 * each version-scoped record yields its base entry + one entry per form
 * the data flags `functional: true` (Vanilla's `forms: []` overlays →
 * base entries only). Derived with the SHARED ROGUE.pokedexSearchText
 * haystack (the same no-mock vm setup as the unit test/search.test.mjs),
 * so the thunderbolt/pikachu expectations run on the exact string the
 * on-page filter indexes. */
const DEX_FILES = [
  'adventure', 'campaigns', 'charms', 'followmons', 'game-modes', 'gameshow', 'hub', 'pokedex',
  'quests', 'routes', 'safari', 'settings', 'timeofday', 'unique-mons', 'versions',
];
const dexCfg = {};
for (const f of DEX_FILES) dexCfg[f] = JSON.parse(readFileSync(path.join(root, 'data', f + '.json'), 'utf8'));
const dexWindow = { ROGUE_DATA_SITE: site };
for (const f of DEX_FILES) dexWindow['ROGUE_DATA_' + f.toUpperCase()] = dexCfg[f];
const dexSandbox = { window: dexWindow };
vm.createContext(dexSandbox);
for (const mod of ['data', 'render', 'search-index']) {
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), dexSandbox, { filename: mod + '.js' });
}
const DEX_RECORDS = Array.isArray(dexCfg.pokedex.records) ? dexCfg.pokedex.records : [];
const DEX_HAYSTACK = {};
for (const r of DEX_RECORDS) DEX_HAYSTACK[r.id] = dexSandbox.window.ROGUE.pokedexSearchText(r);
const DEX_FUNC_FORMS = (r) => (Array.isArray(r.forms) ? r.forms.filter((f) => f && f.functional === true).length : 0);
const DEX_EX_RECORDS = DEX_RECORDS.filter((r) => Array.isArray(r.versions) && r.versions.includes('ex'));
const DEX_EX_ENTRIES = DEX_EX_RECORDS.reduce((n, r) => n + 1 + DEX_FUNC_FORMS(r), 0);
const DEX_VAN_ENTRIES = DEX_RECORDS.filter((r) => Array.isArray(r.versions) && r.versions.includes('vanilla')).length;
const DEX_COUNT_LINE = (n) => n + ' entries \u00B7 page 1 of ' + Math.max(1, Math.ceil(n / site.dex.pageSize));
const DEX_TB_RECORDS = DEX_EX_RECORDS.filter((r) => DEX_HAYSTACK[r.id].includes('thunderbolt'));
const DEX_TB_ENTRIES = DEX_TB_RECORDS.reduce((n, r) => n + 1 + DEX_FUNC_FORMS(r), 0);
const DEX_PK_RECORDS = DEX_EX_RECORDS.filter((r) => DEX_HAYSTACK[r.id].includes('pikachu'));
const DEX_PK_ENTRIES = DEX_PK_RECORDS.reduce((n, r) => n + 1 + DEX_FUNC_FORMS(r), 0);

/* The index sizes and query totals quoted in the header above, built
 * with the real index (the same no-mock vm setup as test/search.test.mjs)
 * over every data/*.json on disk — non-dex (no pokedex chunk, the eleven
 * pages without it) and full (pokedex.html). Pinned at load so the
 * header can never drift from the data again. */
const INDEX_FILES = readdirSync(path.join(root, 'data'))
  .filter((f) => f.endsWith('.json') && f !== 'site.json')
  .map((f) => f.slice(0, -'.json'.length))
  .sort();
function buildIndex(includePokedex) {
  const indexWindow = { ROGUE_DATA_SITE: site };
  for (const f of INDEX_FILES) {
    if (f === 'pokedex' && !includePokedex) continue;
    indexWindow['ROGUE_DATA_' + f.toUpperCase()] = JSON.parse(readFileSync(path.join(root, 'data', f + '.json'), 'utf8'));
  }
  const indexSandbox = { window: indexWindow };
  vm.createContext(indexSandbox);
  for (const mod of ['data', 'render', 'search-index']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), indexSandbox, { filename: mod + '.js' });
  }
  return indexSandbox.window.ROGUE;
}
const nondexRogue = buildIndex(false);
const NONDEX_INDEX = nondexRogue.buildSearchIndex();
const FULL_INDEX = buildIndex(true).buildSearchIndex();
const NONDEX_INDEX_COUNT = NONDEX_INDEX.length;
const FULL_INDEX_COUNT = FULL_INDEX.length;
assert.equal(NONDEX_INDEX_COUNT, 1276, 'data drift: the non-dex index size quoted in the header changed — re-derive it');
assert.equal(FULL_INDEX_COUNT, 2306, 'data drift: the full index size quoted in the header changed — re-derive it');
assert.equal(FULL_INDEX_COUNT - NONDEX_INDEX_COUNT, 1030, 'the pokedex chunk adds exactly the 1025 species records + 5 prose blocks');
const MEGA_VANILLA_TOTAL = nondexRogue.searchQuery(NONDEX_INDEX, 'mega', 'vanilla').total;
assert.equal(MEGA_VANILLA_TOTAL, 7, 'data drift: "mega" under Vanilla in the non-dex index changed — re-derive the header');
const MEGA_EVOLUTION_EX_TOTAL = nondexRogue.searchQuery(NONDEX_INDEX, 'mega evolution', 'ex').total;
assert.equal(MEGA_EVOLUTION_EX_TOTAL, 98, 'data drift: "mega evolution" under EX in the non-dex index changed — re-derive the header');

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

/* --- derived literals ------------------------------------------------------ */

const LABEL = site.search.label; // the header trigger's aria-label (nav.js)
const PLACEHOLDER = site.search.placeholder; // input placeholder + aria-label
const HINT = site.search.hint; // the empty-query hint in .search-palette__empty
const MAX_RESULTS = site.search.maxResults; // the searchQuery result cap

const Q_OPEN = '\u201C'; // the count line's curly quotes (search.js renderQuery)
const Q_CLOSE = '\u201D';
const COUNT = (n, query) => (n === 1 ? `1 result match ${Q_OPEN}${query}${Q_CLOSE}` : `${n} results match ${Q_OPEN}${query}${Q_CLOSE}`);
const NO_RESULTS = (query) => `No results match ${Q_OPEN}${query}${Q_CLOSE}.`;
/** The overflow suffix search.js appends after a period when the pre-cap
 * total exceeds the rows shown (data/site.json search.moreResults template,
 * {n} filled by the hidden count; the joiner became ". " in the issue #197
 * style-scope PR A, em-dash ban on user-facing copy). */
const MORE = (n) => site.search.moreResults.split('{n}').join(String(n));
const COUNT_OVERFLOW = (n, more, query) => `${COUNT(n, query)}. ${MORE(more)}`;

/** The EX-only quest used for the version-scoping assertions (data/quests.json: versions ["ex"]). */
const EX_ONLY_QUEST = 'Mega Evolution';
/** Its deep link: the per-card id (issue #45 — record-identity-derived,
 * stable across the Vanilla/EX re-renders). */
const EX_ONLY_QUEST_ANCHOR = '#rec-quests-MEGA_EVOLUTION';
/** The Vanilla-side-phrase quest (data/quests.json differences.vanilla description). */
const VANILLA_PHRASE = 'national gen3';
const VANILLA_PHRASE_QUEST = 'The Final Run.';
const NOISE = 'zzqxwvnotthere';

const SETTLE_TIMEOUT_MS = 10_000; // guard for the state waits (a bound, not a sleep)

/* --- shared page-context helpers (all must be self-contained) -------------- */

/** The overlay's observable state in one shot. */
const paletteFacts = () => {
  const root = document.getElementById('search-palette');
  const input = document.querySelector('.search-palette__input');
  const rows = [...document.querySelectorAll('.search-palette__row')].map((r) => ({
    id: r.id,
    name: r.querySelector('.search-palette__row-name')?.textContent.trim() ?? '',
    meta: r.querySelector('.search-palette__row-meta')?.textContent.trim() ?? '',
    snippet: (r.querySelector('.search-palette__row-snippet')?.textContent || '').trim(),
    exBadge: !!r.querySelector('.badge--ex'),
    active: r.hasAttribute('data-active'),
  }));
  return {
    open: root ? !root.hidden : false,
    openClass: root ? root.classList.contains('search-palette--open') : false,
    inputFocused: !!input && document.activeElement === input,
    activeElementId: document.activeElement ? document.activeElement.id || null : null,
    inputValue: input ? input.value : null,
    placeholder: input ? input.getAttribute('placeholder') : null,
    count: (document.querySelector('.search-palette__count')?.textContent || '').trim(),
    countVisible: document.querySelector('.search-palette__count')?.hidden === false,
    empty: (document.querySelector('.search-palette__empty')?.textContent || '').trim(),
    emptyVisible: document.querySelector('.search-palette__empty')?.hidden === false,
    listVisible: document.getElementById('search-palette-list')?.hidden === false,
    rows: rows,
    activedescendant: input ? input.getAttribute('aria-activedescendant') : null,
  };
};

/** Wait until the count line reads exactly `text` (the live-filter settle point). */
async function waitForCount(page, text, ctx) {
  await page.waitForFunction(
    (t) => (document.querySelector('.search-palette__count')?.textContent || '').trim() === t,
    text,
    { timeout: SETTLE_TIMEOUT_MS }
  );
  const got = await page.evaluate(() => (document.querySelector('.search-palette__count')?.textContent || '').trim());
  assert.equal(got, text, `${ctx}: count line should read ${JSON.stringify(text)}, got ${JSON.stringify(got)}`);
}

/** Wait until the palette is open (the open action itself, as a DOM state). */
async function waitForOpen(page, ctx) {
  await page.waitForFunction(() => document.getElementById('search-palette') && !document.getElementById('search-palette').hidden, null, { timeout: SETTLE_TIMEOUT_MS });
  assert.equal(
    await page.evaluate(() => document.getElementById('search-palette').hidden === false),
    true,
    `${ctx}: the palette should be open`
  );
}

/** Wait until the palette is closed. */
async function waitForClosed(page, ctx) {
  await page.waitForFunction(() => document.getElementById('search-palette').hidden === true, null, { timeout: SETTLE_TIMEOUT_MS });
}

/** Type into the palette input (fill fires the input event → renderQuery; callers settle on the count line). */
async function typeQuery(page, query) {
  await page.fill('.search-palette__input', query);
}

/**
 * Wait for a cross-page Enter to land on `pattern` (a RegExp over
 * window.location.href).
 *
 * The wait is wrapped because a bare waitForFunction timeout is an opaque
 * TimeoutError, and the whole point of these pins is the FORM of the URL
 * the palette emits — so a failure must print it.
 */
async function waitForDeepLink(page, pattern, expected, ctx) {
  await page
    .waitForFunction((src) => new RegExp(src).test(window.location.href), pattern.source, { timeout: SETTLE_TIMEOUT_MS })
    .catch((err) => {
      throw new Error(`${ctx}: the cross-page deep link should end with ${expected}, got ${page.url()} (${err.message.split('\n')[0]})`);
    });
}

/** Assert the document has no horizontal overflow (DESIGN.md §9 at 360px). */
async function assertNoOverflow(page, ctx) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 0, `${ctx}: horizontal overflow with the palette open: scrollWidth exceeds innerWidth by ${over}px`);
}

/** Wait until the anchored element is inside the viewport (smooth scroll settles). */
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
  assert.ok(box, `${ctx}: the target section #${anchorId} is missing from the loaded page`);
  assert.ok(box.top >= -1 && box.top <= box.innerHeight, `${ctx}: #${anchorId} is not in the viewport (top ${box.top}, innerHeight ${box.innerHeight})`);
  assert.ok(box.scrollY > 100, `${ctx}: the page should have scrolled to #${anchorId} (scrollY ${box.scrollY})`);
}

/** Assert the palette is closed and focus is back on the header trigger. */
async function assertClosedOnTrigger(page, ctx) {
  await waitForClosed(page, ctx);
  const f = await page.evaluate(paletteFacts);
  assert.equal(f.open, false, `${ctx}: the palette should be closed`);
  assert.equal(f.openClass, false, `${ctx}: the open class should be gone on close`);
  assert.equal(f.activeElementId, 'site-search-trigger', `${ctx}: focus should return to #site-search-trigger, got ${f.activeElementId}`);
}

/* --- the suite ------------------------------------------------------------- */

test('the default version is "ex" (the EX-side literals in this suite are derived from it)', () => {
  assert.equal(
    site.defaultVersion,
    'ex',
    'data/site.json defaultVersion changed — the initial-state search literals in test/ui/search.test.mjs are derived for "ex"; re-derive them before proceeding'
  );
});

test('index.html: the header trigger opens the palette (input focused, hint shown) and toggles it closed', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    const before = await page.evaluate(() => ({
      trigger: !!document.getElementById('site-search-trigger'),
      triggerLabel: document.getElementById('site-search-trigger')?.getAttribute('aria-label') ?? null,
      hidden: document.getElementById('search-palette')?.hidden === true,
    }));
    assert.equal(before.trigger, true, 'nav.js should have emitted the #site-search-trigger button in the header');
    assert.equal(before.triggerLabel, LABEL, `the trigger aria-label comes from data/site.json search.label (nav.js: ${JSON.stringify(LABEL)})`);
    assert.equal(before.hidden, true, 'the palette root should start hidden');

    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'clicking the trigger should open the palette');
    assert.equal(f.openClass, true, 'the open modifier class should be present');
    assert.equal(f.inputFocused, true, 'the palette input should hold focus when open');
    assert.equal(f.placeholder, PLACEHOLDER, `the input placeholder comes from data/site.json search.placeholder (${JSON.stringify(PLACEHOLDER)})`);
    assert.equal(f.emptyVisible, true, 'an empty query shows the empty-state element');
    assert.equal(f.empty, HINT, `the empty state shows the config hint (data/site.json search.hint: ${JSON.stringify(HINT)})`);
    assert.equal(f.countVisible, false, 'the count line stays hidden for an empty query');
    assert.equal(f.listVisible, false, 'the list stays hidden for an empty query');
    assert.equal(f.activedescendant, null, 'no aria-activedescendant with no rows');
    await assertNoOverflow(page, 'index.html (1280×800, palette open)');

    // the trigger toggles: a second click closes and restores focus
    await page.click('#site-search-trigger');
    await assertClosedOnTrigger(page, 'index.html (trigger toggle close)');
  } finally {
    await close();
  }
});

test('hub.html: "/" opens the palette, a second "/" types into it, Escape closes and the query resets on reopen', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'hub.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(await page.evaluate(() => document.getElementById('search-palette')?.hidden === true), true, 'the palette starts hidden');

    // first "/": opens (no "/" typed — the handler preventDefaults)
    await page.keyboard.press('/');
    await waitForOpen(page, 'hub.html ("/" open)');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'pressing the search.shortcut key should open the palette (data/site.json search.shortcut: "/")');
    assert.equal(f.inputFocused, true, 'the input should hold focus when open');
    assert.equal(f.inputValue, '', 'the opening "/" must not be typed into the input (preventDefault)');
    assert.equal(f.empty, HINT, 'the empty-query hint is shown on open');

    // second "/": the palette is already open → the key simply types into the
    // focused input (search.js: the shortcut does nothing special while open).
    // 104 index entries contain a "/" (40 pre-items + the 63 item entries
    // whose text carries a "/" + the ai-teams EX preset-boosts stage's "/4") → the maxResults cap, and the pre-cap
    // total (104) exceeds the rows shown → the moreResults overflow suffix.
    // (The AI's two "/"-carrying entries: the ai-random-ties record's EX
    // viability note (which cites src/battle_ai_util.c) and the ai-no-items
    // record's "switch/item decision" phrasing; the game-modes
    // rule-application prose's eligibility fold also carries the 'Challenge
    // Inactive / Current Mode' popup name.)
    await page.keyboard.press('/');
    await page.waitForFunction(() => document.querySelector('.search-palette__input').value === '/', null, { timeout: SETTLE_TIMEOUT_MS });
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 74, '/'), 'hub.html (second "/" — the capped result)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'a second "/" must not close the palette (it is not a toggle)');
    assert.equal(f.inputValue, '/', 'the second "/" is typed into the palette input');
    assert.equal(f.rows.length, MAX_RESULTS, `the capped result shows exactly ${MAX_RESULTS} rows (data/site.json search.maxResults; 104 index entries contain a "/" — 40 pre-items + 63 item entries + the ai-teams stage's "/4")`);
    assert.ok(f.count.endsWith(MORE(74)), `the count line appends the site.json search.moreResults overflow copy (104 − ${MAX_RESULTS} = 74 more)`);

    // Escape closes; reopening starts fresh (the query is reset)
    await page.keyboard.press('Escape');
    await assertClosedOnTrigger(page, 'hub.html (Escape close)');
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'hub.html (reopen)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'the palette reopens');
    assert.equal(f.inputValue, '', 'closing resets the query — a reopen starts with an empty input');
    assert.equal(f.empty, HINT, 'a reopen shows the empty-query hint, not the previous query');
    assert.deepEqual(errors, [], `unexpected page errors across the open/type/close/reopen cycle: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('index.html: typing filters live — the count line and rows track the query (EX)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');
    // post-items: 108 index entries match "mega" under EX (the 12 pre-items
    // + the 93 EX-only mega-stone/mega-ring records + the ADR-0023
    // ai-mega-ultra-burst record and stages/flow text on ai-terastallize-dynamax
    // / ai-teams; row 0 is the mega-ring card, the tier-0 title match) → capped at 30 rows, 78 more
    await typeQuery(page, 'mega');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 78, 'mega'), 'index.html (EX, "mega")');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, MAX_RESULTS, 'data-derived: 108 index entries match "mega" under EX — 30 shown + 78 more (title starts/includes or body)');
    assert.equal(f.emptyVisible, false, 'the hint disappears once a query has results');
    assert.equal(f.listVisible, true, 'the listbox is visible with results');

    // post-items: 98 entries match "mega evolution" under EX (the 4 pre-items
    // + the 93 EX-only mega-stone/mega-ring records whose effects name Mega
    // Evolution + the ADR-0023 ai-mega-ultra-burst record) → capped at 30 rows, 68 more — row 0 is still the EX-only
    // quest (the only tier-0 title match)
    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega evolution'), 'index.html (EX, "mega evolution")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, MAX_RESULTS, `data-derived: ${MEGA_EVOLUTION_EX_TOTAL} index entries match "mega evolution" under EX — 30 shown + 68 more (searchQuery over the ${NONDEX_INDEX_COUNT}-entry index)`);
    const row0 = f.rows[0];
    assert.equal(row0.id, 'search-result-0', 'row ids are #search-result-<i>');
    assert.equal(row0.name, EX_ONLY_QUEST, 'the tier-0 title match ranks first: the EX-only quest "Mega Evolution" (data/quests.json)');
    assert.equal(row0.meta, site.pages.quests.title, 'the row meta is the page nav title from data/site.json ("Quests"), never the raw filename');
    assert.equal(row0.exBadge, true, 'the single-version entry (versions ["ex"]) wears the .badge--ex badge (search.js rowHtml)');
    assert.ok(row0.snippet.length > 0, 'every row carries a snippet around the match');
    // the snippet (issue #48): sliced from the entry's ORIGINAL-CASE
    // haystack (textCase) with the matched substring highlighted
    const row0snippet = await page.evaluate((rid) => {
      const row = document.getElementById(rid);
      const hl = row.querySelector('.search-palette__highlight');
      return {
        text: (row.querySelector('.search-palette__row-snippet')?.textContent || '').trim(),
        hl: hl ? hl.textContent.trim() : null,
      };
    }, row0.id);
    assert.equal(row0snippet.hl, 'Mega Evolution', 'the matched substring is wrapped in the .search-palette__highlight mark (markup, not copy), original casing preserved');
    assert.ok(row0snippet.text.startsWith('Mega Evolution'), "the snippet shows the record's original casing, not the lowercased haystack");
    assert.equal(f.activedescendant, 'search-result-0', 'the first row is active on render (setActive(0))');
    assert.equal(f.rows.filter((r) => r.active).length, 1, 'exactly one row carries [data-active]');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('index.html: a broad query beyond the cap appends the overflow copy; a narrow query keeps the unchanged count line', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');

    // broad: 135 index entries match "masteries" under EX (data-derived, the
    // real index) → the list caps at 30 and the count line signposts 105 more
    await typeQuery(page, 'masteries');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 105, 'masteries'), 'index.html (EX, "masteries" — overflow)');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, MAX_RESULTS, 'the broad query shows exactly the search.maxResults rows');

    // narrow: "the final run" (3 rows under EX) stays within the cap — the
    // count line is byte-identical to the pre-overflow copy (no spurious
    // "more" text). (Post-items the former narrow fixture, "mega evolution",
    // overflowed to 98 EX entries — the 93 EX-only mega-stone/mega-ring
    // records' effects name Mega Evolution.)
    await typeQuery(page, 'the final run');
    await waitForCount(page, COUNT(3, 'the final run'), 'index.html (EX, "the final run" — unchanged)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 3, 'the narrow query shows all 3 of its matches');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('quests.html (?version=vanilla): the EX-only quest is absent, the Vanilla-side phrase still matches', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html', version: 'vanilla' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(new URL(page.url()).searchParams.get('version'), 'vanilla', 'the ?version= param drives this load (harness openPage option)');

    // the header trigger on a content page
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'quests.html (trigger open)');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'the trigger opens the palette on the quests page too');

    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT(2, 'mega evolution'), 'quests.html (Vanilla, "mega evolution")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 2, 'data-derived: only the 2 shared-version entries match "mega evolution" under Vanilla');
    assert.equal(
      f.rows.some((r) => r.name === EX_ONLY_QUEST),
      false,
      `the EX-only quest "${EX_ONLY_QUEST}" (data/quests.json versions ["ex"]) must be absent from results under Vanilla (query-time scoping)`
    );
    assert.equal(f.rows.every((r) => !r.exBadge), true, 'no .badge--ex row under Vanilla — every surviving entry is shared or Vanilla');

    // the Vanilla-side wording (data/quests.json differences.vanilla: "…National Gen3…"):
    // the only "gen3" text in the whole index is that side of this quest
    await typeQuery(page, VANILLA_PHRASE);
    await waitForCount(page, COUNT(1, VANILLA_PHRASE), 'quests.html (Vanilla, "national gen3")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 1, 'exactly one index entry contains "gen3" anywhere: "The Final Run."');
    assert.equal(f.rows[0].name, VANILLA_PHRASE_QUEST, 'the Vanilla-side phrase matches its quest under Vanilla');
    // the match is in the BODY (the Vanilla-side description), and the
    // snippet highlights it in the Vanilla-side original casing
    const finalRunHl = await page.evaluate(() => {
      const row = document.querySelector('.search-palette__row');
      const hl = row.querySelector('.search-palette__highlight');
      return {
        hl: hl ? hl.textContent.trim() : null,
        text: (row.querySelector('.search-palette__row-snippet')?.textContent || '').trim(),
      };
    });
    assert.equal(finalRunHl.hl, 'National Gen3', 'the body match is highlighted with the Vanilla-side original casing (data/quests.json differences.vanilla)');
    assert.ok(finalRunHl.text.includes('National Gen3'), 'the snippet preserves the original casing around the body match');
  } finally {
    await close();
  }
});

test('quests.html: the OPEN palette re-scopes live on a version toggle (the header stays clickable above it)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    await page.click('#site-search-trigger');
    await waitForOpen(page, 'quests.html (trigger open)');
    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega evolution'), 'quests.html (EX open, "mega evolution")');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows[0].name, EX_ONLY_QUEST, 'under EX the first row is the EX-only quest');

    // the palette is z-ordered BELOW the sticky header — the toggle click
    // lands while the palette is open, and results re-scope live (search.js
    // ROGUE.onChange subscription)
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await waitForCount(page, COUNT(2, 'mega evolution'), 'quests.html (live toggle to Vanilla)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'the palette stays open across the version toggle');
    assert.equal(f.inputValue, 'mega evolution', 'the query survives the re-scope');
    assert.equal(f.rows.length, 2, 'the re-scoped result drops the 96 EX-only matches (98 → 2 — post-items the 93 EX-only mega-stone/mega-ring records, the EX-only quest and the ADR-0023 ai-mega-ultra-burst record among them)');
    assert.equal(f.rows.some((r) => r.name === EX_ONLY_QUEST), false, 'the EX-only quest row drops out under Vanilla');

    // and back to EX
    await page.click('.version-toggle__option[data-version="ex"]');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega evolution'), 'quests.html (live toggle back to EX)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, MAX_RESULTS, 'toggling back restores the EX-scoped result (2 → 98, capped at 30 rows)');
    assert.equal(f.rows[0].name, EX_ONLY_QUEST, 'the EX-only quest is first again');
    assert.deepEqual(errors, [], `unexpected page errors across the toggle re-scope: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('index.html: a typo query ("pokmon") shows the fuzzy tier 3 — capped, unhighlighted; the exact word still highlights (issue #46)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');

    // "pokmon" (one edit from "pokemon"): 497 index entries carry the
    // whole token "pokemon" under EX (339 pre-items + the 158 item entries
    // that carry it; data-derived over the real index) → the list caps at
    // 30 rows and the count line signposts the 467 hidden matches
    await typeQuery(page, 'pokmon');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 467, 'pokmon'), 'index.html (EX, "pokmon" — fuzzy, capped)');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, MAX_RESULTS, 'the fuzzy result caps at exactly search.maxResults rows (497 pre-cap, data-derived)');
    assert.equal(f.rows[0].name, 'Home', 'tier 3 keeps the stable index order: the first "pokemon" entry (the home page) is row 0');
    assert.ok(f.rows.every((r) => r.snippet.length > 0), 'every fuzzy row carries a snippet centred on the aligned token');
    // the fuzzy rows are UNHIGHLIGHTED: the span centres the snippet but
    // is never wrapped in a <mark (search.js snippet, issue #46)
    const fuzzyMarks = await page.evaluate(() =>
      [...document.querySelectorAll('.search-palette__row')].map((r) => r.querySelectorAll('.search-palette__highlight').length)
    );
    assert.deepEqual(fuzzyMarks, new Array(MAX_RESULTS).fill(0), 'no fuzzy row carries a .search-palette__highlight mark');

    // and the exact rows of the same root word still highlight: "pokemon"
    // (498 entries, 340 pre-items — data-derived) is exact-only — capped at
    // 30 rows with the 468-more overflow, tier-0 row 0 (the site hero)
    // highlighting "Pokémon" in its original casing
    await typeQuery(page, 'pokemon');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 468, 'pokemon'), 'index.html (EX, "pokemon" — exact, capped)');
    f = await page.evaluate(paletteFacts);
    const exactHl = await page.evaluate(() => {
      const row = document.querySelector('.search-palette__row');
      const hl = row.querySelector('.search-palette__highlight');
      return { row0: row.querySelector('.search-palette__row-name')?.textContent.trim() ?? '', hl: hl ? hl.textContent.trim() : null, marks: document.querySelectorAll('.search-palette__highlight').length };
    });
    assert.equal(exactHl.row0, 'Pok\u00e9mon Emerald Rogue', 'the tier-0 title match (the site hero) ranks first for the exact word');
    assert.equal(exactHl.hl, 'Pok\u00e9mon', 'the exact tier-0 row highlights the word in its original casing (fuzzy rows never do)');
    assert.ok(exactHl.marks > 1, 'the exact query highlights its matched spans across the rows');

    // and a nonsense query beyond distance 1 still shows no rows
    await typeQuery(page, 'zzzzqqqq');
    await waitForCount(page, NO_RESULTS('zzzzqqqq'), 'index.html (nonsense beyond distance 1)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 0, 'no rows for a nonsense query beyond Levenshtein distance 1');
    assert.deepEqual(errors, [], `unexpected page errors across the fuzzy/exact/nonsense cycle: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('index.html: a nonsense query shows the no-results message with no rows', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    await page.click('#site-search-trigger');
    await page.fill('.search-palette__input', NOISE);
    await waitForCount(page, NO_RESULTS(NOISE), 'index.html (nonsense query)');
    const f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 0, 'no rows for a non-matching query');
    assert.equal(f.listVisible, false, 'the listbox is hidden when empty');
    assert.equal(f.emptyVisible, false, 'the empty-state (hint) is hidden for a non-empty query');
    assert.equal(f.activedescendant, null, 'no active row');
    assert.deepEqual(errors, [], `the empty state must render with zero console errors, got: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

/**
 * Pixel guard for the suppressed native clear button (components.css hides
 * ::-webkit-search-cancel-button on every .search input): screenshots the
 * input's right interior — exactly where the browser paints the ✕ — and
 * asserts there are no browser-blue pixels (the ✕ renders in a blue that is
 * a hue outside tokens.css; DESIGN.md §2/§10). Screenshots of the pre-fix
 * state show ~430 such pixels (sample #30618e) in this region; the fixed
 * state shows zero, so the threshold (blue dominance > 20) has wide
 * margin. (getComputedStyle on the pseudo-element returns the UA style and
 * cannot see the author rule — the rendered pixels are the end result.)
 */
async function assertNoNativeClearButton(page, selector, ctx) {
  const el = await page.$(selector);
  await el.scrollIntoViewIfNeeded(); // the in-page filters sit below the fold (page.screenshot clips to the viewport)
  const box = await el.boundingBox();
  const clip = {
    x: Math.round(box.x + box.width - 60),
    y: Math.round(box.y + box.height / 2 - 10),
    width: 52,
    height: 20
  };
  const buf = await page.screenshot({ clip, type: 'png' });
  const blue = await page.evaluate(async (dataUrl) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const c = canvas.getContext('2d');
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, canvas.width, canvas.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 2] - Math.max(d[i], d[i + 1]) > 20) n++;
    }
    return n;
  }, 'data:image/png;base64,' + buf.toString('base64'));
  assert.equal(blue, 0, `${ctx}: the input's right interior must be free of browser-blue pixels (the native type="search" clear ✕ is suppressed — a hue outside tokens.css, DESIGN.md §2/§10); found ${blue}`);
}

test('every .search input suppresses the browser-native clear button (off-token blue ✕ — DESIGN.md §2/§10)', async (t) => {
  if (skipIfNoPlaywright(t)) return;

  // quests page: the in-page quest filter + the site palette input (emitted on every page)
  const q = await openPage({ path: 'quests.html' });
  try {
    await q.page.fill('#quest-search', 'x'); // non-empty: the native button would paint without the rule
    await assertNoNativeClearButton(q.page, '#quest-search', 'quests filter (a .search input)');
    await q.page.click('#site-search-trigger');
    await waitForOpen(q.page, 'cancel-guard (palette open)');
    await q.page.fill('.search-palette__input', 'x');
    await assertNoNativeClearButton(q.page, '.search-palette__input', 'search-palette input (reuses the .search styling)');
    assert.deepEqual(q.errors, [], `unexpected page errors: ${q.errors.join('; ')}`);
  } finally {
    await q.close();
  }

  // hub page: the upgrades filter
  const h = await openPage({ path: 'hub.html' });
  try {
    await h.page.fill('#hub-search', 'x');
    await assertNoNativeClearButton(h.page, '#hub-search', 'hub upgrades filter (a .search input)');
    assert.deepEqual(h.errors, [], `unexpected page errors: ${h.errors.join('; ')}`);
  } finally {
    await h.close();
  }
});

test('index.html: ArrowDown/ArrowUp move the active row with wrap-around; Escape closes', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');
    // "the final run": 3 rows under EX (post-items the former fixture,
    // "mega evolution", overflowed the cap — 98 EX entries)
    await typeQuery(page, 'the final run');
    await waitForCount(page, COUNT(3, 'the final run'), 'index.html (keyboard nav)');

    const active = async () => {
      const f = await page.evaluate(paletteFacts);
      return { ad: f.activedescendant, active: f.rows.filter((r) => r.active).map((r) => r.id) };
    };

    assert.equal((await active()).ad, 'search-result-0', 'row 0 is active after the query renders');
    await page.keyboard.press('ArrowDown');
    assert.deepEqual(await active(), { ad: 'search-result-1', active: ['search-result-1'] }, 'ArrowDown moves the active row to 1 (aria-activedescendant + [data-active])');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    assert.deepEqual(await active(), { ad: 'search-result-0', active: ['search-result-0'] }, 'ArrowDown from the last row WRAPS to row 0 (3 presses over 3 rows)');
    await page.keyboard.press('ArrowUp');
    assert.deepEqual(await active(), { ad: 'search-result-2', active: ['search-result-2'] }, 'ArrowUp from row 0 WRAPS to the last row (row 2)');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    await page.keyboard.press('Escape');
    await assertClosedOnTrigger(page, 'index.html (Escape close)');
  } finally {
    await close();
  }
});

test('index.html: Enter on a CROSS-page entry navigates to the relative clean page?version=<active>#anchor', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on index.html: ${errors.join('; ')}`);

    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');
    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega evolution'), 'index.html (cross-page Enter)');

    await page.keyboard.press('Enter');

    // row 0 = the EX-only quest → relative './quests' + '?version=ex'
    // (the active version, issue #122) + '#rec-quests-MEGA_EVOLUTION'.
    // REVERSED PIN (issue #175 D-A): the deep link is the CLEAN page path —
    // the wait below settles on that form (its predicate cannot match a
    // ".html" URL), so the assertions read the settled URL
    await waitForDeepLink(page, /quests\?version=ex#rec-quests-MEGA_EVOLUTION$/, `"quests?version=${site.defaultVersion}${EX_ONLY_QUEST_ANCHOR}"`, 'index.html (cross-page Enter)');
    assert.ok(
      !/\.html/.test(page.url()),
      `the cross-page deep link must use the clean page path: expected ".../quests?version=${site.defaultVersion}${EX_ONLY_QUEST_ANCHOR}", got ${page.url()}`
    );
    assert.ok(
      page.url().endsWith(`quests?version=${site.defaultVersion}${EX_ONLY_QUEST_ANCHOR}`),
      `location.href should end with the relative "quests?version=${site.defaultVersion}${EX_ONLY_QUEST_ANCHOR}" (the clean link form, issue #175 D-A; the active version rides along, issue #122), got ${page.url()}`
    );
    // the target page rendered cleanly
    await page.waitForFunction(() => typeof window.ROGUE !== 'undefined' && (document.querySelector('main')?.textContent || '').trim().length > 0, null, { timeout: SETTLE_TIMEOUT_MS });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.quest-card').length), 232, 'the quests page rendered its full log (data/quests.json: 232 under EX)');
    // the browser scrolled to the CARD (the per-card id clears the sticky
    // header via the [id^="rec-"] scroll-margin)
    await waitForAnchorInViewport(page, 'rec-quests-MEGA_EVOLUTION', 'cross-page Enter');
    assert.equal((await page.evaluate(paletteFacts)).open, false, 'a successful Enter closes the palette');
    assert.deepEqual(errors, [], `unexpected console errors after navigation, got: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('quests.html: Enter on a SAME-page entry scrolls to the CARD WITHOUT a reload or URL change', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    await page.keyboard.press('/');
    await waitForOpen(page, 'quests.html ("/" open)');
    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega evolution'), 'quests.html (same-page Enter)');
    const f0 = await page.evaluate(paletteFacts);
    assert.equal(f0.rows[0].meta, site.pages.quests.title, 'row 0 targets the quests page — the CURRENT page');

    // start at the top so the scroll is measurable; count any navigation
    await page.evaluate(() => window.scrollTo(0, 0));
    const urlBefore = page.url();
    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    await page.keyboard.press('Enter');

    // the (possibly smooth) scroll settles into the wait below — the card
    // itself, not the group-section top
    await waitForAnchorInViewport(page, 'rec-quests-MEGA_EVOLUTION', 'same-page Enter');
    assert.equal(navigations, 0, 'same-page activation must not navigate (no framenavigated event)');
    assert.equal(page.url(), urlBefore, 'same-page activation must not change the URL (no hash added)');
    assert.equal((await page.evaluate(paletteFacts)).open, false, 'the palette closes on Enter');
    assert.equal((await page.evaluate(paletteFacts)).activeElementId, 'site-search-trigger', 'focus returns to the trigger');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('quests.html: after a Vanilla re-render, a same-page deep link still lands on the CARD', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // toggle to Vanilla — the log re-renders (138 shared quests; "The
    // Final Run." moves into the final_quests group — data/quests.json
    // differences.vanilla) but every card keeps its record-derived id
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      () => (document.getElementById('quest-result')?.textContent || '').trim() === '138 quests',
      null,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    assert.equal(await page.evaluate(() => document.querySelectorAll('.quest-card').length), 138, 'the Vanilla re-render shows the 138 shared quests');
    assert.ok(
      await page.evaluate(() => !!document.getElementById('rec-quests-THE_FINAL_RUN')),
      'the re-rendered card keeps its record-derived id under Vanilla (the id is version-independent)'
    );

    // deep-link to it through the palette (same page): Enter scrolls to
    // the CARD without a reload or URL change
    await page.evaluate(() => window.scrollTo(0, 0));
    const urlBefore = page.url();
    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    await page.click('#site-search-trigger');
    await waitForOpen(page, 'quests.html (post-toggle open)');
    await typeQuery(page, 'the final run');
    await waitForCount(page, COUNT(3, 'the final run'), 'quests.html (Vanilla, "the final run")');
    const f = await page.evaluate(paletteFacts);
    assert.equal(f.rows[0].name, VANILLA_PHRASE_QUEST, 'the tier-0 title match ranks first: "The Final Run." (shared by both builds)');

    await page.keyboard.press('Enter');
    await waitForAnchorInViewport(page, 'rec-quests-THE_FINAL_RUN', 'post-toggle same-page deep link');
    assert.equal(navigations, 0, 'same-page activation must not navigate (no framenavigated event)');
    assert.equal(page.url(), urlBefore, 'same-page activation must not change the URL (no hash added)');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('hub.html: after a Vanilla re-render, a CROSS-page deep link still lands on the CARD', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'hub.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // toggle to Vanilla — the hub re-renders (every hub record exists in
    // both builds, so every card id is present afterwards)
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      () => new URLSearchParams(window.location.search).get('version') === 'vanilla',
      null,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    await page.waitForFunction(() => document.querySelectorAll('.hub-upgrade').length === 48, null, { timeout: SETTLE_TIMEOUT_MS });

    // "mega evolution" under Vanilla: row 0 is the BST Cup campaign record
    // (data/campaigns.json — the EX-only quest drops out) — a CROSS-page
    // entry (./mechanics). Its only Vanilla-scope match lives in the
    // record's EX-side diff note ("…the mega-evolution ratchet (a Mega
    // Evolution would raise…)", data/campaigns.json), so the row carries
    // the explicit cross-version label (issue #151 — a Vanilla-scoped
    // query never surfaces EX-only text unlabeled)
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'hub.html (post-toggle open)');
    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT(2, 'mega evolution'), 'hub.html (Vanilla, "mega evolution")');
    const f = await page.evaluate(paletteFacts);
    assert.equal(f.rows[0].name, 'BST Cup (Low BST)', 'row 0 under Vanilla is the BST Cup campaign record (data/campaigns.json)');
    assert.equal(f.rows[0].meta, site.pages.mechanics.title + ' \u00B7 Match in EX', 'its page label is the Mechanics nav title — a cross-page target — with the cross-version label: the match exists only in the EX-side note (issue #151)');

    await page.keyboard.press('Enter');
    await waitForDeepLink(page, /mechanics\?version=vanilla#rec-campaigns-campaign-bst-cup$/, 'mechanics?version=vanilla#rec-campaigns-campaign-bst-cup', 'hub.html (post-toggle cross-page deep link)');
    assert.ok(
      page.url().endsWith('mechanics?version=vanilla#rec-campaigns-campaign-bst-cup'),
      `location.href should end with the relative cross-page deep link — the Vanilla choice rides along via ?version= (issue #122), got ${page.url()}`
    );
    // the target page rendered cleanly and the CARD is in view
    await page.waitForFunction(() => typeof window.ROGUE !== 'undefined' && (document.querySelector('main')?.textContent || '').trim().length > 0, null, { timeout: SETTLE_TIMEOUT_MS });
    await waitForAnchorInViewport(page, 'rec-campaigns-campaign-bst-cup', 'post-toggle cross-page deep link');
    assert.equal((await page.evaluate(paletteFacts)).open, false, 'a successful Enter closes the palette');
    assert.deepEqual(errors, [], `unexpected console errors after navigation, got: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('pokedex.html: the palette indexes the dex (the lazy-chunk page) — "pikachu" 7 rows; the EX-only "turtwig" drops out on the live Vanilla re-scope', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on pokedex.html: ${errors.join('; ')}`);

    await page.click('#site-search-trigger');
    await waitForOpen(page, 'pokedex.html (trigger open)');
    await typeQuery(page, 'pikachu');
    await waitForCount(page, COUNT(7, 'pikachu'), 'pokedex.html (EX, "pikachu")');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 7, 'data-derived: 7 entries match "pikachu" on the page that loads the lazy dex chunk — the species card + the 4 pika items (Pikanium Z, Pikashunium Z, Light Ball, Alola Artefact — data/items.json) + a quest + a mechanics record (the other 12 pages index the same 6 non-dex entries — 6 rows)');
    assert.equal(f.rows[0].name, 'Pikachu', 'the species card ranks first (the tier-0 title match)');
    assert.equal(f.rows[0].meta, site.pages.pokedex.title, 'row 0 targets the CURRENT page — the pokedex entries exist only here');
    assert.equal(f.rows[0].exBadge, false, 'Pikachu is a shared species — no single-version badge');

    // the EX-only starter: 1 row under EX, wearing the single-version badge
    await typeQuery(page, 'turtwig');
    await waitForCount(page, COUNT(1, 'turtwig'), 'pokedex.html (EX, "turtwig")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows[0].name, 'Turtwig', 'the EX-only starter is the only match');
    assert.ok(f.rows[0].exBadge, 'the EX-only species wears the badge--ex badge');

    // the live re-scope (the palette sits z-ordered BELOW the sticky
    // header, so the toggle stays clickable while open): Turtwig is
    // EX-only → it drops out under Vanilla
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await waitForCount(page, NO_RESULTS('turtwig'), 'pokedex.html (Vanilla, "turtwig" — re-scoped live)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'the palette stays open across the live re-scope');
    assert.equal(f.rows.length, 0, 'the EX-only species is absent under Vanilla');
    assert.deepEqual(errors, [], `unexpected page errors across the palette re-scope: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('pokedex.html: Enter on a SAME-page species entry OPENS THE DETAIL when no selection is open (issue #123) and scrolls to the CARD when one is', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    const inViewport = (id) =>
      page.evaluate((x) => {
        const el = document.getElementById(x);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.top >= -1 && r.top <= window.innerHeight;
      }, id);

    // 1. no selection: the species card is absent from the DOM (the detail
    // panel renders only while a selection exists) → Enter sets the
    // species' deep-link hash and the detail OPENS (issue #123) — no more
    // #dex-overview section fallback
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'pokedex.html (trigger open)');
    await typeQuery(page, 'pikachu');
    await waitForCount(page, COUNT(7, 'pikachu'), 'pokedex.html (same-page Enter, no selection)');
    const urlBefore1 = page.url();
    assert.equal(new URL(urlBefore1).hash, '', 'no selection at load — the URL carries no hash');

    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => window.location.hash === '#rec-pokedex-pikachu' && document.getElementById('rec-pokedex-pikachu') !== null,
      null,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    assert.equal(
      new URL(page.url()).hash,
      '#rec-pokedex-pikachu',
      'same-page Enter on an absent species card sets the deep-link hash instead of the #dex-overview fallback (issue #123)'
    );
    assert.ok(
      await inViewport('rec-pokedex-pikachu'),
      'the detail panel is rendered and in view (pokedex.js re-renders on hashchange and scrolls the panel into view)'
    );
    const detail = await page.evaluate(() => ({
      panel: !!document.querySelector('.dex-species'),
      name: document.querySelector('.dex-species h2')?.textContent.trim() ?? null,
      overviewHidden: document.getElementById('dex-overview')?.hidden === true,
    }));
    assert.equal(detail.panel, true, 'the .dex-species detail panel is open');
    assert.equal(detail.name, 'Pikachu', 'the detail head shows the species name (data/pokedex.json)');
    assert.equal(detail.overviewHidden, true, 'the overview is hidden while the detail is open');
    assert.equal((await page.evaluate(paletteFacts)).open, false, 'the palette closes on Enter');
    assert.equal((await page.evaluate(paletteFacts)).activeElementId, 'site-search-trigger', 'focus returns to the trigger');

    // 2. deep link with a selection open: the detail panel's root carries
    // the card id → Enter scrolls to the CARD itself without a URL change.
    // Part 1 left the deep-link hash set — clear it first so the re-link
    // below is a real hashchange.
    await page.evaluate(() => {
      window.location.hash = '#dex-overview';
    });
    await page.waitForFunction(() => document.querySelector('.dex-species') === null, null, { timeout: SETTLE_TIMEOUT_MS });
    await page.evaluate(() => {
      window.location.hash = '#rec-pokedex-pikachu';
    });
    await page.waitForFunction(() => document.getElementById('rec-pokedex-pikachu') !== null, null, { timeout: SETTLE_TIMEOUT_MS });
    assert.ok(await inViewport('rec-pokedex-pikachu'), 'the deep link renders the detail panel in view');

    await page.keyboard.press('/');
    await waitForOpen(page, 'pokedex.html (second open)');
    await typeQuery(page, 'pikachu');
    await waitForCount(page, COUNT(7, 'pikachu'), 'pokedex.html (same-page Enter, selection open)');
    const urlBefore2 = page.url();
    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    await page.keyboard.press('Enter');
    await page.waitForFunction(
      (id) => {
        const el = document.getElementById(id);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.top >= -1 && r.top <= window.innerHeight;
      },
      'rec-pokedex-pikachu',
      { timeout: SETTLE_TIMEOUT_MS }
    );
    assert.ok(await inViewport('rec-pokedex-pikachu'), 'the CARD is in view after same-page Enter (the card element exists while the selection is open)');
    assert.equal(navigations, 0, 'same-page activation must not navigate (the card is found, no hash navigation)');
    assert.equal(page.url(), urlBefore2, 'same-page activation must not change the URL');
    assert.deepEqual(errors, [], `unexpected page errors across both same-page activations: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('items.html: Enter on a SAME-page item entry re-pages to the CARD without a reload or URL change (issue #172)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'items.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on items.html: ${errors.join('; ')}`);

    // the page loads the first page of the EX stream: 24 berries (the first
    // stream slice — data/items.json, data/site.json items.pageSize 24),
    // so the pager reads "page 1 of 28" (661 EX records / 24)
    assert.equal(
      await page.evaluate(() => (document.querySelector('.items-pager__count')?.textContent || '').trim()),
      'page 1 of 28',
      'the pager reads "page 1 of 28" (661 EX records at 24/page — data/items.json versions ∋ ex, data/site.json items.pageSize)'
    );
    assert.equal(
      await page.evaluate(() => !!document.getElementById('rec-items-mega-ring')),
      false,
      'the mega-ring card (the held section — page 8 of the EX stream, stream index 178) is not on page 1: an absent anchor means "another page", not "hidden"'
    );

    await page.keyboard.press('/');
    await waitForOpen(page, 'items.html ("/" open)');
    // "mega ring": 98 index entries under EX (the mega-ring card first — the
    // tier-0 title match — with the 97 entries that name it in their
    // effect/note text) → the cap shows 30 rows + 68 more; 0 under Vanilla
    // (the card is EX-only)
    await typeQuery(page, 'mega ring');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega ring'), 'items.html (EX, "mega ring")');
    const f0 = await page.evaluate(paletteFacts);
    assert.equal(f0.rows[0].name, 'Mega Ring', 'the tier-0 title match ranks first: the mega-ring card (data/items.json)');
    assert.equal(f0.rows[0].meta, site.pages.items.title, 'the row meta is the Items nav title from data/site.json (the current page — a same-page target)');

    // start at the top so the scroll is measurable; count any navigation
    await page.evaluate(() => window.scrollTo(0, 0));
    const urlBefore = page.url();
    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    await page.keyboard.press('Enter');

    // the card is ABSENT on the current page → search.js's same-page branch
    // calls ROGUE.itemsNavigate('mega-ring') (the ITEMS_ANCHOR case): the
    // in-page query clears, the stream re-pages to the record's page, and
    // the card scrolls into view — no navigation, no URL change
    await waitForAnchorInViewport(page, 'rec-items-mega-ring', 'items same-page Enter');
    assert.equal(
      await page.evaluate(() => (document.querySelector('.items-pager__count')?.textContent || '').trim()),
      'page 8 of 28',
      'the pager re-paged to the mega-ring\'s page (stream index 178 of 661 — page 8 at 24/page; data/items.json + data/site.json items.pageSize)'
    );
    assert.equal(navigations, 0, 'same-page activation must not navigate (no framenavigated event)');
    assert.equal(page.url(), urlBefore, 'same-page activation must not change the URL (no hash added)');
    assert.equal((await page.evaluate(paletteFacts)).open, false, 'the palette closes on Enter');
    assert.equal((await page.evaluate(paletteFacts)).activeElementId, 'site-search-trigger', 'focus returns to the trigger');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('index.html: Enter on an ITEMS entry deep-links to the clean items?version=ex#rec-items-<id> with the card in view (issue #172)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on index.html: ${errors.join('; ')}`);

    await page.click('#site-search-trigger');
    await waitForOpen(page, 'index.html (trigger open)');
    await typeQuery(page, 'mega ring');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega ring'), 'index.html (EX, "mega ring")');
    const f0 = await page.evaluate(paletteFacts);
    assert.equal(f0.rows[0].name, 'Mega Ring', 'row 0 is the tier-0 mega-ring card (data/items.json)');
    assert.equal(f0.rows[0].meta, site.pages.items.title, 'the row meta is the Items nav title — a CROSS-page target from index.html');

    await page.keyboard.press('Enter');

    // row 0 → relative './items' + '?version=ex' (the active version,
    // issue #122) + '#rec-items-mega-ring' (the per-card deep link, #45).
    // REVERSED PIN (issue #175 D-A): the deep link is the CLEAN page path
    await waitForDeepLink(page, /items\?version=ex#rec-items-mega-ring$/, `"items?version=${site.defaultVersion}#rec-items-mega-ring"`, 'index.html (items cross-page Enter)');
    assert.ok(
      page.url().endsWith(`items?version=${site.defaultVersion}#rec-items-mega-ring`),
      `location.href should end with the relative "items?version=${site.defaultVersion}#rec-items-mega-ring" (the clean link form, issue #175 D-A; the active version rides along, issue #122), got ${page.url()}`
    );
    // the items page renders the record's page SYNCHRONOUSLY on load
    // (items.js's load-time hash routing) before the browser's native
    // anchor scroll — the card is in view and the pager shows its page
    await page.waitForFunction(() => typeof window.ROGUE !== 'undefined' && (document.querySelector('main')?.textContent || '').trim().length > 0, null, { timeout: SETTLE_TIMEOUT_MS });
    await waitForAnchorInViewport(page, 'rec-items-mega-ring', 'cross-page Enter to items');
    assert.equal(
      await page.evaluate(() => (document.querySelector('.items-pager__count')?.textContent || '').trim()),
      'page 8 of 28',
      'the items page loaded on the mega-ring\'s stream page (the load-time hash routing re-paged before the first render — page 8 of 28 at 24/page)'
    );
    assert.equal((await page.evaluate(paletteFacts)).open, false, 'a successful Enter closes the palette');
    assert.deepEqual(errors, [], `unexpected console errors after navigation, got: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('quests.html: with focus inside the in-page quest search, "/" does NOT open the palette', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    await page.click('#quest-search');
    await page.keyboard.press('/');

    const f = await page.evaluate(() => ({
      paletteHidden: document.getElementById('search-palette')?.hidden === true,
      questValue: document.getElementById('quest-search').value,
    }));
    assert.equal(f.paletteHidden, true, 'the shortcut is suppressed while a text entry holds focus (search.js isTypingTarget)');
    assert.equal(f.questValue, '/', 'the "/" is typed into the in-page quest search instead (it keeps its own "/")');
  } finally {
    await close();
  }
});

test('quests.html (Vanilla, issue #151): the palette labels other-edition-only matches; the on-page filter stays edition-scoped', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html', version: 'vanilla' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // the issue's own case: "kingambit" under Vanilla — Iron Kaizo's Vanilla
    // reward is Shiny Togepi, the Kingambit wording lives ONLY in the EX
    // reward. Matching stays on the union (issue #50 coverage) but the row
    // is explicitly labeled and its snippet is the EX edition's text
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'quests.html (Vanilla) open');
    await typeQuery(page, 'kingambit');
    await waitForCount(page, COUNT(1, 'kingambit'), 'quests.html (Vanilla, "kingambit")');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 1, 'one row — Iron Kaizo (quests.html loads no pokedex chunk)');
    assert.equal(f.rows[0].name, 'Iron Kaizo', 'the row is Iron Kaizo (data/quests.json IRON_KAIZO)');
    assert.equal(f.rows[0].meta, site.pages.quests.title + ' \u00B7 Match in EX', `the cross-version label (meta: ${JSON.stringify(f.rows[0].meta)})`);
    assert.ok(f.rows[0].snippet.includes('Shiny Kingambit'), `the snippet carries the EX edition's reward text (got: ${JSON.stringify(f.rows[0].snippet)})`);

    // the active direction: "togepi" under Vanilla IS the Vanilla reward —
    // an active-edition match, never labeled, snippet from the vanilla text
    await typeQuery(page, 'togepi');
    await waitForCount(page, COUNT(1, 'togepi'), 'quests.html (Vanilla, "togepi")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 1, 'one row — Iron Kaizo');
    assert.equal(f.rows[0].name, 'Iron Kaizo', 'Iron Kaizo again');
    assert.equal(f.rows[0].meta, site.pages.quests.title, 'active-edition match → no cross-version label');
    assert.ok(f.rows[0].snippet.includes('Shiny Togepi'), `the snippet carries the Vanilla edition's reward text (got: ${JSON.stringify(f.rows[0].snippet)})`);

    // "charizard" under Vanilla — the Charizardite rewards are EX-only
    await typeQuery(page, 'charizard');
    await waitForCount(page, COUNT(1, 'charizard'), 'quests.html (Vanilla, "charizard")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 1, 'one row — Charmander Mastery (no pokedex chunk on this page)');
    assert.equal(f.rows[0].name, 'Charmander Mastery', 'Charmander Mastery (data/quests.json CHARMANDER_MASTERY)');
    assert.equal(f.rows[0].meta, site.pages.quests.title + ' \u00B7 Match in EX', 'the Charizardite rewards are EX-only → labeled');
    assert.ok(f.rows[0].snippet.includes('Charizardite'), `the snippet carries the EX reward wording (got: ${JSON.stringify(f.rows[0].snippet)})`);

    // the on-page filter over the VANILLA cards — the edition-scoped
    // data-search haystacks carry no other-edition wording (issue #151)
    await page.keyboard.press('Escape');
    await waitForClosed(page, 'quests.html (Vanilla) close');
    await page.fill('#quest-search', 'kingambit');
    await page.waitForFunction(() => (document.getElementById('quest-result')?.textContent || '').includes('match'), null, { timeout: SETTLE_TIMEOUT_MS });
    let s = await page.evaluate(() => ({
      line: (document.getElementById('quest-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).length,
    }));
    assert.equal(s.line, `No quests match ${Q_OPEN}kingambit${Q_CLOSE}.`, 'no Vanilla card carries the EX-only reward text → the filter finds none (quests.js applyFilter empty state)');
    assert.equal(s.visible, 0, 'zero cards for "kingambit" under Vanilla');

    await page.fill('#quest-search', 'togepi');
    await page.waitForFunction(() => (document.getElementById('quest-result')?.textContent || '').includes('match'), null, { timeout: SETTLE_TIMEOUT_MS });
    s = await page.evaluate(() => ({
      line: (document.getElementById('quest-result')?.textContent || '').trim(),
      names: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).map((c) => c.querySelector('h3.card__title').textContent.trim()),
    }));
    assert.equal(s.line, `1 quest match ${Q_OPEN}togepi${Q_CLOSE}`, 'the Vanilla reward text matches exactly one Vanilla card');
    assert.deepEqual(s.names, ['Iron Kaizo'], 'that card is Iron Kaizo');

    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('quests.html (EX, issue #151): the mirror direction — Vanilla-only text is labeled "Match in Vanilla"', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html', version: 'ex' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    await page.click('#site-search-trigger');
    await waitForOpen(page, 'quests.html (EX) open');

    // "togepi" under EX — only the Vanilla reward mentions it
    await typeQuery(page, 'togepi');
    await waitForCount(page, COUNT(1, 'togepi'), 'quests.html (EX, "togepi")');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 1, 'one row — Iron Kaizo (no pokedex chunk on this page)');
    assert.equal(f.rows[0].name, 'Iron Kaizo', 'Iron Kaizo (data/quests.json IRON_KAIZO)');
    assert.equal(f.rows[0].meta, site.pages.quests.title + ' \u00B7 Match in Vanilla', `labeled as a Vanilla cross-version match (meta: ${JSON.stringify(f.rows[0].meta)})`);
    assert.ok(f.rows[0].snippet.includes('Shiny Togepi'), 'the snippet is the Vanilla edition\'s reward text');

    // "kingambit" under EX — the EX reward IS the active text → no label
    await typeQuery(page, 'kingambit');
    await waitForCount(page, COUNT(1, 'kingambit'), 'quests.html (EX, "kingambit")');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, 1, 'one row — Iron Kaizo');
    assert.equal(f.rows[0].meta, site.pages.quests.title, 'active-edition match → no cross-version label');
    assert.ok(f.rows[0].snippet.includes('Shiny Kingambit'), 'the snippet is the EX edition\'s reward text');

    // the on-page filter over the EX cards: no EX card carries the
    // Vanilla-only reward text
    await page.keyboard.press('Escape');
    await waitForClosed(page, 'quests.html (EX) close');
    await page.fill('#quest-search', 'togepi');
    await page.waitForFunction(() => (document.getElementById('quest-result')?.textContent || '').includes('match'), null, { timeout: SETTLE_TIMEOUT_MS });
    const s = await page.evaluate(() => ({
      line: (document.getElementById('quest-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).length,
    }));
    assert.equal(s.line, `No quests match ${Q_OPEN}togepi${Q_CLOSE}.`, 'no EX card carries the Vanilla-only reward text (quests.js applyFilter empty state)');
    assert.equal(s.visible, 0, 'zero cards for "togepi" under EX');

    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('the scope footer (issue #152): every page says what the search covers; non-dex pages route species search to the Pokédex', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const scopeFacts = () => {
    const el = document.getElementById('search-palette-scope');
    return { text: (el?.textContent || '').trim(), link: el?.querySelector('a')?.getAttribute('href') ?? null };
  };

  // a non-Pokédex page: the scope sentence + the dex route as a relative
  // link, and the focused-state hint is a "what to type" hint (not the old
  // "Press / to search")
  const a = await openPage({ path: 'index.html' });
  try {
    assert.deepEqual(a.errors, [], `unexpected page errors: ${a.errors.join('; ')}`);
    await a.page.click('#site-search-trigger');
    await waitForOpen(a.page, 'index.html open');
    const f = await a.page.evaluate(paletteFacts);
    assert.equal(f.empty, site.search.hint, `the focused-state empty state is the config "what to type" hint (got: ${JSON.stringify(f.empty)})`);
    const s1 = await a.page.evaluate(scopeFacts);
    assert.ok(s1.text.includes(site.search.scope), `the scope sentence renders (got: ${JSON.stringify(s1.text)})`);
    assert.ok(s1.text.includes(site.search.dexRoute.split('{dex}')[0]), 'the dex-route sentence renders');
    // REVERSED PIN (issue #175 D-A): the scope footer's dex route is a
    // CLEAN relative link — it is an ordinary href like every other
    assert.equal(s1.link, './pokedex', `the {dex} slot must be a relative CLEAN link to the Pokédex page "./pokedex" (issue #175 D-A), got "${s1.link}"`);
  } finally {
    await a.close();
  }

  // the Pokédex page itself: the dex-included sentence, no route link
  const b = await openPage({ path: 'pokedex.html' });
  try {
    assert.deepEqual(b.errors, [], `unexpected page errors: ${b.errors.join('; ')}`);
    await b.page.click('#site-search-trigger');
    await waitForOpen(b.page, 'pokedex.html open');
    const s2 = await b.page.evaluate(scopeFacts);
    assert.ok(s2.text.includes(site.search.scope), 'the scope sentence renders');
    assert.ok(s2.text.includes(site.search.dexIncluded), `the dex-included sentence renders (got: ${JSON.stringify(s2.text)})`);
    assert.equal(s2.link, null, 'no dex-route link on the Pokédex page itself');
  } finally {
    await b.close();
  }
});

test('quests.html (in-page regression): the quest search filters cards, updates the count line and hides empty groups', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'quests.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    const visibleGroups = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.quest-group')].filter((g) => !g.hidden).map((g) => g.getAttribute('data-group'))
      );

    // EX: "mega evolution" matches exactly two cards — the quest itself
    // (its name) and "Post Game?" (its EX reward unlocks the "Mega
    // Evolution" quest, data/quests.json) — the same two quest rows the
    // site-wide palette surfaces (issue #50 parity)
    await page.fill('#quest-search', 'mega evolution');
    await page.waitForFunction(() => (document.getElementById('quest-result')?.textContent || '').includes('match'), null, { timeout: SETTLE_TIMEOUT_MS });
    const q1 = await page.evaluate(() => ({
      line: (document.getElementById('quest-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).length,
      visibleNames: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).map((c) => c.querySelector('h3.card__title').textContent.trim()),
    }));
    assert.equal(q1.line, `2 quests match ${Q_OPEN}mega evolution${Q_CLOSE}`, 'the live count line reads "2 quests match …" (quests.js applyFilter, plural form)');
    assert.equal(q1.visible, 2, 'exactly two cards match under EX (data/quests.json: the "Mega Evolution" name + the "Post Game?" EX reward)');
    assert.deepEqual(q1.visibleNames, ['Post Game?', EX_ONLY_QUEST], 'the matching cards, in group order (starter_quests before default_challenges)');
    assert.deepEqual(await visibleGroups(), ['starter_quests', 'default_challenges'], 'groups with no matches are hidden — only starter_quests + default_challenges stay (6 of the 8 rendered groups hidden)');

    // issue #50 parity: a REWARD word absent from every quest's name +
    // description ("wobbuffet" — The Final Run.'s reward, data/quests.json)
    // matches exactly one card in the on-page filter, the same coverage the
    // site-wide palette indexes (name/description/trigger/requirements/
    // rewards across both variants, flags, display groups)
    await page.fill('#quest-search', 'wobbuffet');
    await page.waitForFunction(() => (document.getElementById('quest-result')?.textContent || '').includes('match'), null, { timeout: SETTLE_TIMEOUT_MS });
    const q1b = await page.evaluate(() => ({
      line: (document.getElementById('quest-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).length,
      visibleNames: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).map((c) => c.querySelector('h3.card__title').textContent.trim()),
    }));
    assert.equal(q1b.line, `1 quest match ${Q_OPEN}wobbuffet${Q_CLOSE}`, 'the reward word "wobbuffet" matches exactly one card (parity with the palette field union)');
    assert.equal(q1b.visible, 1, 'exactly one card matches under EX (data/quests.json: only "The Final Run." names a Wobbuffet — in its reward)');
    assert.deepEqual(q1b.visibleNames, ['The Final Run.'], 'the matching card is "The Final Run." (the word is absent from every name + description)');

    // nonsense: empty state + every group hidden
    await page.fill('#quest-search', NOISE);
    await page.waitForFunction(() => document.querySelectorAll('.quest-group:not([hidden])').length === 0, null, { timeout: SETTLE_TIMEOUT_MS });
    const q2 = await page.evaluate(() => ({
      line: (document.getElementById('quest-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).length,
    }));
    assert.equal(q2.line, `No quests match ${Q_OPEN}${NOISE}${Q_CLOSE}.`, 'the empty state message (quests.js applyFilter)');
    assert.equal(q2.visible, 0, 'no cards for a non-matching query');
    assert.deepEqual(await visibleGroups(), [], 'all 8 rendered groups are hidden for a non-matching query');

    // clearing restores the full log
    await page.fill('#quest-search', '');
    await page.waitForFunction(() => (document.getElementById('quest-result')?.textContent || '').trim() === '232 quests', null, { timeout: SETTLE_TIMEOUT_MS });
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('.quest-card')].filter((c) => !c.hidden).length), 232, 'clearing the query restores all 232 EX cards');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('hub.html (in-page regression): the upgrades search filters the grid with a live count', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'hub.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    await page.fill('#hub-search', 'unique');
    await page.waitForFunction(() => (document.getElementById('hub-result')?.textContent || '').includes('match'), null, { timeout: SETTLE_TIMEOUT_MS });
    const h1 = await page.evaluate(() => ({
      line: (document.getElementById('hub-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.hub-upgrade')].filter((c) => !c.hidden).length,
    }));
    assert.equal(h1.line, `8 of 48 upgrades match ${Q_OPEN}unique${Q_CLOSE}`, 'the live count reads "8 of 48" (data/hub.json: 8 of the 48 upgrades carry "unique" in name/description/area)');
    assert.equal(h1.visible, 8, '8 upgrade cards stay visible');

    await page.fill('#hub-search', NOISE);
    await page.waitForFunction(() => [...document.querySelectorAll('.hub-upgrade:not([hidden])')].length === 0, null, { timeout: SETTLE_TIMEOUT_MS });
    const h2 = await page.evaluate(() => ({
      line: (document.getElementById('hub-result')?.textContent || '').trim(),
      visible: [...document.querySelectorAll('.hub-upgrade')].filter((c) => !c.hidden).length,
    }));
    assert.equal(h2.line, `No upgrades match ${Q_OPEN}${NOISE}${Q_CLOSE}.`, 'the empty state message (hub.js apply)');
    assert.equal(h2.visible, 0, 'no upgrade cards for a non-matching query');

    await page.fill('#hub-search', '');
    await page.waitForFunction(() => (document.getElementById('hub-result')?.textContent || '').trim() === '48 upgrades', null, { timeout: SETTLE_TIMEOUT_MS });
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('routes.html (in-page regression): the region chips change the visible route count', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'routes.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    const routesState = () =>
      page.evaluate(() => ({
        line: (document.getElementById('routes-count')?.textContent || '').trim(),
        visible: [...document.querySelectorAll('.route-card')].filter((c) => !c.closest('.routes-region[hidden]')).length,
        hiddenRegions: [...document.querySelectorAll('.routes-region[hidden]')].map((g) => g.getAttribute('data-region')),
        pressed: [...document.querySelectorAll('.routes-filter__btn[aria-pressed="true"]')].map((b) => b.getAttribute('data-region')),
      }));

    assert.deepEqual(await routesState(), {
      line: '36 routes across all 4 regions',
      visible: 36,
      hiddenRegions: [],
      pressed: ['all'],
    }, 'the initial state: all 36 routes (data/routes.json) under the "all" filter');

    await page.click('.routes-filter__btn[data-region="Hoenn"]');
    await page.waitForFunction(() => (document.getElementById('routes-count')?.textContent || '').trim() === '12 routes in Hoenn', null, { timeout: SETTLE_TIMEOUT_MS });
    assert.deepEqual(await routesState(), {
      line: '12 routes in Hoenn',
      visible: 12,
      hiddenRegions: ['Kanto', 'Johto', 'Sinnoh'],
      pressed: ['Hoenn'],
    }, 'data/routes.json: 12 of the 36 routes are Hoenn; the other 3 region blocks are hidden');

    await page.click('.routes-filter__btn[data-region="all"]');
    await page.waitForFunction(() => (document.getElementById('routes-count')?.textContent || '').trim() === '36 routes across all 4 regions', null, { timeout: SETTLE_TIMEOUT_MS });
    assert.equal((await routesState()).visible, 36, '"All" restores all 36 routes');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('pokedex.html (in-page regression): the dex filter runs on the shared ROGUE.pokedexSearchText haystack (the issue-#50 parity)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    const dexState = () =>
      page.evaluate(() => ({
        line: (document.getElementById('dex-count')?.textContent || '').trim(),
        visible: document.querySelectorAll('.dex-tile').length,
        firstTile: document.querySelector('.dex-tile')?.getAttribute('aria-label') ?? null,
        emptyVisible: document.getElementById('dex-empty')?.hidden === false,
        empty: (document.getElementById('dex-empty')?.textContent || '').trim(),
      }));

    // "thunderbolt" — a MOVE name absent from every species NAME: the
    // on-page filter matches the 255 EX species records with a Thunderbolt
    // learnset (both surfaces share ROGUE.pokedexSearchText — the learnset
    // union made moves searchable); the palette's "thunderbolt" query
    // additionally matches 2 item records (Pikashunium Z, TM 24 —
    // data/items.json). The count line counts ENTRIES (issue #174): those
    // 255 records plus their functional forms — the palette stays
    // record-based, the grid lists entries.
    await page.fill('#dex-search', 'thunderbolt');
    await page.waitForFunction(
      (n) => (document.getElementById('dex-count')?.textContent || '').startsWith(n + ' entries'),
      DEX_TB_ENTRIES,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    const d1 = await dexState();
    assert.equal(d1.line, DEX_COUNT_LINE(DEX_TB_ENTRIES),
      `the count line: the ${DEX_TB_RECORDS.length}-record match paged at the 24-tile page size (data/site.json dex.pageSize; the palette's ${DEX_TB_RECORDS.length + 2}-entry "thunderbolt" match is those same ${DEX_TB_RECORDS.length} species records + 2 item records — Pikashunium Z, TM 24) expanded to its ${DEX_TB_ENTRIES} entries (issue #174)`);
    assert.equal(d1.visible, 24, 'page 1 draws exactly 24 tiles');
    assert.equal(d1.firstTile, 'Rattata', 'first grid tile in dex order: Rattata #19, the first TM-86 learner (data/pokedex.json learnset union)');

    // "pikachu" — the species NAME: exactly one record, and one ENTRY —
    // its only form (Gigantamax) is not functional, so it does not
    // expand into its own entry (issue #174)
    await page.fill('#dex-search', 'pikachu');
    await page.waitForFunction(
      (n) => (document.getElementById('dex-count')?.textContent || '').startsWith(n + ' entries'),
      DEX_PK_ENTRIES,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    const d1b = await dexState();
    assert.equal(d1b.line, DEX_COUNT_LINE(DEX_PK_ENTRIES), 'the name match: exactly the Pikachu record (one entry — no functional forms)');
    assert.equal(d1b.firstTile, 'Pikachu');

    // nonsense: the empty state + no tiles
    await page.fill('#dex-search', NOISE);
    await page.waitForFunction(() => document.getElementById('dex-empty') && !document.getElementById('dex-empty').hidden, null, { timeout: SETTLE_TIMEOUT_MS });
    const d2 = await dexState();
    assert.equal(d2.line, DEX_COUNT_LINE(0), 'no matches for a non-matching query');
    assert.equal(d2.empty, `No entries match ${Q_OPEN}${NOISE}${Q_CLOSE}.`, 'the empty state message (pokedex.js updateBrowse)');
    assert.equal(d2.visible, 0, 'no tiles for a non-matching query');

    // clearing restores the full dex, and the Vanilla re-scope keeps the
    // shared count line
    await page.fill('#dex-search', '');
    await page.waitForFunction(
      (n) => (document.getElementById('dex-count')?.textContent || '').startsWith(n + ' entries'),
      DEX_EX_ENTRIES,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    assert.equal((await dexState()).line, DEX_COUNT_LINE(DEX_EX_ENTRIES),
      `clearing restores the full EX listing: ${DEX_EX_RECORDS.length} records + their functional forms = ${DEX_EX_ENTRIES} entries (data/pokedex.json, issue #174)`);
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      (n) => (document.getElementById('dex-count')?.textContent || '').startsWith(n + ' entries'),
      DEX_VAN_ENTRIES,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    assert.equal((await dexState()).line, DEX_COUNT_LINE(DEX_VAN_ENTRIES),
      `the Vanilla build re-scopes to the ${DEX_VAN_ENTRIES} shared base entries (its forms overlays are all empty — issue #174's 386-entry invariant)`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('360×640: the open/type/navigate/close cycle with no horizontal overflow and zero errors', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html', width: 360, height: 640 });
  try {
    assert.deepEqual(errors, [], `unexpected page errors on index.html (360×640): ${errors.join('; ')}`);

    // open
    await page.click('#site-search-trigger');
    await waitForOpen(page, '360×640 (trigger open)');
    let f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'the palette opens at 360×640');
    assert.equal(f.inputFocused, true, 'the input holds focus');
    await assertNoOverflow(page, '360×640 (palette open, empty query)');

    // type
    await typeQuery(page, 'mega evolution');
    await waitForCount(page, COUNT_OVERFLOW(MAX_RESULTS, 68, 'mega evolution'), '360×640 (typing)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.rows.length, MAX_RESULTS, 'the result is viewport-independent (the index depends on the version, not the viewport size)');
    await assertNoOverflow(page, '360×640 (palette open, 30 rows)');

    // navigate (cross-page Enter — the active version rides along, issue #122).
    // REVERSED PIN (issue #175 D-A): the clean page path. The wait is wrapped
    // so a timeout reports the URL instead of an opaque TimeoutError — the
    // whole point of the pin is the FORM of that URL
    await page.keyboard.press('Enter');
    await waitForDeepLink(page, /quests\?version=ex#rec-quests-MEGA_EVOLUTION$/, `"quests?version=${site.defaultVersion}${EX_ONLY_QUEST_ANCHOR}"`, '360×640 (cross-page Enter)');
    await page.waitForFunction(() => typeof window.ROGUE !== 'undefined' && (document.querySelector('main')?.textContent || '').trim().length > 0, null, { timeout: SETTLE_TIMEOUT_MS });
    await waitForAnchorInViewport(page, 'rec-quests-MEGA_EVOLUTION', '360×640 (cross-page Enter)');
    await assertNoOverflow(page, '360×640 (target page loaded)');

    // close: reopen with "/" and Escape
    await page.keyboard.press('/');
    await waitForOpen(page, '360×640 (reopen)');
    f = await page.evaluate(paletteFacts);
    assert.equal(f.open, true, 'the palette reopens on the target page');
    await assertNoOverflow(page, '360×640 (palette reopened)');
    await page.keyboard.press('Escape');
    await assertClosedOnTrigger(page, '360×640 (Escape close)');
    assert.deepEqual(errors, [], `unexpected console/page errors across the 360×640 cycle, got: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
