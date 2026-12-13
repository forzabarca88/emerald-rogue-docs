/**
 * Placement-caption fact guard (issue #195): the "How rooms are placed"
 * section intro is the one piece of gameplay prose hardcoded in
 * site/js/pages/gameplay.js (relocating it to data is a bigger refactor
 * for later). The old caption drew two complaints:
 *
 *   1. "Every path starts as all routes" reads as nonsense, and the
 *      caption carried a banned em-dash.
 *   2. "(weights to 200, percentages to 100%)" never explained what a
 *      weight or a percentage actually does in path generation (does
 *      100% mean always? what does 200 buy over 100?).
 *
 * The replacement must match the generator (game repo
 * src/rogue_adventurepaths.c, baseline v2.2.1a): GenerateRoomPlacements
 * fills every tile with routes first ("Place routes on all tiles for
 * now, so other encounters can choose to replace them"), specials then
 * enter via a once-per-path roll (RogueRandomChance(60,0) etc.), a
 * tiered chance (den/gap per-route rolls), or SelectRoomType's
 * RogueWeightQuery_SelectRandomFromWeights draw, where a weight is a
 * relative priority among the candidates for a slot, NOT a probability
 * (200 is simply the highest weight any room carries: the legendary).
 *
 * Plain file read, no mocks, no server, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(path.join(ROOT, 'site', 'js', 'pages', 'gameplay.js'), 'utf8');

/**
 * Read the string-literal arguments that follow the section-id argument
 * of a ROGUE.section(id, eyebrow, heading, intro, body) call, so the
 * guard pins the rendered copy instead of mirroring it.
 */
function sectionArgs(sectionId, count) {
  const call = SRC.match(new RegExp(`ROGUE\\.section\\(\\s*'${sectionId}'\\s*,`));
  assert.ok(
    call,
    `site/js/pages/gameplay.js must carry a ROGUE.section call for '${sectionId}'`
  );
  const literals = [];
  let i = call.index + call[0].length;
  while (literals.length < count && i < SRC.length) {
    while (i < SRC.length && /[\s,]/.test(SRC[i])) i += 1;
    const quote = SRC[i];
    assert.ok(
      quote === '"' || quote === "'",
      `expected a quoted string argument in the '${sectionId}' section call`
    );
    let j = i + 1;
    let value = '';
    while (j < SRC.length && SRC[j] !== quote) {
      if (SRC[j] === '\\') {
        value += SRC[j + 1];
        j += 2;
      } else {
        value += SRC[j];
        j += 1;
      }
    }
    literals.push(value);
    i = j + 1;
  }
  assert.equal(literals.length, count, `could not read ${count} string arguments of the '${sectionId}' section call`);
  return literals;
}

const [, heading, intro] = sectionArgs('gp-placement', 3);

test('the gp-placement section exists with its heading', () => {
  assert.match(heading, /\bplaced\b/i, 'the section heading must still describe placement');
  assert.ok(intro.length > 0, 'the gp-placement section needs an intro line');
});

test('the intro drops the nonsense line and the banned em-dash (#195)', () => {
  assert.ok(
    !intro.includes('Every path starts as all routes'),
    'the intro must not carry the "Every path starts as all routes" line (issue #195)'
  );
  assert.ok(
    !/[\u2013\u2014\u2015]/.test(intro),
    'the intro must not carry em/en dashes (AGENTS.md writing style)'
  );
});

test('the intro says routes fill every column by default and names the three earn-a-spot routes (#195)', () => {
  assert.match(intro, /\broutes?\b[^.;]*\bevery column\b/i, 'the intro must say routes fill every column by default');
  assert.match(intro, /path roll/i, 'the intro must name the one-time path roll');
  assert.match(intro, /placement weight/i, 'the intro must name the competing placement weight');
  assert.match(intro, /tiered badge chance/i, 'the intro must name the tiered badge chances');
});

test('the intro explains both bar scales and what weight and percentage mean (#195)', () => {
  assert.match(intro, /\bweights?\b[^.]*\b0 to 200\b/i, 'the intro must give the weight scale (0 to 200)');
  assert.match(intro, /\bpercentages?\b[^.]*\b0 to 100\b/i, 'the intro must give the percentage scale (0 to 100)');
  assert.match(intro, /relative priority/i, 'a weight must be explained as a relative priority');
  assert.match(intro, /not a probability/i, 'a weight must be explained as NOT a probability');
  assert.match(intro, /highest weight/i, 'the intro must say 200 is simply the highest weight, not "double" anything');
  assert.match(intro, /chance that room's roll succeeds/i, 'a percentage must be explained as the chance that room\'s roll succeeds');
  assert.match(intro, /100% means the roll always lands/i, 'the intro must answer "does 100% mean always?"');
  assert.match(intro, /never that the slot is guaranteed/i, 'the intro must say 100% does not guarantee the slot');
});

test('the intro still points readers at the exact figures', () => {
  assert.match(intro, /mono labels/i, 'the intro should keep directing readers to the mono labels for exact figures');
});