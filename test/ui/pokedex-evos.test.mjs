/**
 * Playwright suite for the Pokedex evolution field (issue #97): the
 * in-game Pokédex's own display — the raw evolution tables run through
 * the game's `Rogue_ModifyEvolution` rewrite, so a species carries one
 * `.dex-evo__branch` row per surviving branch (method caption + target
 * link), its own cell once on top, the prev row trailing the list, and
 * the forms that carry their own branches a `.dex-form__evo` line.
 *
 * (1) Eevee (EX, the default build): 8 branch rows — the full post-
 *     rewrite fan-out (seven stones + the Sylveon move-type evo) — each
 *     row a method caption + a hash-linked target cell, the current cell
 *     "Eevee" on top, no prev row;
 * (2) the live version toggle re-scopes the same open detail to the
 *     Vanilla overlay: 5 rows (no Sylveon, the one-word Thunderstone);
 * (3) Vanilla Golbat: the friendship rewrite's result — a
 *     "Level up at 30" branch to Crobat with the Zubat prev row;
 * (4) Quilava: the two Typhlosion branches — the level-36 record and the
 *     Hisui artefact branch showing the form name ("Hisuian Typhlosion
 *     (Hisuian)") beside the plain record name;
 * (5) Runerigus: the form-sourced prev row shows the Galarian Yamask
 *     form name; (6) forms with their own branches: the Basculin (White
 *     Striped) form block carries the 2 gender branches and the Galarian
 *     Yamask form block its single level-34 Runerigus row
 *     (data/pokedex.json form.evo — the rewrite is keyed by the species
 *     value held).
 *
 * Issue #178 — the direction is STATED, never implied (every row carries
 * a `.dex-evo__dir` label: "→ Evolves into" / "← Evolves from"), so a
 * terminal species or form can no longer read as an evolution source:
 * (7) the 4 terminal Florges flower forms state only "← Evolves from";
 * (8) each Floette flower form states "→ Evolves into" then
 *     "← Evolves from", and its caption carries the data's method with
 *     NO arrow (the row's single arrow lives in the label);
 * (9) the terminal Florges record field = its own cell + one from-row,
 *     under the unchanged "Evolutions" field label;
 * (10) Eevee's 8-way fan-out is all into-rows (no regression);
 * (11) Vanilla Golbat = one into-row then one from-row;
 * (12) one `.dex-evo__dir` per `.dex-evo__branch`, leading the row;
 * (13) the labelled Florges rows fit the 360px viewport.
 *
 * Every expected row count / method literal is derived from the
 * committed data/pokedex.json at load, not hardcoded (the two direction
 * LABELS are contract copy, not data — they are the literals under test).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dex = JSON.parse(readFileSync(path.join(root, 'data', 'pokedex.json'), 'utf8'));
const byId = new Map(dex.records.map((r) => [r.id, r]));

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the dist/ build too.
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

const SETTLE_TIMEOUT_MS = 10_000; // guard for the state waits below (a bound, not a sleep)

/* --- derived literals (data/pokedex.json, the active-build evo value) ------ */

/** The build's evo value: the vanilla overlay wins when it carries the
 *  field (an explicit null = "this build has no evo"), else the EX one. */
function evoOf(rec, version) {
  if (version === 'vanilla' && rec.vanilla && typeof rec.vanilla === 'object' && rec.vanilla.evo !== undefined) {
    return rec.vanilla.evo ?? null;
  }
  return rec.evo ?? null;
}
const branchCount = (evo) => (evo ? (evo.evos ? evo.evos.length : 0) + (evo.prev ? 1 : 0) : 0);

