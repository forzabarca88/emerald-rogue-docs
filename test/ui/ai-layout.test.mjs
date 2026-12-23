/**
 * Red-first layout guard for the Mechanics Battle AI section (PLAN step 9,
 * issue #227, ADR-0023). The factor `.table` rendered by
 * `aiFactors()` in site/js/pages/mechanics.js (inside the
 * `.grid.mech-grid` card grid) has a constant intrinsic width of 329px,
 * while the card content box measures only ~200px at desktop widths and
 * ~288px at 360px, so every factor card scrolls horizontally internally
 * at every width in both builds. The document itself does not scroll
 * horizontally; the scrollbars are internal to the section.
 *
 * This suite pins the end state the renderer rebuild (PLAN step 11)
 * must deliver, and nothing about how it gets there:
 *   - no descendant of `#mech-ai` has `scrollWidth > clientWidth + 1`
 *     (no internal horizontal scroller at all), and
 *   - `document.documentElement.scrollWidth <= window.innerWidth`
 *     (no document horizontal overflow).
 *
 * RED-FIRST: on the pre-rebuild tree this suite must fail for the right
 * reasons — the factor `.table` offenders with scrollWidth ~329px
 * against a clientWidth of ~200-288px — at every viewport/version
 * below. PLAN step 11 implements the full-width stacked layout that
 * turns these green; do not weaken an assertion here to make it pass
 * early.
 *
 * Viewports (both builds: ?version=ex and ?version=vanilla):
 *   360x640    — the DESIGN.md §9 width, mobile emulation
 *   390x844    — the primary phone viewport, mobile emulation
 *   1056x800   — the narrow-desktop width where cards sit at ~200px
 *   1280x800   — the canonical desktop width
 * Mobile emulation uses the harness `isMobile`/`hasTouch` passthrough
 * (PLAN step 7) at 360px and 390px; 1056px and 1280px open as plain
 * desktop contexts.
 *
 * Plus a 390x844 first-target check (PLAN step 17): the first factor
 * row, the first stage and the first flow branch are scrolled into
 * view and measured for width (not mistaken for missing when off
 * fold) — each must sit inside the viewport width with no internal
 * scroller in its subtree, and at least one stage and one flow
 * branch must render under each version, with EX rendering more flow
 * branches than Vanilla and the ai-teams stages rendering under both
 * builds with EX-only stage labels absent under Vanilla.
 *
 * File shape follows the harness module header (test/ui/harness.mjs):
 * startServer in before(), closeAll + server.close in after(), and each
 * test guards with skipIfNoPlaywright(t).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, openPage, closeAll, resolvePlaywright, skipIfNoPlaywright } from './harness.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ai = JSON.parse(readFileSync(path.join(root, 'data', 'ai.json'), 'utf8'));
const AI_RECORDS = Array.isArray(ai.records) ? ai.records : [];
const entryVisibleUnder = (entry, version) => !Array.isArray(entry.versions) || entry.versions.includes(version);
const recordVisibleUnder = (record, version) => Array.isArray(record.versions) && record.versions.includes(version);

/* Expected rendered counts, derived from data/ai.json the way the UI
 * smoke suite derives its pins: a record renders only under its own
 * versions, and a stages/flow entry renders only under its versions
 * (an omitted versions array belongs to both builds). */
const expectedFlowBranches = (version) =>
  AI_RECORDS.filter((r) => recordVisibleUnder(r, version)).reduce(
    (n, r) => n + (Array.isArray(r.flow) ? r.flow.filter((b) => entryVisibleUnder(b, version)).length : 0),
    0
  );
const aiTeamsRecord = AI_RECORDS.find((r) => r.id === 'ai-teams');
const expectedTeamsStages = (version) =>
  (Array.isArray(aiTeamsRecord?.stages) ? aiTeamsRecord.stages : []).filter((s) =>
    entryVisibleUnder(s, version)
  ).length;
/* EX-only stage labels with no same-labelled stage under another build:
 * the "How smart the trainer acts" stage exists in both builds (with
 * different detail), so only labels unique to the EX-scoped entries
 * prove an EX-only stage is absent under Vanilla. */
const exOnlyStageLabels = (Array.isArray(aiTeamsRecord?.stages) ? aiTeamsRecord.stages : [])
  .filter(
    (s) =>
      Array.isArray(s.versions) &&
      s.versions.length === 1 &&
      s.versions[0] === 'ex' &&
      aiTeamsRecord.stages.filter((other) => other.label === s.label).length === 1
  )
  .map((s) => s.label);

const READY_TIMEOUT_MS = 10_000; // guard for the settle waits (a bound, not a sleep)

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 1056, height: 800 },
  { width: 1280, height: 800 },
];

const VERSIONS = [
  { label: 'EX', version: 'ex' },
  { label: 'Vanilla', version: 'vanilla' },
];

/* Phone widths use the harness mobile-emulation passthrough; desktop
 * widths open as plain contexts (the isMobile/hasTouch defaults). */
