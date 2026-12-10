/*
 * End-result guard for the Pokedex mega roster (issues #177, #180):
 * the dex must document EXACTLY the game's playable mega set — 84
 * forms (82 stone-wired, incl. the two mastery-quest grants the
 * current roster omits, + 2 move-triggered) — and never a name-only
 * mega behind one of EX's 11 "not game ready" disabled stones.
 *
 * Ground truth (verified against the vendored game repo @ the
 * scripts/verify/baseline.json SHAs):
 *   - 82 FORM_CHANGE_BATTLE_MEGA_EVOLUTION_ITEM form-change entries
 *     (form_change_tables.h 79 + form_species_tables.h 3) + 2
 *     FORM_CHANGE_BATTLE_MEGA_EVOLUTION_MOVE (Mareep via HURRICANE,
 *     Rayquaza via DRAGON ASCENT) = the 84 playable megas;
 *   - the 11 disabled stones (src/rogue_controller.c "Always disable
 *     these megas, as they're not game ready yet") back 14
 *     profile-listed, entry-less name-only dex megas — UNPLAYABLE;
 *   - 2 playable megas the current roster misses: Mega Floette
 *     (floette_mega, floettite — 2.1.0_masteries grant) and the
 *     female Meowstic mega (meowstic_female_mega, meowsticite).
 *
 * Display-name spelling (verified against the game before pinning):
 * SPECIES_MEOWSTIC_FEMALE_MEGA carries NO distinct name string — the
 * EX branch has no species_names.h (names are inlined in the species
 * tables) and both mega entries share MEOWSTIC_MEGA_MISC_INFO's
 * `.speciesName = _("Meowstic")` (EX src/data/pokemon/species_info/
 * gen_6.h). The extractor's formDisplayName() would then render BOTH
 * megas `Mega <base>` → "Mega Meowstic" — the same display string in
 * one record. The extractor's mega pass disambiguates that collision
 * from the game's enum ids (meowstic_male_mega → "Mega Meowstic
 * (Male)", meowstic_female_mega → "Mega Meowstic (Female)" — the id
 * segment between the base prefix and the trailing _mega), and that
 * disambiguated spelling is pinned below: the SITE owns the
 * disambiguation; the game's own strings are untouched, and no other
 * form's name may change (guarded: no record may carry two forms with
 * the same display name, meowstic's forms included).
 *
 * Repo-independent (house pattern, cf. test/quests-data.test.mjs):
 * plain reads of the committed data/pokedex.json + data/site.json,
 * no mocks, no game repo. THE TARGET STATE NOW HOLDS in the committed
 * data, so every pin below is green rather than red-by-design:
 * 84 "Mega …" forms, none name-only and all `functional: true`; Mega
 * Floette and the female Meowstic mega both present with their own art
 * and full per-form data; the EX count line 1296/54 (1025 version-scoped
 * records + 271 functional forms). The Vanilla 386/17 invariant holds
 * too — measured, no vanilla overlay carries a non-empty `forms` array.
 */
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRogue } from './helpers/rogue-sandbox.mjs';

const data = JSON.parse(readFileSync(new URL('../data/pokedex.json', import.meta.url), 'utf8'));
const records = Array.isArray(data.records) ? data.records : [];
if (records.length === 0) throw new Error('data/pokedex.json: no records');

/* THE REAL ROGUE.formKey (issue #179 / PR 7 D1+D3) — the site's OWN slug
 * normalisation, loaded out of site/js/render.js into a node:vm sandbox by the
 * shared test helper and never re-typed here — the "never a mirrored slug"
 * rule: the slug is LOADED, never re-implemented. */
const { formKey } = loadRogue();

const siteCfg = JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url), 'utf8'));
const PAGE_SIZE = siteCfg && siteCfg.dex ? Number(siteCfg.dex.pageSize) : NaN;
if (!Number.isFinite(PAGE_SIZE) || PAGE_SIZE <= 0) throw new Error('data/site.json: missing a positive dex.pageSize');

