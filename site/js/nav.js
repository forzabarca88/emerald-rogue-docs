/*
 * nav.js: replaces the shells' static no-JS header/footer markup (brand
 * + nav links + footer only: the search trigger and version toggle are
 * JS-only, so they are omitted from the static shells) with the full
 * header (brand, nav links, the icon-only search trigger, version toggle)
 * and footer, entirely from data/site.json. It is the single source of
 * the header/footer when JS runs: buildHeader/buildFooter assign
 * .innerHTML on the existing #site-header / #site-footer elements, which
 * overwrites the static content, so nothing is duplicated. Loads after
 * version.js + data.js; uses ROGUE.esc from render.js at run time (all
 * scripts are parsed before ready() fires).
 *
 * The footer also renders the documented game release line (issue #211)
 * after the source line: releaseParagraph composes it from the site.json
 * `releases` block (the entry `releases.documented` names in `releases.list`)
 * with `versions.order`/`versions.labels` for the branch display names, so
 * a future release is a data change only. The static shells mirror the
 * rendered line verbatim, the same static/JS parity contract the footer
 * text and source lines keep.
 *
 * The search trigger (#site-search-trigger, .site-search-trigger) is emitted
 * between the nav and the version toggle (the toggle stays last/rightmost).
 * nav.js only emits it: search.js binds the click and owns the overlay.
 * Its aria-label comes from the data/site.json `search` block's `label`
 * field (defensive fallback to "Search the site" when it is absent).
 *
 * After the header is replaced, nav.js also publishes the header's
 * measured rendered height on <html> as --site-header-h (at load + on
 * resize): the sticky .section-nav strips' top offset (components.css)
 * and the base of the adopting pages' anchor scroll-margins (pages.css);
 * the header's height is width-dependent (two rows at every width:
 * issue #90: with the ≤560px compact set), so it is measured, never
 * hardcoded.
 */