const EEVEE_REC = byId.get('eevee');
const EEVEE_EX_ROWS = branchCount(evoOf(EEVEE_REC, 'ex')); // 8 — the seven stones + the Sylveon evo
const EEVEE_VAN_ROWS = branchCount(evoOf(EEVEE_REC, 'vanilla')); // 5 — no Sylveon under Vanilla
const GOLBAT_VAN = evoOf(byId.get('golbat'), 'vanilla');
const GOLBAT_VAN_ROWS = branchCount(GOLBAT_VAN); // 2 — the Crobat branch + the Zubat prev
const GOLBAT_VAN_METHODS = GOLBAT_VAN.evos.map((e) => e.method); // the friendship→level-30 rewrite
const BASCULIN_WHITE = (byId.get('basculin').forms ?? []).find((f) => f.name === 'Basculin (White Striped)');
const BASCULIN_WHITE_ROWS = BASCULIN_WHITE.evo.evos.length; // 2 — the gender branches
const BASCULIN_WHITE_METHODS = BASCULIN_WHITE.evo.evos.map((e) => e.method);
const YAMASK_GALAR = (byId.get('yamask').forms ?? []).find((f) => f.name === 'Galarian Yamask (Galarian)');
const YAMASK_GALAR_METHODS = YAMASK_GALAR.evo.evos.map((e) => e.method); // the level-34 Runerigus
const QUILAVA = byId.get('quilava');
const QUILAVA_EX = evoOf(QUILAVA, 'ex');
const QUILAVA_EX_ROWS = branchCount(QUILAVA_EX); // 3 — the 2 typhlosion branches + the cyndaquil prev
const QUILAVA_FORM = (QUILAVA_EX.evos ?? []).find((e) => e.form)?.form; // the Hisui artefact branch's form name
const RUNERIGUS_PREV = byId.get('runerigus').evo?.prev ?? null; // the Galarian Yamask form-sourced prev

/* --- issue #178: the stated direction (derived from the same data) --------- */

/** The contract's direction copy + the class hooks (issue #178). CSS
 *  uppercases the label for display; textContent keeps this source case,
 *  which is what the assertions below compare. */
const DIR_INTO = '\u2192 Evolves into';
const DIR_FROM = '\u2190 Evolves from';
const dirClass = (dir) => ['dex-evo__dir', `dex-evo__dir--${dir}`].sort().join(' ');
const CLASS_INTO = dirClass('into');
const CLASS_FROM = dirClass('from');

/** An evo value whose only branch is a pre-evolution — the #178 defect
 *  class (a terminal entry whose sole evo copy used to read as forward). */
const prevOnly = (evo) => !!(evo && evo.prev && !(evo.evos ?? []).length);

/** The name a branch row's cell shows: the entry's `form` when the data
 *  names one, else the target record's display name (issue #97's rule). */
const cellName = (entry, version = 'ex') => {
  if (entry.form) return entry.form;
  const rec = byId.get(entry.id);
  return (version === 'vanilla' && rec.vanilla?.name) || rec.name;
};

const FLORGES = byId.get('florges');
const FLORGES_EX = evoOf(FLORGES, 'ex');
const FLORGES_ROWS = branchCount(FLORGES_EX); // 1 — the Floette prev row
/** the 4 terminal flower forms, each prev-only (the reported case) */
const FLORGES_PREV_FORMS = (FLORGES.forms ?? []).filter((f) => prevOnly(f.evo));
const FLORETTE = byId.get('floette');
/** the 4 flower forms that cross the Floette → Florges boundary (into + from) */
const FLORETTE_CROSS_FORMS = (FLORETTE.forms ?? []).filter((f) => f.evo?.evos?.length && f.evo.prev);
/** the forms with no evo value at all (Mega Floette) — no evo block */
const FLORETTE_EVOLESS_FORMS = (FLORETTE.forms ?? []).filter((f) => !f.evo);
const GOLBAT_VAN_INTO = (GOLBAT_VAN.evos ?? [])[0]; // Crobat
const GOLBAT_VAN_PREV = GOLBAT_VAN.prev; // Zubat
const EEVEE_EX_TARGETS = (evoOf(EEVEE_REC, 'ex').evos ?? []).map((e) => cellName(e));

/* --- shared helpers (all page-context functions must be self-contained: a
   page.evaluate() callback is serialised, so it can never close over this
   module's scope — the issue-#178 direction facts are therefore inlined in
   each helper below rather than shared) ------------------------------------- */

