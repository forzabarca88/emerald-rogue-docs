/*
 * search.js: the site-wide search overlay (command-palette dialog,
 * issue #23). Loaded after data.js + render.js + search-index.js and
 * before the page scripts, in every shell (including 404.html, where no
 * page script runs: the overlay needs no page-script state).
 *
 * On ROGUE.ready it:
 *   1. builds the site index ONCE: ROGUE.buildSearchIndex() is
 *      version-independent (see search-index.js);
 *   2. appends the hidden `.search-palette` root to <body>: a backdrop +
 *      a panel (role="dialog" aria-modal="true", aria-label from the
 *      data/site.json `search` block's placeholder: the block's `label`
 *      field is the header trigger's, emitted by nav.js) holding the
 *      search input (placeholder +
 *      aria-label from the same config), a live result-count line
 *      (role="status"), an empty-state element, the results list
 *      (role="listbox") and a scope footer line (#search-palette-scope,
 *      issue #152): always visible, stating what the site search covers
 *      and routing species search to the Pokédex page from every page
 *      except the Pokédex itself (there it says the dex is included);
 *   3. binds the open triggers:
 *        - the header's icon-only button #site-search-trigger (emitted by
 *          nav.js between the nav and the version toggle). It TOGGLES:
 *          clicking it while the palette is open closes it;
 *        - the single-character `search.shortcut` key (default "/") on the
 *          document. Suppressed while an input/textarea/select/
 *          contenteditable holds focus (in-page searches: quests/hub
 *          keep their own "/") and while a modifier key is held. While the
 *          palette is already open the shortcut does nothing special: it
 *          simply types into the palette input, which already holds focus.
 *   4. queries on every input event: ROGUE.searchQuery(entries, value,
 *      ROGUE.version). Each result row shows the title (plus a version
 *      badge via ROGUE.badge when the entry is single-version), a snippet
 *      around the match: the entry's ORIGINAL-CASE haystack (textCase,
 *      the 1:1 parallel of the lowercased text, per the search-index
 *      module) sliced [matchIndex−40 … matchIndex+80], "…" where clipped,
 *      with the matched substring [matchIndex … matchEnd) wrapped in the
 *      token-colored .search-palette__highlight mark on EXACT rows
 *      (markup, not copy): FUZZY tier-3 rows (issue #46, result.fuzzy)
 *      have no contiguous matched substring, so their span only CENTRES
 *      the snippet and is never <mark>-wrapped, and the page's NAV title
 *      from data/site.json (never the raw filename), plus: when the
 *      match exists ONLY in the other build's text (result.crossVersion,
 *      issue #151): an explicit "Match in <edition label>" marker after
 *      the page title (the snippet is that other edition's text; a match
 *      in the active build's text is never labeled);
 *   5. keyboard: ArrowDown/ArrowUp move the active row (WRAP-AROUND, via
 *      aria-activedescendant + [data-active]); Enter navigates to
 *      entry.page + entry.anchor as a RELATIVE url (./quests#rec-… form:
 *      the per-card deep link, issue #45, in the site's clean link form,
 *      issue #175 D-A). SAME-page vs cross-page is decided by PAGE STEM
 *      (pageStem below), so the decision is the same whether the address
 *      bar reads /quests or /quests.html: back-compat is a requirement
 *      here, not a courtesy, because already-shared links and old search
 *      results arrive on the .html form. Cross-page targets
 *      additionally keep the active version (issue #122): the url gains
 *      ?version=<active>, so a one-time ?version= URL override does not
 *      drop when the target page loads: the stored preference stays
 *      untouched (?version= is never persisted). When the target IS the
 *      current page it scrolls to the CARD (the element with the anchor
 *      id) WITHOUT a reload or URL change; if the card element is absent
 *      (a re-render race, or the card hidden by an on-page filter) it
 *      falls back to the entry's `section` anchor (the containing
 *      section), else the page top: EXCEPT a Pokédex species deep link
 *      whose detail panel is not rendered (no selection): it sets the
 *      deep-link hash and lets pokedex.js open the detail on hashchange
 *      (issue #123), and an item record deep link whose card is not on
 *      the current page of the items page's paged stream: it calls
 *      ROGUE.itemsNavigate(id) (items.js re-pages and scrolls; a record
 *      the active version excludes falls back to its category section)
 *: guarded by typeof, the function exists only on the items page.
 *      Prose entries anchor at their section id directly.
 *      Cross-page targets set location.href (the browser scrolls to the
 *      anchor on load). Escape closes.
 *      While open, Tab is swallowed: the APG dialog focus trap: the input
 *      is the dialog's only focusable control, so keyboard focus can never
 *      leave the palette while it is open. The header is therefore
 *      reachable ONLY by POINTER while the palette is open: it is z-ordered
 *      above the backdrop, so the version toggle stays CLICKABLE (and can
 *      re-scope the live results): that pointer interaction is the
 *      documented one; the header's DOM tab order exists but is not
 *      reachable while open. (Review decision: the trap is KEPT rather than
 *      letting Tab escape: an aria-modal dialog should hold focus, and the
 *      pointer path already covers the documented version re-scope);
 *   6. closing: Escape, a click on the backdrop, or a successful Enter.
 *      Closing RESETS the query (the next open starts fresh) and restores
 *      focus to the element that was focused when the palette opened (APG
 *      dialog guidance: saved on open): usually the header trigger (a
 *      click-open), with the trigger as the fallback when the opener was
 *      not an element (the "/" shortcut with the body focused). There is no
 *      exit animation (the entrance is the palette's only motion), so close
 *      is instant and deterministic.
 *   7. version: a stored ROGUE.onChange subscription re-runs the query
 *      with the new version while the palette is open (results re-scope
 *      live: e.g. EX-only quests drop out under Vanilla).
 *
 * Copy: an empty query shows the config `hint`: a focused-state "what to
 * type" hint (the palette opens with its input focused, so the hint never
 * mentions the open shortcut); the scope footer (issue #152) renders
 * `search.scope` on every page, plus `search.dexIncluded` on the Pokédex
 * page and `search.dexRoute` (its `{dex}` slot filled by a relative link
 * to the Pokédex page, the nav title as link text) on every other page.
 * A non-empty query shows
 * "N result(s) match “q”" or "No results match “q”." in the count line:
 * the quests.js result-line style (curly quotes, no verb agreement). When
 * the query's pre-cap total (searchQuery's `total`) exceeds the rows
 * shown, the count line appends the config `moreResults` template (its
 * `{n}` filled by the hidden count) after a period; at or below the cap
 * the line is unchanged. Nothing is hardcoded beyond defensive fallbacks
 * for a missing `search` block (the same pattern as version.js's "ex"
 * fallback).
 *
 * Layering: the root sits BELOW the sticky header (z-index:
 * calc(var(--z-header) − 1)) so the header's version toggle stays
 * CLICKABLE (by pointer: keyboard focus stays trapped in the palette, see
 * the keyboard note above) while the palette is open; the panel's top offset
 * (--palette-top) is set at open time to the header's rendered height +
 * 16px (and re-set on resize while open), so the two-row mobile header
 * never hides the panel. The overlay is position:fixed and appended to
 * <body>: no layout shift when it opens or closes.
 *
 * Stable ids (used by tests): #site-search-trigger (nav.js),
 * #search-palette (the root), #search-palette-list (the listbox),
 * #search-palette-scope (the scope footer), #search-result-<i> (rows,
 * aria-activedescendant targets).
 */
