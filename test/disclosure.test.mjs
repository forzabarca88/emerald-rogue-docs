/**
 * AI disclosure guard (AGENTS.md "AI Use Disclosure"): every piece of content
 * intended for users must carry this verbatim sentence:
 *
 *   This project was primarily implemented with generative AI. Please review all code/content accordingly before use.
 *
 * Checked on the four mandated surfaces:
 *   - README.md (the repo front page first-time visitors read),
 *   - data/site.json site.footer.text (the single source of truth site/js/nav.js
 *     renders into every page footer when JS is on),
 *   - the static no-JS footer of all 12 site/*.html shells (the shells mirror
 *     what nav.js injects from site.json, so the static markup must carry the
 *     same sentence for no-JS visitors),
 *   - the root SECURITY.md (the public vulnerability-disclosure channel
 *     end-users and reporters read directly).
 *
 * Plain file reads, no mocks, no server, no deps (node:test).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const DISCLOSURE =
  'This project was primarily implemented with generative AI. Please review all code/content accordingly before use.';

/** The 12 static page shells, each with its own static no-JS footer. */
const SHELLS = [
  'index',
  'gameplay',
  'versions',
  'quests',
  'config',
  'hub',
  'safari',
  'routes',
  'pokedex',
  'items',
  'mechanics',
  '404',
];

test('README.md carries the mandated AI disclosure sentence verbatim', () => {
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(
    readme.includes(DISCLOSURE),
    'README.md must contain the verbatim AI disclosure sentence mandated by AGENTS.md'
  );
});

test('CONTRIBUTING.md carries the mandated AI disclosure sentence verbatim', () => {
  const contributing = readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8');
  assert.ok(
    contributing.includes(DISCLOSURE),
    'CONTRIBUTING.md must contain the verbatim AI disclosure sentence mandated by AGENTS.md'
  );
});

test('root SECURITY.md carries the mandated AI disclosure sentence verbatim', () => {
  const security = readFileSync(path.join(ROOT, 'SECURITY.md'), 'utf8');
  assert.ok(
    security.includes(DISCLOSURE),
    'SECURITY.md must contain the verbatim AI disclosure sentence mandated by AGENTS.md'
  );
});

test('data/site.json site.footer.text carries the mandated AI disclosure sentence verbatim', () => {
  const site = JSON.parse(readFileSync(path.join(ROOT, 'data', 'site.json'), 'utf8'));
  const text = site.site && site.site.footer && site.site.footer.text;
  assert.equal(typeof text, 'string', 'data/site.json site.footer.text must be a string');
  assert.ok(
    text.includes(DISCLOSURE),
    'site.footer.text must contain the verbatim AI disclosure sentence (nav.js renders it into every JS-on footer)'
  );
});

test('all 12 static shells carry the disclosure in their static footer', () => {
  // Non-vacuity guard: the shells on disk must be exactly the list checked,
  // so a renamed/added/removed shell cannot slip through untested.
  const onDisk = readdirSync(path.join(ROOT, 'site'))
    .filter((name) => name.endsWith('.html'))
    .map((name) => name.replace(/\.html$/, ''))
    .sort();
  assert.deepEqual(
    onDisk,
    [...SHELLS].sort(),
    'the site/*.html shell set drifted from the expected 12 shells'
  );

  for (const stem of SHELLS) {
    const html = readFileSync(path.join(ROOT, 'site', `${stem}.html`), 'utf8');
    const footer = html.match(/<footer id="site-footer">[\s\S]*?<\/footer>/);
    assert.ok(footer, `${stem}.html: no static <footer id="site-footer"> block found`);
    assert.ok(
      footer[0].includes(DISCLOSURE),
      `${stem}.html: the static footer must contain the verbatim AI disclosure sentence`
    );
  }
});