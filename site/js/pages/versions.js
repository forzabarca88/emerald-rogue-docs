/*
 * pages/versions.js: Vanilla vs EX. The intro prose and the master list
 * of difference records come from data/versions.json. Each record renders
 * as a comparison row: a Vanilla column vs an EX column (values from the
 * record's `differences`, else the shared description; "not present"
 * where the record's `versions` do not include a build). The global
 * version toggle highlights the active version's column and dims rows
 * that only exist in the other build.
 *
 * Above the rows, an at-a-glance overview strip (issue #31): one count
 * cell per distinct record `category` (first-appearance order) showing
 * how many differences in that category apply to the ACTIVE build. The
 * strip re-renders with the toggle (the rows themselves stay put: they
 * only dim); a 0-count category recedes as a non-link, and each live
 * cell anchor-scrolls to the first row of its category (that row's
 * #rec-versions-<id> deep-link id: issue #45). The visible caption
 * carries the strip's meaning.
 *
 * BEFORE the prose sits the documented releases selector (issue #211,
 * round 2): the #releases section, one chip per data/site.json
 * `releases.list` entry, with the selected release's detail (name, date,
 * per-branch versions, save-version marker, source citation) and an
 * honesty note whenever the selection is not the documented release. The
 * state lives in js/release.js (the ?release= > localStorage >
 * documented precedence); the section is entirely data-driven through the
 * shared render.js release composers: no release literal in this file.
 */
