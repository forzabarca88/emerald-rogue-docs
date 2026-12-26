/**
 * Shared Pokédex entry + radar oracles for the UI suites (issue #310).
 *
 * The Pokédex page's `dexVariant` / `buildEntries` / radar geometry live
 * inside a DOM-bound IIFE (site/js/pages/pokedex.js) that cannot be
 * vm-loaded in isolation, so every suite that derived fixtures from the
 * data had to re-type them — and re-typed oracles drift into tautologies
 * when the page changes. This module holds ONE copy of each rule, used by
 * every consumer (pokedex-forms, pokedex-analytics, pokedex-tooltip,
 * pokedex-viz). The entry key still comes from the real `ROGUE.formKey`
 * via test/helpers/rogue-sandbox.mjs — never re-implemented here.
 *
 * These are test-side derivations of the page's end results (counts,
 * polygons, captions), not production code: a page change that alters
 * the rendered result must still fail the suite against the live DOM.
 */
import { loadRogue } from './rogue-sandbox.mjs';

const { formKey } = loadRogue();

/**
 * The active version's value for a record field (the page's `dexVariant`):
 * the record's top-level (EX) field, or the vanilla overlay's when the
 * version is vanilla and the overlay carries the field.
 */
export function dexVariant(record, field, version) {
  const v = record && record.vanilla;
  if (version === 'vanilla' && v && typeof v === 'object' && v[field] !== undefined) {
    return v[field];
  }
  return record[field];
}

/**
 * The active version's value for one ENTRY's field (the page's
 * `entryField`): the form's own field when the entry is a functional
 * form that carries one, else the record's version-scoped value.
 */
export function entryField(entry, field, version) {
  const f = entry && entry.form;
  if (f && f[field] !== undefined) return f[field];
  return dexVariant(entry.record, field, version);
}

/**
 * The page's `buildEntries` for one version: version-scoped records in
 * dex order, the base entry first, then its functional forms in
 * `forms`-array order. Entry shape matches the page's: key, record,
 * form (null for base), name, dexNum, types, stats.
 */
export function buildEntries(records, version) {
  const out = [];
  for (const record of records) {
    if (!Array.isArray(record.versions) || !record.versions.includes(version)) continue;
    const forms = Array.isArray(dexVariant(record, 'forms', version))
      ? dexVariant(record, 'forms', version)
      : [];
    const run = [null].concat(forms.filter((f) => f && f.functional === true));
    for (const f of run) {
      const entry = {
        key: f ? formKey(record.id, f.name) : record.id,
        record,
        form: f,
        name: '',
        dexNum: record.dexNum,
        types: [],
        stats: null,
      };
      const name = entryField(entry, 'name', version);
      const types = entryField(entry, 'types', version);
      entry.name = typeof name === 'string' ? name : '';
      entry.types = Array.isArray(types) ? types : [];
      entry.stats = entryField(entry, 'stats', version);
      out.push(entry);
    }
  }
  return out;
}

/* --- the base-stat radar (the page's RADAR_AXES / RADAR_GEOM) ------------- */

/** The six radar axes in page order: [key, label]. */
export const RADAR_AXES = [
  ['hp', 'HP'],
  ['atk', 'ATK'],
  ['def', 'DEF'],
  ['spa', 'SP.A'],
  ['spd', 'SP.D'],
  ['spe', 'SPE'],
];

/** The radar geometry (the page's RADAR_GEOM). */
export const RADAR_GEOM = { size: 300, cx: 150, cy: 150, r: 96, labelR: 114, hitR: 126, max: 255 };

/** The radar's default caption (the page's RADAR_CAPTION_DEFAULT). */
export const RADAR_CAPTION_DEFAULT = 'Hover or tap an axis for its value.';

/** The radar axis labels keyed by stat key. */
export const RADAR_LABELS = Object.fromEntries(RADAR_AXES);

/** The version-scoped stats of a record (the page's dexVariant read). */
export function statsOf(record, version) {
  return dexVariant(record, 'stats', version) || {};
}

/** A radar vertex for axis `i` at stat value `v` (clamped to 0…255). */
function radarPoint(i, v) {
  let n = Number(v);
  if (!Number.isFinite(n) || n < 0) n = 0;
  if (n > RADAR_GEOM.max) n = RADAR_GEOM.max;
  const a = ((-90 + i * 60) * Math.PI) / 180;
  const r = (n / RADAR_GEOM.max) * RADAR_GEOM.r;
  return (RADAR_GEOM.cx + r * Math.cos(a)).toFixed(1) + ',' + (RADAR_GEOM.cy + r * Math.sin(a)).toFixed(1);
}

/** The polygon `points` string for one stats object (the page's `radarPolyPoints`). */
export function radarPolyPoints(stats) {
  return RADAR_AXES.map((ax, i) => radarPoint(i, stats ? stats[ax[0]] : 0)).join(' ');
}

/** The mono caption for one radar axis: "<stat>: <value>" (the page's `radarCaptionText` without a compare). */
export function radarCaptionOf(record, version, axis) {
  const v = Number(statsOf(record, version)[axis]);
  const n = Number.isFinite(v) && v >= 0 ? v : 0;
  return RADAR_LABELS[axis] + ': ' + n;
}
