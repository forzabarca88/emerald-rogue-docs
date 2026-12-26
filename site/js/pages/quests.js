/*
 * pages/quests.js: the full quest log from data/quests.json.
 *
 * Renders the intro prose, then every non-empty display group (stacked
 * sections with an in-page anchor-chip nav) as quest cards. A declared
 * group holding no quests in the active version (starter_challenges)
 * renders neither a section nor a strip chip: grouped() drops it, so
 * the nav and the sections always agree. Each card shows the
 * name, version badge (ROGUE.badge), description, flags, trigger,
 * requirements (where present) and rewards, with the game's {PKMN}/
 * {POKEBLOCK} placeholders resolved to "Pokémon"/"Pokéblock"
 * (ROGUE.resolvePlaceholders).
 *
 * Version semantics: the record's top-level fields are the EX variant;
 * `differences` is a structured object ({ vanilla: {…}, ex: {…} }) where
 * each side holds ONLY the record fields that differ (description/trigger/
 * rewards/requirements/display_group) in the same humanized shape as the
 * top-level fields. For the active version we apply that version's
 * overrides on top of the top-level fields (ROGUE.effective, scoped to
 * these five keys), and the card shows a
 * "differs in <other version>" note (ROGUE.diffNote) listing the other
 * build's differing fields. A quest whose display group differs per
 * version (e.g. The Final Run.) is placed in the active version's group.
 * The search index is built from the placeholder-RESOLVED text, so a
 * query for "Pokémon" matches cards that display it.
 *
 * A global .search filter narrows cards across all groups (client-side,
 * over each card's precomputed lowercase data-search). The haystack is
 * ROGUE.questSearchText (shared with search-index.js) scoped to the
 * ACTIVE edition: name, description, trigger, requirements and rewards
 * of the build the card displays, plus flags and the display group(s),
 * placeholder-resolved: the same field coverage as the palette (issue
 * #50) with no other-edition wording (issue #151: a card's haystack
 * carries the text the card shows, so a Vanilla card never matches an
 * EX-only reward; the palette keeps the union and labels those matches
 * as cross-version instead). Groups with no matches are hidden, and the
 * group counts update live.
 * Version changes re-render the whole log (filtered records + variants);
 * the current query is reapplied.
 */
