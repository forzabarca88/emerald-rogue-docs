/*
 * pages/pokedex.js: the full species dex from data/pokedex.json.
 *
 * The data file is a LAZY chunk (meta.lazy): dist/data/pokedex.js loads
 * only on this page, never into the bundle the other nine pages share
 * (the 1025 records are a multi-megabyte file). The page recreates the
 * in-game Pokedex (src/rogue_pokedex.c) as two views of one page:
 *
 *   1. the overview view (#dex-overview): GRID-FIRST (issue #86): the
 *      dex is the first thing on the page. The browse section leads
 *      with the .dex-browse bar: one container holding the toolbar
 *      (an on-page .search filter + a region filter whose selection
 *      survives version re-renders, derived like routes.js + the
 *      dex-variant <select> (issue #92): the active build's
 *      range-pokedex-variant options from settings.json with an "All
 *      variants" default, filtering by the records' dexVariants
 *      membership and resetting to "all" on a version change that no
 *      longer offers the selection + the issue-#100 sort and type
 *      selects: #dex-sort, one (asc|desc) pair per key (Dex #, BST,
 *      HP, Atk, Def, Sp. Atk, Sp. Def, Speed, Catch rate, Base EXP)
 *      with a stable decorate-sort-undecorate, and #dex-type, the
 *      active build's standard types from the top-level typeChart with
 *      an "All types" default). The listing's unit is the ENTRY
 *      (issue #174): every version-scoped record yields its base entry
 *      plus one entry per form the data flags `functional: true` (a
 *      stats/abilities/typing difference vs the record's top-level
 *      values: the extractor owns the rule, the page reads the flag
 *      and never re-derives it), so the EX default is 1296 entries
 *      while Vanilla's `forms: []` overlays keep it at 386 base
 *      entries (the invariant). The live
 *      #dex-count line ("<N> entries · page <x> of <y>") and the
 *      .dex-pager (prev / next buttons + "page X of Y") count them, with
 *      the pager
 *      BETWEEN the count and the grid, so paging never requires
 *      scrolling down. The bar sticks under the site header: the
 *      position: sticky rule in pages.css reads --dex-browse-top on
 *      <main> (the header's rendered offsetHeight measured on load +
 *      resize: the search.js setPaletteTop pattern). The shared
 *      .section-nav strip (issue #98: Grid + the prose blocks)
 *      sits between the bar and the grid, pinned under the bar via the
 *      measured --dex-scroll-clear (header + the bar's offsetHeight +
 *      16px), and the overview sections' scroll clearance reads
 *      --dex-section-clear (that value + the strip's offsetHeight,
 *      also setBrowseTop: the bar's height varies with the viewport,
 *      the region chips wrap at 360px, so it is measured, never
 *      hardcoded). The .dex-grid
 *      follows the strip: exactly site.json
 *      dex.pageSize (24: the site's tile page; the in-game Overview
 *      draws 28) .dex-tile
 *      <a> links per page: one per entry, each a lazy-loaded sprite
 *      (onerror → the placeholder tile showing the dex number in mono)
 *      + the active version's #NNN. The base entry is the base tile
 *      plus data-dex-entry="<key>"; a functional-form entry links the
 *      FORM'S OWN entry (#rec-pokedex-<entryKey>, the key being
 *      ROGUE.formKey(record.id, form.name): issue #179 / PR 7 D1: one
 *      string for the href, data-dex-entry, the article's id and
 *      state.selection, so clicking a form opens the form) plus the
 *      dex-tile--form modifier, the form's sprite (the base's for the
 *      no-art forms: the existing fallback) and the .dex-tile__form
 *      mono form-name label. Hovering or keyboard-focusing a tile opens
 *      the issue-#171 tooltip: ONE shared .dex-tip node (a sibling of
 *      #dex-grid) re-keyed per entry: the entry's own name + #NNN, its
 *      own type chips (ROGUE.typeChip: issue #173's colour-coded
 *      family; a form entry shows the FORM's typing/stats, never the
 *      base's) and the six stat rows + BST. The reveal is the house
 *      delegated-listener idiom (static markup + data-dex-entry + one
 *      listener set on the STABLE #dex-grid in bindTip: the grid
 *      element survives updateBrowse's innerHTML swap, so the set binds
 *      once per full render, never per tile) and the position is
 *      MEASURED (above the tile by default, flipped below when it would
 *      clip the viewport top, clamped into the viewport: the 8px edge
 *      margin keeps scrollWidth ≤ the viewport at 360px by
 *      construction); it is aria-hidden (the detail page is the
 *      accessible path) and supersedes the base tile's old native
 *      title (removed: native + custom must not double up; the
 *      aria-labels carry the names). The prose blocks (issue #84: each renders its
 *      short 1–2 sentence `text` plus its `list` facts as a
 *      scannable .dex-facts list: including the issue-#100 "Viability"
 *      block, whose fact list documents the metrics the analytics
 *      visualisations (PR 4b) will compute) sit BELOW the grid now:
 *      their ids stay intact, so the search palette's same-page Enter
 *      still scrolls to them. Any filter change (search, region,
 *      variant, type or sort) resets to page 1.
 *   2. the ENTRY detail view (#dex-species): rendered only while a
 *      selection exists; the .dex-species panel's root carries
 *      id = ROGUE.recId('pokedex', entry.key) (the issue-#45 anchor
 *      scheme over the ENTRY key: #rec-pokedex-<entryKey>, the record id
 *      for a base entry and ROGUE.formKey(record.id, form.name) for a
 *      form): the pixelated sprite, the name, the
 *      version badge, the #NNN chip, the colour-coded type chips (ROGUE.typeChip: the .chip--<type>
 *      family, issue #173), the category, the
 *      .dex-nav prev/next strip (issue #86: #rec-pokedex-<entryKey>
 *      hash links to the neighbours in the active version's ENTRY list,
 *      the same `entries` the grid pages, so the strip's neighbours ARE
 *      the grid's own neighbours (issue #179 / PR 7 D6); each link is a
 *      mono label (arrow + "Prev"/"Next" + #NNN, the trailing arrow on
 *      the next side) + the display-face name span: the 360px
 *      ellipsis point, full name in the link's title; the missing side
 *      at a list end renders as an empty slot), the detail's OWN
 *      .section-nav strip (reopened #98: "Pokedex requires excessive
 *      scrolling through Pokemon's moves to see their forms": every
 *      section must be one chip away without scrolling): one action
 *      chip (button.chip[data-target="dex-f-…"] via ROGUE.sectionNav's
 *      `target` item, NO anchors) per PRESENT section in body order:
 *      Base stats, Abilities, Evolutions (when the evo field renders),
 *      Forms (when the record has forms), Moves, Included in, Ride
 *      (when the record has ride), Notes (when the record has notes):
 *      built from the same computed values the body renders, so a chip
 *      never points at an absent field. The jump is bindDetailNav's
 *      ONE delegated click listener: getElementById(target).
 *      scrollIntoView() with NO behavior argument (the CSS-gated
 *      motion) and NO hash write (the detail's hash stays
 *      #rec-pokedex-<entryKey>). The strip is a child of the article (sticky
 *      across the whole detail, Mew's 292-row move list included),
 *      pinned under the site header (the base `top:
 *      var(--site-header-h)`: the --dex-scroll-clear override is
 *      scoped to #dex-overview .section-nav), and its measured
 *      clearance (header + the strip's offsetHeight + 16px:
 *      setBrowseTop) publishes --dex-detail-clear: the scroll-margin
 *      of each dex-f-* field (the .dex-species__field divs + the
 *      .dex-moves box: the dex-f-* ids are JS-only jump targets,
 *      never hash anchors). The deep-link target is the ARTICLE
 *      itself: pages.css gives it the measured header-only scroll
 *      margin (the old 112px rule sat inert on the wrapping
 *      <section>, where it could never apply: absorbed: the detail
 *      now opens with its sprite visible under the sticky header),
 *      the seven stat rows with value bars (width = value/255 capped, BST
 *      row last), the meta rows (catch rate / height / weight / gender
 *      / egg groups / base EXP), the Pokédex text, the abilities
 *      (issue #99: one .dex-ability block each: the display-face name +
 *      the in-game description from the top-level catalog, resolved per
 *      active version (catalog.vanilla under Vanilla); name-only when the
 *      build's catalog has no entry: the catalog details are visible
 *      but NOT indexed by the site search, the documented #99
 *      trade-off), the .dex-evo evolution line (issue #178: every branch
 *      row STATES its direction in a mono label, “→ Evolves into” /
 *      “← Evolves from”, because the in-game Pokédex shows only forward
 *      branches and a terminal species’ or form’s prev-only row used to
 *      read as an evolution source; the neighbors are hash links beside a
 *      BARE method caption (the row’s one arrow lives in the label), which
 *      keeps the #86 "easy to navigate" requirement; a target missing from
 *      the active build renders as a plain non-link cell), the structured forms
 *      section ABOVE the move groups (reopened #98: the owner had to
 *      scroll through up to 292 move rows to see their forms; issue
 *      #85: one .dex-form block per form: the form’s sprite
 *      (a .dex-form__sprite img: the form’s own <formEntryId>.png
 *      via its `sprite` field, the base record’s sprite as the
 *      fallback for the no-art forms, a bound onerror handler hides
 *      it if it is ever missing), the display-face name, the form’s
 *      type chips, its stat rows (the shared statRowsHtml in a
 *      .dex-stats box, BST row last), its abilities, its
 *      height/weight in the base meta’s mono treatment, its Pokédex
 *      text; a name-only custom form with no species entry is a
 *      plain sprite+name row), the three move groups (issue #99, one
 *      contract .table each. Move: name + the mono `Lv n` level tag
 *      (Level Up only; level 0 → `(Evo)`), the Type chip, the mono
 *      Pow / Acc / PP, the in-game effect; cells the active build's
 *      catalog lacks render "n/a"), the “Included in"
 *      dex-variant chips (a single "All N variants" chip for the
 *      dexVariants: "all" shorthand, N from the settings.json
 *      range-pokedex-variant record's optionsByVersion length), the
 *      ride chips, the notes list and the .card__source citation
 *      (ROGUE.citeHtml).
 *
 * Routing: a hash of #rec-pokedex-<entryKey> selects that ENTRY (the
 * overview hides, the detail shows and scrolls into view); any other
 * hash (including the empty one and #dex-overview itself) returns to
 * the overview. A deep link that arrives on load is honoured by the
 * first render (the hashchange listener covers later changes). The
 * detail's section strip never writes the hash (its chips are
 * buttons; the delegated jump is scroll-only): the contract above is
 * unbreakable by construction.
 *
 * Version semantics: the record's top-level fields are the EX variant;
 * `vanilla` holds ONLY the differing fields, so the active version's
 * value is read by the local dexVariant() resolver (ROGUE.effective
 * cannot be reused: it is pinned to the structured `differences`
 * object the other data files use, not this custom per-record overlay).
 * ROGUE.filter scopes the grid; an EX-only selection that cannot
 * resolve under Vanilla clears to the overview (and re-resolves, with
 * the detail back, if the toggle returns). The region selection, the
 * query, the variant and the sort survive re-renders, like
 * routes.js / quests.js (the variant and the issue-#100 type filter
 * reset to "all" when the new build's option list no longer carries
 * the selection: e.g. Fairy under Vanilla).
 *
 * The on-page search filters the same lowercased haystack the
 * site-wide palette indexes: ROGUE.pokedexSearchText(record)
 * (search-index.js, loaded before this page script; the union of name,
 * dex number, category, both variants' types, description, region, all
 * move names, forms, variant names, ride, notes: strings only, bare
 * stat numbers out). The palette's pokedex entry `text` and this
 * on-page filter are the SAME string (the issue-#50 on-page/palette
 * parity for the dex).
 *
 * The 3D species viewer (issue #79): the detail head's sprite sits in a
 * .dex-viewer box that doubles as the mount for the shared 3D foundation
 * (js/three-scene.js: the site's 3D system; the Pokedex species detail
 * is its first placement, see DESIGN.md §7). The vendored three.js
 * (./vendor/three.min.js, the third self-hosted asset family,
 * DESIGN.md §11) is deferred-injected ONCE: ROGUE3D.load(),
 * promise-memoized and the one place the vendored script is ever loaded
 *: the first time a species detail opens, never in any shell's static
 * markup, and the viewer is disposed on deselect, version re-render
 * and every re-init, so no loop or WebGL context accumulates under
 * repeated toggles/deep links (one context per page lifetime: the
 * foundation's shared renderer is deliberately kept across deselects).
 * The static <img> stays in the box as the no-WebGL / texture-failure
 * fallback (no layout shift either way).
 *
 * The issue-#100 analytics visualisations (PR 4b) and the issue-#179
 * type-matchup rework that replaced that PR's second chart: ES5
 * string-built, STATIC (no animation or transitions, trivially
 * reduced-motion-safe), the pointer work event-delegated (a couple of
 * listeners on the container, data-attributes read off the event target:
 * never one listener per element), tokens-only (DESIGN.md §6 documents
 * both):
 *   A. the stat radar (.dex-radar) under the detail's stat bars: a
 *      6-axis spider (hp/atk/def/spa/spd/spe, normalized to 255 like
 *      the bars), the selected species' polygon in --color-emerald
 *      (solid token fill + fill-opacity, no rgba), the compare
 *      species' polygon in --color-gold when the compare typeahead
 *      (issue #110: the .dex-radar__compare search input over the
 *      active version's dex, replacing the old full-dex native select)
 *      picks one; ONE delegated pointerover listener on the container reads
 *      data-axis off the 6 wide invisible hit sectors (pointer-events:
 *      all: hover AND touch tap at 360px) and writes the mono
 *      caption "<stat>: <value>[ vs <compare value>]" (values
 *      version-scoped through dexVariant()); the caption shows the
 *      last axis read (a tap must persist: no pointerleave clearing).
 *   B. the type matchup readout (.dex-match, issue #179): the answer to
 *      "what does this Pokémon hit for, and what hits it for?", ONE pair of
 *      value functions + ONE grouping/thesis renderer serving TWO surfaces:
 *      the per-species FIELD (#dex-f-matchups: the FIRST field of every
 *      detail, so the answer travels with the Pokémon instead of vanishing
 *      when one opens) and the overview LENS (#dex-typechart: the public
 *      anchor / deep link / overview-strip target, KEPT but moved up to sit
 *      right after the browse grid and before the prose blocks). The lens is
 *      the same readout with the subject set to one type, chosen from the
 *      active build's 18 aria-pressed button.chip chips (17 under Vanilla)
 *      instead of the deleted 1026-option species <select>; picking one swaps
 *      only the thesis + panes, so the button row (and its focus) survives.
 *      TWO rules, and each pane's note says which is which: the asymmetry
 *      is the feature's whole teaching value:
 *        - OFFENCE ("What it hits for") = BEST of its own types. A move
 *          carries ONE type, so the strongest own-type move decides and it
 *          tops out at ×2 (issue #150's law, unchanged).
 *        - DEFENCE ("What hits it") = PRODUCT over its DISTINCT types.
 *          Incoming damage genuinely multiplies, so a dual type reaches
 *          ×4 / ×0.25 / ×0. A mono type is NEVER squared: the product runs
 *          over distinct types, which makes a single-type read exactly the
 *          plain chart column.
 *      Every chart read goes through the two single-source gates
 *      activeTypeChart() + typeOptions() (EX 18 / Vanilla 17 standard types,
 *      Mystery/Stellar stripped), so a live toggle re-renders both surfaces.
 *      WHY THE GRID WENT: the section this replaced was a 324-cell inline-SVG
 *      heatmap whose multiplier lived in a four-step single-hue fill (1.15:1
 *      between two adjacent steps), with colour as the ONLY carrier, parked
 *      80–90% down the page where it disappeared the instant a species
 *      opened. Restyling the cells would have left the IA wrong, so the grid
 *      is DELETED outright: its geometry table, its axis abbreviations, its
 *      offensive-only coverage metric, the 1026-option species select and its
 *      whole CSS block (480px floor + scroll container included). The same
 *      pixels now carry words, the sanctioned .chip--<type> fills and a mono
 *      ×n beside every type: the NUMBER is the encoding and colour carries
 *      identity only, which is honest at 360px with no scroll container.
 */
