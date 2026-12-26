/*
 * pages/items.js: the item reference (issue #172) from the non-lazy
 * data/items.json (already in ./data/bundle.js: the page loads no extra
 * chunk).
 *
 * IA (the REWORK PLAN v3 binding contract: a paged sticky browse bar in
 * the pokedex .dex-browse house pattern, replacing the old flat
 * strip-then-search-then-all-cards list that grew to ~146k px):
 *
 *   1. the sticky .items-browse bar (right under the h1): the
 *      .items-toolbar (the #items-search input + the #items-pager:
 *      Prev / "page X of Y" / Next) + the live p#items-result count line
 *      (role="status"). The bar pins under the site header (the measured
 *      --items-browse-top, setBrowseTop below) so the search is ALWAYS
 *      in view: the PO's "where is the search?" fix.
 *   2. the intro prose block (#intro: its own DOM id, the search
 *      palette's PROSE_TARGETS items entry deep-links every prose
 *      block) + the one-line cross-link to the mechanics page
 *      (charms/curses are excluded by scope: the mechanics page owns
 *      them);
 *   3. the shared .section-nav strip: issue #184 turned it into the
 *      page's real FILTER bar: sectionNav's ACTION-chip variant (a
 *      leading count-less "All" reset: the SHORT label is what keeps
 *      the eleven chips on ONE row, and only from ≥1111px up; stripItems
 *      carries the measured widths: then one button.chip[data-target]
 *      per PRESENT category carrying live SCOPED-stream counts). The page
 *      owns the click, the aria-pressed sync and the URL. It pins under
 *      the bar (the measured --items-scroll-clear);
 *   4. one section per PRESENT category (id="items-<category>",
 *      CATEGORY_ORDER: BERRIES LEADS: the issue dedicates a section to
 *      berries and demands the Rogue Hub mechanics be properly
 *      documented), each: the category's prose block(s) (own ids) and:
 *      in the data's SUBGROUP FIRST-APPEARANCE ORDER: one
 *      .item-subgroup (id="items-<category>-<subgroup>",
 *      data-subgroup, its own h2 head + live count) holding a grid of
 *      the subgroup's PAGE SLICE. The berries section keeps its
 *      .item-mech hub-mechanics row + the berry-field prose BEFORE the
 *      subgroups and the .item-potions Potion Cauldron unit + the
 *      berry-treats prose AFTER; pokeblocks keeps its blender prose
 *      before and its anatomy prose after.
 *
 * State model (deterministic, test-pinned): state = { query, page,
 * category } (the version is the global ROGUE.version; `category` is the
 * strip's filter: the string 'all' or one category id, issue #184).
 * The SCOPED stream is the version-scoped records in (category order →
 * data order) filtered by a case-insensitive substring q over each
 * record's haystack: the shared ROGUE.itemsSearchText
 * (search-index.js, loaded before this page): the SAME field union the
 * site-wide palette indexes for items, so the on-page filter, the
 * palette and the card's data-search attribute match exactly the same
 * records. The category filter then NARROWS that scoped stream into the
 * PAGED stream (a category narrows the version stream, it never
 * replaces it), paged at data/site.json items.pageSize (24): page 1 is
 * the paged stream's first pageSize records (the berries lead unscoped,
 * the pressed category's first records under a scope), so a page spans
 * one or more sections. A section holding records in the SCOPED stream
 * but none on this page renders NOTHING at all: an empty hidden
 * #items-<category> shell whose id survives for the deep links
 * (issue #184: the old slice-empty .item-empty copy printed its own
 * heading's number and nine of the ten sections printed it on the
 * default view). Only a STREAM-empty section renders a .item-empty
 * ("No <Label> match."). The strip's counts and the section heads read
 * the SCOPED stream, so a scope can never zero the strip. Transitions:
 * a query change → page 1 (the scope survives); a chip press or a
 * #items-<category> hash → that scope + page 1; a version toggle →
 * keep the query AND the scope, clamp the page; a record deep link/hash
 * → clear the query AND the scope, page = the page containing the
 * target. #items-result always counts the FULL paged stream (never the
 * visible slice): "N items" / "N items match "q"" / "No items match
 * "q"." (curly quotes, house style). Section/subgroup heads + strip
 * chips carry SCOPED-stream counts.
 *
 * Deep links: #rec-items-<id>: on load the page containing the record
 * is rendered SYNCHRONOUSLY (before the browser's native anchor scroll)
 * so the scroll lands; in-session hashchange re-pages (clearing the
 * query AND the category scope) and el.scrollIntoView()s with NO
 * behavior arg (the motion is CSS-gated per the 120ms/reduced-motion
 * contract) when the card is absent; a record the active version
 * excludes falls back to its category section (documented + tested).
 * #items-<category> IS the category scope (issue #184: applied BEFORE
 * the first render, so a shared or reloaded link lands on that
 * category's page 1 instead of a section with no cards in it); a
 * #items-<category>-<subgroup> hash takes its category's scope, then
 * scrolls natively when the block is on the scoped page, else falls
 * back to its section.
 * ROGUE.itemsNavigate(id) (for the site-wide palette, T5) re-pages +
 * scrolls and returns handled-or-not (a record id the items data does
 * not know at all is not handled).
 *
 * Sticky geometry: setBrowseTop() (the pokedex L2736 pattern: measure,
 * never hardcode, re-run on load + every render + resize) publishes
 * --items-browse-top (the header's height: the bar's stick point),
 * --items-scroll-clear (header + the bar's rendered offsetHeight + 16px
 *: the strip's stick point) and --items-section-clear (header + bar +
 * the strip's rendered offsetHeight + 16px: the scroll-margin-top the
 * sections/subgroups/#rec-items-<id> cards use, the pokedex
 * --dex-section-clear pattern) on <main>; the bar's height varies with
 * the viewport (the toolbar wraps at 360px), so it is measured, never
 * fixed in CSS.
 *
 * Cards: the house .card: name + version badge (ROGUE.badge), the mono
 * price (¥N, only when > 0), the one-line effect; berry cards add the
 * version-scoped treat chip (ROGUE.effective: the EX stat-treat
 * berries overlay a Vanilla Friendship treat), the five-taste chip
 * strip (the 0–40 values) and the mono yield/stage/firmness line; EVERY interaction renders as a
 * compact, visibly-flagged callout (the "not obvious" block: the point
 * of the page): the `with` name + its `kind` as neutral chips (no
 * polarity glyph: the data carries none, and a wrong +/−/≈ would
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
 * carries), so the on-page filter, the palette and the displayed card
 * text can never drift apart.
 *
 * Version semantics: ROGUE.filter scopes the stream (EX-only records
 * vanish under Vanilla and back: badges flip, diff notes follow the
 * active build); ROGUE.onChange re-renders the whole page and the
 * filter query survives (the page is clamped to the new stream's
 * length).
 */