/* The direction facts each helper below reports per `.dex-evo__branch` row
 * (issue #178): `dirs` = the `.dex-evo__dir` label the row states, `dirClasses`
 * = the class hooks it carries, `methods` = the BARE method caption (the arrow
 * moved out of it into the label — the form helper is the only one that needs
 * it). The whole-detail one-label invariant (how many labels a row carries and
 * whether the label leads it) lives on `detailBranchFacts` alone, so it is
 * measured once over the record field AND every form block. A row with no
 * label reads null, so the pre-#178 render — direction implied by the arrow
 * position alone — fails every direction assertion. */

/** The detail's own evolution field (issue #97): the branch rows under
 *  .dex-species__field > .dex-evo (the per-form .dex-form__evo lines are
 *  a different container) + the current cell's name. */
const evoFacts = () => {
  const dir = (r) => r.querySelector('.dex-evo__dir');
  const caption = (r) => r.querySelector('.dex-evo__method');
  const panel = document.querySelector('.dex-species');
  if (!panel) return null;
  const field = panel.querySelector('.dex-species__field > .dex-evo');
  const rows = field ? [...field.querySelectorAll(':scope > .dex-evo__branch')] : [];
  const current = panel.querySelector('.dex-evo__cell--current .dex-evo__name');
  return {
    rows: rows.length,
    rowTexts: rows.map((r) => r.textContent.trim()),
    captionPerRow: rows.every((r) => caption(r) !== null),
    linkPerRow: rows.every((r) => r.querySelector('.dex-evo__cell') !== null),
    currentName: current ? current.textContent.trim() : null,
    dirs: rows.map((r) => (dir(r) ? dir(r).textContent.trim() : null)),
    dirClasses: rows.map((r) => (dir(r) ? [...dir(r).classList].sort().join(' ') : null)),
  };
};

/** The detail's per-form evo lines, keyed by the form's display name. */
const formEvoFacts = () => {
  const dir = (r) => r.querySelector('.dex-evo__dir');
  const caption = (r) => r.querySelector('.dex-evo__method');
  const out = {};
  for (const f of document.querySelectorAll('.dex-forms .dex-form')) {
    const name = (f.querySelector('.dex-form__name')?.textContent || '').trim();
    const rows = [...f.querySelectorAll('.dex-form__evo .dex-evo__branch')];
    out[name] = {
      rows: rows.length,
      rowTexts: rows.map((r) => r.textContent.trim()),
      dirs: rows.map((r) => (dir(r) ? dir(r).textContent.trim() : null)),
      dirClasses: rows.map((r) => (dir(r) ? [...dir(r).classList].sort().join(' ') : null)),
      methods: rows.map((r) => (caption(r) ? caption(r).textContent.trim() : null)),
    };
  }
  return out;
};

/** Every branch row the rendered detail carries — the record field AND all
 *  form blocks — for the one-labelled-row invariant (issue #178). */
const detailBranchFacts = () => {
  const rows = [...document.querySelectorAll('#dex-species .dex-evo__branch')];
  return {
    rows: rows.length,
    dirCounts: rows.map((r) => r.querySelectorAll('.dex-evo__dir').length),
    dirLeads: rows.map((r) => {
      const d = r.querySelector('.dex-evo__dir');
      return d !== null && r.firstElementChild === d;
    }),
  };
};

/** Deep-link a species detail and wait for its evo field to settle at
 *  `expectedRows` branch rows (0 = the field is absent — wait for the
 *  detail panel itself). */
async function openSpecies(page, id, expectedRows) {
  await page.evaluate((recId) => {
    window.location.hash = '#rec-pokedex-' + recId;
  }, id);
  await page.waitForFunction(
    (n) => {
      const panel = document.querySelector('.dex-species');
      if (!panel) return false;
      const field = panel.querySelector('.dex-species__field > .dex-evo');
      if (n === 0) return field === null;
      return field !== null && field.querySelectorAll(':scope > .dex-evo__branch').length === n;
    },
    expectedRows,
    { timeout: SETTLE_TIMEOUT_MS },
  );
}

