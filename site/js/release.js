/*
 * release.js: documented game release state (issue #211, round 2; global
 * from round 3). Loads after version.js (and the data bundle) on ALL 12
 * shells: the header release control (js/nav.js emits it on every page)
 * reads ROGUE.release everywhere, while #releases remains the Versions
 * page's detail surface; the state module itself is page-agnostic.
 *
 * The release axis is the SECOND axis beside the Vanilla/EX branch axis:
 * which documented game release the site shows facts for (the header
 * control on every page + the Versions page #releases selector).
 *
 * Precedence (mirrors version.js's ?version= contract, issue #124):
 * ?release= URL param > localStorage ('emerald-rogue-release') >
 * `releases.documented` from data/site.json. A ?release= param is an
 * intentional ONE-TIME override: it wins for that load only and is never
 * persisted; an EXPLICIT chip click is what persists the choice (including
 * a click on the chip the param already activated).
 *
 * Exposes: ROGUE.release, ROGUE.setRelease(id), ROGUE.onReleaseChange(fn).
 *
 * INERT by construction when the releases data is absent or malformed (no
 * release surface can exist without it, neither the #releases section nor
 * the header control, so the module never throws on a page that does not
 * use the release axis): every validator then rejects
 * every candidate, ROGUE.release is null, setRelease(id) returns false and
 * no listener ever fires. The data is read straight off window.ROGUE_DATA_SITE
 * (the bundle global data.js wraps), the same source version.js reads for
 * defaultVersion: this module parses before data.js, exactly like version.js.
 */
(function () {
  'use strict';

  var ROGUE = window.ROGUE = window.ROGUE || {};
  var STORAGE_KEY = 'emerald-rogue-release';
  var listeners = [];

  /** The bundled site.json `releases` block, or null when absent/malformed.
   * Defensive-only: no live page lacks the releases block, so this null path
   * has no test by design (do not go hunting for one). */
  function releasesBlock() {
    try {
      var r = (window.ROGUE_DATA_SITE || {}).releases;
      return r && typeof r === 'object' ? r : null;
    } catch (e) {
      return null;
    }
  }

  /** Is `id` one of the releases.list entry ids? (The whitelist every
   * candidate is validated against: a stale ?release= param or stored id
   * names no entry and is rejected, exactly like version.js's ALLOWED.) */
  function valid(id) {
    var r = releasesBlock();
    var list = r && Array.isArray(r.list) ? r.list : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return true;
    }
    return false;
  }

  /** The documented release (releases.documented), validated; null when the
   * block is absent or the pointer names no entry. */
  function siteDefault() {
    var r = releasesBlock();
    var d = r ? r.documented : null;
    return valid(d) ? d : null;
  }

  function paramRelease() {
    try {
      var v = new URLSearchParams(window.location.search).get('release');
      return valid(v) ? v : null;
    } catch (e) {
      return null;
    }
  }

  function storedRelease() {
    try {
      var v = window.localStorage.getItem(STORAGE_KEY);
      return valid(v) ? v : null;
    } catch (e) {
      return null; // storage unavailable (file://, private mode)
    }
  }

  function writeUrl(id) {
    try {
      var url = new URL(window.location.href);
      url.searchParams.set('release', id);
      window.history.replaceState(window.history.state, '', url);
    } catch (e) {
      // best effort: some contexts (file://) disallow history rewrites
    }
  }

  // ?release= is an intentional one-time override: it takes precedence for
  // this load only and is never persisted to localStorage: an EXPLICIT chip
  // click is what persists the choice (the issue #124 semantics version.js
  // documents for ?version=).
  var state = paramRelease() || storedRelease() || siteDefault();

  Object.defineProperty(ROGUE, 'release', {
    enumerable: true,
    configurable: true,
    get: function () {
      return state;
    }
  });

  /** Set the active release. Persists the choice to localStorage +
   *  ?release=: even when the release is ALREADY active (the explicit click
   *  is the choice, while a ?release= load is a one-time override, and the
   *  stored preference must not depend on which came first). Notifies
   *  onReleaseChange listeners only on an actual change (a same-release
   *  click needs no re-render). Returns false for an id the bundled
   *  releases data does not carry. */
  ROGUE.setRelease = function (id) {
    if (!valid(id)) return false;
    var changed = id !== state;
    state = id;
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch (e) {
      // best effort
    }
    writeUrl(id);
    if (changed) {
      listeners.slice().forEach(function (fn) {
        try {
          fn(id);
        } catch (err) {
          window.console.error(err);
        }
      });
    }
    return true;
  };

  /** Subscribe to release changes. Returns an unsubscribe function. */
  ROGUE.onReleaseChange = function (fn) {
    if (typeof fn !== 'function') return function () {};
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (l) {
        return l !== fn;
      });
    };
  };
})();