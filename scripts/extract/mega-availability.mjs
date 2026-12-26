// Shared mega-availability facts for the zero-dep extractors (issues #177, #180).
//
// The EX Pokédex must document EXACTLY the game's playable mega set — never a
// name-only mega behind one of EX's disabled "not game ready" stones, and no
// playable mega silently omitted. This module is the single source of that
// rule: pokedex.mjs filters + extends each record's form roster with
// applyMegaAvailability, sprites.mjs applies the identical rule to the shared
// formRosterDomain with applyMegaAvailabilityToDomain, so the two extractors'
// form lists (and the shipped <formEntryId>.png set) can never drift — the
// same shared-machinery pattern as evolutions.mjs's exEvoRosters.
//
// Every fact is re-derived from the game source at the EX branch (origin/
// expansion) through a caller-supplied provider ({ fetch(file), has(file) } —
// the same shape pokedex.mjs / sprites.mjs feed the Preprocessor), never from
// names or line numbers:
//
//   - itemMegas:  the 82 FORM_CHANGE_BATTLE_MEGA_EVOLUTION_ITEM form-change
//     entries (SPECIES_X, ITEM_Y) from the PREPROCESSED
//     src/data/pokemon/form_change_tables.h (79) + form_species_tables.h (3)
//     — the Preprocessor sees the same #if-guarded text the compiler does.
//   - moveMegas:  the 2 FORM_CHANGE_BATTLE_MEGA_EVOLUTION_MOVE entries
//     (pikin_mega + MOVE_HURRICANE, rayquaza_mega + MOVE_DRAGON_ASCENT).
//   - megaStones: the IS_MEGA_STONE domain (92 ids) EVALUATED per ITEM_* id
//     from include/constants/items.h — the macro defines two id ranges and is
//     run as an expression, never approximated by a name pattern.
//   - disabledStones: the 11 stones hard-disabled in EX src/rogue_controller.c
//     (DIVERGENT file — the vanilla tree has a different list) — anchored on
//     the "Always disable these megas" comment block, not on line numbers.
//   - grantedStones: the shop_item rewards of the mastery quest files (the
//     *_masteries.json set reached by the same recursive `includes` walk the
//     quest extractor runs from src/data/rogue/quests.json), #if-gated per
//     the quests.mjs conditionActive rule, filtered to megaStones ONLY (the
//     grants also carry Z-crystals / orbs).
//   - available:  keys(itemMegas) ∪ keys(moveMegas) = the 84 playable megas.
//
// Third-file drift guard: the provider is { fetch, has } with no listing,
// so the form-table family (every top-level EX src/data/pokemon/*.h file
// that could hold form-change entries) is the maintained FORM_TABLE_FAMILY
// constant — re-derive it with `git -C references/pokeemerald-rogue
// ls-tree --name-only origin/expansion src/data/pokemon/`. The two
// change-table headers are the only family files the parse reads; every
// OTHER family file must contain zero FORM_CHANGE_BATTLE_MEGA_EVOLUTION_
// ITEM/MOVE entries. A duplicate mega entry (same form + stone) in a NEW
// header would pass every gate below — the entry Maps dedupe, so the
// per-file 79/3 split and all size/set checks still hold — while that
// file's forms silently drop out of the rosters (the exact #177 failure
// mode), so the parse hard-fails naming the file and a human must extend
// this module.
//
// The parse hard-fails on any drift (sizes, the disabled ∩ wired = ∅ rule,
// the three-way stone-set equality, and the third-file guard), and the
// apply helpers are PURE (input roster/domain never mutated) so they are
// unit-testable in isolation.

import { Preprocessor, seedDefines, collectEnums } from './preprocessor.mjs';
import { EX_BUILD_SEEDS, EX_CONSTANT_HEADERS } from './evolutions.mjs';

// Shared module: signal failures by throwing, never by exiting — CLI
// entry points (pokedex.mjs, sprites.mjs) catch and exit 1.
function fail(message) {
  throw new Error(message);
}