(function () {
  'use strict';

  var ROGUE = window.ROGUE = window.ROGUE || {};

  function siteOrEmpty() {
    try {
      return ROGUE.site();
    } catch (e) {
      return null;
    }
  }

  function versionOptionsHtml(site, current) {
    var vs = site.versions || {};
    return (vs.order || []).map(function (id) {
      var active = id === current;
      return (
        '<button type="button" class="version-toggle__option' +
        (active ? ' version-toggle__option--active' : '') +
        '" data-version="' + ROGUE.esc(id) +
        '" aria-pressed="' + String(active) + '">' +
        ROGUE.esc((vs.labels || {})[id] || id) +
        '</button>'
      );
    }).join('');
  }

  function syncToggle(current) {
    document.querySelectorAll('.version-toggle__option').forEach(function (btn) {
      var active = btn.getAttribute('data-version') === current;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('version-toggle__option--active', active);
    });
  }

  function buildHeader(site) {
    var header = document.getElementById('site-header');
    if (!header) return;
    var active = document.body.getAttribute('data-page') || '';
    var pages = site.pages || {};
    var nav = (site.nav || []).filter(function (id) {
      return pages[id];
    });
    var links = nav
      .map(function (id) {
        var p = pages[id];
        var cls = 'site-nav__link' + (id === active ? ' site-nav__link--active' : '');
        return (
          '<a class="' + cls + '" href="' + ROGUE.esc(ROGUE.pageHref(id)) + '"' +
          (id === active ? ' aria-current="page"' : '') + '>' +
          ROGUE.esc(p.title) +
          '</a>'
        );
      })
      .join('');
    /* The brand links the HOME page: data/site.json nav[0] (`index`), the
     * page the root directory index serves (issue #175 D-A/D-B). No id
     * literal here: scripts/build.mjs rejects a nav that is empty or names a
     * page with no `pages` entry, so nav[0] is always defined in a built
     * site, and the brand then rides the same one rule as the nav links. */
    var homeId = nav[0];
    var brand = (site.site || {}).name || 'Rogue Docs';

    /* the trigger's accessible label (data/site.json search.label, with the
     * same defensive-fallback pattern search.js uses for its config strings) */
    var searchBlock = site.search && typeof site.search === 'object' ? site.search : {};
    var searchLabel = typeof searchBlock.label === 'string' && searchBlock.label !== '' ? searchBlock.label : 'Search the site';

    /* icon-only magnifier (stroke: currentColor): the overlay itself is
     * owned by search.js; the trigger sits BETWEEN the nav and the toggle */
    var searchTrigger =
      '<button type="button" class="site-search-trigger" id="site-search-trigger" ' +
      'aria-label="' + ROGUE.esc(searchLabel) + '" aria-haspopup="dialog">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" ' +
      'stroke-linecap="round" aria-hidden="true" focusable="false">' +
      '<circle cx="10.5" cy="10.5" r="6.5"></circle>' +
      '<line x1="15.4" y1="15.4" x2="21" y2="21"></line>' +
      '</svg></button>';

    header.innerHTML =
      '<div class="container site-header__inner">' +
        '<a class="site-brand" href="' + ROGUE.esc(ROGUE.pageHref(homeId)) + '">' + ROGUE.esc(brand) + '</a>' +
        '<nav class="site-nav" aria-label="Primary">' + links + '</nav>' +
        searchTrigger +
        '<div class="version-toggle" role="group" aria-label="Game version">' +
          versionOptionsHtml(site, ROGUE.version) +
        '</div>' +
      '</div>';

    header.querySelectorAll('.version-toggle__option').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ROGUE.setVersion(btn.getAttribute('data-version'));
      });
    });
  }

  /* The documented game release line (issue #211), built entirely from
   * data/site.json: the entry `releases.documented` names in
   * `releases.list`, with `versions.order`/`versions.labels` supplying the
   * branch display names. No release name or version string is hardcoded
   * here, so a future release is a data change only. The static shells
   * mirror the rendered line verbatim. Returns '' when the releases block
   * is absent or unresolvable, so the footer simply omits the paragraph
   * (the same defensive pattern as the f.text / f.source lines). */
  function releaseParagraph(site) {
    var releases = site.releases;
    if (!releases || typeof releases !== 'object') return '';
    var list = Array.isArray(releases.list) ? releases.list : [];
    var entry = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === releases.documented) {
        entry = list[i];
        break;
      }
    }
    if (!entry || typeof entry.name !== 'string' || entry.name === '') return '';
    var vs = site.versions || {};
    var order = Array.isArray(vs.order) ? vs.order : [];
    var labels = vs.labels || {};
    var versions = entry.versions || {};
    var parts = order.map(function (id) {
      var label = labels[id] || id;
      var version = versions[id] || '';
      /* a branch's version string may already carry the branch label as
       * its prefix (the expansion's does), so a naive label + version
       * join would double it; keep the version as-is when it already
       * starts with its label as a whole word (label + a space, or the
       * label alone). A bare indexOf prefix check would silently drop
       * the label for a version that merely starts with its letters,
       * e.g. "EX" vs a future "EXclusive v1" */
      return version === label || version.indexOf(label + ' ') === 0 ? version : label + ' ' + version;
    });
    var text = 'These docs are based on game release ' + entry.name + ': ' + parts.join(', ') + '.';
    return '<p class="site-footer__release">' + ROGUE.esc(text) + '</p>';
  }

  function buildFooter(site) {
    var footer = document.getElementById('site-footer');
    if (!footer) return;
    var f = (site.site || {}).footer || {};
    footer.innerHTML =
      '<div class="container site-footer__inner">' +
        (f.text ? '<p>' + ROGUE.esc(f.text) + '</p>' : '') +
        (f.source ? '<p class="site-footer__source">' + ROGUE.esc(f.source) + '</p>' : '') +
        releaseParagraph(site) +
      '</div>';
  }

  /** Publish the sticky header's rendered height on <html> as
   *  --site-header-h: the .section-nav strips' sticky top offset
   *  (components.css) and the base of the pages' anchor
   *  scroll-margins. The header is two rows at EVERY width (issue
   *  #90) and its height is width-dependent only at ≤560px (the
   *  compact search-trigger/toggle set), so it is measured live:
   *  never hardcoded, and re-measured on resize. The search.js
   *  setPaletteTop pattern (measure on load, re-measure on resize),
   *  with this file's own element + variable name. */
  function measureHeaderHeight() {
    var header = document.getElementById('site-header');
    if (!header) return;
    document.documentElement.style.setProperty('--site-header-h', header.offsetHeight + 'px');
  }

  function init() {
    var site = siteOrEmpty();
    if (!site) {
      window.console.error('nav.js: data/site.json is missing from the bundle');
      return;
    }
    buildHeader(site);
    buildFooter(site);
    measureHeaderHeight();
    window.addEventListener('resize', measureHeaderHeight);
    ROGUE.onChange(syncToggle);
  }

  ROGUE.ready(init);
})();