(function () {
  'use strict';

  /** The record fields a per-version `differences` side may override (the 5-key scope). */
  var DIFF_KEYS = ['description', 'trigger', 'rewards', 'requirements', 'display_group'];

  window.ROGUE.ready(function () {
    var ROGUE = window.ROGUE;
    var data, site;
    try {
      data = ROGUE.data('quests');
      site = ROGUE.site();
    } catch (e) {
      window.console.error(e);
      return;
    }

    var records = Array.isArray(data.records) ? data.records : [];
    var groups = (Array.isArray(data.display_groups) ? data.display_groups : []).map(function (g) {
      return g && typeof g === 'object' ? g : { id: g };
    });

    /* the active search query: survives a version re-render */
    var state = { query: '' };

    /** The other build's differing fields as one "Label: value · …" note line. */
    function diffText(side) {
      var labels = {
        display_group: 'Group',
        description: 'Description',
        trigger: 'Trigger',
        requirements: 'Requirements',
        rewards: 'Rewards'
      };
      return ['display_group', 'description', 'trigger', 'requirements', 'rewards']
        .filter(function (key) {
          return side[key] !== undefined;
        })
        .map(function (key) {
          if (key === 'display_group') return labels[key] + ': ' + ROGUE.groupTitle(side[key]);
          if (key === 'requirements' || key === 'rewards') {
            var values = Array.isArray(side[key]) ? side[key].map(ROGUE.resolvePlaceholders) : [ROGUE.resolvePlaceholders(side[key])];
            return labels[key] + ': ' + values.join(', ');
          }
          return labels[key] + ': ' + ROGUE.resolvePlaceholders(side[key]);
        })
        .join(' · ');
    }

    /* a <div>, not a <p>: the Requirements/Rewards fields hold a <ul>, and
     * a <p> cannot contain block content (the browser would splice the list
     * out of the paragraph and leave an empty <p> behind) */
    function fieldBlock(label, inner) {
      return '<div class="quest-card__field"><span class="field-label">' + label + '</span>' + inner + '</div>';
    }

    function questCard(record, eff) {
      /* list fields pass through ROGUE.effective raw: normalize for render */
      var flags = Array.isArray(eff.flags) ? eff.flags : [];
      var requirements = Array.isArray(eff.requirements) ? eff.requirements : [];
      var rewards = Array.isArray(eff.rewards) ? eff.rewards : [];
      /* the data-search haystack is the quest field union (name,
       * description, trigger, requirements and rewards, flags, display
       * group(s): issue #50 coverage) SCOPED to the active edition
       * (issue #151): the card displays this build's fields, so its
       * haystack carries no other-edition wording: e.g. the Vanilla
       * Iron Kaizo card (reward: Shiny Togepi) does not match
       * "kingambit", while the palette still surfaces it labeled as a
       * cross-version match. The id is the per-card deep link (issue
       * #45): stable across the Vanilla/EX re-renders (record-
       * identity-derived) */
      var html =
        '<article class="card quest-card" id="' +
        ROGUE.esc(ROGUE.recId('quests', record.id)) +
        '" data-search="' +
        ROGUE.esc(ROGUE.questSearchText(record, ROGUE.version)) +
        '">';
      html +=
        '<div class="card__head"><h3 class="card__title">' +
        ROGUE.esc(ROGUE.resolvePlaceholders(eff.name)) +
        '</h3>' + ROGUE.badge(record) + '</div>';
      if (eff.description) html += '<p class="card__desc">' + ROGUE.esc(ROGUE.resolvePlaceholders(eff.description)) + '</p>';
      if (flags.length) {
        html += '<div class="chip-row quest-card__flags">' + flags.map(ROGUE.chip).join('') + '</div>';
      }
      if (eff.trigger) html += fieldBlock('Trigger', '<span class="quest-card__text">' + ROGUE.esc(ROGUE.resolvePlaceholders(eff.trigger)) + '</span>');
      if (requirements.length) {
        html +=
          fieldBlock(
            'Requirements',
            '<ul class="quest-card__list">' +
              requirements.map(function (r) {
                return '<li>' + ROGUE.esc(ROGUE.resolvePlaceholders(r)) + '</li>';
              }).join('') +
              '</ul>'
          );
      }
      if (rewards.length) {
        html +=
          fieldBlock(
            'Rewards',
            '<ul class="quest-card__list">' +
              rewards.map(function (r) {
                return '<li>' + ROGUE.esc(ROGUE.resolvePlaceholders(r)) + '</li>';
              }).join('') +
              '</ul>'
          );
      }
      var diff = record.differences && typeof record.differences === 'object' ? record.differences : null;
      var otherSide = diff ? diff[ROGUE.version === 'vanilla' ? 'ex' : 'vanilla'] : null;
      if (otherSide && typeof otherSide === 'object' && Object.keys(otherSide).length) {
        html += ROGUE.diffNote(record, diffText(otherSide));
      }
      if (record.source) html += '<p class="card__source">' + ROGUE.citeHtml(record.source) + '</p>';
      return html + '</article>';
    }

    /* Group the (version-filtered) records by their active-version display
     * group, keeping the data's record order (Type Challenges is sorted
     * alphabetically, mirroring the in-game UI per its sort_alphabetically
     * flag). */
    function grouped() {
      var kept = ROGUE.filter(records);
      var byGroup = {};
      kept.forEach(function (r) {
        var eff = ROGUE.effective(r, DIFF_KEYS);
        var g = eff.display_group || 'default_quests';
        (byGroup[g] = byGroup[g] || []).push({ record: r, eff: eff });
      });
      var declared = groups.map(function (g) {
        var items = byGroup[g.id] || [];
        if (g.sort_alphabetically) {
          items = items.slice().sort(function (a, b) {
            return String(a.eff.name).localeCompare(String(b.eff.name));
          });
        }
        return { id: g.id, title: ROGUE.groupTitle(g.id), items: items };
      });
      /* Groups the data uses but display_groups does not declare are
         appended after the declared ones (in first-appearance order),
         never silently dropped. */
      var declaredIds = {};
      declared.forEach(function (g) { declaredIds[g.id] = true; });
      var extra = Object.keys(byGroup)
        .filter(function (id) { return !declaredIds[id]; })
        .map(function (id) { return { id: id, title: ROGUE.groupTitle(id), items: byGroup[id] }; });
      /* Zero-count groups render nothing: no 0-count section and no
         strip chip (the strip is built from this same list, so the
         two stay consistent; a search-filtered group still hides
         itself and its chip through bindSearch). */
      return declared.concat(extra).filter(function (g) { return g.items.length > 0; });
    }

    /* One render pass builds the entire log (string building + a single
     * innerHTML): 200+ cards must not be appended one by one. */
    function render() {
      var main = document.querySelector('main');
      if (!main) return;

      var html = '<h1>' + ROGUE.esc(((site.pages || {}).quests || {}).title || 'Quests') + '</h1>';

      /* Intro prose, minus the display-groups paragraph which introduces
       * the log section itself. */
      var introProse = (Array.isArray(data.prose) ? data.prose : []).filter(function (p) {
        return p && p.id !== 'display-groups';
      });
      var groupsProse = (Array.isArray(data.prose) ? data.prose : []).filter(function (p) {
        return p && p.id === 'display-groups';
      })[0] || null;

      html += ROGUE.proseSections(introProse);

      /* The quest log: anchor-chip nav, search, live result line, groups. */
      var groupedNow = grouped();
      var total = groupedNow.reduce(function (n, g) {
        return n + g.items.length;
      }, 0);

      html +=
        '<section class="section" id="quest-log"><div class="section__head">' +
        '<p class="eyebrow">Quest Log</p>' +
        '<h2>' + ROGUE.esc(groupsProse ? groupsProse.heading : 'The display groups') + '</h2>' +
        (groupsProse ? '<p>' + ROGUE.esc(groupsProse.text) + '</p>' : '') +
        '</div><div class="section__body quest-log">';

      /* The section strip (issue #98): one chip per display group. The
       * live counts key on the group id: the group headings' count
       * spans carry the same [data-count] key, so bindSearch's one
       * query updates both. */
      html +=
        ROGUE.sectionNav(
          groupedNow.map(function (g) {
            return { id: g.id, anchor: 'quest-' + g.id, label: g.title, count: g.items.length };
          }),
          'Quest display groups'
        );

      html +=
        '<div class="search quest-search"><input type="search" id="quest-search" placeholder="Search quests" aria-label="Search quests"></div>' +
        '<p class="quest-result" id="quest-result" role="status">' + total + ' quests</p>';

      groupedNow.forEach(function (g) {
        var cards = g.items.map(function (it) {
          return questCard(it.record, it.eff);
        });
        html +=
          '<div class="quest-group" id="quest-' + ROGUE.esc(g.id) + '" data-group="' + ROGUE.esc(g.id) + '">' +
          '<h3 class="quest-group__title">' + ROGUE.esc(g.title) +
          ' <span class="quest-group__count" data-count="' + ROGUE.esc(g.id) + '">' + g.items.length + '</span></h3>';
        /* grouped() drops zero-count groups, so a rendered group
           always has cards */
        html += '<div class="grid quest-group__grid">' + cards.join('') + '</div>';
        html += '</div>';
      });

      html += '</div></section>';
      /* capture the live query before the DOM (and its input) is replaced */
      state.query = inputKeep();
      main.innerHTML = html;
      bindSearch(groupedNow);
    }

    /* The query survives a version re-render (read back from the live input
     * before it is replaced). */
    function inputKeep() {
      var el = document.getElementById('quest-search');
      return el ? el.value : '';
    }

    /** Client-side name/description filter over the precomputed card index. */
    function bindSearch(groupedNow) {
      var input = document.getElementById('quest-search');
      var resultLine = document.getElementById('quest-result');
      if (!input || !resultLine) return;

      input.value = state.query;
      applyFilter(input.value);

      input.addEventListener('input', function () {
        state.query = input.value;
        applyFilter(input.value);
      });

      function applyFilter(raw) {
        var q = String(raw).trim().toLowerCase();
        var visibleTotal = 0;

        groupedNow.forEach(function (g) {
          var groupEl = document.querySelector('.quest-group[data-group="' + ROGUE.esc(g.id) + '"]');
          if (!groupEl) return;
          var visible = 0;
          groupEl.querySelectorAll('.quest-card').forEach(function (card) {
            var hit = !q || String(card.getAttribute('data-search')).indexOf(q) !== -1;
            card.hidden = !hit;
            if (hit) visible++;
          });
          visibleTotal += visible;
          groupEl.hidden = q !== '' && visible === 0;
          /* the group heading count and the chip row count stay in step */
          document.querySelectorAll('[data-count="' + ROGUE.esc(g.id) + '"]').forEach(function (el) {
            el.textContent = String(q ? visible : g.items.length);
          });
        });

        /* keep the strip's chips in step with the groups */
        document.querySelectorAll('.section-nav a').forEach(function (a) {
          var id = a.getAttribute('href').slice('#quest-'.length);
          var groupEl = document.querySelector('.quest-group[data-group="' + ROGUE.esc(id) + '"]');
          if (groupEl) a.hidden = groupEl.hidden;
        });

        resultLine.textContent = q
          ? visibleTotal === 0
            ? 'No quests match \u201C' + String(raw).trim() + '\u201D.'
            : visibleTotal + ' quest' + (visibleTotal === 1 ? '' : 's') + ' match \u201C' + String(raw).trim() + '\u201D'
          : visibleTotal + ' quest' + (visibleTotal === 1 ? '' : 's');
      }
    }

    /* Version changes re-render (records filter out, variants flip, and a
     * quest whose group differs per version moves); the query is kept. */
    render();
    ROGUE.onChange(render);
  });
})();
