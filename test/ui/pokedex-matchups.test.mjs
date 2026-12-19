/**
 * The Pokedex type-matchup readout (issue #179, PR 5) — the detail field
 * `#dex-f-matchups`, the FIRST field of every species detail, and the new
 * DEFENSIVE rule that has never existed on the site.
 *
 * What is under test (the two rules, D4):
 *   - OFFENCE ("What it hits for") = BEST (max) over the record's own
 *     types — a move carries ONE type, so the strongest own-type move
 *     decides, never the product (issue #150's law, unchanged).
 *   - DEFENCE ("What hits it") = PRODUCT over the record's DISTINCT own
 *     types — incoming damage genuinely multiplies across both types.
 *     This is the new logic: the product rule reaches SIX values
 *     {0, 0.25, 0.5, 1, 2, 4}, so a dual type can be ×4 weak (Fire/Flying
 *     vs Rock) or ×0.25 (Fire/Flying vs Bug) or ×0 immune (Fire/Flying vs
 *     Ground) — none of which the old 4-bin single-hue heatmap ramp could
 *     show. A mono type is NEVER squared (behaviour-matrix row 4: the
 *     product runs over DISTINCT types, so a single-type read is exactly
 *     the plain chart column, values ⊆ {0, 0.5, 1, 2}).
 *
 * Every chart read is version-scoped through the two single-source gates
 * the page already owns (`activeTypeChart()` + `typeOptions()` — the
 * diff-only `typeChart.vanilla` overlay under Vanilla, Mystery/Stellar
 * stripped), so the same record reads 18 defenders under EX and 17 under
 * Vanilla.
 *
 * DERIVATION DISCIPLINE — this suite recomputes every expected value from
 * data/pokedex.json INDEPENDENTLY of the page implementation: it reads the
 * raw `typeChart` matrix and the records' version-scoped `types` arrays and
 * derives the products/bests, the bin membership, the group order, the
 * counts and the thesis numbers here. Nothing about the renderer's logic is
 * mirrored, so a squared mono type, a product used for offence, a wrong
 * product rule or a stale literal all fail loudly. The only literals are the
 * issue-#179 BINDING CONTRACT's own copy strings (the group labels, the pane
 * heads, the field label — C1) and the multiplier/chip glyphs, which are the
 * contract, not data. The type chip's markup comes from the page's OWN shared
 * renderer (`ROGUE.typeChip`, loaded into a node:vm sandbox over the real
 * data) rather than a re-typed string, so the readout's reuse of it is
 * pinned without duplicating it.
 *
 * Coverage:
 *   1. the defensive readout end-result (EX, a derived dual-type record) —
 *      for EVERY standard defender/attacker type the rendered `×n` next to
 *      its chip equals the independently recomputed product/best, `assert
 *      .deepEqual` over a {type: mult} map for BOTH panes, the per-group
 *      cell order, the group order and the bin counts summing to N.
 *   2. the copy contract + placement — the field label, the two pane heads,
 *      the two notes, the group labels, `role="group"`/aria-label, the
 *      field as the FIRST field of `.dex-species__body` (before Base stats)
 *      and the strip's first chip; no <svg> anywhere in the field.
 *   3. the thesis — both `.dex-match__tline` read exactly
 *      "Super-effective against X of N types" / "Weak to Y of N types" with
 *      X/Y/N derived.
 *   4. ×0 immunity + empty-group omission — the `Immune` group holds
 *      exactly the product-0 attackers, and NO `.dex-match__ghead` carries a
 *      count of 0 (an empty bin renders no heading at all).
 *   5. the mono-type invariant (behaviour-matrix row 4) — a record that is
 *      dual under EX and single-type under Vanilla, read under Vanilla: the
 *      defence is exactly the plain chart column, every value ⊆
 *      {0, 0.5, 1, 2}, and no ×4 / ×0.25 glyph renders anywhere in the field
 *      (the squaring signature) — plus the 1-type pane note.
 *   6. both builds — the same records under EX and Vanilla: N is 18 / 17 and
 *      the defence map moves ONLY on the two Steel drift cells
 *      (Ghost→Steel / Dark→Steel: ×1 EX, ×0.5 Vanilla), so the group counts
 *      move only in the bins those cells land in.
 *   7. the group ladder's SEPARATION — the MEASURED vertical gap between two
 *      adjacent `.dex-match__group` blocks equals the pane's own computed
 *      row-gap (the component's structural gap, read off the sheet, never a
 *      mirrored pixel literal), and the `.dex-match__groups` ladder reports a
 *      laid-out row-gap instead of a plain block's "normal": base.css's
 *      `* { margin: 0 }` reset otherwise leaves the ladder at 0px, so a group
 *      heading lands on the group above's last chip cell.
 *
 * THE OVERVIEW LENS (the second surface — D1: the SAME readout with the
 * subject set to one type). It replaces the deleted 324-cell SVG heatmap AND
 * the 1026-option species <select> with 18 `aria-pressed` type buttons (17
 * under Vanilla) over the same readout, and it keeps the public section id
 * `#dex-typechart` while MOVING to sit between the browse grid and the prose
 * blocks (D5). Under test here:
 *   8. the button set — one native <button.chip.chip--<type>> per
 *      typeOptions() type, in chart order, exactly one aria-pressed, the row
 *      role="group" aria-label="Choose a type", and the row OUTSIDE both
 *      partial-swap targets (#dex-match-thesis / #dex-match-panes).
 *   9. placement + the strip order — after #dex-browse, before the first
 *      prose block, inside #dex-overview (it hides with the overview while a
 *      detail is open), and the strip reads Grid · Type matchups · prose…
 *  10. the absence pins (C5) — no <svg>, no .dex-typechart* node, no species
 *      <select>, no 480px min-width floor (computed AND in the served CSS).
 *  11. the click contract (behaviour-matrix rows 1 + 9) — clicking EVERY
 *      button swaps the readout to that type: offence = the chart row
 *      typeChart[T][defender], defence = the chart column
 *      typeChart[attacker][T], the thesis and the lens notes follow, the
 *      counts still sum to N, and a one-type readout never reaches ×4/×0.25.
 *  12. focus + keyboard (risk 5 / measurement 8) — a real click leaves the
 *      clicked button holding document.activeElement and the buttons are not
 *      re-created; Enter on a focused button selects it.
 *  13. the coupling (rows 10 + 11) — setting the grid's #dex-type filter to a
 *      standard type selects it in the lens; "All types" does NOT reset the
 *      lens; and a lens click never rewrites the filter (one-way).
 *  14. the version reset (row 12) — selecting the EX-only type then toggling
 *      to Vanilla leaves the lens on a type the new build actually has.
 *
 * File shape follows test/ui/pokedex-viz.test.mjs and the harness module
 * header: startServer in before() (skipped when Playwright is absent),
 * closeAll + server.close in after(), every test guarded with
 * skipIfNoPlaywright(t).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/* --- the data (data/pokedex.json) ---------------------------------------- */

const dex = JSON.parse(readFileSync(path.join(root, 'data', 'pokedex.json'), 'utf8'));
const records = Array.isArray(dex.records) ? dex.records : [];
if (records.length === 0) throw new Error('data/pokedex.json: no records');
const tc = dex.typeChart;
if (!tc || !Array.isArray(tc.types) || !Array.isArray(tc.mult)) throw new Error('data/pokedex.json: missing the top-level typeChart');
const byId = {};
for (const r of records) byId[r.id] = r;

/* The active build's typeChart (the page's activeTypeChart() rule) + the
 * chart cell lookup. mult[attacker][defender] — the chart's own axes. */
const chartOf = (version) => (version === 'vanilla' && tc.vanilla ? tc.vanilla : tc);
const typeOptionsOf = (version) => chartOf(version).types.filter((t) => t !== 'Mystery' && t !== 'Stellar');
const multOf = (version, atk, def) => {
  const chart = chartOf(version);
  return chart.mult[chart.types.indexOf(atk)][chart.types.indexOf(def)];
};
const EX_TYPES = typeOptionsOf('ex');
const VAN_TYPES = typeOptionsOf('vanilla');
assert.equal(EX_TYPES.length, 18, 'data/pokedex.json: the EX build has 18 standard types');
assert.equal(VAN_TYPES.length, 17, 'data/pokedex.json: the Vanilla build has 17 standard types');
assert.ok(!VAN_TYPES.includes('Fairy'), 'the Vanilla build has no Fairy type');

/* The version-scoped, DISTINCT, chart-known own types (the page's
 * matchTypes(): dexVariant(record,'types') deduped FIRST, then filtered to
 * the active build's typeOptions() — order of operations is the whole point
 * of behaviour-matrix row 4). */
const variantOf = (r, version, field) =>
  version === 'vanilla' && r.vanilla && typeof r.vanilla === 'object' && r.vanilla[field] !== undefined ? r.vanilla[field] : r[field];
const matchTypesOf = (r, version) => {
  const seen = [];
  const raw = variantOf(r, version, 'types');
  for (const t of Array.isArray(raw) ? raw : []) {
    if (typeof t === 'string' && !seen.includes(t)) seen.push(t);
  }
  const std = typeOptionsOf(version);
  return seen.filter((t) => std.includes(t));
};

