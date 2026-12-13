/**
 * Hub-name fact guard (issue #194): the hub is NOT fixedly named
 * "Pokémon Hub" on the save. The player names it during the opening
 * set-up: the intro script asks "What is the name of the village?" and
 * runs the hub naming screen (game repo data/maps/Rogue_Intro/
 * scripts.pory -> ChangePokemonHubName -> DoNamingScreen
 * NAMING_SCREEN_POKEMON_HUB, stored in gSaveBlock2Ptr->pokemonHubName).
 * "The Pokémon Hub" is only the pre-intro placeholder (src/strings.c).
 *
 * Reads data/hub.json directly (single source of truth, ADR-0002): the
 * hub page and the gameplay hub section both render this prose block
 * from data, so the data fix flows through to both pages with no JS
 * changes.
 *
 * Plain file read, no mocks, no server, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const hub = JSON.parse(readFileSync(path.join(ROOT, 'data', 'hub.json'), 'utf8'));
const prose = hub.prose.find((p) => p.id === 'what-the-hub-is');

test('the what-the-hub-is prose block exists', () => {
  assert.ok(prose, 'data/hub.json must carry the what-the-hub-is prose block');
  assert.ok(typeof prose.text === 'string' && prose.text.length > 0, 'the block needs text');
});

test('the hub prose no longer claims a fixed "Pokémon Hub" save name (#194)', () => {
  // Prose mixes curly and straight quotes; normalise before matching.
  const text = prose.text.replace(/[\u201C\u201D]/g, '"');
  assert.ok(
    !/named "Pokémon Hub"/.test(text),
    'the prose must not claim the hub is named "Pokémon Hub" on the save (issue #194)'
  );
});

test('the hub prose states the player names the hub during initial setup (#194)', () => {
  assert.match(
    prose.text,
    /\byou\b[^.]*\bname\b/i,
    'the prose must say the player names the hub (issue #194)'
  );
  assert.match(
    prose.text,
    /\b(set-?up|opening|intro)\b/i,
    'the prose must place the naming at the opening set-up (issue #194)'
  );
});