/**
 * Data-consistency regressions (issues #296-#303).
 *
 * node --test, zero deps, no mocks: the data guards read the committed
 * data/*.json, the renderer guards vm-load the real site/js/render.js and
 * site/js/pages/config.js (the config-escape pattern), and the build
 * guards run the real scripts/build.mjs against temp copies of
 * site/ + scripts/ + data/. Every test asserts the end result the reader
 * or the build sees, never an implementation detail.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (name) => JSON.parse(readFileSync(path.join(root, 'data', name), 'utf8'));
const proseById = (data, id) => (Array.isArray(data.prose) ? data.prose : []).find((p) => p && p.id === id);
const recordById = (data, id) => (Array.isArray(data.records) ? data.records : []).find((r) => r && r.id === id);

/* ------------------------------------------------------------------ */
/* #296 — berry-field stage-duration range                            */
/* ------------------------------------------------------------------ */

test('#296: berry-field prose matches the stageDuration range in the data', () => {
  // ARRANGE — the committed items data
  const items = readJson('items.json');
  const berries = items.records.filter((r) => r.category === 'berries' && typeof r.stageDuration === 'number');
  const prose = proseById(items, 'berry-field');

  // ACT + ASSERT — the derived range is 1-24, with exactly the five
  // named berries at 1, so the prose must say so (not "from 3 minutes")
  assert.equal(Math.min(...berries.map((b) => b.stageDuration)), 1, 'fixture: the fastest berries take 1 minute/stage');
  assert.equal(Math.max(...berries.map((b) => b.stageDuration)), 24, 'fixture: the slowest berries take 24 minutes/stage');
  assert.deepEqual(
    berries.filter((b) => b.stageDuration === 1).map((b) => b.name).sort(),
    ['Bluk Berry', 'Nanab Berry', 'Pinap Berry', 'Razz Berry', 'Wepear Berry'],
    'fixture: the five 1-minute berries'
  );
  assert.ok(prose, 'berry-field prose block must exist');
  assert.ok(
    prose.text.includes('from 1 minute (Razz, Bluk, Nanab, Wepear and Pinap) up to 24 for Enigma'),
    `berry-field prose must name the 1-minute berries and the 24-minute top end:\n${prose.text}`
  );
  assert.doesNotMatch(prose.text, /from 3 minutes for Cheri/);
});

/* ------------------------------------------------------------------ */
/* #297 — rogue prose Charm/Curse count                               */
/* ------------------------------------------------------------------ */

test('#297: rogue prose counts the Charms/Curses in charms.json', () => {
  // ARRANGE
  const items = readJson('items.json');
  const charms = readJson('charms.json');
  const prose = proseById(items, 'rogue');

  // ACT + ASSERT
  assert.equal(charms.records.length, 43, 'fixture: charms.json holds 43 records');
  assert.ok(prose && prose.text.includes('43 Charms/Curses'), `rogue prose must say 43 Charms/Curses:\n${prose?.text}`);
  assert.doesNotMatch(prose.text, /42 Charms\/Curses/);
});

/* ------------------------------------------------------------------ */
/* #300 — routes terrain taxonomy names all seven terrains            */
/* ------------------------------------------------------------------ */

test('#300: type-taxonomy terrains cover every terrain the records use', () => {
  // ARRANGE
  const routes = readJson('routes.json');
  const tax = proseById(routes, 'type-taxonomy');
  const present = [];
  for (const r of routes.records) {
    if (typeof r.terrain === 'string' && r.terrain && !present.includes(r.terrain)) present.push(r.terrain);
  }

  // ACT + ASSERT — the structured list (the matrix columns) must name
  // Island too, in record first-appearance order, and the meta must not
  // still claim six
  assert.deepEqual(present, ['Field', 'Forest', 'Cave', 'Mountain', 'WaterFront', 'Urban', 'Island'], 'fixture: seven terrains present');
  assert.deepEqual(tax.terrains, present, 'type-taxonomy terrains must list all seven terrains');
  assert.doesNotMatch(routes.meta.description, /six terrain types/);
  for (const t of present) {
    assert.ok(routes.meta.description.includes(t), `routes meta description must name ${t}:\n${routes.meta.description}`);
  }
});

/* ------------------------------------------------------------------ */
/* #302 — dead stack.uncapped field                                   */
/* ------------------------------------------------------------------ */

