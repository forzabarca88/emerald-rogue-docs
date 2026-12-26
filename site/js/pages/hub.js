/*
 * pages/hub.js: the persistent hub town from data/hub.json.
 *
 * Sections:
 *   1. Intro prose (what the hub is / building areas and upgrades)
 *   2. In-page anchor-chip nav
 *   3. Areas: the area overview map (the 11 records in their three
 *      access tiers, the built areas drawn as the starting chain)
 *      above the 11 area cards (present-from-start / free to build /
 *      N Build Parts cost chip + the area code)
 *   4. Upgrades: the per-area upgrade-count bars (one bar per area,
 *      from the upgrades' `area` field) above the searchable card grid
 *      (area, cost, requirements, version badge). Records whose
 *      behaviour differs per version (Treat Shop, Lab Unique Typings,
 *      Pokéblock Shop) drop the ambiguous cost/requirement meta and
 *      wear a "differs in <other version>" note instead.
 *   5. Wandering Pokémon prose + the day/season cycle strip (from the
 *      time-weather-season prose's `cycles` field) + clock prose
 *   6. Home styles & decor (the one version-split decor set)
 *   7. The hub in the run loop
 *
 * The .search filter narrows upgrades client-side by name / description /
 * area (the query survives a version re-render); version changes re-render
 * the page (every record exists in both builds, so the visible scoping is
 * the per-version differences notes flipping to the active version).
 */
