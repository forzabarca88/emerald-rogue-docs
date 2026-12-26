/**
 * Unit tests for the shared C preprocessor (scripts/extract/preprocessor.mjs).
 * Imported directly (no mocks): `collectEnums` and `Preprocessor` over an
 * in-memory provider fixture. Covers issues #266-#270: arithmetic/hex enum
 * initializers, stale defCache after #define/#undef, stale outputCache after
 * a #define change, quotes inside block comments, and evalExpr gaps
 * (%, char literals, octal, division by zero, bare `defined`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Preprocessor, collectEnums, seedDefines } from '../scripts/extract/preprocessor.mjs';

const preprocessorUrl = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'extract', 'preprocessor.mjs');

/** Run a collectEnums scenario in a child process (fail() exits the process). */
function runCollectEnums(text) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'preprocessor-enum-'));
  try {
    const script = path.join(tmp, 'scenario.mjs');
    writeFileSync(script, `import { collectEnums } from ${JSON.stringify(preprocessorUrl)};\ncollectEnums(${JSON.stringify(text)}, 'test enum', new Map());\n`);
    return spawnSync(process.execPath, [script], { encoding: 'utf8' });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function makePp(files, entryDefines = []) {
  const map = new Map(Object.entries(files));
  const provider = {
    has(file) { return map.has(file); },
    fetch(file) { return map.get(file) ?? ''; },
  };
  return new Preprocessor({
    provider,
    defines: seedDefines(entryDefines),
    enums: new Map(),
    includeRoots: ['include'],
    label: 'test',
  });
}

test('#266: collectEnums evaluates arithmetic and hex initializers, not parseInt truncation', () => {
  // ARRANGE — an enum with a derived member and a hex member
  const text = 'enum { PREV = 4, NEXT = PREV + 1, HEX = 0x10, HEX_PLUS = HEX + 0x2, MINUS = HEX - 1, MULT = PREV * 2 };';

  // ACT
  const enums = collectEnums(text, 'test enum', new Map());

  // ASSERT — each member carries the C value, not the first token's value
  assert.equal(enums.get('PREV'), 4);
  assert.equal(enums.get('NEXT'), 5);
  assert.equal(enums.get('HEX'), 16);
  assert.equal(enums.get('HEX_PLUS'), 18);
  assert.equal(enums.get('MINUS'), 15);
  assert.equal(enums.get('MULT'), 8);
});

test('#266: collectEnums rejects a non-literal initializer loudly', () => {
  // ARRANGE + ACT — `UNKNOWN + 1` references an identifier that was never defined
  const result = runCollectEnums('enum { A = UNKNOWN + 1 };');

  // ASSERT — the run fails naming the unknown identifier, not a silent 0
  assert.notEqual(result.status, 0, `expected failure, got:\n${result.stdout}`);
  assert.match(result.stderr, /enum initializer references unknown UNKNOWN/);
});

test('#267: evalDefine reflects a redefinition in the same instance and drops #undef macros', () => {
  // ARRANGE — base defines, then a file that redefines BASE and undefs GONE
  const pp = makePp({
    'include/base.h': '#define BASE 3\n#define DERIVED BASE + 1\n#define GONE 9\nint x;\n',
    'include/redef.h': '#define BASE 10\n#undef GONE\nint y;\n',
  });
  pp.process('include/base.h', 'output');
  assert.equal(pp.evalDefine('DERIVED', 'test'), 4);

  // ACT — re-process after the redefinition file
  pp.process('include/redef.h', 'output');

  // ASSERT — DERIVED (cached through BASE) follows the new BASE, GONE is gone
  assert.equal(pp.evalDefine('DERIVED', 'test'), 11);
  assert.equal(pp.defines.has('GONE'), false);
});

test('#268: outputCache does not reuse an expansion computed before a #define change', () => {
  // ARRANGE — cond.h is unguarded and branches on FLAG; main.h includes it,
  // then redefines FLAG and includes it again
  const pp = makePp({
    'include/cond.h': '#if FLAG\nFLAG_ON\n#else\nFLAG_OFF\n#endif\n',
    'include/main.h': '#include "cond.h"\n#define FLAG 1\n#include "cond.h"\n',
  });

  // ACT
  const out = pp.process('include/main.h', 'output');

  // ASSERT — both expansions appear, in order, with the second seeing FLAG=1
  assert.ok(out.includes('FLAG_OFF'), `first expansion should be FLAG_OFF:\n${out}`);
  assert.ok(out.includes('FLAG_ON'), `second expansion should be FLAG_ON after the #define:\n${out}`);
  assert.ok(out.indexOf('FLAG_OFF') < out.indexOf('FLAG_ON'), 'expansions must stay in include order');
});

test('#269: a quote inside a block comment does not start a string', () => {
  // ARRANGE — a block comment containing a quote, followed by real code
  const pp = makePp({
    'include/a.h': 'int a; /* "quoted" */ int b; // trailing\n#define ANSWER 42\n',
  });

  // ACT
  const out = pp.process('include/a.h', 'output');

  // ASSERT — the comment is stripped and the code after it survives intact
  assert.equal(out.trim(), 'int a;  int b;');
  assert.equal(pp.evalDefine('ANSWER', 'test'), 42);
});

test('#270: evalExpr supports %, char literals, octal and bare defined', () => {
  // ARRANGE
  const pp = makePp({});

  // ACT + ASSERT — end values, not parser internals
  assert.equal(pp.evalExpr('10 % 3', 'test'), 1);
  assert.equal(pp.evalExpr("'a'", 'test'), 97);
  assert.equal(pp.evalExpr("'\\n'", 'test'), 10);
  assert.equal(pp.evalExpr('010', 'test'), 8);
  assert.equal(pp.evalExpr('0x10 + 010', 'test'), 24);
  assert.equal(pp.evalExpr('defined(FOO)', 'test'), 0);
  pp.defines.set('FOO', { params: null, body: '1' });
  assert.equal(pp.evalExpr('defined FOO', 'test'), 1);
  assert.equal(pp.evalExpr('defined(FOO)', 'test'), 1);
  assert.equal(pp.evalExpr('defined BAR', 'test'), 0);
});

test('#270: evalExpr parses hex and octal char-literal escapes', () => {
  // ARRANGE
  const pp = makePp({});

  // ACT + ASSERT — end values, not parser internals
  assert.equal(pp.evalExpr("'A'", 'test'), 65);
  assert.equal(pp.evalExpr("'\\n'", 'test'), 10);
  assert.equal(pp.evalExpr("'\\\\'", 'test'), 92);
  assert.equal(pp.evalExpr("'\\x41'", 'test'), 65);
  assert.equal(pp.evalExpr("'\\101'", 'test'), 65);
});

test('isIncludeGuarded: a #endif // GUARD header keeps its first expansion on re-include after a #define change', () => {
  // ARRANGE — guarded.h branches on FLAG; main.h includes it, redefines FLAG, and includes it again
  const pp = makePp({
    'include/guarded.h': '#ifndef GUARDED_H\n#define GUARDED_H\n#if FLAG\nFLAG_ON\n#else\nFLAG_OFF\n#endif\n#endif // GUARDED_H\n',
    'include/main.h': '#include "guarded.h"\n#define FLAG 1\n#include "guarded.h"\n',
  });

  // ACT
  const out = pp.process('include/main.h', 'output');

  // ASSERT — the guarded first expansion is replayed, so FLAG_ON never appears
  assert.ok(out.includes('FLAG_OFF'), `first expansion should be FLAG_OFF:\n${out}`);
  assert.ok(!out.includes('FLAG_ON'), `guarded header must not be re-walked after the #define change:\n${out}`);
  assert.equal(out.split('FLAG_OFF').length - 1, 2, `first expansion should be kept on re-include:\n${out}`);
});

test('#270: evalExpr throws on division by zero instead of yielding NaN/Infinity', () => {
  // ARRANGE
  const pp = makePp({});

  // ACT + ASSERT
  assert.throws(() => pp.evalExpr('1 / 0', 'test'), /division by zero/);
  assert.throws(() => pp.evalExpr('1 % 0', 'test'), /division by zero/);
});