/* ISSUE #179 / PR 7 D4+D5 — THE SUBJECT IS AN ENTRY, NOT A RECORD.
 * matchTypes reads `entry.types`: the form's OWN types when the entry is a
 * functional form that carries them, else the record's version-scoped ones.
 * This suite's law is "never mirrored from the page" — it re-implements the
 * rule rather than importing it — so the rule is re-implemented HERE, over
 * the entry, and the record-level reads above stay exactly as they were
 * (they are the base entry's case, which D4 proves is identical by
 * construction: a base entry has form === null).
 *
 * `functional` is READ from the data, never re-derived. Under Vanilla every
 * overlay carries forms: [] (0 non-empty across all 386), so no form entry
 * exists there and this is a strict no-op under that build. */
const entryTypesOf = (entry, version) =>
  entry && entry.form ? (Array.isArray(entry.form.types) ? entry.form.types : variantOf(entry.record, version, 'types')) : variantOf(entry.record, version, 'types');
const baseEntryOf = (r) => ({ record: r, form: null });
const formEntryOf = (r, form) => ({ record: r, form });
const matchEntryTypes = (entry, version) => {
  const seen = [];
  const raw = entryTypesOf(entry, version);
  for (const t of Array.isArray(raw) ? raw : []) {
    if (typeof t === 'string' && !seen.includes(t)) seen.push(t);
  }
  const std = typeOptionsOf(version);
  return seen.filter((t) => std.includes(t));
};
const offenceOfEntry = (entry, version) => offenceValuesOf(matchEntryTypes(entry, version), version);
const defenceOfEntry = (entry, version) => defenceValuesOf(matchEntryTypes(entry, version), version);

/* THE TWO RULES, recomputed here from the raw matrix — never read from the
 * page. offence(d) = the BEST of chart[own][d]; defence(a) = the PRODUCT of
 * chart[a][own]. Both returned in typeOptions() order as [{type, mult}]. */
function offenceValuesOf(types, version) {
  return typeOptionsOf(version).map((def) => {
    let best = 0;
    for (const t of types) best = Math.max(best, multOf(version, t, def));
    return { type: def, mult: best };
  });
}
function defenceValuesOf(types, version) {
  return typeOptionsOf(version).map((atk) => {
    let product = 1;
    for (const t of types) product *= multOf(version, atk, t);
    return { type: atk, mult: product };
  });
}
const mapOf = (entries) => Object.fromEntries(entries.map((e) => [e.type, e.mult]));

/* --- the issue-#179 BINDING CONTRACT's copy strings (C1) ------------------
 * Literals the contract mandates, NOT data — the group labels below are the
 * contract's own words in the contract's own order (array order IS render
 * order). The notes' \u2014 separators became ": " in the issue #197 style-scope
 * PR A (em-dash ban on user-facing copy); `×` stays \u00D7. */
const FIELD_LABEL = 'Type matchups';
const PANE_HEADS = { off: 'What it hits for', def: 'What hits it' };
const PANE_NOTES = {
  offMulti: 'Best of its own types: a move carries one type, so the strongest of them decides, never the product.',
  defMulti: 'Both types multiply: a move that hits one for \u00D72 and the other for \u00D72 lands for \u00D74.',
  single: 'One type only: every row reads that type\u0027s own multiplier.',
};
const GROUP_LABELS = {
  off: ['Super-effective', 'Neutral', 'Resisted', 'No effect'],
  def: ['Weak', 'Neutral', 'Resists', 'Immune'],
};
const EMPTY_COPY = 'No type matchup data.';

/* The four bins are SIGNIFICANCE CLASSES of the multiplier relative to its
 * two pivots — 1 (neutral) and 0 (no effect) — not a value ladder: the
 * product rule reaches six values {0, 0.25, 0.5, 1, 2, 4} while a group is
 * always one of the four classes above neutral / exactly neutral / below
 * neutral / zero. Index 0 is the pane's headline bin (the one the thesis
 * counts); index 3 is the immunity/no-effect bin (omitted when empty, like
 * every empty bin). */
const binOf = (mult) => (mult === 0 ? 3 : mult === 1 ? 1 : mult > 1 ? 0 : 2);

/** The groups a pane renders: one per NON-EMPTY bin, in C1's label order,
 *  each with its cells in typeOptions() order. */
function expectedGroups(entries, pane) {
  return GROUP_LABELS[pane]
    .map((label, i) => ({ label, cells: entries.filter((e) => binOf(e.mult) === i) }))
    .filter((g) => g.cells.length > 0);
}
const hotCount = (entries) => entries.filter((e) => binOf(e.mult) === 0).length;
const thesisLinesOf = (off, def) => [
  GROUP_LABELS.off[0] + ' against ' + hotCount(off) + ' of ' + off.length + ' types',
  GROUP_LABELS.def[0] + ' to ' + hotCount(def) + ' of ' + def.length + ' types',
];
const paneNoteOf = (pane, typeCount) =>
  typeCount === 1 ? PANE_NOTES.single : pane === 'off' ? PANE_NOTES.offMulti : PANE_NOTES.defMulti;

/* The shared type-chip renderer, loaded from the site's OWN source into a
 * node:vm sandbox over the real data — the readout's reuse of it is pinned
 * without re-typing its markup (search.test.mjs's no-mock vm setup). */
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));
const dexSandbox = { window: { ROGUE_DATA_SITE: site, ROGUE_DATA_POKEDEX: dex } };
vm.createContext(dexSandbox);
for (const mod of ['data', 'render']) {
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), dexSandbox, { filename: mod + '.js' });
}
const typeChipHtml = dexSandbox.window.ROGUE.typeChip;
assert.equal(typeChipHtml('Fire'), '<span class="chip chip--fire">Fire</span>', 'the shared type chip renders the .chip--<type> modifier');

/* THE ONE entry-key rule (issue #179 / PR 7 D1+D3) from the SAME sandbox: the
 * site's REAL `ROGUE.formKey`, never a mirrored slug. The form fixture's key
 * below is therefore derived by the shipped normalisation. */
const formKey = dexSandbox.window.ROGUE.formKey;
assert.equal(typeof formKey, 'function', 'site/js/render.js exposes ROGUE.formKey in the vm sandbox');

/* --- the fixtures (each guard fails loudly on a degenerate choice) -------- */

const inBothBuilds = (r) => Array.isArray(r.versions) && r.versions.includes('ex') && r.versions.includes('vanilla');

/* 1–4: the defensive readout. A dual-type record whose EX defence map
 * genuinely carries all three values the old 4-bin ramp could not show —
 * ×4, ×0.25 AND ×0 — plus an offence pane with an EMPTY bin (the empty-group
 * omission evidence) and a defence pane with all four bins. */
const DEFENSIVE = byId.charizard;
assert.ok(DEFENSIVE && inBothBuilds(DEFENSIVE), 'the readout fixture needs a species in both builds (charizard)');
assert.equal(matchTypesOf(DEFENSIVE, 'ex').length, 2, 'the readout fixture is dual-type under EX');
const CHAR_EX_OFF = offenceValuesOf(matchTypesOf(DEFENSIVE, 'ex'), 'ex');
const CHAR_EX_DEF = defenceValuesOf(matchTypesOf(DEFENSIVE, 'ex'), 'ex');
const CHAR_VAN_OFF = offenceValuesOf(matchTypesOf(DEFENSIVE, 'vanilla'), 'vanilla');
const CHAR_VAN_DEF = defenceValuesOf(matchTypesOf(DEFENSIVE, 'vanilla'), 'vanilla');
for (const v of [4, 0.25, 0]) {
  assert.ok(CHAR_EX_DEF.some((e) => e.mult === v), `the readout fixture's EX defence reaches \u00D7${v} — the value the old ramp could not show`);
}
assert.ok(GROUP_LABELS.def.every((_, i) => CHAR_EX_DEF.some((e) => binOf(e.mult) === i)), 'the fixture\u2019s EX defence fills all four defence bins');
assert.ok(
  GROUP_LABELS.off.some((_, i) => !CHAR_EX_OFF.some((e) => binOf(e.mult) === i)),
  'the fixture\u2019s EX offence leaves at least one bin empty (the omitted-heading evidence)'
);

/* 5: the mono-type invariant (behaviour-matrix row 4). The data's mono
 * records carry NO literal type1 === type2 repeat (the extractor normalises
 * a mono type to a one-element array), so the invariant is observable as
 * "the plain chart column, never squared": a record that is dual under EX
 * and SINGLE-type under Vanilla, whose ×0.25 disappears the moment the
 * second type does. A squared mono defence would put \u00D74 / \u00D70.25 glyphs in
 * the field — exactly what this test pins out. */