(function () {
  'use strict';

  var ROGUE = window.ROGUE = window.ROGUE || {};

  /** The header trigger button (emitted by nav.js between nav and toggle). */
  var TRIGGER_ID = 'site-search-trigger';
  /** The results listbox (referenced by the input's aria-controls). */
  var LIST_ID = 'search-palette-list';
  /** Row ids: 'search-result-0', … (aria-activedescendant targets). */
  var ROW_ID_PREFIX = 'search-result-';
  /** The scope footer (issue #152: what the search covers + dex route). */
  var SCOPE_ID = 'search-palette-scope';
  /** The Pokédex page's stem: the species-search route target. */
  var DEX_STEM = 'pokedex';
  /** Snippet window around the match (the search-index module contract). */
  var SNIPPET_BEFORE = 40;
  var SNIPPET_AFTER = 80;
  /** Gap between the sticky header and the panel top (--palette-top). */
  var HEADER_GAP_PX = 16;

  /** data/site.json `search` block, with defensive fallbacks (see header doc). */
  function searchConfig() {
    var site = {};
    try {
      site = ROGUE.site() || {};
    } catch (e) {
      site = {};
    }
    var s = site.search && typeof site.search === 'object' ? site.search : {};
    return {
      placeholder: typeof s.placeholder === 'string' && s.placeholder !== '' ? s.placeholder : 'Search the site\u2026',
      hint: typeof s.hint === 'string' && s.hint !== '' ? s.hint : 'Press / to search',
      shortcut: typeof s.shortcut === 'string' && s.shortcut !== '' ? s.shortcut : '/',
      moreResults: typeof s.moreResults === 'string' && s.moreResults !== '' ? s.moreResults : '{n} more',
      scope: typeof s.scope === 'string' && s.scope !== '' ? s.scope : 'Searches the site\u2019s records and guides.',
      dexRoute: typeof s.dexRoute === 'string' && s.dexRoute !== '' ? s.dexRoute : 'Pok\u00e9dex species are searched on the {dex}.',
      dexIncluded: typeof s.dexIncluded === 'string' && s.dexIncluded !== '' ? s.dexIncluded : 'It includes every Pok\u00e9dex species.'
    };
  }

  function init() {
    var config = searchConfig();
    var pages = {};
    try {
      pages = ROGUE.site().pages || {};
    } catch (e) {
      pages = {};
    }
    var versionLabels = {};
    try {
      versionLabels = (ROGUE.site().versions && ROGUE.site().versions.labels) || {};
    } catch (e) {
      versionLabels = {};
    }

    /* The index is built ONCE: version-independent (see search-index.js). */
    var entries = [];
    try {
      entries = ROGUE.buildSearchIndex();
    } catch (e) {
      window.console.error('search.js: failed to build the site search index', e);
    }

    /* ---- state + elements ------------------------------------------------ */
    var root, backdrop, panel, form, input, countLine, emptyEl, list, trigger, scopeEl;
    var isOpen = false;
    var activeIndex = -1;
    var currentResults = [];
    var offVersion = null;
    /* The element focused when the palette opened (restored on close: APG
     * dialog guidance); null when the opener was not an element (the "/"
     * shortcut with the body focused): the trigger is the fallback. */
    var lastFocus = null;

    /* ---- markup (the panel's aria-label is the config placeholder) ------- */
    function buildDom() {
      root = document.createElement('div');
      root.className = 'search-palette';
      root.id = 'search-palette';
      root.hidden = true;
      root.innerHTML =
        '<div class="search-palette__backdrop" aria-hidden="true"></div>' +
        '<div class="search-palette__panel" role="dialog" aria-modal="true" aria-label="' +
        ROGUE.esc(config.placeholder) +
        '"><form class="search-palette__form" role="search"><div class="search search-palette__search">' +
        '<input type="search" class="search-palette__input" placeholder="' +
        ROGUE.esc(config.placeholder) +
        '" aria-label="' +
        ROGUE.esc(config.placeholder) +
        '" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' +
        LIST_ID +
        '"></div></form>' +
        '<p class="search-palette__count" role="status" hidden></p>' +
        '<p class="search-palette__empty" role="status" hidden></p>' +
        '<ul class="search-palette__list" id="' +
        LIST_ID +
        '" role="listbox" aria-label="Search results" hidden></ul>' +
        '<p class="search-palette__count" id="' +
        SCOPE_ID +
        '"></p></div>';
      backdrop = root.querySelector('.search-palette__backdrop');
      panel = root.querySelector('.search-palette__panel');
      form = root.querySelector('.search-palette__form');
      input = root.querySelector('.search-palette__input');
      countLine = root.querySelector('.search-palette__count');
      emptyEl = root.querySelector('.search-palette__empty');
      list = root.querySelector('#' + LIST_ID);
      trigger = document.getElementById(TRIGGER_ID);
      scopeEl = root.querySelector('#' + SCOPE_ID);
      scopeEl.innerHTML = scopeHtml();
      document.body.appendChild(root);
    }

    /* ---- helpers ---------------------------------------------------------- */

    /** The page's nav title from data/site.json (never the raw filename). */
    function pageLabel(entry) {
      var stem = String(entry.page || '').replace(/^\.\//, '').replace(/\.html$/, '');
      var page = pages[stem];
      return page && page.title ? page.title : stem || '\u2026';
    }

    /**
     * The PAGE STEM of a page reference: either side of navigate()'s
     * comparison (issue #175 D-F): the last path segment, with a trailing
     * `.html` removed, so './quests', 'quests', './quests.html' and
     * '/quests.html' all read 'quests'. One helper for BOTH sides is the
     * point: the index emits the clean form while old shared links and old
     * search results still land on `.html`, so a literal comparison would
     * send every same-page result down the cross-page branch on one of the
     * two forms: no console error, a visible quality loss in the most-used
     * search path.
     *
     * The leading `./` needs no strip of its own: `split('/').pop()` already
     * drops it (measured: the two variants agree on every string over a
     * `.`, `/` and page-id-letter alphabet up to length 7, 67,977,560 of
     * them, so the redundant strip was removed rather than left in as
     * documentation of a no-op).
     *
     * An empty/`/` reference reads 'index' (the root is the home page).
     * Note this is NOT the same normalisation as pageLabel()'s, which
     * keeps an empty stem as an ellipsis for display; the two are separate
     * on purpose and only this one feeds the comparison.
     */
    function pageStem(pathLike) {
      var s = String(pathLike || '').replace(/\.html$/, '');
      var seg = s.split('/').pop() || '';
      return seg || 'index';
    }

    /** The current page's stem ('pokedex', 'quests', …; 'index' at home). */
    function currentPageStem() {
      return pageStem(window.location.pathname);
    }

    /**
     * The scope footer's HTML (issue #152): the `search.scope` sentence
     * always; on the Pokédex page the `dexIncluded` sentence (the dex
     * data loads there, so species are part of the index); on every other
     * page the `dexRoute` sentence with its `{dex}` slot filled by a
     * relative link to the Pokédex page (the nav title as link text):
     * the route to species search from the other pages.
     */
    function scopeHtml() {
      var html = ROGUE.esc(config.scope);
      if (currentPageStem() === DEX_STEM) {
        return html + ' ' + ROGUE.esc(config.dexIncluded);
      }
      var dexTitle = pages[DEX_STEM] && pages[DEX_STEM].title ? pages[DEX_STEM].title : 'Pok\u00e9dex';
      var link = '<a href="' + ROGUE.esc(ROGUE.pageHref(DEX_STEM)) + '">' + ROGUE.esc(dexTitle) + '</a>';
      return html + ' ' + config.dexRoute.split('{dex}').map(ROGUE.esc).join(link);
    }

    /**
     * A snippet around the match: 40 chars before, 80 after, "…" where
     * clipped: sliced from the entry's ORIGINAL-CASE haystack (textCase,
     * the 1:1 parallel of the lowercased text; the search-index module
     * guarantees the alignment). EXACT rows (result.fuzzy === false)
     * wrap the matched substring [matchIndex … matchEnd) in
     * .search-palette__highlight (markup, not copy); FUZZY tier-3 rows
     * (issue #46) have no contiguous matched substring: their span
     * centres the snippet on the best-aligned token and is never
     * highlighted. Returns ready-to-insert escaped HTML.
     */
    function snippet(result) {
      var t = typeof result.textCase === 'string' ? result.textCase : '';
      if (!t) t = typeof result.text === 'string' ? result.text : '';
      var matchIndex = typeof result.matchIndex === 'number' && result.matchIndex >= 0 ? result.matchIndex : 0;
      var matchEnd =
        typeof result.matchEnd === 'number' && result.matchEnd > matchIndex
          ? Math.min(result.matchEnd, t.length)
          : matchIndex; // no valid span → plain snippet, nothing highlighted
      var start = Math.max(0, matchIndex - SNIPPET_BEFORE);
      var end = Math.min(t.length, matchIndex + SNIPPET_AFTER);
      var hlStart = Math.max(start, matchIndex);
      // exact rows only: the fuzzy flag means "no contiguous match": the
      // span is a snippet anchor, not a highlight (issue #46)
      var hlEnd = result.fuzzy ? hlStart : Math.min(end, matchEnd);
      var html = (start > 0 ? '\u2026' : '') + ROGUE.esc(t.slice(start, hlStart));
      if (hlEnd > hlStart) {
        html += '<mark class="search-palette__highlight">' + ROGUE.esc(t.slice(hlStart, hlEnd)) + '</mark>';
      }
      html += ROGUE.esc(t.slice(hlEnd, end));
      if (end < t.length) html += '\u2026';
      return html;
    }

    function rowHtml(result, i) {
      var singleVersion = Array.isArray(result.versions) && result.versions.length === 1;
      var html =
        '<li class="search-palette__row" id="' +
        ROW_ID_PREFIX +
        i +
        '" role="option" aria-selected="false" data-index="' +
        i +
        '"><div class="search-palette__row-head"><span class="search-palette__row-name">' +
        ROGUE.esc(result.title) +
        '</span>';
      if (singleVersion) html += ROGUE.badge({ versions: result.versions });
      /* the meta line: the page's nav title, plus: for a cross-version
       * match (result.crossVersion: the match exists ONLY in the other
       * build's text, issue #151): the explicit "Match in <edition>"
       * label; a match in the active build's text is never labeled */
      var meta = pageLabel(result);
      if (result.crossVersion) {
        var vlabel = versionLabels[result.crossVersion];
        meta += ' \u00B7 Match in ' + (vlabel || result.crossVersion);
      }
      html +=
        '</div><p class="search-palette__row-snippet">' +
        snippet(result) +
        '</p><p class="search-palette__row-meta">' +
        ROGUE.esc(meta) +
        '</p></li>';
      return html;
    }

    /* ---- rendering --------------------------------------------------------- */

    function renderQuery(raw) {
      var q = String(raw === null || raw === undefined ? '' : raw).trim();
      var found = q ? ROGUE.searchQuery(entries, q, ROGUE.version) : { results: [], total: 0 };
      currentResults = found.results;
      var n = currentResults.length;
      var total = found.total;

      /* exactly one of the count line / empty state is visible: the empty
       * query shows the config hint; a non-empty query shows the match
       * count or the no-match message (quests.js result-line copy style) */
      if (!q) {
        countLine.hidden = true;
        emptyEl.hidden = false;
        emptyEl.textContent = config.hint;
      } else if (n === 0) {
        emptyEl.hidden = true;
        countLine.hidden = false;
        countLine.textContent = 'No results match \u201C' + q + '\u201D.';
      } else {
        emptyEl.hidden = true;
        countLine.hidden = false;
        var text = n + ' result' + (n === 1 ? '' : 's') + ' match \u201C' + q + '\u201D';
        if (total > n) {
          // truncation signpost: the pre-cap total exceeds the rows shown
          text += '. ' + config.moreResults.split('{n}').join(String(total - n));
        }
        countLine.textContent = text;
      }

      if (n) {
        list.innerHTML = currentResults
          .map(rowHtml)
          .join('');
        list.hidden = false;
      } else {
        list.innerHTML = '';
        list.hidden = true;
      }
      input.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
      setActive(0);
    }

    /** Move the active row (aria-activedescendant + [data-active]) and keep it in view. */
    function setActive(i) {
      var rows = list.querySelectorAll('.search-palette__row');
      if (i < 0 || i >= rows.length) i = -1;
      activeIndex = i;
      for (var k = 0; k < rows.length; k++) {
        var on = k === i;
        rows[k].setAttribute('aria-selected', on ? 'true' : 'false');
        if (on) rows[k].setAttribute('data-active', '');
        else rows[k].removeAttribute('data-active');
      }
      if (i >= 0 && rows[i]) {
        input.setAttribute('aria-activedescendant', rows[i].id);
        rows[i].scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }

    /* ---- open / close ------------------------------------------------------- */

    /** Park the panel just below the sticky header (two rows at desktop widths per issue #90, three at narrow widths where the release toggle wraps to its own row per issue #211 r3; its rendered height is width-dependent, so it is measured live via `header.offsetHeight` rather than hardcoded). */
    function setPaletteTop() {
      var header = document.getElementById('site-header');
      var top = (header ? header.offsetHeight : 60) + HEADER_GAP_PX;
      root.style.setProperty('--palette-top', top + 'px');
    }

    function open() {
      if (isOpen) return;
      isOpen = true;
      var active = document.activeElement;
      lastFocus = active && active !== document.body ? active : null;
      setPaletteTop();
      root.hidden = false;
      input.value = '';
      renderQuery('');
      input.setAttribute('aria-expanded', 'true');
      void root.offsetWidth; // reflow so the entrance transition runs
      root.classList.add('search-palette--open');
      input.focus();
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      root.classList.remove('search-palette--open');
      root.hidden = true;
      input.value = '';
      input.setAttribute('aria-expanded', 'false');
      currentResults = [];
      activeIndex = -1;
      /* restore the previously focused element (APG dialog guidance),
       * falling back to the trigger (opener not an element, or it was
       * removed from the DOM since) */
      var restore = lastFocus && document.contains(lastFocus) ? lastFocus : trigger;
      lastFocus = null;
      if (restore) restore.focus();
    }

    /* ---- navigation ----------------------------------------------------------- */

    /** The anchor's element, or null when absent or not visible (a
     * display:none element has an empty box: e.g. a card hidden by an
     * on-page filter), so the caller can fall back to the section. */
    function anchorEl(id) {
      var el = document.getElementById(id);
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return r.width > 0 || r.height > 0 ? el : null;
    }

    /** A Pokédex species deep link (#rec-pokedex-<id>: pokedex.js's
     *  REC_HASH): the species detail's root is in the DOM only while a
     *  selection is open, so an absent card means "no selection", not a
     *  hidden one. */
    var DEX_SPECIES_ANCHOR = /^#rec-pokedex-/;

    /** An item record deep link (#rec-items-<id>): the card is in the
     *  DOM only while it sits on the current page of the items page's
     *  version-scoped, filtered stream, so an absent card means "another
     *  page", not a hidden one: items.js re-pages through
     *  ROGUE.itemsNavigate (loaded only on the items page: callers
     *  guard with typeof === 'function'). */
    var ITEMS_ANCHOR = /^#rec-items-[a-z0-9-]+$/;

    /** The cross-page target WITH the active version (issue #122): the
     *  page + anchor plus ?version=<active>: ? when the page carries no
     *  query, & when it does: inserted before any # fragment. */
    function crossPageUrl(result) {
      var url = result.page + (result.anchor || '');
      var hashIdx = url.indexOf('#');
      var head = hashIdx === -1 ? url : url.slice(0, hashIdx);
      var tail = hashIdx === -1 ? '' : url.slice(hashIdx);
      return head + (head.indexOf('?') === -1 ? '?' : '&') + 'version=' + ROGUE.version + tail;
    }

    function navigate(result) {
      // PAGE STEMS on both sides (issue #175 D-F): see pageStem: the
      // comparison must hold on /quests AND /quests.html, because both URL
      // forms are live
      if (pageStem(result.page) === pageStem(window.location.pathname)) {
        // same page: scroll to the per-card anchor (issue #45) without a
        // reload or URL change; fall back to the containing section
        // anchor (re-render race / card hidden), else the page top:
        // EXCEPT a Pokédex species deep link whose detail panel is not
        // rendered (no selection): open the detail through its deep-link
        // hash (pokedex.js re-renders on hashchange) instead of the
        // #dex-overview fallback (issue #123)
        var id = result.anchor ? result.anchor.slice(1) : null;
        var el = id ? anchorEl(id) : null;
        var sectionId = result.section ? result.section.slice(1) : null;
        var section = sectionId ? anchorEl(sectionId) : null;
        if (el) el.scrollIntoView();
        else if (result.anchor && DEX_SPECIES_ANCHOR.test(result.anchor)) window.location.hash = result.anchor;
        else if (result.anchor && ITEMS_ANCHOR.test(result.anchor) && typeof ROGUE.itemsNavigate === 'function') {
          // the items page owns these anchors: the card renders only on
          // its current page of the (version-scoped, filtered) stream:
          // itemsNavigate re-pages (the query clears, the deep-link
          // transition) and scrolls; a record the active version excludes
          // falls back to its category section. Not handled only for an
          // id the items data does not know (the section fallback below
          // still applies). itemsNavigate takes the BARE record id (its
          // byId key): strip the "rec-items-" prefix the anchor carries.
          if (!ROGUE.itemsNavigate(result.anchor.slice('#rec-items-'.length)) && section) section.scrollIntoView();
        } else if (section) section.scrollIntoView();
        else window.scrollTo(0, 0);
      } else {
        // cross-page: the relative deep link (issue #45): the active
        // version rides along via ?version= so a one-time URL override
        // survives the navigation (issue #122)
        window.location.href = crossPageUrl(result);
      }
    }

    function activate() {
      var result = activeIndex >= 0 ? currentResults[activeIndex] : null;
      if (!result) return;
      close();
      navigate(result);
    }

    /* ---- events ------------------------------------------------------------------ */

    /** True when the focused element is a text entry (in-page searches keep their "/"). */
    function isTypingTarget(el) {
      if (!el || typeof el.tagName !== 'string') return false;
      var tag = el.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
    }

    function rowFrom(event) {
      var t = event.target;
      if (!t || typeof t.closest !== 'function') return null;
      return t.closest('li.search-palette__row');
    }

    function onKeydown(e) {
      if (isOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          var n = currentResults.length;
          if (!n) return;
          var dir = e.key === 'ArrowDown' ? 1 : -1;
          setActive(activeIndex < 0 ? 0 : (activeIndex + dir + n) % n); // wrap-around
        } else if (e.key === 'Enter' && e.target === input) {
          e.preventDefault(); // never let the form submit
          activate();
        } else if (e.key === 'Tab') {
          e.preventDefault(); // trap: the input is the dialog's only focusable control
        }
        return;
      }
      /* closed: the configured shortcut opens the palette */
      if (e.key === config.shortcut && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) {
        if (isTypingTarget(document.activeElement)) return;
        e.preventDefault();
        open();
      }
    }

    function bind() {
      document.addEventListener('keydown', onKeydown);

      if (trigger) {
        trigger.addEventListener('click', function () {
          if (isOpen) close();
          else open(); // toggles
        });
      }

      backdrop.addEventListener('click', function () {
        close();
      });

      input.addEventListener('input', function () {
        renderQuery(input.value);
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
      });

      list.addEventListener('mouseover', function (e) {
        var row = rowFrom(e);
        if (row) setActive(Number(row.getAttribute('data-index')));
      });

      list.addEventListener('mousedown', function (e) {
        if (rowFrom(e)) e.preventDefault(); // keep the input focused (no blur)
      });

      list.addEventListener('click', function (e) {
        var row = rowFrom(e);
        if (!row) return;
        var result = currentResults[Number(row.getAttribute('data-index'))];
        if (!result) return;
        close();
        navigate(result);
      });

      /* version changes re-scope the OPEN palette live; the unsubscribe fn is
       * stored (the overlay lives for the page lifetime, so it is never called) */
      offVersion = ROGUE.onChange(function () {
        if (isOpen) renderQuery(input.value);
      });

      window.addEventListener('resize', function () {
        if (isOpen) setPaletteTop();
      });
    }

    buildDom();
    bind();
  }

  ROGUE.ready(init);
})();