/* The dex's mega roster: every form of every record whose name starts
 * with "Mega " (the top-level EX forms — every vanilla overlay carries
 * forms: [], so the version scoping is immaterial to the megas). */
const megaForms = [];
for (const record of records) {
  for (const f of Array.isArray(record.forms) ? record.forms : []) {
    if (f && typeof f.name === 'string' && f.name.startsWith('Mega ')) megaForms.push({ record, form: f });
  }
}

/* The page's count line for the FULL unfiltered list at page 1 — the
 * exact derivation of test/ui/pokedex-analytics.test.mjs: entries =
 * the version-scoped records + one entry per `functional: true` form
 * (the data-owned flag the page reads, never re-derives). */
const recordsOf = (version) => records.filter((r) => Array.isArray(r.versions) && r.versions.includes(version));
const fieldOf = (r, version, field) =>
  version === 'vanilla' && r.vanilla && typeof r.vanilla === 'object' && r.vanilla[field] !== undefined ? r.vanilla[field] : r[field];
function entryCount(version) {
  let n = 0;
  for (const record of recordsOf(version)) {
    n += 1; // the base entry
    const forms = Array.isArray(fieldOf(record, version, 'forms')) ? fieldOf(record, version, 'forms') : [];
    for (const f of forms) if (f && f.functional === true) n += 1;
  }
  return n;
}
const countLine = (n) => n + ' entries · page 1 of ' + Math.max(1, Math.ceil(n / PAGE_SIZE));

test('the dex documents exactly the playable mega set (84 forms)', (t) => {
  t.test('exactly 84 "Mega …" forms across the dex (82 stone-wired + 2 move-triggered)', () => {
    // ARRANGE — the committed dex's mega forms (derived at load above)
    // ACT + ASSERT — the roster is EXACTLY the game's playable set
    assert.equal(
      megaForms.length,
      84,
      `the dex documents ${megaForms.length} "Mega …" forms, not the game's 84 playable ones (issues #177/#180)`
    );
  });

  t.test('every mega form is data-backed (stats/types/abilities) and functional', () => {
    // ARRANGE — a name-only mega ({name, functional} only, no
    // per-form data) is an unplayable leftover: the game has no
    // species entry or art for it, so the dex must not document it
    // ACT + ASSERT — no mega lacks its full per-form data, and every
    // mega the game can play is a functional entry
    const thin = megaForms
      .filter(({ form: f }) => f.stats === undefined || f.types === undefined || f.abilities === undefined)
      .map(({ record, form: f }) => `${record.id} "${f.name}"`);
    assert.deepEqual(thin, [], `name-only mega forms must not be documented: ${thin.join(', ')}`);
    const unflagged = megaForms
      .filter(({ form: f }) => f.functional !== true)
      .map(({ record, form: f }) => `${record.id} "${f.name}"`);
    assert.deepEqual(unflagged, [], `mega forms must be functional: true — unflagged: ${unflagged.join(', ')}`);
  });
});

test('floette carries Mega Floette with its own art and full per-form data', () => {
  // ARRANGE — the committed floette record (issue #177: the floettite
  // is grantable via 2.1.0_masteries and the form-change table wires
  // SPECIES_FLOETTE_MEGA, but the dex omits the mega)
  const floette = records.find((r) => r.id === 'floette');
  assert.ok(floette, 'fixture: the floette record must exist in data/pokedex.json');

  // ACT
  const f = (Array.isArray(floette.forms) ? floette.forms : []).find((x) => x && x.name === 'Mega Floette');

  // ASSERT
  assert.ok(f, 'floette must carry a "Mega Floette" form (issue #177)');
  assert.equal(f.sprite, 'floette_mega', 'Mega Floette must carry its own art');
  assert.equal(f.functional, true, 'Mega Floette is functionally different from the base');
  assert.ok(
    f.stats !== undefined && f.types !== undefined && f.abilities !== undefined,
    'Mega Floette must carry full per-form data (stats/types/abilities)'
  );
});

