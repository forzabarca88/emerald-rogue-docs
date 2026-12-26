/*
 * pages/mechanics.js: the seven mechanic systems, one section each, in
 * this order:
 *
 *   1. Charms & Curses: the system's three prose blocks (the
 *      netting example and the stacking/cap chart sit under the first
 *      two), then the records as two card columns (17 charms | 26 curses)
 *   2. Overworld Followmons
 *   3. Game Show
 *   4. Time of Day & Seasons (the EX-only seasonal-species record is
 *      filtered out of the Vanilla view)
 *   5. Unique mons (the lab)
 *   6. Legacy Campaigns: the hidden-phrase unlock record plus all seven
 *      campaign-mode records
 *   7. Battle AI (issue #221, ADR-0023): the single plain prose block (the
 *      sixty-second version: with its source citation), then the
 *      question-named record cards as a full-width stacked list (not the
 *      shared card grid, so the scored evidence never has to squeeze
 *      into a narrow card); the records that carry a `steps` array
 *      render a compact numbered step strip inside the card, the ones
 *      that carry a `stages` array a numbered pipeline, the ones that
 *      carry a `factors` array stacked delta-badge rows, and the ones
 *      that carry a `flow` array condition-to-outcome branches
 *      (ADR-0010 data-derived visuals, in that order)
 *
 * Every card carries its version badge, a per-version "differs in" note
 * where the record has `differences`, and its source citation. An
 * in-page anchor-chip strip links to each section; version changes
 * re-render so the badges and difference notes follow the active build.
 */
