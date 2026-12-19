/**
 * Evolution-prose fact guard (issue #222): the items page's evolution
 * block claimed "level-up evolutions through the party menu are
 * intentionally disabled ... so item evolutions are the only form
 * changes you trigger directly". That is backwards: the rogue build
 * disables AUTO-evolution (the commented-out post-level-up call in
 * PartyMenuTryEvolution, src/party_menu.c, and the commented-out
 * post-battle block in TryEvolvePokemon, src/battle_main.c), while
 * level-up evolutions are still triggered manually from the party
 * menu's Evolve action (appended when GetEvolutionTargetSpecies
 * matches; CursorCb_Evolve runs the evolution scene; an up-arrow and a
 * post-battle popup flag ready mons). Stones stay player-triggered
 * too, so item evolutions are NOT the only form changes you trigger
 * directly.
 *
 * Reads data/items.json directly (single source of truth, ADR-0002): the
 * items page renders this prose block from data, so the data fix flows
 * through to the site with no JS changes.
 *
 * Plain file read, no mocks, no server, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ARRANGE - the evolution prose block of the items data (the block the
// items page's evolution section renders)
const items = JSON.parse(readFileSync(path.join(ROOT, 'data', 'items.json'), 'utf8'));
const prose = items.prose.find((p) => p.id === 'evolution');

test('the evolution prose block exists', () => {
  assert.ok(prose, 'data/items.json must carry the evolution prose block');
  assert.ok(typeof prose.text === 'string' && prose.text.length > 0, 'the block needs text');
});

test('the evolution prose says Pokémon no longer auto-evolve on the spot when they level up (#222)', () => {
  // ACT + ASSERT - what the rogue build disables is the automatic
  // evolution at level-up, stated as the Pokémon no longer evolving on
  // the spot when it levels up
  assert.match(
    prose.text,
    /no longer (auto-)?evolv/i,
    'the prose must say Pokémon no longer auto-evolve on the spot when they level up (issue #222)'
  );
  assert.match(
    prose.text,
    /\bwhen they level up\b/i,
    'the prose must tie the disabled auto-evolution to levelling up (issue #222)'
  );
});

test('the evolution prose says the party menu Evolve option is how you trigger level-up evolutions (#222)', () => {
  // ACT + ASSERT - the player-triggered path is the party menu Evolve
  // option, with the up-arrow and the post-battle popup flagging ready
  // mons and the player (not the game) running the evolution
  assert.match(
    prose.text,
    /\bEvolve option\b/i,
    'the prose must name the party menu Evolve option (issue #222)'
  );
  assert.match(
    prose.text,
    /\bup-arrow\b/i,
    'the prose must mention the up-arrow flagging ready mons (issue #222)'
  );
  assert.match(
    prose.text,
    /\bpopup\b/i,
    'the prose must mention the popup flagging ready mons (issue #222)'
  );
  assert.match(
    prose.text,
    /\byou trigger\b[^\n]*\blevel-up evolution\b/i,
    'the prose must say YOU trigger the level-up evolution (issue #222)'
  );
});

test('the backwards "only form changes you trigger directly" claim is gone (#222)', () => {
  // ACT + ASSERT - neither the old sentence nor its core claim may
  // survive the rewrite
  assert.ok(
    !/only form changes you trigger directly/i.test(prose.text),
    'the prose must not claim item evolutions are the only form changes you trigger directly (issue #222)'
  );
  assert.ok(
    !/intentionally disabled/i.test(prose.text),
    'the prose must not say party-menu level-up evolutions are intentionally disabled (issue #222)'
  );
});
