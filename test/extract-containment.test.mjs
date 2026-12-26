/**
 * Source guard for the extractor provider boundaries (audit DEV-02):
 * scripts/extract/quests.mjs and scripts/extract/pokedex.mjs both run
 * main() on import, so they have no importable seam — the containment
 * check at each provider boundary is pinned by plain file reads here,
 * while the preprocessor's include resolution (which is importable)
 * gets a behavioural test in preprocessor-containment.test.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('quests readRefFile contains vanilla reads inside the game repo', () => {
  // ARRANGE — the extractor source
  const source = readFileSync(path.join(root, 'scripts', 'extract', 'quests.mjs'), 'utf8');

  // ACT + ASSERT — readRefFile resolves the path and refuses anything
  // that does not stay under the repo root, before reading it
  const fn = source.slice(source.indexOf('function readRefFile'));
  assert.ok(fn.includes('path.resolve(repo, file)'), 'readRefFile must resolve the file against the repo');
  assert.ok(
    fn.includes('resolved.startsWith(path.resolve(repo) + path.sep)'),
    'readRefFile must containment-check the resolved path',
  );
});

test('pokedex vanilla provider contains file reads inside the game repo', () => {
  // ARRANGE — the extractor source
  const source = readFileSync(path.join(root, 'scripts', 'extract', 'pokedex.mjs'), 'utf8');

  // ACT + ASSERT — both provider callbacks containment-check before use
  const provider = source.slice(source.indexOf('const vanillaProvider'));
  assert.ok(provider.includes('assertGamePathContained(repo, f)'), 'vanilla fetch must containment-check its path');
  assert.ok(
    provider.includes('resolved.startsWith(path.resolve(repo) + path.sep)'),
    'vanilla existence check must containment-check its path',
  );
  assert.ok(
    source.includes('function assertGamePathContained'),
    'pokedex must define the shared containment helper',
  );
});
