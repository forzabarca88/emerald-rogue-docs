/**
 * Browser-level regressions for issues #298, #299, #300 and #301.
 *
 * Playwright driver (test/ui/harness.mjs), same shape as the other UI
 * suites: startServer in before(), closeAll + server.close in after(),
 * skipIfNoPlaywright guard per test. Each test asserts what the reader
 * sees on the served page, derived from the committed data files.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const items = JSON.parse(readFileSync(path.join(root, 'data', 'items.json'), 'utf8'));
const settings = JSON.parse(readFileSync(path.join(root, 'data', 'settings.json'), 'utf8'));
const routes = JSON.parse(readFileSync(path.join(root, 'data', 'routes.json'), 'utf8'));

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the dist/ build too so a
  // Playwright-less CI job does not race N concurrent builds against the
  // e2e suite's own build (the guard every other UI file uses).
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

test('#298: an EX-only item card shows its own-side difference note under EX', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE — the real EX-only record whose only difference side is ex
  const record = items.records.find((r) => r.id === 'normal-shard');
  assert.deepEqual(record.versions, ['ex'], 'fixture: normal-shard is EX-only');
  assert.deepEqual(Object.keys(record.differences), ['ex'], 'fixture: normal-shard has a single ex side');

  const { page, errors, close } = await openPage({ path: 'items.html', version: 'ex' });
  try {
    // ACT — deep-link straight to the card (page 1 renders it)
    await page.goto(page.url().split('?')[0] + '#rec-items-normal-shard', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#rec-items-normal-shard .card__diff', { timeout: 10000 });

    // ASSERT
    const diff = await page.evaluate(() => document.getElementById('rec-items-normal-shard').querySelector('.card__diff').textContent);
    assert.ok(diff.includes('forced Tera Type'), `EX-only card must show its ex-side note (got ${JSON.stringify(diff)})`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('#299: an EX-only toggle card shows its Vanilla-absence note under EX', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE — the real EX-only toggle whose vanilla side explains its absence
  const record = settings.records.find((r) => r.id === 'toggle-affection');
  assert.deepEqual(record.versions, ['ex'], 'fixture: toggle-affection is EX-only');
  assert.match(record.differences.vanilla, /does not exist in the Vanilla settings menu/);

  const { page, errors, close } = await openPage({ path: 'config.html', version: 'ex' });
  try {
    // ACT
    const diff = await page.evaluate(() => {
      const card = document.getElementById('rec-settings-toggle-affection');
      return card ? card.querySelector('.card__diff')?.textContent ?? null : null;
    });

    // ASSERT
    assert.ok(diff, 'EX-only toggle card must wear a diff note');
    assert.ok(diff.includes('Differs in Vanilla'), `the note must point at Vanilla (got ${JSON.stringify(diff)})`);
    assert.ok(diff.includes('does not exist in the Vanilla settings menu'), `the note must carry the vanilla side (got ${JSON.stringify(diff)})`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});

test('#301: no empty starter_challenges section renders, in either version', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  for (const version of ['ex', 'vanilla']) {
    const { page, errors, close } = await openPage({ path: 'quests.html', version });
    try {
      // ACT
      const facts = await page.evaluate(() => ({
        starter: document.getElementById('quest-starter_challenges'),
        emptyNotes: document.querySelectorAll('.quest-group__empty').length,
        groups: document.querySelectorAll('.quest-group').length,
        chips: document.querySelectorAll('.section-nav a').length,
      }));

      // ASSERT — the empty declared group renders neither a section
      // nor a strip chip, and no 0-count note appears anywhere
      assert.equal(facts.starter, null, `no #quest-starter_challenges section under ${version}`);
      assert.equal(facts.emptyNotes, 0, `no empty-group note under ${version}`);
      assert.equal(facts.groups, 8, `8 non-empty groups render under ${version}`);
      assert.equal(facts.chips, 8, `8 strip chips render under ${version}`);
      assert.deepEqual(errors, [], `unexpected page errors under ${version}: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  }
});

test('#300: the route matrix has an Island column', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE — the taxonomy now names all seven terrains
  const tax = routes.prose.find((p) => p.id === 'type-taxonomy');
  assert.ok(tax.terrains.includes('Island'), 'fixture: Island is in the taxonomy');

  const { page, errors, close } = await openPage({ path: 'routes.html', version: 'ex' });
  try {
    // ACT
    const facts = await page.evaluate(() => ({
      islandCells: document.querySelectorAll('#routes-table .route-matrix__row--region [data-terrain="Island"]').length,
      islandHead: [...document.querySelectorAll('#routes-table .route-matrix__row--head [data-terrain]')].map((el) => el.getAttribute('data-terrain')),
    }));

    // ASSERT — one Island count cell per region (4) and an Island head column
    assert.equal(facts.islandCells, 4, 'one Island count cell per region');
    assert.ok(facts.islandHead.includes('Island'), `Island must head a matrix column (got ${facts.islandHead.join(', ')})`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