const MONO = byId.mawile;
assert.ok(MONO && inBothBuilds(MONO), 'the row-4 fixture needs a species in both builds (mawile)');
assert.equal(matchTypesOf(MONO, 'ex').length, 2, 'the row-4 fixture is dual-type under EX (Steel/Fairy)');
assert.equal(matchTypesOf(MONO, 'vanilla').length, 1, 'the row-4 fixture is SINGLE-type under Vanilla — the dedupe/mono case');
const MAW_EX_DEF = defenceValuesOf(matchTypesOf(MONO, 'ex'), 'ex');
const MAW_VAN_DEF = defenceValuesOf(matchTypesOf(MONO, 'vanilla'), 'vanilla');
assert.ok(MAW_EX_DEF.some((e) => e.mult === 0.25), 'the row-4 fixture carries a \u00D70.25 under EX (two multiplying types)');
assert.ok(!MAW_VAN_DEF.some((e) => e.mult === 0.25 || e.mult === 4), 'the row-4 fixture\u2019s Vanilla defence (one type) reaches neither \u00D74 nor \u00D70.25');
for (const e of MAW_VAN_DEF) {
  assert.ok([0, 0.5, 1, 2].includes(e.mult), `a single-type defence is the plain chart column — ${e.type} reads \u00D7${e.mult}, not a square`);
}
assert.deepEqual(
  MAW_VAN_DEF.map((e) => e.mult),
  VAN_TYPES.map((atk) => multOf('vanilla', atk, matchTypesOf(MONO, 'vanilla')[0])),
  'the mono defence map IS the plain chart column, attacker by attacker'
);

/* 6: both builds + the two Steel drift cells. The chart diff over the
 * shared standard types is derived here (never asserted from memory) and
 * must be exactly the two cells the scout measured: Ghost\u2192Steel and
 * Dark\u2192Steel, \u00D71 EX / \u00D70.5 Vanilla. A defence product reads chart[attacker]
 * [ownType], so those two CELLS land on the readout of a record that OWNS
 * Steel \u2014 they move its Ghost and Dark attacker rows. The drift fixture is
 * such a record whose type list is IDENTICAL across the builds, so nothing
 * else can move either map. */
const SHARED_TYPES = VAN_TYPES.filter((t) => EX_TYPES.includes(t));
const DRIFT_CELLS = [];
for (const atk of SHARED_TYPES) {
  for (const def of SHARED_TYPES) {
    if (multOf('ex', atk, def) !== multOf('vanilla', atk, def)) DRIFT_CELLS.push([atk, def, multOf('ex', atk, def), multOf('vanilla', atk, def)]);
  }
}
assert.equal(DRIFT_CELLS.length, 2, 'the two charts differ in exactly two shared cells');
assert.deepEqual(
  DRIFT_CELLS.map((c) => c[0] + '\u2192' + c[1]),
  ['Ghost\u2192Steel', 'Dark\u2192Steel'],
  'the two drift cells are Ghost\u2192Steel and Dark\u2192Steel'
);
const DRIFT_ATK = [...new Set(DRIFT_CELLS.map((c) => c[0]))];
const DRIFT_DEF = [...new Set(DRIFT_CELLS.map((c) => c[1]))];
const DRIFTER = byId.scizor;
assert.ok(DRIFTER && inBothBuilds(DRIFTER), 'the drift fixture needs a species in both builds (scizor)');
assert.deepEqual(matchTypesOf(DRIFTER, 'ex'), matchTypesOf(DRIFTER, 'vanilla'), 'the drift fixture\u2019s type list is identical across the builds');
assert.ok(DRIFT_DEF.every((t) => matchTypesOf(DRIFTER, 'ex').includes(t)), 'the drift fixture OWNS the drifting cells\u2019 defender type, so those cells are read');
const DRIFT_EX = defenceValuesOf(matchTypesOf(DRIFTER, 'ex'), 'ex');
const DRIFT_VAN = defenceValuesOf(matchTypesOf(DRIFTER, 'vanilla'), 'vanilla');
const DRIFT_MOVED = EX_TYPES.filter((t) => t in mapOf(DRIFT_VAN) && mapOf(DRIFT_EX)[t] !== mapOf(DRIFT_VAN)[t]);
assert.ok(DRIFT_MOVED.length > 0, 'the drift lands on this record\u2019s defence readout');
assert.ok(
  DRIFT_MOVED.every((t) => DRIFT_ATK.includes(t)),
  `only the drifting cells\u2019 attacker rows move (derived: ${DRIFT_ATK.join(', ')}) \u2014 got ${DRIFT_MOVED.join(', ')}`
);

/* The C1 degenerate line is a DATA-SHAPE guard, not a rendered state: every
 * shipped record carries ≥1 standard type in every build it ships in, so no
 * DOM assertion can reach it. The premise is pinned here, so a future data
 * edit that empties a record's types turns this red instead of shipping a
 * silent pane (and the EMPTY_COPY literal above is the line it would render). */
const EMPTY_UNREACHABLE = dex.records.filter((r) => [].concat(r.versions || []).some((v) => matchTypesOf(r, v).length === 0));
assert.equal(
  EMPTY_UNREACHABLE.length,
  0,
  `every record ships with ≥1 standard type in every build it is in — ${EMPTY_COPY} stays unreachable from the data`
);

/* THE FORM FIXTURE — the case D6 made UNREACHABLE: a functional form whose
 * OWN types differ from its record's, so the readout over the form's types
 * is a readout that no record detail could ever have shown. Found by
 * predicate (never typed), with a guard on every assumed property, and the
 * expected offence/defence recomputed here over the ENTRY's types — the
 * D5 mirror. Reversed from the record-keyed mirror above by PR 7:
 * the subject of the readout is the entry. */
const FORM_FIXTURE_RECORD = dex.records.find(
  (r) =>
    [].concat(r.versions || []).includes('ex') &&
    Array.isArray(r.forms) &&
    r.forms.some((f) => f && f.functional === true && Array.isArray(f.types) && matchTypesOf(f, 'ex').join('|') !== matchTypesOf(r, 'ex').join('|'))
);
assert.ok(FORM_FIXTURE_RECORD, 'the form fixture needs an EX record carrying a differently-typed functional form');
const FORM_FIXTURE_FORM = FORM_FIXTURE_RECORD.forms.find(
  (f) => f && f.functional === true && Array.isArray(f.types) && matchTypesOf(f, 'ex').join('|') !== matchTypesOf(FORM_FIXTURE_RECORD, 'ex').join('|')
);
const FORM_FIXTURE = formEntryOf(FORM_FIXTURE_RECORD, FORM_FIXTURE_FORM);
const FORM_FIXTURE_KEY = formKey(FORM_FIXTURE_RECORD.id, FORM_FIXTURE_FORM.name);
const FORM_EX_TYPES = matchEntryTypes(FORM_FIXTURE, 'ex');
const FORM_BASE_TYPES = matchEntryTypes(baseEntryOf(FORM_FIXTURE_RECORD), 'ex');
assert.notDeepEqual(FORM_EX_TYPES, FORM_BASE_TYPES, `the form fixture must read a genuinely different type set than its record (${FORM_EX_TYPES.join('/')} vs ${FORM_BASE_TYPES.join('/')})`);
const FORM_EX_OFF = offenceOfEntry(FORM_FIXTURE, 'ex');
const FORM_EX_DEF = defenceOfEntry(FORM_FIXTURE, 'ex');
assert.notDeepEqual(mapOf(FORM_EX_DEF), mapOf(defenceValuesOf(FORM_BASE_TYPES, 'ex')),
  `the form fixture's defence differs from its record's (${FORM_EX_TYPES.join('/')} vs ${FORM_BASE_TYPES.join('/')}) — the readout D6 collapsed away`);

/* --- the OVERVIEW LENS fixtures (D1 + D7) --------------------------------- */

/* The lens's subject set IS typeOptions() (one aria-pressed button per
 * type — the region filter's `role="group"` idiom, never a combobox and
 * never the deleted 1026-option species <select>), and its readout is the
 * SAME readout with the subject set to [T]. So its offence pane IS the
 * chart ROW chart[T][defender] and its defence pane IS the chart COLUMN
 * chart[attacker][T] — both derived here one cell at a time, straight off
 * the raw matrix.
 */
const LENS_GROUP_LABEL = 'Choose a type';
const lensNoteOf = (pane, type) =>
  pane === 'off' ? 'A ' + type + ' move\u0027s multiplier against each type.' : 'Every type\u0027s multiplier against a ' + type + ' type.';
const lensOffOf = (version, type) => typeOptionsOf(version).map((def) => ({ type: def, mult: multOf(version, type, def) }));
const lensDefOf = (version, type) => typeOptionsOf(version).map((atk) => ({ type: atk, mult: multOf(version, atk, type) }));

/* The lens's click subject: a type whose ROW genuinely reaches both a ×2
 * and a ×0 (derived, so the group structure under test is the data's, not
 * a guess). Behaviour-matrix row 1's bound is asserted with it: a single
 * chart-known type reads {0, 0.5, 1, 2} only, so ×4 and ×0.25 can never
 * render in a lens readout — the two values that need a PRODUCT. */
const LENS_CLICK = EX_TYPES.find(
  (type) => EX_TYPES.some((def) => multOf('ex', type, def) === 2) && EX_TYPES.some((def) => multOf('ex', type, def) === 0)
);
assert.ok(LENS_CLICK, 'the lens click fixture needs a type whose chart row reaches both \u00D72 and \u00D70');
for (const entries of [lensOffOf('ex', LENS_CLICK), lensDefOf('ex', LENS_CLICK)]) {
  for (const e of entries) {
    assert.ok([0, 0.5, 1, 2].includes(e.mult), `a one-type lens readout stays inside {0, 0.5, 1, 2} — ${e.type} reads \u00D7${e.mult}`);
  }
}

