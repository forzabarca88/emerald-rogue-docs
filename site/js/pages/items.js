/*
 * pages/items.js — the item reference (issue #172) from the non-lazy
 * data/items.json (already in ./data/bundle.js — the page loads no extra
 * chunk).
 *
 * IA (the REWORK PLAN v3 binding contract — a paged sticky browse bar in
 * the pokedex .dex-browse house pattern, replacing the old flat
 * strip-then-search-then-all-cards list that grew to ~146k px):
 *
 *   1. the sticky .items-browse bar (right under the h1): the
 *      .items-toolbar (the #items-search input + the #items-pager —
 *      Prev / "page X of Y" / Next) + the live p#items-result count line
 *      (role="status"). The bar pins under the site header (the measured
 *      --items-browse-top, setBrowseTop below) so the search is ALWAYS
 *      in view — the PO's "where is the search?" fix.
 *   2. the intro prose block (#intro — its own DOM id, the search
 *      palette's PROSE_TARGETS items entry deep-links every prose
 *      block) + the one-line cross-link to the mechanics page
 *      (charms/curses are excluded by scope — the mechanics page owns
 *      them);
 *   3. the shared .section-nav strip — one chip per rendered category
 *      section, live STREAM counts, deep links to #items-<category>;
 *      it pins under the bar (the measured --items-scroll-clear);
 *   4. one section per PRESENT category (id="items-<category>",
 *      CATEGORY_ORDER — BERRIES LEADS: the issue dedicates a section to
 *      berries and demands the Rogue Hub mechanics be properly
 *      documented), each: the category's prose block(s) (own ids) and —
 *      in the data's SUBGROUP FIRST-APPEARANCE ORDER — one
 *      .item-subgroup (id="items-<category>-<subgroup>",
 *      data-subgroup, its own h2 head + live count) holding a grid of
 *      the subgroup's PAGE SLICE. The berries section keeps its
 *      .item-mech hub-mechanics row + the berry-field prose BEFORE the
 *      subgroups and the .item-potions Potion Cauldron unit + the
 *      berry-treats prose AFTER; pokeblocks keeps its blender prose
 *      before and its anatomy prose after.
 *
 * State model (deterministic, test-pinned): state = { query, page }
 * (the version is the global ROGUE.version). The STREAM is the
 * version-scoped records in (category order → data order) filtered by a
 * case-insensitive substring q over each record's haystack — the shared
 * ROGUE.itemsSearchText (search-index.js, loaded before this page):
 * the SAME field union the site-wide palette indexes for items, so the
 * on-page filter, the palette and the card's data-search attribute
 * match exactly the same records. The stream is PAGED at
 * data/site.json items.pageSize (24) — page 1 is the stream's first
 * pageSize records (the berries lead), so a page spans one or more
 * sections; a section whose slice is empty renders its .item-empty
 * state ("No <Label> on this page — N in the list." / "No <Label>
 * match."). Transitions: a query change → page 1; a version toggle →
 * keep the query, clamp the page; a deep link/hash → clear the query,
 * page = the page containing the target. #items-result always counts
 * the FULL filtered stream (never the visible slice): "N items" /
 * "N items match "q"" / "No items match "q"." (curly quotes, house
 * style). Section/subgroup heads + strip chips carry STREAM counts.
 *
 * Deep links: #rec-items-<id> — on load the page containing the record
 * is rendered SYNCHRONOUSLY (before the browser's native anchor scroll)
 * so the scroll lands; in-session hashchange re-pages (clearing the
 * query) and el.scrollIntoView()s with NO behavior arg (the motion is
 * CSS-gated per the 120ms/reduced-motion contract) when the card is
 * absent; a record the active version excludes falls back to its
 * category section (documented + tested). #items-<category> sections
 * always render → native scroll; #items-<category>-<subgroup> scrolls
 * natively when on the current page, else falls back to its section.
 * ROGUE.itemsNavigate(id) (for the site-wide palette, T5) re-pages +
 * scrolls and returns handled-or-not (a record id the items data does
 * not know at all is not handled).
 *
 * Sticky geometry: setBrowseTop() (the pokedex L2736 pattern — measure,
 * never hardcode, re-run on load + every render + resize) publishes
 * --items-browse-top (the header's height — the bar's stick point),
 * --items-scroll-clear (header + the bar's rendered offsetHeight + 16px
 * — the strip's stick point) and --items-section-clear (header + bar +
 * the strip's rendered offsetHeight + 16px — the scroll-margin-top the
 * sections/subgroups/#rec-items-<id> cards use, the pokedex
 * --dex-section-clear pattern) on <main>; the bar's height varies with
 * the viewport (the toolbar wraps at 360px), so it is measured, never
 * fixed in CSS.
 *
 * Cards: the house .card — name + version badge (ROGUE.badge), the mono
 * price (¥N, only when > 0), the one-line effect; berry cards add the
 * treat chip, the five-taste chip strip (the 0–40 values) and the
 * mono yield/stage/firmness line; EVERY interaction renders as a
 * compact, visibly-flagged callout (the "not obvious" block — the point
 * of the page): the `with` name + its `kind` as neutral chips (no
 * polarity glyph — the data carries none, and a wrong +/−/≈ would
 * mislead), the one-line effect, and its own cited source line (the
 * house "cited fact" motif, the same dashed-rule mono citation as
 * .card__source). The per-version "differs in …" note (ROGUE.diffNote)
 * and the record's cited source close each card. Card deep-link ids
 * are ROGUE.recId('items', id) → #rec-items-<id>.
 *
 * Search parity (single source, search-index.js): the card's
 * data-search attribute and the in-page filter both read
 * ROGUE.itemsSearchText(r), and the displayed price uses the shared
 * ROGUE.yen formatter (the same ¥<thousands> wording the haystack
 * carries) — so the on-page filter, the palette and the displayed card
 * text can never drift apart.
 *
 * Version semantics: ROGUE.filter scopes the stream (EX-only records
 * vanish under Vanilla and back — badges flip, diff notes follow the
 * active build); ROGUE.onChange re-renders the whole page and the
 * filter query survives (the page is clamped to the new stream's
 * length).
 */
