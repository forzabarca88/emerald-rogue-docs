/**
 * The Pokédex's FORMS AS FIRST-CLASS ENTRIES (issue #179, re-opened —
 * PR 7). This is the suite for the re-open itself: a functional form is
 * an ENTRY of the dex, so it gets its own reachable detail that describes
 * the FORM, not merely its species.
 *
 * WHAT THE RE-OPEN IS (stated exactly, because the framing matters).
 * There is no wrong NUMBER on the site today. `test/ui/pokedex-forms
 * .test.mjs` used to pin `tile.href === '#rec-pokedex-' + record.id` with a
 * message asserting that a form tile links its species' record and that the
 * hash scheme was deliberately unchanged — so clicking Mega Charizard X
 * opened **Charizard**, whose
 * Type-matchups field is correct **for Charizard**. What was missing is a
 * destination: 271 of the 1296 entries had no reachable detail at all, and
 * therefore no reachable matchup readout. That is a MISSING DESTINATION,
 * not a wrong figure — and the differently-typed surface beneath it
 * (135 forms across 87 records, re-derived at T0) is the size of what this
 * PR creates and gets right on the first render: a LATENT defect, not a
 * live misread.
 *
 * THE KEY SCHEME UNDER TEST (D1/D3 — one key, additive, no data change).
 *   entryKey = record.id                          for a base entry
 *            = ROGUE.formKey(record.id, form.name) for a form
 *   anchor / article id / data-dex-entry / state.selection / the tile,
 *   prev/next and evo-cell hrefs are all that ONE string.
 *   `ROGUE.formKey` normalises: lowercase → every character outside
 *   [a-z0-9] becomes '-' → collapse runs → trim leading/trailing '-'.
 *   Bare `#rec-pokedex-<id>` keeps resolving (back-compat is a HARD
 *   requirement); the scout's `~<index>` scheme never shipped in an href
 *   and gets NO tolerance fallback — it must clear to the overview.
 *
 * ⚠️ HARD RULE (D1): a form key contains `~`, which is a CSS COMBINATOR,
 * so a form anchor is NEVER usable as a CSS selector. Every lookup below
 * is `document.getElementById` / `getAttribute('href')`, never
 * `querySelector('#rec-pokedex-…~…')`.
 *
 * DERIVATION DISCIPLINE (house law, cf. test/ui/pokedex-viz.test.mjs).
 * Every fixture is FOUND in data/pokedex.json by a predicate, never typed
 * in, and every fixture carries a degenerate-choice guard that fails loudly
 * if the data stops offering the property the test assumes. Every expected
 * value is derived at load. The anchors and keys come from the page's OWN
 * shared renderer through test/helpers/rogue-sandbox.mjs, which vm-loads the
 * real `site/js/render.js` — so `ROGUE.recId`, `ROGUE.formKey` and
 * `ROGUE.esc` are the functions the page itself calls, and there is no slug
 * mirror anywhere in this suite (PR 7's "never a mirrored slug" rule: load
 * the real function, never re-implement it).
 *
 * Coverage (the behaviour-matrix rows the EXISTING suites do not already
 * cover — the base tile's field set, the Vanilla no-op, the stat sorts, the
 * search palette, the count line, 360px, the tooltip, the 3D viewer and the
 * detail section strip stay pinned by those untouched suites):
 *   1  a BASE tile opens the base entry and every field is the record's
 *   1b THE BYTE-IDENTITY GUARD — `#dex-species`.outerHTML for FIVE base
 *      deep links against the committed pre-change captures in
 *      test/fixtures/pr7-base-detail/, proven as a CONFINED DIFF: every byte
 *      outside the `.dex-nav` / `.dex-evo` subtrees equals the capture, and
 *      inside them each delta is exactly the D6 (neighbour) or D7
 *      (form-linked evo cell) change, checked against data/pokedex.json.
 *      Whole-article byte identity is IMPOSSIBLE and is NOT claimed: D6 moves
 *      a prev/next slot and D7 re-points a form-named evo cell's href, so the
 *      two accepted deltas and a flat "byte-identical" cannot both be true.
 *      The single strongest acceptance test in the PR — a missing baseline
 *      at the committed fixture directory is a HARD FAILURE, never a skip.
 *   2  a FORM tile links the FORM's own entry and the detail it opens
 *      describes the FORM (name, head chips, sprite, stats)
 *   3  LOAD a form URL directly: the form's detail, overview hidden
 *   4  in-session hops (form tile → PREV → NEXT → NEXT) re-render without a
 *      reload, the URL tracks the entry, the sentinel survives — and PREV/NEXT
 *      are inverses across a form boundary (D6's flat entry list)
 *   5  RELOAD / SHARE a form URL: identical render (the key is pure data)
 *   7  an unknown or stale key — including the never-shipped `~<index>` —
 *      clears to the overview, no blank panel, no throw (the wait compares
 *      the DECODED hash: Chromium percent-encodes the display-name fixture's
 *      space, while all 271 real form keys round-trip exactly)
 *   8  a FORM key under VANILLA clears to the overview (one rule, D2)
 *   9  a form with NO `types` inherits the record's types/stats/desc, and
 *      its matchups equal the base's — a CORRECT inheritance
 *   11 the type filter's form tile carries the FORM key
 *   13 prev/next walks ENTRIES: across a form boundary in both directions
 *   14 form-named evo cells link the form's entry when it has one, else
 *      today's record link
 *   16 the dex's on-page filter finds a form by its own name and the tile
 *      opens the form
 *   19 a mono-type form renders the plain mono readout — the matchTypes
 *      dedupe is intact (never squared)
 *
 * File shape follows test/ui/pokedex-viz.test.mjs and the harness module
 * header: startServer in before() (skipped when Playwright is absent),
 * closeAll + server.close in after(), every test guarded with
 * skipIfNoPlaywright(t).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';
import { loadRogue } from '../helpers/rogue-sandbox.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/* --- the data (data/pokedex.json, data/site.json) -------------------------- */

const dex = JSON.parse(readFileSync(path.join(root, 'data', 'pokedex.json'), 'utf8'));
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));
const records = Array.isArray(dex.records) ? dex.records : [];
if (records.length === 0) throw new Error('data/pokedex.json: no records');
const PAGE_SIZE = Number(site && site.dex ? site.dex.pageSize : NaN);
if (!Number.isFinite(PAGE_SIZE) || PAGE_SIZE <= 0) throw new Error('data/site.json: missing a positive dex.pageSize');
const chart = dex.typeChart;
if (!chart || !Array.isArray(chart.types)) throw new Error('data/pokedex.json: missing typeChart.types');
const STD_TYPES = chart.types.filter((t) => t !== 'Mystery' && t !== 'Stellar');

/* --- the page's OWN shared anchor + key renderer (node:vm over the real
 * source, through the shared test helper) ----------------------------------
 * `ROGUE.recId` is the single source of the `rec-<fileStem>-<id>` scheme and
 * `ROGUE.formKey` of the entry-key slug (render.js's own docblocks). Loading
 * the real ones — never re-typing them — is what keeps this suite honest
 * about the anchor contract. `esc` comes off the SAME sandbox for two
 * reasons: (1b) compares the capture's escaped attribute values against the
 * data's, and the escapable-evo-cell fixture below needs to know exactly
 * which form names `esc` alters — because feeding an ESCAPED name to
 * `formKey` is the dead-link bug this suite must never let back in. */
const { recId, formKey, esc, entryKey } = loadRogue();
assert.equal(recId('pokedex', 'charizard'), 'rec-pokedex-charizard', 'the vm-loaded ROGUE.recId builds the deep-link DOM id');
assert.equal(formKey('charizard', 'Mega Charizard X'), 'charizard~mega-charizard-x', 'the vm-loaded ROGUE.formKey applies D3\u2019s normalisation');
/** The entry's DOM id / anchor — the REAL scheme, for a base OR a form key. */
const idOf = (entryKey) => recId('pokedex', entryKey);
const anchorOf = (entryKey) => '#' + idOf(entryKey);

/* --- the entry-list mirror (buildEntries) — KEYS ONLY ---------------------
 * The page's listing is ENTRIES (pokedex.js buildEntries): each
 * version-scoped record yields its base entry, then one entry per
 * `functional: true` form in `forms[]` order. `functional` is READ from
 * the data, never re-derived here. Vanilla's overlays carry `forms: []`
 * (0 non-empty across all 386 — measured at T0), so Vanilla is
 * base-entries-only and every form expectation below is EX-scoped. */
const fieldOf = (r, version, field) =>
  version === 'vanilla' && r.vanilla && typeof r.vanilla === 'object' && r.vanilla[field] !== undefined ? r.vanilla[field] : r[field];