// The main quest file + the mastery-quest filename pattern — the same entry
// point the quest extractor walks (quests.mjs MAIN_FILE / QUESTS_DIR).
const QUESTS_MAIN_FILE = 'src/data/rogue/quests.json';

// The form-table family (see the module header): every top-level EX
// src/data/pokemon/*.h file that could hold form-change entries. The
// provider cannot list a directory, so this is maintained by hand —
// re-derive it with `git -C references/pokeemerald-rogue ls-tree
// --name-only origin/expansion src/data/pokemon/` (the directory is
// small: these 7 headers + the species_info/ subdir, whose per-gen
// headers are species base data, never form-change tables). The two
// change-table headers are the only family files parseMegaAvailability
// parses; every other family file is third-file-guarded (it must hold
// zero mega form-change entries, else the parse hard-fails naming it).
const FORM_TABLE_FAMILY = [
  'src/data/pokemon/experience_tables.h',
  'src/data/pokemon/form_change_table_pointers.h',
  'src/data/pokemon/form_change_tables.h',
  'src/data/pokemon/form_species_tables.h',
  'src/data/pokemon/item_effects.h',
  'src/data/pokemon/species_info.h',
  'src/data/pokemon/trainer_class_lookups.h',
];

/**
 * Whether a (lowercase) species/form id names a mega form. The mega id
 * shapes, derived from the known mega form ids, are exactly
 * `<family>[_<variant>]*_mega` with an optional single-letter battle-form
 * suffix: `venusaur_mega`, `magearna_original_color_mega`,
 * `charizard_mega_x` / `…_mega_y` / `absol_mega_z`.
 */
export function isMegaFormId(id) {
  return /^[a-z0-9]+(?:_[a-z0-9]+)*_mega(?:_[a-z0-9]+)?$/.test(id);
}

/**
 * The playable-mega facts, re-derived from the EX branch (see the module
 * header for the per-field provenance).
 *
 * @param {object} opts
 * @param {object} opts.provider  { fetch(path), has(path) } over
 *                                 origin/expansion (git-show provider — the
 *                                 same shape pokedex.mjs / sprites.mjs pass
 *                                 the Preprocessor)
 * @param {string} [opts.label]
 * @returns {{
 *   itemMegas: Map<string, string>,   // form id -> ITEM_* stone
 *   moveMegas: Map<string, string>,   // form id -> MOVE_* trigger move
 *   megaStones: Set<string>,          // the IS_MEGA_STONE ITEM_* ids
 *   disabledStones: Set<string>,      // the hard-disabled ITEM_* stones
 *   grantedStones: Set<string>,       // mastery-quest-granted ITEM_* stones
 *   available: Set<string>            // keys(itemMegas) ∪ keys(moveMegas)
 * }}
 */