(function () {
  'use strict';

  /* The render order (see the header comment): a PAGE LITERAL, not read
   * from the data: the page's fixed ten-category vocabulary, in the order
   * the data happens to list it today (berries first, then pokeblocks;
   * CATEGORY_LABELS below supplies the display labels). It is BOTH the
   * section/strip order and the stream's category order. KNOWN
   * FRAGILITY (documented here, deliberately not fixed: it is not
   * #184's bug): a category added to data/items.json without also being
   * added to this array never enters `streams` below, so its records are
   * silently dropped from every stream and no chip or section renders
   * them. */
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

  /* The five taste axes (every berry record's `flavor` key set:
   * include/constants/berry.h FLAVOR_SPICY–FLAVOR_SOUR, cited by the
   * pokeblock-anatomy prose block). */
  var FLAVORS = ['spicy', 'dry', 'sweet', 'bitter', 'sour'];

  /* The berry growth stages: the true 5-step sequence the berry-field
   * prose block documents ("climbs Planted → Sprouted → Taller →
   * Flowering → Berries"). The prose is the wording's source; the
   * step-strip contract (DESIGN.md §6) needs the ordered array, which
   * the text-only prose cannot carry, so it is the page's structural
   * literal (the house precedent for page-owned structure: the
   * mechanics section list, the gameplay example board). */
  var GROWTH_STAGES = ['Planted', 'Sprouted', 'Taller', 'Flowering', 'Berries'];

  /* The field's per-harvest pickup ladder (berry-field prose:
   * Rogue_ModifyItemPickupAmount: 3 per harvest, rising to 5/7/9 with
   * the Berry Yield+ / ++ / +++ upgrades). */
  var PICKUP_LADDER = [3, 5, 7, 9];

  /* The in-game firmness ladder (include/constants/berry.h
   * BERRY_FIRMNESS_*: cited by the pokeblock-anatomy prose block);
   * any value the data carries outside the ladder (e.g. the Enigma
   * E-Reader's "None") trails it. */
  var FIRMNESS_LADDER = ['Very Soft', 'Soft', 'Hard', 'Very Hard', 'Super Hard'];

  /* The Potion Cauldron's costs (berry-potions prose: Potion 2 /
   * Super 5 / Hyper 20 / Max 40 Oran: the Oran trees fruit from run
   * start, the cauldron's currency is berries, not money). */
  var POTION_COSTS = [
    { name: 'Potion', cost: 2 },
    { name: 'Super Potion', cost: 5 },
    { name: 'Hyper Potion', cost: 20 },
    { name: 'Max Potion', cost: 40 }
  ];

  /* The record fields a per-version `differences` side may override on
   * this page (the quests page's DIFF_KEYS pattern, scoped to what the
   * items data overlays): the four EX stat-treat berries (Liechi,
   * Ganlon, Petaya, Apicot) carry a structured `differences.vanilla`
   * { treat: "Friendship" } overlay, because BerryItemToTreatBuff maps
   * them to stat buffs only under #ifdef ROGUE_EXPANSION and in
   * Vanilla they fall through to BERRY_BUFF_FRIEND
   * (src/rogue_script.c). The top-level `treat` stays the EX baseline
   * (ADR-0004) and every treat render goes through ROGUE.effective(r,
   * DIFF_KEYS), so the cards and the Treats cell never show an
   * EX-only stat for the four in Vanilla. */
  var DIFF_KEYS = ['treat'];

  /** The other build's differing structured fields as one "Label: value"
   *  note line: the quests page's diffText shape, scoped to the fields
   *  the items overlays may carry. ROGUE.diffNote's default text is the
   *  OTHER side's string note, which a structured side has none of, so
   *  the card passes this formatted line instead (the quests precedent). */
  function diffText(side) {
    var out = [];
    if (typeof side.treat === 'string' && side.treat) out.push('Treat: ' + side.treat);
    return out.join(' \u00B7 ');
  }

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

    /* The page size (the site config: the single source the pager
     * renders from; the fallback only guards a malformed site.json). */
    var pageSize = (site.items && site.items.pageSize > 0 ? site.items.pageSize : 24);

    /* The state model (see the header): query + page + category: the
     * version is the global ROGUE.version. `category` is the strip's
     * filter (issue #184): the string 'all' or one CATEGORY_ORDER id:
     * 'all' and never null so the chip's data-target and state.category
     * are the SAME string (the pressed sync is then one equality, the
     * pokedex region-chip shape), and 'all' can never collide with a
     * category id (the fixed ten-category vocabulary has none). */
    var state = { query: '', page: 1, category: 'all' };

    /* record id → record (version-INDEPENDENT: the deep-link
     * fallbacks need a record even when the active version excludes
     * it). */
    var byId = {};
    records.forEach(function (r) {
      if (r && typeof r.id === 'string' && r.id) byId[r.id] = r;
    });

    /* The precomputed haystack per record (one pass at load: the
     * filter must not re-join 672 strings per keystroke). The shared
     * ROGUE.itemsSearchText (search-index.js) is the single source: the
     * exact string the site-wide palette indexes for items AND the
     * string emitted into each card's data-search below. */
    var hayById = {};
    records.forEach(function (r) {
      if (r && typeof r.id === 'string' && r.id) hayById[r.id] = ROGUE.itemsSearchText(r);
    });

    /* The version-scoped STREAMS: records in (CATEGORY_ORDER → data
     * order). The stream is the paging unit: page 1 is its first
     * pageSize records, so a page spans one or more sections. */
    var streams = {};
    ['vanilla', 'ex'].forEach(function (v) {
      var byCat = {};
      records.forEach(function (r) {
        if (!r || typeof r.id !== 'string' || !r.id || !Array.isArray(r.versions)) return;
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

    /** The SCOPED stream: the version-scoped records (the version scope
     *  is applied HERE and is never bypassed), case-insensitive substring
     *  q over the haystack (the contract's shared-haystack filter). The
     *  strip's counts and the section heads read THIS stream, never the
     *  category-scoped one: count[cat] over (all ∩ query) is identical to
     *  count[cat] over (cat ∩ query), so the visible head and its chip
     *  always agree: one code path, no divergence, and a scope can never
     *  zero the strip (it would stop being an index). */
    function scopedStream() {
      var base = streams[ROGUE.version] || [];
      var q = String(state.query).trim().toLowerCase();
      if (!q) return base;
      return base.filter(function (r) {
        return hayById[r.id].indexOf(q) !== -1;
      });
    }

    /** The active stream: the PAGING unit: the scoped stream narrowed by
     *  state.category (issue #184: the strip's chips are category
     *  FILTERS, so a category narrows the version stream, it never
     *  replaces it, and "page 1" is page 1 of the whole list when no chip
     *  is pressed and page 1 of that category when one is). */
    function currentStream() {
      var base = scopedStream();
      if (state.category === 'all') return base;
      return base.filter(function (r) {
        return r.category === state.category;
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

    /** The #items-result copy: N = the FULL filtered-stream total,
     *  never the visible slice (the contract's exact strings; the
     *  curly quotes are the house style: pokedex's empty states). */
    /* RAW copy: the live-typing path assigns it via textContent (where
     * escaping would display literal &lt; etc.), so callers that build
     * innerHTML markup (browseBarHtml) must escape it themselves. */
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
     *  the live result line: one container, mirroring .dex-browse. */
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
        ROGUE.esc(resultCopy(stream)) +
        '</p>' +
        '</div>'
      );
    }

    /** The strip's chip list (issue #184: the chips are category
     *  FILTERS, so they take sectionNav's ACTION-chip variant: a leading
     *  "All" reset carrying NO count, then one chip per category PRESENT
     *  under the active version (the set is version-scoped, never
     *  query-scoped, so a query wiping a category keeps its chip at count
     *  0) with the SCOPED stream's counts. Each chip's `target` is the
     *  state.category vocabulary ('all' or a category id): what the
     *  pressed sync compares, and the page owns the click and the URL
     *  (bindStrip / applyCategory / syncHash).
     *
     *  The reset's label is the SHORT one on purpose, and the margin is
     *  MEASURED thin: the eleven chips need 1062.91px (the reset chip
     *  alone 43.69px) against a container of --container (1120px) minus
     *  2 × --gutter (24px) = 1072px: a width this page reaches only at
     *  ≥1120px (1062px at 1110, 1052 at 1100, 1032 at 1080), i.e. 9.09px
     *  of headroom. "All items" would need 1106.25px (+43.34px) and
     *  "All regions" 1120.70px, so either wraps the strip to two rows at
     *  EVERY desktop width measured (1440/1280/1120/1111).
     *
     *  ONE ROW THEREFORE HOLDS ONLY AT ≥1111px (container 1063.00 ≥
     *  1062.91). Below it the strip is two rows (83px), and three rows
     *  in 561–601px (116px: the ≤560px single-line nowrap rule does not
     *  apply yet). The PRE-PR strip's ten chips need 1013.22px and held
     *  one row down to 1062px, so 1062–1110px IS A REGRESSION THIS PR
     *  INTRODUCES (one row → two, 49px → 83px, --items-section-clear
     *  286px → 320px), and 561–601px goes two → three rows (320px →
     *  353px); 1024/768/620 were already two rows on both builds. All of
     *  it measured against a pristine `git archive HEAD` build. No
     *  flex-wrap / overflow-x fix here (out of scope: a disclosed
     *  follow-up), and it is NOT occlusion: setBrowseTop MEASURES
     *  strip.offsetHeight, so the clearance tracks the row count
     *  (--items-scroll-clear 237px + 49/83/116px = the 286/320/353px
     *  measured), i.e. the section's scroll-margin-top EQUALS the pinned
     *  strip's bottom edge (nothing is clipped), and scrollWidth −
     *  clientWidth is 0 at every width measured. The cost is
     *  pinned-chrome height, nothing else.
     *
     *  "All" is also the house precedent: .dex-filter__btn[data-region=
     *  "all"] (pokedex.js:1244) reads "All", not "All regions", but it
     *  IS new user-facing copy ON THIS PAGE: the pre-PR strip was ten
     *  category chips and no reset at all, so "the short label adds no
     *  new wording" is true site-wide and false here. */
    function stripItems(stream) {
      var counts = {};
      stream.forEach(function (r) {
        counts[r.category] = (counts[r.category] || 0) + 1;
      });
      var present = {};
      (streams[ROGUE.version] || []).forEach(function (r) {
        present[r.category] = true;
      });
      var items = [{ id: 'items-all', label: 'All', target: 'all' }];
      CATEGORY_ORDER.forEach(function (cat) {
        if (present[cat]) items.push({ id: 'items-' + cat, label: CATEGORY_LABELS[cat] || cat, count: counts[cat] || 0, target: cat });
      });
      return items;
    }

    /** The subgroups of a category in the DATA's first-appearance
     *  order (the version stream preserves the data order within a
     *  category): grouped by the field only, no hardcoded
     *  vocabulary. */
    function subgroupOrder(cat) {
      var order = [];
      (streams[ROGUE.version] || []).forEach(function (r) {
        if (r.category === cat && order.indexOf(r.subgroup) === -1) order.push(r.subgroup);
      });
      return order;
    }

    /** A subgroup id's display label (kebab-case → Title Case: the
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
     *  PROSE_TARGETS items entry deep-links these: the `self: true`
     *  contract): heading + text + the cited source line. */
    function proseBlockHtml(p) {
      if (!p) return '';
      var html = '<div class="item-prose" id="' + ROGUE.esc(p.id) + '">';
      html += '<h3 class="item-prose__heading">' + ROGUE.esc(p.heading) + '</h3>';
      html += ROGUE.paragraphs(p.text);
      if (p.source) html += '<p class="item-prose__source">' + ROGUE.citeHtml(p.source) + '</p>';
      return html + '</div>';
    }

    /** One interaction callout: the visibly-flagged "not obvious"
     *  block: the `with` name + its `kind` as neutral chips (no
     *  polarity glyph: the data carries none), the one-line effect,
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
     *  value). Chips wrap (.chip-row): the 360px-safe choice. */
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
     *  interaction callouts (rendered before the diff/source notes:
     *  the "not obvious" is the point); the "differs in …" note; the
     *  cited source. The card's id is the per-record deep link
     *  (ROGUE.recId: issue #45) and data-search is the filter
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
      /* the treat chip is the VERSION-SCOPED treat (ROGUE.effective,
       * DIFF_KEYS): the four EX stat-treat berries overlay
       * differences.vanilla { treat: "Friendship" }, so Vanilla shows
       * the build's own treat (the stat mapping is EX-only). */
      var eff = ROGUE.effective(r, DIFF_KEYS);
      if (r.category === 'berries') {
        if (eff.treat) html += '<div class="chip-row item-card__treatrow">' + ROGUE.chip('Treat · ' + eff.treat) + '</div>';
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
      /* a structured other-side carries no string note for diffNote's
       * default: format it into one (the quests page's diffText
       * precedent); a string other-side (or none) takes the default. */
      var diff = r.differences && typeof r.differences === 'object' ? r.differences : null;
      var otherSide = diff ? diff[ROGUE.version === 'vanilla' ? 'ex' : 'vanilla'] : null;
      html +=
        otherSide && typeof otherSide === 'object'
          ? ROGUE.diffNote(r, diffText(otherSide))
          : ROGUE.diffNote(r);
      if (r.source) html += '<p class="card__source">' + ROGUE.citeHtml(r.source) + '</p>';
      return html + '</article>';
    }

    /** The version-scoped berries (the .item-mech row's derivation
     *  surface: the hub mechanics document the build's berries,
     *  query-independent). */
    function berriesForVersion() {
      return (streams[ROGUE.version] || []).filter(function (r) {
        return r.category === 'berries';
      });
    }

    /** The berry hub-mechanics row (issue #172's "not a prose wall"):
     *  five compact .card cells: growth (the step-strip contract: a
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
          ? 'one step per stage duration: ' + stageMin + '\u2013' + stageMax + ' min across the ' + berries.length + ' berries'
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

      /* the chip set is the VERSION-SCOPED treat union (ROGUE.effective,
       * DIFF_KEYS): every chip is backed by a berry that actually
       * carries it in the active build (the four EX stat-treat berries
       * are Friendship treats in Vanilla). */
      var treatSeen = {};
      berries.forEach(function (b) {
        var treat = ROGUE.effective(b, DIFF_KEYS).treat;
        if (treat) treatSeen[treat] = true;
      });
      var treats = Object.keys(treatSeen);

      return (
        '<div class="grid item-mech">' +
        cell('Growth', ROGUE.stepStrip(GROWTH_STAGES, 'Berry growth stages'), stageNote) +
        cell('Harvest', chips(PICKUP_LADDER), yieldNote) +
        cell('Firmness', chips(firmness),
          'a label, not a lever: the Berry Tag screen prints it, while the blender\u2019s feel axis runs on smoothness, a per-berry number the game never shows. In the hub your block is the berry\u2019s mapped type, so this stays reference data') +
        cell('Tastes', chips(FLAVORS.map(function (f) {
          return f.charAt(0).toUpperCase() + f.slice(1);
        })), '0\u201340 per taste on every berry card: the blender sums the five into the block\u2019s flavour. In the hub the in-run effect comes from the berry\u2019s mapped block type, not its tastes') +
        cell('Treats', chips(treats), 'hand a berry to the hub Bakery and it picks the treat\u2019s stat: Cupcake = 3 berries + ¥500 for +1, Pie = 15 berries + ¥2,500 for +5. The Treat chip on each card names the stat; the Bakery prose below maps every berry') +
        '</div>'
      );
    }

    /** The "Potions" resolution: the Berry Fields' Potion Cauldron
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
     *  its h2 head (label + the live STREAM count: the [data-count]
     *  key is the section-scoped id) and a grid of the subgroup's PAGE
     *  SLICE. Only subgroups with a card on the current page render:
     *  a slice-empty section renders nothing at all (an empty hidden
     *  shell: see sectionRender). */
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
          ROGUE.esc(subgroupLabel(sg)) +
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

    /** ONE section's render, decided ONCE per category per render:
     *  `hidden` (the empty-shell flag) and `inner` (the section's head +
     *  body: empty when hidden). Folding the pair together is what keeps
     *  `renderAll` and `update` from ever disagreeing about a section's
     *  state: both read the SAME object instead of each re-deriving the
     *  predicate, and it settles the slice/stream membership in one pass
     *  each rather than two.
     *
     *  `hidden`: the section holds records in the SCOPED stream but NONE
     *  on this page (issue #184: the slice-empty dead end is DELETED: it
     *  contradicted its own heading by printing the same number, and nine
     *  of the ten sections printed it on the default view). The
     *  #items-<category> id SURVIVES (the palette's section fallback and
     *  this page's own fallbacks read it by id, and the DOM's ten-section
     *  count is unchanged); `hidden` already takes the shell out of the
     *  a11y tree and the tab order, so it carries NO aria-hidden. A
     *  section with NOTHING in the stream is NOT hidden: it renders the
     *  .item-empty stream-empty state.
     *
     *  `inner`: head count = the category's SCOPED-stream count; the body,
     *  when the page slice is non-empty, is the category's prose (own ids)
     *  around the subgroup blocks: berries: the .item-mech row +
     *  berry-field BEFORE, the .item-potions unit + berry-treats AFTER;
     *  pokeblocks: the blender prose BEFORE, the anatomy prose AFTER. A
     *  stream-empty section renders "No <Label> match." */
    function sectionRender(cat, stream, slice) {
      var label = CATEGORY_LABELS[cat] || cat;
      var catStream = stream.filter(function (r) {
        return r.category === cat;
      });
      var catSlice = slice.filter(function (r) {
        return r.category === cat;
      });
      if (!catSlice.length && catStream.length) return { hidden: true, inner: '' };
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
      } else {
        body = '<p class="item-empty">No ' + ROGUE.esc(label) + ' match.</p>';
      }
      return {
        hidden: false,
        inner:
          '<div class="section__head"><h2>' +
          ROGUE.esc(label) +
          ' <span class="item-section__count" data-count="items-' +
          ROGUE.esc(cat) +
          '">' +
          catStream.length +
          '</span></h2></div>' +
          '<div class="section__body">' +
          body +
          '</div>',
      };
    }

    /** The section shell: the id survives in every state (see
     *  sectionRender); the hidden ATTRIBUTE is what marks a slice-empty
     *  one. */
    function sectionHtml(cat, stream, slice) {
      var s = sectionRender(cat, stream, slice);
      return (
        '<section class="section item-section" id="items-' +
        ROGUE.esc(cat) +
        '" data-category="' +
        ROGUE.esc(cat) +
        '"' +
        (s.hidden ? ' hidden' : '') +
        '>' +
        s.inner +
        '</section>'
      );
    }

    /** The intro block (#intro: its own DOM id) + the one-line
     *  cross-link: charms/curses are excluded by scope: the
     *  mechanics page owns them. */
    function introHtml() {
      var p = proseById('intro');
      var html = '<section class="section" id="intro">';
      html += '<div class="section__head"><h2>' + (p ? ROGUE.esc(p.heading) : 'Reading this page') + '</h2></div>';
      html += '<div class="section__body">';
      if (p) html += ROGUE.paragraphs(p.text);
      html +=
        '<p class="item-xlink">Charms &amp; Curses are documented on the <a href="' + ROGUE.esc(ROGUE.pageHref('mechanics')) + '">' +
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
      /* two streams, one scope: `scope` feeds the strip's counts, the
       * section heads and the hidden shells; `stream` (scope ∩ category)
       * is what gets paged, sliced and counted in the result line. */
      var scope = scopedStream();
      var stream = currentStream();
      var pages = pagesOf(stream);
      clampPage(pages);
      var slice = pageSlice(stream);
      var html = '<h1>' + ROGUE.esc((site.pages && site.pages.items && site.pages.items.title) || 'Items') + '</h1>';
      html += browseBarHtml(stream, pages);
      html += introHtml();
      /* The section strip (issue #98): the "All" reset + one ACTION chip
       * per PRESENT category (issue #184: the chips are category
       * filters), live SCOPED-stream counts. It pins under the sticky bar
       * (the measured --items-scroll-clear). */
      html += ROGUE.sectionNav(stripItems(scope), 'Item categories');
      CATEGORY_ORDER.forEach(function (cat) {
        html += sectionHtml(cat, scope, slice);
      });
      main.innerHTML = html;
      /* measure the sticky offsets BEFORE anything scrolls (a
       * load-time deep link's native anchor scroll must see the
       * measured clearances). */
      setBrowseTop();
      bindAll();
      /* the chips' pressed state, in the SAME synchronous task as the
       * markup above: the pressed chip can never flash unpressed. */
      syncStrip();
    }

    /** The partial refresh (query change / page change): the stream
     *  re-filters or re-slices, the sections + strip counts + result
     *  line + pager follow: the bar (and its focused input) is
     *  untouched, so a keystroke never loses focus. */
    function update() {
      var scope = scopedStream();
      var stream = currentStream();
      var pages = pagesOf(stream);
      clampPage(pages);
      var slice = pageSlice(stream);
      CATEGORY_ORDER.forEach(function (cat) {
        var el = document.getElementById('items-' + cat);
        if (!el) return;
        /* the shell's hidden state and its inner follow the SAME decision
         * (a section that loses its last card on this page becomes an empty
         * shell: the id survives, the head does not render). */
        var s = sectionRender(cat, scope, slice);
        el.innerHTML = s.inner;
        el.hidden = s.hidden;
      });
      /* the strip chip counts + the section head counts share the
       * [data-count="items-<cat>"] key: one pass over the SCOPED stream
       * keeps both in step (a category scope must not zero the strip). */
      var counts = {};
      scope.forEach(function (r) {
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
      syncStrip();
    }

    /** The pager's re-bound buttons (pagerInner swaps them on every
     *  refresh: the house bindBrowse pattern). */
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

    /** The strip chips' pressed state follows state.category. sectionNav's
     *  action-chip variant emits no aria-pressed (render.js) and the other
     *  nine strip pages keep anchors, so the page OWNS it: the comparison
     *  is one equality because the chip's data-target and state.category
     *  are the same string (the pokedex updateBrowse region-chip sync's
     *  shape). Called at the end of renderAll (the same synchronous task
     *  as the markup → no flash) and at the end of update. */
    function syncStrip() {
      var strip = document.querySelector('.section-nav');
      if (!strip) return;
      strip.querySelectorAll('button.chip').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-target') === state.category));
      });
    }

    /** The strip's chips are FILTERS, so the page owns the click: ONE
     *  delegated listener on the strip (the strip's own markup is never
     *  swapped by update(), so focus and the pressed state survive a chip
     *  click; renderAll replaces the node, so it is re-bound per render).
     *  A click on the count span inside a chip resolves to its button. */
    function bindStrip() {
      var strip = document.querySelector('.section-nav');
      if (!strip) return;
      strip.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('button.chip[data-target]') : null;
        if (!btn || !strip.contains(btn)) return;
        applyCategory(btn.getAttribute('data-target'));
      });
    }

    /** Keep the URL's #items-<category> hash in step with state.category
     *  (issue #184: "All" is NO category hash, the page's own convention,
     *  so the scope is shareable and reload-stable without a new URL
     *  vocabulary). `force` selects WHO is asking, and only the record
     *  path is restricted:
     *  - the RECORD path (force omitted: navigateToRecord) writes nothing
     *    unless the current hash is already an items-hash, so a
     *    #rec-items-<id> hash is never rewritten (a same-page record jump
     *    must not rewrite the URL: PINNED by test/ui/items.test.mjs (n),
     *    which fails `actual: '' / expected: '#rec-items-<id>'` if this
     *    guard is deleted; the search suites do NOT pin it: measured: both
     *    stay green with the guard gone) and a stale #items-<cat> is
     *    stripped (pinned by test (p));
     *  - the FILTER path (force: applyCategory) writes UNCONDITIONALLY:
     *    an explicit chip press is the reader stating what they are
     *    looking at, so the URL must follow it even when they land on top
     *    of a #rec-items-<id> deep link. Leaving that hash in place would
     *    make the URL claim a record the view no longer shows and a reload
     *    would silently discard the pressed filter: the same defect class
     *    #184 was filed for, and a regression on the pre-PR strip, whose
     *    chips were <a href="#items-<category>"> so the hash always
     *    followed the view.
     *  A hash already in step is left alone either way. replaceState, never
     *  pushState: the scope is a VIEW state, not a navigation: the history
     *  stack is untouched and no hashchange re-enters applyCategory.
     *  try/catch because file:// contexts throw (version.js writeUrl's
     *  guard), and it runs AFTER the state change so a throw can never
     *  desync the view. */
    function syncHash(force) {
      var h = String(window.location.hash || '').replace(/^#/, '');
      var want = state.category === 'all' ? '' : 'items-' + state.category;
      if (h === want) return;
      if (!force && h && !/^items-/.test(h)) return;
      try {
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + (want ? '#' + want : ''));
      } catch (e) {
        // best effort: some contexts (file://) disallow history rewrites
      }
    }

    /** Apply a category scope: the single transition both a chip click
     *  and a #items-<category> hash land on: scope → page 1 → re-render
     *  (update carries the hidden shells, the counts and the pressed
     *  sync) → the URL in step → the section scrolled in below the pinned
     *  bar + strip ("All" instead returns the reader to the top).
     *  The page reset is a CONSEQUENCE of the scope, never a fix on its
     *  own (an unscoped page 1 is 24 berries). No `behavior` arg on any
     *  scroll: the motion is CSS-gated. The URL write is FORCED: a chip
     *  press always leaves the hash claiming this scope, including over a
     *  #rec-items-<id> deep link (syncHash's contract). */
    function applyCategory(cat) {
      state.category = cat;
      state.page = 1;
      update();
      syncHash(true);
      if (cat === 'all') {
        window.scrollTo(0, 0);
        return;
      }
      var sec = document.getElementById('items-' + cat);
      if (sec) sec.scrollIntoView();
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
      bindStrip();
    }

    /** The sticky geometry (the pokedex setBrowseTop pattern:
     *  measure, never hardcode): --items-browse-top = the header's
     *  rendered height (the bar's stick point); --items-scroll-clear =
     *  header + the bar's rendered offsetHeight + 16px (the strip's
     *  stick point, just under the bar); --items-section-clear =
     *  header + the bar + the strip's rendered offsetHeight + 16px
     *  (the scroll-margin-top the sections/subgroups/#rec-items-<id>
     *  cards use so hash-navigated targets land BELOW the sticky
     *  header AND the sticky bar AND the strip). The bar's height
     *  varies with the viewport (the toolbar wraps to two rows at
     *  360px), so it is measured here: re-run on load, every render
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

    /** ROGUE.itemsNavigate(id): the palette's same-page deep link
     *  (T5's search.js guards with typeof === 'function'): re-page to
     *  the record (query cleared, per the deep-link transition) +
     *  scroll, NO behavior arg (CSS-gated motion). A record the active
     *  version excludes falls back to its category section (still
     *  "handled": the anchor is an items page anchor); an id the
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
      /* the record path LEAVES the category scope: the deep link reads the
       * WHOLE stream (the palette's page-of-N pin stays byte-identical),
       * and the UNFORCED syncHash strips a stale #items-<cat> so the URL
       * can never claim a scope the view does not have: a #rec-items-<id>
       * hash is left exactly as the reader/palette put it there. */
      state.category = 'all';
      state.page = Math.floor(idx / pageSize) + 1;
      update();
      syncHash();
      var el = document.getElementById(ROGUE.recId('items', id));
      if (!el) return false;
      el.scrollIntoView();
      return true;
    }
    ROGUE.itemsNavigate = navigateToRecord;

    /* A #rec-items-<id> hash with the card ABSENT re-pages (the query
     * clears) and scrolls: the native anchor scroll already fired and
     * found nothing; a #items-<cat> hash IS the category scope (issue
     * #184: the same transition a chip click runs, so a shared or
     * reloaded link lands on the category's page 1 instead of a section
     * with no cards in it); a #items-<cat>-<subgroup> hash takes that
     * category's scope and then falls back to its section when the block
     * is not on the scoped page. The URL is written by the FILTER path
     * only (applyCategory → syncHash(true)): a hash that already carries
     * the scope is never rewritten. The RECORD path is the one exception:
     * its unforced syncHash strips a stale #items-<cat> and otherwise
     * leaves a #rec-items-<id> hash exactly as it is. */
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
      if (!cat) return;
      if (h === 'items-' + cat) {
        applyCategory(cat);
        return;
      }
      /* the subgroup hash: the scope follows its category, the URL keeps
       * the deeper anchor (the reader is standing on it) and the section
       * fallback stays. */
      state.category = cat;
      state.page = 1;
      update();
      if (!document.getElementById(h)) {
        var sec = document.getElementById('items-' + cat);
        if (sec) sec.scrollIntoView();
      }
    });

    /* A load-time #rec-items-<id> hash must have its page rendered
     * SYNCHRONOUSLY (before the browser's native anchor scroll): the
     * query clears, the category scope clears (a record deep link reads
     * the whole stream) and the page becomes the one containing the
     * record: a record the active version excludes keeps page 1 and
     * falls back to its category section after the first render. A
     * #items-<category> hash applies its scope BEFORE renderAll, so the
     * first paint is already that category's page 1 (reload- and
     * share-stable, no click needed). */
    var hash = String(window.location.hash || '').replace(/^#/, '');
    var loadFallback = null;
    if (hash.indexOf('rec-items-') === 0) {
      var loadRec = byId[hash.slice('rec-items-'.length)];
      if (loadRec) {
        state.query = '';
        state.category = 'all';
        var loadIdx = (streams[ROGUE.version] || []).indexOf(loadRec);
        if (loadIdx === -1) {
          loadFallback = 'items-' + loadRec.category;
        } else {
          state.page = Math.floor(loadIdx / pageSize) + 1;
        }
      }
    } else {
      var loadCat = hashCategory(hash);
      if (loadCat) state.category = loadCat;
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

    /* Version changes re-render (the stream re-scopes: the EX-only
     * records drop out / come back, badges flip, diff notes follow the
     * active build); the query is kept (restored to the fresh input
     * by bindAll) and the page clamps to the new stream's length. */
    ROGUE.onChange(renderAll);
  });
})();