/* The grid-filter coupling fixture: any standard type that is NOT the
 * lens's default subject, so following the filter is observable. */
const FILTER_PICK = EX_TYPES.find((type) => type !== EX_TYPES[0]);
assert.ok(FILTER_PICK && FILTER_PICK !== EX_TYPES[0], 'the filter fixture needs a type the lens does not start on');

/* The version-reset fixture: a type only the EX build offers, so the
 * round-trip has to resolve the lens to something Vanilla has. */
const EX_ONLY_TYPE = EX_TYPES.find((type) => !VAN_TYPES.includes(type));
assert.ok(EX_ONLY_TYPE, `the version-reset fixture needs a type only EX offers — EX has ${EX_TYPES.length}, Vanilla ${VAN_TYPES.length}`);
const VANILLA_ENTRIES = records.filter((r) => Array.isArray(r.versions) && r.versions.includes('vanilla')).length;
assert.ok(VANILLA_ENTRIES > 0, 'the version-reset fixture needs the Vanilla dex to be non-empty');

/* The overview strip's expected chip order (D5): Grid, then the lens, then
 * the prose blocks in data order — derived, never typed. */
const proseIds = Array.isArray(dex.prose) ? dex.prose.map((p) => p.id) : [];
assert.ok(proseIds.length > 0, 'data/pokedex.json: the prose blocks');
const FIRST_PROSE_ID = proseIds[0];
const STRIP_HREFS = ['#dex-browse', '#dex-typechart'].concat(proseIds.map((id) => '#' + id));

const SETTLE_TIMEOUT_MS = 10_000; // guard for the settle waits (a bound, not a sleep)
const DETAIL_HASH = (key) => '#rec-pokedex-' + key;
const LENS_BTN = (type) => '.dex-match__btn[data-type="' + type + '"]';

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the dist/ build too so a
  // Playwright-less CI job does not race N concurrent builds.
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/* --- the page reader (SELF-CONTAINED: it references only the DOM and its
 * arguments — page.evaluate serialises the function source into the page) -- */