const recordsOf = (version) => records.filter((r) => Array.isArray(r.versions) && r.versions.includes(version));
const functionalFormsOf = (r) => (Array.isArray(r.forms) ? r.forms : []).filter((f) => f && f.functional === true);
/** The entry's own types, deduped and filtered to the build's standard types. */
const entryTypesOf = (raw, version) => {
  const out = [];
  for (const t of Array.isArray(raw) ? raw : []) {
    if (typeof t === 'string' && !out.includes(t) && STD_TYPES.includes(t)) out.push(t);
  }
  return out;
};
function entryList(version) {
  const out = [];
  for (const record of recordsOf(version)) {
    const baseTypes = fieldOf(record, version, 'types');
    const baseStats = fieldOf(record, version, 'stats');
    out.push({
      key: entryKey(record, null),
      record,
      form: null,
      name: fieldOf(record, version, 'name'),
      types: Array.isArray(baseTypes) ? baseTypes : [],
      stats: baseStats && typeof baseStats === 'object' ? baseStats : {},
    });
    const forms = fieldOf(record, version, 'forms');
    for (const f of Array.isArray(forms) ? forms : []) {
      if (!f || f.functional !== true) continue;
      out.push({
        key: entryKey(record, f),
        record,
        form: f,
        name: typeof f.name === 'string' ? f.name : '',
        types: Array.isArray(f.types) ? f.types : Array.isArray(baseTypes) ? baseTypes : [],
        stats: f.stats && typeof f.stats === 'object' ? f.stats : baseStats && typeof baseStats === 'object' ? baseStats : {},
      });
    }
  }
  return out;
}
const EX_ENTRIES = entryList('ex');
const VANILLA_ENTRIES = entryList('vanilla');
const countLine = (n) => n + ' entries \u00B7 page 1 of ' + Math.max(1, Math.ceil(n / PAGE_SIZE));
const EX_FULL_LINE = countLine(EX_ENTRIES.length);
const VAN_FULL_LINE = countLine(entryList('vanilla').length);
assert.ok(EX_ENTRIES.length > recordsOf('ex').length, 'the EX entry list must hold form entries (the fixture premise of this whole suite)');
assert.equal(entryList('vanilla').length, recordsOf('vanilla').length, 'Vanilla is base-entries-only — every overlay carries forms: []');

/* --- fixtures: FOUND by predicate, each with a degenerate-choice guard ----- */

const sameTypes = (a, b) => {
  const norm = (x) => (Array.isArray(x) ? x.slice() : []).map(String).sort().join('|');
  return norm(a) === norm(b);
};
const firstPage = EX_ENTRIES.slice(0, PAGE_SIZE);
const onFirstPage = (e) => firstPage.includes(e);

/* FORM_FIXTURE — the FIRST functional form (entry order) that (a) carries
 * its OWN types genuinely differing from its record's, (b) has its own
 * stats and sprite, and (c) whose tile AND whose record's base tile both
 * land on page 1 of the default EX view (so (2)/(4)/(11)/(16) click the
 * real tile rather than paging). */
const FORM_FIXTURE = EX_ENTRIES.find(
  (e) =>
    e.form &&
    Array.isArray(e.form.types) &&
    !sameTypes(e.form.types, e.record.types) &&
    e.form.stats &&
    typeof e.form.stats === 'object' &&
    typeof e.form.sprite === 'string' &&
    onFirstPage(e) &&
    firstPage.some((x) => x.record.id === e.record.id && x.form === null)
);
assert.ok(FORM_FIXTURE, 'the form fixture needs a functional form with its own differing types + stats + sprite whose tile and base tile are both on EX page 1');
assert.equal(FORM_FIXTURE.form.functional, true, 'the form fixture is a functional form (the data flag, read not derived)');
assert.ok(
  !sameTypes(FORM_FIXTURE.form.types, FORM_FIXTURE.record.types),
  `the form fixture is genuinely differently-typed: ${FORM_FIXTURE.name} is [${FORM_FIXTURE.form.types.join(', ')}] while its record ${FORM_FIXTURE.record.id} is [${FORM_FIXTURE.record.types.join(', ')}]`
);
assert.ok(FORM_FIXTURE.key.includes('~'), 'the form fixture\u2019s key carries the ~ separator (a form entry is never keyed by its record id)');
assert.notEqual(anchorOf(FORM_FIXTURE.key), anchorOf(FORM_FIXTURE.record.id), 'the form fixture\u2019s anchor differs from its record\u2019s — that difference IS the fix');

/* The form boundary (13): the fixture must sit strictly INSIDE its record's
 * form run, so PREV is that record's base entry and NEXT is another entry
 * of the same record — a form boundary in both directions. */
const FORM_INDEX = EX_ENTRIES.indexOf(FORM_FIXTURE);
const FORM_PREV = EX_ENTRIES[FORM_INDEX - 1];
const FORM_NEXT = EX_ENTRIES[FORM_INDEX + 1];
assert.ok(FORM_PREV && FORM_PREV.form === null && FORM_PREV.record.id === FORM_FIXTURE.record.id,
  `the fixture needs its own record's base entry immediately before it (got ${FORM_PREV ? FORM_PREV.key : 'nothing'})`);
assert.ok(FORM_NEXT && FORM_NEXT.record.id === FORM_FIXTURE.record.id,
  `the fixture needs another entry of the same record immediately after it (got ${FORM_NEXT ? FORM_NEXT.key : 'nothing'})`);
const FORM_BASE = FORM_PREV;

/* (4)'s round trip, re-derived from the entry list: `entries` is FLAT, so from
 * a record's base entry the NEXT entry is the one immediately after it — the
 * form itself. PREV and NEXT are therefore exact inverses across a form
 * boundary, which is the fact (4) now asserts and (13) has always pinned. */
const NEXT_FROM_BASE = EX_ENTRIES[EX_ENTRIES.indexOf(FORM_PREV) + 1];

/* PLAIN_FIXTURE — a functional form with NO `types` at all (name-only; the
 * 21 Minior cores + Alcremie creams), whose record carries types, stats AND
 * a description — the three fields (9) asserts are inherited. */
const PLAIN_FIXTURE = EX_ENTRIES.find(
  (e) =>
    e.form &&
    !Array.isArray(e.form.types) &&
    Array.isArray(e.record.types) &&
    e.record.types.length > 0 &&
    e.record.stats &&
    typeof e.record.stats === 'object' &&
    typeof e.record.description === 'string' &&
    e.record.description.length > 0
);
assert.ok(PLAIN_FIXTURE,
  'the no-types fixture needs a functional form carrying NO types whose record has types + stats + a description (Minior is skipped: its record has no description)');
assert.equal(PLAIN_FIXTURE.form.functional, true, 'the no-types fixture is still a functional form (it differs on stats/abilities, not types)');
assert.equal(PLAIN_FIXTURE.form.types, undefined, 'the no-types fixture genuinely carries no `types` field');

/* MONO_FIXTURE — a functional form with EXACTLY ONE own standard type
 * whose record carries TWO OR MORE (so the readout genuinely narrows: the
 * entry\u2019s own type is read, and a squared defence would be visible). */
const MONO_FIXTURE = EX_ENTRIES.find(
  (e) =>
    e.form &&
    Array.isArray(e.form.types) &&
    e.form.types.length === 1 &&
    STD_TYPES.includes(e.form.types[0]) &&
    entryTypesOf(e.record.types, 'ex').length >= 2
);
assert.ok(MONO_FIXTURE, 'the mono fixture needs a functional form with exactly one own standard type whose record is dual or better');
/* The mono reference: a DIFFERENT record that is mono of the same type —
 * its readout is the plain mono chart column by definition, so equality
 * with the form's readout proves the form is not squared. */
const MONO_REF = recordsOf('ex').find(
  (r) => r.id !== MONO_FIXTURE.record.id &&
    entryTypesOf(r.types, 'ex').length === 1 &&
    entryTypesOf(r.types, 'ex')[0] === MONO_FIXTURE.form.types[0]
);
assert.ok(MONO_REF, `the mono fixture needs a different record that is mono ${MONO_FIXTURE.form.types[0]} to compare the readout against`);

/* --- the evo-cell fixtures (14) -------------------------------------------
 * A form-named evo cell is a `prev`/`evos` node carrying a `form` string
 * (issue #97's data shape). D7 re-points it at the FORM's entry when the
 * active build has that entry, and keeps today's record link otherwise. */
const FUNCTIONAL_ENTRY_KEYS = new Set();
for (const r of records) for (const f of functionalFormsOf(r)) FUNCTIONAL_ENTRY_KEYS.add(formKey(r.id, f.name));
const evoNodesInDomOrder = (evo) => {
  const out = [];
  for (const n of (evo && Array.isArray(evo.evos) ? evo.evos : [])) if (n && n.id) out.push(n);
  if (evo && evo.prev && evo.prev.id) out.push(evo.prev);
  return out;
};
const isFormNamed = (n) => typeof n.form === 'string' && n.form.length > 0;
const resolvable = (n) => FUNCTIONAL_ENTRY_KEYS.has(formKey(n.id, n.form));
/** A cell whose RAW display name `ROGUE.esc` alters — the dead-link class. */
const isEscapable = (n) => esc(n.form) !== n.form;
/** The form-named cells of one detail, in DOM order, with their expected href. */
const expectedEvoCells = (evo) =>
  evoNodesInDomOrder(evo)
    .filter(isFormNamed)
    .map((n) => {
      const key = formKey(n.id, n.form);
      const ok = FUNCTIONAL_ENTRY_KEYS.has(key);
      return {
        name: n.form,
        target: n.id,
        key,
        ok,
        escapes: isEscapable(n),
        href: ok ? anchorOf(key) : anchorOf(n.id),
        absent: false, /* measured unreachable for form-named cells — see the test body */
      };
    });