test('meowstic carries both megas — disambiguated (Male)/(Female) — with their own art and full per-form data', () => {
  // ARRANGE — the committed meowstic record (the female mega is the
  // same bug class as issue #177 — meowsticite grants BOTH megas).
  // DISPLAY-NAME SPELLING (verified against the game — see header):
  // the game names BOTH megas "Meowstic" (no "(Female)" suffix
  // anywhere), so the extractor's mega pass disambiguates the collision
  // from the game's enum ids — "Mega Meowstic (Male)" /
  // "Mega Meowstic (Female)" — and that disambiguated spelling is
  // pinned (located by each form's own sprite).
  const meowstic = records.find((r) => r.id === 'meowstic');
  assert.ok(meowstic, 'fixture: the meowstic record must exist in data/pokedex.json');

  // ACT — located by their own sprites
  const forms = Array.isArray(meowstic.forms) ? meowstic.forms : [];
  const f = forms.find((x) => x && x.sprite === 'meowstic_female_mega');
  const m = forms.find((x) => x && x.sprite === 'meowstic_male_mega');

  // ASSERT — the female mega is present, disambiguated, data-backed
  assert.ok(f, 'meowstic must carry the female mega form (sprite meowstic_female_mega) — issue #177/#180 class');
  assert.equal(f.name, 'Mega Meowstic (Female)', 'the game spells both megas "Meowstic" — the site disambiguates (see header)');
  assert.equal(f.sprite, 'meowstic_female_mega', 'the female mega must carry its own art');
  assert.equal(f.functional, true, 'Mega Meowstic (Female) is functionally different from the base');
  assert.ok(
    f.stats !== undefined && f.types !== undefined && f.abilities !== undefined,
    'Mega Meowstic (Female) must carry full per-form data (stats/types/abilities)'
  );

  // ASSERT — the male mega is present and disambiguated by the same
  // collision rule (it too renames; no other form's name may change)
  assert.ok(m, 'meowstic must carry the male mega form (sprite meowstic_male_mega)');
  assert.equal(m.name, 'Mega Meowstic (Male)', 'the male mega is disambiguated by the same collision rule (see header)');

  // ASSERT — no duplicated display name within the record's forms
  const names = forms.map((x) => x && x.name);
  assert.equal(
    new Set(names).size,
    names.length,
    `the meowstic record must not carry two forms with the same display name: ${names.join(', ')}`
  );

  // ASSERT (cheap, whole dex) — the generic invariant the disambiguator
  // guarantees: no record anywhere carries two forms with the same name
  const dups = [];
  for (const record of records) {
    const rn = (Array.isArray(record.forms) ? record.forms : []).map((x) => x && x.name);
    if (rn.length !== new Set(rn).size) dups.push(`${record.id}: ${rn.filter((n, i) => rn.indexOf(n) !== i).join(', ')}`);
  }
  assert.deepEqual(dups, [], `no record may carry two forms with the same display name: ${dups.join(' | ')}`);
});

/* issue #179 / PR 7 D3 — the URL scheme's INJECTIVITY guard, in the file
 * that already owns the display-name invariant it rests on.
 *
 * A functional form's entry key is `ROGUE.formKey(record.id, form.name)`,
 * whose slug normalises the display name (lowercase → every character
 * outside [a-z0-9] becomes '-' → collapse runs → trim). Two forms of one
 * record whose names normalise ALIKE (Ho-Oh / Ho Oh) would silently share
 * one URL — the exact defect class this PR exists to close — so the key is
 * only safe if it is non-empty and unique within its record. The display
 * name uniqueness above is the extractor's own hard guarantee; this is the
 * SLUG-level guarantee that follows from it.
 *
 * `formKey` is the site's REAL ROGUE.formKey, vm-loaded from
 * site/js/render.js above — the guard tests the shipped normalisation, not a
 * copy of it. Measured at T0 over all 271 functional forms: 271 distinct
 * non-empty slugs, 0 collisions, 0 empty slugs (`node -e` over
 * data/pokedex.json applying D3's normalisation). */