/** Read the whole `#dex-f-matchups` field + the detail strip's chips. */
function readMatchups() {
  const field = document.getElementById('dex-f-matchups');
  if (!field) return { present: false };
  const text = (el, sel) => {
    const n = el && el.querySelector(sel);
    return n ? (n.textContent || '').trim() : null;
  };
  const readPane = (pane) => {
    const groups = [...pane.querySelectorAll('.dex-match__group')].map((g) => ({
      label: text(g, '.dex-match__glabel'),
      count: text(g, '.dex-match__count'),
      cells: [...g.querySelectorAll('.dex-match__cell')].map((c) => ({
        chip: c.querySelector('.chip') ? c.querySelector('.chip').outerHTML : null,
        type: text(c, '.chip'),
        mult: text(c, '.dex-match__mult'),
        row: c.classList.contains('chip-row') ? 'chip-row' : null,
      })),
      listClass: g.querySelector('.chip-row') ? g.querySelector('.chip-row').className : null,
    }));
    return {
      role: pane.getAttribute('role'),
      ariaLabel: pane.getAttribute('aria-label'),
      head: text(pane, '.dex-match__head'),
      note: text(pane, '.dex-match__note'),
      groups,
      // every multiplier string as a number (null when unparseable) + the
      // raw strings, so the copy contract and the maths are both checkable
      rendered: groups.flatMap((g) => g.cells.map((c) => c.mult)),
      total: groups.reduce((n, g) => n + (/^\d+$/.test(g.count || '') ? Number(g.count) : NaN), 0),
      emptyHeadings: groups.filter((g) => g.count === '0' || g.cells.length === 0).length,
    };
  };
  const body = document.querySelector('.dex-species__body');
  const strip = document.querySelector('#dex-species .section-nav');
  const chips = strip ? [...strip.querySelectorAll('button.chip[data-target]')] : [];
  return {
    present: true,
    fieldClass: field.className,
    label: text(field, '.field-label'),
    isFirstChildOfBody: body ? body.firstElementChild === field : null,
    precedesStats: (() => {
      const stats = document.getElementById('dex-f-stats');
      return stats && field ? !!(field.compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    })(),
    thesis: [...field.querySelectorAll('.dex-match__tline')].map((p) => (p.textContent || '').trim()),
    thesisTag: field.querySelector('.dex-match__tline') ? field.querySelector('.dex-match__tline').tagName : null,
    panes: [...field.querySelectorAll('.dex-match__pane')].map(readPane),
    svg: field.querySelectorAll('svg').length,
    imgs: field.querySelectorAll('img').length,
    firstChip: chips.length ? chips[0].getAttribute('data-target') : null,
    chipTargets: chips.map((b) => b.getAttribute('data-target')),
    chipLabels: chips.map((b) => (b.textContent || '').trim()),
  };
}

/** Open a species detail and read the field. */
async function readDetail(version, id) {
  const { page, errors, close } = await openPage(
    version ? { path: 'pokedex.html' + DETAIL_HASH(id), version } : { path: 'pokedex.html' + DETAIL_HASH(id) }
  );
  try {
    const facts = await page.evaluate(readMatchups);
    return { page, errors, close, facts };
  } catch (err) {
    await close();
    throw err;
  }
}

/* --- the suite ------------------------------------------------------------ */

test('the defensive readout: every rendered \u00D7n is the independently recomputed product / best (EX, charizard)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { errors, close, facts } = await readDetail(null, DEFENSIVE.id);
  try {
    assert.ok(facts.present, 'the #dex-f-matchups field renders in the species detail (issue #179 — the answer travels with the Pok\u00E9mon)');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);

    // ASSERT — the defence pane IS the product rule over the DISTINCT own
    // types, for every one of the 18 standard attackers (recomputed here)
    const defPane = facts.panes[1];
    assert.deepEqual(mapOf(defPane.groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) }))), mapOf(CHAR_EX_DEF),
      `every rendered defence \u00D7n equals \u220F typeChart[attacker][ownType] over the record\u2019s distinct types (${matchTypesOf(DEFENSIVE, 'ex').join('/')})`);

    // ASSERT — the per-group cell order is the chart's type order, and the
    // group order is C1's (an empty bin renders no heading at all)
    assert.deepEqual(defPane.groups.map((g) => g.label), expectedGroups(CHAR_EX_DEF, 'def').map((g) => g.label),
      'the defence groups render in C1\u2019s order, empty bins omitted');
    for (const exp of expectedGroups(CHAR_EX_DEF, 'def')) {
      const got = defPane.groups.find((g) => g.label === exp.label);
      assert.ok(got, `the ${exp.label} group renders (derived count ${exp.cells.length})`);
      assert.deepEqual(got.cells.map((c) => c.type), exp.cells.map((c) => c.type), `the ${exp.label} group\u2019s cells are in typeOptions() order`);
      assert.deepEqual(got.cells.map((c) => c.mult), exp.cells.map((c) => '\u00D7' + String(c.mult)), `the ${exp.label} group\u2019s multipliers are \u00D7 + the derived value, un reformatted`);
      assert.equal(got.count, String(exp.cells.length), `the ${exp.label} group\u2019s mono count is its derived cell count`);
      assert.ok(got.listClass && got.listClass.split(' ').includes('chip-row'), `the ${exp.label} group reuses the .chip-row contract class`);
    }

    // ASSERT — the offence pane is BEST-of-own-types (never the product): a
    // single-type move tops out at \u00D72, so no \u00D74 may appear anywhere in it
    const offPane = facts.panes[0];
    assert.deepEqual(mapOf(offPane.groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) }))), mapOf(CHAR_EX_OFF),
      'every rendered offence \u00D7n equals the BEST of typeChart[ownType][defender] over the record\u2019s distinct types');
    assert.ok(!offPane.rendered.includes('\u00D74'), 'offence is best-of-own-types — a \u00D74 can never render there (issue #150)');
    assert.deepEqual(offPane.groups.map((g) => g.label), expectedGroups(CHAR_EX_OFF, 'off').map((g) => g.label),
      'the offence groups render in C1\u2019s order, empty bins omitted');

    // ASSERT — measurement 5: the bin counts sum to N in both panes
    assert.equal(defPane.total, EX_TYPES.length, `the defence group counts sum to N (${EX_TYPES.length})`);
    assert.equal(offPane.total, EX_TYPES.length, `the offence group counts sum to N (${EX_TYPES.length})`);

    // ASSERT — the shared chip renderer is what the cells carry
    for (const e of CHAR_EX_DEF) {
      const cell = defPane.groups.flatMap((g) => g.cells).find((c) => c.type === e.type);
      assert.equal(cell.chip, typeChipHtml(e.type), `the ${e.type} cell\u2019s chip is ROGUE.typeChip(${e.type}) — the shared #173 renderer, reused not duplicated`);
    }
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('the FORM readout (D5/D6 reversed): a differently-typed functional form\u2019s own entry renders the product / best over ITS types', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { errors, close, facts } = await readDetail(null, FORM_FIXTURE_KEY);
  try {
    assert.ok(
      facts.present,
      `NO MATCHUP READOUT EXISTS FOR ${FORM_FIXTURE_FORM.name}: the entry ${DETAIL_HASH(FORM_FIXTURE_KEY)} must render the #dex-f-matchups field over [${FORM_EX_TYPES.join(', ')}] — ` +
        `today the form has no destination at all, so clicking its tile opens ${FORM_FIXTURE_RECORD.name}, whose readout is over [${FORM_BASE_TYPES.join(', ')}] (issue #179)`
    );
    const defPane = facts.panes[1];
    const offPane = facts.panes[0];
    // ASSERT — the defence pane IS the product over the ENTRY\u2019S distinct types
    assert.deepEqual(
      mapOf(defPane.groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) }))),
      mapOf(FORM_EX_DEF),
      `every rendered defence \u00D7n equals \u220F typeChart[attacker][ownType] over the FORM's distinct types (${FORM_EX_TYPES.join('/')})`
    );
    // ASSERT — the offence pane is BEST-of-the-entry's-types (never the product)
    assert.deepEqual(
      mapOf(offPane.groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) }))),
      mapOf(FORM_EX_OFF),
      `every rendered offence \u00D7n equals the BEST of typeChart[ownType][defender] over the FORM's distinct types`
    );
    // ASSERT — the readout genuinely differs from the record's (the D6 case)
    assert.notDeepEqual(mapOf(FORM_EX_DEF), mapOf(defenceValuesOf(FORM_BASE_TYPES, 'ex')),
      `the fixture is a real D6 case: the form's defence over [${FORM_EX_TYPES.join('/')}] differs from its record's over [${FORM_BASE_TYPES.join('/')}]`);
    assert.equal(defPane.total, EX_TYPES.length, `the defence group counts still sum to N (${EX_TYPES.length})`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('the copy contract: the field label, both pane heads + notes, the group labels, and the field sits FIRST', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { errors, close, facts } = await readDetail(null, DEFENSIVE.id);
  try {
    assert.ok(facts.present, 'the #dex-f-matchups field renders (issue #179)');

    // ASSERT — the C1 copy strings, character-exact
    assert.equal(facts.label, FIELD_LABEL, 'the field label is "Type matchups" (C1)');
    assert.equal(facts.panes.length, 2, 'the readout renders two panes');
    assert.deepEqual(facts.panes.map((p) => p.head), [PANE_HEADS.off, PANE_HEADS.def], 'the two pane heads are the C1 strings (direction-correct wording — not harmonised)');
    assert.deepEqual(
      facts.panes.map((p) => p.note),
      [
        paneNoteOf('off', matchTypesOf(DEFENSIVE, 'ex').length),
        paneNoteOf('def', matchTypesOf(DEFENSIVE, 'ex').length),
      ],
      'a \u22652-type record carries the two product-rule notes'
    );
    assert.deepEqual(
      [...facts.panes[0].groups, ...facts.panes[1].groups].map((g) => g.label),
      [...expectedGroups(CHAR_EX_OFF, 'off'), ...expectedGroups(CHAR_EX_DEF, 'def')].map((g) => g.label),
      'every group label is one of the C1 labels, in order'
    );

    // ASSERT — the C2 DOM contract
    assert.equal(facts.fieldClass.split(' ')[0], 'dex-species__field', 'the readout lives in a .dex-species__field');
    assert.deepEqual(facts.panes.map((p) => p.role), ['group', 'group'], 'each pane is role="group"');
    assert.deepEqual(facts.panes.map((p) => p.ariaLabel), [PANE_HEADS.off, PANE_HEADS.def], 'each pane\u2019s accessible name is its own visible head (C2 requires an aria-label)');
    assert.equal(facts.thesisTag, 'P', 'each thesis line is a <p>');
    assert.equal(facts.svg, 0, 'the readout is markup, not a picture — no <svg> anywhere in the field');
    assert.equal(facts.imgs, 0, 'no images — every type is a text label');

    // ASSERT — D5: the field is the FIRST field of the detail body
    assert.equal(facts.isFirstChildOfBody, true, 'the matchups field is the first child of .dex-species__body — above Base stats (D5)');
    assert.equal(facts.precedesStats, true, 'the field precedes #dex-f-stats in the DOM');
    assert.equal(facts.firstChip, 'dex-f-matchups', 'the detail strip\u2019s FIRST chip is Type matchups');
    assert.equal(facts.chipLabels[0], FIELD_LABEL, 'the first chip is labelled with the field label');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('the thesis: both lines read "Super-effective against X of N types" / "Weak to Y of N types" with the derived X/Y/N', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { errors, close, facts } = await readDetail(null, DEFENSIVE.id);
  try {
    assert.ok(facts.present, 'the #dex-f-matchups field renders (issue #179)');
    assert.deepEqual(
      facts.thesis,
      thesisLinesOf(CHAR_EX_OFF, CHAR_EX_DEF),
      'the two thesis lines are the derived headline group counts over N = the active build\u2019s standard-type count'
    );
    // the thesis numbers ARE the two groups the panes head — derived, not restated
    const offHot = facts.panes[0].groups.find((g) => g.label === GROUP_LABELS.off[0]);
    const defHot = facts.panes[1].groups.find((g) => g.label === GROUP_LABELS.def[0]);
    assert.equal(facts.thesis[0], GROUP_LABELS.off[0] + ' against ' + offHot.count + ' of ' + EX_TYPES.length + ' types', 'thesis line 1 quotes the rendered Super-effective group count');
    assert.equal(facts.thesis[1], GROUP_LABELS.def[0] + ' to ' + defHot.count + ' of ' + EX_TYPES.length + ' types', 'thesis line 2 quotes the rendered Weak group count');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('\u00D70 immunity and empty-group omission: the Immune group is exactly the product-0 attackers, and no heading carries a count of 0', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { errors, close, facts } = await readDetail(null, DEFENSIVE.id);
  try {
    assert.ok(facts.present, 'the #dex-f-matchups field renders (issue #179)');

    // ARRANGE — the immunity derived from the matrix: the product is 0 iff
    // either own type is immune to the attacker
    const immune = CHAR_EX_DEF.filter((e) => e.mult === 0).map((e) => e.type);
    assert.ok(immune.length > 0, 'the fixture has at least one immunity to assert');
    const defImmune = facts.panes[1].groups.find((g) => g.label === GROUP_LABELS.def[3]);
    assert.ok(defImmune, `the Immune group renders for the ${immune.length} derived immunity(ies)`);
    assert.deepEqual(defImmune.cells.map((c) => c.type), immune, 'the Immune group holds EXACTLY the product-0 attackers (the product is 0 iff either type is immune)');
    assert.deepEqual(defImmune.cells.map((c) => c.mult), immune.map(() => '\u00D70'), 'every immunity reads \u00D70');

    // ASSERT — no empty group renders as a dead heading, in either pane
    assert.equal(facts.panes[0].emptyHeadings, 0, 'the offence pane renders no group with a count of 0');
    assert.equal(facts.panes[1].emptyHeadings, 0, 'the defence pane renders no group with a count of 0');
    assert.ok(!facts.panes[0].groups.some((g) => g.label === GROUP_LABELS.off[3]), 'the empty "No effect" bin renders NO heading at all');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('mono-type invariant (behaviour-matrix row 4): a single-type read is the plain chart column — never squared (Vanilla mawile)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { errors, close, facts } = await readDetail('vanilla', MONO.id);
  try {
    assert.ok(facts.present, 'the #dex-f-matchups field renders under Vanilla (issue #179)');

    // ASSERT — the defence is the plain Steel column (the record is
    // single-type under Vanilla), so no square and no \u00D74/\u00D70.25 glyph
    const defPane = facts.panes[1];
    const rendered = mapOf(defPane.groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) })));
    assert.deepEqual(rendered, mapOf(MAW_VAN_DEF), 'the Vanilla defence map is the derived product over the DISTINCT types (one type here)');
    assert.deepEqual(
      rendered,
      mapOf(MAW_VAN_DEF.map((e) => ({ type: e.type, mult: multOf('vanilla', e.type, matchTypesOf(MONO, 'vanilla')[0]) }))),
      'and it IS the plain chart column — a squared mono defence would read \u00D74/\u00D70.25 here'
    );
    // the squaring signature, across BOTH panes: \u00D74 and \u00D70.25 need TWO
    // multiplying types, so neither may appear anywhere in a single-type read
    const allMult = facts.panes.flatMap((p) => p.rendered);
    assert.ok(!allMult.includes('\u00D74'), 'no \u00D74 renders anywhere in a single-type read (a squared mono defence)');
    assert.ok(!allMult.includes('\u00D70.25'), 'no \u00D70.25 renders anywhere in a single-type read (a squared mono defence)');
    assert.deepEqual(
      [...new Set(allMult)].sort(),
      [...new Set(MAW_VAN_DEF.map((e) => '\u00D7' + e.mult))].sort(),
      'the only multipliers that render are the plain column\u2019s own values'
    );

    // ASSERT — the 1-type note replaces both product notes, and N is 17
    assert.deepEqual(
      facts.panes.map((p) => p.note),
      [paneNoteOf('off', 1), paneNoteOf('def', 1)],
      'a single-type record carries the 1-type note in BOTH panes'
    );
    assert.deepEqual(facts.thesis, thesisLinesOf(offenceValuesOf(matchTypesOf(MONO, 'vanilla'), 'vanilla'), MAW_VAN_DEF), 'the thesis runs over N = 17 under Vanilla');
    assert.ok(facts.thesis[0].endsWith('of ' + VAN_TYPES.length + ' types'), 'N is the Vanilla standard-type count');
    assert.equal(defPane.total, VAN_TYPES.length, 'the Vanilla group counts sum to 17');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('both builds: N is 18 / 17 and the counts move only where the two Steel drift cells land (scizor)', async (t) => {
  if (skipIfNoPlaywright(t)) return;

  const ex = await readDetail(null, DRIFTER.id);
  const van = await readDetail('vanilla', DRIFTER.id);
  try {
    assert.ok(ex.facts.present && van.facts.present, 'the field renders in both builds');

    // ASSERT — each build renders ITS OWN chart, derived independently
    const readMap = (facts) => mapOf(facts.panes[1].groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) })));
    assert.deepEqual(readMap(ex.facts), mapOf(DRIFT_EX), `EX renders the 18-attacker product map (N = ${EX_TYPES.length})`);
    assert.deepEqual(readMap(van.facts), mapOf(DRIFT_VAN), `Vanilla renders the 17-attacker product map (N = ${VAN_TYPES.length})`);
    assert.ok(ex.facts.thesis[0].endsWith('of ' + EX_TYPES.length + ' types'), 'EX: N is 18');
    assert.ok(van.facts.thesis[0].endsWith('of ' + VAN_TYPES.length + ' types'), 'Vanilla: N is 17 (no Fairy)');

    // ASSERT — the map moves on exactly the drift-derived attacker rows, and
    // the group counts move only in the bins those moved values land in
    const exMap = readMap(ex.facts);
    const vanMap = readMap(van.facts);
    const moved = EX_TYPES.filter((type) => type in vanMap && exMap[type] !== vanMap[type]);
    assert.deepEqual(moved, DRIFT_MOVED, `the rows that move are the drifting cells\u2019 attackers (${DRIFT_CELLS.map((c) => c[0] + '\u2192' + c[1] + ': \u00D7' + c[2] + ' EX / \u00D7' + c[3] + ' Vanilla').join(', ')})`);
    for (const type of moved) {
      const cell = DRIFT_CELLS.find((c) => c[0] === type);
      assert.equal(exMap[type], cell[2], `EX reads \u00D7${cell[2]} for the ${type} row`);
      assert.equal(vanMap[type], cell[3], `Vanilla reads \u00D7${cell[3]} for the ${type} row`);
    }
    const countOf = (facts, label) => {
      const g = facts.panes[1].groups.find((x) => x.label === label);
      return g ? Number(g.count) : 0;
    };
    let movedBins = 0;
    for (const label of GROUP_LABELS.def) {
      if (countOf(ex.facts, label) === countOf(van.facts, label)) continue;
      const binIdx = GROUP_LABELS.def.indexOf(label);
      assert.ok(
        moved.some((type) => binOf(exMap[type]) === binIdx || binOf(vanMap[type]) === binIdx),
        `the ${label} count moved only because a drifting value sits in that bin`
      );
      movedBins++;
    }
    assert.ok(movedBins > 0, 'the defence group counts differ between the builds');

    // ASSERT — the same record with no drifting type moves nowhere but by N
    const charEx = await readDetail(null, DEFENSIVE.id);
    const charVan = await readDetail('vanilla', DEFENSIVE.id);
    try {
      const cEx = mapOf(charEx.facts.panes[1].groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) })));
      const cVan = mapOf(charVan.facts.panes[1].groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) })));
      assert.deepEqual(cVan, mapOf(CHAR_VAN_DEF), 'Vanilla charizard renders the 17-attacker map');
      assert.deepEqual(
        EX_TYPES.filter((type) => type in cVan).filter((type) => cEx[type] !== cVan[type]),
        [],
        'a record with no Ghost/Dark type moves on no defender — the drift is the ONLY chart difference'
      );
    } finally {
      await charEx.close();
      await charVan.close();
    }
    assert.deepEqual([...ex.errors, ...van.errors], [], `unexpected page errors: ${[...ex.errors, ...van.errors].join('; ')}`);
  } finally {
    await ex.close();
    await van.close();
  }
});