test('pokedex.html (EX): Eevee’s detail shows its 8 post-rewrite branches as branch rows (own cell once, no prev row)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(EEVEE_EX_ROWS, 8, 'sanity: the derived Eevee EX branch count (data/pokedex.json eevee.evo.evos)');
    await openSpecies(page, 'eevee', EEVEE_EX_ROWS);
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, EEVEE_EX_ROWS, 'the eight Eevee branches render as branch rows');
    assert.equal(facts.currentName, 'Eevee', 'the record’s own cell renders once, on top');
    assert.equal(facts.captionPerRow, true, 'every branch row carries its mono method caption');
    assert.equal(facts.linkPerRow, true, 'every branch row carries its target cell');
    // the post-rewrite content: the artefact/stone methods + the Sylveon evo
    for (const id of ['jolteon', 'vaporeon', 'flareon', 'espeon', 'umbreon', 'leafeon', 'glaceon', 'sylveon']) {
      assert.ok(
        facts.rowTexts.some((txt) => txt.includes(byId.get(id).name)),
        `Eevee’s branch rows include the ${byId.get(id).name} target (data/pokedex.json eevee.evo.evos)`
      );
    }
    assert.ok(facts.rowTexts.some((txt) => txt.includes('Level up knowing a Fairy-type move')), 'the Sylveon move-type evo branch');
    // no prev row: Eevee has no pre-evolution (evoOf returns evos only)
    assert.equal(evoOf(EEVEE_REC, 'ex').prev, undefined, 'sanity: the data says no prev');
  } finally {
    await close();
  }
});

test('pokedex.html: the live version toggle re-scopes an open Eevee detail to the Vanilla overlay (5 rows)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(EEVEE_VAN_ROWS, 5, 'sanity: the derived Eevee Vanilla branch count (data/pokedex.json eevee.vanilla.evo)');
    await openSpecies(page, 'eevee', EEVEE_EX_ROWS);
    await page.click('.version-toggle__option[data-version="vanilla"]');
    await page.waitForFunction(
      (n) => {
        const panel = document.querySelector('.dex-species');
        const field = panel?.querySelector('.dex-species__field > .dex-evo');
        return field && field.querySelectorAll(':scope > .dex-evo__branch').length === n;
      },
      EEVEE_VAN_ROWS,
      { timeout: SETTLE_TIMEOUT_MS },
    );
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, EEVEE_VAN_ROWS, 'the Vanilla overlay shows its five branches');
    assert.equal(facts.currentName, 'Eevee', 'the detail stays open on the same species');
    assert.ok(facts.rowTexts.every((txt) => !txt.includes('Sylveon')), 'no Sylveon branch under Vanilla (the vanilla table has no such evo)');
    assert.ok(facts.rowTexts.some((txt) => txt.includes('Thunderstone')), 'the vanilla one-word Thunderstone method (data/pokedex.json eevee.vanilla.evo)');
  } finally {
    await close();
  }
});

test('pokedex.html (vanilla): Golbat’s detail shows the friendship rewrite as “Level up at 30” with the Zubat prev row', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html', version: 'vanilla' });
  try {
    await openSpecies(page, 'golbat', GOLBAT_VAN_ROWS);
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, GOLBAT_VAN_ROWS, 'the Crobat branch + the Zubat prev row');
    for (const method of GOLBAT_VAN_METHODS) {
      assert.ok(facts.rowTexts.some((txt) => txt.includes(method)), `the "${method}" branch caption (data/pokedex.json golbat.vanilla.evo)`);
    }
    assert.ok(facts.rowTexts.some((txt) => txt.includes(byId.get('zubat').name)), 'the prev row links Zubat');
  } finally {
    await close();
  }
});