const openOpts = ({ width, height, version }) => ({
  path: 'mechanics.html',
  version,
  width,
  height,
  ...(width <= 390 ? { isMobile: true, hasTouch: true } : {}),
});

let server;
before(async () => {
  // No Playwright → every test self-skips; skip the dist/ build too so a
  // Playwright-less CI job does not race N concurrent builds against the
  // e2e suite's own build.
  if (resolvePlaywright()) server = await startServer();
});
after(async () => {
  await closeAll();
  if (server) await server.close();
});

/**
 * Waits for webfonts to settle (a promise wait, not a sleep) so a font
 * swap cannot change text widths between render and measurement.
 */
async function fontsSettled(page) {
  await page.evaluate(() => document.fonts.ready);
}

/** Waits until the Battle AI section has rendered its records. */
async function waitForMechAi(page) {
  await page.waitForFunction(
    () => {
      const el = document.getElementById('mech-ai');
      return !!el && el.textContent.trim().length > 0;
    },
    null,
    { timeout: READY_TIMEOUT_MS }
  );
}

/**
 * The #mech-ai end state: every descendant whose scrollWidth exceeds
 * its clientWidth by more than 1px (an internal horizontal scroller),
 * plus the document-level overflow inputs. Self-contained page-context
 * function: no Node closures.
 */