test('#302: catching stacks carry no dead uncapped flag', () => {
  // ARRANGE
  const charms = readJson('charms.json');

  // ACT + ASSERT — "no cap" is the absence of cap/caps; the flag is dead
  for (const id of ['charm-catching', 'curse-catching']) {
    const record = recordById(charms, id);
    assert.ok(record, `fixture: ${id} must exist`);
    assert.ok(record.stack && typeof record.stack === 'object', `${id} must carry a stack`);
    assert.ok(!('uncapped' in record.stack), `${id}.stack must not carry the dead uncapped field`);
    assert.ok(!('cap' in record.stack) && !('caps' in record.stack), `${id} stays uncapped via absence of cap/caps`);
  }
});

/* ------------------------------------------------------------------ */
/* #298 — diffNote renders the own-side note for version-exclusive    */
/*        records                                                      */
/* ------------------------------------------------------------------ */

/** Load the real render.js into a vm sandbox at a given version. */
function loadRenderAt(version) {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'render.js'), 'utf8'), sandbox, { filename: 'render.js' });
  const ROGUE = sandbox.window.ROGUE;
  ROGUE.version = version;
  ROGUE.site = () => ({ versions: { labels: { vanilla: 'Vanilla', ex: 'EX' } } });
  return ROGUE;
}

test('#298: an EX-only single-sided record shows its own-side note under EX', () => {
  // ARRANGE — a real EX-only item with a single-sided { ex } difference
  const items = readJson('items.json');
  const record = recordById(items, 'normal-shard');
  assert.deepEqual(record.versions, ['ex'], 'fixture: normal-shard is EX-only');
  assert.deepEqual(Object.keys(record.differences), ['ex'], 'fixture: normal-shard has only an ex side');
  const rogue = loadRenderAt('ex');

  // ACT
  const html = rogue.diffNote(record);

  // ASSERT — the note the card renders, not the empty string the
  // other-side-only lookup used to produce under EX
  assert.ok(html.includes('card__diff'), `EX-only card must wear a diff note:\n${html}`);
  assert.ok(html.includes('forced Tera Type'), `the note must carry the ex-side text:\n${html}`);
});

test('#298 guard: a both-build single-sided record gains no own-side note', () => {
  // ARRANGE — cheri-berry ships in both builds with only an { ex } side:
  // under EX there is still no Vanilla side to differ from, so no note
  const items = readJson('items.json');
  const record = recordById(items, 'cheri-berry');
  assert.deepEqual(record.versions, ['vanilla', 'ex'], 'fixture: cheri-berry ships in both builds');
  assert.deepEqual(Object.keys(record.differences), ['ex'], 'fixture: cheri-berry has only an ex side');

  // ACT + ASSERT — no own-side fallback for shared records; the
  // other-side note still shows under Vanilla
  assert.equal(loadRenderAt('ex').diffNote(record), '', 'no note under EX for a both-build record');
  assert.ok(loadRenderAt('vanilla').diffNote(record).includes('Differs in EX'), 'Vanilla still shows the EX difference');
});

test('#298 guard: two-sided records keep the other-side note', () => {
  // ARRANGE — sitrus-berry has both sides
  const items = readJson('items.json');
  const record = recordById(items, 'sitrus-berry');
  assert.deepEqual(Object.keys(record.differences).sort(), ['ex', 'vanilla'], 'fixture: sitrus-berry has both sides');

  // ACT + ASSERT
  const html = loadRenderAt('ex').diffNote(record);
  assert.ok(html.includes('Differs in Vanilla') && html.includes('flat 30 HP'), `EX must show the Vanilla side:\n${html}`);
});

/* ------------------------------------------------------------------ */
/* #299 — config toggleCard renders differences                       */
/* ------------------------------------------------------------------ */