test('pokedex.html (EX): Quilava’s detail shows both Typhlosion branches — the level-36 record and the Hisuian form name', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(QUILAVA_FORM, 'Hisuian Typhlosion (Hisuian)', 'sanity: the derived form name (data/pokedex.json quilava.evo)');
    await openSpecies(page, 'quilava', QUILAVA_EX_ROWS);
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, QUILAVA_EX_ROWS, 'the two typhlosion branches + the cyndaquil prev row');
    assert.ok(
      facts.rowTexts.some((txt) => txt.includes(QUILAVA_FORM)),
      `the Hisui artefact branch shows the form name “${QUILAVA_FORM}” (data/pokedex.json quilava.evo form)`,
    );
    assert.ok(
      facts.rowTexts.some((txt) => txt.includes(byId.get('typhlosion').name) && !txt.includes(QUILAVA_FORM)),
      'the level-36 branch shows the plain record name beside it',
    );
    assert.ok(facts.rowTexts.some((txt) => txt.includes(byId.get('cyndaquil').name)), 'the prev row links Cyndaquil');
  } finally {
    await close();
  }
});

test('pokedex.html (EX): Runerigus’ prev row shows the Galarian Yamask form name (the form-sourced pre-evolution)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(RUNERIGUS_PREV?.form, 'Galarian Yamask (Galarian)', 'sanity: the derived prev form name (data/pokedex.json runerigus.evo.prev)');
    await openSpecies(page, 'runerigus', 1); // evos none + the single prev row
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, 1, 'the single prev row');
    assert.ok(
      facts.rowTexts.some((txt) => txt.includes(RUNERIGUS_PREV.form) && txt.includes(RUNERIGUS_PREV.method)),
      `the prev row shows “${RUNERIGUS_PREV.form}” with its “${RUNERIGUS_PREV.method}” method (data/pokedex.json runerigus.evo.prev)`,
    );
  } finally {
    await close();
  }
});

test('pokedex.html (EX): the forms with their own branches render a .dex-form__evo line (Basculin White’s 2, Galarian Yamask’s 1)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(BASCULIN_WHITE_ROWS, 2, 'sanity: the derived Basculin (White Striped) branch count (data/pokedex.json basculin.forms)');
    await openSpecies(page, 'basculin', 0); // the record itself has no evo — the field is absent
    const forms = await page.evaluate(formEvoFacts);
    const hasField = await page.evaluate(() => document.querySelector('.dex-species .dex-species__field > .dex-evo') !== null);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(hasField, false, 'the basculin record (the red base) renders no evo field of its own');
    const white = forms['Basculin (White Striped)'];
    assert.ok(white, 'the Basculin (White Striped) form block renders');
    assert.equal(white.rows, BASCULIN_WHITE_ROWS, 'the form’s 2 gender branches render under its block');
    for (const method of BASCULIN_WHITE_METHODS) {
      assert.ok(white.rowTexts.some((txt) => txt.includes(method)), `the "${method}" form branch caption (data/pokedex.json basculin.forms)`);
    }

    await page.evaluate(() => {
      window.location.hash = '#rec-pokedex-yamask';
    });
    await page.waitForFunction(
      () => {
        const forms = [...document.querySelectorAll('.dex-forms .dex-form')];
        const y = forms.find((f) => (f.querySelector('.dex-form__name')?.textContent || '').trim() === 'Galarian Yamask (Galarian)');
        return y !== undefined && y.querySelectorAll('.dex-form__evo .dex-evo__branch').length > 0;
      },
      null,
      { timeout: SETTLE_TIMEOUT_MS },
    );
    const allForms = await page.evaluate(formEvoFacts);
    const yamask = allForms['Galarian Yamask (Galarian)'];
    assert.ok(yamask, 'the Galarian Yamask form block renders');
    for (const method of YAMASK_GALAR_METHODS) {
      assert.ok(yamask.rowTexts.some((txt) => txt.includes(method)), `the "${method}" form branch caption (data/pokedex.json yamask.forms)`);
    }
  } finally {
    await close();
  }
});

/* --- issue #178: the direction is stated per row --------------------------- */

