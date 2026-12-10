/**
 * The site's OWN shared renderer (`site/js/render.js`), loaded out of source
 * into a `node:vm` sandbox so the node:test suites can call the page's real
 * identity functions instead of re-typing them (zero deps, no DOM).
 *
 * WHY THIS EXISTS. Every Pokédex suite that derives an entry key needs the
 * same two things: the site's real `ROGUE.formKey` (issue #179 / PR 7 D1+D3 —
 * the single source of the slug normalisation) and D1's one-line rule for
 * WHICH key an entry carries. Each of those suites would otherwise re-type
 * that rule at its own call site; this module is the one copy of it.
 *
 * WHAT IT MUST NEVER BECOME. A mirror. `formKey` here IS
 * `window.ROGUE.formKey` from the real `site/js/render.js` — the function the
 * page itself calls — so a change to D3's normalisation is exercised by every
 * consumer, not by a copy that drifts. A helper that re-implemented the slug
 * instead would be another mirror of it; that is the one shape this module
 * must not take (PR 7's rule for this scheme is: load the real function,
 * never re-type it).
 *
 * `render.js` is a plain IIFE over `window` whose load path only defines
 * functions, so an empty `{ window: {} }` sandbox is enough — no data files
 * are needed for `recId` / `formKey` / `esc`, all of which are pure. Suites
 * that need `ROGUE.data()` / `ROGUE.site()` bundle their own data into the
 * window (see test/ui/pokedex-browse.test.mjs) and are out of scope here.
 */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Load `site/js/render.js` into a fresh vm sandbox and hand back the identity
 * functions every Pokédex suite derives keys from.
 *
 * @returns {{ ROGUE: object, recId: Function, formKey: Function, esc: Function,
 *             entryKey: (record: object, form: object|null) => string }}
 *   `entryKey` is D1's rule and nothing else: a base entry's key IS its
 *   record id, a functional form's is `formKey(record.id, form.name)`. It is
 *   the one line of the scheme that is not in `render.js`, so it lives here
 *   once rather than in every suite.
 */
export function loadRogue() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'render.js'), 'utf8'), sandbox, { filename: 'render.js' });
  const ROGUE = sandbox.window.ROGUE;
  assert.ok(ROGUE && typeof ROGUE === 'object', 'site/js/render.js exposes ROGUE in the vm sandbox');
  const recId = ROGUE.recId;
  const formKey = ROGUE.formKey;
  assert.equal(typeof recId, 'function', 'site/js/render.js exposes ROGUE.recId in the vm sandbox');
  assert.equal(typeof formKey, 'function', 'site/js/render.js exposes ROGUE.formKey in the vm sandbox');
  /* `esc` is asserted for symmetry, not politeness: consumers compare the
   * page's ESCAPED attribute values against the data's (and derive keys from
   * raw names), so a sandbox that lost it would surface as the consumer's own
   * `TypeError` at the first call instead of this diagnostic. */
  assert.equal(typeof ROGUE.esc, 'function', 'site/js/render.js exposes ROGUE.esc in the vm sandbox');
  const entryKey = (record, form) => (form ? formKey(record.id, form.name) : record.id);
  return { ROGUE, recId, formKey, esc: ROGUE.esc, entryKey };
}