/* BOUND on runtime, not on correctness: every owning detail in the data is
 * enumerated and counted in the assertion message; this many are opened. */
const EVO_DETAIL_SAMPLE = 3;
const RECORD_EVO_OWNERS = records.filter((r) => evoNodesInDomOrder(r.evo).filter(isFormNamed).some(resolvable));
const FORM_EVO_OWNERS = [];
for (const r of records) for (const f of functionalFormsOf(r)) {
  if (evoNodesInDomOrder(f.evo).filter(isFormNamed).some(resolvable)) FORM_EVO_OWNERS.push({ record: r, form: f });
}
assert.ok(RECORD_EVO_OWNERS.length > 0 && FORM_EVO_OWNERS.length > 0,
  'the evo-cell fixtures need BOTH a record whose evo names a resolvable form AND a functional form carrying its own evo that does');

/* ESCAPE_OWNERS — the ESCAPING regression's own fixture, SELECTED BY
 * PREDICATE and never by position.
 *
 * `evoCellHtml(id, formName)` uses its second argument TWICE: as the display
 * name (escaped there, for the DOM) and as `ROGUE.formKey`'s input. Those two
 * uses disagree for any name `esc` alters — an escaped name normalises to a
 * DIFFERENT slug, and that slug is not an entry key, so the cell would link
 * nothing. Feeding the escaper's output into the key resolver is therefore a
 * silent dead link, and a positional sample of the owners cannot be relied on
 * to contain the one cell that exposes it: the sample is opened first-to-last
 * in dex order while the escapable cell sits wherever the data puts it.
 *
 * So this selects EVERY owning detail that carries at least one escapable,
 * resolvable cell and concats those in. MEASURED over data/pokedex.json in
 * the same session as this edit (node -e over the vm-loaded ROGUE, 271
 * functional-form entry keys): exactly ONE form-named evo cell in the whole
 * dex is escapable — owner record `sirfetchd`, target `farfetchd`, form
 * "Galarian Farfetch'd (Galarian)"; its RAW key is
 * `farfetchd~galarian-farfetch-d-galarian` (an entry) and the escaped feed
 * yields `farfetchd~galarian-farfetch-39-d-galarian` (not one). */
const ESCAPE_OWNERS = RECORD_EVO_OWNERS.filter((r) => evoNodesInDomOrder(r.evo).filter(isFormNamed).some((n) => resolvable(n) && isEscapable(n)));
const ESCAPE_FORM_OWNERS = [];
for (const r of records) for (const f of functionalFormsOf(r)) {
  if (evoNodesInDomOrder(f.evo).filter(isFormNamed).some((n) => resolvable(n) && isEscapable(n))) ESCAPE_FORM_OWNERS.push({ record: r, form: f });
}
assert.ok(ESCAPE_OWNERS.length + ESCAPE_FORM_OWNERS.length > 0,
  'the evo fixtures need a form-named cell whose RAW display name ROGUE.esc alters (the escaping regression\u2019s fixture): ' +
  'data/pokedex.json no longer offers one, so this guard fires loudly rather than letting that coverage evaporate silently — ' +
  'if no form name is ever escapable again, delete ESCAPE_OWNERS and this guard deliberately');
/* The fallback branch: a form-named cell whose target form has NO functional
 * entry must keep today's record link. */
const EVO_FALLBACK = (() => {
  for (const r of records) {
    const cells = evoNodesInDomOrder(r.evo).filter((n) => isFormNamed(n) && !resolvable(n));
    if (cells.length) return { record: r, cells };
  }
  return null;
})();
assert.ok(EVO_FALLBACK, 'the evo fixtures need a form-named cell whose target form has no functional entry (the fallback branch)');

/* --- the byte-identity baseline (1b) — COMMITTED FIXTURES, not a scratch dir
 * `test/fixtures/pr7-base-detail/` holds five frozen `#dex-species`
 * `outerHTML` captures taken from the tree BEFORE this PR landed, plus the
 * sidecar that says which deep link and build each came from. They are
 * committed rather than generated because they CANNOT be regenerated: the
 * pre-change code no longer exists, so a capture taken now would compare the
 * change against itself. `README.md` in that directory records the protocol.
 *
 * A missing baseline at the DEFAULT location is a HARD FAILURE (see (1b)),
 * never a skip: the guard must not be able to degrade into a no-op on a clean
 * checkout or in CI while `npm test` stays green. `PR7_BASELINE_DIR` may
 * still point the comparison at another directory — an explicit override is a
 * deliberate act, and only that path may skip. */
const BASELINE_OVERRIDE = process.env.PR7_BASELINE_DIR || '';
const BASELINE_DIR = BASELINE_OVERRIDE || path.join(root, 'test', 'fixtures', 'pr7-base-detail');
const baselineSidecar = path.join(BASELINE_DIR, 'sidecar.json');
/* BOTH DIRECTIONS OF DRIFT ARE HARD FAILURES, AND EACH NAMES THE FILE.
 * Counting the directory's captures against the sidecar's list only catches
 * ONE direction — the sidecar naming FEWER files than the directory holds.
 * The other direction (the sidecar names a file that is not there) used to be
 * swallowed by `.filter((c) => c.file && existsSync(c.file))`, which let
 * (1b) run against a SUBSET and stay green with zero skips: measured in a
 * mirror with `pikachu.dex-species.html` parked, the ledger read "4 committed
 * pre-change captures, 2 moved" instead of 5 / 3 and the suite still passed —
 * and pikachu is exactly the capture whose only delta is D7's form-named evo
 * cell, i.e. the half of the confined diff that covers the escaping
 * regression. A partial fixture loss must therefore RED, loudly, naming the
 * missing file. */
const BASELINES = (() => {
  if (!existsSync(baselineSidecar)) return [];
  const sidecar = JSON.parse(readFileSync(baselineSidecar, 'utf8'));
  const named = Object.entries(sidecar.captures || {});
  const built = named.map(([name, cap]) => ({
    name,
    file: cap && typeof cap.file === 'string' && cap.file ? path.join(BASELINE_DIR, path.basename(cap.file)) : '',
    hash: cap && cap.hash,
    version: cap && cap.version,
    bytes: cap && cap.bytes,
  }));
  const absent = built.filter((c) => !c.file || !existsSync(c.file));
  if (absent.length) {
    throw new Error(
      `${BASELINE_DIR}: sidecar.json NAMES ${absent.length} of ${built.length} capture(s) that are NOT on disk — ` +
      absent.map((c) => `${c.name} → ${c.file ? path.basename(c.file) : '(its sidecar entry carries no "file")'}`).join(', ') + '. ' +
      'These are FROZEN pre-change snapshots and cannot be regenerated against the current tree, so (1b) would ' +
      'otherwise compare a SUBSET of them and pass green — silently dropping whichever decision that capture was ' +
      'the only proof of. Restore the file(s) from the repo; test/fixtures/pr7-base-detail/README.md documents ' +
      'the format and the capture protocol.'
    );
  }
  if (existsSync(BASELINE_DIR)) {
    const onDisk = new Set(readdirSync(BASELINE_DIR).filter((f) => f.endsWith('.dex-species.html')));
    const namedFiles = new Set(built.map((c) => (c.file ? path.basename(c.file) : '')));
    const unnamed = [...onDisk].filter((f) => !namedFiles.has(f)).sort();
    if (unnamed.length) {
      throw new Error(
        `${BASELINE_DIR}: ${unnamed.length} .dex-species.html capture(s) on disk are NOT named by sidecar.json — ${unnamed.join(', ')}. ` +
        'The sidecar and the files have drifted apart, so (1b) would silently compare fewer captures than the ' +
        'directory holds: name them in sidecar.json or remove the orphan.'
      );
    }
  }
  return built;
})();

const SETTLE_TIMEOUT_MS = 10_000; // bound for the settle waits (a bound, not a sleep)

