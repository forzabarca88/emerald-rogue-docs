/**
 * Containment test for the shared C preprocessor's #include resolution
 * (audit DEV-02): an include that climbs above the virtual repo root
 * (`../../secret.h`) must never reach the provider. The preprocessor
 * fails via process.exit, so each case runs in a child Node process
 * importing the real scripts/extract/preprocessor.mjs over an
 * in-memory provider fixture (the provider interface is the seam, not
 * a mock of the code under test).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preprocessorUrl = path.join(root, 'scripts', 'extract', 'preprocessor.mjs');

/** Run one preprocessor scenario in a child process; returns the spawn result. */
function runScenario(files, entry) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'preprocessor-containment-'));
  try {
    const script = path.join(tmp, 'scenario.mjs');
    const providerEntries = JSON.stringify(files);
    writeFileSync(
      script,
      `import { Preprocessor, seedDefines } from ${JSON.stringify(preprocessorUrl)};
const files = new Map(${providerEntries});
const provider = {
  has(file) { console.error('ASKED ' + file); return files.has(file); },
  fetch(file) { return files.get(file) ?? ''; },
};
const pp = new Preprocessor({ provider, defines: seedDefines([]), enums: new Map(), includeRoots: ['include'], label: 'test' });
process.stdout.write(pp.process(${JSON.stringify(entry)}, 'output'));
`,
    );
    return spawnSync(process.execPath, [script], { encoding: 'utf8' });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

test('an #include escaping the repo root never reaches the provider', () => {
  // ARRANGE — main.h climbs two levels above the root; the provider
  // would happily serve the escaping path if asked.
  const files = [
    ['include/main.h', '#include "../../secret.h"\nint x;\n'],
    ['../secret.h', 'SECRET-CONTENT'],
  ];

  // ACT
  const result = runScenario(files, 'include/main.h');

  // ASSERT — the run fails and the provider was never asked for the escape
  assert.notEqual(result.status, 0, `escaping include unexpectedly succeeded:\n${result.stdout}\n${result.stderr}`);
  assert.ok(!result.stderr.includes('ASKED ../secret.h'), 'provider was asked for an escaping path:\n' + result.stderr);
  assert.ok(!result.stdout.includes('SECRET-CONTENT'), 'escaping include content leaked into output');
});

test('a normal relative #include still resolves through the provider', () => {
  // ARRANGE — a plain sibling-directory include
  const files = [
    ['include/main.h', '#include "sub/ok.h"\nint x;\n'],
    ['include/sub/ok.h', 'OK-CONTENT'],
  ];

  // ACT
  const result = runScenario(files, 'include/main.h');

  // ASSERT — the include is inlined as before
  assert.equal(result.status, 0, `normal include failed:\n${result.stdout}\n${result.stderr}`);
  assert.ok(result.stdout.includes('OK-CONTENT'), 'included content missing:\n' + result.stdout);
});