(function () {
  'use strict';

  window.ROGUE.ready(function () {
    var ROGUE = window.ROGUE;
    var files, site;
    try {
      files = {
        charms: ROGUE.data('charms'),
        followmons: ROGUE.data('followmons'),
        gameshow: ROGUE.data('gameshow'),
        timeofday: ROGUE.data('timeofday'),
        uniquemons: ROGUE.data('unique-mons'),
        campaigns: ROGUE.data('campaigns'),
        ai: ROGUE.data('ai')
      };
      site = ROGUE.site();
    } catch (e) {
      window.console.error(e);
      return;
    }

    var pages = site.pages || {};

    function recordsOf(d) {
      return Array.isArray(d && d.records) ? d.records : [];
    }

    /** Plain record card: name, badge, description, diff note, source.
     *  `stem` is the data file's id: the card's deep-link id prefix
     *  (issue #45). `inner`, when given, is extra card markup emitted
     *  after the description (the Battle AI records' step strips,
     *  stage pipelines, factor rows and flow branches, issue #221). */
    function card(record, stem, inner) {
      var html = '<article class="card mech-card" id="' + ROGUE.esc(ROGUE.recId(stem, record.id)) + '">';
      html +=
        '<div class="card__head"><h3 class="card__title">' +
        ROGUE.esc(record.name) +
        '</h3>' +
        ROGUE.badge(record) +
        '</div>';
      if (record.description) html += '<p class="card__desc">' + ROGUE.esc(record.description) + '</p>';
      if (inner) html += inner;
      html += ROGUE.diffNote(record);
      if (record.source) html += '<p class="card__source">' + ROGUE.citeHtml(record.source) + '</p>';
      return html + '</article>';
    }

    /** The Battle AI record's step strip (issue #221): the compact
     *  numbered strip rendered from the record's own `steps` array
     *  (ADR-0010: the visual is data-derived; the contract
     *  `.step-strip` from components.css, so no new CSS). A record
     *  without `steps` renders no strip. */
    function aiSteps(record) {
      return Array.isArray(record.steps) && record.steps.length
        ? ROGUE.stepStrip(record.steps, record.name + ', step by step')
        : '';
    }

    /** Version-scoped Battle AI entries (ADR-0004 / ADR-0023): an entry
     *  whose `versions` exclude the active build is dropped; an entry
     *  with no array `versions` belongs to both builds. Shared by
     *  `factors`, `stages` and `flow`. Non-object entries drop out. */
    function versionVisible(entry) {
      return (
        !!entry &&
        typeof entry === 'object' &&
        (!Array.isArray(entry.versions) || entry.versions.indexOf(ROGUE.version) !== -1)
      );
    }

    function visibleEntries(entries) {
      return (Array.isArray(entries) ? entries : []).filter(versionVisible);
    }

    /** The delta badge's byte-exact text (ADR-0023): `+N` for a positive
     *  integer `delta`, `−N` (U+2212 minus sign, never an em-dash) for a
     *  negative one, `0` for an explicit zero, and the fixed text
     *  `No fixed delta` when the row carries no (finite numeric) `delta`.
     *  The sign is carried by the text alone; the badge class is
     *  decoration only. */
    function aiDeltaText(f) {
      if (typeof f.delta !== 'number' || !isFinite(f.delta)) return 'No fixed delta';
      return f.delta < 0 ? '−' + Math.abs(f.delta) : f.delta > 0 ? '+' + f.delta : '0';
    }

    function aiDeltaClass(f) {
      if (typeof f.delta !== 'number' || !isFinite(f.delta)) return 'ai-factor__delta--no-delta';
      return f.delta < 0 ? 'ai-factor__delta--negative' : f.delta > 0 ? 'ai-factor__delta--positive' : 'ai-factor__delta--zero';
    }

    /** The Battle AI record's factor rows (issue #221, ADR-0023): the
     *  scored evidence rendered from the record's own `factors` array
     *  as stacked `.ai-factor` rows, in data order, each carrying
     *  exactly one `.ai-factor__delta` badge (signed text, always
     *  present), the row `label`, and a wrapping `note`. Rows whose
     *  `versions` exclude the active build are dropped (the record-badge
     *  version-overlay idiom, but row-scoped: a row with no `versions`
     *  belongs to both builds). A row without a `note` renders no note
     *  element and a row without a `delta` shows `No fixed delta`. A
     *  record without visible `factors` renders nothing. */
    function aiFactorRows(record) {
      var rows = visibleEntries(record && record.factors);
      if (!rows.length) return '';
      return (
        '<div class="ai-factors">' +
        rows
          .map(function (f) {
            var note =
              typeof f.note === 'string' && f.note.trim() ? '<p class="ai-factor__note">' + ROGUE.esc(f.note) + '</p>' : '';
            return (
              '<div class="ai-factor">' +
              '<span class="ai-factor__delta ' +
              aiDeltaClass(f) +
              '">' +
              aiDeltaText(f) +
              '</span>' +
              '<div class="ai-factor__body">' +
              '<p class="ai-factor__label">' +
              ROGUE.esc(f.label) +
              '</p>' +
              note +
              '</div></div>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    /** The Battle AI record's stage pipeline (ADR-0023): the record's
     *  own `stages` array rendered in array order as a numbered,
     *  full-width `.ai-stages` pipeline (label, then wrapping detail).
     *  Stages whose `versions` exclude the active build are dropped
     *  (same rule as `aiFactorRows`); if filtering empties the array,
     *  no pipeline renders. Dormant until content carries `stages`
     *  (no current record does). */
    function aiStages(record) {
      var stages = visibleEntries(record && record.stages);
      if (!stages.length) return '';
      return (
        '<ol class="ai-stages" aria-label="' +
        ROGUE.esc((record.name || 'Stages') + ', stage by stage') +
        '">' +
        stages
          .map(function (s, i) {
            return (
              '<li class="ai-stage">' +
              '<span class="ai-stage__index">' +
              (i + 1) +
              '</span>' +
              '<div class="ai-stage__body">' +
              '<p class="ai-stage__label">' +
              ROGUE.esc(s.label) +
              '</p>' +
              '<p class="ai-stage__detail">' +
              ROGUE.esc(s.detail) +
              '</p>' +
              '</div></li>'
            );
          })
          .join('') +
        '</ol>'
      );
    }

    /** The Battle AI record's decision flow (ADR-0023): the record's
     *  own `flow` array rendered in array order as `.ai-flow` branches,
     *  each a separate condition segment and outcome segment joined by
     *  a decorative arrow, with the optional `note` underneath. Branches
     *  whose `versions` exclude the active build are dropped (same rule
     *  as `aiFactorRows`); if filtering empties the array, no flow
     *  renders. Dormant until content carries `flow` (no current
     *  record does). */
    function aiFlow(record) {
      var branches = visibleEntries(record && record.flow);
      if (!branches.length) return '';
      return (
        '<div class="ai-flow">' +
        branches
          .map(function (b) {
            var note =
              typeof b.note === 'string' && b.note.trim() ? '<p class="ai-flow__note">' + ROGUE.esc(b.note) + '</p>' : '';
            return (
              '<div class="ai-flow__branch">' +
              '<p class="ai-flow__condition">' +
              ROGUE.esc(b.condition) +
              '</p>' +
              '<span class="ai-flow__arrow" aria-hidden="true">→</span>' +
              '<p class="ai-flow__outcome">' +
              ROGUE.esc(b.outcome) +
              '</p>' +
              note +
              '</div>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    /** A data file's prose blocks as subhead + paragraphs, plus the
     *  block's source citation when the block carries one (issue #221:
     *  only data/ai.json's prose does; a no-op for the other six
     *  files). */
    function proseBlocks(d) {
      return (Array.isArray(d && d.prose) ? d.prose : [])
        .map(function (p) {
          var html = '<h3 class="mech-subhead">' + ROGUE.esc(p.heading) + '</h3>' + ROGUE.paragraphs(p.text);
          if (p.source) html += '<p class="card__source">' + ROGUE.citeHtml(p.source) + '</p>';
          return html;
        })
        .join('');
    }

    /**
     * One prose block of the charms section: subhead + text, an
     * optional `list` (the where-they-come-from sources), an optional
     * `trailing` paragraph, then `extra` (the diagrams that replace the
     * block's former structure: issue #31).
     */
    function charmProse(d, id, extra) {
      var block = ROGUE.proseById(d, id);
      if (!block) return '';
      var html = '<h3 class="mech-subhead">' + ROGUE.esc(block.heading) + '</h3>';
      if (block.text) html += ROGUE.paragraphs(block.text);
      if (Array.isArray(block.list)) {
        html +=
          '<ul class="mech-list">' +
          block
            .list.map(function (item) {
              return '<li>' + ROGUE.esc(item) + '</li>';
            })
            .join('') +
          '</ul>';
      }
      if (block.trailing) html += ROGUE.paragraphs(block.trailing);
      return html + (extra || '');
    }

    function recordById(d, id) {
      return (recordsOf(d) || []).filter(function (r) {
        return r && r.id === id;
      })[0];
    }

    /**
     * The netting example (issue #31): two bars: one of each Catching
     * item: above the `.equation` netting math. Values from the two
     * records' `stack.per` (their sources cite the CalcValueInternal
     * EFFECT_CATCH_RATE line: count × 200 / count × 40). The caption is
     * labelled Catching-specific: only the netted pairs use this
     * subtract-the-smaller-total arithmetic, and only Catching does it
     * on a 100% base (issue #144).
     */
    function nettingHtml() {
      var charm = recordById(files.charms, 'charm-catching');
      var curse = recordById(files.charms, 'curse-catching');
      if (!charm || !curse || !charm.stack || !curse.stack) return '';
      var c = charm.stack.per;
      var k = curse.stack.per;
      var scale = Math.max(c, k);
      var net = c - k;
      var netText = (net >= 0 ? 'net +' : 'net −') + Math.abs(net) + '%';
      var bar = function (record, value, sign, curseCls) {
        return (
          '<div class="netting__bar">' +
          '<p class="netting__name">' +
          ROGUE.esc(record.name) +
          '</p>' +
          '<span class="netting__track">' +
          '<span class="netting__fill' + (curseCls ? ' netting__fill--curse' : '') + '" style="width:' + (value / scale) * 100 + '%"></span>' +
          '</span>' +
          '<span class="netting__value">' +
          sign +
          value +
          '%</span>' +
          '</div>'
        );
      };
      return (
        '<div class="netting">' +
        '<div class="netting__bars" aria-hidden="true">' +
        bar(charm, c, '+', false) +
        bar(curse, k, '−', true) +
        '</div>' +
        '<div class="equation">' +
        '<span class="equation__term">+' +
        c +
        '% · one ' +
        ROGUE.esc(charm.name) +
        '</span>' +
        '<span class="equation__op">−</span>' +
        '<span class="equation__term">' +
        k +
        '% · one ' +
        ROGUE.esc(curse.name) +
        '</span>' +
        '<span class="equation__op">=</span>' +
        '<span class="equation__result">' +
        netText +
        '</span>' +
        '<p class="equation__note">Catching-specific netting: the smaller total is subtracted from the larger on a 100% base. Equal per-item values cancel item-for-item.</p>' +
        '</div>' +
        '</div>'
      );
    }

    /** One cap line: `cls` = '' (the shared cap) or a version modifier;
     *  `active` lines are solid + labelled in their hue, the others
     *  dashed + muted. */
    function capLine(cls, bottomPct, label, active) {
      return (
        '<span class="stacks__cap' +
        (cls ? ' ' + cls : '') +
        (active ? '' : ' stacks__cap--dim') +
        '" style="bottom:' +
        bottomPct +
        '%">' +
        '<span class="stacks__caplabel">' +
        label +
        '</span>' +
        '</span>'
      );
    }

    /**
     * One stack-chart row (issue #31): a column of bars, one per item
     * held, rising to the cap line. Bar values = min(count × per, cap)
     *: the CalcValueInternal lines each record's source cites. Grace
     * rows plot BOTH version caps on a fixed 150 track (emerald 90 /
     * gold 150), the active version's line solid; the row's bars use
     * the active version's cap, so a version toggle re-renders them.
     */
    function stackRow(record) {
      var s = record && record.stack;
      if (!s || typeof s.per !== 'number' || !isFinite(s.per) || s.per <= 0) return '';
      var v = ROGUE.version;
      var caps = s.caps || { vanilla: s.cap, ex: s.cap };
      var cap = v === 'vanilla' ? caps.vanilla : caps.ex;
      var scale = s.caps ? caps.ex : cap;
      if (typeof cap !== 'number' || !isFinite(cap) || typeof scale !== 'number' || !isFinite(scale)) return '';
      var n = Math.ceil(cap / s.per);
      var isCurse = record.category === 'curse';
      var bars = '';
      var vals = '';
      for (var i = 1; i <= n; i++) {
        var val = Math.min(i * s.per, cap);
        bars +=
          '<span class="stacks__bar' +
          (isCurse ? ' stacks__bar--curse' : '') +
          '" style="height:' +
          Math.round((val / scale) * 1000) / 10 +
          '%"></span>';
        vals += '<span>' + val + '</span>';
      }
      var capsHtml;
      if (s.caps) {
        capsHtml =
          capLine('stacks__cap--vanilla', Math.round((caps.vanilla / scale) * 1000) / 10, caps.vanilla + ' · Vanilla', v === 'vanilla') +
          capLine('stacks__cap--ex', Math.round((caps.ex / scale) * 1000) / 10, caps.ex + ' · EX', v === 'ex');
      } else {
        capsHtml = capLine('', 100, cap + (s.unit || '') + ' cap', true);
      }
      return (
        '<div class="stacks__row">' +
        '<h4 class="stacks__name">' +
        ROGUE.esc(record.name) +
        '</h4>' +
        '<p class="stacks__note">+' +
        s.per +
        (s.unit || '') +
        ' per item</p>' +
        '<div class="stacks__plot">' +
        '<div class="stacks__bars">' +
        capsHtml +
        bars +
        '</div>' +
        '<div class="stacks__vals">' +
        vals +
        '</div>' +
        '</div>' +
        '</div>'
      );
    }

    /**
     * The stacking/cap chart (issue #31): one row per capped chance
     * effect: the records carrying a `stack` field with a cap (10:
     * five charms, five curses). Decorative (aria-hidden); the caption
     * and the cited cards below carry the meaning.
     */
    function stacksHtml() {
      var rows = recordsOf(files.charms)
        .filter(function (r) {
          return r && r.stack && (r.stack.cap !== undefined || r.stack.caps);
        })
        .map(stackRow)
        .filter(Boolean);
      if (!rows.length) return '';
      /* The Grace caps come from the Grace record(s) themselves (the
         same `stack.caps` stackRow plots), never hardcoded here: a
         data change to the caps must move the caption with them. */
      var grace = recordsOf(files.charms).filter(function (r) {
        return r && r.stack && r.stack.caps && typeof r.stack.caps.vanilla === 'number' && isFinite(r.stack.caps.vanilla) && typeof r.stack.caps.ex === 'number' && isFinite(r.stack.caps.ex);
      })[0] || null;
      var graceClause = grace
        ? ' with both version caps: Vanilla ' + grace.stack.caps.vanilla + ' (emerald) and EX ' + grace.stack.caps.ex + ' (gold), the active version’s line solid.'
        : ' with both version caps, the active version’s line solid.';
      return (
        '<div class="stacks">' +
        '<div class="stacks__grid" aria-hidden="true">' +
        rows.join('') +
        '</div>' +
        '<p class="stacks__caption">Each column is one more item held. Columns stop at the cap, where holding more adds nothing. Chance rows plot the capped chance (cap line at 90%); the Grace rows plot the stacked bonus itself (a move’s secondary-effect odds × (100 + bonus) / 100)' + graceClause + '</p>' +
        '</div>'
      );
    }

    /** Version-scoped card grid. `stem` is the data file's id (the cards'
     *  deep-link id prefix: issue #45). */
    function grid(records, stem) {
      return (
        '<div class="grid mech-grid">' +
        ROGUE.filter(records)
          .map(function (r) {
            return card(r, stem);
          })
          .join('') +
        '</div>'
      );
    }

    /** One labelled column of stacked cards (the charms | curses duo). */
    function duoColumn(label, records, stem) {
      var kept = ROGUE.filter(records);
      return (
        '<div class="mech-duo__col">' +
        '<h3 class="mech-subhead">' +
        ROGUE.esc(label) +
        ' (' +
        kept.length +
        ')</h3>' +
        '<div class="mech-duo__cards">' +
        kept
          .map(function (r) {
            return card(r, stem);
          })
          .join('') +
        '</div></div>'
      );
    }

    function render() {
      var main = document.querySelector('main');
      if (!main) return;

      var html = '<h1>' + ROGUE.esc((pages.mechanics || {}).title || 'Mechanics') + '</h1>';

      /* The section strip across the seven systems (issue #98). */
      html +=
        ROGUE.sectionNav(
          [
            { id: 'mech-charms', label: 'Charms & Curses' },
            { id: 'mech-followmons', label: 'Followmons' },
            { id: 'mech-gameshow', label: 'Game Show' },
            { id: 'mech-timeofday', label: 'Time of Day' },
            { id: 'mech-uniquemons', label: 'Unique mons' },
            { id: 'mech-campaigns', label: 'Campaigns' },
            { id: 'mech-ai', label: 'Battle AI' }
          ],
          'Mechanic systems'
        );

      /* Charms & Curses: prose, then the two card columns. */
      var charms = files.charms;
      var charmRecords = recordsOf(charms).filter(function (r) {
        return r && r.category === 'charm';
      });
      var curseRecords = recordsOf(charms).filter(function (r) {
        return r && r.category === 'curse';
      });
      /* The three prose blocks with their diagrams: the netting
         example under the netting prose, the stacking/cap chart under
         the scaling prose, then the sources list. */
      html +=
        ROGUE.section(
          'mech-charms',
          'Charms & Curses',
          (charms.meta && charms.meta.title) || 'Charms & Curses',
          charms.meta && charms.meta.description,
          charmProse(charms, 'what-they-are', nettingHtml()) +
            charmProse(charms, 'scaling', stacksHtml()) +
            charmProse(charms, 'where-they-come-from') +
            '<div class="mech-duo">' +
            duoColumn('Charms', charmRecords, 'charms') +
            duoColumn('Curses', curseRecords, 'charms') +
            '</div>'
        );

      /* One section per remaining system: prose blocks + record grid.
         The 4th column is the data file's id (the cards' deep-link id
         prefix: issue #45); it differs from the section id for the
         unique-mons file ('unique-mons' vs 'mech-uniquemons'). */
      [
        ['mech-followmons', 'Followmons', files.followmons, 'followmons'],
        ['mech-gameshow', 'Game Show', files.gameshow, 'gameshow'],
        ['mech-timeofday', 'Time of Day & Seasons', files.timeofday, 'timeofday'],
        ['mech-uniquemons', 'Unique mons', files.uniquemons, 'unique-mons'],
        ['mech-campaigns', 'Campaigns', files.campaigns, 'campaigns']
      ].forEach(function (entry) {
        var d = entry[2];
        html += ROGUE.section(entry[0], entry[1], (d.meta && d.meta.title) || entry[1], d.meta && d.meta.description, proseBlocks(d) + grid(recordsOf(d), entry[3]));
      });

      /* Battle AI (issue #221, ADR-0023): the prose blocks (each with
         its source citation) + the question-named record cards as a
         full-width stacked list (not the shared `.grid.mech-grid`:
         the factor rows and pipelines need the section's full width
         to wrap instead of scrolling). Each card keeps the shared
         `card()` composition exactly (rec-ai-* deep-link id, version
         badge, diff note, source citation) with its structured
         visuals inside, in canonical order: step strip, stage
         pipeline, factor rows, then flow branches (ADR-0010
         data-derived visuals, the nettingHtml/stacksHtml precedent:
         small local helpers where the generic prose + grid path
         cannot emit the structured fields). */
      var ai = files.ai;
      html +=
        ROGUE.section(
          'mech-ai',
          'Battle AI',
          (ai.meta && ai.meta.title) || 'Battle AI',
          ai.meta && ai.meta.description,
          proseBlocks(ai) +
            '<div class="mech-ai__list">' +
            ROGUE.filter(recordsOf(ai))
              .map(function (r) {
                return card(r, 'ai', aiSteps(r) + aiStages(r) + aiFactorRows(r) + aiFlow(r));
              })
              .join('') +
            '</div>'
        );

      main.innerHTML = html;
    }

    /* Version changes re-render (badges, the EX-only seasonal-species
     * record and the difference notes follow the active version). */
    render();
    ROGUE.onChange(render);
  });
})();
