/**
 * Search combobox aria-expanded (issue #237): renderQuery() must sync
 * aria-expanded with the results list's visibility, not only open() /
 * close() — clearing the query hides the list, so the combobox must
 * report collapsed again.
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

const listState = (page) =>
  page.evaluate(() => ({
    expanded: document.querySelector('.search-palette__input')?.getAttribute('aria-expanded') ?? null,
    listHidden: document.getElementById('search-palette-list')?.hidden,
  }));

test('search.html palette: aria-expanded follows the results list as the query appears and clears', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  const { page, errors, close } = await openPage({ path: 'index.html' });
  try {
    // ARRANGE — open the palette
    await page.click('#site-search-trigger');
    await page.waitForFunction(() => !document.getElementById('search-palette').hidden, null, { timeout: SETTLE_TIMEOUT_MS });

    // ACT — type a query with results
    await page.fill('.search-palette__input', 'mega');
    await page.waitForFunction(() => document.getElementById('search-palette-list')?.hidden === false, null, { timeout: SETTLE_TIMEOUT_MS });

    // ASSERT — list visible, combobox expanded
    assert.deepEqual(await listState(page), { expanded: 'true', listHidden: false }, 'aria-expanded must be true when results are listed');

    // ACT — clear the query (the list disappears)
    await page.fill('.search-palette__input', '');
    await page.waitForFunction(() => document.getElementById('search-palette-list')?.hidden === true, null, { timeout: SETTLE_TIMEOUT_MS });

    // ASSERT — list hidden, combobox collapsed again (issue #237)
    assert.deepEqual(await listState(page), { expanded: 'false', listHidden: true }, 'aria-expanded must follow the hidden list after clearing the query');
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await close();
  }
});