/* ==========================================================================
 * (1b) — THE CONFINED-DIFF PROOF (the byte-identity guard, made precise)
 *
 * WHAT THE GUARD IS FOR (the PR's highest-sensitivity risk):
 * an accidental drift in `buildEntries` order, `sortList`, or a base entry's
 * field read must break loudly. A whole-article byte comparison against the
 * committed pre-change captures is the strongest possible form of that —
 * EXCEPT that two
 * plan-mandated decisions move bytes INSIDE `#dex-species` on a base detail:
 *
 *   D6 (`dexNavHtml` walks ENTRIES) re-points a prev/next slot, so that slot's
 *      href, title, #NNN label and name all move together;
 *   D7 (form-named evo cells link the FORM) re-points a cell's href and only
 *      its href.
 *
 * So "ONLY visible change: the NEXT slot's neighbour" and "byte-identical"
 * are mutually exclusive, and the first is the true one. This guard does NOT
 * relax to
 * "compare the D4-governed fields" and does NOT merely exclude two subtrees —
 * it proves BOTH halves:
 *
 *   (i)   every byte of the article OUTSIDE the `.dex-nav` / `.dex-evo`
 *         subtrees is IDENTICAL to the capture (the runs between them are
 *         compared whole — the head chips, sprite, stat bars, radar, Details
 *         rows, description, abilities, Forms sub-block, Moves and the section
 *         strip are all in those runs);
 *   (ii)  inside them, every delta is EXACTLY the D6 or D7 change, checked
 *         against `data/pokedex.json`: the new nav neighbour is the entry the
 *         list puts beside this one and its title/name/#NNN are that entry's
 *         own; the new evo-cell href is `formKey` of that cell's own target
 *         form, and nothing but the href moved.
 *
 * Anything else — a stats read, a chip, a sprite, a radar vertex, a bar width,
 * a reordered entry — lands in a run compared at (i) and fails.
 * ========================================================================== */

const NAV_OPEN = '<nav class="dex-nav"';
const EVO_OPEN = '<div class="dex-evo">';
const NAV_CLOSE = '</nav>';
/** End of one governed element, found by its own tag (nav never nests; div is
 *  balanced-counted, because `.dex-evo` holds `.dex-evo__branch` rows and the
 *  Forms sub-block nests its own `.dex-evo` inside `.dex-form__evo`). */
function governedEnd(html, openAt, kind) {
  if (kind === 'nav') {
    const close = html.indexOf(NAV_CLOSE, openAt);
    if (close === -1) throw new Error('unbalanced <nav class="dex-nav"> in the detail HTML');
    if (html.slice(openAt + NAV_OPEN.length, close).indexOf('<nav') !== -1) throw new Error('nested <nav> inside the dex-nav strip');
    return close + NAV_CLOSE.length;
  }
  const re = /<\/?div\b/g;
  re.lastIndex = openAt;
  let depth = 0;
  let m;
  while ((m = re.exec(html))) {
    depth += m[0] === '</div' ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  throw new Error('unbalanced <div class="dex-evo"> in the detail HTML');
}
/**
 * Split a detail's HTML into LITERAL runs (everything between the governed
 * subtrees) and the governed subtrees themselves, in document order.
 * SELF-CHECK: the runs are re-concatenated and must equal the input exactly,
 * so a scanner bug fails the test instead of silently carving a region out of
 * the comparison — the failure mode a masked diff is famous for.
 */
function governedRuns(html) {
  const runs = [];
  let cursor = 0;
  for (;;) {
    const navAt = html.indexOf(NAV_OPEN, cursor);
    const evoAt = html.indexOf(EVO_OPEN, cursor);
    if (navAt === -1 && evoAt === -1) break;
    const at = navAt !== -1 && (evoAt === -1 || navAt <= evoAt) ? navAt : evoAt;
    const kind = at === navAt ? 'nav' : 'evo';
    const end = governedEnd(html, at, kind);
    if (at > cursor) runs.push({ kind: 'literal', text: html.slice(cursor, at) });
    runs.push({ kind, text: html.slice(at, end) });
    cursor = end;
  }
  if (cursor < html.length) runs.push({ kind: 'literal', text: html.slice(cursor) });
  assert.equal(runs.map((r) => r.text).join(''), html, 'the governed-subtree scanner must reconstruct its input exactly');
  return runs;
}
/** One `.dex-nav` slot's four identity fields (or its empty end slot). */
function navSlot(nav, dir) {
  const at = nav.indexOf('dex-nav__link--' + dir);
  if (at !== -1) {
    const open = nav.lastIndexOf('<a ', at);
    const tag = nav.slice(open, nav.indexOf('>', at));
    const rest = nav.slice(at);
    return {
      href: (/href="([^"]*)"/.exec(tag) || [])[1],
      title: (/title="([^"]*)"/.exec(tag) || [])[1],
      label: (/<span class="dex-nav__label">([^<]*)<\/span>/.exec(rest) || [])[1],
      name: (/<span class="dex-nav__name">([^<]*)<\/span>/.exec(rest) || [])[1],
    };
  }
  return nav.indexOf('dex-nav__end') !== -1 ? { end: true } : null;
}
/** Every evo cell of one `.dex-evo` subtree, in DOM order: a link's href + the
 *  cell's escaped display name, or an absent span's name. */
const EVO_CELL_RE = new RegExp(
  '<a class="dex-evo__cell dex-evo__link" href="([^"]*)"><span class="dex-evo__name">([^<]*)</span></a>' +
    '|<span class="dex-evo__cell dex-evo__cell--absent"><span class="dex-evo__name">([^<]*)</span></span>',
  'g'
);
function evoCells(evoHtml) {
  const re = new RegExp(EVO_CELL_RE.source, 'g');
  const out = [];
  let m;
  while ((m = re.exec(evoHtml))) out.push(m[1] === undefined ? { href: null, name: m[3] } : { href: m[1], name: m[2] });
  return out;
}
/** A BOUNDED window around the first difference between two strings — a
 *  15-50KB run pasted into an assertion message is unreadable, and the reader
 *  needs to see WHERE the two diverged, not all of it. */
function firstDiffWindow(before, after) {
  let i = 0;
  while (i < Math.min(before.length, after.length) && before[i] === after[i]) i += 1;
  const win = (s) => s.slice(Math.max(0, i - 60), i + 60);
  return (
    `first difference at char ${i} of ${Math.max(before.length, after.length)}\n` +
    `    before: …${win(before)}…\n    after : …${win(after)}…`
  );
}
const ANCHOR_PREFIX = '#' + recId('pokedex', '');
/** The entry key an anchor carries, or null when it is not a pokedex anchor. */
const keyOfAnchor = (href) => (typeof href === 'string' && href.startsWith(ANCHOR_PREFIX) ? href.slice(ANCHOR_PREFIX.length) : null);
/** The RECORD part of an entry key (everything before the `~`), or null. */
const targetRecordOf = (href) => { const k = keyOfAnchor(href); return k === null ? null : k.split('~')[0]; };
/** The entry list of one build, for the D6 neighbour derivation. */
const LIST_OF = { ex: EX_ENTRIES, vanilla: VANILLA_ENTRIES };