const mechAiFacts = () => {
  const section = document.getElementById('mech-ai');
  if (!section) {
    return {
      exists: false,
      descendantCount: 0,
      offenders: [],
      documentScrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  }
  const offenders = [];
  for (const el of section.querySelectorAll('*')) {
    if (el.scrollWidth > el.clientWidth + 1) {
      offenders.push({
        element:
          el.tagName.toLowerCase() +
          (typeof el.className === 'string' && el.className
            ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
            : ''),
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      });
    }
  }
  return {
    exists: true,
    descendantCount: section.querySelectorAll('*').length,
    offenders,
    documentScrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
};

/* --- the guard: every viewport, both versions ------------------------------ */

for (const vp of VIEWPORTS) {
  for (const v of VERSIONS) {
    test(`mechanics #mech-ai at ${vp.width}x${vp.height} (${v.label}): no internal horizontal scroller, no document overflow`, async (t) => {
      if (skipIfNoPlaywright(t)) return;
      // ARRANGE — mechanics.html at this viewport and version, no interaction
      const { page, errors, close } = await openPage(openOpts({ ...vp, version: v.version }));
      try {
        await waitForMechAi(page);
        await fontsSettled(page);

        // ACT — measure the rendered end state (read-only)
        const f = await page.evaluate(mechAiFacts);

        // ASSERT — the section rendered, and nothing inside it scrolls
        // horizontally and the document does not overflow
        const ctx = `${vp.width}x${vp.height} (${v.label})`;
        assert.ok(f.exists, `${ctx}: #mech-ai must exist (the mechanics page rendered its Battle AI section)`);
        assert.ok(
          f.descendantCount > 0,
          `${ctx}: #mech-ai must render descendants to measure (descendantCount ${f.descendantCount})`
        );
        assert.equal(
          f.offenders.length,
          0,
          `${ctx}: #mech-ai must contain no internal horizontal scroller (scrollWidth > clientWidth + 1) — offenders: ` +
            f.offenders
              .map((o) => `${o.element} scrollWidth ${o.scrollWidth}px > clientWidth ${o.clientWidth}px`)
              .join('; ')
        );
        assert.ok(
          f.documentScrollWidth <= f.innerWidth,
          `${ctx}: horizontal overflow — documentElement.scrollWidth is ${f.documentScrollWidth}px in a ${f.innerWidth}px viewport`
        );
        assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
      } finally {
        await close();
      }
    });
  }
}

/**
 * The 390x844 first-target end state. Each target is scrolled into view
 * first, so an off-fold row/stage/branch is still measured for width
 * instead of being mistaken for missing; only then are its bounding
 * rect, its visibility and every element in its own subtree (itself
 * included) checked for the scrollWidth > clientWidth + 1 rule.
 * Self-contained page-context function: no Node closures.
 */
const firstTargetsFacts = () => {
  const describe = (el) =>
    el.tagName.toLowerCase() +
    (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const measure = (el) => {
    el.scrollIntoView({ block: 'start' });
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const offenders = [];
    for (const node of [el, ...el.querySelectorAll('*')]) {
      if (node.scrollWidth > node.clientWidth + 1) {
        offenders.push(`${describe(node)} scrollWidth ${node.scrollWidth}px > clientWidth ${node.clientWidth}px`);
      }
    }
    return {
      exists: true,
      visible: r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none',
      left: r.left,
      right: r.right,
      width: r.width,
      innerWidth: window.innerWidth,
      offenders,
    };
  };
  const targets = {};
  for (const [key, sel] of [
    ['factor', '#mech-ai .ai-factor'],
    ['stage', '#mech-ai .ai-stage'],
    ['branch', '#mech-ai .ai-flow__branch'],
  ]) {
    const el = document.querySelector(sel);
    targets[key] = el ? measure(el) : { exists: false, visible: false, left: null, right: null, width: 0, innerWidth: window.innerWidth, offenders: [] };
  }
  const teamsCard = document.getElementById('rec-ai-ai-teams');
  return {
    targets,
    factorCount: document.querySelectorAll('#mech-ai .ai-factor').length,
    stageCount: document.querySelectorAll('#mech-ai .ai-stage').length,
    branchCount: document.querySelectorAll('#mech-ai .ai-flow__branch').length,
    teamsStageCount: teamsCard ? teamsCard.querySelectorAll('.ai-stage').length : 0,
    teamsStageLabels: teamsCard ? [...teamsCard.querySelectorAll('.ai-stage__label')].map((e) => e.textContent.trim()) : [],
    documentScrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
};

test('mechanics #mech-ai at 390x844: first factor row, first stage and first flow branch sit inside the viewport width with no internal scroll (both versions)', async (t) => {
  if (skipIfNoPlaywright(t)) return;
  // ARRANGE — the EX-only stage labels the Vanilla render must not show
  assert.ok(
    exOnlyStageLabels.length > 0,
    'data/ai.json ai-teams must carry at least one EX-only stage with a unique label (the EX-only absence check below)'
  );
  const byVersion = {};
  for (const v of VERSIONS) {
    const ctx = `390x844 (${v.label})`;
    const { page, errors, close } = await openPage(openOpts({ width: 390, height: 844, version: v.version }));
    try {
      await waitForMechAi(page);
      await fontsSettled(page);
      // ACT — scroll each first target into view and measure the end state
      const f = await page.evaluate(firstTargetsFacts);
      byVersion[v.version] = f;
      // ASSERT — no document overflow, and each first target is a
      // visible, in-viewport-width element with no internal scroller
      // anywhere in its subtree (factor rows need no ai-teams lead-in:
      // the first factor row, stage and branch are the section's first
      // of each kind)
      assert.ok(
        f.documentScrollWidth <= f.innerWidth,
        `${ctx}: horizontal overflow — documentElement.scrollWidth is ${f.documentScrollWidth}px in a ${f.innerWidth}px viewport`
      );
      for (const [key, name] of [
        ['factor', 'first .ai-factor'],
        ['stage', 'first .ai-stage'],
        ['branch', 'first .ai-flow__branch'],
      ]) {
        const target = f.targets[key];
        assert.ok(target.exists, `${ctx}: ${name} must render inside #mech-ai`);
        assert.ok(target.visible, `${ctx}: ${name} must be visible (width ${target.width}px)`);
        assert.ok(
          target.left >= -1 && target.right <= target.innerWidth + 1,
          `${ctx}: ${name} must sit inside the viewport width (left ${target.left}px, right ${target.right}px, viewport ${target.innerWidth}px)`
        );
        assert.deepEqual(
          target.offenders,
          [],
          `${ctx}: ${name} must contain no internal horizontal scroller (scrollWidth > clientWidth + 1) — offenders: ${target.offenders.join('; ')}`
        );
      }
      // ASSERT — at least one stage and one flow branch render under
      // each version, at the counts data/ai.json derives for it, and
      // ai-teams renders its pipeline under both builds
      assert.ok(f.factorCount >= 1, `${ctx}: at least one .ai-factor row must render`);
      assert.ok(f.stageCount >= 1, `${ctx}: at least one .ai-stage must render`);
      assert.ok(f.branchCount >= 1, `${ctx}: at least one .ai-flow__branch must render`);
      assert.equal(
        f.branchCount,
        expectedFlowBranches(v.version),
        `${ctx}: expected ${expectedFlowBranches(v.version)} flow branches (data/ai.json, version-visible records and entries), found ${f.branchCount}`
      );
      assert.equal(
        f.teamsStageCount,
        expectedTeamsStages(v.version),
        `${ctx}: #rec-ai-ai-teams must render ${expectedTeamsStages(v.version)} stages (data/ai.json, version-visible entries), found ${f.teamsStageCount}`
      );
      // EX-only stages show under EX and are absent under Vanilla
      if (v.version === 'ex') {
        for (const label of exOnlyStageLabels) {
          assert.ok(f.teamsStageLabels.includes(label), `${ctx}: the EX-only stage ${JSON.stringify(label)} must render under EX`);
        }
      } else {
        for (const label of exOnlyStageLabels) {
          assert.ok(!f.teamsStageLabels.includes(label), `${ctx}: the EX-only stage ${JSON.stringify(label)} must not render under Vanilla (seen: ${JSON.stringify(f.teamsStageLabels)})`);
        }
      }
      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
    } finally {
      await close();
    }
  }
  // ASSERT — the EX-only gimmick records make EX's flow set strictly
  // larger than Vanilla's (both-builds branching alone cannot do that)
  assert.ok(
    byVersion.ex.branchCount > byVersion.vanilla.branchCount,
    `390x844: EX must render more flow branches than Vanilla (EX ${byVersion.ex.branchCount} vs Vanilla ${byVersion.vanilla.branchCount})`
  );
});