/** Read the group ladder's LAYOUT (self-contained: the DOM and nothing else —
 *  page.evaluate serialises it into the page). The reference gap is the pane's
 *  OWN computed row-gap, so no pixel literal is mirrored from the sheet. */
function readLadderGaps() {
  const field = document.getElementById('dex-f-matchups');
  if (!field) return { present: false };
  const px = (v) => Math.round(parseFloat(v) * 100) / 100;
  return {
    present: true,
    width: window.innerWidth,
    panes: [...field.querySelectorAll('.dex-match__pane')].map((pane) => {
      const ladder = pane.querySelector('.dex-match__groups');
      const blocks = [...pane.querySelectorAll('.dex-match__group')];
      const gaps = [];
      for (let i = 1; i < blocks.length; i++) {
        gaps.push(px(blocks[i].getBoundingClientRect().top - blocks[i - 1].getBoundingClientRect().bottom));
      }
      return {
        ladderDisplay: ladder ? getComputedStyle(ladder).display : null,
        ladderRowGap: ladder ? getComputedStyle(ladder).rowGap : null,
        paneRowGap: getComputedStyle(pane).rowGap,
        blocks: blocks.length,
        gaps,
      };
    }),
  };
}

test('the group ladder separates: adjacent .dex-match__group blocks stand apart by the readout\u2019s own structural gap (360px)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' + DETAIL_HASH(DEFENSIVE.id), width: 360 });
  try {
    const facts = await page.evaluate(readLadderGaps);
    assert.ok(facts.present, 'the #dex-f-matchups field renders in the species detail');
    assert.equal(facts.width, 360, 'measured at the 360px contract width — the width where an undifferentiated ladder hurts most');

    for (const pane of facts.panes) {
      // ARRANGE — the fixture renders ≥2 groups per pane, so there IS an
      // adjacency to measure (derived from the data, never assumed)
      assert.ok(pane.blocks >= 2, `a pane renders at least two .dex-match__group blocks to separate (${pane.blocks})`);
      assert.equal(pane.gaps.length, pane.blocks - 1, 'every adjacent pair of group blocks is measured');

      // ASSERT — the ladder is LAID OUT, not a plain block: `display: block`
      // reports row-gap "normal", and base.css's `* { margin: 0 }` reset then
      // leaves adjacent groups butting together at 0px.
      assert.notEqual(pane.ladderRowGap, 'normal', `the .dex-match__groups ladder is laid out (computed row-gap "${pane.ladderRowGap}", display ${pane.ladderDisplay}) — an unstyled block ladder reports "normal" and separates its groups by 0px`);

      // ASSERT — and the measured separation IS the readout's own structural
      // gap (the .dex-match__pane grid's row-gap), the token every other
      // structural gap in the component uses. The expectation is DERIVED from
      // the sheet, so the assertion reads "the ladder keeps the rhythm", not
      // a mirrored pixel literal.
      const ref = parseFloat(pane.paneRowGap);
      assert.ok(ref > 0, `the pane\u2019s own structural gap is a real pixel value (${pane.paneRowGap})`);
      pane.gaps.forEach((gap, i) => {
        assert.equal(gap, ref, `the gap between group block ${i} and ${i + 1} is the component\u2019s structural gap (${ref}px, measured ${gap}px) — 0px would let a group heading land on the group above\u2019s last chip cell`);
      });
    }
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
/* --- the OVERVIEW LENS (the second surface, D1/D5/D7) ---------------------
 * The lens reuses the SAME renderer with the subject set to [T], so every
 * value below is still derived from the raw matrix — the row for offence,
 * the column for defence — and the only new literals are the contract's own
 * (the group's aria-label, the two lens notes). */

/** Read the whole `#dex-typechart` lens section (self-contained: only the
 *  DOM and its arguments — page.evaluate serialises it into the page). */
function readLens(firstProseId) {
  const section = document.getElementById('dex-typechart');
  if (!section) return { present: false };
  const txt = (el, sel) => {
    const n = el && el.querySelector(sel);
    return n ? (n.textContent || '').trim() : null;
  };
  const host = document.getElementById('dex-match-panes');
  const readPane = (pane) => ({
    role: pane.getAttribute('role'),
    ariaLabel: pane.getAttribute('aria-label'),
    head: txt(pane, '.dex-match__head'),
    note: txt(pane, '.dex-match__note'),
    groups: [...pane.querySelectorAll('.dex-match__group')].map((g) => ({
      label: txt(g, '.dex-match__glabel'),
      count: txt(g, '.dex-match__count'),
      cells: [...g.querySelectorAll('.dex-match__cell')].map((c) => ({
        chip: c.querySelector('.chip') ? c.querySelector('.chip').outerHTML : null,
        type: txt(c, '.chip'),
        mult: txt(c, '.dex-match__mult'),
      })),
      total: (() => {
        const n = txt(g, '.dex-match__count');
        return /^\d+$/.test(n || '') ? Number(n) : NaN;
      })(),
    })),
  });
  const btnRow = section.querySelector('.dex-match__btns');
  const thesisHost = document.getElementById('dex-match-thesis');
  const browse = document.getElementById('dex-browse');
  const firstProse = document.getElementById(firstProseId);
  return {
    present: true,
    tag: section.tagName,
    heading: txt(section, 'h2'),
    inOverview: !!section.closest('#dex-overview'),
    /* both directions read the SAME way: X.compareDocumentPosition(Y) &
     * FOLLOWING means Y comes AFTER X. afterBrowse = the section follows the
     * grid; beforeProse = the first prose block follows the section. */
    afterBrowse: !!(browse && browse.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING),
    beforeProse: !!(firstProse && section.compareDocumentPosition(firstProse) & Node.DOCUMENT_POSITION_FOLLOWING),
    stripHrefs: [...document.querySelectorAll('#dex-overview .section-nav a')].map((a) => a.getAttribute('href')),
    group: btnRow ? { role: btnRow.getAttribute('role'), ariaLabel: btnRow.getAttribute('aria-label') } : null,
    btns: [...section.querySelectorAll('.dex-match__btn')].map((b) => ({
      tag: b.tagName,
      type: b.getAttribute('data-type'),
      text: (b.textContent || '').trim(),
      pressed: b.getAttribute('aria-pressed'),
      cls: b.className,
      inBtnsRow: !!(btnRow && btnRow.contains(b)),
    })),
    thesis: thesisHost ? [...thesisHost.querySelectorAll('.dex-match__tline')].map((p) => (p.textContent || '').trim()) : [],
    thesisIsSelf: thesisHost ? thesisHost.classList.contains('dex-match__thesis') : null,
    panesIsSelf: host ? host.classList.contains('dex-match__panes') : null,
    panes: host ? [...host.querySelectorAll('.dex-match__pane')].map(readPane) : [],
    btnsInsideSwapped: !!(btnRow && (host ? host.contains(btnRow) : false)) || !!(btnRow && thesisHost && thesisHost.contains(btnRow)),
    // the absence pins (C5): the deleted heatmap must leave no trace here
    svg: section.querySelectorAll('svg').length,
    tcCells: section.querySelectorAll('.dex-typechart__cell').length,
    tcNodes: section.querySelectorAll('[class*="dex-typechart"]').length,
    speciesSelect: !!document.getElementById('dex-typechart-species'),
    floors480: [...section.querySelectorAll('*')]
      .filter((el) => getComputedStyle(el).minWidth === '480px')
      .map((el) => el.getAttribute('class') || el.tagName),
    filterValue: (document.getElementById('dex-type') || {}).value,
  };
}

/** The pane's rendered {type: mult} map (the ×-glyph stripped). */
const paneMap = (pane) => mapOf(pane.groups.flatMap((g) => g.cells).map((c) => ({ type: c.type, mult: Number(c.mult.replace('\u00D7', '')) })));
const pressedType = (facts) => {
  const on = facts.btns.filter((b) => b.pressed === 'true');
  return on.length === 1 ? on[0].type : null;
};

test('the overview lens: one aria-pressed button per typeOptions() type, in chart order, 18 EX / 17 Vanilla', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const ex = await openPage({ path: 'pokedex.html' });
  const van = await openPage({ path: 'pokedex.html', version: 'vanilla' });
  try {
    for (const [ctx, version, types] of [
      [ex, 'ex', EX_TYPES],
      [van, 'vanilla', VAN_TYPES],
    ]) {
      const facts = await ctx.page.evaluate(readLens, FIRST_PROSE_ID);
      assert.ok(facts.present, `the #dex-typechart lens renders under ${version} (the section id is the public anchor — D5)`);
      assert.equal(facts.tag, 'SECTION', 'the lens is the overview\u2019s <section>');
      assert.equal(facts.heading, FIELD_LABEL, `the section is headed "${FIELD_LABEL}" (C1) under ${version}`);

      // ASSERT — D7: the region filter's toggle-button idiom, not a combobox
      assert.deepEqual(facts.group, { role: 'group', ariaLabel: LENS_GROUP_LABEL }, 'the button row is role="group" labelled "Choose a type" (C1)');
      assert.deepEqual(facts.btns.map((b) => b.type), types, `one button per typeOptions() type, in chart order (${types.length} under ${version})`);
      assert.deepEqual(facts.btns.map((b) => b.tag), types.map(() => 'BUTTON'), 'native <button> — Enter/Space activate it, no roving focus needed');
      assert.deepEqual(facts.btns.map((b) => b.text), types, 'the button\u2019s label IS the type name, so colour never carries the identity');
      for (const b of facts.btns) {
        const cls = b.cls.split(' ');
        assert.ok(cls.includes('chip'), `the ${b.type} button reuses the contract .chip`);
        assert.ok(cls.includes('dex-match__btn'), `the ${b.type} button carries .dex-match__btn`);
        assert.ok(cls.includes('chip--' + b.type.toLowerCase()), `the ${b.type} button carries the sanctioned .chip--<type> token fill (\u00a72)`);
        assert.equal(b.inBtnsRow, true, `the ${b.type} button lives inside the .dex-match__btns row`);
      }

      // ASSERT — exactly one pressed, and the default subject is typeOptions()[0]
      assert.equal(facts.btns.filter((b) => b.pressed === 'true').length, 1, `exactly one button is aria-pressed under ${version}`);
      assert.equal(pressedType(facts), types[0], `the lens opens on typeOptions()[0] (${types[0]})`);

      // ASSERT — risk 5: the button row is OUTSIDE both swap targets, so a
      // click can never destroy the node that holds focus
      assert.equal(facts.btnsInsideSwapped, false, 'the button row is neither inside #dex-match-panes nor #dex-match-thesis');
      assert.equal(facts.thesisIsSelf, true, '#dex-match-thesis IS the .dex-match__thesis node');
      assert.equal(facts.panesIsSelf, true, '#dex-match-panes IS the .dex-match__panes node');
    }
    assert.deepEqual([...ex.errors, ...van.errors], [], `unexpected page errors: ${[...ex.errors, ...van.errors].join('; ')}`);
  } finally {
    await ex.close();
    await van.close();
  }
});