test('every functional form\u2019s entry key is non-empty and unique within its record (D3\u2019s slug-injectivity guard)', () => {
  // ARRANGE — the functional forms, grouped by record
  let functional = 0;
  const empty = [];
  const collisions = [];
  for (const record of records) {
    const keys = new Map();
    for (const form of Array.isArray(record.forms) ? record.forms : []) {
      if (!form || form.functional !== true) continue;
      functional += 1;
      const key = formKey(record.id, form.name);
      const slug = key.slice(record.id.length + 1);
      if (slug.length === 0) empty.push(`${record.id}: "${form.name}"`);
      if (keys.has(slug)) collisions.push(`${record.id}: "${keys.get(slug)}" and "${form.name}" both slug to "${slug}"`);
      else keys.set(slug, form.name);
    }
  }
  // ASSERT — the fixture is non-degenerate, and the invariant holds
  assert.ok(functional > 0, 'fixture: data/pokedex.json must carry functional forms for this guard to mean anything');
  assert.deepEqual(empty, [], `every functional form's slug must be non-empty (D3 can produce "" only for a name with no [a-z0-9] character): ${empty.join(' | ')}`);
  assert.deepEqual(collisions, [], `no two functional forms of one record may normalise to the same slug — they would share one URL: ${collisions.join(' | ')}`);
  // the whole-dex form too: a form key carries the record id, so cross-record
  // collisions are impossible by construction — asserted, not assumed
  const allKeys = [];
  for (const record of records) for (const form of Array.isArray(record.forms) ? record.forms : []) {
    if (form && form.functional === true) allKeys.push(formKey(record.id, form.name));
  }
  assert.equal(new Set(allKeys).size, allKeys.length, `every functional form entry key is unique dex-wide (${allKeys.length} keys)`);
  assert.ok(!records.some((r) => String(r.id).includes('~')), 'no record id contains ~ — the separator cannot collide with a base entry key');
});

test('the EX count line derives to 1296 entries · page 1 of 54 (Vanilla 386/17 invariant)', (t) => {
  t.test('EX: 1025 records + 271 functional forms = 1296 entries · page 1 of 54', () => {
    // ARRANGE — the page's own derivation (mirrored from
    // test/ui/pokedex-analytics.test.mjs): entries = the EX-scoped
    // records + one entry per `functional: true` form; page size from
    // data/site.json
    const exRecords = recordsOf('ex').length;
    const functional = records.reduce(
      (n, r) => n + (Array.isArray(r.forms) ? r.forms.filter((f) => f && f.functional === true).length : 0),
      0
    );
    const exEntries = entryCount('ex');

    // ACT + ASSERT
    assert.equal(exRecords, 1025, 'fixture: 1025 EX-scoped records in data/pokedex.json');
    assert.equal(
      exEntries,
      1296,
      `the EX entry count derives to ${exEntries} (${exRecords} records + ${functional} functional forms), not 1296 — the roster must hold exactly the 271 functional forms of the 1025 records`
    );
    assert.equal(countLine(exEntries), '1296 entries · page 1 of 54', 'the pinned EX count line');
    assert.equal(functional, 271, `functional forms recount: ${functional}, target 271`);
  });

  t.test('Vanilla invariant: every overlay carries forms: [] → 386 entries · page 1 of 17', () => {
    // ARRANGE — the 386 vanilla-scoped records and their overlays
    const vanillaRecords = recordsOf('vanilla');
    const leaking = vanillaRecords
      .filter((r) => (Array.isArray(fieldOf(r, 'vanilla', 'forms')) ? fieldOf(r, 'vanilla', 'forms') : []).length !== 0)
      .map((r) => r.id);

    // ACT + ASSERT — the vanilla listing is base entries ONLY
    assert.deepEqual(leaking, [], `vanilla overlays must carry forms: [] (leaking: ${leaking.join(', ')})`);
    assert.equal(vanillaRecords.length, 386, 'fixture: 386 vanilla-scoped records');
    assert.equal(countLine(entryCount('vanilla')), '386 entries · page 1 of 17', 'the pinned Vanilla count line');
  });
});