(function () {
  'use strict';

  var DIFFS_ID = 'version-diffs';
  var OVERVIEW_ID = 'version-overview';

  window.ROGUE.ready(function () {
    var ROGUE = window.ROGUE;
    var data, site;
    try {
      data = ROGUE.data('versions');
      site = ROGUE.site();
    } catch (e) {
      window.console.error(e);
      return;
    }

    var labels = ((site.versions || {}).labels) || {};
    var label = function (id) {
      return labels[id] || id;
    };
    var records = Array.isArray(data.records) ? data.records : [];

    /** Distinct record categories in first-appearance order (data/versions.json). */
    var categories = [];
    records.forEach(function (r) {
      if (r && r.category && categories.indexOf(r.category) === -1) categories.push(r.category);
    });

    /** The first record of each category (data order): the overview
     * cell's anchor target (its per-record deep-link id). */
    var firstRecordOf = {};
    records.forEach(function (r) {
      if (r && r.category && !firstRecordOf[r.category]) firstRecordOf[r.category] = r;
    });

    /** How many records of `cat` apply to the given build. */
    function categoryCount(cat, version) {
      var n = 0;
      records.forEach(function (r) {
        var vs = Array.isArray(r.versions) ? r.versions : [];
        if (r.category === cat && vs.indexOf(version) !== -1) n += 1;
      });
      return n;
    }

    /** One overview cell; a 0-count category recedes as a non-link. */
    function overviewCell(cat, version) {
      var n = categoryCount(cat, version);
      var inner =
        '<span class="voverview__count">' + n + '</span>' +
        '<span class="voverview__name">' + ROGUE.esc(cat) + '</span>';
      if (n === 0) {
        return '<span class="voverview__cell voverview__cell--off">' + inner + '</span>';
      }
      return (
        '<a class="voverview__cell" href="#' +
        ROGUE.esc(ROGUE.recId('versions', firstRecordOf[cat].id)) +
        '">' +
        inner +
        '</a>'
      );
    }

    /** The strip plus its caption line (the caption carries the meaning). */
    function overviewHtml(version) {
      var total = 0;
      var live = 0;
      categories.forEach(function (cat) {
        var n = categoryCount(cat, version);
        total += n;
        if (n > 0) live += 1;
      });
      var caption =
        total + (total === 1 ? ' difference' : ' differences') +
        ' in ' + label(version) +
        ' across ' + live + (live === 1 ? ' category' : ' categories') +
        '. Pick a category to jump to its first row.';
      return (
        '<div class="voverview__cells">' +
        categories
          .map(function (cat) {
            return overviewCell(cat, version);
          })
          .join('') +
        '</div>' +
        '<p class="voverview__caption">' + ROGUE.esc(caption) + '</p>'
      );
    }

    /** Cell text for one version of a record; null when the record does not apply. */
    function columnText(record, diff, version) {
      if (!record || !Array.isArray(record.versions) || record.versions.indexOf(version) === -1) {
        return null;
      }
      if (diff && typeof diff[version] === 'string' && diff[version].trim()) {
        return diff[version];
      }
      return record.description || '';
    }

    function column(version, text) {
      var absent = text === null || text === undefined;
      return (
        '<div class="diff__col diff__col--' + version + (absent ? ' diff__col--absent' : '') + '">' +
        '<span class="diff__col-label">' + ROGUE.esc(label(version)) + '</span>' +
        '<p class="diff__col-text">' +
        ROGUE.esc(absent ? 'Not present in this build.' : text) +
        '</p></div>'
      );
    }

    function mergedBoth(record) {
      return (
        '<div class="diff__col diff__col--both">' +
        '<span class="diff__col-label">' + ROGUE.esc(label('both')) + '</span>' +
        '<p class="diff__col-text">' + ROGUE.esc(record.description || '') + '</p>' +
        '</div>'
      );
    }

    /** One difference row, carrying its per-record deep-link id (issue #45). */
    function row(record) {
      var vs = Array.isArray(record.versions) ? record.versions : [];
      var both = vs.indexOf('vanilla') !== -1 && vs.indexOf('ex') !== -1;
      var diff = record.differences && typeof record.differences === 'object' ? record.differences : null;
      var cols;
      if (both && !diff) {
        cols = mergedBoth(record);
      } else {
        cols = column('vanilla', columnText(record, diff, 'vanilla')) + column('ex', columnText(record, diff, 'ex'));
      }
      var scope = both ? 'both' : vs[0] || 'ex';
      return (
        '<div class="diff diff--scope-' +
        scope +
        '" id="' +
        ROGUE.esc(ROGUE.recId('versions', record.id)) +
        '">' +
        '<div class="diff__feature">' +
        '<h3 class="diff__name">' + ROGUE.esc(record.name) + '</h3>' +
        '<p class="diff__meta">' +
        ROGUE.badge(record) +
        (record.category ? '<span class="chip">' + ROGUE.esc(record.category) + '</span>' : '') +
        '</p></div>' +
        '<div class="diff__cols">' + cols + '</div>' +
        '</div>'
      );
    }

    /* --- the documented releases selector (issue #211, round 2) --------
     * #releases: the first content block after the h1. One chip per
     * data/site.json `releases.list` entry (the list's own newest-first
     * order); selecting one switches the detail through ROGUE.setRelease /
     * ROGUE.onReleaseChange (js/release.js owns the ?release= >
     * localStorage > documented precedence and the URL rewrite). A
     * non-documented selection also shows the honesty note: the guide's
     * records are extracted from the documented release only, so an older
     * entry is a historical snapshot, never a re-extraction. Everything
     * renders through the shared render.js composers (documentedRelease /
     * releaseParts / releaseSentence is the footer's and hero's copy too).
     * The whole section is omitted when the releases data or the release
     * axis is absent, so the page degrades to its Vanilla-vs-EX
     * comparison untouched. */
    var releasesBlock = site.releases && typeof site.releases === 'object' ? site.releases : null;
    var releasesList = releasesBlock && Array.isArray(releasesBlock.list) ? releasesBlock.list : [];
    var documentedEntry = ROGUE.documentedRelease(site);
    var releaseAxisReady =
      typeof ROGUE.setRelease === 'function' && typeof ROGUE.onReleaseChange === 'function';

    /** The releases.list entry an id names, or null. */
    function releaseById(id) {
      for (var i = 0; i < releasesList.length; i++) {
        if (releasesList[i] && releasesList[i].id === id) return releasesList[i];
      }
      return null;
    }

    /** The chip row: one button.chip per list entry (the list's own
     * newest-first order), aria-pressed on the current selection (the
     * pressed ring is page-scoped CSS, the dex-match/items filter chip
     * precedent). */
    function releaseChipsHtml(current) {
      return (
        '<div class="chip-row releases__chips" role="group" aria-label="Game release">' +
        releasesList
          .map(function (entry) {
            if (!entry || typeof entry.id !== 'string') return '';
            var pressed = entry.id === current;
            var name = typeof entry.name === 'string' && entry.name !== '' ? entry.name : entry.id;
            return (
              '<button type="button" class="chip releases__chip" data-release="' +
              ROGUE.esc(entry.id) +
              '" aria-pressed="' +
              String(pressed) +
              '">' +
              ROGUE.esc(name) +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    }

    /** The selected release's detail: name, date and save-version marker,
     * the per-branch version chips (branches the entry lacks are skipped by
     * the shared composer), and the entry's source citation (the
     * commit-pinned refs become permalinks through ROGUE.citeHtml). */
    function releaseDetailHtml(entry) {
      if (!entry) return '';
      var meta = [];
      if (typeof entry.date === 'string' && entry.date !== '') {
        meta.push('<span>Released ' + ROGUE.esc(entry.date) + '</span>');
      }
      if (typeof entry.saveVersion === 'string' && entry.saveVersion !== '') {
        meta.push('<span>Save compatibility: ' + ROGUE.esc(entry.saveVersion) + '</span>');
      }
      var versionChips = ROGUE.releaseParts(site, entry)
        .map(function (part) {
          return '<span class="chip">' + ROGUE.esc(part) + '</span>';
        })
        .join('');
      return (
        '<div class="releases__detail">' +
        '<h3 class="releases__name">' + ROGUE.esc(entry.name) + '</h3>' +
        (meta.length ? '<p class="releases__meta">' + meta.join('') + '</p>' : '') +
        (versionChips ? '<div class="chip-row releases__versions">' + versionChips + '</div>' : '') +
        (entry.source ? '<p class="card__source">' + ROGUE.citeHtml(entry.source) + '</p>' : '') +
        '</div>'
      );
    }

    /** The honesty note (issue #211): shown only when the selection is NOT
     * the documented release. Synthesized from the documented entry's NAME
     * only: the note must never carry the documented release's date or
     * saveVersion while another release is on display (the test pins
     * exactly that), and it never claims a re-extraction: the records are
     * the documented baseline's, the entry is a historical snapshot. */
    function releasesHonestyHtml(current) {
      if (!documentedEntry || current === documentedEntry.id) return '';
      // "an older release" below is data-backed, not luck: the build gate
      // (dates strictly descending + documented === list[0]) and the
      // releases lockstep test (test/baseline.test.mjs) guarantee every
      // non-documented entry is older than the documented release.
      return (
        '<p class="releases-honesty">The guide\'s records are extracted from the ' +
        ROGUE.esc(documentedEntry.name) +
        ' baseline. This entry documents an older release, shown here as a historical snapshot: the comparison rows below still describe the documented release.</p>'
      );
    }

    /** The #releases body: chip row + selected detail + honesty note
     * (re-rendered on every release change; the section head is static). */
    function releasesBodyHtml() {
      var current = ROGUE.release;
      return releaseChipsHtml(current) + releaseDetailHtml(releaseById(current)) + releasesHonestyHtml(current);
    }

    var releasesHtml = '';
    if (releaseAxisReady && documentedEntry && releasesList.length) {
      releasesHtml =
        '<section class="section" id="releases">' +
        '<div class="section__head">' +
        '<p class="eyebrow">Documented releases</p>' +
        '<h2>Pick the release you are playing</h2>' +
        '<p>The guide\'s records are extracted from the documented release. Older entries are historical snapshots, shown for reference.</p>' +
        '</div>' +
        '<div class="section__body" id="releases-body">' +
        releasesBodyHtml() +
        '</div>' +
        '</section>';
    }

    var html = '<h1>' + ROGUE.esc(((site.pages || {}).versions || {}).title || 'Versions') + '</h1>';

    /* The documented releases selector (issue #211): the first content
     * block after the h1 (its #releases anchor is the home hero release
     * line's link target). */
    html += releasesHtml;

    /* Intro prose (data/versions.json). */
    html += ROGUE.proseSections(data.prose);

    /* The section strip (issue #98): one chip per difference category
     * (first-appearance order), anchoring to the category's first row's
     * deep link (the at-a-glance overview strip below does the same
     * anchor with its version-scoped counts). */
    html +=
      ROGUE.sectionNav(
        categories.map(function (cat) {
          return { id: cat, anchor: ROGUE.recId('versions', firstRecordOf[cat].id), label: cat };
        }),
        'Difference categories'
      );

    var rows = records.map(row).join('');

    /* The master list of differences (overview strip above the rows). */
    html +=
      '<section class="section"><div class="section__head">' +
      '<p class="eyebrow">Feature by feature</p>' +
      '<h2>' + ROGUE.esc((data.meta && data.meta.title) || 'Vanilla vs Expansion') + '</h2>' +
      '<p>' + ROGUE.esc((data.meta && data.meta.description) || '') + '</p>' +
      '</div><div class="section__body">' +
      '<div class="voverview" id="' + OVERVIEW_ID + '">' + overviewHtml(ROGUE.version) + '</div>' +
      '<div class="diffs diffs--' + ROGUE.esc(ROGUE.version) + '" id="' + DIFFS_ID + '">' +
      rows +
      '</div></div></section>';

    var main = document.querySelector('main');
    if (main) main.innerHTML = html;

    /* The toggle re-highlights the rows and re-renders the overview strip. */
    var diffsEl = document.getElementById(DIFFS_ID);
    var overviewEl = document.getElementById(OVERVIEW_ID);
    function syncDiffs() {
      if (diffsEl) {
        diffsEl.classList.toggle('diffs--vanilla', ROGUE.version === 'vanilla');
        diffsEl.classList.toggle('diffs--ex', ROGUE.version === 'ex');
      }
      if (overviewEl) overviewEl.innerHTML = overviewHtml(ROGUE.version);
    }
    syncDiffs();
    ROGUE.onChange(syncDiffs);

    /* The release selector's wiring (issue #211): ONE delegated click
     * listener on the section (the items.js strip pattern: a click on the
     * chip resolves to its button, and the listener survives the body's
     * innerHTML re-swaps), calling ROGUE.setRelease, which validates,
     * persists, rewrites the URL and notifies; the body re-renders on
     * every change. */
    var releasesEl = document.getElementById('releases');
    var releasesBodyEl = document.getElementById('releases-body');
    if (releasesEl && releasesBodyEl) {
      releasesEl.addEventListener('click', function (ev) {
        var chip = ev.target && ev.target.closest ? ev.target.closest('button[data-release]') : null;
        if (!chip || !releasesEl.contains(chip)) return;
        ROGUE.setRelease(chip.getAttribute('data-release'));
      });
      ROGUE.onReleaseChange(function () {
        releasesBodyEl.innerHTML = releasesBodyHtml();
      });
    }
  });
})();