let server;
before(async () => {
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/* --- shared page helpers (every callback is SELF-CONTAINED) --------------- */

/** Wait for the browse count line — the page's own "rendered" signal. */
const waitCountLine = (page, line) =>
  page.waitForFunction(
    (l) => (document.getElementById('dex-count')?.textContent || '').trim() === l,
    line,
    { timeout: SETTLE_TIMEOUT_MS }
  );

/**
 * Wait until `#dex-species` has reached a FIXED POINT: its outerHTML is
 * identical across four consecutive polls 300ms apart and at least 2s have
 * passed since the article first appeared. mountViewer() appends a
 * <canvas> asynchronously, so a raw capture could otherwise be
 * timing-dependent — this is a MEASURED settle, not a sleep. (Measured at
 * T0: the outerHTML was already byte-stable within 300ms of the article
 * appearing, over a 4.8s window.)
 */
async function settleDetail(page) {
  await page.waitForSelector('#dex-species article.dex-species', { timeout: SETTLE_TIMEOUT_MS });
  await page.waitForFunction(
    () => {
      const el = document.getElementById('dex-species');
      if (!el) return false;
      const html = el.outerHTML;
      const w = (window.__settle = window.__settle || { last: null, same: 0, t0: performance.now() });
      if (html === w.last) w.same += 1;
      else { w.last = html; w.same = 0; }
      return w.same >= 3 && performance.now() - w.t0 >= 2000;
    },
    null,
    { timeout: 20_000, polling: 300 }
  );
  return page.evaluate(() => document.getElementById('dex-species').outerHTML);
}

/** Deep-link an entry key and wait for its article. A form key contains
 *  `~`, so the lookup is getElementById — NEVER a CSS selector (D1). */
async function openEntry(page, key) {
  await page.evaluate((h) => { window.location.hash = h; }, anchorOf(key));
  await awaitEntry(page, key, 'opening the entry by key');
}

/** Wait for an entry's own article to exist, FAILING WITH THE DESTINATION
 *  NAMED. A bare `waitForFunction` timeout reads only "Timeout 10000ms
 *  exceeded" — it does not say WHAT never arrived, so the reader cannot tell
 *  a missing destination from a slow page. Evidence discipline: this message
 *  states the missing destination and the fact behind it. */
async function awaitEntry(page, key, why) {
  const id = idOf(key);
  try {
    await page.waitForFunction((el) => document.getElementById(el) !== null, id, { timeout: SETTLE_TIMEOUT_MS });
  } catch (err) {
    throw new Error(
      `NO DESTINATION EXISTS FOR "${anchorOf(key)}" (article #${id}) while ${why}: no element with that id is ever ` +
        'created, so the hash resolves to nothing and the reader stays on the overview. Today the only pokedex ' +
        'destinations are `#rec-pokedex-<recordId>` (records) and the page\u2019s own `~<forms[] index>` grid key, so a ' +
        'form\u2019s D3 key has no landing article at all (issue #179).',
      { cause: err }
    );
  }
}

/** The end-result facts of the open detail (all DOM-visible, no internals). */
const DETAIL_FACTS = () => {
  const article = document.querySelector('#dex-species article.dex-species');
  const text = (sel) => { const el = document.querySelector(sel); return el ? el.textContent.trim() : null; };
  const chips = [...document.querySelectorAll('#dex-species .dex-species__types .chip')].map((x) => x.textContent.trim());
  const stats = [...document.querySelectorAll('#dex-species .dex-stat')].map((x) => ({
    label: (x.querySelector('.dex-stat__label')?.textContent || '').trim(),
    value: (x.querySelector('.dex-stat__value')?.textContent || '').trim(),
  }));
  const nav = (dir) => {
    const a = document.querySelector('#dex-species .dex-nav__link--' + dir);
    return a ? { href: a.getAttribute('href'), name: (a.querySelector('.dex-nav__name')?.textContent || '').trim() } : null;
  };
  const cells = [...document.querySelectorAll('#dex-species #dex-f-evos .dex-evo__cell')].map((x) => ({
    name: (x.querySelector('.dex-evo__name')?.textContent || '').trim(),
    href: x.getAttribute('href'),
    absent: x.classList.contains('dex-evo__cell--absent'),
  }));
  return {
    articleId: article ? article.id : null,
    name: text('#dex-species .dex-species__id h2'),
    chips,
    stats,
    sprite: document.querySelector('#dex-species .dex-species__sprite')?.getAttribute('src') ?? null,
    spriteAlt: document.querySelector('#dex-species .dex-species__sprite')?.getAttribute('alt') ?? null,
    desc: text('#dex-species .dex-desc'),
    matchups: text('#dex-species #dex-f-matchups'),
    detailStrip: [...document.querySelectorAll('#dex-species .section-nav .chip')].map((x) => x.textContent.trim()),
    prev: nav('prev'),
    next: nav('next'),
    hash: window.location.hash,
    overviewHidden: document.getElementById('dex-overview')?.hidden === true,
    detailCount: document.querySelectorAll('#dex-species article.dex-species').length,
    evoCells: cells,
    navEnds: document.querySelectorAll('#dex-species .dex-nav .dex-nav__end').length,
  };
};
const detailFacts = (page) => page.evaluate(DETAIL_FACTS);

/** A stat row's value by label (the BST row is the 7th, labelled BST). */
const statValue = (facts, label) => (facts.stats.find((s) => s.label === label) || {}).value;

/* --- the suite ------------------------------------------------------------ */

test('(1) a BASE tile opens the base entry, every field read off the record', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ACT — click the record's own tile (on page 1 by the fixture guard)
    await page.evaluate((id) => {
      const a = document.querySelector('#dex-grid a.dex-tile[href="#' + id + '"]');
      if (a) a.click();
    }, idOf(FORM_BASE.key));
    await awaitEntry(page, FORM_BASE.key, 'opening the BASE tile');
    // ASSERT — the end result: the base entry's detail, the record's fields
    const facts = await detailFacts(page);
    assert.equal(facts.hash, anchorOf(FORM_BASE.key), 'the base tile\u2019s hash is the base entry\u2019s anchor');
    assert.equal(facts.articleId, idOf(FORM_BASE.key), 'the article carries the base entry\u2019s id');
    assert.equal(facts.detailCount, 1, 'exactly one detail is rendered');
    assert.equal(facts.overviewHidden, true, 'the overview hides while a detail is open');
    assert.equal(facts.name, FORM_BASE.name, `the head names the species (data/pokedex.json ${FORM_BASE.record.id})`);
    assert.deepEqual(facts.chips, FORM_BASE.record.types, 'the head chips are the record\u2019s types');
    assert.equal(statValue(facts, 'BST'), String(FORM_BASE.record.stats.total), 'the BST row is the record\u2019s own total');
    assert.equal(facts.sprite, './assets/pokemon/' + FORM_BASE.record.id + (FORM_BASE.record.spriteEx ? '-ex' : '') + '.png', 'the sprite is the record\u2019s');
    assert.equal(facts.spriteAlt, FORM_BASE.name, 'the sprite alt names the species');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(1b) BASE DETAIL: every byte outside the D6/D7 subtrees equals the pre-change capture, and inside them each delta is exactly D6 or D7', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  if (!BASELINES.length) {
    /* The DEFAULT baseline is COMMITTED, so an empty one here means a broken
     * checkout, not an optional extra — failing hard is the whole point. Only
     * an explicit PR7_BASELINE_DIR override, which a maintainer set
     * deliberately, may stand down. */
    if (BASELINE_OVERRIDE) {
      t.skip(`PR7_BASELINE_DIR="${BASELINE_OVERRIDE}" holds no usable baseline (no sidecar.json, or no ` +
        '.dex-species.html capture it names): the confined-diff guard did NOT run. Point it at a directory ' +
        'holding a sidecar.json plus the captures it names — test/fixtures/pr7-base-detail/README.md ' +
        'documents the format and the capture protocol.');
      return;
    }
    assert.fail(
      `THE BYTE-IDENTITY GUARD DID NOT RUN, AND CANNOT: no baseline at the committed fixture directory ` +
      `${BASELINE_DIR} (expected a sidecar.json naming at least one .dex-species.html). ` +
      'These are FROZEN pre-change snapshots committed to the repo precisely so this check can never ' +
      'silently degrade into a skip on a clean checkout or in CI while the suite stays green — and they ' +
      'cannot be regenerated against the current tree, because the pre-change code no longer exists. ' +
      'Restore the directory from the repo; test/fixtures/pr7-base-detail/README.md documents its format ' +
      'and its capture protocol. To compare against a DIFFERENT set of captures, set PR7_BASELINE_DIR — ' +
      'that override is the only path allowed to skip.'
    );
  }
  const moved = [];
  for (const cap of BASELINES) {
    const captured = readFileSync(cap.file, 'utf8');
    const { page, errors, close } = await openPage({
      path: 'pokedex.html' + cap.hash,
      version: cap.version === 'vanilla' ? 'vanilla' : undefined,
      width: 1280,
      height: 800,
    });
    try {
      const rendered = await settleDetail(page);
      const mine = governedRuns(rendered);
      const theirs = governedRuns(captured);

      /* (i) — the two documents must present the SAME governed subtrees in the
       * same order, or the run-for-run comparison below is meaningless. */
      assert.deepEqual(
        mine.map((r) => r.kind),
        theirs.map((r) => r.kind),
        `${cap.hash} (${cap.name}): the D6/D7-governed subtrees must be the same count and kind as the capture's, ` +
        `so a subtree appearing or vanishing on a BASE detail is a failure, not a permitted delta`
      );

      for (let i = 0; i < mine.length; i++) {
        const a = mine[i];
        const b = theirs[i];
        /* (i) EVERYTHING outside the two subtrees, byte for byte. */
        if (a.kind === 'literal') {
          assert.equal(
            a.text,
            b.text,
            `${cap.hash} (${cap.name}): run ${i} of ${mine.length} is a LITERAL run — OUTSIDE .dex-nav / .dex-evo — and it ` +
            `DRIFTED. Every byte of a base detail outside those two subtrees must equal the committed pre-change ` +
            `capture; this is where a ` +
            `buildEntries field read, a stat bar, a head chip, the radar, the sprite or the Forms sub-block would show up.\n  ` +
            firstDiffWindow(b.text, a.text)
          );
          continue;
        }
        if (a.text === b.text) continue;
        moved.push({ cap, run: i, kind: a.kind });

        if (a.kind === 'nav') {
          /* ---- D6: the neighbour changed. Assert it changed TO the entry the
           * list puts beside this one, and that all four of its identity
           * fields are that entry's own. */
          const list = LIST_OF[cap.version === 'vanilla' ? 'vanilla' : 'ex'];
          const myKey = keyOfAnchor(cap.hash);
          const idx = list.findIndex((e) => e.key === myKey);
          assert.ok(idx !== -1, `${cap.hash}: the capture's own key (${myKey}) must be an entry of the ${cap.version} build`);
          for (const dir of ['prev', 'next']) {
            const before = navSlot(b.text, dir);
            const after = navSlot(a.text, dir);
            assert.notEqual(after, null, `${cap.hash}: the ${dir} slot must exist after D6`);
            if (JSON.stringify(before) === JSON.stringify(after)) continue;
            const want = dir === 'prev' ? list[idx - 1] : list[idx + 1];
            assert.ok(
              (want && !want.end) ? !before.end : Boolean(before && before.end),
              `${cap.hash}: the ${dir} slot must not change KIND under D6 (a link may not become an empty end slot and back)`
            );
            assert.ok(
              want,
              `${cap.hash}: D6 moved the ${dir} slot, but ${myKey} is at the ${dir === 'prev' ? 'start' : 'end'} of the ` +
              `${cap.version} entry list, so there is no ${dir} neighbour to move to`
            );
            const wantName = want.form ? want.form.name : want.record.name;
            assert.equal(after.href, anchorOf(want.key),
              `${cap.hash}: D6 — the ${dir} slot must point at the ${dir === 'prev' ? 'previous' : 'next'} ENTRY of the ` +
              `${cap.version} list (${want.key} — ${wantName}), not ${before.href}`);
            assert.equal(after.title, esc(wantName), `${cap.hash}: D6 — the ${dir} slot's title is that entry's display name`);
            assert.equal(after.name, esc(wantName), `${cap.hash}: D6 — the ${dir} slot's name span is that entry's display name`);
            assert.ok(
              after.label.includes('#' + want.record.dexNum),
              `${cap.hash}: D6 — the ${dir} slot's #NNN is that entry's dexNum (#${want.record.dexNum}), got "${after.label}"`
            );
            /* the slot's own markup — its attribute set, the arrow, the
             * &nbsp; pair, the label wording — is NOT D6's to change (the href
             * is asserted separately against the derived neighbour) */
            const shape = (s) => (s.end ? 'end' : s.label.replace(/#[0-9]+/, '#N') + '|' + Object.keys(s).sort().join(','));
            assert.equal(shape(after), shape(before),
              `${cap.hash}: D6 may change a nav slot's neighbour, never its SHAPE — "${shape(before)}" became "${shape(after)}"`);
          }
          continue;
        }

        /* ---- D7: a form-named cell's href re-points at the FORM. Nothing else
         * in the subtree — not the cell markup, not the names, not the method
         * captions — may move. */
        assert.equal(
          a.text.replace(/ href="[^"]*"/g, ''),
          b.text.replace(/ href="[^"]*"/g, ''),
          `${cap.hash} (${cap.name}): D7 may change an evo cell's href and NOTHING else — every other byte of the ` +
          `.dex-evo subtree must equal the capture.\n  ` +
          firstDiffWindow(b.text.replace(/ href="[^"]*"/g, ''), a.text.replace(/ href="[^"]*"/g, ''))
        );
        const cellsA = evoCells(a.text);
        const cellsB = evoCells(b.text);
        assert.equal(cellsA.length, cellsB.length, `${cap.hash}: D7 must not add or drop an evo cell`);
        for (let k = 0; k < cellsA.length; k++) {
          if (cellsA[k].href === cellsB[k].href) continue;
          const targetId = keyOfAnchor(cellsB[k].href);
          assert.ok(targetId, `${cap.hash}: evo cell ${k} must link a pokedex record in the capture (got ${cellsB[k].href})`);
          const record = records.find((r) => r.id === targetId);
          assert.ok(record, `${cap.hash}: evo cell ${k} names record ${targetId}, which is not in data/pokedex.json`);
          const form = (record.forms || []).find((f) => f && esc(f.name) === cellsA[k].name);
          assert.ok(
            form && form.functional === true,
            `${cap.hash}: evo cell ${k} re-pointed at "${cellsA[k].name}", but that is not a functional form of ${targetId} — ` +
            'D7 only links a form the active build carries as an ENTRY'
          );
          assert.equal(
            cellsA[k].href,
            anchorOf(formKey(targetId, form.name)),
            `${cap.hash}: D7 — the "${cellsA[k].name}" cell must link ${targetId}'s own entry ` +
            `${anchorOf(formKey(targetId, form.name))}, got ${cellsA[k].href}`
          );
        }
      }
    } finally {
      assert.deepEqual(errors, [], `unexpected page errors on ${cap.hash}: ${errors.join('; ')}`);
      await close();
    }
  }
  /* The movement ledger, emitted as test evidence: which of the captures move,
   * and under which decision. A capture that does not move is byte-identical
   * outside D6/D7 by construction (the literal runs above); a capture that does
   * move has already had every delta attributed to D6 or D7 by the assertions. */
  t.diagnostic(
    'Baseline movement ledger — ' + BASELINES.length + ' committed pre-change captures, ' +
    new Set(moved.map((m) => m.cap.name)).size + ' moved:\n' +
    BASELINES.map((c) => {
      const ms = moved.filter((m) => m.cap.name === c.name);
      return '  ' + c.name.padEnd(18) + (ms.length ? ms.map((m) => m.kind.toUpperCase() + ' (run ' + m.run + ')').join(', ') : 'no D6/D7 delta');
    }).join('\n')
  );
});

test('(2) a FORM tile links the FORM\u2019s OWN entry, and the detail it opens describes the FORM', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ARRANGE — read the fixture tile's own destination
    const tile = await page.evaluate((key) => {
      const a = [...document.querySelectorAll('#dex-grid a.dex-tile')].find((x) => x.getAttribute('data-dex-entry') === key);
      return a ? { href: a.getAttribute('href'), label: (a.querySelector('.dex-tile__form')?.textContent || '').trim() } : null;
    }, FORM_FIXTURE.key);
    assert.ok(tile, `page 1 renders the ${FORM_FIXTURE.name} tile (data-dex-entry="${FORM_FIXTURE.key}")`);
    // ASSERT — THE REGRESSION: the tile must open the FORM, not its species.
    assert.equal(
      tile.href,
      anchorOf(FORM_FIXTURE.key),
      `NO PAGE DESCRIBES ${FORM_FIXTURE.name}: the ${FORM_FIXTURE.name} tile must link the form's own entry ${anchorOf(FORM_FIXTURE.key)}, ` +
      `not its species ${anchorOf(FORM_FIXTURE.record.id)} — today clicking it opens ${FORM_BASE.name}, whose Type-matchups field is ` +
      `[${FORM_BASE.record.types.join(', ')}] while the form is [${FORM_FIXTURE.form.types.join(', ')}] (issue #179: a missing destination)`
    );
    // ACT — click through to the form
    await page.click(`#dex-grid a.dex-tile[data-dex-entry="${FORM_FIXTURE.key}"]`);
    await awaitEntry(page, FORM_FIXTURE.key, 'clicking through to the form');
    const facts = await detailFacts(page);
    // ASSERT — the detail describes the FORM
    assert.equal(facts.articleId, idOf(FORM_FIXTURE.key), 'the article carries the FORM entry\u2019s id');
    assert.equal(facts.name, FORM_FIXTURE.name, `the head names the FORM (${FORM_FIXTURE.name}), not its species`);
    assert.deepEqual(facts.chips, FORM_FIXTURE.form.types, `the head chips are the FORM's own types [${FORM_FIXTURE.form.types.join(', ')}]`);
    assert.equal(facts.sprite, './assets/pokemon/' + FORM_FIXTURE.form.sprite + '.png', 'the sprite is the form\u2019s own art');
    assert.equal(statValue(facts, 'BST'), String(FORM_FIXTURE.form.stats.total), `the BST row is the FORM's own total (${FORM_FIXTURE.form.stats.total}), not its record's (${FORM_FIXTURE.record.stats.total})`);
    assert.equal(statValue(facts, 'HP'), String(FORM_FIXTURE.form.stats.hp), 'the HP bar is the form\u2019s own');
    assert.ok(facts.desc && facts.desc.length > 0, 'the form carries its own Pok\u00e9dex text');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(3) LOADING a form URL renders the form\u2019s detail with the overview hidden', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' + anchorOf(FORM_FIXTURE.key) });
  try {
    await awaitEntry(page, FORM_FIXTURE.key, 'LOADING the form URL cold');
    const facts = await detailFacts(page);
    assert.equal(
      facts.articleId,
      idOf(FORM_FIXTURE.key),
      `the deep link ${anchorOf(FORM_FIXTURE.key)} must resolve to ${FORM_FIXTURE.name}'s own article — today no element with that id exists, ` +
      'so the hash is silently discarded and the reader lands on the overview (issue #179: there is no Mega-form destination at all)'
    );
    assert.equal(facts.overviewHidden, true, 'the overview hides while a detail is open');
    assert.equal(facts.detailCount, 1, 'exactly one detail renders');
    assert.equal(facts.name, FORM_FIXTURE.name, 'the head names the form');
    assert.deepEqual(facts.chips, FORM_FIXTURE.form.types, 'the head chips are the form\u2019s own types');
    assert.equal(statValue(facts, 'BST'), String(FORM_FIXTURE.form.stats.total), 'the stats are the form\u2019s own');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(4) in-session hops: form tile \u2192 PREV \u2192 NEXT \u2192 NEXT re-render without a reload and the URL tracks the entry', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ACT — the form tile
    await page.click(`#dex-grid a.dex-tile[data-dex-entry="${FORM_FIXTURE.key}"]`);
    await awaitEntry(page, FORM_FIXTURE.key, 'clicking the form tile in the grid');
    await page.evaluate(() => { window.__formDetail = true; }); // the no-reload sentinel
    let facts = await detailFacts(page);
    assert.equal(facts.hash, anchorOf(FORM_FIXTURE.key), 'the URL tracks the form entry after the tile click');
    // ACT — PREV walks to the previous ENTRY (the record\u2019s base entry)
    await page.click('#dex-species .dex-nav__link--prev');
    await awaitEntry(page, FORM_PREV.key, 'hopping to PREV');
    facts = await detailFacts(page);
    assert.equal(facts.hash, anchorOf(FORM_PREV.key), `PREV walks to the previous entry (${FORM_PREV.key})`);
    assert.equal(facts.name, FORM_PREV.name, `PREV renders that entry (${FORM_PREV.name})`);
    // ACT — NEXT walks forward again, into the record\u2019s next form
    await page.click('#dex-species .dex-nav__link--next');
    await awaitEntry(page, NEXT_FROM_BASE.key, 'hopping NEXT from the base entry');
    facts = await detailFacts(page);
    assert.equal(facts.hash, anchorOf(NEXT_FROM_BASE.key), `from ${FORM_PREV.name} NEXT walks to the next entry (${NEXT_FROM_BASE.key}) — PREV and NEXT are inverses across a form boundary`);
    assert.equal(facts.name, NEXT_FROM_BASE.name, `NEXT renders that entry (${NEXT_FROM_BASE.name})`);
    // ACT — and one more hop keeps walking forward, on to the record's next entry
    await page.click('#dex-species .dex-nav__link--next');
    await awaitEntry(page, FORM_NEXT.key, 'hopping NEXT again');
    facts = await detailFacts(page);
    assert.equal(facts.hash, anchorOf(FORM_NEXT.key), `a second NEXT walks on to the next entry (${FORM_NEXT.key})`);
    assert.equal(facts.name, FORM_NEXT.name, `NEXT renders that entry (${FORM_NEXT.name})`);
    assert.equal(await page.evaluate(() => window.__formDetail === true), true, 'the sentinel survived every hop — hash changes, never a page load');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(5) RELOADING / SHARING a form URL renders it identically (the key is pure data)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' + anchorOf(FORM_FIXTURE.key) });
  try {
    await awaitEntry(page, FORM_FIXTURE.key, 'LOADING the shared form URL');
    const before = await settleDetail(page);
    // ACT — a full reload of the SAME url (what pasting the link does)
    await page.reload({ waitUntil: 'domcontentloaded' });
    await awaitEntry(page, FORM_FIXTURE.key, 'RELOADING the shared form URL');
    const after = await settleDetail(page);
    // ASSERT — a shared form link is reproducible: no session state
    assert.equal(after, before, `reloading ${anchorOf(FORM_FIXTURE.key)} re-renders the form detail byte-identically`);
    assert.ok(after.includes('>' + FORM_FIXTURE.name + '<'), `the reloaded HTML names ${FORM_FIXTURE.name}`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(7) an unknown or stale key — including the never-shipped ~<index> — clears to the overview', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    const stale = [
      anchorOf(FORM_FIXTURE.record.id + '~0'), // the scout\u2019s index scheme — never shipped in an href, no fallback
      anchorOf(FORM_FIXTURE.record.id + '~no-such-form'),
      anchorOf('not-a-species'),
      anchorOf(FORM_FIXTURE.record.id + '~' + FORM_FIXTURE.form.name), // the un-normalised name is NOT a key
    ];
    for (const hash of stale) {
      await page.evaluate((h) => { window.location.hash = h; }, hash);
      /* Wait for the URL to BE the key we set. Chromium percent-encodes the
       * fragment, so `location.hash` is the ENCODED form of what was assigned —
       * measured in this browser: `#rec-pokedex-charizard~Mega Charizard X`
       * comes back as `#rec-pokedex-charizard~Mega%20Charizard%20X`, so a raw
       * string comparison can never hold for the display-name key below.
       * Decoding is a no-op for every real key: D3's slug is [a-z0-9-] and `~`
       * is unreserved in a fragment, and all 271 functional form keys were
       * measured to round-trip `location.hash` EXACTLY (0 mismatches) — so this
       * wait is exactly as strict for them and satisfiable for the artefact. */
      await page.waitForFunction(
        (h) => {
          try { return decodeURIComponent(window.location.hash) === h; } catch (e) { return false; }
        },
        hash,
        { timeout: SETTLE_TIMEOUT_MS }
      );
      const facts = await page.evaluate(() => ({
        details: document.querySelectorAll('#dex-species article.dex-species').length,
        overviewHidden: document.getElementById('dex-overview')?.hidden === true,
        grid: document.querySelectorAll('#dex-grid .dex-tile').length,
      }));
      assert.equal(facts.details, 0, `${hash} resolves to no entry — it must render no detail panel, never a blank one`);
      assert.equal(facts.overviewHidden, false, `${hash} clears back to the visible overview`);
      assert.ok(facts.grid > 0, `${hash} leaves the grid rendered`);
    }
    assert.deepEqual(errors, [], `an unresolvable key must not throw: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(8) a FORM key under VANILLA clears to the overview — one rule, no fallback', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' + anchorOf(FORM_FIXTURE.key), version: 'vanilla' });
  try {
    await waitCountLine(page, VAN_FULL_LINE);
    const facts = await page.evaluate(() => ({
      details: document.querySelectorAll('#dex-species article.dex-species').length,
      formTiles: document.querySelectorAll('#dex-grid .dex-tile--form').length,
      overviewHidden: document.getElementById('dex-overview')?.hidden === true,
    }));
    assert.equal(
      facts.details, 0,
      `${FORM_FIXTURE.name} is not an entry of the Vanilla build (every overlay carries forms: []), so its key resolves to nothing — ` +
      'the page shows the overview rather than falling back to the species (a URL naming a form must not render a different Pok\u00e9mon)'
    );
    assert.equal(facts.overviewHidden, false, 'the overview is the view under Vanilla for an unresolvable form key');
    assert.equal(facts.formTiles, 0, 'Vanilla renders zero form tiles');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(9) a form with NO types inherits its record\u2019s types, stats, text and matchups', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ACT — the name-only form\u2019s own detail
    await openEntry(page, PLAIN_FIXTURE.key);
    const form = await detailFacts(page);
    // ARRANGE — the reference: the SAME record\u2019s base detail
    await openEntry(page, PLAIN_FIXTURE.record.id);
    const base = await detailFacts(page);

    assert.equal(form.name, PLAIN_FIXTURE.name, `the head names the FORM (${PLAIN_FIXTURE.name}) — the one field a name-only form owns`);
    assert.deepEqual(form.chips, PLAIN_FIXTURE.record.types, 'the head chips are the record\u2019s types (the form carries no typing of its own)');
    assert.equal(statValue(form, 'BST'), String(PLAIN_FIXTURE.record.stats.total), 'the stats are the record\u2019s — inherited, not invented');
    assert.equal(form.desc, base.desc, 'the Pok\u00e9dex text is the record\u2019s');
    assert.ok(form.desc && form.desc.length > 0, 'the fixture record carries a description to inherit');
    /* The CORRECT inheritance, asserted as such: a form with no types has no
     * typing of its own, so its readout IS the record's — not a defect. */
    assert.equal(form.matchups, base.matchups, `${PLAIN_FIXTURE.name} has no types of its own, so its Type-matchups field is the record's — a correct inheritance`);
    assert.deepEqual(form.detailStrip, base.detailStrip, 'the section strip is the same field set as the record\u2019s');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(11) the type filter\u2019s form tile carries the FORM key', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const filterType = FORM_FIXTURE.form.types.find((x) => !(FORM_FIXTURE.record.types || []).includes(x));
  assert.ok(filterType, `the fixture needs a form-only type to filter on (${FORM_FIXTURE.name} is [${FORM_FIXTURE.form.types.join(', ')}])`);
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ACT — the type filter
    await page.selectOption('#dex-type', filterType);
    await page.waitForFunction(
      (key) => {
        const a = [...document.querySelectorAll('#dex-grid a.dex-tile')].find((x) => x.getAttribute('data-dex-entry') === key);
        return !!a;
      },
      FORM_FIXTURE.key,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    const tile = await page.evaluate((key) => {
      const a = [...document.querySelectorAll('#dex-grid a.dex-tile')].find((x) => x.getAttribute('data-dex-entry') === key);
      return a ? a.getAttribute('href') : null;
    }, FORM_FIXTURE.key);
    assert.equal(
      tile,
      anchorOf(FORM_FIXTURE.key),
      `under the ${filterType} filter the ${FORM_FIXTURE.name} tile must open the form's own entry ${anchorOf(FORM_FIXTURE.key)}`
    );
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(13) prev/next walks ENTRIES across a form boundary, in both directions', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' + anchorOf(FORM_FIXTURE.key) });
  try {
    await awaitEntry(page, FORM_FIXTURE.key, 'LOADING the form URL to read its nav strip');
    let facts = await detailFacts(page);
    // ASSERT — the strip's neighbours are the GRID\u2019S neighbours (entries), not the record list
    assert.equal(
      facts.prev && facts.prev.href,
      anchorOf(FORM_PREV.key),
      `from ${FORM_FIXTURE.name} the PREV slot must be the previous ENTRY (${FORM_PREV.key} — ${FORM_PREV.name}), not a record neighbour`
    );
    assert.equal(
      facts.next && facts.next.href,
      anchorOf(FORM_NEXT.key),
      `from ${FORM_FIXTURE.name} the NEXT slot must be the next ENTRY (${FORM_NEXT.key} — ${FORM_NEXT.name})`
    );
    assert.equal(facts.prev.name, FORM_PREV.name, 'the PREV slot names that entry');
    assert.equal(facts.next.name, FORM_NEXT.name, 'the NEXT slot names that entry');
    // ACT — and from the BASE entry, NEXT is this form (the wireframe\u2019s claim)
    await openEntry(page, FORM_BASE.key);
    facts = await detailFacts(page);
    assert.equal(facts.next && facts.next.href, anchorOf(FORM_FIXTURE.key), `from ${FORM_BASE.name} the NEXT slot is ${FORM_FIXTURE.name}`);
    assert.equal(facts.prev && facts.prev.href, anchorOf(EX_ENTRIES[FORM_INDEX - 2].key), 'the base entry\u2019s PREV is the entry before the record\u2019s run');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(14) form-named evo cells link the FORM\u2019S entry when it has one, else the record', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    const totalOwners = RECORD_EVO_OWNERS.length + FORM_EVO_OWNERS.length;
    /* Bounded sample of a DERIVED set: every owning detail is enumerated
     * (RECORD_EVO_OWNERS + FORM_EVO_OWNERS, counted in the message); the
     * first EVO_DETAIL_SAMPLE of each level are opened, the ESCAPE_OWNERS are
     * concats in BY PREDICATE (see the fixture — a positional slice is how the
     * escaped-name dead link slipped past this test once already), and EVERY
     * form-named cell on each opened detail is asserted. Deduped so a detail
     * that is both an ordinary and an escapable owner opens once. */
    const cases = [];
    const opened = new Set();
    const add = (c) => { if (!opened.has(c.key)) { opened.add(c.key); cases.push(c); } };
    for (const record of RECORD_EVO_OWNERS.slice(0, EVO_DETAIL_SAMPLE)) add({ key: record.id, evo: record.evo, label: `record ${record.id}` });
    for (const { record, form } of FORM_EVO_OWNERS.slice(0, EVO_DETAIL_SAMPLE)) add({ key: entryKey(record, form), evo: form.evo, label: `form ${form.name}` });
    for (const record of ESCAPE_OWNERS) add({ key: record.id, evo: record.evo, label: `record ${record.id} (escapable form name)` });
    for (const { record, form } of ESCAPE_FORM_OWNERS) add({ key: entryKey(record, form), evo: form.evo, label: `form ${form.name} (escapable form name)` });
    add({ key: EVO_FALLBACK.record.id, evo: EVO_FALLBACK.record.evo, label: `fallback ${EVO_FALLBACK.record.id}` });
    let checked = 0;
    for (const c of cases) {
      await openEntry(page, c.key);
      const facts = await detailFacts(page);
      const expected = expectedEvoCells(c.evo);
      /* THE ESCAPING PROOF — asserted BEFORE the generic cell checks on
       * purpose. An escaped name is escaped a second time on its way into the
       * DOM, so under that regression the cell's NAME moves too and the
       * generic "every cell is rendered" count below would fire first, reading
       * as a missing cell rather than as the dead link it is. Matching the
       * rendered cell by its target's RECORD id (the href's part before the
       * `~`) survives both renderings, so the message can name the dead link.
       *
       * Both halves are asserted: the POSITIVE (the RAW-name key IS one of the
       * build's functional entry keys and is the href the page emits) and the
       * NEGATIVE (the escaped feed's key is NOT an entry key, so the dead link
       * it produces is genuinely observable rather than a coincidence). */
      for (const x of expected.filter((e) => e.escapes && e.ok)) {
        const escapedKey = formKey(x.target, esc(x.name));
        assert.ok(FUNCTIONAL_ENTRY_KEYS.has(x.key), `${c.label}: the RAW form name "${x.name}" must resolve to a real entry key (${x.key}) — the fixture's premise`);
        assert.notEqual(escapedKey, x.key, `${c.label}: "${esc(x.name)}" must not normalise to the same key as "${x.name}", or this cell proves nothing about escaping`);
        assert.ok(!FUNCTIONAL_ENTRY_KEYS.has(escapedKey), `${c.label}: the escaped feed's key ${escapedKey} must NOT be an entry key, or the dead link it would produce is unobservable`);
        const rendered = facts.evoCells.filter((a) => targetRecordOf(a.href) === x.target);
        assert.ok(rendered.some((a) => a.href === anchorOf(x.key)),
          `DEAD LINK on ${c.label}: the "${x.name}" cell must link ${anchorOf(x.key)} — the RAW-name entry key ${x.key}, ` +
          `which IS one of the ${FUNCTIONAL_ENTRY_KEYS.size} functional-form entry keys of the build. Feeding ` +
          `ROGUE.esc(evo.form) to ROGUE.formKey instead of the raw name normalises to ${escapedKey}, which is not an ` +
          `entry, so a cell rendering as ${rendered.map((a) => a.href).join(' / ') || '(none)'} points at nothing. ` +
          'Escaping belongs to the display name only (issue #179 D7).');
      }
      const names = new Set(expected.map((x) => x.name));
      const actual = facts.evoCells.filter((x) => names.has(x.name));
      assert.equal(actual.length, expected.length, `${c.label}: every form-named evo cell is rendered (${expected.length} expected)`);
      assert.deepEqual(
        actual.map((x) => ({ name: x.name, href: x.href })),
        expected.map((x) => ({ name: x.name, href: x.href })),
        `${c.label}: each form-named evo cell links the FORM's entry when the build has it (else today's record link) — ` +
        `${expected.filter((x) => x.href.includes('~')).length} of ${expected.length} point at a form`
      );
      assert.ok(actual.every((x) => x.absent === false),
        `${c.label}: no form-named cell renders the --absent span — measured unreachable (every form-named cell's target record exists in the data and under EX)`);
      checked += actual.length;
    }
    assert.ok(checked > 0, `the sample checked at least one form-named evo cell (${cases.length} owning details opened of ${totalOwners + ESCAPE_OWNERS.length + ESCAPE_FORM_OWNERS.length} in the data, ${EVO_DETAIL_SAMPLE} per level plus every escapable owner)`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(16) the dex\u2019s on-page filter finds a form by its own name, and the tile opens it', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ACT — type the FORM\u2019S OWN display name into the dex\u2019s filter
    await page.fill('#dex-search', FORM_FIXTURE.name);
    await page.waitForFunction(
      (key) => !![...document.querySelectorAll('#dex-grid a.dex-tile')].find((x) => x.getAttribute('data-dex-entry') === key),
      FORM_FIXTURE.key,
      { timeout: SETTLE_TIMEOUT_MS }
    );
    const tile = await page.evaluate((key) => {
      const a = [...document.querySelectorAll('#dex-grid a.dex-tile')].find((x) => x.getAttribute('data-dex-entry') === key);
      return a ? a.getAttribute('href') : null;
    }, FORM_FIXTURE.key);
    assert.equal(tile, anchorOf(FORM_FIXTURE.key), `searching "${FORM_FIXTURE.name}" surfaces the form's tile, which must open ${anchorOf(FORM_FIXTURE.key)}`);
    // ACT — click it: the form opens (D8's "findable" claim, end to end)
    await page.click(`#dex-grid a.dex-tile[data-dex-entry="${FORM_FIXTURE.key}"]`);
    await awaitEntry(page, FORM_FIXTURE.key, 'clicking the filtered form tile');
    const facts = await detailFacts(page);
    assert.equal(facts.name, FORM_FIXTURE.name, 'the filtered tile opens the form\u2019s own detail');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('(19) a mono-type form renders the plain mono readout — the dedupe is intact', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await waitCountLine(page, EX_FULL_LINE);
    // ACT — the mono form's own detail
    await openEntry(page, MONO_FIXTURE.key);
    const form = await detailFacts(page);
    // ARRANGE — a DIFFERENT record that is mono of the same type
    await openEntry(page, MONO_REF.id);
    const ref = await detailFacts(page);
    // ARRANGE — the form\u2019s own record, which is multi-type
    await openEntry(page, MONO_FIXTURE.record.id);
    const rec = await detailFacts(page);

    assert.equal(form.name, MONO_FIXTURE.name, 'the head names the form');
    assert.deepEqual(form.chips, [MONO_FIXTURE.form.types[0]], `the head shows exactly ONE chip — the form's own ${MONO_FIXTURE.form.types[0]} (its record carries ${MONO_FIXTURE.record.types.join(' + ')})`);
    assert.equal(statValue(form, 'BST'), String(MONO_FIXTURE.form.stats.total), 'the stats are the form\u2019s own');
    assert.notEqual(form.matchups, rec.matchups, `the form's readout is NOT its record's — the entry's single type narrows it`);
    /* The unsquared invariant, derived rather than asserted from a literal:
     * a mono subject's defence is the plain chart column, so a form mono of
     * the same type must read EXACTLY like a record mono of that type. A
     * squared (product-over-duplicates) read would differ. */
    assert.equal(form.matchups, ref.matchups, `${MONO_FIXTURE.name} is mono ${MONO_FIXTURE.form.types[0]}, so its readout equals mono ${MONO_REF.id}'s — never squared`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});