(function () {
  'use strict';

  /* The render order (see the header comment): the DATA's category order
   * (first appearance in data/items.json — berries first, then
   * pokeblocks, the nine fixed-vocabulary categories in the order the
   * data lists them). This order is BOTH the section/strip order and
   * the stream's category order (the stream is category order → data
   * order). */
  var CATEGORY_ORDER = ['berries', 'pokeblocks', 'consumables', 'held', 'balls', 'training', 'field', 'evolution', 'move-items', 'rogue'];

  /* Display labels for the machine category ids. */
  var CATEGORY_LABELS = {
    berries: 'Berries',
    pokeblocks: 'Pokéblocks',
    balls: 'Balls',
    consumables: 'Consumables',
    training: 'Training',
    held: 'Held',
    field: 'Field',
    evolution: 'Evolution',
    'move-items': 'Move items',
    rogue: 'Rogue'
  };

  /* The five taste axes (every berry record's `flavor` key set —
   * include/constants/berry.h FLAVOR_SPICY–FLAVOR_SOUR, cited by the
   * pokeblock-anatomy prose block). */
  var FLAVORS = ['spicy', 'dry', 'sweet', 'bitter', 'sour'];

  /* The berry growth stages — the true 5-step sequence the berry-field
   * prose block documents ("climbs Planted → Sprouted → Taller →
   * Flowering → Berries"). The prose is the wording's source; the
   * step-strip contract (DESIGN.md §6) needs the ordered array, which
   * the text-only prose cannot carry, so it is the page's structural
   * literal (the house precedent for page-owned structure — the
   * mechanics section list, the gameplay example board). */
  var GROWTH_STAGES = ['Planted', 'Sprouted', 'Taller', 'Flowering', 'Berries'];

  /* The field's per-harvest pickup ladder (berry-field prose —
   * Rogue_ModifyItemPickupAmount: 3 per harvest, rising to 5/7/9 with
   * the Berry Yield+ / ++ / +++ upgrades). */
  var PICKUP_LADDER = [3, 5, 7, 9];

  /* The in-game firmness ladder (include/constants/berry.h
   * BERRY_FIRMNESS_* — cited by the pokeblock-anatomy prose block);
   * any value the data carries outside the ladder (e.g. the Enigma
   * E-Reader's "None") trails it. */
  var FIRMNESS_LADDER = ['Very Soft', 'Soft', 'Hard', 'Very Hard', 'Super Hard'];

  /* The Potion Cauldron's costs (berry-potions prose: Potion 2 /
   * Super 5 / Hyper 20 / Max 40 Oran — the Oran trees fruit from run
   * start, the cauldron's currency is berries, not money). */
  var POTION_COSTS = [
    { name: 'Potion', cost: 2 },
    { name: 'Super Potion', cost: 5 },
    { name: 'Hyper Potion', cost: 20 },
    { name: 'Max Potion', cost: 40 }
  ];

  window.ROGUE.ready(function () {
    var ROGUE = window.ROGUE;
    var data, site;
    try {
      data = ROGUE.data('items');
      site = ROGUE.site();
    } catch (e) {
      window.console.error(e);
      return;
    }

    var records = Array.isArray(data.records) ? data.records : [];
    var prose = Array.isArray(data.prose) ? data.prose : [];

    /* The page size (the site config — the single source the pager
     * renders from; the fallback only guards a malformed site.json). */
    var pageSize = (site.items && site.items.pageSize > 0 ? site.items.pageSize : 24);

    /* The state model (see the header): query + page — the version is
     * the global ROGUE.version. */
    var state = { query: '', page: 1 };

    /* record id → record (version-INDEPENDENT — the deep-link
     * fallbacks need a record even when the active version excludes
     * it). */
    var byId = {};
    records.forEach(function (r) {
      byId[r.id] = r;
    });

    /* The precomputed haystack per record (one pass at load — the
     * filter must not re-join 672 strings per keystroke). The shared
     * ROGUE.itemsSearchText (search-index.js) is the single source: the
     * exact string the site-wide palette indexes for items AND the
     * string emitted into each card's data-search below. */
    var hayById = {};
    records.forEach(function (r) {
      hayById[r.id] = ROGUE.itemsSearchText(r);
    });

    /* The version-scoped STREAMS — records in (CATEGORY_ORDER → data
     * order). The stream is the paging unit: page 1 is its first
     * pageSize records, so a page spans one or more sections. */
    var streams = {};
    ['vanilla', 'ex'].forEach(function (v) {
      var byCat = {};
      records.forEach(function (r) {
        (byCat[r.category] = byCat[r.category] || []).push(r);
      });
      var out = [];
      CATEGORY_ORDER.forEach(function (c) {
        (byCat[c] || []).forEach(function (r) {
          if (r.versions.indexOf(v) !== -1) out.push(r);
        });
      });
      streams[v] = out;
    });

    /** The active stream: the version-scoped records, case-insensitive
     *  substring q over the haystack (the contract's shared-haystack
     *  filter). */
    function currentStream() {
      var base = streams[ROGUE.version] || [];
      var q = String(state.query).trim().toLowerCase();
      if (!q) return base;
      return base.filter(function (r) {
        return hayById[r.id].indexOf(q) !== -1;
      });
    }

    function pagesOf(stream) {
      return Math.max(1, Math.ceil(stream.length / pageSize));
    }

    function clampPage(pages) {
      if (state.page < 1) state.page = 1;
      if (state.page > pages) state.page = pages;
    }

    function pageSlice(stream) {
      return stream.slice((state.page - 1) * pageSize, state.page * pageSize);
    }

    /** The #items-result copy — N = the FULL filtered-stream total,
     *  never the visible slice (the contract's exact strings; the
     *  curly quotes are the house style — pokedex's empty states). */
    function resultCopy(stream) {
      var q = String(state.query).trim();
      if (q) {
        return stream.length
          ? stream.length + ' items match \u201C' + q + '\u201D'
          : 'No items match \u201C' + q + '\u201D.';
      }
      return stream.length + ' items';
    }

    /** The pager inner (the #dex-pager copy): Prev disabled on page 1,
     *  Next disabled on the last page, "page X of Y" between. */
    function pagerInner(pages) {
      return (
        '<button type="button" class="items-pager__btn" id="items-prev" data-items-page="prev" aria-label="Previous page"' +
        (state.page <= 1 ? ' disabled' : '') +
        '>&larr; Prev</button>' +
        '<span class="items-pager__count">page ' + state.page + ' of ' + pages + '</span>' +
        '<button type="button" class="items-pager__btn" id="items-next" data-items-page="next" aria-label="Next page"' +
        (state.page >= pages ? ' disabled' : '') +
        '>Next &rarr;</button>'
      );
    }

    /** The sticky browse bar: the .items-toolbar (search + pager) +
     *  the live result line — one container, mirroring .dex-browse. */
    function browseBarHtml(stream, pages) {
      return (
        '<div class="items-browse">' +
        '<div class="items-toolbar">' +
        '<input type="search" class="search" id="items-search" placeholder="Search items\u2026" aria-label="Search items">' +
        '<nav class="items-pager" id="items-pager" aria-label="Item pages">' +
        pagerInner(pages) +
        '</nav>' +
        '</div>' +
        '<p class="items-result" id="items-result" role="status">' +
        resultCopy(stream) +
        '</p>' +
        '</div>'
      );
    }

    /** The strip's chip list (one per category PRESENT under the
     *  active version — the set is version-scoped, never query-scoped,
     *  so a query wiping a category keeps its chip at count 0) with
     *  per-category STREAM counts. */
    function stripItems(stream) {
      var counts = {};
      stream.forEach(function (r) {
        counts[r.category] = (counts[r.category] || 0) + 1;
      });
      var present = {};
      (streams[ROGUE.version] || []).forEach(function (r) {
        present[r.category] = true;
      });
      var items = [];
      CATEGORY_ORDER.forEach(function (cat) {
        if (present[cat]) items.push({ id: 'items-' + cat, label: CATEGORY_LABELS[cat] || cat, count: counts[cat] || 0 });
      });
      return items;
    }

    /** The subgroups of a category in the DATA's first-appearance
     *  order (the version stream preserves the data order within a
     *  category) — grouped by the field only, no hardcoded
     *  vocabulary. */
    function subgroupOrder(cat) {
      var order = [];
      (streams[ROGUE.version] || []).forEach(function (r) {
        if (r.category === cat && order.indexOf(r.subgroup) === -1) order.push(r.subgroup);
      });
      return order;
    }

    /** A subgroup id's display label (kebab-case → Title Case — the
     *  data carries no display name for the machine ids). */
    function subgroupLabel(sg) {
      return String(sg)
        .split('-')
        .map(function (w) {
          return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
        })
        .join(' ');
    }

    /** One prose block with its OWN DOM id (the search palette's
     *  PROSE_TARGETS items entry deep-links these — the `self: true`
     *  contract): heading + text + the cited source line. */
    function proseBlockHtml(p) {
      if (!p) return '';
      var html = '<div class="item-prose" id="' + ROGUE.esc(p.id) + '">';
      html += '<h3 class="item-prose__heading">' + ROGUE.esc(p.heading) + '</h3>';
      html += ROGUE.paragraphs(p.text);
      if (p.source) html += '<p class="item-prose__source">' + ROGUE.citeHtml(p.source) + '</p>';
      return html + '</div>';
    }

    /** One interaction callout — the visibly-flagged "not obvious"
     *  block: the `with` name + its `kind` as neutral chips (no
     *  polarity glyph — the data carries none), the one-line effect,
     *  and the interaction's own cited source line (the house "cited
     *  fact" motif). */
    function interactionHtml(ix) {
      return (
        '<div class="item-interaction">' +
        '<p class="item-interaction__head">' +
        '<span class="chip item-interaction__with">' +
        ROGUE.esc(ix.with) +
        '</span>' +
        '<span class="chip item-interaction__kind">' +
        ROGUE.esc(ix.kind) +
        '</span>' +
        '</p>' +
        '<p class="item-interaction__effect">' +
        ROGUE.esc(ix.effect) +
        '</p>' +
        (ix.source ? '<p class="item-interaction__source">' + ROGUE.citeHtml(ix.source) + '</p>' : '') +
        '</div>'
      );
    }

    /** A berry's taste mini-strip: one chip per taste axis (the 0–40
     *  value). Chips wrap (.chip-row) — the 360px-safe choice. */
    function flavorStrip(flavor) {
      if (!flavor || typeof flavor !== 'object') return '';
      return (
        '<div class="chip-row item-card__flavor" aria-label="Taste values">' +
        FLAVORS.map(function (f) {
          var v = typeof flavor[f] === 'number' ? flavor[f] : 0;
          return '<span class="chip item-card__flavor-chip">' + ROGUE.esc(f) + ' ' + v + '</span>';
        }).join('') +
        '</div>'
      );
    }

    /** One item card (the house .card): name + version badge + the
     *  mono price (when > 0) + the one-line effect; berry extras
     *  (treat chip, taste strip, yield/stage/firmness line); the
     *  interaction callouts (rendered before the diff/source notes —
     *  the "not obvious" is the point); the "differs in …" note; the
     *  cited source. The card's id is the per-record deep link
     *  (ROGUE.recId — issue #45) and data-search is the filter
     *  haystack. */
    function itemCard(r) {
      var html =
        '<article class="card item-card" id="' +
        ROGUE.esc(ROGUE.recId('items', r.id)) +
        '" data-search="' +
        ROGUE.esc(ROGUE.itemsSearchText(r)) +
        '">';
      html +=
        '<div class="card__head"><h3 class="card__title">' +
        ROGUE.esc(r.name) +
        '</h3>' +
        ROGUE.badge(r) +
        '</div>';
      if (typeof r.price === 'number' && r.price > 0) html += '<p class="item-card__price">' + ROGUE.yen(r.price) + '</p>';
      if (r.effect) html += '<p class="card__desc">' + ROGUE.esc(r.effect) + '</p>';
      if (r.category === 'berries') {
        if (r.treat) html += '<div class="chip-row item-card__treatrow">' + ROGUE.chip('Treat · ' + r.treat) + '</div>';
        html += flavorStrip(r.flavor);
        var meta = [];
        if (r.yield && typeof r.yield.min === 'number') meta.push('yield ' + r.yield.min + '\u2013' + r.yield.max);
        if (typeof r.stageDuration === 'number') meta.push(r.stageDuration + ' min/stage');
        if (r.firmness) meta.push(r.firmness);
        if (meta.length) html += '<p class="item-card__meta">' + ROGUE.esc(meta.join(' \u00B7 ')) + '</p>';
      }
      var ixs = Array.isArray(r.interactions) ? r.interactions : [];
      if (ixs.length) {
        html +=
          '<div class="item-interactions">' +
          '<span class="field-label item-interactions__label">Not obvious</span>' +
          ixs.map(interactionHtml).join('') +
          '</div>';
      }
      html += ROGUE.diffNote(r);
      if (r.source) html += '<p class="card__source">' + ROGUE.citeHtml(r.source) + '</p>';
      return html + '</article>';
    }

    /** The version-scoped berries (the .item-mech row's derivation
     *  surface — the hub mechanics document the build's berries,
     *  query-independent). */
    function berriesForVersion() {
      return (streams[ROGUE.version] || []).filter(function (r) {
        return r.category === 'berries';
      });
    }

    /** The berry hub-mechanics row (issue #172's "not a prose wall"):
     *  five compact .card cells — growth (the step-strip contract: a
     *  true 5-step sequence), the harvest ladder, the firmness ladder,
     *  the taste axes, the treat map. Everything numeric is DERIVED
     *  from the (version-scoped) berry records; only the stage names,
     *  the ladder and the potion costs are structural literals (their
     *  prose citations live in the data's berry blocks). */
    function berryMechanics(berries) {
      var cell = function (label, inner, note) {
        return (
          '<article class="card item-mech__card">' +
          '<span class="field-label">' +
          label +
          '</span>' +
          inner +
          (note ? '<p class="item-mech__note">' + ROGUE.esc(note) + '</p>' : '') +
          '</article>'
        );
      };
      var chips = function (values) {
        return '<div class="chip-row">' + values.map(function (v) {
          return '<span class="chip">' + ROGUE.esc(String(v)) + '</span>';
        }).join('') + '</div>';
      };

      var stageMin = Infinity, stageMax = -Infinity, yMin = Infinity, yMax = -Infinity;
      berries.forEach(function (b) {
        if (typeof b.stageDuration === 'number') {
          if (b.stageDuration < stageMin) stageMin = b.stageDuration;
          if (b.stageDuration > stageMax) stageMax = b.stageDuration;
        }
        if (b.yield && typeof b.yield.min === 'number') {
          if (b.yield.min < yMin) yMin = b.yield.min;
          if (b.yield.max > yMax) yMax = b.yield.max;
        }
      });
      var stageNote =
        berries.length && stageMin !== Infinity
          ? 'one step per stage duration \u2014 ' + stageMin + '\u2013' + stageMax + ' min across the ' + berries.length + ' berries'
          : '';
      var yieldNote =
        berries.length && yMin !== Infinity
          ? 'per harvest (rises with the Berry Yield upgrades); a tree\u2019s base yield runs ' + yMin + '\u2013' + yMax
          : '';

      var firmnessSeen = {};
      berries.forEach(function (b) {
        if (b.firmness) firmnessSeen[b.firmness] = true;
      });
      var firmness = FIRMNESS_LADDER.filter(function (f) {
        return firmnessSeen[f];
      }).concat(Object.keys(firmnessSeen).filter(function (f) {
        return FIRMNESS_LADDER.indexOf(f) === -1;
      }));

      var treatSeen = {};
      berries.forEach(function (b) {
        if (b.treat) treatSeen[b.treat] = true;
      });
      var treats = Object.keys(treatSeen);

      return (
        '<div class="grid item-mech">' +
        cell('Growth', ROGUE.stepStrip(GROWTH_STAGES, 'Berry growth stages'), stageNote) +
        cell('Harvest', chips(PICKUP_LADDER), yieldNote) +
        cell('Firmness', chips(firmness), '') +
        cell('Tastes', chips(FLAVORS.map(function (f) {
          return f.charAt(0).toUpperCase() + f.slice(1);
        })), '0\u201340 per taste \u2014 the values on every berry card') +
        cell('Treats', chips(treats), 'the berry picks the Bakery stat \u2014 Cupcake +1 \u00B7 Pie +5') +
        '</div>'
      );
    }

    /** The "Potions" resolution — the Berry Fields' Potion Cauldron
     *  (the hub upgrade that brews healing potions for Oran berries,
     *  not money): one small visual unit (the four costs as chips) +
     *  the berry-potions prose block (its own DOM id). The contract
     *  places it in the BERRIES section, after the subgroups. */
    function potionsUnit() {
      var p = proseById('berry-potions');
      return (
        '<div class="item-potions">' +
        '<span class="field-label item-potions__label">Potion Cauldron</span>' +
        '<div class="chip-row item-potions__costs">' +
        POTION_COSTS.map(function (c) {
          return '<span class="chip item-potions__cost">' + ROGUE.esc(c.name) + ' \u00B7 ' + c.cost + ' Oran</span>';
        }).join('') +
        '</div>' +
        (p ? proseBlockHtml(p) : '') +
        '</div>'
      );
    }

    /** One subgroup block: id="items-<cat>-<subgroup>", data-subgroup,
     *  its h2 head (label + the live STREAM count — the [data-count]
     *  key is the section-scoped id) and a grid of the subgroup's PAGE
     *  SLICE. Only subgroups with a card on the current page render —
     *  a slice-less section renders its .item-empty instead (the
     *  head's stream count still tells where the rest are). */
    function subgroupHtml(cat, catStream, catSlice) {
      var counts = {};
      catStream.forEach(function (r) {
        counts[r.subgroup] = (counts[r.subgroup] || 0) + 1;
      });
      var out = '';
      subgroupOrder(cat).forEach(function (sg) {
        var recs = catSlice.filter(function (r) {
          return r.subgroup === sg;
        });
        if (!recs.length) return;
        out +=
          '<div class="item-subgroup" id="items-' +
          ROGUE.esc(cat) +
          '-' +
          ROGUE.esc(sg) +
          '" data-subgroup="' +
          ROGUE.esc(sg) +
          '">' +
          '<h2 class="item-subgroup__head">' +
          subgroupLabel(sg) +
          ' <span class="item-subgroup__count" data-count="items-' +
          ROGUE.esc(cat) +
          '-' +
          ROGUE.esc(sg) +
          '">' +
          (counts[sg] || 0) +
          '</span></h2>' +
          '<div class="grid item-grid">' +
          recs.map(itemCard).join('') +
          '</div></div>';
      });
      return out;
    }

    /** The section's inner (head + body) — head count = the category's
     *  STREAM count. The body, when the page slice is non-empty: the
     *  category's prose (own ids) around the subgroup blocks —
     *  berries: the .item-mech row + berry-field BEFORE, the
     *  .item-potions unit + berry-treats AFTER; pokeblocks: the
     *  blender prose BEFORE, the anatomy prose AFTER. A slice-empty
     *  section renders the .item-empty states (slice-empty: "No
     *  <Label> on this page — N in the list."; stream-empty: "No
     *  <Label> match."). */
    function sectionInner(cat, stream, slice) {
      var label = CATEGORY_LABELS[cat] || cat;
      var catStream = stream.filter(function (r) {
        return r.category === cat;
      });
      var catSlice = slice.filter(function (r) {
        return r.category === cat;
      });
      var body;
      if (catSlice.length) {
        body = '';
        if (cat === 'berries') {
          body += berryMechanics(berriesForVersion());
          body += proseBlockHtml(proseById('berry-field'));
        } else if (cat === 'pokeblocks') {
          body += proseBlockHtml(proseById('berry-pokeblocks'));
        } else {
          body += proseBlockHtml(proseById(cat));
        }
        body += subgroupHtml(cat, catStream, catSlice);
        if (cat === 'berries') {
          body += potionsUnit();
          body += proseBlockHtml(proseById('berry-treats'));
        } else if (cat === 'pokeblocks') {
          body += proseBlockHtml(proseById('pokeblock-anatomy'));
        }
      } else if (catStream.length) {
        body = '<p class="item-empty">No ' + label + ' on this page \u2014 ' + catStream.length + ' in the list.</p>';
      } else {
        body = '<p class="item-empty">No ' + label + ' match.</p>';
      }
      return (
        '<div class="section__head"><h2>' +
        label +
        ' <span class="item-section__count" data-count="items-' +
        ROGUE.esc(cat) +
        '">' +
        catStream.length +
        '</span></h2></div>' +
        '<div class="section__body">' +
        body +
        '</div>'
      );
    }

    function sectionHtml(cat, stream, slice) {
      return (
        '<section class="section item-section" id="items-' +
        ROGUE.esc(cat) +
        '" data-category="' +
        ROGUE.esc(cat) +
        '">' +
        sectionInner(cat, stream, slice) +
        '</section>'
      );
    }

    /** The intro block (#intro — its own DOM id) + the one-line
     *  cross-link: charms/curses are excluded by scope — the
     *  mechanics page owns them. */
    function introHtml() {
      var p = proseById('intro');
      var html = '<section class="section" id="intro">';
      html += '<div class="section__head"><h2>' + (p ? ROGUE.esc(p.heading) : 'Reading this page') + '</h2></div>';
      html += '<div class="section__body">';
      if (p) html += ROGUE.paragraphs(p.text);
      html +=
        '<p class="item-xlink">Charms &amp; Curses are documented on the <a href="./mechanics.html">' +
        ROGUE.esc((site.pages && site.pages.mechanics && site.pages.mechanics.title) || 'Mechanics') +
        ' page</a>.</p>';
      if (p && p.source) html += '<p class="item-prose__source">' + ROGUE.citeHtml(p.source) + '</p>';
      html += '</div></section>';
      return html;
    }

    function proseById(id) {
      for (var i = 0; i < prose.length; i++) if (prose[i] && prose[i].id === id) return prose[i];
      return null;
    }

    /** One full render (h1 → bar → intro → strip → sections). Used on
     *  load and on every version re-render (badges/diff notes/prose
     *  scope to the build; the query survives in state and is restored
     *  to the fresh input by bindAll). */
    function renderAll() {
      var main = document.querySelector('main');
      if (!main) return;
      var stream = currentStream();
      var pages = pagesOf(stream);
      clampPage(pages);
      var slice = pageSlice(stream);
      var html = '<h1>' + ROGUE.esc((site.pages && site.pages.items && site.pages.items.title) || 'Items') + '</h1>';
      html += browseBarHtml(stream, pages);
      html += introHtml();
      /* The section strip (issue #98): one chip per PRESENT category,
       * live STREAM counts, deep links to #items-<category>. It pins
       * under the sticky bar (the measured --items-scroll-clear). */
      html += ROGUE.sectionNav(stripItems(stream), 'Item categories');
      CATEGORY_ORDER.forEach(function (cat) {
        html += sectionHtml(cat, stream, slice);
      });
      main.innerHTML = html;
      /* measure the sticky offsets BEFORE anything scrolls (a
       * load-time deep link's native anchor scroll must see the
       * measured clearances). */
      setBrowseTop();
      bindAll();
    }

    /** The partial refresh (query change / page change): the stream
     *  re-filters or re-slices, the sections + strip counts + result
     *  line + pager follow — the bar (and its focused input) is
     *  untouched, so a keystroke never loses focus. */
    function update() {
      var stream = currentStream();
      var pages = pagesOf(stream);
      clampPage(pages);
      var slice = pageSlice(stream);
      CATEGORY_ORDER.forEach(function (cat) {
        var el = document.getElementById('items-' + cat);
        if (el) el.innerHTML = sectionInner(cat, stream, slice);
      });
      /* the strip chip counts + the section head counts share the
       * [data-count="items-<cat>"] key — one pass keeps both in step
       * with the stream (the quests pattern). */
      var counts = {};
      stream.forEach(function (r) {
        counts[r.category] = (counts[r.category] || 0) + 1;
      });
      CATEGORY_ORDER.forEach(function (cat) {
        document.querySelectorAll('[data-count="items-' + ROGUE.esc(cat) + '"]').forEach(function (el) {
          el.textContent = String(counts[cat] || 0);
        });
      });
      var result = document.getElementById('items-result');
      if (result) result.textContent = resultCopy(stream);
      var pager = document.getElementById('items-pager');
      if (pager) {
        pager.innerHTML = pagerInner(pages);
        bindPager(pager);
      }
      setBrowseTop();
    }

    /** The pager's re-bound buttons (pagerInner swaps them on every
     *  refresh — the house bindBrowse pattern). */
    function bindPager(pager) {
      if (!pager) return;
      pager.querySelectorAll('.items-pager__btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var pages = pagesOf(currentStream());
          var next = state.page + (btn.getAttribute('data-items-page') === 'next' ? 1 : -1);
          if (next < 1 || next > pages || next === state.page) return;
          state.page = next;
          update();
        });
      });
    }

    function bindAll() {
      var input = document.getElementById('items-search');
      if (input) {
        input.value = state.query;
        input.addEventListener('input', function () {
          state.query = input.value;
          state.page = 1; /* the contract's query transition */
          update();
        });
      }
      bindPager(document.getElementById('items-pager'));
    }

    /** The sticky geometry (the pokedex setBrowseTop pattern —
     *  measure, never hardcode): --items-browse-top = the header's
     *  rendered height (the bar's stick point); --items-scroll-clear =
     *  header + the bar's rendered offsetHeight + 16px (the strip's
     *  stick point, just under the bar); --items-section-clear =
     *  header + the bar + the strip's rendered offsetHeight + 16px
     *  (the scroll-margin-top the sections/subgroups/#rec-items-<id>
     *  cards use so hash-navigated targets land BELOW the sticky
     *  header AND the sticky bar AND the strip). The bar's height
     *  varies with the viewport (the toolbar wraps to two rows at
     *  360px), so it is measured here — re-run on load, every render
     *  and every resize. Set on <main> (the bar, the strip and the
     *  scroll targets all inherit it); the offsetParent guard keeps
     *  the last visible value when the bar is absent. */
    function setBrowseTop() {
      var main = document.querySelector('main');
      if (!main) return;
      var header = document.getElementById('site-header');
      var top = header ? header.offsetHeight : 60;
      main.style.setProperty('--items-browse-top', top + 'px');
      var bar = document.querySelector('.items-browse');
      if (bar && bar.offsetParent !== null) {
        main.style.setProperty('--items-scroll-clear', top + bar.offsetHeight + 16 + 'px');
        var strip = document.querySelector('.section-nav');
        if (strip && strip.offsetParent !== null) {
          main.style.setProperty('--items-section-clear', top + bar.offsetHeight + strip.offsetHeight + 16 + 'px');
        }
      }
    }

    /** The category a hash targets (null when the hash is not an
     *  items hash): 'items-<cat>' (exact) or 'items-<cat>-<subgroup>'.
     *  The category vocabulary is unique-prefix, so the first match
     *  in CATEGORY_ORDER is the target ('move-items' only matches
     *  'items-move-items…'). */
    function hashCategory(h) {
      for (var i = 0; i < CATEGORY_ORDER.length; i++) {
        var prefix = 'items-' + CATEGORY_ORDER[i];
        if (h === prefix || h.indexOf(prefix + '-') === 0) return CATEGORY_ORDER[i];
      }
      return null;
    }

    /** ROGUE.itemsNavigate(id) — the palette's same-page deep link
     *  (T5's search.js guards with typeof === 'function'): re-page to
     *  the record (query cleared, per the deep-link transition) +
     *  scroll, NO behavior arg (CSS-gated motion). A record the active
     *  version excludes falls back to its category section (still
     *  "handled" — the anchor is an items page anchor); an id the
     *  items data does not know is not handled. */
    function navigateToRecord(id) {
      var rec = byId[id];
      if (!rec) return false;
      var sec = document.getElementById('items-' + rec.category);
      var idx = (streams[ROGUE.version] || []).indexOf(rec);
      if (idx === -1) {
        if (sec) sec.scrollIntoView();
        return !!sec;
      }
      var input = document.getElementById('items-search');
      if (input && input.value !== '') input.value = '';
      state.query = '';
      state.page = Math.floor(idx / pageSize) + 1;
      update();
      var el = document.getElementById(ROGUE.recId('items', id));
      if (!el) return false;
      el.scrollIntoView();
      return true;
    }
    ROGUE.itemsNavigate = navigateToRecord;

    /* A #rec-items-<id> hash with the card ABSENT re-pages (the query
     * clears) and scrolls — the native anchor scroll already fired and
     * found nothing; a #items-<cat>-<subgroup> hash whose subgroup is
     * not on the current page falls back to its section; #items-<cat>
     * and present targets are left to the native scroll (the sections
     * always render, the subgroups render whenever their slice is
     * non-empty). The URL hash is never written. */
    window.addEventListener('hashchange', function () {
      var h = String(window.location.hash || '').replace(/^#/, '');
      if (!h) return;
      if (h.indexOf('rec-items-') === 0) {
        var id = h.slice('rec-items-'.length);
        if (document.getElementById('rec-items-' + id)) return;
        navigateToRecord(id);
        return;
      }
      var cat = hashCategory(h);
      if (cat && h !== 'items-' + cat) {
        var sg = document.getElementById(h);
        if (!sg) {
          var sec = document.getElementById('items-' + cat);
          if (sec) sec.scrollIntoView();
        }
      }
    });

    /* A load-time #rec-items-<id> hash must have its page rendered
     * SYNCHRONOUSLY (before the browser's native anchor scroll): the
     * query clears and the page becomes the one containing the record
     * — a record the active version excludes keeps page 1 and falls
     * back to its category section after the first render. */
    var hash = String(window.location.hash || '').replace(/^#/, '');
    var loadFallback = null;
    if (hash.indexOf('rec-items-') === 0) {
      var loadRec = byId[hash.slice('rec-items-'.length)];
      if (loadRec) {
        state.query = '';
        var loadIdx = (streams[ROGUE.version] || []).indexOf(loadRec);
        if (loadIdx === -1) {
          loadFallback = 'items-' + loadRec.category;
        } else {
          state.page = Math.floor(loadIdx / pageSize) + 1;
        }
      }
    }

    /* The header is two rows at every width (issue #90) and so is the
     * bar's own wrapping (the toolbar wraps at 360px): re-measure both
     * (the search.js resize-listener pattern for --palette-top). */
    window.addEventListener('resize', function () {
      setBrowseTop();
    });

    renderAll();
    if (loadFallback) {
      var fb = document.getElementById(loadFallback);
      if (fb) fb.scrollIntoView();
    } else if (hash) {
      var hcat = hashCategory(hash);
      if (hcat && hash !== 'items-' + hcat) {
        var hsg = document.getElementById(hash);
        if (!hsg) {
          var hsec = document.getElementById('items-' + hcat);
          if (hsec) hsec.scrollIntoView();
        }
      }
    }

    /* Version changes re-render (the stream re-scopes — the EX-only
     * records drop out / come back, badges flip, diff notes follow the
     * active build); the query is kept (restored to the fresh input
     * by bindAll) and the page clamps to the new stream's length. */
    ROGUE.onChange(renderAll);
  });
})();
