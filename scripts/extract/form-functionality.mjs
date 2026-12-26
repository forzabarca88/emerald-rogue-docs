/**
 * scripts/extract/form-functionality.mjs — the shared per-form `functional`
 * rule (issue #174).
 *
 * Zero dependencies. Imported by BOTH the Pokédex extractor
 * (scripts/extract/pokedex.mjs, which writes `form.functional`) and the
 * drift guard in test/ui/pokedex-forms.test.mjs (which re-derives the flag
 * for every form in data/pokedex.json) — the single source of the rule, so
 * the two can never drift into a tautology by re-typing it. The site page
 * (site/js/pages/pokedex.js) reads the flag and never re-derives it.
 *
 * "Functionally different" is a DATA fact: a form is functional iff it
 * differs from its record's TOP-LEVEL (Expansion) values in any of the
 * three combat-relevant fields:
 *   - `types` — JSON inequality of the arrays; a form with no `types`
 *     field carries no array equal to the base's, so absence counts as a
 *     difference (the name-only rogue custom forms are functional),
 *   - `stats` — the form has no `stats` field, or any of the six base
 *     stats hp/atk/def/spa/spd/spe plus `total` differs,
 *   - `abilities` — the form has no `abilities` field, or the arrays
 *     differ AFTER collapsing consecutive duplicates — the display rule
 *     mirrored by abilitiesHtml() in site/js/pages/pokedex.js (the
 *     in-game print loop emits a slot only when it is non-empty AND
 *     differs from the raw previous slot — prev starts as ABILITY_NONE
 *     and is updated unconditionally, so a name repeated across an empty
 *     slot survives the collapse).
 * The field is written ONLY when true — non-functional forms omit it,
 * keeping the data diff minimal.
 */

export const FUNCTIONAL_STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe', 'total'];

/** Collapse consecutive duplicate ability slots — the exact loop of
 *  abilitiesHtml() in site/js/pages/pokedex.js (data arrays never carry
 *  null slots; the guard keeps the mirror faithful for the first slot). */
export function collapseAbilities(abilities) {
  const kept = [];
  let prev = null; // the raw previous slot (ABILITY_NONE initially)
  for (const a of abilities ?? []) {
    if (a && a !== prev) kept.push(a);
    prev = a;
  }
  return kept;
}

/** Issue #174 — is the form functionally different from the record's
 *  top-level (Expansion) values? (See the rule text above.) */
export function formIsFunctional(form, rec) {
  if (JSON.stringify(form.types) !== JSON.stringify(rec.types)) return true;
  if (form.stats === undefined) return true;
  for (const key of FUNCTIONAL_STAT_KEYS) {
    if (form.stats[key] !== rec.stats[key]) return true;
  }
  if (form.abilities === undefined) return true;
  return JSON.stringify(collapseAbilities(form.abilities)) !== JSON.stringify(collapseAbilities(rec.abilities));
}
