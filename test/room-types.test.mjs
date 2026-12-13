/**
 * Room-type card guard (issue #196): the 17 room-type records in
 * data/adventure.json render as the gameplay page's room cards, and the
 * issue asked for three things the data has to keep delivering:
 *
 *   1. Drastically reduced prose: every room-type description ≤ 60 words
 *      and no em-dashes (the AGENTS.md style rule; en-dash badge ranges
 *      like "badges 0–5" are the repo's standard range typography and
 *      stay, matching the byte-stable placement notes).
 *   2. The meta.description room-type count matches the record count —
 *      the drift #196 found (it said 16 while 17 records existed) and
 *      that renders as the gp-rooms section intro on the gameplay page.
 *   3. Mode-conditional availability lives in the structured `modes`
 *      field (rendered as text-bearing chips by the gameplay-local room
 *      card renderer, site/js/pages/gameplay.js), never in prose alone:
 *      MODE_DIFFERS below is the CLOSED set of records whose availability
 *      differs by run mode, each entry citing the record's own cited
 *      facts. A record outside the set carries no modes field, a record
 *      inside it carries exactly the listed modes, and no room-type
 *      description names a mode (the chips are the carriers).
 *
 * Plain file read of data/adventure.json, no mocks, no server (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const adventure = JSON.parse(readFileSync(path.join(ROOT, 'data', 'adventure.json'), 'utf8'));
const roomTypes = adventure.records.filter((r) => r.category === 'room-type');

/* The three run modes the chips carry (data/adventure.json `modes[].mode`). */
const MODE_IDS = ['classic', 'fast', 'gauntlet'];

/*
 * The closed set of room-type records whose availability differs by run
 * mode — each entry cites the record's own `source` facts (the citations
 * are unchanged by the #196 rework), so the set is derived from the game
 * code, not from the prose:
 *   room-reststop        Gauntlet disables rival encounters (rogue_settings.c
 *                        L58) and the badge-0 Gauntlet path's last route
 *                        column becomes a Full Rest Stop (rogue_adventurepaths.c
 *                        L665-676)
 *   room-legendary       Fast Path snaps the assigned badge to the even column;
 *                        hidden-route segments host no legendaries
 *                        (rogue_controller.c L5042-5095)
 *   room-team-hideout    two per run in Classic + Fast Path (Early + Pre-Legend),
 *                        none in Gauntlet; Fast Path snaps Early to an even badge
 *                        (rogue_adventurepaths.c L382-388, rogue_controller.c
 *                        L5184-5205)
 *   room-honey-tree      the 60% path roll never runs in Gauntlet
 *                        (rogue_adventurepaths.c L731-733)
 *   room-dark-deal       Gauntlet waives the multiple-of-3 skip, keeps the 25%
 *                        roll (rogue_adventurepaths.c L782-794)
 *   room-lab             never in Gauntlet (rogue_adventurepaths.c L783-802)
 *   room-shrine          always placed in Gauntlet (rogue_adventurepaths.c
 *                        L739-741)
 *   room-gameshow        never in Gauntlet (rogue_adventurepaths.c L784-825)
 *   room-wild-den        Fast Path hidden-route steps: every leftover route of
 *                        the segment becomes a den (rogue_adventurepaths.c
 *                        L869-880)
 *   room-none            gaps never happen in Gauntlet (rogue_adventurepaths.c
 *                        L678-721)
 */
const MODE_DIFFERS = {
  'room-reststop': ['gauntlet'],
  'room-legendary': ['fast'],
  'room-team-hideout': ['classic', 'fast', 'gauntlet'],
  'room-honey-tree': ['gauntlet'],
  'room-dark-deal': ['gauntlet'],
  'room-lab': ['gauntlet'],
  'room-shrine': ['gauntlet'],
  'room-gameshow': ['gauntlet'],
  'room-wild-den': ['fast'],
  'room-none': ['gauntlet'],
};

const wordCount = (text) => String(text ?? '').trim().split(/\s+/).filter(Boolean).length;
const hasEmDash = (text) => /[\u2014\u2015]/.test(String(text ?? ''));

test('every room-type description is reduced prose: ≤ 60 words, no em-dashes', () => {
  assert.ok(roomTypes.length > 0, 'data/adventure.json must carry room-type records');
  for (const record of roomTypes) {
    const words = wordCount(record.description);
    assert.ok(words <= 60, `${record.id}: description is ${words} words (issue #196 cap: 60)`);
    assert.ok(!hasEmDash(record.description), `${record.id}: description carries an em-dash (banned style)`);
  }
});

test('meta.description states the room-type count the records actually carry', () => {
  // The intro renders as the gp-rooms section head (gameplay.js), so the
  // number in it must be the number of records on the page.
  const m = String(adventure.meta?.description ?? '').match(/the (\d+) room types/);
  assert.ok(m, 'meta.description must state the room-type count ("the N room types")');
  assert.equal(
    Number(m[1]),
    roomTypes.length,
    `meta.description says ${m[1]} room types but data/adventure.json carries ${roomTypes.length}`
  );
});

test('mode-conditional records carry the structured modes field, and only they do', () => {
  const withModes = roomTypes.filter((r) => r.modes !== undefined).map((r) => r.id);
  // the closed set: exactly the records whose availability differs by mode
  assert.deepEqual(
    [...withModes].sort(),
    Object.keys(MODE_DIFFERS).sort(),
    'the records carrying a modes field must be exactly the mode-conditional set (MODE_DIFFERS)'
  );
  for (const [id, expectedModes] of Object.entries(MODE_DIFFERS)) {
    const record = roomTypes.find((r) => r.id === id);
    assert.ok(record, `${id} must be a room-type record`);
    assert.ok(Array.isArray(record.modes), `${id} must carry a structured modes array`);
    const modeIds = record.modes.map((m) => m && m.mode);
    assert.deepEqual(
      [...modeIds].sort(),
      [...expectedModes].sort(),
      `${id}: modes must cover exactly ${expectedModes.join('/')} (got ${modeIds.join('/')})`
    );
    for (const entry of record.modes) {
      assert.ok(MODE_IDS.includes(entry.mode), `${id}: modes entry mode "${entry?.mode}" is not a run mode`);
      assert.ok(
        typeof entry.text === 'string' && entry.text.trim().length > 0,
        `${id}: modes entry "${entry.mode}" must carry non-empty condition text`
      );
      assert.ok(!hasEmDash(entry.text), `${id}: modes entry "${entry.mode}" carries an em-dash`);
    }
  }
});

test('no room-type description names a run mode (the chips are the carriers)', () => {
  // The issue asked for the mode conditions as visual indicators instead
  // of words: a description that re-states a mode condition would make the
  // chip redundant and let the prose drift back.
  for (const record of roomTypes) {
    const lower = String(record.description ?? '').toLowerCase();
    for (const phrase of ['classic', 'fast path', 'gauntlet']) {
      assert.ok(
        !lower.includes(phrase),
        `${record.id}: description names "${phrase}" — the mode condition belongs in the modes field`
      );
    }
  }
});