/*
 * The `~`-is-not-a-CSS-selector HARD RULE (issue #179 / PR 7 D1), ENFORCED.
 *
 * A Pokédex entry key for a functional FORM carries a `~`
 * (`ROGUE.formKey` → 'charizard~mega-charizard-x'), and `~` is a CSS
 * SIBLING COMBINATOR. So `document.querySelector('#rec-pokedex-' + key)`
 * does not "fail to find" a form — the selector parses as a combinator and
 * the call throws a `SyntaxError` in the browser (or silently matches the
 * wrong node), while every node:test suite stays GREEN: the DOM the suites
 * drive is Chromium's, and no suite looks a FORM entry up by selector.
 * The rule is documented in three places already — `ROGUE.formKey`'s
 * docblock (site/js/render.js), DESIGN.md and the Pokédex suites' headers —
 * but a documented rule with no enforcement is a rule one commit from being
 * broken. This is that enforcement: a plain source scan over `site/js/`, no
 * DOM and no Playwright, so it runs everywhere `npm test` runs.
 *
 * THE RULE: every lookup of an entry is `document.getElementById(...)`
 * (pokedex.js's scroll target does exactly that). Nothing under `site/js/`
 * may hand a `rec-pokedex` expression to `querySelector`/`querySelectorAll`.
 * Measured when this guard landed: 0 offenders, and every `rec-pokedex`
 * occurrence in `site/js/` is either prose or one of the two HASH-parsing
 * regexes (`REC_HASH` in pokedex.js, `DEX_SPECIES_ANCHOR` in search.js) —
 * a regex is not a selector, so neither is an offender.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Every `.js` under `site/js/`, recursively. */
function jsFilesUnder(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return jsFilesUnder(full);
    return full.endsWith('.js') ? [full] : [];
  });
}

/** The argument source of every `querySelector(`/`querySelectorAll(` call. */
function selectorArgs(src) {
  const out = [];
  for (const m of src.matchAll(/\bquerySelector(?:All)?\s*\(/g)) {
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
    }
    out.push({ at: src.slice(0, m.index).split('\n').length, arg: src.slice(m.index + m[0].length, Math.max(i - 1, m.index + m[0].length)) });
  }
  return out;
}

test('no querySelector call under site/js/ is passed a rec-pokedex expression (the ~ is a CSS combinator)', () => {
  // ARRANGE — every selector argument in the site's own source
  const files = jsFilesUnder(path.join(root, 'site', 'js'));
  const calls = files.flatMap((file) => selectorArgs(readFileSync(file, 'utf8')).map((c) => ({ file: path.relative(root, file), ...c })));
  // ACT — the offenders: a selector argument that names the anchor scheme
  const offenders = calls.filter((c) => c.arg.includes('rec-pokedex'));
  // ASSERT — the scan is not vacuous, and there are no offenders
  assert.ok(
    calls.length > 0,
    `the guard found ${calls.length} querySelector/querySelectorAll calls under site/js/ — a zero means the ` +
    'pattern broke, not that the rule holds, so this fails instead of passing silently'
  );
  assert.deepEqual(
    offenders.map((c) => `${c.file}:${c.at}  querySelector(${c.arg.trim()})`),
    [],
    'a #rec-pokedex-… selector is NEVER valid: a functional form\u2019s key contains `~`, a CSS SIBLING ' +
    'COMBINATOR, so the selector parses as a combinator and the call throws a SyntaxError in the browser ' +
    '(or matches the wrong node) while the test suite stays green. Use ' +
    'document.getElementById(ROGUE.recId(\'pokedex\', entry.key)) — the rule in ROGUE.formKey\u2019s docblock ' +
    'and DESIGN.md, and what pokedex.js\u2019s own scroll target does.'
  );
});