/** Render the config page in a vm sandbox (config-escape pattern). */
function renderConfigPage() {
  const main = { innerHTML: '' };
  const win = {
    ROGUE_DATA_SITE: readJson('site.json'),
    ROGUE_DATA_SETTINGS: readJson('settings.json'),
    'ROGUE_DATA_GAME-MODES': readJson('game-modes.json'),
    ROGUE_DATA_CAMPAIGNS: readJson('campaigns.json'),
    console,
    location: { search: '?version=ex' },
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  const sandbox = {
    window: win,
    document: {
      readyState: 'complete',
      addEventListener: () => {},
      querySelector: (sel) => (sel === 'main' ? main : null),
    },
    console,
  };
  vm.createContext(sandbox);
  for (const mod of ['data', 'version', 'render']) {
    vm.runInContext(readFileSync(path.join(root, 'site', 'js', mod + '.js'), 'utf8'), sandbox, { filename: mod + '.js' });
  }
  vm.runInContext(readFileSync(path.join(root, 'site', 'js', 'pages', 'config.js'), 'utf8'), sandbox, { filename: 'config.js' });
  return { html: main.innerHTML, rogue: win.ROGUE };
}

test('#299: an EX-only toggle card shows its Vanilla-absence note under EX', () => {
  // ARRANGE — toggle-affection is EX-only with a vanilla difference side
  const settings = readJson('settings.json');
  const record = recordById(settings, 'toggle-affection');
  assert.deepEqual(record.versions, ['ex'], 'fixture: toggle-affection is EX-only');
  assert.match(record.differences.vanilla, /does not exist in the Vanilla settings menu/);

  // ACT
  const { html, rogue } = renderConfigPage();
  assert.equal(rogue.version, 'ex', 'fixture: the sandbox renders under EX');

  // ASSERT — the card exists and carries the diff note (it used to render none)
  const cardStart = html.indexOf('id="rec-settings-toggle-affection"');
  assert.notEqual(cardStart, -1, 'toggle-affection card must render under EX');
  const card = html.slice(cardStart, html.indexOf('</article>', cardStart));
  assert.ok(card.includes('card__diff'), `toggle card must wear a diff note:\n${card}`);
  assert.ok(card.includes('Differs in Vanilla'), `the note must point at Vanilla:\n${card}`);
  assert.ok(card.includes('does not exist in the Vanilla settings menu'), `the note must carry the vanilla side:\n${card}`);
});

/* ------------------------------------------------------------------ */
/* #303 — validateDifferences subset check + whitelist                */
/* ------------------------------------------------------------------ */

/** Temp copy of the build inputs (site/, scripts/, data/), mutated, then built. */
function buildPoisoned(mutate) {
  const tmpRoot = mkdtempSync(path.join(os.tmpdir(), 'build-differences-'));
  try {
    cpSync(path.join(root, 'site'), path.join(tmpRoot, 'site'), { recursive: true });
    cpSync(path.join(root, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });
    cpSync(path.join(root, 'data'), path.join(tmpRoot, 'data'), { recursive: true });
    mutate(tmpRoot);
    const result = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: tmpRoot, encoding: 'utf8' });
    return { ...result, tmpRoot };
  } catch (err) {
    rmSync(tmpRoot, { recursive: true, force: true });
    throw err;
  }
}

test('#303: a difference side outside the record versions fails the build', () => {
  // ARRANGE — normal-shard is EX-only; a vanilla side describes a build
  // the record does not ship in
  const { status, stderr, tmpRoot } = buildPoisoned((tmpRoot) => {
    const dataPath = path.join(tmpRoot, 'data', 'items.json');
    const data = JSON.parse(readFileSync(dataPath, 'utf8'));
    recordById(data, 'normal-shard').differences.vanilla = 'A Vanilla side for an EX-only item.';
    writeFileSync(dataPath, JSON.stringify(data));
  });
  try {
    // ACT + ASSERT — the build rejects it, naming the record and the side
    assert.equal(status, 1, `poisoned build unexpectedly succeeded:\n${stderr}`);
    assert.ok(stderr.includes('normal-shard'), `error must name the record:\n${stderr}`);
    assert.ok(/differences\.vanilla/.test(stderr), `error must name the offending side:\n${stderr}`);
    assert.ok(/versions/.test(stderr), `error must explain the versions subset rule:\n${stderr}`);
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('#303: the seven intentional settings toggles are whitelisted', () => {
  // ARRANGE — the unmodified copy still carries the seven EX-only toggles
  // keyed by a vanilla side they do not ship in: exactly what the subset
  // check would reject without the whitelist
  const settings = readJson('settings.json');
  const whitelisted = settings.records.filter(
    (r) => Array.isArray(r.versions) && r.versions.length === 1 && r.versions[0] === 'ex' && r.differences && typeof r.differences.vanilla === 'string'
  );
  assert.equal(whitelisted.length, 7, 'fixture: seven EX-only settings records carry a vanilla difference side');

  // ACT — build the untouched copy
  const { status, stderr, tmpRoot } = buildPoisoned(() => {});
  try {
    // ASSERT — the whitelist lets the intentional absence notes through
    assert.equal(status, 0, `build with the whitelisted toggles unexpectedly failed:\n${stderr}`);
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});
