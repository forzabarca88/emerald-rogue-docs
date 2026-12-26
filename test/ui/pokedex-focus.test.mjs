/**
 * Pokedex hashchange focus restoration (issue #234): render() replaces
 * <main>.innerHTML on every hash change, which dropped keyboard focus to
 * <body>. Focus on a tile / prev-next link inside the replaced DOM must
 * survive the re-render: the selected panel (or its same-direction nav
 * link), and the same tile when returning to the overview.
 *
 * node --test, zero deps; Playwright resolved by the harness.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const SETTLE_TIMEOUT_MS = 10_000;

let server;
before(async () => {
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

const focusedInfo = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return {
      isBody: a === document.body,
      id: a ? a.id || null : null,
      classes: a ? [...a.classList].join(' ') : '',
      insideSpecies: !!a && !!a.closest && !!a.closest('.dex-species'),
    };
  });

test('pokedex.html: focus survives a tile click, a prev/next hop and the return to the overview', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'pokedex.html' });
  try {
    // ARRANGE — the first tile (bulbasaur, page 1 of the EX grid)
    const tile = page.locator('.dex-tile[data-dex-entry="bulbasaur"]');
    await tile.waitFor({ state: 'visible', timeout: SETTLE_TIMEOUT_MS });

    // ACT — focus then click the tile (a hashchange re-renders <main>)
    await tile.focus();
    await tile.click();
    await page.waitForFunction(() => !!document.getElementById('rec-pokedex-bulbasaur'), null, { timeout: SETTLE_TIMEOUT_MS });

    // ASSERT — focus is on the new panel, not <body>
    const afterTile = await focusedInfo(page);
    assert.equal(afterTile.isBody, false, 'focus dropped to <body> after a tile click (issue #234)');
    assert.ok(
      afterTile.id === 'rec-pokedex-bulbasaur' || afterTile.insideSpecies,
      `focus should be on the selected panel (or inside it), got id=${afterTile.id} classes=${afterTile.classes}`,
    );

    // ACT — focus then click the NEXT link (another hashchange re-render)
    const next = page.locator('.dex-species .dex-nav__link--next');
    await next.waitFor({ state: 'visible', timeout: SETTLE_TIMEOUT_MS });
    await next.focus();
    await next.click();
    // wait for the NEW panel specifically (bulbasaur → ivysaur, the next
    // base entry in dex order): a bare .dex-species check could pass on
    // the old panel before the hashchange re-render lands
    await page.waitForFunction(() => location.hash === '#rec-pokedex-ivysaur' && !!document.getElementById('rec-pokedex-ivysaur'), null, { timeout: SETTLE_TIMEOUT_MS });

    // ASSERT — focus is still inside the new detail (its NEXT link or panel)
    const afterNext = await focusedInfo(page);
    assert.equal(afterNext.isBody, false, 'focus dropped to <body> after a prev/next hop (issue #234)');
    assert.ok(afterNext.insideSpecies, `focus should stay inside the new .dex-species panel, got id=${afterNext.id} classes=${afterNext.classes}`);

    // ACT — return to the overview via the Back link
    const back = page.locator('.dex-back');
    await back.waitFor({ state: 'visible', timeout: SETTLE_TIMEOUT_MS });
    await back.focus();
    await back.click();
    await page.waitForFunction(
      () => {
        const overview = document.getElementById('dex-overview');
        return !!overview && !overview.hidden && !document.querySelector('.dex-species');
      },
      null,
      { timeout: SETTLE_TIMEOUT_MS },
    );

    // ASSERT — focus returns to a tile in the overview, not <body>
    const afterBack = await focusedInfo(page);
    assert.equal(afterBack.isBody, false, 'focus dropped to <body> on returning to the overview (issue #234)');
    assert.ok(afterBack.classes.includes('dex-tile'), `focus should return to a grid tile, got id=${afterBack.id} classes=${afterBack.classes}`);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