test('the lens sits between the grid and the prose (D5), and the overview strip reads Grid \u00B7 Type matchups \u00B7 \u2026', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    const facts = await page.evaluate(readLens, FIRST_PROSE_ID);
    assert.ok(facts.present, 'the lens section renders');
    assert.equal(facts.inOverview, true, 'the lens is inside #dex-overview — it hides with the overview while a detail is open (the hidden-not-unrendered invariant)');
    assert.equal(facts.afterBrowse, true, 'the lens sits AFTER the browse section (#dex-browse)');
    assert.equal(facts.beforeProse, true, `the lens sits BEFORE the first prose block (#${FIRST_PROSE_ID}) — the feature is no longer buried at the foot of the page (D5)`);
    assert.deepEqual(facts.stripHrefs, STRIP_HREFS, 'the overview strip reads Grid \u00B7 Type matchups \u00B7 the prose blocks, in data order');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('the heatmap is gone (C5): no <svg>, no .dex-typechart__* node, no species <select>, no 480px floor', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const ex = await openPage({ path: 'pokedex.html' });
  const van = await openPage({ path: 'pokedex.html', version: 'vanilla' });
  try {
    for (const [ctx, version] of [
      [ex, 'ex'],
      [van, 'vanilla'],
    ]) {
      const facts = await ctx.page.evaluate(readLens, FIRST_PROSE_ID);
      assert.ok(facts.present, `the lens renders under ${version}`);
      assert.equal(facts.svg, 0, `no <svg> anywhere inside #dex-typechart under ${version} — the readout is markup, not a picture`);
      assert.equal(facts.tcCells, 0, `no .dex-typechart__cell under ${version} — the 324/289-cell grid is deleted, not restyled`);
      assert.equal(facts.tcNodes, 0, `no .dex-typechart* node survives under ${version}`);
      assert.equal(facts.speciesSelect, false, `the 1026-option species <select> is gone under ${version} (#179\u2019s first complaint)`);
      assert.deepEqual(facts.floors480, [], `nothing inside the lens forces a 480px floor under ${version} — the honest-at-360px contract`);
    }

    // ASSERT — the served CSS carries neither the old block nor its 480px floor
    const css = await ex.page.evaluate(async () => {
      const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href);
      const sheets = await Promise.all(links.map(async (href) => (await fetch(href)).text()));
      return sheets.join('\n');
    });
    assert.ok(!/min-width:\s*480px/.test(css), 'no min-width: 480px rule remains in the served CSS (D8 — the magic number is deleted with the grid)');
    assert.ok(!/\.dex-typechart/.test(css), 'the whole .dex-typechart* CSS block is deleted, its block comment included (C5)');
    assert.deepEqual([...ex.errors, ...van.errors], [], `unexpected page errors: ${[...ex.errors, ...van.errors].join('; ')}`);
  } finally {
    await ex.close();
    await van.close();
  }
});