test('pokedex.html (EX): each terminal Florges flower form states “← Evolves from” — no row may read as a forward evo', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    // ARRANGE — the 4 prev-only flower forms (the reported case: a terminal
    // form whose only evo copy used to be an arrow-trailing prev row)
    assert.equal(FLORGES_PREV_FORMS.length, 4, 'sanity: the derived prev-only flower forms (data/pokedex.json florges.forms)');
    await openSpecies(page, 'florges', FLORGES_ROWS);
    const forms = await page.evaluate(formEvoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    for (const f of FLORGES_PREV_FORMS) {
      const facts = forms[f.name];
      const prev = f.evo.prev;
      assert.ok(facts, `the ${f.name} form block renders`);
      assert.equal(facts.rows, 1, `${f.name}: its single prev row (data/pokedex.json ${f.name} form evo)`);
      assert.deepEqual(facts.dirs, [DIR_FROM], `${f.name}: the row states the backward direction`);
      assert.deepEqual(facts.dirClasses, [CLASS_FROM], `${f.name}: the row carries the --from hook`);
      assert.equal(facts.dirs.filter((d) => d === DIR_INTO).length, 0, `${f.name}: a terminal form has zero forward rows`);
      assert.ok(facts.rowTexts[0].includes(cellName(prev)), `${f.name}: the from-row cell shows “${cellName(prev)}”`);
      assert.ok(facts.rowTexts[0].includes(prev.method), `${f.name}: the from-row carries its “${prev.method}” method`);
    }
  } finally {
    await close();
  }
});

test('pokedex.html (EX): each Floette flower form states “→ Evolves into” then “← Evolves from”, the caption carrying no arrow', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(FLORETTE_CROSS_FORMS.length, 4, 'sanity: the derived Floette → Florges boundary forms (data/pokedex.json floette.forms)');
    await openSpecies(page, 'floette', branchCount(evoOf(FLORETTE, 'ex')));
    const forms = await page.evaluate(formEvoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    for (const f of FLORETTE_CROSS_FORMS) {
      const facts = forms[f.name];
      const into = f.evo.evos[0];
      const prev = f.evo.prev;
      assert.ok(facts, `the ${f.name} form block renders`);
      assert.equal(facts.rows, 2, `${f.name}: one into-row then one from-row`);
      assert.deepEqual(facts.dirs, [DIR_INTO, DIR_FROM], `${f.name}: the forward row leads, the backward row trails`);
      assert.deepEqual(facts.dirClasses, [CLASS_INTO, CLASS_FROM], `${f.name}: both rows carry their direction hook`);
      // the arrow moved out of .dex-evo__method into the label — the caption
      // is now byte-identical to the data's method text
      assert.deepEqual(facts.methods, [into.method, prev.method], `${f.name}: the captions are the bare data methods (no arrow)`);
      assert.ok(facts.rowTexts[0].includes(cellName(into)), `${f.name}: the into-row cell shows “${cellName(into)}”`);
      assert.ok(facts.rowTexts[1].includes(cellName(prev)), `${f.name}: the from-row cell shows “${cellName(prev)}”`);
    }
    for (const f of FLORETTE_EVOLESS_FORMS) {
      assert.equal(forms[f.name]?.rows, 0, `the ${f.name} form (no evo in the data) renders no evo row`);
    }
  } finally {
    await close();
  }
});

test('pokedex.html (EX): the terminal Florges record field is its own cell + one from-row under the unchanged “Evolutions” label', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(FLORGES_ROWS, 1, 'sanity: the derived Florges record branch count (data/pokedex.json florges.evo)');
    await openSpecies(page, 'florges', FLORGES_ROWS);
    const facts = await page.evaluate(evoFacts);
    const fieldLabel = await page.evaluate(() => (document.querySelector('#dex-f-evos .field-label')?.textContent || '').trim());
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, FLORGES_ROWS, 'the record field carries exactly one row');
    assert.equal(facts.currentName, FLORGES.name, 'the record’s own cell renders once, on top');
    assert.deepEqual(facts.dirs, [DIR_FROM], 'the terminal record’s only row states the backward direction');
    assert.deepEqual(facts.dirClasses, [CLASS_FROM], 'the terminal record’s only row carries the --from hook');
    assert.equal(facts.dirs.filter((d) => d === DIR_INTO).length, 0, 'a terminal record has zero forward rows');
    assert.equal(fieldLabel, 'Evolutions', 'the field label is unchanged (the detail-nav chip contract)');
  } finally {
    await close();
  }
});