(function () {
  'use strict';

  /** A #rec-pokedex-<entryKey> hash: the issue-#45 anchor scheme over the
   *  entry key (a record id, or ROGUE.formKey's <id>~<slug> for a form). */
  var REC_HASH = /^#rec-pokedex-(.+)$/;

  /** The seven stat rows in display order (the BST row is last). */
  var STAT_ROWS = [
    ['hp', 'HP'],
    ['atk', 'ATK'],
    ['def', 'DEF'],
    ['spa', 'SP.A'],
    ['spd', 'SP.D'],
    ['spe', 'SPE'],
    ['total', 'BST']
  ];

  window.ROGUE.ready(function () {
    var ROGUE = window.ROGUE;
    var data, site;
    try {
      data = ROGUE.data('pokedex');
      site = ROGUE.site();
    } catch (e) {
      window.console.error(e);
      return;
    }

    var records = Array.isArray(data.records) ? data.records : [];
    var byId = {};
    records.forEach(function (r) {
      if (r && r.id) byId[r.id] = r;
    });

    /* The top-level `catalog` (issue #99): the move & ability reference
     * behind the detail tables: the Expansion values keyed by display
     * name, `catalog.vanilla` the diff-only Vanilla overlay. A missing
     * entry renders name-only (abilities) or "n/a" cells (move tables),
     * never a fabricated stat or description. NOTE: the catalog details
     * are VISIBLE but not indexed by the site search (the issue-#99
     * trade-off: ROGUE.pokedexSearchText is unchanged; folding them
     * into the haystack is a flagged proposal for a later batch). */
    var catalog = data.catalog && typeof data.catalog === 'object' ? data.catalog : null;
    var catalogVanilla = catalog && catalog.vanilla && typeof catalog.vanilla === 'object' ? catalog.vanilla : null;

    /** The active build's move entry (type/power/accuracy/pp/effect). */
    function moveEntry(name) {
      if (!catalog) return null;
      if (ROGUE.version === 'vanilla' && catalogVanilla && catalogVanilla.moves && catalogVanilla.moves[name]) {
        return catalogVanilla.moves[name];
      }
      return catalog.moves && catalog.moves[name] ? catalog.moves[name] : null;
    }

    /** The active build's ability description (null when uncatalogued). */
    function abilityDesc(name) {
      if (!catalog) return null;
      if (ROGUE.version === 'vanilla' && catalogVanilla && catalogVanilla.abilities && typeof catalogVanilla.abilities[name] === 'string') {
        return catalogVanilla.abilities[name];
      }
      return catalog.abilities && typeof catalog.abilities[name] === 'string' ? catalog.abilities[name] : null;
    }

    /* The tile-page size: data/site.json dex.pageSize is the single
     * source (the site's 24-tile page: the in-game Overview draws 28);
     * 24 is only a fallback for a misconfigured site.json. */
    var pageSize = Number(site && site.dex ? site.dex.pageSize : NaN);
    if (!Number.isFinite(pageSize) || pageSize <= 0) pageSize = 24;

    /* Surviving state: the query, region and variant filters persist
     * across version re-renders (quests.js / routes.js pattern): the
     * variant is the one filter that also RESETS (to 'all') when the
     * new build's option list no longer offers the selection; the page
     * clamps itself when a version change shrinks the list; the
     * selection (a record id from the URL hash) persists so an
     * EX-only species that is hidden under Vanilla comes back with
     * the detail when the toggle returns. The issue-#100 controls
     * join the same state: `type` ("all" or a standard type from the
     * top-level typeChart: the same reset rule as the variant) and
     * `sort` (a "<key>-asc|desc" SORT_KEYS entry: version-independent,
     * so it never resets; "dexnum-asc" is the entry list's own order, so
     * the default sort reorders nothing). The issue-#179 overview lens keeps
     * its own subject in `tcType` (below). */
    var state = {
      query: '',
      region: 'all',
      variant: 'all',
      type: 'all',
      sort: 'dexnum-asc',
      /* ADR-0024 (≤820px filters disclosure): whether the #dex-filters
       * panel is open. Defaults to false and survives full renders and
       * updateBrowse() swaps (it lives on the page state, never reset
       * by a filter pick — no auto-collapse); only the Filters toggle
       * in bindToolbar() flips it. Above 820px the panel is
       * display: contents and the toggle is hidden, so the flag is
       * inert there. */
      filtersOpen: false,
      page: 1,
      selection: null,
      /* The issue-#100 visualisation selection (PR 4b): the radar's compare
       * species (a record id). It survives re-renders like the filters above
       * and resets when the active build no longer offers it (an EX-only
       * record under Vanilla): the variant/type-filter reset rule. */
      radarCompare: null,
      /* The issue-#179 overview lens's subject (a type name from
       * typeOptions(); '' = never picked). It is read ONLY through
       * activeLensType(), which falls back to typeOptions()[0] whenever the
       * stored type is absent from the active build, so no re-render can
       * leave the lens pointing at a type the chart lacks. The onChange
       * reset clears it for the same reason the radar compare clears: a
       * version toggle re-renders the whole view, and the lens opening on
       * the new build's first type is that view's own default. */
      tcType: ''
    };

    /* The lowercased on-page search haystack per record, precomputed
     * once via the SHARED ROGUE.pokedexSearchText (search-index.js):
     * the exact string the site-wide palette indexes for the pokedex
     * entries, so the on-page filter has the same coverage as the
     * palette (the issue-#50 parity). Version-independent: it unions
     * BOTH variants. */
    var searchText = {};
    /* the FOLDED (accent-stripped) copy of each haystack: the radar
     * compare typeahead (issue #110) matches accent-insensitively, the
     * site palette's rule (search-index.js folds NFD before its
     * substring test, so a query for "pokemon" finds "Pokémon"). */
    var searchFolded = {};
    records.forEach(function (r) {
      searchText[r.id] = ROGUE.pokedexSearchText(r);
      searchFolded[r.id] = foldAccents(searchText[r.id]);
    });

    /**
     * NFD-fold a string (strip combining marks) per code unit: the
     * SAME fold search-index.js applies to every index entry and query
     * before its substring test. Only the folded text is needed here
     * (never the index map), so the fold stays this simple.
     */
    function foldAccents(s) {
      var out = '';
      for (var i = 0; i < s.length; i++) {
        var d = s.charAt(i).normalize('NFD');
        for (var j = 0; j < d.length; j++) {
          var cu = d.charCodeAt(j);
          if (cu >= 0x0300 && cu <= 0x036f) continue; // combining mark
          out += d.charAt(j);
        }
      }
      return out;
    }

    /**
     * The active version's value for a record field: the record's
     * top-level (EX) field, or the vanilla overlay's when present.
     * The overlay holds only the differing fields (a field with no
     * vanilla counterpart is mirrored as an empty value in it, so a
     * per-version reader never falls through to the Expansion one:
     * see the reading-entries prose), which is why the `!== undefined`
     * test is the correct presence check.
     */
    function dexVariant(record, field) {
      var v = record.vanilla;
      if (ROGUE.version === 'vanilla' && v && typeof v === 'object' && v[field] !== undefined) {
        return v[field];
      }
      return record[field];
    }

    /**
     * The active version's value for one ENTRY's field (issue #179 / PR 7
     * D4): the FORM's own field when the entry is a functional form that
     * carries one, else the record's version-scoped value: i.e. `dexVariant`
     * with a form level in front of it. This is the THIRD level of the
     * resolver above (record → Vanilla overlay → EX top-level) and the ONLY
     * place that knows how a form inherits: a name-only form (one of the 21
     * rogue-only custom forms: the seven Minior cores and the fourteen
     * Alcremie creams, swirls and decorations: that carry no
     * `types`/`stats`/`abilities`) reads exactly the record's value,
     * so it renders like its base entry apart from its display name, and the
     * inheritance falls out of the data instead of being re-derived here.
     *
     * `buildEntries` fills `entry.types` / `entry.stats` / `entry.name`
     * through it and the detail reads the five fields it does not precompute
     * (`description`, `abilities`, `height`, `weight`, `evo`) through it.
     * There is deliberately NO second copy of this rule anywhere: a
     * per-call-site `f.types ? f.types : baseTypes` fallback is a fourth
     * mirror of it, and mirrors are how the four copies of the `functional`
     * rule drifted in the first place.
     *
     * A base entry carries `form === null`, so this is exactly
     * `dexVariant(record, field)`: which is what makes a BASE detail's
     * markup identical field for field to before the entry-keyed change.
     */
    function entryField(entry, field) {
      var f = entry && entry.form;
      if (f && f[field] !== undefined) return f[field];
      return dexVariant(entry.record, field);
    }

    /**
     * The species' sprite for the active version: Vanilla always uses
     * the vanilla-preferred <id>.png; EX uses <id>-ex.png when the
     * record's EX composite differs from the Vanilla one (spriteEx),
     * else <id>.png. EX-only species ship only <id>.png (the sprite
     * provenance prose block documents this).
     */
    /* A sprite file stem is a bare asset name, never a path: anything
     * outside [A-Za-z0-9_-] (notably `/`, `.` and `..`) is rejected so a
     * poisoned record id or form sprite can never steer the <img> at
     * another same-origin asset. */
    var SPRITE_STEM_RE = /^[A-Za-z0-9_-]+$/;

    function spriteSrc(record) {
      if (!record || typeof record.id !== 'string' || !SPRITE_STEM_RE.test(record.id)) return '';
      var file = record.id + (ROGUE.version === 'ex' && record.spriteEx ? '-ex' : '') + '.png';
      return './assets/pokemon/' + file;
    }

    /**
     * A structured form's sprite (issue #85): the form's own
     * <formEntryId>.png when the data carries `form.sprite` (the
     * extractor ships a dedicated file for every form that owns its
     * art: the bare field is the file name without .png, mirroring
     * how rec.sprite stores an id), else the BASE record's sprite:
     * the no-art forms (the base-identical palette-swap forms and the
     * rogue-only custom forms) fall back to it by design (the
     * sprites-provenance prose block documents the convention).
     */
    function formSpriteSrc(form, record) {
      if (form && typeof form.sprite === 'string' && SPRITE_STEM_RE.test(form.sprite)) {
        return './assets/pokemon/' + form.sprite + '.png';
      }
      return spriteSrc(record);
    }

    /* An <img> for a sprite src, or '' when the src is empty (an
     * invalid record id / form sprite): an empty src reloads the
     * page itself, so innerHTML sinks must omit the tag entirely
     * rather than emit <img src="">. Escaping stays here, so callers
     * pass the raw src. */
    function spriteImg(src, className, extraAttrs) {
      if (typeof src !== 'string' || !src) return '';
      return '<img class="' + className + '" src="' + ROGUE.esc(src) + '"' + (extraAttrs ? ' ' + extraAttrs : '') + '>';
    }

    /** Unique non-empty region values, in data order (routes.js pattern). */
    function uniqueRegions() {
      var out = [];
      records.forEach(function (r) {
        if (r && typeof r.region === 'string' && out.indexOf(r.region) === -1) out.push(r.region);
      });
      return out;
    }
    var regions = uniqueRegions();

    /**
     * The active build's dex-variant option list (issue #92): the
     * settings.json range-pokedex-variant record's optionsByVersion
     * array for the active build (7 Vanilla / 37 EX: the same list
     * the in-game Pokédex menu offers; the the-dex prose documents the
     * counts). [] when the record is absent, so the browse bar's
     * select degrades to "All variants" only and the detail's chip to
     * "All variants".
     */
    function variantOptions() {
      try {
        var settings = ROGUE.data('settings');
        var list = Array.isArray(settings.records) ? settings.records : [];
        for (var i = 0; i < list.length; i++) {
          var r = list[i];
          if (r && r.id === 'range-pokedex-variant' && r.optionsByVersion && Array.isArray(r.optionsByVersion[ROGUE.version])) {
            return r.optionsByVersion[ROGUE.version];
          }
        }
      } catch (e) {
        /* settings absent: no variant options */
      }
      return [];
    }

    /** The active version's dex-variant count (the "All N variants" chip). */
    function variantCount() {
      return variantOptions().length;
    }

    /**
     * Whether a record belongs to the selected dex variant (issue #92):
     * the record's `dexVariants`: read version-scoped through the
     * dexVariant() overlay resolver: is either the 'all' shorthand
     * (every variant of the active build) or an array of the game's
     * fully-qualified variant names, "<region> (<option>)" (the
     * range-pokedex-variant option name is the parenthesized part: the
     * same strings the extractor derives from the game's region +
     * variant display names), so membership is the option name as the
     * qualified name's tail.
     */
    function variantIncludes(record, option) {
      var dv = dexVariant(record, 'dexVariants');
      if (dv === 'all') return true;
      if (!Array.isArray(dv)) return false;
      var suffix = ' (' + option + ')';
      for (var i = 0; i < dv.length; i++) {
        var v = dv[i];
        if (typeof v === 'string' && v.length >= suffix.length && v.slice(v.length - suffix.length) === suffix) return true;
      }
      return false;
    }

    /* The issue-#100 sort keys: [SORT_KEYS id, display label]. The stat
     * keys (bst = stats.total, hp..spe) read the ENTRY's own stats
     * (issue #174: a form entry sorts on its form's stats, never the
     * base's); dexnum/catch/exp read the base record through
     * dexVariant(), so the Vanilla stats/catchRate/baseExp overlays are
     * what the sort compares under Vanilla. "dexnum-asc" is the entry
     * list's own order (records in national-dex order, each base entry
     * before its forms), so the default sort is the identity and
     * reorders nothing: measured against `main`'s build: page 1's 24
     * tiles keep their order and their `#NNN`/aria-label sequence. */
    var SORT_KEYS = [
      ['dexnum', 'Dex #'],
      ['bst', 'BST'],
      ['hp', 'HP'],
      ['atk', 'Atk'],
      ['def', 'Def'],
      ['spa', 'Sp. Atk'],
      ['spd', 'Sp. Def'],
      ['spe', 'Speed'],
      ['catch', 'Catch rate'],
      ['exp', 'Base EXP']
    ];

    /** A normalized "<key>-asc|desc" sort value (anything else → the default). */
    function normSort(v) {
      for (var i = 0; i < SORT_KEYS.length; i++) {
        var k = SORT_KEYS[i][0];
        if (v === k + '-asc' || v === k + '-desc') return v;
      }
      return 'dexnum-asc';
    }

    /** The version-scoped value of one sort key for one ENTRY (null →
     * sorts last): the stat keys read the entry's own stats (a form
     * entry carries its form's: issue #174), dexnum/catch/exp read the
     * base record (forms share them). */
    function sortValue(entry, key) {
      if (key === 'dexnum') return typeof entry.dexNum === 'number' ? entry.dexNum : null;
      if (key === 'catch') {
        var c = dexVariant(entry.record, 'catchRate');
        return typeof c === 'number' ? c : null;
      }
      if (key === 'exp') {
        var e = dexVariant(entry.record, 'baseExp');
        return typeof e === 'number' ? e : null;
      }
      var s = entry.stats;
      if (!s) return null;
      /* "bst" is the total stat (the record field is stats.total) */
      var f = key === 'bst' ? 'total' : key;
      return typeof s[f] === 'number' ? s[f] : null;
    }

    /**
     * A STABLE decorate-sort-undecorate of the (already filtered) list:
     * the original index breaks every tie (equal values keep their dex
     * order), and nulls sort last in either direction, so every
     * "key-dir" pair is deterministic.
     */
    function sortList(list) {
      var parts = String(state.sort).split('-');
      var key = 'dexnum';
      for (var i = 0; i < SORT_KEYS.length; i++) {
        if (SORT_KEYS[i][0] === parts[0]) key = SORT_KEYS[i][0];
      }
      var dir = parts[1] === 'desc' ? -1 : 1;
      var indexed = [];
      for (var j = 0; j < list.length; j++) indexed.push({ v: sortValue(list[j], key), i: j });
      indexed.sort(function (a, b) {
        if (a.v === null && b.v === null) return a.i - b.i;
        if (a.v === null) return 1;
        if (b.v === null) return -1;
        if (a.v !== b.v) return dir === 1 ? (a.v < b.v ? -1 : 1) : a.v > b.v ? -1 : 1;
        return a.i - b.i;
      });
      var out = [];
      for (var k = 0; k < indexed.length; k++) out.push(list[indexed[k].i]);
      return out;
    }

    /**
     * The ACTIVE build's typeChart object ({types, mult}): the
     * diff-only `typeChart.vanilla` overlay under Vanilla, else the
     * EX chart: null when the data lacks a usable chart. Every
     * chart read in this page goes through here (the filter options,
     * the readout's offence/defence maps via offenseValues /
     * defenseValues, the lens's type list), so the version scoping has
     * exactly one source.
     */
    function activeTypeChart() {
      var tc = data.typeChart;
      if (!tc || typeof tc !== 'object' || !Array.isArray(tc.types) || !Array.isArray(tc.mult)) return null;
      if (ROGUE.version === 'vanilla' && tc.vanilla && Array.isArray(tc.vanilla.types) && Array.isArray(tc.vanilla.mult)) {
        return tc.vanilla;
      }
      return tc;
    }

    /**
     * The active build's type-filter options (issue #100): the
     * top-level typeChart's type list for the active build (the
     * diff-only `typeChart.vanilla` overlay under Vanilla, else the
     * EX chart) minus the non-defenders (Mystery/Stellar: the
     * IS_STANDARD_TYPE rule; they are chart rows, never species types).
     * Falls back to the union of the species types actually in the dex
     * (version-scoped) when the chart is absent or malformed, so the
     * control degrades to "All types" + the real types, never to a
     * dead select.
     */
    function typeOptions() {
      var tc = activeTypeChart();
      var out = [];
      if (tc) {
        for (var i = 0; i < tc.types.length; i++) {
          var t = tc.types[i];
          if (typeof t === 'string' && t !== 'Mystery' && t !== 'Stellar' && out.indexOf(t) === -1) out.push(t);
        }
      }
      if (out.length === 0) {
        for (var j = 0; j < records.length; j++) {
          var ts = dexVariant(records[j], 'types');
          if (Array.isArray(ts)) {
            for (var k = 0; k < ts.length; k++) {
              var u = ts[k];
              if (typeof u === 'string' && out.indexOf(u) === -1) out.push(u);
            }
          }
        }
        out.sort();
      }
      return out;
    }

    /**
     * The issue-#179 overview lens's subject type: the THIRD single-source
     * gate, beside activeTypeChart() + typeOptions() above: the stored
     * selection when the active build offers it, else the first standard
     * type. That fallback is what makes the lens total: a version toggle to
     * a build lacking the selection (Fairy under Vanilla) or a fresh load
     * (state.tcType === '') both resolve to a type the chart really has, so
     * no caller has to guard and the lens can never read a phantom row.
     */
    function activeLensType() {
      var std = typeOptions();
      return std.indexOf(state.tcType) !== -1 ? state.tcType : std[0];
    }

    /* --- issue #179: the type-matchup readout -------------------------------
     * ONE pair of value functions + ONE grouping renderer + ONE thesis
     * renderer serve every matchup surface on the site: the per-species
     * detail field (`#dex-f-matchups`, below) and the overview lens (the
     * same readout with the subject set to one type). Every chart read goes
     * through the two single-source gates above: activeTypeChart() +
     * typeOptions(), so the Vanilla overlay can never leak. */

    /* The component's copy (C1): the field/section label, the two pane
     * heads, the rule notes and the degenerate line. `\u00D7` is a
     * multiplication sign; the pane wording is DIRECTION-CORRECT
     * and must not be "harmonised": the offence pane says Resisted (the
     * target resists), the defence pane says Resists (the subject resists),
     * and likewise Super-effective vs Weak. */
    var MATCH_COPY = {
      label: 'Type matchups',
      offHead: 'What it hits for',
      defHead: 'What hits it',
      offNote: 'Best of its own types: a move carries one type, so the strongest of them decides, never the product.',
      defNote: 'Both types multiply: a move that hits one for \u00D72 and the other for \u00D72 lands for \u00D74.',
      singleNote: 'One type only: every row reads that type\u0027s own multiplier.',
      /* the lens's two notes: the SAME readout, but the subject is a type
       * rather than a species, so the note names it ({Type} is filled by
       * lensNote()). These strings are the overview's only prose, and this is
       * the ONLY prose the section owns, so they must stay CLEAR OF every
       * word the search palette's counts are pinned on: pikachu, turtwig,
       * thunderbolt, mega, spring, the final run, pokabbie, victory lap
       * (test/pokedex-typechart.test.mjs guards the list; the pokedex.html
       * row counts in test/ui/search.test.mjs break on a new hit). A note is
       * rendered on every page load, so one slipped word would silently move
       * a pinned count. */
      lensGroup: 'Choose a type',
      lensOffNote: 'A {Type} move\u0027s multiplier against each type.',
      lensDefNote: 'Every type\u0027s multiplier against a {Type} type.',
      empty: 'No type matchup data.'
    };

    /** Fills a MATCH_COPY note's {Type} slot (split/join, not replace: a
     *  type name can never be read as a $-pattern). */
    function lensNote(template, type) {
      return template.split('{Type}').join(type);
    }

    /* The bin table: the readout's single source of bin semantics for BOTH
     * panes. Array order IS render order; an empty bin renders no heading at
     * all (a dead "No effect 0" heading is the old ramp's tell).
     *
     * A bin is a SIGNIFICANCE CLASS of the multiplier relative to its two
     * pivots, 1 (neutral) and 0 (no effect), NOT a rung on a ladder of the
     * values a pane can reach: the defensive PRODUCT rule reaches six values
     * {0, 0.25, 0.5, 1, 2, 4} while a group is always one of these four, so
     * `v` is read as a pivot TEST by matchInBin() (>1 / ===1 / 0<v<1 / ===0:
     * note the sub-neutral case excludes 0, or the immunity bin below it
     * would render twice). That is what puts \u00D74 AND \u00D72 in Weak, \u00D70.25 AND
     * \u00D70.5 in Resists and leaves \u00D71 alone in Neutral. The two tables share
     * the rungs and differ only in their labels. */
    var MATCH_BINS = {
      off: [
        { v: 2, label: 'Super-effective' },
        { v: 1, label: 'Neutral' },
        { v: 0.5, label: 'Resisted' },
        { v: 0, label: 'No effect' }
      ],
      def: [
        { v: 2, label: 'Weak' },
        { v: 1, label: 'Neutral' },
        { v: 0.5, label: 'Resists' },
        { v: 0, label: 'Immune' }
      ]
    };

    /** Does this multiplier fall in this bin? The bin's `v` is a pivot test,
     *  not an equality (see MATCH_BINS): the four cases are the four
     *  significance classes above, and they are mutually exclusive, so an
     *  immunity (\u00D70) can never be swallowed by the Resists/Resisted bin
     *  below it. */
    function matchInBin(mult, bin) {
      if (bin.v === 0) return mult === 0;
      if (bin.v === 1) return mult === 1;
      if (bin.v > 1) return mult > 1;
      return mult > 0 && mult < 1;
    }

    /**
     * The ENTRY's own matchup types (issue #179 / PR 7 D5: the subject of
     * the readout is the entry, not the record): its types DEDUPED FIRST,
     * then filtered to the active build's standard types. `entry.types` is
     * the form's own typing when the entry is a functional form carrying it,
     * and the record's version-scoped typing otherwise (entryField), so a
     * differently-typed form is read over ITS types, which is the case D6
     * collapsed away. Everything downstream (the dedupe, typeOptions(),
     * offenseValues/defenseValues, MATCH_BINS, MATCH_COPY) is untouched.
     *
     * The dedupe is the whole point: the in-game representation repeats a
     * mono type (type1 == type2), and a product over a repeated type would
     * square every mono-type defender's defence (\u00D72 \u2192 \u00D74, \u00D70.5 \u2192 \u00D70.25):
     * silently wrong on every single-type species. Mystery/Stellar are
     * chart rows, never a species type, so they are dropped.
     */
    function matchTypes(entry) {
      var out = [];
      var raw = entry.types;
      (Array.isArray(raw) ? raw : []).forEach(function (t) {
        if (typeof t === 'string' && out.indexOf(t) === -1) out.push(t);
      });
      var std = typeOptions();
      return out.filter(function (t) {
        return std.indexOf(t) !== -1;
      });
    }

    /**
     * The readout's TWO value rules (D4), each returning [{type, mult}] in
     * typeOptions() order (empty with no chart: the caller renders the
     * degenerate line instead):
     *   offenseValues(types): BEST (max) over `types`: a move carries ONE
     *     type, so the strongest own-type move decides and it tops out at
     *     \u00D72 (issue #150's law, unchanged). With types = [T] this IS
     *     chart[T][def]: the lens's offensive row.
     *   defenseValues(types): PRODUCT over `types` (already DISTINCT, see
     *     matchTypes): incoming damage genuinely multiplies across both
     *     types, which is how a dual type reaches \u00D74 / \u00D70.25 / \u00D70: the
     *     defensive view the site never had. With types = [T] this IS
     *     chart[atk][T]: the lens's defensive column.
     * A type the chart lacks is skipped, never guessed.
     */
    function offenseValues(types) {
      var tc = activeTypeChart();
      if (!tc) return [];
      var found = (Array.isArray(types) ? types : []).some(function (t) {
        return tc.types.indexOf(t) !== -1;
      });
      if (!found) return [];
      return typeOptions().map(function (def) {
        var defI = tc.types.indexOf(def);
        var best = 0;
        types.forEach(function (t) {
          var atkI = tc.types.indexOf(t);
          if (atkI !== -1 && defI !== -1 && tc.mult[atkI][defI] > best) best = tc.mult[atkI][defI];
        });
        return { type: def, mult: best };
      });
    }

    function defenseValues(types) {
      var tc = activeTypeChart();
      if (!tc) return [];
      var found = (Array.isArray(types) ? types : []).some(function (t) {
        return tc.types.indexOf(t) !== -1;
      });
      if (!found) return [];
      return typeOptions().map(function (atk) {
        var atkI = tc.types.indexOf(atk);
        var product = 1;
        types.forEach(function (t) {
          var defI = tc.types.indexOf(t);
          if (atkI !== -1 && defI !== -1) product *= tc.mult[atkI][defI];
        });
        return { type: atk, mult: product };
      });
    }

    /** One .dex-match__group per NON-EMPTY bin, in `bins` order: a mono
     *  word-headed heading + its count, then one cell per type: the SHARED
     *  ROGUE.typeChip label chip (issue #173: the name is text, so colour is
     *  never the sole carrier) beside the mono \u00D7n. No per-cell bin class,
     *  no fill derived from the multiplier: the number IS the encoding. */
    function matchGroupsHtml(entries, bins) {
      var html = '';
      for (var i = 0; i < bins.length; i++) {
        var bin = bins[i];
        var cells = entries.filter(function (e) {
          return matchInBin(e.mult, bin);
        });
        if (!cells.length) continue;
        html +=
          '<div class="dex-match__group">' +
          '<p class="dex-match__ghead"><span class="dex-match__glabel">' +
          ROGUE.esc(bin.label) +
          '</span><span class="dex-match__count">' +
          cells.length +
          '</span></p>' +
          '<div class="chip-row dex-match__list">' +
          cells
            .map(function (e) {
              return (
                '<span class="dex-match__cell">' +
                ROGUE.typeChip(e.type) +
                '<span class="dex-match__mult">\u00D7' +
                ROGUE.esc(String(e.mult)) +
                '</span></span>'
              );
            })
            .join('') +
          '</div>' +
          '</div>';
      }
      return html;
    }

    /** The two panes' INNER markup: the lens swaps this into its
     *  #dex-match-panes target, so the wrapper (and the button row beside
     *  it, which must never sit inside a swapped subtree) is left alone. */
    function matchPanesInnerHtml(panes) {
      return panes
        .map(function (p) {
          return (
            '<div class="dex-match__pane" role="group" aria-label="' + ROGUE.esc(p.label) + '">' +
            '<p class="dex-match__head">' + ROGUE.esc(p.label) + '</p>' +
            '<p class="dex-match__note">' + ROGUE.esc(p.note) + '</p>' +
            '<div class="dex-match__groups">' + matchGroupsHtml(p.entries, p.bins) + '</div>' +
            '</div>'
          );
        })
        .join('');
    }

    /** The two panes side by side (they stack below 820px). Each pane is a
     *  role="group" labelled with its own visible head, carrying the head +
     *  the rule note that states WHICH of the two rules it applies + the
     *  non-empty groups. `panes` = [{label, note, bins, entries}]. */
    function matchPanesHtml(panes) {
      return '<div class="dex-match__panes">' + matchPanesInnerHtml(panes) + '</div>';
    }

    /** The two headline lines over the whole readout: the two panes' first
     *  bin counts (read through the same bin table, so a thesis line can
     *  never drift from the group it summarises) over N = the active
     *  build's standard-type count. The LENS swaps these two <p> into its
     *  #dex-match-thesis target (matchThesisHtml is the wrapper). */
    function matchThesisLinesHtml(off, def) {
      var n = typeOptions().length;
      var count = function (entries, bin) {
        var c = 0;
        entries.forEach(function (e) {
          if (matchInBin(e.mult, bin)) c++;
        });
        return c;
      };
      return (
        '<p class="dex-match__tline">' +
        ROGUE.esc(MATCH_BINS.off[0].label + ' against ' + count(off, MATCH_BINS.off[0]) + ' of ' + n + ' types') +
        '</p>' +
        '<p class="dex-match__tline">' +
        ROGUE.esc(MATCH_BINS.def[0].label + ' to ' + count(def, MATCH_BINS.def[0]) + ' of ' + n + ' types') +
        '</p>'
      );
    }

    /** The thesis wrapper: the detail field's copy (the lens emits its own
     *  wrapper, carrying the #dex-match-thesis id, so the two partial-swap
     *  targets exist in the LENS only: C2). */
    function matchThesisHtml(off, def) {
      return '<div class="dex-match__thesis">' + matchThesisLinesHtml(off, def) + '</div>';
    }

    /**
     * The whole readout for one ENTRY: the thesis + the two panes. The
     * degenerate state is ONE muted line: no usable chart in the data, or an
     * entry whose types are none of the active build's standard types:
     * never a pair of empty panes. STATIC markup: nothing here is bound, so
     * it survives every re-render with no listener to re-attach.
     */
    function speciesMatchHtml(entry) {
      var types = matchTypes(entry);
      if (!activeTypeChart() || !types.length) {
        return '<div class="dex-match"><p class="dex-match__empty">' + ROGUE.esc(MATCH_COPY.empty) + '</p></div>';
      }
      var off = offenseValues(types);
      var def = defenseValues(types);
      var single = types.length === 1;
      return (
        '<div class="dex-match">' +
        matchThesisHtml(off, def) +
        matchPanesHtml([
          { label: MATCH_COPY.offHead, note: single ? MATCH_COPY.singleNote : MATCH_COPY.offNote, bins: MATCH_BINS.off, entries: off },
          { label: MATCH_COPY.defHead, note: single ? MATCH_COPY.singleNote : MATCH_COPY.defNote, bins: MATCH_BINS.def, entries: def }
        ]) +
        '</div>'
      );
    }

    /* --- issue #179: the overview lens (the same readout, subject = [T]) ---
     * The lens is NOT a second feature (D1): it is the readout above with the
     * subject set to one type, so offenseValues([T]) IS the chart's row
     * chart[T][defender] and defenseValues([T]) IS the chart's column
     * chart[attacker][T]: no new value function, no new grouping renderer.
     * Its picker is the region filter's toggle-button idiom (a fixed 18-item
     * set needs buttons, not a combobox), and its markup keeps the section id
     * the deep links, the overview strip and any external anchor already use. */

    /** The lens's readout for one subject type: the two value rows and the
     *  two panes (the shared renderer's input), carrying the lens's own notes
     *: each naming the subject instead of explaining a species' types. */
    function lensReadout(type) {
      var off = offenseValues([type]);
      var def = defenseValues([type]);
      return {
        off: off,
        def: def,
        panes: [
          { label: MATCH_COPY.offHead, note: lensNote(MATCH_COPY.lensOffNote, type), bins: MATCH_BINS.off, entries: off },
          { label: MATCH_COPY.defHead, note: lensNote(MATCH_COPY.lensDefNote, type), bins: MATCH_BINS.def, entries: def }
        ]
      };
    }

    /**
     * The lens's subject picker: one native <button class="chip
     * chip--<type> dex-match__btn"> per typeOptions() type, in chart order,
     * exactly one aria-pressed. The region filter's idiom (role="group" +
     * aria-pressed toggles) because the set is fixed and enumerable: a
     * combobox would add typing, a results list and roving focus to buy
     * nothing. The type's own fill comes from the shared ROGUE.typeModifier
     * (C6: the modifier map is never re-typed here), applied to the BUTTON
     * itself so the pressed ring sits on the type's colour. The row is
     * emitted ONCE per render and sits outside both swap targets: re-creating
     * it on click would drop focus to <body>.
     */
    function matchLensBtnsHtml() {
      var active = activeLensType();
      return (
        '<div class="dex-match__btns" role="group" aria-label="' + ROGUE.esc(MATCH_COPY.lensGroup) + '">' +
        typeOptions()
          .map(function (t) {
            return (
              '<button type="button" class="chip' +
              ROGUE.typeModifier(t) +
              ' dex-match__btn" data-type="' +
              ROGUE.esc(t) +
              '" aria-pressed="' +
              (t === active) +
              '">' +
              ROGUE.esc(t) +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    /**
     * The lens section: `#dex-typechart`, the id kept on purpose (the public
     * anchor, the deep-link/strip target) while the section MOVES to sit right
     * after the browse grid (D5). The section scaffolding is the SHARED
     * `ROGUE.section()` (no eyebrow, no intro: the section's only head is its
     * h2), so this page re-types none of it. Its two inner wrappers carry the
     * swap ids; the degenerate line is unreachable here (activeLensType()
     * always resolves to a real type), so there is no empty branch to rot.
     */
    function matchLensSection() {
      var active = activeLensType();
      var readout = lensReadout(active);
      return ROGUE.section(
        'dex-typechart',
        null,
        MATCH_COPY.label,
        null,
        '<div class="dex-match">' +
        matchLensBtnsHtml() +
        '<div class="dex-match__thesis" id="dex-match-thesis">' +
        matchThesisLinesHtml(readout.off, readout.def) +
        '</div>' +
        '<div class="dex-match__panes" id="dex-match-panes">' +
        matchPanesInnerHtml(readout.panes) +
        '</div>' +
        '</div>'
      );
    }

    /**
     * The lens's TWO partial swaps (behaviour-matrix row 9): the thesis and
     * the panes' inner HTML for the newly selected type, plus the
     * aria-pressed sync across the EXISTING buttons. Nothing is re-created and
     * the section is not rebuilt, so the clicked button keeps focus and the
     * scroll position survives the pick.
     */
    function renderLens() {
      var thesis = document.getElementById('dex-match-thesis');
      var panes = document.getElementById('dex-match-panes');
      var section = document.getElementById('dex-typechart');
      if (!thesis || !panes || !section) return;
      var active = activeLensType();
      var readout = lensReadout(active);
      thesis.innerHTML = matchThesisLinesHtml(readout.off, readout.def);
      panes.innerHTML = matchPanesInnerHtml(readout.panes);
      section.querySelectorAll('.dex-match__btn').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-type') === active));
      });
    }

    /**
     * ONE delegated click listener on the button row (the house pattern: a
     * listener per button is out). A native <button> already turns Enter and
     * Space into a click, so keyboard activation needs no code here; the
     * pressed ring is CSS on aria-pressed, never a class. Bound
     * UNCONDITIONALLY on every render, including while the overview is hidden
     * behind an open detail: the overview renders on every pass (hidden, not
     * unrendered), so the lens must be bound on every pass too or it dies
     * after the first detail opens.
     */
    function bindLens() {
      var btns = document.querySelector('#dex-typechart .dex-match__btns');
      if (!btns) return;
      btns.addEventListener('click', function (e) {
        var t = e.target;
        var type = t && t.getAttribute ? t.getAttribute('data-type') : null;
        /* a stale or foreign type can never become the subject: the lens
         * reads it through activeLensType(), which would fall back anyway */
        if (!type || typeOptions().indexOf(type) === -1) return;
        state.tcType = type;
        renderLens();
      });
    }

    /**
     * The active version's complete record list in data order (= dex
     * order): the RECORD-level list, and since issue #179 / PR 7 D6 its
     * only remaining consumer is compareResults(): the radar's compare
     * picks a SPECIES, never a form, exactly as its "Compare with a
     * species" placeholder says. It is NOT the grid's list any more: that
     * is `entries` (buildEntries below), and NOT the prev/next order
     * either: the detail's strip (issue #86) walks `entries`, so its
     * neighbours are the grid's own neighbours. Keeping the two lists
     * apart is the whole point of D6: a form is an ENTRY, never a record.
     */
    function orderedList() {
      return ROGUE.filter(records);
    }

    /* The browse listing (issue #174): the grid's unit is the ENTRY:
     * every version-scoped record yields its base entry plus one entry
     * per form the data flags `functional: true` (the extractor's
     * pinned rule: types/stats/abilities differing from the record's
     * top-level values; the page reads the flag, never re-derives it).
     * Deterministic order: records in dex order, the base entry first,
     * then its functional forms in `forms`-array order (the dexnum-asc
     * tiebreak relies on exactly that order, and a form entry follows
     * its base, so the default view reads base-first-then-forms).
     * Version-scoped through dexVariant(): Vanilla's `forms: []`
     * overlays expand to base entries only (386 entries, zero form
     * tiles). Rebuilt on every render (load, hashchange, version
     * re-render): trivial at 1296 entries.
     *
     * The entry's KEY is the system's ONE key (issue #179 / PR 7 D1):
     * `record.id` for the base entry, `ROGUE.formKey(record.id, form.name)`
     * for a form: the same string as the tile href, `data-dex-entry`, the
     * article's DOM id, `state.selection`, the prev/next and evo-cell hrefs
     * and the deep-link scroll target. The name-derived slug (not the
     * `forms[]` index) is what keeps a shared link pointing at the same
     * Pokémon across a data refresh, and `formKey`'s docblock carries the
     * `~`-is-not-a-CSS-selector rule.
     *
     * Every inherited field is read through entryField(): the ONE resolver
     * that knows how a form falls back to its record, so there is no
     * per-call-site `f.types ? f.types : baseTypes` fallback here (that was
     * a second copy of the inheritance rule).
     *
     * What the entry list does NOT preserve is byte identity of the default
     * view, and that is the fix rather than a regression: measured against
     * `main`'s build, page 1 of the default unfiltered view renders the same
     * 24 tiles in the same order under the same `1296 entries · page 1 of 54`
     * count line, but 6 of those 24 are form tiles whose href now carries the
     * `~` entry key instead of repeating the record's (#179 / PR 7 D1). The
     * ORDER is unchanged; the form tiles' DESTINATIONS necessarily are not.
     */
    var entries = buildEntries();

    function buildEntries() {
      var out = [];
      ROGUE.filter(records).forEach(function (record) {
        var forms = Array.isArray(dexVariant(record, 'forms')) ? dexVariant(record, 'forms') : [];
        /* the record's own run: its base entry, then its functional forms in
         * `forms`-array order: one builder, so a base and a form entry can
         * never drift apart in shape */
        var run = [null].concat(forms.filter(function (f) {
          return f && f.functional === true;
        }));
        run.forEach(function (f) {
          var entry = {
            key: f ? ROGUE.formKey(record.id, f.name) : record.id,
            record: record,
            form: f,
            name: '',
            dexNum: record.dexNum,
            types: [],
            stats: null,
            /* formSpriteSrc already falls back to the record's sprite when
             * the form owns no art, so one call serves the base entry too */
            spriteSrc: formSpriteSrc(f, record)
          };
          /* the three inherited fields go through the ONE resolver (D4);
           * the name-only functional forms carry none of them, so they read
           * the record's value and render like the base entry, only the
           * display name differing */
          var name = entryField(entry, 'name');
          var types = entryField(entry, 'types');
          entry.name = typeof name === 'string' ? name : '';
          entry.types = Array.isArray(types) ? types : [];
          entry.stats = entryField(entry, 'stats');
          out.push(entry);
        });
      });
      return out;
    }

    /** The (version-, region-, variant-, type- and query-filtered) ENTRIES, sorted per state.sort.
     * The type filter reads the ENTRY's own types (a Dragon filter
     * surfaces Mega Charizard X); region/variant inherit the base
     * record; the query stays keyed by record.id, so a matching record
     * surfaces its base entry AND its functional forms (they share the
     * record's haystack). */
    function filteredList() {
      var q = state.query.trim().toLowerCase();
      var list = entries.filter(function (e) {
        if (state.region !== 'all' && e.record.region !== state.region) return false;
        if (state.variant !== 'all' && !variantIncludes(e.record, state.variant)) return false;
        if (state.type !== 'all' && e.types.indexOf(state.type) === -1) return false;
        if (q && searchText[e.record.id].indexOf(q) === -1) return false;
        return true;
      });
      /* the default sort is the entry list's own order (records in dex
       * order, base first, then its forms): skip the decorate pass
       * entirely so it reorders nothing */
      return state.sort === 'dexnum-asc' ? list : sortList(list);
    }

    /**
     * The selected ENTRY, or null (issue #179 / PR 7 D2): ONE lookup in
     * `entryIndex`, which is rebuilt from `entries = buildEntries()`: a list
     * already scoped to the active build by ROGUE.filter(). So the version
     * rule is ONE rule instead of two:
     *
     *   a selection resolves iff it is an ENTRY of the active build;
     *   otherwise there is no detail and the page shows the overview.
     *
     * That single rule gives every required case for free: a bare
     * #rec-pokedex-<id> is the base entry (the back-compat contract), an
     * EX-only record under Vanilla misses, and ANY form key under Vanilla
     * misses too (every overlay carries `forms: []`). There is deliberately
     * NO fallback to the record's base entry when only the FORM is missing:
     * a URL that names a form must not render a different Pokémon, which is
     * the same class of untruth this change exists to remove.
     *
     * `indexEntries()` runs before this in render() (that order is
     * load-bearing). Returns null on a miss: never throws, never renders a
     * blank panel.
     */
    function selectedEntry() {
      if (!state.selection) return null;
      return Object.prototype.hasOwnProperty.call(entryIndex, state.selection) ? entryIndex[state.selection] : null;
    }

    /** The ENTRY key carried by the current URL hash, or null (a record id
     *  for a base entry, `<id>~<slug>` for a form: it is looked up in
     *  `entryIndex` and nothing else, so a key with no entry clears). */
    function hashSelection() {
      var m = String(window.location.hash).match(REC_HASH);
      return m ? m[1] : null;
    }

    /* --- the overview view ------------------------------------------------ */

    /**
     * One of the FIVE prose blocks (issue #84): the SAME structure
     * ROGUE.proseSections emits: <section class="section" id="…">
     * with a .section__head h2 and a .section__body: the ids are
     * load-bearing anchors (the search index indexes its pokedex
     * prose entries at #<block-id>). The body is the block's short
     * 1–2 sentence `text` (the same ROGUE.paragraphs treatment the
     * shared renderer used) followed by its `list` facts as a
     * scannable .dex-facts list: the contract .chip is
     * white-space: nowrap, and the fact sentences run to ~90 chars,
     * so chips would overflow the 360px viewport.
     */
    function proseBlockHtml(block) {
      var html = '<section class="section"' + (block.id ? ' id="' + ROGUE.esc(block.id) + '"' : '') + '>';
      html += '<div class="section__head"><h2>' + ROGUE.esc(block.heading) + '</h2></div>';
      html += '<div class="section__body">' + ROGUE.paragraphs(block.text);
      if (Array.isArray(block.list)) {
        html +=
          '<ul class="dex-facts">' +
          block
            .list.map(function (item) {
              return '<li>' + ROGUE.esc(item) + '</li>';
            })
            .join('') +
          '</ul>';
      }
      return html + '</div></section>';
    }

    /**
     * One .dex-tile link for one ENTRY (issue #174): lazy sprite
     * (+ onerror placeholder), the #NNN line. Every tile carries
     * `data-dex-entry="<key>"` and links that SAME key
     * (#rec-pokedex-<entryKey>): the entry's key is the system's ONE
     * identity (issue #179 / PR 7 D1), so the href, the data attribute, the
     * article's id, the deep-link scroll target and `state.selection` are
     * one string and a form tile opens the FORM. A base entry's key is its
     * record id, so a bare #rec-pokedex-<id> deep link keeps resolving
     * exactly as it always did; a form entry's is
     * ROGUE.formKey(record.id, form.name). The form entry adds the
     * `dex-tile--form` modifier, the form's sprite (the base's for the
     * no-art forms: formSpriteSrc's fallback), and the
     * `.dex-tile__form` mono label naming the form, with
     * `aria-label="<form name> (#<NNN>)"`. Neither tile carries a native
     * `title` (issue #171: the delegated .dex-tip tooltip supersedes it;
     * the aria-labels carry the names and the tooltip is aria-hidden).
     */
    function dexTile(entry) {
      var href = '#' + ROGUE.esc(ROGUE.recId('pokedex', entry.key));
      if (entry.form) {
        return (
          '<a class="dex-tile dex-tile--form" href="' + href + '" data-dex-entry="' + ROGUE.esc(entry.key) + '" aria-label="' +
          ROGUE.esc(entry.name) + ' (#' + entry.dexNum + ')">' +
          spriteImg(entry.spriteSrc, 'dex-tile__sprite', 'alt="" loading="lazy" width="128" height="128"') +
          '<span class="dex-tile__ph" aria-hidden="true">#' + entry.dexNum + '</span>' +
          '<span class="dex-tile__num">#' + entry.dexNum + '</span>' +
          '<span class="dex-tile__form">' + ROGUE.esc(entry.name) + '</span>' +
          '</a>'
        );
      }
      /* the active version's name: the vanilla overlay carries a
       * `name` only when it differs (e.g. ho_oh: "Ho-Oh" → "Ho-oh") */
      var name = ROGUE.esc(entry.name);
      return (
        '<a class="dex-tile" href="' + href + '" data-dex-entry="' + ROGUE.esc(entry.key) + '" aria-label="' + name + '">' +
        spriteImg(entry.spriteSrc, 'dex-tile__sprite', 'alt="" loading="lazy" width="128" height="128"') +
        '<span class="dex-tile__ph" aria-hidden="true">#' + entry.dexNum + '</span>' +
        '<span class="dex-tile__num">#' + entry.dexNum + '</span>' +
        '</a>'
      );
    }

    function pagerInner(pages) {
      return (
        '<button type="button" class="dex-pager__btn" data-dex-page="prev"' + (state.page <= 1 ? ' disabled' : '') + '>&larr; Prev</button>' +
        '<span class="dex-pager__page">page ' + state.page + ' of ' + pages + '</span>' +
        '<button type="button" class="dex-pager__btn" data-dex-page="next"' + (state.page >= pages ? ' disabled' : '') + '>Next &rarr;</button>'
      );
    }

    /* The active-filter summary (ADR-0024): one helper, used by both
     * browseSection() (full render) and updateBrowse() (partial swap),
     * so the two paths can never disagree. A filter is non-default
     * when region/variant/type is not 'all' or sort is not the
     * default 'dexnum-asc'; the search query is not part of it (the
     * input is always visible). Returns '' when every filter is
     * default — the summary element is hidden then — else the
     * non-default selections joined as labelled parts. */
    function activeFilterSummary() {
      var parts = [];
      if (state.region !== 'all') parts.push('Region: ' + state.region);
      if (state.variant !== 'all') parts.push('Variant: ' + state.variant);
      if (state.type !== 'all') parts.push('Type: ' + state.type);
      if (state.sort !== 'dexnum-asc') {
        var sortLabel = state.sort;
        var sortParts = String(state.sort).split('-');
        for (var i = 0; i < SORT_KEYS.length; i++) {
          if (SORT_KEYS[i][0] === sortParts[0]) {
            sortLabel = SORT_KEYS[i][1] + ' (' + (sortParts[1] || 'asc') + ')';
            break;
          }
        }
        parts.push('Sort: ' + sortLabel);
      }
      return parts.length ? parts.join(' \u00B7 ') : '';
    }

    function browseSection() {
      var filterBtns =
        '<button type="button" class="chip dex-filter__btn" data-region="all" aria-pressed="' + (state.region === 'all') + '">All</button>' +
        regions
          .map(function (r) {
            return (
              '<button type="button" class="chip dex-filter__btn" data-region="' +
              ROGUE.esc(r) +
              '" aria-pressed="' +
              (state.region === r) +
              '">' +
              ROGUE.esc(r) +
              '</button>'
            );
          })
          .join('');

      /* The dex-variant selector (issue #92): a native <select> is the
       * only 360px-safe form for up to 37 options (chips would
       * overflow): "All variants" (value "all") first, then the active
       * build's option names verbatim (the settings.json
       * range-pokedex-variant record), the current selection carried as
       * the selected option. The toolbar's flex-wrap absorbs it and
       * setBrowseTop's JS-measured sticky offsets track any extra wrap
       * line, so no new breakpoint is needed. */
      var variantSel =
        '<select id="dex-variant" class="dex-variant__select" aria-label="Filter species by Pokédex variant">' +
        '<option value="all"' + (state.variant === 'all' ? ' selected' : '') + '>All variants</option>' +
        variantOptions()
          .map(function (o) {
            return '<option value="' + ROGUE.esc(o) + '"' + (state.variant === o ? ' selected' : '') + '>' + ROGUE.esc(o) + '</option>';
          })
          .join('') +
        '</select>';

      /* The sort + type selects (issue #100): the SAME native-<select>
       * pattern as the variant select (170px max, tokens-only, the
       * toolbar's flex-wrap absorbs them, setBrowseTop tracks any extra
       * wrap line). The sort select carries one (asc|desc) pair per
       * SORT_KEYS entry ("Dex # (asc)" is the default: the data
       * order); the type select carries "All types" + the active
       * build's standard types from the typeChart. The fresh markup's
       * selected options come from state, and bindToolbar reads the
       * value back (the select is authoritative). */
      var sortSel =
        '<select id="dex-sort" class="dex-sort__select" aria-label="Sort species">' +
        SORT_KEYS
          .map(function (k) {
            return ['asc', 'desc']
              .map(function (d) {
                var value = k[0] + '-' + d;
                return '<option value="' + value + '"' + (state.sort === value ? ' selected' : '') + '>' + k[1] + ' (' + d + ')</option>';
              })
              .join('');
          })
          .join('') +
        '</select>';
      var typeSel =
        '<select id="dex-type" class="dex-type__select" aria-label="Filter species by type">' +
        '<option value="all"' + (state.type === 'all' ? ' selected' : '') + '>All types</option>' +
        typeOptions()
          .map(function (t) {
            return '<option value="' + ROGUE.esc(t) + '"' + (state.type === t ? ' selected' : '') + '>' + ROGUE.esc(t) + '</option>';
          })
          .join('') +
        '</select>';

      /* The .dex-browse bar (issue #86): toolbar + count + pager in ONE
       * container: the pager sits between the count and the grid, so
       * paging never requires scrolling down. This is the sticky bar
       * (styled in pages.css: position: sticky, top:
       * var(--dex-browse-top), solid token background, z-index below
       * --z-header: the variable setBrowseTop below; documented in
       * DESIGN.md §6). Note the container's CLASS is .dex-browse while
       * the enclosing section's id is also "dex-browse" (ROGUE.section)
       *: a .dex-browse selector targets the bar only. */

      /* The section strip (issue #98): Grid + the issue-#179 "Type matchups"
       * lens + the prose blocks (five: the LAST is the issue-#100
       * "Viability" block), in the order render() emits them (D5: the lens
       * moved up next to the grid, so its chip moved with it instead of
       * parking the feature at the foot of the page):
       * the shared .section-nav re-pinned under the sticky bar (the
       * pages.css .page--pokedex .section-nav rule sets its `top` to
       * the measured --dex-scroll-clear). It sits between the bar and
       * the grid, inside this section, so it pins while paging, releases
       * when the section ends, and hides with the overview when a
       * species detail is open. */
      var sectionNav = ROGUE.sectionNav(
        [{ id: 'dex-browse', label: 'Grid' }, { id: 'dex-typechart', label: MATCH_COPY.label }].concat(
          (Array.isArray(data.prose) ? data.prose : []).map(function (block) {
            return { id: block.id, label: block.heading };
          })
        ),
        'Pokedex overview sections'
      );

      return ROGUE.section(
        'dex-browse',
        'Overview',
        'Browse the ' + ROGUE.versionLabel(ROGUE.version) + ' dex',
        'The site’s tile page: ' + pageSize + ' tiles a page (the in-game Overview draws 28). Open a tile for the full entry, or search and filter first.',
        '<div class="dex-browse">' +
        '<div class="dex-toolbar">' +
        '<div class="search dex-search"><input type="search" id="dex-search" placeholder="Search species" aria-label="Search species"></div>' +
        '<button type="button" class="dex-filters__toggle" aria-expanded="' + state.filtersOpen + '" aria-pressed="' + state.filtersOpen + '" aria-controls="dex-filters">Filters</button>' +
        '<p class="dex-active-filters"' + (activeFilterSummary() ? '' : ' hidden') + '>' + ROGUE.esc(activeFilterSummary()) + '</p>' +
        '<div class="dex-filters" id="dex-filters">' +
        '<div class="dex-filter" role="group" aria-label="Filter species by region">' +
        filterBtns +
        '</div>' +
        variantSel +
        sortSel +
        typeSel +
        '</div>' +
        '</div>' +
        '<p class="dex-count" id="dex-count" role="status"></p>' +
        '<nav class="dex-pager" id="dex-pager" aria-label="Dex pages"></nav>' +
        '</div>' +
        sectionNav +
        '<div class="dex-grid" id="dex-grid"></div>' +
        /* the issue-#171 tile tooltip: ONE shared node (a sibling of the
         * grid: it survives every updateBrowse swap; bindTip's
         * delegated listeners re-key it per hover/focus, the aria-hidden
         * is its visible mechanism's twin) */
        '<div class="dex-tip" id="dex-tip" role="tooltip" aria-hidden="true"></div>' +
        '<p class="dex-empty" id="dex-empty" hidden></p>'
      );
    }

    /* --- issue-#100 visualisation A: the stat radar (detail) ----------------
     * Geometry: a 300×300 viewBox, center (150,150), axis radius 96
     * (the 255 max: the stat bars' own value/255 normalization), axis
     * labels at radius 114, the 6 hit sectors out to radius 126 (they
     * tile the full 360° in 60° wedges, so every point of the chart is
     * tappable), the mono "255" tick centred on the vertical axis above
     * the outer ring's top vertex (baseline at cy − r − 4: clear of the
     * ring's slanted top edges). The six axes in STAT_ROWS order minus
     * the BST row: hp top, then clockwise atk / def / spd / spe / spa. */
    var RADAR_AXES = [
      ['hp', 'HP'],
      ['atk', 'ATK'],
      ['def', 'DEF'],
      ['spa', 'SP.A'],
      ['spd', 'SP.D'],
      ['spe', 'SPE']
    ];
    var RADAR_GEOM = { size: 300, cx: 150, cy: 150, r: 96, labelR: 114, hitR: 126, max: 255 };

    /** The radar's default caption (a sector read replaces it: the
     * last axis read is never auto-cleared; a tap must persist). */
    var RADAR_CAPTION_DEFAULT = 'Hover or tap an axis for its value.';

    /** The compare typeahead's visible-row cap (issue #110): the old
     * native select listed every species of the active build; the
     * input shows a bounded ranked list instead. */
    var RADAR_COMPARE_CAP = 12;

    /** A radar vertex for axis i at stat value v (clamped to 0…255). */
    function radarPoint(i, v) {
      var n = Number(v);
      if (!Number.isFinite(n) || n < 0) n = 0;
      if (n > RADAR_GEOM.max) n = RADAR_GEOM.max;
      var a = ((-90 + i * 60) * Math.PI) / 180;
      var r = (n / RADAR_GEOM.max) * RADAR_GEOM.r;
      return (RADAR_GEOM.cx + r * Math.cos(a)).toFixed(1) + ',' + (RADAR_GEOM.cy + r * Math.sin(a)).toFixed(1);
    }

    /** The polygon `points` string for one entry's six stats. */
    function radarPolyPoints(stats) {
      return RADAR_AXES.map(function (ax, i) {
        return radarPoint(i, stats ? stats[ax[0]] : 0);
      }).join(' ');
    }

    /** A ring-guide / axis-line endpoint at fraction f of the radius. */
    function radarGeomPoint(i, f) {
      var a = ((-90 + i * 60) * Math.PI) / 180;
      var r = f * RADAR_GEOM.r;
      return (RADAR_GEOM.cx + r * Math.cos(a)).toFixed(1) + ',' + (RADAR_GEOM.cy + r * Math.sin(a)).toFixed(1);
    }

    /** The hexagonal ring at fraction f of the radius (f = k/4). */
    function radarRingPoints(f) {
      var pts = [];
      for (var i = 0; i < 6; i++) pts.push(radarGeomPoint(i, f));
      return pts.join(' ');
    }

    /**
     * The wide invisible hit sector for axis i: a 60° wedge from the
     * center out to hitR (the wedge midpoints every 15°: the wedge
     * edges are shared by adjacent sectors, so the six tile the full
     * circle with no gap or overlap). fill:none + pointer-events:all
     * in CSS makes it the tappable target without painting anything.
     */
    function radarSectorPoints(i) {
      var pts = [RADAR_GEOM.cx + ',' + RADAR_GEOM.cy];
      for (var d = -30; d <= 30; d += 15) {
        var a = ((-90 + i * 60 + d) * Math.PI) / 180;
        pts.push(
          (RADAR_GEOM.cx + RADAR_GEOM.hitR * Math.cos(a)).toFixed(1) + ',' +
          (RADAR_GEOM.cy + RADAR_GEOM.hitR * Math.sin(a)).toFixed(1)
        );
      }
      return pts.join(' ');
    }

    /**
     * The radar's static SVG (string-built): the 4 ring guides
     * (25/50/75/100% of 255), the 6 axis lines, the mono axis labels +
     * the "255" tick centred above the outer ring's top vertex, the
     * ENTRY's polygon
     * (--color-emerald, solid token fill + fill-opacity), the compare
     * polygon (--color-gold) when present, the vertex dots, and the 6
     * invisible hit sectors LAST (topmost: they take the pointers).
     *
     * The subject is the ENTRY (issue #179 / PR 7 D4): `entry.stats` is the
     * form's own stats when it carries them and the record's otherwise, so
     * the polygon can never disagree with the stat bars directly above it:
     * a radar drawn over the record's stats while the bars show the form's
     * would be a fresh self-contradiction on the very page this change makes
     * trustworthy. The COMPARE stays SPECIES-keyed (compareRecord reads
     * byId, exactly as its typeahead placeholder "Compare with a species"
     * says), so its polygon keeps going through dexVariant().
     */
    function radarSvg(entry, compare) {
      var g = RADAR_GEOM;
      var s = '<svg class="dex-radar__svg" viewBox="0 0 ' + g.size + ' ' + g.size + '" role="img" aria-label="Base stat radar">';
      var k;
      for (k = 1; k <= 4; k++) {
        s += '<polygon class="dex-radar__ring" points="' + radarRingPoints(k / 4) + '"/>';
      }
      for (var i = 0; i < 6; i++) {
        var p = radarGeomPoint(i, 1).split(',');
        s += '<line class="dex-radar__axis" x1="' + g.cx + '" y1="' + g.cy + '" x2="' + p[0] + '" y2="' + p[1] + '"/>';
      }
      for (i = 0; i < 6; i++) {
        var a = ((-90 + i * 60) * Math.PI) / 180;
        var lx = (g.cx + g.labelR * Math.cos(a)).toFixed(1);
        var ly = (g.cy + g.labelR * Math.sin(a) + 3.5).toFixed(1);
        s += '<text class="dex-radar__label" x="' + lx + '" y="' + ly + '" text-anchor="middle">' + RADAR_AXES[i][1] + '</text>';
      }
      s += '<text class="dex-radar__tick" x="' + g.cx + '" y="' + (g.cy - g.r - 4) + '" text-anchor="middle">255</text>';
      var stats = entry.stats || {};
      s += '<polygon class="dex-radar__poly dex-radar__poly--main" points="' + radarPolyPoints(stats) + '"/>';
      if (compare) {
        var cstats = dexVariant(compare, 'stats') || {};
        s += '<polygon class="dex-radar__poly dex-radar__poly--compare" points="' + radarPolyPoints(cstats) + '"/>';
      }
      for (i = 0; i < 6; i++) {
        var m = radarPoint(i, stats ? stats[RADAR_AXES[i][0]] : 0).split(',');
        s += '<circle class="dex-radar__dot dex-radar__dot--main" cx="' + m[0] + '" cy="' + m[1] + '" r="3"/>';
      }
      if (compare) {
        for (i = 0; i < 6; i++) {
          var cstats2 = dexVariant(compare, 'stats') || {};
          var c = radarPoint(i, cstats2 ? cstats2[RADAR_AXES[i][0]] : 0).split(',');
          s += '<circle class="dex-radar__dot dex-radar__dot--compare" cx="' + c[0] + '" cy="' + c[1] + '" r="2.5"/>';
        }
      }
      for (i = 0; i < 6; i++) {
        s += '<polygon class="dex-radar__hit" data-axis="' + RADAR_AXES[i][0] + '" points="' + radarSectorPoints(i) + '"/>';
      }
      s += '</svg>';
      return s;
    }

    /**
     * The mono caption for one radar axis: "<stat>: <value>" or
     * "<stat>: <value> vs <compare value>" when a compare is active. The
     * ENTRY's own value (entry.stats: D4, the same read as the bars and
     * the polygon above it); the compare's value stays version-scoped
     * through dexVariant(), because the compare is a species.
     */
    function radarCaptionText(entry, axisKey) {
      var idx = -1;
      for (var i = 0; i < RADAR_AXES.length; i++) {
        if (RADAR_AXES[i][0] === axisKey) idx = i;
      }
      if (idx === -1) return '';
      var stats = entry.stats || {};
      var v = Number(stats[axisKey]);
      if (!Number.isFinite(v) || v < 0) v = 0;
      var text = RADAR_AXES[idx][1] + ': ' + v;
      var compare = compareRecord();
      if (compare) {
        var cstats = dexVariant(compare, 'stats') || {};
        var cv = Number(cstats[axisKey]);
        if (!Number.isFinite(cv) || cv < 0) cv = 0;
        text += ' vs ' + cv;
      }
      return text;
    }

    /** The compare record for the current selection, or null. */
    function compareRecord() {
      var rec = state.radarCompare ? byId[state.radarCompare] : null;
      if (!rec || !rec.versions || rec.versions.indexOf(ROGUE.version) === -1) return null;
      return rec;
    }

    /**
     * The compare typeahead's ranked rows (issue #110): a plain
     * substring filter over the ACTIVE build's dex on the shared
     * ROGUE.pokedexSearchText haystacks: accent-insensitive (folded
     * like the site palette): tier 0 the folded name STARTS with the
     * query, tier 1 the folded name INCLUDES it, tier 2 the folded
     * haystack INCLUDES it: stable dex order within a tier, capped
     * at RADAR_COMPARE_CAP rows. Empty query → no rows (the default
     * state is no compare).
     */
    function compareResults(query) {
      var q = foldAccents(query.trim().toLowerCase());
      if (!q) return [];
      var list = orderedList();
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        var name = foldAccents(dexVariant(r, 'name').toLowerCase());
        var tier = name.indexOf(q) === 0 ? 0 : name.indexOf(q) !== -1 ? 1 : searchFolded[r.id].indexOf(q) !== -1 ? 2 : -1;
        if (tier !== -1) out.push({ r: r, tier: tier });
      }
      /* the sort is stable (ES2019+), so a tier-0/1/2 grouping keeps
       * the data order within each tier */
      out.sort(function (a, b) {
        return a.tier - b.tier;
      });
      return out.slice(0, RADAR_COMPARE_CAP);
    }

    /** The legend's swatch keys (the selected ENTRY + the compare species when present). */
    function radarLegend(entry, compare) {
      return (
        '<span class="dex-radar__key"><span class="dex-radar__swatch dex-radar__swatch--main"></span>' + ROGUE.esc(entry.name) + '</span>' +
        (compare ? '<span class="dex-radar__key"><span class="dex-radar__swatch dex-radar__swatch--compare"></span>' + ROGUE.esc(dexVariant(compare, 'name')) + '</span>' : '')
      );
    }

    /**
     * The radar field (rendered under the detail's stat bars): the
     * compare typeahead (issue #110: a .search-styled input over the
     * active build's dex + its capped result list; a picked species'
     * name stays in the input, an empty input means no compare), the
     * SVG stage, the swatch legend and the mono caption (the last axis
     * read: a tap must persist, so nothing clears it). A compare
     * change re-swaps ONLY the stage, legend and caption
     * (renderRadar): the input keeps its value and focus, and the
     * delegated container listeners sit on the container, never on the
     * swapped markup.
     */
    function radarInner(entry) {
      var compare = compareRecord();
      return (
        '<div class="dex-radar__controls">' +
        '<input type="search" id="dex-radar-compare" class="search dex-radar__compare" placeholder="Compare with a species" aria-label="Compare the stat radar with a species" value="' + ROGUE.esc(compare ? dexVariant(compare, 'name') : '') + '">' +
        '</div>' +
        '<ul id="dex-radar-compare-list" class="dex-radar__compare-list" hidden></ul>' +
        '<div class="dex-radar__stage">' + radarSvg(entry, compare) + '</div>' +
        '<div class="dex-radar__legend">' + radarLegend(entry, compare) + '</div>' +
        '<p class="dex-radar__caption" id="dex-radar-caption">' + RADAR_CAPTION_DEFAULT + '</p>'
      );
    }

    function radarHtml(entry) {
      return fieldBlock('Stat profile', '<div class="dex-radar" id="dex-radar">' + radarInner(entry) + '</div>');
    }

    /**
     * The radar's delegated listeners, bound once per full render on the
     * .dex-radar container (plus the input's own listeners: the input
     * element is per-render, like bindToolbar's):
     *   - pointerover: data-axis read off the target: the six
     *     invisible hit sectors are the only children carrying it.
     *     pointerover fires for BOTH pointer hover and touch tap (a
     *     touch dispatches pointerover on touch-down), so hover and tap
     *     share one code path; the caption it writes is the last axis
     *     read and is never auto-cleared (a tap must persist: there is
     *     deliberately no pointerleave handler).
     *   - click: data-id read off a typeahead row (issue #110): the
     *     compare pick. Rows carry no data-axis, so the two delegated
     *     reads never collide.
     *   - input: re-renders the result list; clearing the input (the
     *     whole value, not a partial edit) clears the compare.
     *   - keydown Enter: picks the first visible row (the input has no
     *     keyboard row navigation of its own: the list is capped).
     * The container listeners outlive renderRadar's partial stage/
     * legend swaps (they sit on the container, not the inner markup).
     */
    function bindRadar(entry) {
      var radar = document.getElementById('dex-radar');
      if (!radar) return;
      radar.addEventListener('pointerover', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        var axis = t.getAttribute('data-axis');
        if (!axis) return;
        var cap = document.getElementById('dex-radar-caption');
        if (cap) cap.textContent = radarCaptionText(entry, axis);
      });
      radar.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        var id = t.getAttribute('data-id');
        if (!id) return;
        selectCompare(entry, id);
      });
      var input = document.getElementById('dex-radar-compare');
      if (input) {
        input.addEventListener('input', function () {
          if (input.value.trim() === '') {
            state.radarCompare = null;
            renderRadar(entry);
          }
          renderCompareList();
        });
        input.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          var row = document.querySelector('#dex-radar-compare-list .dex-radar__compare-row');
          if (row) selectCompare(entry, row.getAttribute('data-id'));
        });
      }
      renderRadar(entry);
    }

    /**
     * Re-renders the typeahead's result list from the input's current
     * value (compareResults: capped ranked rows, data-id on each). The
     * list hides (and empties) when the query matches nothing: the
     * default empty-input state shows no rows at all.
     */
    function renderCompareList() {
      var input = document.getElementById('dex-radar-compare');
      var list = document.getElementById('dex-radar-compare-list');
      if (!input || !list) return;
      var rows = compareResults(input.value);
      if (rows.length === 0) {
        list.innerHTML = '';
        list.hidden = true;
        return;
      }
      list.hidden = false;
      list.innerHTML = rows
        .map(function (m) {
          return '<li class="dex-radar__compare-row" data-id="' + ROGUE.esc(m.r.id) + '" role="option">' + ROGUE.esc(dexVariant(m.r, 'name')) + '</li>';
        })
        .join('');
    }

    /**
     * Picks a typeahead row: sets state.radarCompare (survives re-renders
     * like every other page state: the reset-when-the-active-build
     * lacks-the-species rule is the one in the onChange handler), shows
     * the picked species' name in the input, hides the list, and
     * refreshes the compare parts of the radar.
     */
    function selectCompare(entry, id) {
      var rec = byId[id];
      if (!rec || !rec.versions || rec.versions.indexOf(ROGUE.version) === -1) return;
      state.radarCompare = id;
      var input = document.getElementById('dex-radar-compare');
      if (input) input.value = dexVariant(rec, 'name');
      var list = document.getElementById('dex-radar-compare-list');
      if (list) {
        list.innerHTML = '';
        list.hidden = true;
      }
      renderRadar(entry);
    }

    /**
     * Refreshes ONLY what a compare change touches: the SVG stage, the
     * legend and the caption (back to the default: the old full re-swap
     * did the same). The typeahead input is untouched, so its value and
     * focus survive (no full re-swap of the radar block).
     */
    function renderRadar(entry) {
      var radar = document.getElementById('dex-radar');
      if (!radar) return;
      var compare = compareRecord();
      var stage = radar.querySelector('.dex-radar__stage');
      if (stage) stage.innerHTML = radarSvg(entry, compare);
      var legend = radar.querySelector('.dex-radar__legend');
      if (legend) legend.innerHTML = radarLegend(entry, compare);
      var cap = document.getElementById('dex-radar-caption');
      if (cap) cap.textContent = RADAR_CAPTION_DEFAULT;
    }

    /* --- the 3D species viewer (issue #79): on the shared 3D foundation ---
     * The vendored three.js is deferred-injected exactly once:
     * ROGUE3D.load() is promise-memoized and is the ONE place the
     * vendored script is ever loaded: the first time a species detail
     * opens. It resolves false (and is not retried: a missing vendor
     * file is not a transient fault) when the script itself fails to
     * load; the static sprite <img> stays in place on every failure
     * path (js/three-scene.js handles the rest). The viewer is
     * (re-)mounted on every detail render and disposed on every
     * overview render, so repeated deep links / version toggles never
     * accumulate loops or WebGL contexts: one context per page
     * lifetime (the foundation's shared renderer survives deselects).
     *
     * The dex's scene (issue #111): a GBA-affine-style perspective sway
     * of the 128×128 species PNG: a NearestFilter sRGB CanvasTexture on
     * an unlit double-sided plane floating on a plain --color-bg
     * backdrop (no floor, no grid: the in-game Pokedex sprite floats on
     * a plain background). The plane swings toward/away from the viewer
     * within a limited Y tilt (never a full 360° turntable) plus a
     * gentle idle bob: the pose is a pure function of scene time mutating
     * the pre-built group only: no per-frame allocations. */

    /* The dex placement's fixed scene constants (ported from the
     * discarded js/three-viewer.js): one full left↔right swing every
     * ~6s, one bob every ~3.7s. SPRITE_HEIGHT is sized so the in-frame
     * art renders at about the same scale as the static <img> fallback
     * (the 128×128 frame fills the box there): 2.2 high is ~90% of the
     * framed height, the transparent frame margins do the rest. The
     * camera is FIXED per mount (no per-frame movement, no per-frame
     * RNG); the distance leaves headroom so the plane's corners stay in
     * frame through the whole sway. */
    var VIEWER_CAMERA = { fov: 38, position: [0, 1.6, 3.6], lookAt: [0, 0.9, 0], near: 0.1, far: 50 };
    var VIEWER_TOKENS = { background: '--color-bg' };
    var SPRITE_HEIGHT = 2.2;
    var BASE_Y = 1.1; /* sprite center at rest */
    var SWAY_SPEED = 1.05; /* rad/s */
    var SWAY_MAX_TILT = 0.55; /* rad (~31°): max Y tilt from the viewer */
    var BOB_SPEED = 1.7; /* rad/s */
    var BOB_AMPLITUDE = 0.03;

    /** Pixel-art crisp sprite texture: drawn 1:1 onto a scratch canvas
     *  at native size, NearestFilter for mag AND min, no mipmaps
     *  (required with nearest min, and the 128×128 art needs none),
     *  sRGB so the palette renders exactly as the token-palette PNG. */
    function makeSpriteTexture(THREE, image) {
      var w = image.naturalWidth || image.width || 128;
      var h = image.naturalHeight || image.height || 128;
      var scratch = document.createElement('canvas');
      scratch.width = w;
      scratch.height = h;
      var ctx = scratch.getContext('2d');
      if (!ctx) throw new Error('no 2d context for the sprite texture');
      ctx.drawImage(image, 0, 0);
      var texture = new THREE.CanvasTexture(scratch);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.userData.aspect = w / h;
      return texture;
    }

    function disposeViewer() {
      if (window.ROGUE3D) window.ROGUE3D.dispose();
    }

    /**
     * The dex's build callback for ROGUE3D.mount: the fixed camera, the
     * plain token backdrop and the unlit double-sided sprite plane (a
     * GBA sprite has no real depth: the "3D" is the perspective sway,
     * not a model), the plane sized from the texture's aspect (the art
     * is square, but don't assume it). Returns the sway pose(t).
     */
    function buildSpriteScene(THREE, scene, camera, colors, image) {
      camera.fov = VIEWER_CAMERA.fov;
      camera.near = VIEWER_CAMERA.near;
      camera.far = VIEWER_CAMERA.far;
      camera.position.set(VIEWER_CAMERA.position[0], VIEWER_CAMERA.position[1], VIEWER_CAMERA.position[2]);
      camera.lookAt(new THREE.Vector3(VIEWER_CAMERA.lookAt[0], VIEWER_CAMERA.lookAt[1], VIEWER_CAMERA.lookAt[2]));

      /* No floor, no grid (issue #111): the in-game Pokedex sprite floats
       * on a plain background: the scene background (the .dex-viewer
       * box's own --color-bg) is the backdrop. */
      scene.background = new THREE.Color(colors.background);

      var group = new THREE.Group();
      var material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
      group.add(plane);
      group.position.y = BASE_Y;
      scene.add(group);

      var texture = makeSpriteTexture(THREE, image);
      material.map = texture;
      var aspect = texture.userData.aspect || 1;
      plane.geometry.dispose();
      plane.geometry = new THREE.PlaneGeometry(SPRITE_HEIGHT * aspect, SPRITE_HEIGHT);

      /* The GBA-affine-style perspective sway: a bounded Y oscillation,
       * not a full turn: plus the gentle idle bob. A pure function of
       * scene time (deterministic). */
      return function pose(t) {
        group.rotation.y = Math.sin(t * SWAY_SPEED) * SWAY_MAX_TILT;
        group.position.y = BASE_Y + Math.sin(t * BOB_SPEED) * BOB_AMPLITUDE;
      };
    }

    /**
     * Mounts the 3D viewer on the selected ENTRY (issue #179 / PR 7 D4):
     * the entry's OWN sprite (`entry.spriteSrc`: the form's art when the
     * data ships it, the record's otherwise), so the canvas can never show a
     * different Pokémon than the static <img> fallback behind it.
     *
     * BOTH supersede guards compare `state.selection` against `entry.key`:
     * the system's one identity string: not against a record id: two
     * entries of one record share a record id, so a record-keyed guard would
     * let a stale mount land on the wrong form's detail during a fast deep
     * link or a version toggle.
     */
    function mountViewer(entry) {
      var key = entry.key;
      disposeViewer(); /* re-init on every detail render (entry change, version re-render) */
      if (!window.ROGUE3D) return;
      var src = entry.spriteSrc;
      if (!src) return; /* an invalid id has no sprite: never assign image.src = '' */
      var start = function () {
        /* a later render may have superseded this one (a fast deep link or
         * toggle): mount only if this entry is still the selection */
        if (state.selection !== key || !window.ROGUE3D) return;
        var box = document.querySelector('#dex-species .dex-viewer');
        if (!box) return;
        /* The sprite image loads async (a few ms locally): the canvas is
         * only mounted once its texture source has landed, so the first
         * frame already shows the sprite (the reduced-motion static
         * frame is sampled right after the canvas appears). */
        var image = new Image();
        image.onload = function () {
          /* the same supersede guard: the load can race a newer render */
          if (state.selection !== key) return;
          var mount = document.querySelector('#dex-species .dex-viewer');
          if (!mount) return;
          window.ROGUE3D.mount(mount, {
            tokens: VIEWER_TOKENS,
            build: function (THREE, scene, camera, colors) {
              return buildSpriteScene(THREE, scene, camera, colors, image);
            }
          });
        };
        image.onerror = function () { /* texture failure → the static <img> stays, silently */ };
        image.src = src;
      };
      window.ROGUE3D.load().then(function (ok) {
        if (ok) start();
      });
    }

    /* --- the species detail view ------------------------------------------ */

    function statRowsHtml(stats) {
      return STAT_ROWS.map(function (row) {
        var value = Number(stats ? stats[row[0]] : NaN);
        if (!Number.isFinite(value) || value < 0) value = 0;
        var width = Math.min(100, (value / 255) * 100);
        return (
          '<div class="dex-stat">' +
          '<span class="dex-stat__label">' + row[1] + '</span>' +
          '<div class="dex-stat__bar" aria-hidden="true"><span class="dex-stat__fill" style="width:' + width.toFixed(1) + '%"></span></div>' +
          '<span class="dex-stat__value">' + value + '</span>' +
          '</div>'
        );
      }).join('');
    }

    /**
     * The detail's Details rows: SPLIT by what a form can own (issue #179 /
     * PR 7 D4). Height and Weight are read through entryField(): the data
     * carries them per form (Mega Charizard X is 1.7 m / 110.5 kg), so a form
     * detail states the FORM's measurements. Catch rate, Gender, Egg groups
     * and Base EXP are SPECIES-ONLY facts: no form in the data carries any
     * of them, so they stay on the record and are read version-scoped.
     * Splitting them is what keeps the row honest: reading all six off the
     * record would print the species' weight under the form's name, and
     * reading all six through the entry would be identical anyway (a form
     * has none of the four species fields to inherit from).
     */
    function metaHtml(entry) {
      var record = entry.record;
      var num = function (v) {
        var n = Number(v);
        return Number.isFinite(n) ? String(n) : 'n/a';
      };
      var egg = Array.isArray(dexVariant(record, 'eggGroups')) ? dexVariant(record, 'eggGroups') : [];
      var rows = [
        ['Catch rate', num(dexVariant(record, 'catchRate'))],
        ['Height', entryField(entry, 'height') || 'n/a'],
        ['Weight', entryField(entry, 'weight') || 'n/a'],
        ['Gender', dexVariant(record, 'gender') || 'n/a'],
        ['Egg groups', egg.join(', ') || 'n/a'],
        ['Base EXP', num(dexVariant(record, 'baseExp'))]
      ];
      return rows
        .map(function (r) {
          return (
            '<div class="dex-meta__row"><span class="dex-meta__label">' +
            ROGUE.esc(r[0]) +
            '</span><span class="dex-meta__value">' +
            ROGUE.esc(r[1]) +
            '</span></div>'
          );
        })
        .join('');
    }

    /**
     * The evolution line: prev / current / next. Each neighbor is a
     * hash link to its own detail (#rec-pokedex-<id>) beside its mono
     * method caption; a neighbor that does not exist in the active
     * build (e.g. a Gen 4 pre-ev of a Vanilla species) renders as a
     * plain, non-link cell instead of a dead link. The data shape
     * (issue #97): { prev?: {id, method, form?}, evos?: [{id, method,
     * form?}] }: the record's own cell renders once, then one
     * .dex-evo__branch row per branch, each row stating its direction
     * (issue #178): the `evos` rows read “→ Evolves into”, the `prev` row
     * “← Evolves from”. evos are the branches the in-game
     * Pokédex shows after the game's own rewrite pass, so a species can
     * carry several (Eevee's eight), and the same method can appear
     * twice with different targets (Kubfu's two stones). `form` names
     * the target's form (Quilava's Hisuian Typhlosion, Galarian Yamask
     * as Runerigus' pre-ev) and arrives RAW: this function owns the
     * escaping, because the same value is also the input to
     * ROGUE.formKey() and an already-escaped name would slug wrongly
     * (measured over data/pokedex.json: exactly one of the 113 form-named
     * cells holds an HTML-escapable character, and feeding the ESCAPED
     * string to formKey would corrupt its key: the cell on `sirfetchd`'s
     * detail targeting `farfetchd`'s "Galarian Farfetch'd (Galarian)"
     * slugs `farfetchd~galarian-farfetch-d-galarian` from the raw name but
     * `farfetchd~galarian-farfetch-39-d-galarian` from the escaped one:
     * `&#39;` contributes a stray `-39-` run. No cell's raw slug contains
     * `39`, so the corrupted key can never be produced by the raw path).
     *
     * The deep link follows issue #179 / PR 7 D7: a form-named cell links
     * the FORM's OWN entry (`entryIndex[ROGUE.formKey(id, form)]`) when the
     * active build carries that entry, and keeps today's behaviour
     * otherwise: the record link when the record is in the build, the
     * non-link `.dex-evo__cell--absent` span when it is not. Measured over
     * the 113 form-named cells under EX (a form entry = the TARGET record is
     * in the build AND the named form is `functional`): 81 gain a form link,
     * 32 keep a record link, 0 render as an absent span. A fallback cell is
     * one whose TARGET record carries the named form but not as a
     * `functional` entry: read the three below as TARGET -> form name:
     * dudunsparce -> "Dudunsparce (Three Segment)",
     * gastrodon -> "Gastrodon (East Sea)",
     * maushold -> "Maushold (Family Of Four)" (the owning detail is not the
     * target: the first two render on `dunsparce`'s and `shellos`'s details
     * respectively). Under Vanilla every overlay carries `forms: []`, so no
     * form entry exists there and every one of these cells falls back to a
     * record link automatically: a strict no-op.
     */
    function evoCellHtml(id, formName) {
      var rec = byId[id];
      if (!rec) return '';
      // a form-targeted branch (issue #97) shows the form's display name:
      // exactly the target record's forms entry
      var name = ROGUE.esc(formName || dexVariant(rec, 'name'));
      var inBuild = rec.versions && rec.versions.indexOf(ROGUE.version) !== -1;
      if (inBuild) {
        // one entryIndex lookup, keyed by THE ONE key (issue #179 D7): the
        // FORM's own entry when the build has one, the record's base entry
        // when the target form is not an entry (not functional) at all
        var entry = formName ? entryIndex[ROGUE.formKey(id, formName)] : null;
        var key = entry ? entry.key : id;
        return '<a class="dex-evo__cell dex-evo__link" href="#' + ROGUE.esc(ROGUE.recId('pokedex', key)) + '"><span class="dex-evo__name">' + name + '</span></a>';
      }
      return '<span class="dex-evo__cell dex-evo__cell--absent"><span class="dex-evo__name">' + name + '</span></span>';
    }

    /** One .dex-evo__branch row (issue #178): the direction label FIRST,
     *  then the branch's own bits: the forward row reads label, caption,
     *  cell; the prev row keeps its cell first (label, cell, caption), the
     *  pre-evolution sitting beside the label that names it. The label
     *  STATES the direction (“→ Evolves into” / “← Evolves from”,
     *  uppercased by CSS, source case in the DOM) and holds the row's ONLY
     *  arrow: `.dex-evo__method` is a bare caption, which is what stops a
     *  terminal species' or form's prev-only row from reading as a forward
     *  evolution. When the branch's entry carries a form (issue #97:
     *  Hisuian Typhlosion, Basculegion (Male), ...), the cell shows that
     *  form's name instead of the record's. */
    function evoBranchHtml(evo, isPrev) {
      var dirClass = isPrev ? 'dex-evo__dir dex-evo__dir--from' : 'dex-evo__dir dex-evo__dir--into';
      var dirText = isPrev ? '\u2190 Evolves from' : '\u2192 Evolves into';
      var dirLabel = '<span class="' + dirClass + '">' + dirText + '</span>';
      var caption = evo && typeof evo.method === 'string' ? '<span class="dex-evo__method">' + ROGUE.esc(evo.method) + '</span>' : '';
      // the RAW form name: evoCellHtml owns the escaping and also feeds the
      // value to ROGUE.formKey() (issue #179 D7), so escaping it here would
      // corrupt the key it resolves
      var formName = evo && typeof evo.form === 'string' ? evo.form : '';
      var cell = evoCellHtml(evo.id, formName);
      /* no wrappers: .dex-evo__branch stays a direct child of .dex-evo (the
       * detail-nav's and the UI suite's :scope > selectors read it there) */
      var bits = isPrev ? [dirLabel, cell, caption] : [dirLabel, caption, cell];
      return '<div class="dex-evo__branch">' + bits.join('') + '</div>';
    }

    /** The branch rows for an evo value: the ONE renderer both call sites
     *  share (the record's Evolutions field and the per-form evo lines), so
     *  the row copy and DOM are identical in both and never branch on the
     *  version (the form half is EX-only by DATA: a Vanilla overlay carries
     *  forms: []).
     *
     *  Known limitation (issue #178): Alcremie's 14 name-only functional forms
     *  get no evo row because the extractor's prev fixpoint can only claim a form
     *  that has a species entry to match against: a derivation gap, not a
     *  render one. */
    function evoRowsHtml(evo) {
      var rows = [];
      if (evo && Array.isArray(evo.evos)) {
        evo.evos.forEach(function (e) {
          if (e && e.id) rows.push(evoBranchHtml(e, false));
        });
      }
      if (evo && evo.prev && evo.prev.id) rows.push(evoBranchHtml(evo.prev, true));
      return rows.join('');
    }

    /**
     * The Evolutions field for one ENTRY (issue #179 / PR 7 D4): the entry's
     * own `evo` (a form carries branches of its own: Basculin
     * (White-Striped), Alolan Rattata (Alolan), and Mega Charizard X
     * carries NONE, so this returns '' and the detail renders no Evolutions
     * chip at all, which is correct rather than a missing field), and the
     * current cell is the ENTRY's display name. '' when the entry has no
     * evo or no branch row renders: the strip's chip guard mirrors it.
     */
    function evoHtml(entry) {
      var evo = entryField(entry, 'evo');
      if (!evo || typeof evo !== 'object') return '';
      var rows = evoRowsHtml(evo);
      if (!rows) return '';
      var current = '<span class="dex-evo__cell dex-evo__cell--current"><span class="dex-evo__name">' + ROGUE.esc(entry.name) + '</span></span>';
      /* id="dex-f-evos": the detail strip's Evolutions chip jump
       * target (JS-only, never a hash anchor) */
      return '<div class="dex-species__field" id="dex-f-evos"><span class="field-label">Evolutions</span><div class="dex-evo">' + current + rows + '</div></div>';
    }

    /* The abilities field (issue #99): one .dex-ability block per
     * ability: the display-face name + the in-game description from the
     * active build's catalog (catalog.vanilla under Vanilla); an ability
     * with no catalog entry renders its name only, never a fake "n/a".
     * The in-game display loop (src/rogue_pokedex.c) prints each slot
     * only when it is non-empty AND differs from the RAW previous slot
     * (it sets prevAbility unconditionally, empty slots included), so
     * consecutive duplicates (the 3-slot table's triple repeats: mostly
     * Mega forms) render once here too, and a name repeated across an
     * empty slot still renders both times. */
    function abilitiesHtml(abilities) {
      if (!abilities.length) return '<span class="dex-moves__none">None</span>';
      var kept = [];
      var prev = null; /* the raw previous slot (ABILITY_NONE initially) */
      abilities.forEach(function (a) {
        if (a && a !== prev) kept.push(a);
        prev = a;
      });
      return (
        kept
          .map(function (a) {
            var desc = abilityDesc(a);
            return (
              '<div class="dex-ability">' +
              '<span class="dex-ability__name">' + ROGUE.esc(a) + '</span>' +
              (desc ? '<span class="dex-ability__desc">' + ROGUE.esc(desc) + '</span>' : '') +
              '</div>'
            );
          })
          .join('')
      );
    }

    /* The three move groups (issue #99): one contract .table per group:
     * Move / Type / Pow / Acc / PP / Effect. Each row carries the active
     * build's catalog entry (moveEntry: catalog.vanilla under Vanilla);
     * cells the catalog lacks render "n/a", never a fabricated stat. The
     * Move cell's mono level tag is the Level Up group's `Lv n` (level 0 →
     * `(Evo)` per the moves prose); Type is a ROGUE.typeChip (the coloured
     * .chip--<type>, issue #173: Mystery/Stellar moves stay the neutral
     * .chip); Pow/Acc/PP are mono
     * <code> values. The html-flagged columns are pre-escaped here. */
    var MOVE_COLUMNS = [
      { key: 'move', label: 'Move', html: true },
      { key: 'type', label: 'Type', html: true },
      { key: 'pow', label: 'Pow', html: true },
      { key: 'acc', label: 'Acc', html: true },
      { key: 'pp', label: 'PP', html: true },
      { key: 'effect', label: 'Effect' }
    ];
    function moveRowHtml(name, level) {
      var entry = moveEntry(name);
      var levelTag = level === null ? '' : level > 0 ? '<code>Lv ' + level + '</code>' : '<code>(Evo)</code>';
      var num = function (v) {
        return typeof v === 'number' ? '<code>' + v + '</code>' : 'n/a';
      };
      return {
        move: ROGUE.esc(name) + (levelTag ? ' ' + levelTag : ''),
        type: entry && entry.type ? ROGUE.typeChip(entry.type) : 'n/a',
        pow: num(entry ? entry.power : null),
        acc: num(entry ? entry.accuracy : null),
        pp: num(entry ? entry.pp : null),
        effect: entry && entry.effect ? entry.effect : 'n/a'
      };
    }
    /* The .dex-moves box carries id="dex-f-moves": the detail strip's
     * Moves chip jump target (the dex-f-* ids are JS-only:
     * getElementById + scrollIntoView, never hash anchors). */
    function movesHtml(moves) {
      var m = moves && typeof moves === 'object' ? moves : {};
      var levelUpRows = (Array.isArray(m.levelUp) ? m.levelUp : []).map(function (p) {
        var name = Array.isArray(p) ? p[0] : p;
        /* level 0 marks moves learned on evolving (the moves prose) */
        var level = Array.isArray(p) && typeof p[1] === 'number' ? p[1] : 0;
        return moveRowHtml(name, level);
      });
      var groupTable = function (rows) {
        return rows.length ? ROGUE.table(rows, MOVE_COLUMNS) : '<span class="dex-moves__none">None</span>';
      };
      return (
        '<div class="dex-moves" id="dex-f-moves">' +
        '<div class="dex-moves__group"><span class="field-label">Level Up</span>' +
        groupTable(levelUpRows) +
        '</div>' +
        '<div class="dex-moves__group"><span class="field-label">TM &amp; TR</span>' +
        groupTable((Array.isArray(m.tm) ? m.tm : []).map(function (n) {
          return moveRowHtml(n, null);
        })) +
        '</div>' +
        '<div class="dex-moves__group"><span class="field-label">Tutor</span>' +
        groupTable((Array.isArray(m.tutor) ? m.tutor : []).map(function (n) {
          return moveRowHtml(n, null);
        })) +
        '</div>' +
        '</div>'
      );
    }

    /* One detail field block. The optional third `id` is the detail
     * strip's jump target (the dex-f-* ids: JS-only, never hash
     * anchors). */
    function fieldBlock(label, inner, id) {
      return (
        '<div class="dex-species__field"' +
        (id ? ' id="' + id + '"' : '') +
        '><span class="field-label">' +
        label +
        '</span>' +
        inner +
        '</div>'
      );
    }

    /**
     * One .dex-form block (issue #85): the form's sprite: a
     * .dex-form__sprite img whose src is formSpriteSrc(form, record)
     * (the form's own <formEntryId>.png, else the base record's
     * sprite): then the display-face form name, the form's type
     * chips (deduped the same way as the base types), its stat rows:
     * the shared statRowsHtml() in the same .dex-stats box the base
     * stats use, so the BST row is last: its abilities (the in-game
     * display rule mirrored by the shared abilitiesHtml(): consecutive
     * duplicates render once), its
     * height/weight in the base meta's mono treatment, and its
     * Pokédex text. A name-only form (a rogue-only custom form with
     * no species entry and no per-form data) renders as a plain
     * sprite+name row (the sprite is the base record's there), no
     * empty stat block or chip rows. alt="" on the sprite: it is
     * decorative, the form name is the adjacent text.
     */
    function formHtml(f, record) {
      var name = f && typeof f.name === 'string' ? f.name : '';
      var sprite = formSpriteSrc(f, record);
      var types = [];
      (Array.isArray(f && f.types) ? f.types : []).forEach(function (t) {
        if (typeof t === 'string' && types.indexOf(t) === -1) types.push(t);
      });
      var abilities = Array.isArray(f && f.abilities) ? f.abilities : [];
      var stats = f && f.stats && typeof f.stats === 'object' ? f.stats : null;
      var height = f && typeof f.height === 'string' ? f.height : '';
      var weight = f && typeof f.weight === 'string' ? f.weight : '';
      var description = f && typeof f.description === 'string' ? f.description : '';

      /* name-only form (no per-form data): a plain sprite+name row
       * (the form has no art of its own, so the sprite is the base
       * record's) */
      if (!types.length && !stats && !abilities.length && !height && !weight && !description) {
        return (
          '<div class="dex-form dex-form--plain">' +
          spriteImg(sprite, 'dex-form__sprite', 'width="128" height="128" alt=""') +
          '<h3 class="dex-form__name">' +
          ROGUE.esc(name) +
          '</h3>' +
          '</div>'
        );
      }

      var html =
        '<div class="dex-form">' +
        spriteImg(sprite, 'dex-form__sprite', 'width="128" height="128" alt=""') +
        '<h3 class="dex-form__name">' +
        ROGUE.esc(name) +
        '</h3>';
      if (types.length) html += '<div class="chip-row">' + types.map(ROGUE.typeChip).join('') + '</div>';
      if (stats) html += '<div class="dex-stats">' + statRowsHtml(stats) + '</div>';
      if (abilities.length) html += abilitiesHtml(abilities);
      if (height || weight) {
        html +=
          '<div class="dex-form__meta">' +
          (height
            ? '<div class="dex-meta__row"><span class="dex-meta__label">Height</span><span class="dex-meta__value">' +
              ROGUE.esc(height) +
              '</span></div>'
            : '') +
          (weight
            ? '<div class="dex-meta__row"><span class="dex-meta__label">Weight</span><span class="dex-meta__value">' +
              ROGUE.esc(weight) +
              '</span></div>'
            : '') +
          '</div>';
      }
      if (description) html += '<p class="dex-desc">' + ROGUE.esc(description) + '</p>';
      /* the form's own evolution branches (issue #97): the runtime
       * rewrite is keyed by the species value held, so a form like
       * Basculin (White Striped) or Galarian Yamask carries branches
       * of its own; the block's name is the implicit center, so only
       * the branch rows render (no current cell), and every row states
       * its own direction (issue #178), which is what lets a terminal
       * form's prev-only block read as a pre-evolution instead of an
       * evolution the form never undergoes */
      var formEvoRows = f && f.evo && typeof f.evo === 'object' ? evoRowsHtml(f.evo) : '';
      if (formEvoRows) html += '<div class="dex-form__evo"><span class="field-label">Evolutions</span><div class="dex-evo">' + formEvoRows + '</div></div>';
      html += '</div>';
      return html;
    }

    /** The Forms field: one .dex-form block per structured form (issue #85). */
    function formsHtml(forms, record) {
      return (
        '<div class="dex-forms">' +
        forms
          .map(function (f) {
            return formHtml(f, record);
          })
          .join('') +
        '</div>'
      );
    }

    /**
     * The detail's prev/next strip (issue #86, re-keyed by issue #179 /
     * PR 7 D6): the neighbours in the active version's ENTRY list: the
     * same `entries` buildEntries() produces and the grid pages: walked
     * with `entries.indexOf(entry)`, so the strip's neighbours ARE the
     * grid's own neighbours. That is a coherence fix, not merely a scope
     * item: the grid has listed a record's functional forms inline since
     * #174 while this strip jumped over them, so the two orders disagreed.
     * Measured consequence on the page-1 fixtures: NEXT from base
     * Charizard is now Mega Charizard X, where it used to be Squirtle
     * (Charmeleon is Charizard's PREV and did not move). From a FORM the
     * strip finally moves within the record: PREV/NEXT from Mega Charizard X are Charizard and
     * Mega Charizard Y: which is what makes a FORM detail navigable at all
     * without going back to the grid. It can never leave the build: the
     * form entries `entries` carries are exactly the `functional` ones, so a
     * non-functional form's name stays a grid label and never becomes a
     * neighbour. Under Vanilla `entries` is base-entries-only (every overlay
     * carries `forms: []`), so the pinned 386-entry list and the "deoxys is
     * last, empty NEXT slot" end-of-list behaviour are unchanged.
     *
     * Each neighbour is a plain hash link (#rec-pokedex-<entryKey>): the
     * existing hashchange routing re-renders the detail without a page
     * load: a mono label (arrow + "Prev"/"Next" + the neighbour's #NNN
     * dexNum, the trailing arrow on the next side) + the neighbour's own
     * display name in its own span: pages.css makes the name the ellipsis
     * point at 360px (the full name stays in the link's title attribute).
     * At the ends of the entry list the missing side renders as an empty
     * slot, so the strip keeps its two-sided layout. This is the issue #49
     * navigation: the strip's second job is to carry a reader across a form
     * boundary (#179).
     */
    function dexNavHtml(entry) {
      var idx = entries.indexOf(entry);
      if (idx === -1) return '';
      var link = function (neighbour, dir) {
        var name = ROGUE.esc(neighbour.name);
        var label = dir === 'prev' ? '&larr; Prev\u00A0\u00A0#' + neighbour.dexNum : 'Next\u00A0\u00A0#' + neighbour.dexNum;
        var tail = dir === 'next' ? '<span class="dex-nav__label">&rarr;</span>' : '';
        return (
          '<a class="dex-nav__link dex-nav__link--' +
          dir +
          '" href="#' +
          ROGUE.esc(ROGUE.recId('pokedex', neighbour.key)) +
          '" title="' +
          name +
          '">' +
          '<span class="dex-nav__label">' +
          label +
          '</span><span class="dex-nav__name">' +
          name +
          '</span>' +
          tail +
          '</a>'
        );
      };
      var slot = function (neighbour, dir) {
        return neighbour ? link(neighbour, dir) : '<span class="dex-nav__end" aria-hidden="true"></span>';
      };
      return (
        '<nav class="dex-nav" aria-label="Adjacent species in dex order">' +
        slot(idx > 0 ? entries[idx - 1] : null, 'prev') +
        slot(idx < entries.length - 1 ? entries[idx + 1] : null, 'next') +
        '</nav>'
      );
    }

    /**
     * The whole species detail for one ENTRY (issue #179 / PR 7 D4: D6's
     * record-keyed detail is REVERSED). Every field is read from the ONE
     * source that owns it, and the split is deliberate, field by field:
     *
     *   THE ENTRY (a functional form carries its own value for each):
     *     <h2> name · head type chips · sprite + alt (head AND the 3D
     *     viewer's src) · the Type-matchups field · the Base-stat bars ·
     *     the stat radar · Details' Height + Weight · the Pokédex text ·
     *     Abilities · Evolutions (the entry's own branches + its own name
     *     as the current cell)
     *   THE RECORD (species facts: no form in the data carries them):
     *     the version badge + #NNN chip · the category line · Catch rate /
     *     Gender / Egg groups / Base EXP · Moves · Forms · Included in ·
     *     Ride · Notes · source
     *
     * ⚠️ This function must be converted ATOMICALLY. Reading half the fields
     * off the entry and half off the record is not a partial state of this
     * change: it is a NEW self-contradiction of exactly the kind this
     * change exists to remove (a form's stat bars above a record's matchup
     * readout, or the form's name over the species' sprite). If you touch one
     * read here, check every row of the split above.
     *
     * A BASE entry has `form === null`, so every entry read below is exactly
     * the record's version-scoped value (entryField's docblock): which is
     * what keeps the base detail's markup identical.
     */
    function speciesSection(entry) {
      var record = entry.record;
      var name = entry.name;
      var category = dexVariant(record, 'category');
      var description = entryField(entry, 'description');
      var stats = entry.stats;
      var abilities = Array.isArray(entryField(entry, 'abilities')) ? entryField(entry, 'abilities') : [];
      var moves = dexVariant(record, 'moves');
      var forms = Array.isArray(dexVariant(record, 'forms')) ? dexVariant(record, 'forms') : [];
      var ride = Array.isArray(dexVariant(record, 'ride')) ? dexVariant(record, 'ride') : [];
      var notes = Array.isArray(dexVariant(record, 'notes')) ? dexVariant(record, 'notes') : [];
      var variants = dexVariant(record, 'dexVariants');

      /* the in-game representation repeats a mono type twice (type1 ==
       * type2 under Vanilla): display the distinct types only. The ENTRY's
       * types (D4/D5): a differently-typed form's head shows the FORM's
       * typing, which is the cause the matchup field below states as its
       * effect. */
      var types = [];
      (Array.isArray(entry.types) ? entry.types : []).forEach(function (t) {
        if (typeof t === 'string' && types.indexOf(t) === -1) types.push(t);
      });

      var html = '<section class="section" id="dex-species">';
      html += '<a class="dex-back" href="#dex-overview">\u2190 Back to the dex</a>';
      /* the article's id IS the entry key's anchor (D1): the same string as
       * the tile href, `data-dex-entry` and `state.selection`, so the deep
       * link, the scroll target and the selection can never disagree */
      html += '<article class="dex-species" id="' + ROGUE.esc(ROGUE.recId('pokedex', entry.key)) + '">';

      html +=
        '<div class="dex-species__head">' +
        /* .dex-viewer is the sprite box AND the 3D viewer's mount (issue
         * #79): the static <img> inside stays as the no-WebGL /
         * texture-failure fallback layer; the box geometry is unchanged,
         * so the canvas (when present) occupies the exact same box */
        '<div class="dex-viewer">' +
        spriteImg(entry.spriteSrc, 'dex-species__sprite', 'alt="' + ROGUE.esc(name) + '" width="128" height="128"') +
        '</div>' +
        '<div class="dex-species__id">' +
        '<h2>' + ROGUE.esc(name) + '</h2>' +
        '<div class="dex-species__badges">' + ROGUE.badge(record) + '<span class="chip">#' + record.dexNum + '</span></div>' +
        (types.length ? '<div class="chip-row dex-species__types">' + types.map(ROGUE.typeChip).join('') + '</div>' : '') +
        (category ? '<p class="dex-species__category">' + ROGUE.esc(category) + '</p>' : '') +
        '</div>' +
        '</div>';

      /* The prev/next strip (issue #86) sits directly under the head,
       * so the neighbouring species are reachable without scrolling
       * back to the grid or the page top. */
      html += dexNavHtml(entry);

      /* The detail's OWN .section-nav strip (reopened #98: the owner
       * had to scroll through up to 292 move rows to see a species'
       * forms): one action chip (button.chip[data-target="dex-f-…"]:
       * ROGUE.sectionNav's `target` item, NO anchors) per PRESENT
       * section, in body order, built from the same computed values
       * the body below renders (the guards mirror the render guards,
       * so a chip never points at an absent field: the issue-#179
       * Type matchups chip is first and UNCONDITIONAL: its field always
       * renders, degenerate chart included). The jump is
       * bindDetailNav's ONE delegated click listener (scrollIntoView,
       * no behavior arg, the CSS-gated motion): the hash is NEVER
       * written (the detail's hash contract is #rec-pokedex-<entryKey>;
       * any other hash would drop back to the overview). A child of the
       * article → sticky across the whole detail. */
      var evoField = evoHtml(entry);
      var detailNavItems = [
        { id: 'dex-f-matchups', label: MATCH_COPY.label, target: 'dex-f-matchups' },
        { id: 'dex-f-stats', label: 'Base stats', target: 'dex-f-stats' },
        { id: 'dex-f-abilities', label: 'Abilities', target: 'dex-f-abilities' }
      ];
      if (evoField) detailNavItems.push({ id: 'dex-f-evos', label: 'Evolutions', target: 'dex-f-evos' });
      if (forms.length) detailNavItems.push({ id: 'dex-f-forms', label: 'Forms', target: 'dex-f-forms' });
      detailNavItems.push(
        { id: 'dex-f-moves', label: 'Moves', target: 'dex-f-moves' },
        { id: 'dex-f-variants', label: 'Included in', target: 'dex-f-variants' }
      );
      if (ride.length) detailNavItems.push({ id: 'dex-f-ride', label: 'Ride', target: 'dex-f-ride' });
      if (notes.length) detailNavItems.push({ id: 'dex-f-notes', label: 'Notes', target: 'dex-f-notes' });
      html += ROGUE.sectionNav(detailNavItems, 'Species page sections');

      html += '<div class="dex-species__body">';
      /* The type matchups field LEADS the detail (issue #179 / D5): the
       * head's type chips above are the CAUSE and this readout is the
       * EFFECT, so the answer travels with the Pok\u00E9mon instead of living
       * in an overview section that is hidden the moment one opens a
       * species. Static: no event binding (only the lens's type buttons
       * are interactive), and the strip's first chip jumps to it. */
      html += fieldBlock(MATCH_COPY.label, speciesMatchHtml(entry), 'dex-f-matchups');
      html += fieldBlock('Base stats', '<div class="dex-stats">' + statRowsHtml(stats) + '</div>', 'dex-f-stats');
      /* the issue-#100 stat radar (PR 4b): under the stat bars, per
       * the plan: the 6-axis spider of this ENTRY's stats (D4: the same
       * read as the bars above it), with the compare typeahead
       * (issue #110, species-keyed) */
      html += radarHtml(entry);
      html += fieldBlock('Details', '<div class="dex-meta">' + metaHtml(entry) + '</div>');
      if (description) html += '<p class="dex-desc">' + ROGUE.esc(description) + '</p>';
      html += fieldBlock('Abilities', abilitiesHtml(abilities), 'dex-f-abilities');
      html += evoField;
      /* the structured forms field sits ABOVE the move groups
       * (reopened #98: seeing the forms must not require scrolling
       * through the move tables); id="dex-f-forms" serves the strip's
       * Forms chip */
      if (forms.length) html += fieldBlock('Forms', formsHtml(forms, record), 'dex-f-forms');
      html += movesHtml(moves);
      html += fieldBlock(
        'Included in',
        variants === 'all'
          ? '<div class="chip-row">' + ROGUE.chip(variantCount() ? 'All ' + variantCount() + ' variants' : 'All variants') + '</div>'
          : '<div class="chip-row">' + (Array.isArray(variants) ? variants : []).map(ROGUE.chip).join('') + '</div>',
        'dex-f-variants'
      );
      if (ride.length) html += fieldBlock('Ride', '<div class="chip-row">' + ride.map(ROGUE.chip).join('') + '</div>', 'dex-f-ride');
      if (notes.length) {
        html += fieldBlock(
          'Notes',
          '<ul class="dex-notes">' + notes.map(function (n) {
            return '<li>' + ROGUE.esc(n) + '</li>';
          }).join('') + '</ul>',
          'dex-f-notes'
        );
      }
      if (record.source) html += '<p class="card__source">' + ROGUE.citeHtml(record.source) + '</p>';
      html += '</div></article></section>';
      return html;
    }

    /* --- rendering ---------------------------------------------------------
     * render() rebuilds main wholesale (load, version change, selection
     * change); updateBrowse() refreshes only the grid / count line /
     * pager, so a keystroke in the search input keeps its focus. */

    function render() {
      var main = document.querySelector('main');
      if (!main) return;
      /* re-scope the listing to the active version (load, hashchange
       * and version re-renders all funnel through render; the entry
       * list is version-scoped). The fresh main.innerHTML below drops
       * the old grid and its tooltip node, so close the tooltip first
       * (its tile is about to go away). */
      hideTip();
      entries = buildEntries();
      /* indexEntries() MUST stay before selectedEntry(): the selection
       * resolves through the index and nothing else (D2) */
      indexEntries();
      var selected = selectedEntry();
      var title = ((site.pages || {}).pokedex || {}).title || 'Pokédex';

      var html = '<h1>' + ROGUE.esc(title) + '</h1>';
      html += '<div id="dex-overview"' + (selected ? ' hidden' : '') + '>';
      /* Grid-first (issue #86): the dex is the first thing on the page
       *: the browse section (bar + grid) leads and the five prose
       * blocks follow (their ids stay intact, so the search palette's
       * same-page Enter still scrolls to them). */
      html += browseSection();
      /* The issue-#179 type-matchup lens sits here, immediately after the
       * browse grid and BEFORE the prose blocks (D5): the feature is the
       * Pokedex's answer, not a footnote 80–90% down the page. Its section id
       * is unchanged, so every deep link and the overview strip's chip still
       * land on it: the strip's chip order follows this DOM order. */
      html += matchLensSection();
      html += (Array.isArray(data.prose) ? data.prose : []).map(proseBlockHtml).join('');
      html += '</div>';
      if (selected) html += speciesSection(selected);

      main.innerHTML = html;
      /* measure the sticky offsets BEFORE anything scrolls: a
       * load-time deep link's panel.scrollIntoView() below must see
       * the measured clearances (the pre-measurement CSS fallbacks
       * err lower: the deep link would land tucked under the header
       * on the first render otherwise). Every render re-measures so
       * the values track the bar / strips as the detail opens and
       * closes: a hidden bar or strip has offsetHeight 0 and its
       * guard keeps the last visible value. */
      setBrowseTop();
      bindToolbar();
      bindTip();
      /* The issue-#179 lens binds UNCONDITIONALLY, exactly as the deleted
       * typechart binding did: the overview renders on every pass (hidden:
       * but present: while a detail is open), so the lens is in the DOM and
       * must be bound every pass or it dies after the first detail opens.
       * The per-species matchup field needs NO binding at all: it is static
       * markup; do not add one "for consistency". The radar exists only while
       * a detail is open. */
      bindLens();
      if (selected) bindRadar(selected);
      if (selected) bindDetailNav();
      /* The browse end state stays fresh even while the detail is open
       * (the overview is hidden, not unrendered): returning to it shows
       * the current count line and grid page immediately. */
      updateBrowse();
      if (selected) {
        /* the ENTRY's own anchor (D1): the same key the tile linked and
         * the hash carried, so the scroll target can never be a different
         * entry's article. getElementById, never a CSS selector: a form key
         * contains `~`, a combinator (ROGUE.formKey's docblock). */
        var panel = document.getElementById(ROGUE.recId('pokedex', selected.key));
        if (panel) {
          /* the form-sprite fallback (DESIGN.md §6): the extractor
           * gates every form file's presence, but a sprite that is
           * ever missing hides itself (img.hidden) instead of
           * breaking its row: the error event does not bubble, so
           * the one delegated listener sits on the panel in the
           * capture phase (a fresh panel exists per render) */
          panel.addEventListener(
            'error',
            function (e) {
              var t = e.target;
              if (t && t.classList && t.classList.contains('dex-form__sprite')) t.hidden = true;
            },
            true
          );
        }
        if (panel) panel.scrollIntoView();
        mountViewer(selected);
      } else {
        disposeViewer();
      }
    }

    /** The live end state of the overview: grid tiles, count line, empty
     *  note and pager: recomputed from the current filters. */
    function updateBrowse() {
      var grid = document.getElementById('dex-grid');
      var count = document.getElementById('dex-count');
      var empty = document.getElementById('dex-empty');
      var pager = document.getElementById('dex-pager');
      if (!grid || !count || !pager) return;

      var list = filteredList();
      var pages = Math.max(1, Math.ceil(list.length / pageSize));
      if (state.page > pages) state.page = pages;
      if (state.page < 1) state.page = 1;
      var slice = list.slice((state.page - 1) * pageSize, state.page * pageSize);
      var q = state.query.trim();

      grid.innerHTML = slice.map(dexTile).join('');
      grid.hidden = slice.length === 0;
      /* the tiles are fresh: the tooltip's old tile is gone (and a
       * removed element's focusout never reaches the grid), so close it */
      hideTip();
      if (empty) {
        empty.hidden = slice.length !== 0;
        empty.textContent = q
          ? 'No entries match \u201C' + q + '\u201D.'
          : state.type !== 'all'
            ? 'No ' + ROGUE.versionLabel(ROGUE.version) + ' ' + ROGUE.esc(state.type) + '-type entries in ' + ROGUE.esc(state.region) + '.'
            : state.variant !== 'all'
              ? 'No ' + ROGUE.versionLabel(ROGUE.version) + ' entries in ' + state.region + ' under ' + state.variant + '.'
              : 'No ' + ROGUE.versionLabel(ROGUE.version) + ' entries in ' + state.region + '.';
      }
      count.textContent = list.length + ' entries \u00B7 page ' + state.page + ' of ' + pages;
      pager.innerHTML = pagerInner(pages);
      bindBrowse();

      /* The region chips' pressed state follows state.region (issue
       * #91): the full render generates the initial aria-pressed with
       * this SAME comparison, and this sync keeps the click-driven
       * refresh (which re-renders only grid/count/pager) in step: the
       * indicator moves with the filter. */
      document.querySelectorAll('.dex-filter__btn').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-region') === state.region));
      });

      /* The active-filter summary follows the same state (ADR-0024):
       * rendered from the single activeFilterSummary() helper here
       * exactly as browseSection() renders it on a full render, and
       * hidden when every filter is default. The Filters toggle's
       * aria state is deliberately NOT touched here — a pick must
       * leave the panel as the player left it. */
      var summaryEl = document.querySelector('.dex-active-filters');
      if (summaryEl) {
        var summary = activeFilterSummary();
        summaryEl.textContent = summary;
        summaryEl.hidden = !summary;
      }
    }

    /* Listeners on the parts updateBrowse() replaces: the pager buttons
     * and the lazy-sprite onerror → placeholder fallback. */
    function bindBrowse() {
      document.querySelectorAll('#dex-pager .dex-pager__btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var pages = Math.max(1, Math.ceil(filteredList().length / pageSize));
          var next = state.page + (btn.getAttribute('data-dex-page') === 'next' ? 1 : -1);
          if (next < 1 || next > pages || next === state.page) return;
          state.page = next;
          updateBrowse();
        });
      });
      document.querySelectorAll('#dex-grid img.dex-tile__sprite').forEach(function (img) {
        img.addEventListener('error', function () {
          var tile = img.closest('.dex-tile');
          if (tile) tile.classList.add('dex-tile--placeholder');
          img.hidden = true;
        });
      });
    }

    /* --- issue-#171: the tile tooltip ------------------------------------
     * Hover or keyboard-focus a grid tile → the entry's quick overview:
     * the name + #NNN line, the ENTRY's own type chips (ROGUE.typeChip:
     * issue #173's colour-coded family; a form entry shows the FORM's
     * typing, never the base's: the entry model) and the six stat rows
     * + BST (mono, the entry's own stats). ONE shared node: the
     * .dex-tip sibling of #dex-grid (emitted by browseSection, recreated
     * with main on a full render): is re-keyed on every hover, so the
     * cost is bounded: 24 visible tiles, one tooltip node.
     *
     * The reveal is ONE delegated listener set on the STABLE #dex-grid
     * (the house typechart/radar idiom: static markup + data-* + one
     * listener): the grid ELEMENT survives updateBrowse()'s innerHTML
     * swaps (only its children are replaced), so bindTip runs once per
     * full render and never per swap, and updateBrowse() hides the
     * tooltip after each swap (its tile is gone, and a removed
     * element's focusout would not reach the grid anyway).
     *
     * Positioning is MEASURED, not pure CSS (the edge cases need
     * geometry): above the tile by default, flipped below when it would
     * clip the viewport top, clamped horizontally into the viewport:
     * the 8px edge margin (the max-width's 16px total) keeps the node
     * strictly inside the viewport at every width, so scrollWidth can
     * never exceed the viewport at 360px with a tip open on a
     * first-row/edge-column tile. A one-shot window scroll (capture) +
     * resize pair repositions the open tooltip: a wheel under the
     * cursor or the keyboard's focus-into-view scroll moves the tile
     * without any mouse event.
     *
     * Accessibility: the native `title` the base tile used to carry is
     * GONE (the tooltip supersedes it: native + custom must not double
     * up); the aria-labels carry the names (the form entry's since
     * issue #174), and the tooltip node is aria-hidden (the detail
     * page is the accessible path). Keyboard parity: the tiles are
     * links, and focusin/focusout on the grid give Tab the same reveal
     * (the base.css :focus-visible ring is untouched).
     */
    var tipTile = null; /* the .dex-tile the tooltip is currently on (null = closed) */
    var entryIndex = {}; /* data-dex-entry key → entry: rebuilt with `entries` in render() */

    /** Rebuild the data-dex-entry key → entry lookup (with `entries`). */
    function indexEntries() {
      entryIndex = {};
      for (var i = 0; i < entries.length; i++) entryIndex[entries[i].key] = entries[i];
    }

    /** The tooltip's content for one entry: the entry's OWN data. */
    function tipHtml(entry) {
      /* the in-game representation repeats a mono type twice: display
       * the distinct types only (the detail head's rule) */
      var types = [];
      (Array.isArray(entry.types) ? entry.types : []).forEach(function (t) {
        if (typeof t === 'string' && types.indexOf(t) === -1) types.push(t);
      });
      var html =
        '<div class="dex-tip__head">' +
        '<span class="dex-tip__name">' + ROGUE.esc(entry.name) + '</span>' +
        '<span class="dex-tip__num">#' + entry.dexNum + '</span>' +
        '</div>';
      if (types.length) html += '<div class="chip-row dex-tip__types">' + types.map(ROGUE.typeChip).join('') + '</div>';
      html +=
        '<div class="dex-tip__stats">' +
        STAT_ROWS
          .map(function (row) {
            var value = Number(entry.stats ? entry.stats[row[0]] : NaN);
            if (!Number.isFinite(value) || value < 0) value = 0;
            return (
              '<div class="dex-tip__stat' + (row[0] === 'total' ? ' dex-tip__stat--bst' : '') + '">' +
              '<span class="dex-tip__label">' + row[1] + '</span>' +
              '<span class="dex-tip__value">' + value + '</span>' +
              '</div>'
            );
          })
          .join('') +
        '</div>';
      return html;
    }

    /**
     * Position the content-set tooltip against tipTile's measured rect:
     * centred above the tile by default, flipped below when it would
     * clip the viewport top, clamped horizontally into the viewport.
     * The EDGE margin (16px total in the max-width) keeps the node
     * strictly inside the viewport at every width: 360px safe by
     * construction. Measured, never guessed (offsetWidth/Height +
     * getBoundingClientRect on the live node).
     *
     * The node is position:fixed, but a `position:fixed` element's
     * containing block is the viewport ONLY when no ancestor carries a
     * non-none transform: the house base-page-rise entrance (fill
     * `both`) leaves .page with an identity-matrix transform for the
     * page's life, which makes .page the containing block instead. So
     * the computed VIEWPORT coordinates are converted to the containing
     * block's local space (its live getBoundingClientRect) before they
     * are written. fixedContainingBlock() finds that ancestor by
     * inspecting the computed transform (null = plain-viewport block).
     */
    function positionTip() {
      var tip = document.getElementById('dex-tip');
      var tile = tipTile;
      if (!tip || !tile) return;
      var EDGE = 8; /* the viewport edge margin: half of the max-width's 16px total */
      var GAP = 8; /* the offset between the tooltip and its tile */
      var rect = tile.getBoundingClientRect();
      var vw = window.innerWidth;
      var vh = window.innerHeight;
      var tw = tip.offsetWidth;
      var th = tip.offsetHeight;
      var x = rect.left + rect.width / 2 - tw / 2;
      if (x < EDGE) x = EDGE;
      if (x + tw > vw - EDGE) x = vw - EDGE - tw;
      var y = rect.top - th - GAP; /* above the tile by default */
      if (y < EDGE) y = rect.bottom + GAP; /* flip below when it would clip the viewport top */
      if (y + th > vh - EDGE) y = vh - EDGE - th; /* keep the below case inside the viewport */
      var cb = fixedContainingBlock(tip); /* the transformed ancestor, or null (plain viewport) */
      var cbRect = cb ? cb.getBoundingClientRect() : { left: 0, top: 0 };
      tip.style.left = Math.round(x - cbRect.left) + 'px';
      tip.style.top = Math.round(y - cbRect.top) + 'px';
    }

    /** The nearest ancestor of el whose computed transform is not none:
     * the containing block el's position:fixed coordinates are applied
     * in (css-transforms: a non-none transform on any ancestor makes it
     * the containing block for fixed descendants, even an identity
     * matrix left over from a filled animation). Null when none exists
     * (the viewport is the containing block). */
    function fixedContainingBlock(el) {
      var n = el && el.parentElement;
      while (n) {
        var cs = window.getComputedStyle(n);
        if (cs.transform !== 'none' || cs.perspective !== 'none' || cs.filter !== 'none') return n;
        n = n.parentElement;
      }
      return null;
    }

    /** Open (or re-point) the tooltip on one tile's entry. */
    function showTip(tile) {
      var key = tile.getAttribute('data-dex-entry');
      var entry = key && entryIndex[key] ? entryIndex[key] : null;
      var tip = document.getElementById('dex-tip');
      if (!entry || !tip) {
        hideTip();
        return;
      }
      tipTile = tile;
      tip.innerHTML = tipHtml(entry);
      tip.setAttribute('aria-hidden', 'false');
      positionTip();
      tip.classList.add('dex-tip--on');
    }

    /** Close the tooltip (the hover/focus left the tile, or the grid was re-swapped). */
    function hideTip() {
      if (!tipTile) return;
      tipTile = null;
      var tip = document.getElementById('dex-tip');
      if (!tip) return;
      tip.classList.remove('dex-tip--on');
      tip.setAttribute('aria-hidden', 'true');
    }

    /** The .dex-tile under a delegated grid event target (null outside a tile). */
    function tileOf(el) {
      return el && el.closest ? el.closest('.dex-tile') : null;
    }

    /**
     * The delegated tooltip listeners on #dex-grid: bound ONCE per full
     * render (the grid element is fresh then; it survives
     * updateBrowse()'s innerHTML swaps, so never re-bound per swap).
     */
    function bindTip() {
      var grid = document.getElementById('dex-grid');
      if (!grid) return;
      grid.addEventListener('mouseover', function (e) {
        var tile = tileOf(e.target);
        if (tile && tile !== tipTile) showTip(tile);
      });
      grid.addEventListener('mouseout', function (e) {
        var tile = tileOf(e.target);
        if (tile && tile === tipTile && tileOf(e.relatedTarget) === tile) return; /* still inside the same tile */
        if (tile === tipTile) hideTip();
      });
      grid.addEventListener('focusin', function (e) {
        var tile = tileOf(e.target);
        if (tile) showTip(tile);
      });
      grid.addEventListener('focusout', function (e) {
        var tile = tileOf(e.target);
        if (tile && tile === tipTile && tileOf(e.relatedTarget) === tile) return;
        if (tile === tipTile) hideTip();
      });
    }

    /* Listeners on the toolbar (search input, region buttons, the
     * variant/sort/type selects): bound on the full render only; they
     * keep the input alive by refreshing just the browse end state
     * (updateBrowse), never re-rendering main. */
    function bindToolbar() {
      /* The Filters disclosure (ADR-0024, ≤820px): flips
       * state.filtersOpen, mirrors it on aria-expanded/aria-pressed
       * (the panel's visibility follows aria-expanded in CSS), then
       * re-measures the sticky offsets for the new bar height. */
      var filtersToggle = document.querySelector('.dex-filters__toggle');
      if (filtersToggle) {
        filtersToggle.addEventListener('click', function () {
          state.filtersOpen = !state.filtersOpen;
          filtersToggle.setAttribute('aria-expanded', String(state.filtersOpen));
          filtersToggle.setAttribute('aria-pressed', String(state.filtersOpen));
          setBrowseTop();
        });
      }
      var input = document.getElementById('dex-search');
      if (input) {
        input.value = state.query;
        input.addEventListener('input', function () {
          state.query = input.value;
          state.page = 1;
          updateBrowse();
        });
      }
      document.querySelectorAll('.dex-filter__btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.region = btn.getAttribute('data-region');
          state.page = 1;
          updateBrowse();
        });
      });
      var variant = document.getElementById('dex-variant');
      if (variant) {
        /* The selected option in the fresh markup comes from
         * state.variant; reading the value back makes the select
         * authoritative, so a value the current build's option list
         * lacks can never linger in state (it falls back to "all"). */
        state.variant = variant.value;
        variant.addEventListener('change', function () {
          state.variant = variant.value;
          state.page = 1;
          updateBrowse();
        });
      }
      var sort = document.getElementById('dex-sort');
      if (sort) {
        /* same read-back rule as the variant select: the fresh markup's
         * selected option comes from state.sort, and reading the value
         * back (normalized) makes the select authoritative */
        state.sort = normSort(sort.value);
        sort.addEventListener('change', function () {
          state.sort = normSort(sort.value);
          state.page = 1;
          updateBrowse();
        });
      }
      var type = document.getElementById('dex-type');
      if (type) {
        /* "all" or one of the active build's typeChart options (the
         * markup was built from typeOptions(), so an out-of-list value
         * can only come from a stale DOM: it falls back to "all") */
        state.type = type.value === 'all' || typeOptions().indexOf(type.value) !== -1 ? type.value : 'all';
        type.addEventListener('change', function () {
          state.type = type.value === 'all' || typeOptions().indexOf(type.value) !== -1 ? type.value : 'all';
          /* The one-way coupling (D7 / behaviour-matrix rows 10–11): picking a
           * standard type in the GRID's filter also selects it in the lens, so
           * the overview reads as one integrated surface; "All types" leaves
           * the lens alone, and the lens never writes back here (rewriting the
           * reader's own filter from the lens would be presumptuous). */
          if (state.type !== 'all') {
            state.tcType = state.type;
            renderLens();
          }
          state.page = 1;
          updateBrowse();
        });
      }
    }

    /* --- wiring ------------------------------------------------------------- */

    /**
     * The sticky browse bar's measurements (issue #86: the JS wiring;
     * the pages.css rules read both variables): the #site-header's
     * rendered height (the header is two rows at EVERY width: issue
     * #90, and its height is width-dependent only at ≤560px, the
     * compact search-trigger/toggle set, which is why the bar
     * re-measures on resize), set on <main> as --dex-browse-top (the
     * bar's sticky top offset), plus
     * --dex-scroll-clear = header + the bar's rendered offsetHeight +
     * 16px: the sticky offset the .section-nav strip (issue #98)
     * pins at, just under the bar; plus
     * --dex-section-clear = header + the bar + the strip's rendered
     * offsetHeight + 16px: the scroll-margin-top the overview's
     * sections (the #dex-browse section + the five prose blocks) use
     * so hash-navigated targets land BELOW the sticky header AND the
     * sticky bar AND the strip. The bar's height varies with the
     * viewport (the 10
     * region chips wrap to extra rows at 360px), so it is measured
     * here, never hardcoded in CSS. The search.js setPaletteTop
     * pattern exactly: measure on load, re-measure on resize (and on
     * every render, so the value tracks the bar as the detail
     * opens/closes): with this page's own element + variable names so
     * they never clash with the palette's --palette-top. Set on <main>
     * (which the bar and the deep-link scroll targets all inherit
     * from), not on the bar itself. Guarded for the bar being absent
     * or hidden (the detail view hides the whole overview: a
     * display:none bar has offsetHeight 0): the value is then left at
     * its last visible measurement (or the CSS fallback, before the
     * first overview render). The detail's own strip (reopened #98)
     * adds
     * --dex-detail-clear = header + the detail strip's rendered
     * offsetHeight + 16px: the scroll-margin-top the detail's dex-f-*
     * fields use so the strip's action chips land BELOW the pinned
     * detail strip. Measured while the detail is open (the last
     * visible value persists while it is closed: the variable is only
     * read in the detail context); the detail's deep-link target (the
     * .dex-species article) keeps a header-only clearance: the bar
     * and the overview strip are hidden while the detail is open, and
     * the detail strip itself sits inside the article, below its top
     * edge.
     */
    function setBrowseTop() {
      var main = document.querySelector('main');
      if (!main) return;
      var header = document.getElementById('site-header');
      var top = header ? header.offsetHeight : 60;
      main.style.setProperty('--dex-browse-top', top + 'px');
      /* offsetParent is null while the overview is hidden (the detail
       * is open): skip the update so the last visible measurement
       * stays put. */
      var bar = document.querySelector('#dex-overview .dex-browse');
      if (bar && bar.offsetParent !== null) {
        main.style.setProperty('--dex-scroll-clear', (top + bar.offsetHeight + 16) + 'px');
        /* the strip sits inside the #dex-browse section (between the bar
         * and the grid), so it is visible exactly when the bar is */
        var strip = document.querySelector('#dex-overview .section-nav');
        if (strip && strip.offsetParent !== null) {
          main.style.setProperty('--dex-section-clear', (top + bar.offsetHeight + strip.offsetHeight + 16) + 'px');
        }
      }
      /* the detail's own strip (reopened #98): visible exactly when
       * the detail is open (the mirror of the bar's guard): its
       * measured clearance is the scroll target of the strip's action
       * chips (the dex-f-* fields must land BELOW the pinned strip).
       * The last visible value persists while the detail is closed:
       * the variable is only read in the detail context. */
      var detailStrip = document.querySelector('#dex-species .section-nav');
      if (detailStrip && detailStrip.offsetParent !== null) {
        main.style.setProperty('--dex-detail-clear', (top + detailStrip.offsetHeight + 16) + 'px');
      }
    }

    /* The detail's section strip (reopened #98): ONE delegated click
     * listener on the strip (a fresh element per render: the house
     * pattern of bindRadar / bindLens). The chips are the
     * ROGUE.sectionNav `target` action chips (button.chip[data-target]
     *: NO anchors), so the jump is getElementById(target).
     * scrollIntoView() with NO behavior argument: the site's
     * scroll-behavior is CSS-gated (base.css: smooth under
     * no-preference, forced auto under reduce), the jump is
     * reduced-motion-safe by construction, and the URL hash is NEVER
     * written (the detail's contract is #rec-pokedex-<entryKey>; any other
     * hash would drop the page back to the overview). */
    function bindDetailNav() {
      var strip = document.querySelector('#dex-species .section-nav');
      if (!strip) return;
      strip.addEventListener('click', function (e) {
        var t = e.target;
        var target = t && t.getAttribute ? t.getAttribute('data-target') : null;
        /* a click on a child of the chip (e.g. a count span, if one
         * were ever added) walks up one level to it */
        if (!target && t && t.parentNode && t.parentNode.getAttribute) {
          target = t.parentNode.getAttribute('data-target');
        }
        if (!target) return;
        var el = document.getElementById(target);
        if (el) el.scrollIntoView();
      });
    }

    state.selection = hashSelection();
    render();

    /** What the keyboard focus was on inside <main> before a hashchange
     *  re-render, so focus can be restored afterwards: a prev/next nav
     *  link (by direction), a grid tile (by entry key), or any other
     *  in-main link (the selected panel). Null when focus was outside
     *  <main> (header, body, ...), in which case render() must not steal
     *  focus. */
    function captureHashFocus() {
      var active = document.activeElement;
      var main = document.querySelector('main');
      if (!active || !main || active === document.body || !main.contains(active)) return null;
      if (active.classList && active.classList.contains('dex-nav__link--prev')) return { kind: 'nav', dir: 'prev' };
      if (active.classList && active.classList.contains('dex-nav__link--next')) return { kind: 'nav', dir: 'next' };
      var tile = active.classList && active.classList.contains('dex-tile') ? active : active.closest ? active.closest('.dex-tile') : null;
      if (tile) {
        var href = tile.getAttribute ? tile.getAttribute('href') || '' : '';
        return { kind: 'tile', key: (tile.getAttribute && tile.getAttribute('data-dex-entry')) || href.replace(/^#rec-pokedex-/, '') };
      }
      /* any other in-main element (e.g. the detail's Back link): the
         panel the reader was on, so the overview can refocus its tile */
      return { kind: 'panel', key: state.selection };
    }

    /** Restore focus after a hashchange re-render replaced <main>: the
     *  same-direction prev/next link when one survives in the new panel,
     *  else the selected panel itself; back on the overview, the same
     *  grid tile when it is still listed. */
    function restoreHashFocus(target) {
      if (!target) return;
      var selected = selectedEntry();
      if (!selected) {
        if (target.key) {
          var tiles = document.querySelectorAll('.dex-tile');
          for (var i = 0; i < tiles.length; i++) {
            if (tiles[i].getAttribute('data-dex-entry') === target.key) { tiles[i].focus(); return; }
          }
        }
        return;
      }
      if (target.kind === 'nav') {
        var link = document.querySelector('.dex-species .dex-nav__link--' + target.dir);
        if (link) { link.focus(); return; }
      }
      var panel = document.getElementById(ROGUE.recId('pokedex', selected.key));
      if (panel && panel.focus) {
        /* programmatic-only focusability: set here, at restore time, so
           the rendered article stays byte-identical to the frozen
           pre-change capture (test/fixtures/pr7-base-detail) */
        panel.tabIndex = -1;
        panel.focus();
      }
    }

    /* A #rec-pokedex-<id> hash selects that species; any other hash:
     * including the empty one: returns to the overview. */
    window.addEventListener('hashchange', function () {
      var focusTarget = captureHashFocus();
      var prevSelection = state.selection;
      state.selection = hashSelection();
      render();
      /* Fragment navigation to an already-present (hidden) target, e.g.
         the Back link's #dex-overview, moves focus to <body> before
         hashchange fires, so captureHashFocus() saw nothing: fall back
         to the panel the reader was on. */
      if (!focusTarget && prevSelection) focusTarget = { kind: 'panel', key: prevSelection };
      restoreHashFocus(focusTarget);
    });

    /* The header is two rows at every width (issue #90): its
     * rendered height is width-dependent only at ≤560px (the compact
     * search-trigger/toggle set), and so is the bar's own wrapping
     * (its toolbar wraps at narrow widths): re-measure both (the
     * search.js resize-listener pattern for --palette-top). */
    window.addEventListener('resize', function () {
      setBrowseTop();
      if (tipTile) positionTip(); /* the open tooltip tracks its tile across viewport changes */
    });

    /* The open tooltip tracks its tile: a wheel under the cursor or the
     * keyboard's focus-into-view scroll moves the tile without any mouse
     * event (mouseover/mouseout only fire on actual pointer movement),
     * so reposition on EVERY scroll (capture: any scrolling ancestor)
     * while it is open. One-shot on window (tipTile is the live guard;
     * it survives every render, unlike the per-render grid listeners). */
    window.addEventListener(
      'scroll',
      function () {
        if (tipTile) positionTip();
      },
      true
    );

    /* A webfont swap after the first position can reflow the tooltip's
     * content (the display name) and shift its measured height: when the
     * initial font load settles, reposition the open tooltip once (the
     * tipTile guard no-ops it when nothing is open). */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (tipTile) positionTip();
      });
    }

    /* Version changes re-render (the grid re-scopes, the sprites and
     * per-version fields flip, an EX-only selection clears to the
     * overview); the query, region, variant, sort and selection survive
     *: the sort is version-independent (its keys read through
     * dexVariant, so "bst-desc" under Vanilla sorts by the Vanilla
     * stats): except the variant and the issue-#100 type filter when
     * the new build's option list (the variant's per-build options;
     * the typeChart's per-build standard types) no longer offers the
     * selection (e.g. the EX-only "Modern" variant or Fairy under
     * Vanilla), which resets to "all". */
    ROGUE.onChange(function () {
      if (state.variant !== 'all' && variantOptions().indexOf(state.variant) === -1) state.variant = 'all';
      if (state.type !== 'all' && typeOptions().indexOf(state.type) === -1) state.type = 'all';
      /* the issue-#100 radar compare (PR 4b) resets by the same rule as the
       * filters: an EX-only record under Vanilla */
      var radarRec = state.radarCompare ? byId[state.radarCompare] : null;
      if (state.radarCompare && (!radarRec || !Array.isArray(radarRec.versions) || radarRec.versions.indexOf(ROGUE.version) === -1)) state.radarCompare = null;
      /* the issue-#179 lens returns to its build's first type on a version
       * change (behaviour-matrix row 12: the toggle re-renders the whole
       * view); activeLensType() is the gate that makes the fallback total,
       * so a stored type the new build's chart lacks can never be read */
      state.tcType = '';
      render();
    });
  });
})();