test('clicking a lens button swaps the readout: offence is the chart ROW, defence the COLUMN — every type', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    for (const type of EX_TYPES) {
      const label = `the ${type} lens`;
      await page.click(LENS_BTN(type));
      const facts = await page.evaluate(readLens, FIRST_PROSE_ID);

      // ASSERT — behaviour-matrix row 9: the click moves the selection and
      // the two partial swaps carry the new subject
      assert.equal(facts.btns.filter((b) => b.pressed === 'true').length, 1, `${label}: still exactly one pressed button`);
      assert.equal(pressedType(facts), type, `${label}: the clicked button is the pressed one`);

      // ASSERT — D1: the SAME readout with the subject set to [T]. Offence is
      // the row, defence the column, both recomputed here cell by cell.
      assert.equal(facts.panes.length, 2, `${label}: two panes`);
      assert.deepEqual(paneMap(facts.panes[0]), mapOf(lensOffOf('ex', type)), `${label}: every rendered offence \u00D7n equals typeChart[${type}][defender]`);
      assert.deepEqual(paneMap(facts.panes[1]), mapOf(lensDefOf('ex', type)), `${label}: every rendered defence \u00D7n equals typeChart[attacker][${type}]`);
      assert.deepEqual(facts.panes.map((p) => p.head), [PANE_HEADS.off, PANE_HEADS.def], `${label}: the shared pane heads`);
      assert.deepEqual(facts.panes.map((p) => p.note), [lensNoteOf('off', type), lensNoteOf('def', type)], `${label}: the two lens notes name the subject`);
      assert.deepEqual(facts.thesis, thesisLinesOf(lensOffOf('ex', type), lensDefOf('ex', type)), `${label}: the thesis quotes the derived headline counts`);

      // ASSERT — measurement 5: the group counts still sum to N
      for (const pane of facts.panes) {
        assert.equal(pane.groups.reduce((n, g) => n + g.total, 0), EX_TYPES.length, `${label}: the group counts sum to N (${EX_TYPES.length})`);
      }
      // ASSERT — behaviour-matrix row 1: one type can never reach \u00D74 / \u00D70.25
      const rendered = facts.panes.flatMap((p) => p.groups.flatMap((g) => g.cells).map((c) => c.mult));
      assert.ok(!rendered.includes('\u00D74'), `${label}: no \u00D74 in a one-type readout`);
      assert.ok(!rendered.includes('\u00D70.25'), `${label}: no \u00D70.25 in a one-type readout`);
      assert.equal(rendered.length, EX_TYPES.length * 2, `${label}: both panes cover all ${EX_TYPES.length} types`);
    }

    // ASSERT — the click subject with the richest row, spelled out group by group
    await page.click(LENS_BTN(LENS_CLICK));
    const facts = await page.evaluate(readLens, FIRST_PROSE_ID);
    const offGroups = expectedGroups(lensOffOf('ex', LENS_CLICK), 'off');
    const defGroups = expectedGroups(lensDefOf('ex', LENS_CLICK), 'def');
    assert.deepEqual(facts.panes[0].groups.map((g) => g.label), offGroups.map((g) => g.label), `the ${LENS_CLICK} offence groups render in C1\u2019s order, empty bins omitted`);
    assert.deepEqual(facts.panes[1].groups.map((g) => g.label), defGroups.map((g) => g.label), `the ${LENS_CLICK} defence groups render in C1\u2019s order, empty bins omitted`);
    for (const exp of offGroups) {
      const got = facts.panes[0].groups.find((g) => g.label === exp.label);
      assert.deepEqual(got.cells.map((c) => c.type + '\u00D7' + c.mult.replace('\u00D7', '')), exp.cells.map((c) => c.type + '\u00D7' + c.mult), `the ${LENS_CLICK} ${exp.label} group is the derived cell list`);
    }
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('focus and keyboard survive a lens click (risk 5): the clicked button keeps document.activeElement', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    // ARRANGE — mark the buttons so a full re-render (which would rebuild
    // them) is detectable, then really click one
    await page.evaluate(() => {
      document.querySelectorAll('.dex-match__btn').forEach((b, i) => {
        b.setAttribute('data-probe', String(i));
      });
    });
    await page.click(LENS_BTN(LENS_CLICK));
    const after = await page.evaluate(() => {
      const el = document.activeElement;
      const row = document.querySelector('.dex-match__btns');
      return {
        tag: el ? el.tagName : null,
        type: el && el.getAttribute ? el.getAttribute('data-type') : null,
        pressed: el && el.getAttribute ? el.getAttribute('aria-pressed') : null,
        inRow: !!(row && el && row.contains(el)),
        probed: document.querySelectorAll('.dex-match__btn[data-probe]').length,
      };
    });
    assert.equal(after.tag, 'BUTTON', 'the clicked lens button still holds document.activeElement — the swap did not destroy it');
    assert.equal(after.type, LENS_CLICK, `focus is on the ${LENS_CLICK} button`);
    assert.equal(after.pressed, 'true', 'and it is the pressed one');
    assert.equal(after.inRow, true, 'it is still inside the .dex-match__btns row');
    assert.equal(after.probed, EX_TYPES.length, `the buttons were NOT re-created — all ${EX_TYPES.length} keep their node identity`);

    // ACT/ASSERT — keyboard: Tab-focus + Enter activates it (native <button>)
    const other = EX_TYPES.find((type) => type !== LENS_CLICK && type !== EX_TYPES[0]);
    await page.focus(LENS_BTN(other));
    await page.keyboard.press('Enter');
    const viaKey = await page.evaluate(() => ({
      active: document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-type') : null,
    }));
    assert.equal(viaKey.active, other, `Enter on the focused ${other} button selects it (measurement 8 — keyboard reachability)`);
    const facts = await page.evaluate(readLens, FIRST_PROSE_ID);
    assert.equal(pressedType(facts), other, 'the keyboard pick moved the selection');
    assert.deepEqual(paneMap(facts.panes[0]), mapOf(lensOffOf('ex', other)), 'and the readout follows it');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('the grid\u2019s type filter selects the type in the lens, and the lens never writes back (rows 10 + 11)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    // ACT — row 10: set the grid filter to a standard type
    await page.selectOption('#dex-type', FILTER_PICK);
    const coupled = await page.evaluate(readLens, FIRST_PROSE_ID);
    assert.equal(coupled.filterValue, FILTER_PICK, 'the grid filter holds the pick');
    assert.equal(pressedType(coupled), FILTER_PICK, `setting the grid filter to ${FILTER_PICK} selects it in the lens (behaviour-matrix row 10)`);
    assert.deepEqual(paneMap(coupled.panes[0]), mapOf(lensOffOf('ex', FILTER_PICK)), `the ${FILTER_PICK} lens readout follows the filter`);

    // ACT — row 11: back to "All types" must NOT reset the lens
    await page.selectOption('#dex-type', 'all');
    const after = await page.evaluate(readLens, FIRST_PROSE_ID);
    assert.equal(after.filterValue, 'all', 'the grid filter is back to "All types"');
    assert.equal(pressedType(after), FILTER_PICK, `picking "All types" leaves the lens alone (row 11 — no reset)`);
    assert.deepEqual(paneMap(after.panes[0]), mapOf(lensOffOf('ex', FILTER_PICK)), 'and the lens readout is untouched');

    // ASSERT — the coupling is ONE-WAY: a lens click never rewrites the filter
    await page.click(LENS_BTN(EX_TYPES[0]));
    const back = await page.evaluate(readLens, FIRST_PROSE_ID);
    assert.equal(back.filterValue, 'all', 'clicking a lens button does NOT change the grid filter (D7 — the reverse would be presumptuous)');
    assert.equal(pressedType(back), EX_TYPES[0], 'the lens moved on its own');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('a version toggle resolves the lens to a type the new build has (row 12)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    // ARRANGE — select the EX-only type in the lens
    await page.click(LENS_BTN(EX_ONLY_TYPE));
    assert.equal(pressedType(await page.evaluate(readLens, FIRST_PROSE_ID)), EX_ONLY_TYPE, `the lens holds the EX-only ${EX_ONLY_TYPE}`);

    // ACT — the live toggle to Vanilla
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      (n) => (document.getElementById('dex-count') ? document.getElementById('dex-count').textContent : '').includes(n + ' entries'),
      VANILLA_ENTRIES,
      { timeout: SETTLE_TIMEOUT_MS }
    );

    // ASSERT — the re-rendered lens resolves to a type Vanilla offers
    const facts = await page.evaluate(readLens, FIRST_PROSE_ID);
    assert.deepEqual(facts.btns.map((b) => b.type), VAN_TYPES, 'the re-rendered lens offers the Vanilla types (no Fairy)');
    const resolved = pressedType(facts);
    assert.ok(resolved !== null && VAN_TYPES.includes(resolved), `the lens resolved to a type present in the new build (got ${resolved})`);
    assert.deepEqual(paneMap(facts.panes[0]), mapOf(lensOffOf('vanilla', resolved)), 'and its readout is the Vanilla chart\u2019s row for that type');
    assert.deepEqual(paneMap(facts.panes[1]), mapOf(lensDefOf('vanilla', resolved)), 'and the Vanilla chart\u2019s column');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