test('pokedex.html (EX): Eevee’s 8-way fan-out stays eight forward rows (no regression from the labels)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    assert.equal(EEVEE_EX_ROWS, 8, 'sanity: the derived Eevee EX branch count (data/pokedex.json eevee.evo.evos)');
    await openSpecies(page, 'eevee', EEVEE_EX_ROWS);
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, EEVEE_EX_ROWS, 'the eight branches still render');
    assert.equal(facts.currentName, 'Eevee', 'the record’s own cell still renders once, on top');
    assert.equal(facts.captionPerRow, true, 'every branch row still carries its method caption');
    assert.equal(facts.linkPerRow, true, 'every branch row still carries its target cell');
    assert.deepEqual(facts.dirs, Array(EEVEE_EX_ROWS).fill(DIR_INTO), 'every Eevee row is a forward row');
    assert.deepEqual(facts.dirClasses, Array(EEVEE_EX_ROWS).fill(CLASS_INTO), 'every Eevee row carries the --into hook');
    for (const name of EEVEE_EX_TARGETS) {
      assert.ok(facts.rowTexts.some((txt) => txt.includes(name)), `the ${name} target row survives (data/pokedex.json eevee.evo.evos)`);
    }
  } finally {
    await close();
  }
});

test('pokedex.html (vanilla): Golbat states one “→ Evolves into” row then one “← Evolves from” row', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html', version: 'vanilla' });
  try {
    await openSpecies(page, 'golbat', GOLBAT_VAN_ROWS);
    const facts = await page.evaluate(evoFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.equal(facts.rows, GOLBAT_VAN_ROWS, 'the Crobat branch + the Zubat prev row');
    assert.deepEqual(facts.dirs, [DIR_INTO, DIR_FROM], 'the forward row leads, the backward row trails (Vanilla carries the same copy)');
    assert.deepEqual(facts.dirClasses, [CLASS_INTO, CLASS_FROM], 'both rows carry their direction hook');
    assert.ok(facts.rowTexts[0].includes(cellName(GOLBAT_VAN_INTO, 'vanilla')), `the first row is the ${cellName(GOLBAT_VAN_INTO, 'vanilla')} branch`);
    assert.ok(facts.rowTexts[1].includes(cellName(GOLBAT_VAN_PREV, 'vanilla')), `the second row is the ${cellName(GOLBAT_VAN_PREV, 'vanilla')} prev`);
  } finally {
    await close();
  }
});

test('pokedex.html (EX): every branch row in the rendered Florges detail carries exactly one direction label, leading the row', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    await openSpecies(page, 'florges', FLORGES_ROWS);
    const facts = await page.evaluate(detailBranchFacts);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    // the record field's row + one row per form block — every row in the detail
    assert.equal(facts.rows, FLORGES_ROWS + FLORGES_PREV_FORMS.length, 'the detail’s branch rows are the record row + the 4 form rows');
    assert.deepEqual([...new Set(facts.dirCounts)].sort(), [1], 'no branch row is left unlabelled and none carries two labels');
    assert.ok(facts.dirLeads.every(Boolean), 'the direction label is the row’s first child (the arrow it holds is the row’s only one)');
  } finally {
    await close();
  }
});

test('pokedex.html (EX) @360px: the labelled Florges from-rows render inside the viewport with no horizontal overflow', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html', width: 360, height: 800 });
  try {
    await openSpecies(page, 'florges', FLORGES_ROWS);
    const facts = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      dirs: [...document.querySelectorAll('#dex-species .dex-evo__dir')].map((d) => d.textContent.trim()),
    }));
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    assert.deepEqual(facts.dirs, Array(FLORGES_ROWS + FLORGES_PREV_FORMS.length).fill(DIR_FROM), 'every labelled row at 360px still states the backward direction');
    assert.ok(facts.scrollWidth <= 360, `no horizontal overflow at 360px (scrollWidth ${facts.scrollWidth}px <= 360px)`);
  } finally {
    await close();
  }
});