export function parseMegaAvailability({ provider, label = 'mega availability' }) {
  // its own EX Preprocessor (the exEvoRosters pattern): the build's command
  // line defines + the constant headers that resolve the P_*/B_*/I_* guards
  // and every ITEM_* / MOVE_* expression below
  const exEnums = new Map();
  const pp = new Preprocessor({
    provider,
    defines: seedDefines(EX_BUILD_SEEDS),
    enums: exEnums,
    includeRoots: ['include', 'src', 'gflib'],
    label: `expansion (${label})`,
  });
  for (const f of EX_CONSTANT_HEADERS) collectEnums(pp.process(f, 'output'), `enum ${f}`, exEnums);

  // ----- item/move mega form-change entries --------------------------------
  // Preprocessed text: the #if P_FAMILY_* / P_GEN_*_CROSS_EVOS /
  // B_WEATHER_FORMS guards are resolved to what the compiler compiles, so
  // parsing this (not the raw file) is the faithful domain.
  const changeFiles = [
    'src/data/pokemon/form_change_tables.h',
    'src/data/pokemon/form_species_tables.h',
  ];
  const itemEntryRe = /\{FORM_CHANGE_BATTLE_MEGA_EVOLUTION_ITEM,\s*SPECIES_([A-Z0-9_]+)\s*,\s*(ITEM_[A-Z0-9_]+)\s*\}/g;
  const moveEntryRe = /\{FORM_CHANGE_BATTLE_MEGA_EVOLUTION_MOVE,\s*SPECIES_([A-Z0-9_]+)\s*,\s*(MOVE_[A-Z0-9_]+)\s*\}/g;
  const itemMegas = new Map();
  const moveMegas = new Map();
  const perFileItems = new Map();
  for (const file of changeFiles) {
    const text = pp.process(file, 'output');
    let n = 0;
    for (const m of text.matchAll(itemEntryRe)) {
      const formId = m[1].toLowerCase(); // the capture is already past SPECIES_
      if (itemMegas.has(formId)) fail(`${label}: ${file}: duplicate form-change entry for ${formId}`);
      itemMegas.set(formId, m[2]);
      n += 1;
    }
    perFileItems.set(file, n);
    for (const m of text.matchAll(moveEntryRe)) {
      const formId = m[1].toLowerCase();
      if (moveMegas.has(formId)) fail(`${label}: ${file}: duplicate form-change entry for ${formId}`);
      moveMegas.set(formId, m[2]);
    }
  }
  // the split is part of the contract: the species-table header carries the
  // three megas whose base species live there (feraligatr / skarmory /
  // froslass), the rest ride the change-table header
  const changeItems = perFileItems.get(changeFiles[0]);
  const speciesItems = perFileItems.get(changeFiles[1]);
  if (changeItems !== 79 || speciesItems !== 3) {
    fail(`${label}: expected 79 item-mega entries in form_change_tables.h (got ${changeItems}) + 3 in form_species_tables.h (got ${speciesItems})`);
  }

  // ----- third-file drift guard ---------------------------------------------
  // Every family file OTHER than the two parsed change-table headers must
  // contain zero mega form-change entries (see the module header for the
  // hole this closes). A RAW scan on purpose — an entry hidden behind a new
  // #if guard would still trip the guard, and the files are small (this
  // runs once per extract, no Preprocessor needed).
  for (const file of FORM_TABLE_FAMILY) {
    if (file === changeFiles[0] || file === changeFiles[1]) continue;
    if (!provider.has(file)) {
      fail(`${label}: family file ${file} no longer exists at origin/expansion — re-derive FORM_TABLE_FAMILY (git ls-tree --name-only origin/expansion src/data/pokemon/)`);
    }
    const text = provider.fetch(file);
    if (text.includes('FORM_CHANGE_BATTLE_MEGA_EVOLUTION_ITEM') || text.includes('FORM_CHANGE_BATTLE_MEGA_EVOLUTION_MOVE')) {
      fail(`${label}: ${file} contains FORM_CHANGE_BATTLE_MEGA_EVOLUTION_ITEM/MOVE entries — a third change-table family this module does not parse: extend it here (changeFiles + FORM_TABLE_FAMILY) so its forms are not silently dropped from the rosters`);
    }
  }

  // ----- the IS_MEGA_STONE domain (evaluated, never name-patterned) --------
  // Every ITEM_* constant of the EX items header, evaluated exactly as the
  // preprocessor resolves it (the rogue stones' values run through
  // ITEM_ROGUE_ITEM_LAST — the shared defines map makes that resolve).
  const itemValues = new Map();
  for (const line of provider.fetch('include/constants/items.h').split('\n')) {
    const m = /^\s*#define\s+(ITEM_[A-Z0-9_]+)\s+(.+?)\s*(\/\/.*)?$/.exec(line);
    if (!m) continue;
    let value;
    try {
      value = pp.evalExpr(m[2], `${label} ${m[1]}`);
    } catch {
      continue; // not a constant expression (unexpected, but not a stone)
    }
    if (itemValues.has(m[1])) fail(`${label}: duplicate ITEM_ define ${m[1]} in include/constants/items.h`);
    itemValues.set(m[1], value);
  }
  if (itemValues.size < 500) fail(`${label}: only ${itemValues.size} ITEM_* constants resolved from include/constants/items.h — something is off`);
  const stoneDef = pp.defines.get('IS_MEGA_STONE');
  if (!stoneDef || !Array.isArray(stoneDef.params) || stoneDef.params.length !== 1 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(stoneDef.params[0])) {
    fail(`${label}: IS_MEGA_STONE(<one parameter>) not found in EX include/constants/items.h`);
  }
  const stoneParam = stoneDef.params[0];
  const megaStones = new Set();
  for (const [name, value] of itemValues) {
    if (pp.evalExpr(stoneDef.body.replace(new RegExp(`\\b${stoneParam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), `(${value})`), `${label} IS_MEGA_STONE(${name})`)) {
      megaStones.add(name);
    }
  }

  // ----- the hard-disabled stones (DIVERGENT file — EX provider only) ------
  // src/rogue_controller.c Rogue_IsItemEnabled: the comment block anchors the
  // switch; capture its case list up to the `return FALSE;` that closes it.
  const DISABLED_ANCHOR = "Always disable these megas, as they're not game ready yet";
  const controller = provider.fetch('src/rogue_controller.c');
  const anchor = controller.indexOf(`// ${DISABLED_ANCHOR}`);
  if (anchor < 0) fail(`${label}: disabled-megas comment anchor not found in EX src/rogue_controller.c`);
  const disabledBlock = /switch\s*\(\s*itemId\s*\)\s*\{([\s\S]*?)\breturn\s+FALSE/.exec(controller.slice(anchor));
  if (!disabledBlock) fail(`${label}: no "switch (itemId) { … return FALSE" block after the disabled-megas comment in src/rogue_controller.c`);
  const disabledStones = new Set();
  for (const m of disabledBlock[1].matchAll(/case\s+(ITEM_[A-Z0-9_]+)\s*:/g)) disabledStones.add(m[1]);

  // ----- the mastery-quest stone grants ------------------------------------
  // The *_masteries.json set is DERIVED at runtime: the same recursive
  // `includes` walk the quest extractor runs from the main quest file (the
  // game's own loader order), so a new masteries file is picked up without a
  // code change. Rewards are #if-gated per the quests.mjs conditionActive
  // rule (EX build: ROGUE_EXPANSION defined), and the file-level `defaults`
  // merge is replicated (a quest inherits a defaults `#if` it does not set).
  const masteriesFiles = (() => {
    const seen = [];
    const walk = (file) => {
      if (seen.includes(file)) return;
      seen.push(file);
      const raw = JSON.parse(provider.fetch(file));
      for (const includeRel of raw.includes ?? []) {
        walk((file.slice(0, file.lastIndexOf('/') + 1) + includeRel).replaceAll('\\', '/'));
      }
    };
    walk(QUESTS_MAIN_FILE);
    return seen.filter((f) => /_masteries\.json$/.test(f));
  })();
  if (masteriesFiles.length === 0) fail(`${label}: no *_masteries.json quest files reachable from ${QUESTS_MAIN_FILE}`);
  // the quests.mjs conditionActive rule for the EXPANSION build
  const exConditionActive = (condition) => {
    if (condition === '') return true;
    if (condition === 'defined(ROGUE_EXPANSION)') return true;
    if (condition === '!defined(ROGUE_EXPANSION)') return false;
    fail(`${label}: unsupported preprocessor condition in quest data: ${JSON.stringify(condition)}`);
  };
  const grantedStones = new Set();
  for (const file of masteriesFiles) {
    const raw = JSON.parse(provider.fetch(file));
    for (const quests of Object.values(raw.quest_groups ?? {})) {
      for (const quest of quests) {
        const merged = { ...(raw.defaults ?? {}), ...quest }; // quest keys win (mergeDefaults)
        if (!exConditionActive(merged['#if'] ?? '')) continue;
        for (const reward of merged.rewards ?? []) {
          if (reward.shop_item === undefined) continue;
          if (!exConditionActive(reward['#if'] ?? '')) continue;
          // the grants also carry Z-crystals / orbs — only the stone domain
          // counts (a "*ite" suffix shortcut would admit non-stones)
          if (megaStones.has(reward.shop_item)) grantedStones.add(reward.shop_item);
        }
      }
    }
  }

  // ----- available + the hard gates ----------------------------------------
  const available = new Set([...itemMegas.keys(), ...moveMegas.keys()]);
  const wiredStones = new Set(itemMegas.values());
  const enabledStones = new Set([...megaStones].filter((s) => !disabledStones.has(s)));
  const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  const diff = (a, b) => [...a].filter((x) => !b.has(x)).sort();

  if (itemMegas.size !== 82) fail(`${label}: ${itemMegas.size} FORM_CHANGE_BATTLE_MEGA_EVOLUTION_ITEM entries, expected 82`);
  if (moveMegas.size !== 2) fail(`${label}: ${moveMegas.size} FORM_CHANGE_BATTLE_MEGA_EVOLUTION_MOVE entries, expected 2`);
  const expectedMoves = new Map([['pikin_mega', 'MOVE_HURRICANE'], ['rayquaza_mega', 'MOVE_DRAGON_ASCENT']]);
  if (moveMegas.size !== expectedMoves.size || ![...moveMegas].every(([f, mv]) => expectedMoves.get(f) === mv)) {
    fail(`${label}: unexpected move-mega set: ${[...moveMegas].map(([f, mv]) => `${f}+${mv}`).join(', ')}`);
  }
  if (megaStones.size !== 92) fail(`${label}: IS_MEGA_STONE covers ${megaStones.size} items, expected 92`);
  if (disabledStones.size !== 11) fail(`${label}: ${disabledStones.size} disabled mega stones in src/rogue_controller.c, expected 11: ${[...disabledStones].sort().join(', ')}`);
  if (grantedStones.size !== 81) fail(`${label}: ${grantedStones.size} distinct mastery-quest stone grants, expected 81`);
  if (available.size !== 84) fail(`${label}: ${available.size} available mega forms, expected 84`);
  for (const id of available) {
    if (!isMegaFormId(id)) fail(`${label}: available mega form id ${id} does not match the mega id shape`);
  }
  const disabledWired = [...disabledStones].filter((s) => wiredStones.has(s)).sort();
  if (disabledWired.length > 0) fail(`${label}: disabled stones wired to a mega form-change entry: ${disabledWired.join(', ')}`);
  for (const s of disabledStones) {
    if (!megaStones.has(s)) fail(`${label}: disabled stone ${s} is outside the IS_MEGA_STONE domain`);
  }
  if (wiredStones.size !== 81) fail(`${label}: the 82 item-megas use ${wiredStones.size} distinct stones, expected 81`);
  if (!sameSet(wiredStones, grantedStones)) {
    fail(`${label}: stone grants ≠ item-wired stones — granted-only: ${diff(grantedStones, wiredStones).join(', ') || '∅'}; wired-only: ${diff(wiredStones, grantedStones).join(', ') || '∅'}`);
  }
  if (!sameSet(wiredStones, enabledStones)) {
    fail(`${label}: item-wired stones ≠ enabled stones (megaStones − disabledStones) — wired-only: ${diff(wiredStones, enabledStones).join(', ') || '∅'}; enabled-only: ${diff(enabledStones, wiredStones).join(', ') || '∅'}`);
  }

  console.error(
    `note: ${label}: ${itemMegas.size} item-megas + ${moveMegas.size} move-megas = ${available.size} available mega forms; ` +
      `${megaStones.size} mega stones, ${disabledStones.size} disabled, ${grantedStones.size} granted`,
  );
  return { itemMegas, moveMegas, megaStones, disabledStones, grantedStones, available };
}

/**
 * The pure per-record mega rule: the roster minus every mega form id NOT in
 * `available` (the unplayable name-only megas drop), plus every available
 * mega id that is in the record's family form table (`candidates`) and not
 * already in the roster (the playable-but-omitted megas are added — e.g.
 * floette_mega). Input never mutated; the returned array is a fresh one.
 *
 * @param {string[]} roster       the record's current form ids
 * @param {object} opts
 * @param {string} opts.recordId  the record id (context for the rule; the
 *                                pure rule itself needs no other state)
 * @param {string[]} opts.candidates  the record's family form-table ids
 * @param {Set<string>} opts.available  parseMegaAvailability's `available`
 * @param {string} [opts.label]
 * @returns {string[]} the adjusted roster (fresh array)
 */
export function applyMegaAvailability(roster, { recordId, candidates, available, label = 'mega availability' }) {
  if (!Array.isArray(roster)) throw new Error(`${label} (${recordId}): roster must be an array of form ids`);
  if (!Array.isArray(candidates)) throw new Error(`${label} (${recordId}): candidates must be an array of form ids`);
  const kept = roster.filter((id) => !isMegaFormId(id) || available.has(id));
  const added = candidates.filter((id) => isMegaFormId(id) && available.has(id) && !kept.includes(id));
  return [...kept, ...added];
}

/**
 * The domain-level sibling of sprite-forms.mjs's addExtraRosters: applies
 * applyMegaAvailability to EVERY record of a formRosterDomain() result —
 * each record's candidates are its family form table (the same lookup the
 * domain uses for its roster: the record's own .formSpeciesIdTable, else its
 * donor's). Pure: the input domain is not mutated; the return spreads the
 * input with fresh `rosters` / `referenced`.
 *
 * GLOBAL gate: EVERY id in `available` appears in exactly one record's
 * candidates — a mega form missing from every family table (or present in
 * two) would otherwise be silently dropped or shipped twice, so it fails.
 *
 * @param {object} domain  a formRosterDomain() result
 * @param {object} opts
 * @param {Set<string>} opts.available  parseMegaAvailability's `available`
 * @param {string} [opts.label]
 * @returns the adjusted domain (same shape as formRosterDomain() output)
 */
export function applyMegaAvailabilityToDomain(domain, { available, label = 'mega availability' }) {
  // record id -> its family form-table members (formRosterDomain's own rule)
  const candidatesOf = (record) => {
    const table = domain.entryFormTable.get(record)
      ?? (domain.donorOf.has(record) ? domain.entryFormTable.get(domain.donorOf.get(record)) : undefined);
    const members = table ? domain.formTables.get(table) : undefined;
    return members ?? [];
  };

  // GLOBAL gate: every available id in exactly one record's candidates
  const occurrence = new Map(); // mega form id -> record ids whose table holds it
  for (const record of domain.records) {
    for (const id of candidatesOf(record)) {
      if (!isMegaFormId(id)) continue;
      if (!occurrence.has(id)) occurrence.set(id, []);
      occurrence.get(id).push(record);
    }
  }
  for (const id of available) {
    const records = occurrence.get(id) ?? [];
    if (records.length !== 1) {
      fail(`${label}: available mega form ${id} appears in ${records.length} records' family form tables (${records.join(', ') || 'none'}) — expected exactly one`);
    }
  }

  const rosters = new Map(domain.rosters);
  for (const record of domain.records) {
    rosters.set(record, applyMegaAvailability(rosters.get(record) ?? [], {
      recordId: record,
      candidates: candidatesOf(record),
      available,
      label: `${label} (${record})`,
    }));
  }
  // Rebuild referenced from the final rosters: filtering must also drop
  // removed megas, not just add newly available ones.
  const referenced = new Set();
  for (const roster of rosters.values()) for (const f of roster) referenced.add(f);
  return { ...domain, rosters, referenced };
}