(function () {
  'use strict';

  window.ROGUE.ready(function () {
    var ROGUE = window.ROGUE;
    var data, site;
    try {
      data = ROGUE.data('hub');
      site = ROGUE.site();
    } catch (e) {
      window.console.error(e);
      return;
    }

    var records = Array.isArray(data.records) ? data.records : [];
    var prose = Array.isArray(data.prose) ? data.prose : [];
    var pages = site.pages || {};

    /* the active search query: survives a version re-render */
    var state = { query: '' };

    function areaCard(record) {
      var costChip = record.initiallyPresent
        ? ROGUE.chip('Present from the start')
        : typeof record.buildCost === 'number' && record.buildCost > 0
          ? ROGUE.chip(record.buildCost + ' Build Parts')
          : ROGUE.chip('Free to build');

      var html = '<article class="card area-card" id="' + ROGUE.esc(ROGUE.recId('hub', record.id)) + '">';
      html +=
        '<div class="card__head"><h3 class="card__title">' +
        ROGUE.esc(record.name) +
        '</h3>' +
        ROGUE.badge(record) +
        '</div>';
      if (record.description) html += '<p class="card__desc">' + ROGUE.esc(record.description) + '</p>';
      html +=
        '<div class="chip-row area-card__meta">' +
        costChip +
        (record.code ? ROGUE.chip(record.code) : '') +
        '</div>';
      if (record.source) html += '<p class="card__source">' + ROGUE.citeHtml(record.source) + '</p>';
      return html + '</article>';
    }

    /**
     * A shop entry's availability for the ACTIVE version (issue #156):
     * the record's `availability` field: a plain string applies to both
     * versions, a per-version object resolves against the active one.
     * 'quest' = hidden, granted only as a quest reward; 'unavailable' =
     * reserved placeholder (requires itself, can never be built). Absent
     * = purchasable at the workbench. The card wears a matching chip so
     * the 48-card grid never implies all 48 are sold.
     */
    function availabilityOf(record) {
      var a = record.availability;
      if (!a) return '';
      if (typeof a === 'string') return a;
      if (typeof a === 'object') return a[ROGUE.version] || '';
      return '';
    }

    function upgradeCard(record) {
      var diff = record.differences && typeof record.differences === 'object' ? record.differences : null;
      var meta = [];
      if (record.area) meta.push(ROGUE.chip(record.area));
      if (diff) {
        meta.push(ROGUE.chip('differs by version'));
      } else if (typeof record.cost === 'number' && record.cost > 0) {
        meta.push(ROGUE.chip(record.cost + ' Build Parts'));
      }
      var avail = availabilityOf(record);
      if (avail === 'quest') meta.push(ROGUE.chip('Quest-only: not sold'));
      else if (avail === 'unavailable') meta.push(ROGUE.chip('Unavailable: reserved'));
      if (record.code) meta.push(ROGUE.chip(record.code));

      var html =
        '<article class="card hub-upgrade" id="' +
        ROGUE.esc(ROGUE.recId('hub', record.id)) +
        '" data-search="' +
        ROGUE.esc((record.name + ' ' + (record.description || '') + ' ' + (record.area || '')).toLowerCase()) +
        '">';
      html +=
        '<div class="card__head"><h3 class="card__title">' +
        ROGUE.esc(record.name) +
        '</h3>' +
        ROGUE.badge(record) +
        '</div>';
      if (record.description) html += '<p class="card__desc">' + ROGUE.esc(record.description) + '</p>';
      html += '<div class="chip-row hub-upgrade__meta">' + meta.join('') + '</div>';
      if (!diff && Array.isArray(record.requirements) && record.requirements.length) {
        html +=
          '<p class="hub-upgrade__field"><span class="field-label">Requires</span><span class="chip-row">' +
          record.requirements.map(ROGUE.chip).join('') +
          '</span></p>';
      }
      html += ROGUE.diffNote(record);
      if (record.source) html += '<p class="card__source">' + ROGUE.citeHtml(record.source) + '</p>';
      return html + '</article>';
    }

    /**
     * The area overview map (issue #31): the 11 hub-area records in
     * their three access tiers: present from the start, free to build,
     * and Build Parts (cheapest first). Each block shows the record
     * name + its cost. The built tier is drawn as the starting chain in
     * the game's verified initial adjacency (src/rogue_hub.c
     * RogueHub_ClearProgress, cited by the area-labs record: Labs is
     * built first, then the Town Exit from Labs, the Safari Area from
     * the Town Exit, and the Town Square from Labs, drawn left to
     * right as Square → Labs → Exit → Safari); the buildable areas
     * stand alone. The tiers are decorative (aria-hidden); the visible
     * caption and the area cards below carry the meaning.
     */
    function areaMap(areas) {
      if (!areas.length) return '';
      var built = areas.filter(function (a) { return a.initiallyPresent; });
      var free = areas.filter(function (a) { return !a.initiallyPresent && !a.buildCost; });
      var paid = areas
        .filter(function (a) { return !a.initiallyPresent && a.buildCost; })
        .sort(function (a, b) { return a.buildCost - b.buildCost; });

      /* The chain order is the game's verified initial adjacency
       * (rogue_hub.c RogueHub_ClearProgress, per the area-labs
       * record's source): Square → Labs → Exit → Safari. Areas missing
       * from the list (never, with current data) keep record order at
       * the end of the chain. */
      var chainOrder = ['Town Square', 'Labs', 'Town Exit', 'Safari Area'];
      built.sort(function (a, b) { return chainPos(a.name) - chainPos(b.name); });
      function chainPos(name) {
        for (var i = 0; i < chainOrder.length; i++)
          if (name.indexOf(chainOrder[i]) === 0) return i;
        return chainOrder.length;
      }

      function block(r, extra) {
        var tag = r.initiallyPresent
          ? 'from the start'
          : r.buildCost
            ? r.buildCost + ' Build Parts'
            : 'free';
        /* the postgame gate sits right under 'free' on the block
         * (issue #156): same mono style as the cost line; the note
         * text comes from the record's own `gateNote` field (the data
         * owns the wording, so rewording the description can never
         * silently drop or change the tag) */
        var gate = gatedNotes[r.name]
          ? '<span class="hub-map__cost hub-map__gate">' + ROGUE.esc(gatedNotes[r.name]) + '</span>'
          : '';
        return (
          '<div class="hub-map__block' + (extra ? ' ' + extra : '') + '">' +
          '<span class="hub-map__name">' + ROGUE.esc(r.name) + '</span>' +
          '<span class="hub-map__cost">' + ROGUE.esc(tag) + '</span>' +
          gate +
          '</div>'
        );
      }

      function tier(label, html) {
        return (
          '<div class="hub-map__tier">' +
          '<span class="hub-map__tier-label">' + ROGUE.esc(label) + '</span>' +
          '<div class="hub-map__blocks">' +
          html +
          '</div>' +
          '</div>'
        );
      }

      /* the gate is data-driven: only a free area whose own record
       * carries a non-empty `gateNote` (the postgame developer-meeting
       * requirement, issue #156) earns it: the tag renders the field
       * verbatim (no prose matching, so the tag never depends on the
       * description's phrasing; the developer name itself is
       * hygiene-banned from user-facing copy), shown next to 'free' on
       * the block and repeated in the caption */
      var gated = free.filter(function (a) { return typeof a.gateNote === 'string' && a.gateNote; });
      var gatedNotes = {};
      gated.forEach(function (a) { gatedNotes[a.name] = a.gateNote; });

      var html = '<div class="hub-map"><div class="hub-map__tiers" aria-hidden="true">';
      html +=
        tier(
          'Present from the start',
          built
            .map(function (r, i) {
              return (
                block(r, 'hub-map__block--built') +
                (i < built.length - 1 ? '<span class="hub-map__link">\u2192</span>' : '')
              );
            })
            .join('')
        );
      if (free.length) html += tier('Free to build', free.map(function (r) { return block(r); }).join(''));
      if (paid.length) html += tier('Build Parts', paid.map(function (r) { return block(r); }).join(''));
      html += '</div>';

      var gateNote = gated.length
        ? '; ' +
          joinNames(gated.map(function (a) { return ROGUE.esc(a.name); })) +
          ' is free, but only after you have met the game\u2019s developer in the hub (postgame)'
        : '';
      html +=
        '<p class="hub-map__caption">All ' +
        areas.length +
        ' areas by access tier. The ' +
        built.length +
        ' built areas sit in the starting chain: ' +
        joinNames(built.map(function (a) { return ROGUE.esc(a.name); })) +
        '. Every new area attaches to one you already own' +
        gateNote +
        '.</p>';
      return html + '</div>';
    }

    /** "A, B and C" (escaped names come in pre-escaped). */
    function joinNames(names) {
      if (names.length <= 1) return names.join('');
      return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    }

    /**
     * The per-area upgrade-count bars (issue #31): one bar per hub-area
     * record (11), counts from the hub-upgrade records' `area` field,
     * descending (ties keep record order). An area with no upgrades gets
     * an empty dashed track (Park and the Challenge Area have none in
     * the shop list). The grid is decorative (aria-hidden); the mono
     * counts and the visible caption carry the meaning.
     */
    function upgradeBars(areas, upgrades) {
      if (!areas.length) return '';

      /* the upgrade `area` field holds short names ("Town Exit") while
       * the area records may carry a parenthesised suffix ("Town Exit
       * (Adventure Entrance)"): match the prefix before " (" as well */
      function countFor(areaName) {
        var n = 0;
        upgrades.forEach(function (u) {
          if (!u || !u.area) return;
          if (u.area === areaName || areaName.indexOf(u.area + ' (') === 0) n += 1;
        });
        return n;
      }

      var rows = areas
        .map(function (a, i) {
          return { name: a.name, count: countFor(a.name), order: i };
        })
        .sort(function (x, y) {
          return y.count - x.count || x.order - y.order;
        });
      var max = rows.reduce(function (m, r) { return Math.max(m, r.count); }, 0);
      var withUpgrades = rows.filter(function (r) { return r.count > 0; }).length;
      var none = rows.filter(function (r) { return !r.count; }).map(function (r) { return ROGUE.esc(r.name); });

      var html = '<div class="hub-bars"><div class="hub-bars__grid" aria-hidden="true">';
      rows.forEach(function (r) {
        var pct = max ? Math.round((r.count / max) * 100) : 0;
        /* an empty track carries no fill span at all (the "never" style
         * of the gameplay placement bars) */
        html +=
          '<div class="hub-bars__row' + (r.count ? '' : ' hub-bars__row--empty') + '">' +
          '<p class="hub-bars__name">' + ROGUE.esc(r.name) + '</p>' +
          '<div class="hub-bars__bar">' +
          '<span class="hub-bars__track">' +
          (r.count ? '<span class="hub-bars__fill" style="width:' + pct + '%"></span>' : '') +
          '</span>' +
          '<span class="hub-bars__count">' +
          r.count +
          '</span>' +
          '</div>' +
          '</div>';
      });
      html += '</div>';
      var caption =
        upgrades.length + ' upgrades across ' + withUpgrades + ' of the ' + rows.length + ' areas';
      if (none.length) caption += '. ' + joinNames(none) + ' have none in the shop list (the empty tracks)';
      html += '<p class="hub-bars__caption">' + caption + '</p></div>';
      return html;
    }

    /**
     * The day/season cycle strip (issue #31): the two cycles in the
     * time-weather-season prose's `cycles` field (the four time-of-day
     * codes, the four two-day seasons) as two rows of phase cells with
     * arrow links and a loop-back glyph. The rows are decorative
     * (aria-hidden); the visible caption and the clock prose below
     * carry the meaning.
     */
    function cycleStrip() {
      var entry = ROGUE.proseById(data, 'time-weather-season');
      var cycles = entry && entry.cycles;
      if (!cycles || typeof cycles !== 'object') return '';
      var day = Array.isArray(cycles.day) ? cycles.day : [];
      var season = cycles.season;
      var seasons = season && Array.isArray(season.phases) ? season.phases : [];
      if (!day.length && !seasons.length) return '';

      function row(label, phases) {
        var cells =
          phases
            .map(function (p, i) {
              return (
                '<span class="hub-cycles__cell">' + ROGUE.esc(p) + '</span>' +
                (i < phases.length - 1 ? '<span class="hub-cycles__arrow">\u2192</span>' : '')
              );
            })
            .join('') + '<span class="hub-cycles__loop">\u21bb</span>';
        return (
          '<div class="hub-cycles__row">' +
          '<span class="hub-cycles__row-label">' + ROGUE.esc(label) + '</span>' +
          '<div class="hub-cycles__cells">' +
          cells +
          '</div>' +
          '</div>'
        );
      }

      var html = '<div class="hub-cycles"><div class="hub-cycles__rows" aria-hidden="true">';
      if (day.length) html += row('Time of day', day);
      if (seasons.length) {
        html += row(
          'Seasons' + (season.days ? ' \u00b7 ' + season.days + ' in-game days each' : ''),
          seasons
        );
      }
      html += '</div>';
      /* The phase names live only in the aria-hidden rows, so the
       * caption must carry them (data-sourced from the `cycles`
       * field, same as the rows). */
      var arrow = ' \u2192 ';
      /* Escaped per part (the rows above escape the same values): the
       * caption is innerHTML, and season.days is data-derived too. */
      var caption =
        'The day cycles ' +
        day.map(function (p) { return ROGUE.esc(p); }).join(arrow) +
        ' and the year through ' +
        seasons.map(function (p) { return ROGUE.esc(p); }).join(arrow);
      if (season.days) caption += ', each lasting ' + ROGUE.esc(season.days) + ' in-game days';
      caption += '.';
      html += '<p class="hub-cycles__caption">' + caption + '</p></div>';
      return html;
    }

    /* One render pass builds the whole page (string building + a single
     * innerHTML): 60 cards must not be appended one by one. */
    function render() {
      var main = document.querySelector('main');
      if (!main) return;

      var html = '<h1>' + ROGUE.esc((pages.hub || {}).title || 'Hub') + '</h1>';

      /* Intro prose (the first two entries introduce the page). */
      html += ROGUE.proseSections(
        prose.filter(function (p) {
          return p && (p.id === 'what-the-hub-is' || p.id === 'building-areas-and-upgrades');
        })
      );

      /* The section strip across the page's sections (issue #98). */
      html +=
        ROGUE.sectionNav(
          [
            { id: 'hub-areas', label: 'Areas' },
            { id: 'hub-upgrades', label: 'Upgrades' },
            { id: 'hub-wander', label: 'Wander mons' },
            { id: 'hub-time', label: 'Time & seasons' },
            { id: 'hub-decor', label: 'Home decor' },
            { id: 'hub-loop', label: 'In the loop' }
          ],
          'Hub sections'
        );

      /* The 11 hub areas: the overview map above the cards. */
      var areas = ROGUE.filter(ROGUE.byCategory(records, 'hub-area'));
      html +=
        ROGUE.section(
          'hub-areas',
          'Areas',
          'The ' + areas.length + ' hub areas',
          null,
          areaMap(areas) + '<div class="grid">' + areas.map(areaCard).join('') + '</div>'
        );

      /* The workbench upgrades (searchable), with the per-area count bars.
       * Not every card is sold (issue #156): the quest-only and reserved
       * entries are labelled by chip, and the section lead says how many
       * the shop actually sells for the active version. */
      var upgrades = ROGUE.filter(ROGUE.byCategory(records, 'hub-upgrade'));
      var soldUpgrades = upgrades.filter(function (u) { return !availabilityOf(u); }).length;
      html +=
        ROGUE.section(
          'hub-upgrades',
          'Build shop',
          'Workbench upgrades (' + upgrades.length + ')',
          'All ' + upgrades.length + ' workbench upgrades: ' + soldUpgrades +
          ' the build shop actually sells, the rest quest-only rewards or reserved placeholders that can never be built. Searchable by name, description or area.',
          upgradeBars(areas, upgrades) +
          '<div class="search hub-search"><input type="search" id="hub-search" placeholder="Search upgrades by name, description or area" aria-label="Search upgrades by name, description or area"></div>' +
          '<p class="hub-result" id="hub-result" role="status">' + upgrades.length + ' upgrades</p>' +
          '<div class="grid hub-upgrades__grid">' +
            upgrades.map(upgradeCard).join('') +
            '</div>'
        );

      /* Wandering mons prose, then the day/season cycle strip + clock prose. */
      [
        ['wander-mons', 'hub-wander', 'Wandering Pokémon'],
        ['time-weather-season', 'hub-time', 'Hub clock']
      ].forEach(function (p) {
        var proseEntry = ROGUE.proseById(data, p[0]);
        if (proseEntry) {
          var body = (p[0] === 'time-weather-season' ? cycleStrip() : '') + ROGUE.paragraphs(proseEntry.text);
          html += ROGUE.section(p[1], p[2], proseEntry.heading, null, body);
        }
      });

      /* Home styles & decor. */
      var decor = ROGUE.filter(ROGUE.byCategory(records, 'home-decor'));
      if (decor.length) {
        html +=
          ROGUE.section(
            'hub-decor',
            'Home Base',
            'Home styles & decor',
            null,
            '<div class="grid">' +
              decor
                .map(function (r) {
                  return ROGUE.simpleCard(r, ROGUE.recId('hub', r.id));
                })
                .join('') +
              '</div>'
          );
      }

      /* The hub in the run loop. */
      var loop = ROGUE.proseById(data, 'hub-in-the-loop');
      if (loop) html += ROGUE.section('hub-loop', 'The loop', loop.heading, null, ROGUE.paragraphs(loop.text));

      /* capture the live query before the DOM (and its input) is replaced */
      state.query = inputKeep();
      main.innerHTML = html;
      bindSearch(upgrades.length);
    }

    /* The query survives a version re-render (read back from the live
     * input before it is replaced). */
    function inputKeep() {
      var el = document.getElementById('hub-search');
      return el ? el.value : '';
    }

    /** Client-side filter over the precomputed card search index. */
    function bindSearch(total) {
      var input = document.getElementById('hub-search');
      var line = document.getElementById('hub-result');
      if (!input || !line) return;

      input.value = state.query;
      var cards = Array.prototype.slice.call(document.querySelectorAll('.hub-upgrade'));
      apply(input.value);

      input.addEventListener('input', function () {
        state.query = input.value;
        apply(input.value);
      });

      function apply(raw) {
        var q = String(raw).trim().toLowerCase();
        var visible = 0;
        cards.forEach(function (card) {
          var hit = !q || String(card.getAttribute('data-search')).indexOf(q) !== -1;
          card.hidden = !hit;
          if (hit) visible++;
        });
        line.textContent = q
          ? visible === 0
            ? 'No upgrades match \u201C' + String(raw).trim() + '\u201D.'
            : visible + ' of ' + total + ' upgrades match \u201C' + String(raw).trim() + '\u201D'
          : total + ' upgrade' + (total === 1 ? '' : 's');
      }
    }

    /* Version changes re-render (the differences notes flip to the
     * active version); the query is kept. */
    render();
    ROGUE.onChange(render);
  });
})();
