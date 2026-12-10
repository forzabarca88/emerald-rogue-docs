/**
 * DESIGN.md is the design contract every CSS/component change is measured
 * against, and it cross-references itself heavily (§7, §9, §11 …) from the
 * stylesheet, the page scripts, the tests and project-structure.md. Those
 * references are only meaningful while the headings exist: commit dbf04bd
 * deleted `## 7. Motion` and left 27 references across 10 files pointing at a
 * heading that no longer existed, with nothing red — a contract that silently
 * rotted for weeks because a missing heading fails no gate.
 *
 * This is the gate that should have caught it. It asserts, over every tracked
 * text file, that each `§N` / `§N.M` resolves to a real heading in
 * site/css/DESIGN.md.
 *
 * Deliberately NOT asserted:
 *   - that a reference is *accurate* (only that it resolves) — judging prose
 *     is a review job, and a test that guessed would fail on wording, not on
 *     drift;
 *   - `site/vendor/**` (vendored three.js carries its own § numbering).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESIGN = path.join(ROOT, 'site', 'css', 'DESIGN.md');

/** Every `## N.` / `## N.M.` heading number in DESIGN.md, in file order. */
function designHeadings() {
  const text = readFileSync(DESIGN, 'utf8');
  const found = [];
  for (const line of text.split('\n')) {
    const m = /^## (\d+(?:\.\d+)?)\.?\s/.exec(line);
    if (m) found.push(m[1]);
  }
  return found;
}

/** Tracked text files that can carry a § reference. Vendored code is excluded. */
function refFiles() {
  const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .filter((f) => /\.(md|css|js|mjs|json|html)$/.test(f))
    .filter((f) => !f.startsWith('site/vendor/'))
    .filter((f) => !f.endsWith('.min.js'));
  return files;
}

test('DESIGN.md numbering is contiguous and every § reference resolves', () => {
  const headings = designHeadings();
  assert.ok(headings.length > 0, 'DESIGN.md exposes no ## N. headings at all');

  // The gap itself: a deleted heading must not leave the sequence broken.
  const tops = headings.filter((h) => !h.includes('.'));
  const nums = tops.map(Number);
  const gaps = [];
  for (let i = 1; i < nums.length; i += 1) {
    if (nums[i] !== nums[i - 1] + 1) gaps.push(`${nums[i - 1]} → ${nums[i]}`);
  }
  assert.deepEqual(
    gaps,
    [],
    `DESIGN.md's section numbering has a gap (${gaps.join(', ')}). A heading was deleted or ` +
      'renumbered without updating the sequence — every § reference below it then means a ' +
      'different section, and DESIGN.md is the contract every CSS change is measured against.'
  );

  // Every reference in every tracked text file must land on a real heading.
  const known = new Set(headings);
  const knownTop = new Set(tops);
  const bad = [];
  for (const file of refFiles()) {
    let text;
    try {
      text = readFileSync(path.join(ROOT, file), 'utf8');
    } catch {
      continue;
    }
    for (const m of text.matchAll(/§(\d+(?:\.\d+)*)/g)) {
      const ref = m[1];
      if (known.has(ref) || knownTop.has(ref.split('.')[0])) continue;
      const line = text.slice(0, m.index).split('\n').length;
      bad.push(`${file}:${line} §${ref}`);
    }
  }
  assert.deepEqual(
    bad,
    [],
    'a § reference points at a DESIGN.md section that does not exist, so it sends the reader ' +
      'nowhere (the dbf04bd failure mode). Add the heading back, renumber, or fix the reference.'
  );
});