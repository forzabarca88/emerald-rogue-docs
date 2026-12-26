/*
 * nav.js: replaces the shells' static no-JS header/footer markup (brand
 * + nav links + footer only: the search trigger, version toggle and
 * release toggle are JS-only, so they are omitted from the static
 * shells) with the full header (brand, nav links, the icon-only search
 * trigger, version toggle, release toggle) and footer, entirely from
 * data/site.json. It is the single source of the header/footer when JS
 * runs: buildHeader/buildFooter assign .innerHTML on the existing
 * #site-header / #site-footer elements, which overwrites the static
 * content, so nothing is duplicated. Loads after version.js +
 * release.js + data.js; uses ROGUE.esc from render.js at run time (all
 * scripts are parsed before ready() fires).
 *
 * The header carries the global release control (issue #211 r3): a
 * .release-toggle group emitted AFTER the version toggle, the last
 * row-1 item (flex lines never backfill: a control placed earlier in
 * the DOM would drag the version toggle down with it when the row wraps
 * at narrow widths). One button per data/site.json `releases.list`
 * entry (the list's own newest-first order, the entry name as label),
 * wired through ROGUE.setRelease / ROGUE.onReleaseChange, the same
 * state the Versions page #releases chips drive. A non-documented
 * selection raises the --historical modifier + a group title: the
 * honesty cue that the records are the documented baseline's. The
 * group is omitted entirely when the releases data or the release axis
 * is absent (the releaseParagraph '' pattern: never an inert control).
 *
 * The footer also renders the documented game release line (issue #211)
 * after the source line: releaseParagraph delegates to the shared render.js
 * release composers (ROGUE.documentedRelease + ROGUE.releaseSentence, built
 * from the site.json `releases` block with `versions.order`/`versions.labels`
 * for the branch display names), the same sentence the home hero carries
 * above the fold, so a future release is a data change only. The static
 * shells mirror the rendered line verbatim, the same static/JS parity
 * contract the footer text and source lines keep.
 *
 * The search trigger (#site-search-trigger, .site-search-trigger) is emitted
 * between the nav and the version toggle (which keeps its margin-left: auto
 * right-alignment; the release toggle follows it as the last row-1 item).
 * nav.js only emits it: search.js binds the click and owns the overlay.
 * Its aria-label comes from the data/site.json `search` block's `label`
 * field (defensive fallback to "Search the site" when it is absent).
 *
 * After the header is replaced, nav.js also publishes the header's
 * measured rendered height on <html> as --site-header-h (at load + on
 * resize): the sticky .section-nav strips' top offset (components.css)
 * and the base of the adopting pages' anchor scroll-margins (pages.css);
 * the header's height is width-dependent (two rows at desktop widths,
 * three at narrow widths where the release toggle wraps to its own row:
 * issues #90 + #211 r3), so it is measured, never hardcoded.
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

  /* The release toggle's group markup (issue #211 r3): one option per
   * `releases.list` entry in the list's own (newest-first) order, the
   * version toggle's segmented idiom (button + data-release +
   * aria-pressed + the --active modifier), the entry name as the label.
   * Returns '' when the releases data is absent or no selection can be
   * resolved, so the header simply omits the control (the
   * releaseParagraph '' pattern: never an inert group). */
  function releaseOptionsHtml(site, current) {
    var releases = site.releases || {};
    var list = Array.isArray(releases.list) ? releases.list : [];
    if (!list.length || typeof current !== 'string' || current === '') return '';
    return (
      '<div class="release-toggle" role="group" aria-label="Game release">' +
        list.map(function (entry) {
          var active = entry.id === current;
          return (
            '<button type="button" class="release-toggle__option' +
            (active ? ' release-toggle__option--active' : '') +
            '" data-release="' + ROGUE.esc(entry.id) +
            '" aria-pressed="' + String(active) + '">' +
            ROGUE.esc(entry.name) +
            '</button>'
          );
        }).join('') +
      '</div>'
    );
  }

  /* The release toggle's live sync (issue #211 r3), the release-side
   * twin of syncToggle: every option's aria-pressed + --active state
   * follows `current`, and a non-documented selection raises the
   * .release-toggle--historical modifier + the group title (the honesty
   * cue: the guide's records are the documented baseline's, whatever
   * release the control shows; the Versions page honesty note carries
   * the same fact). The title is composed from the documented entry's
   * NAME only, so a future release is a data change only. No-ops when
   * the control was omitted (the releaseOptionsHtml '' path). */
  function syncRelease(current) {
    var group = document.querySelector('.release-toggle');
    if (!group) return;
    var documentedEntry = ROGUE.documentedRelease(siteOrEmpty());
    var historical = !!documentedEntry && current !== documentedEntry.id;
    group.querySelectorAll('.release-toggle__option').forEach(function (btn) {
      var active = btn.getAttribute('data-release') === current;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('release-toggle__option--active', active);
    });
    group.classList.toggle('release-toggle--historical', historical);
    if (historical) {
      group.setAttribute(
        'title',
        'Historical release: the guide\'s records are extracted from the ' + documentedEntry.name + ' baseline.'
      );
    } else {
      group.removeAttribute('title');
    }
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
        releaseOptionsHtml(site, ROGUE.release) +
      '</div>';

    header.querySelectorAll('.version-toggle__option').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ROGUE.setVersion(btn.getAttribute('data-version'));
      });
    });
    header.querySelectorAll('.release-toggle__option').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ROGUE.setRelease(btn.getAttribute('data-release'));
      });
    });
    /* the release toggle's cue state on FIRST render: a ?release= param or
     * a stored selection can make the very first paint historical, so the
     * emitted markup alone is not enough, so sync once here and the
     * modifier + title always agree with the state (the same syncRelease
     * the onReleaseChange subscription drives below). */
    syncRelease(ROGUE.release);
  }

  /* The documented game release line (issue #211), built entirely from
   * data/site.json through the shared render.js composers: the documented
   * entry lookup (ROGUE.documentedRelease) + the one factual sentence
   * (ROGUE.releaseSentence, the same copy the home hero carries above the
   * fold). No release name or version string is hardcoded here, so a
   * future release is a data change only. The static shells mirror the
   * rendered line verbatim. Returns '' when the releases block is absent
   * or unresolvable, so the footer simply omits the paragraph (the same
   * defensive pattern as the f.text / f.source lines). */
  function releaseParagraph(site) {
    var text = ROGUE.releaseSentence(site, ROGUE.documentedRelease(site));
    if (!text) return '';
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
   *  scroll-margins. The header is two rows at desktop widths (issue
   *  #90) and grows to three at narrow widths where the release toggle
   *  wraps to its own row (issue #211 r3), so its height is
   *  width-dependent and measured live: never hardcoded, and
   *  re-measured on resize. The search.js setPaletteTop pattern
   *  (measure on load, re-measure on resize), with this file's own
   *  element + variable name. */
  function measureHeaderHeight() {
    var header = document.getElementById('site-header');
    if (!header) return;
    document.documentElement.style.setProperty('--site-header-h', header.offsetHeight + 'px');
  }

  /** Publish the measured anchor clearance on <html> as
   *  --section-nav-clear = header height + the first rendered
   *  .section-nav strip's height + 16px: the scroll-margin-top the
   *  .section[id] rules in pages.css and the global [id^="rec-"]
   *  rule in components.css use, replacing the fixed 49px strip
   *  assumption (issue #317). The strip's height varies with the
   *  viewport (one scrolling line at <=820px, wrapped rows above
   *  it), so it is measured, never hardcoded. Page scripts render
   *  after this file's init, so the initial call finds no strip:
   *  a MutationObserver re-measures whenever the DOM changes (page
   *  renders and version re-renders replace the strip), and resize
   *  re-measures too. Pages whose strips pin under a sticky browse
   *  bar (pokedex, items) keep their own page-scoped clearances;
   *  this value is the header + strip clearance for the rest. */
  function measureSectionNavClear() {
    var header = document.getElementById('site-header');
    if (!header) return;
    var strip = null;
    var candidates = document.querySelectorAll('.section-nav');
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i].offsetHeight > 0) { strip = candidates[i]; break; }
    }
    if (!strip) return;
    document.documentElement.style.setProperty(
      '--section-nav-clear',
      header.offsetHeight + strip.offsetHeight + 16 + 'px'
    );
  }

  var sectionNavClearScheduled = false;
  function scheduleSectionNavClearMeasure() {
    if (sectionNavClearScheduled) return;
    sectionNavClearScheduled = true;
    requestAnimationFrame(function () {
      sectionNavClearScheduled = false;
      measureSectionNavClear();
    });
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
    measureSectionNavClear();
    window.addEventListener('resize', measureSectionNavClear);
    window.addEventListener('resize', measureHeaderHeight);
    window.addEventListener('load', function () { measureHeaderHeight(); measureSectionNavClear(); });
    if (typeof MutationObserver !== 'undefined' && document.body) {
      new MutationObserver(scheduleSectionNavClearMeasure).observe(document.body, { childList: true, subtree: true });
    }
    ROGUE.onChange(syncToggle);
    ROGUE.onReleaseChange(syncRelease);
  }

  ROGUE.ready(init);
})();
