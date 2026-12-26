/*
 * render.js: shared rendering helpers and pure utilities. Loads after
 * nav.js; page scripts build on these.
 *
 * Exposes: ROGUE.esc(s), ROGUE.badgeClass(record), ROGUE.badge(record),
 * ROGUE.paragraphs(text), ROGUE.cards(records[, fileStem]),
 * ROGUE.simpleCard(record[, id]), ROGUE.recId(fileStem, recordId),
 * ROGUE.formKey(recordId, formName), ROGUE.pageHref(pageId),
 * ROGUE.documentedRelease(site), ROGUE.releaseParts(site, entry),
 * ROGUE.releaseSentence(site, entry),
 * ROGUE.table(records, columns), ROGUE.proseSections(prose),
 * ROGUE.section(id, eyebrow, heading, intro, body), ROGUE.chip(text),
 * ROGUE.typeChip(type),
 * ROGUE.stepStrip(steps[, label]), ROGUE.proseById(data, id),
 * ROGUE.byCategory(records, category), ROGUE.versionLabel(id),
 * ROGUE.resolvePlaceholders(text), ROGUE.groupTitle(id),
 * ROGUE.effective(record[, keys]),
 * ROGUE.diffNote(record[, text]), ROGUE.citeHtml(source).
 */
(function () {
  'use strict';

  var ROGUE = window.ROGUE = window.ROGUE || {};

  /** The game's quest-text placeholders and their in-game words. */
  var PLACEHOLDERS = { PKMN: 'Pokémon', POKEBLOCK: 'Pokéblock' };

  /** Escape a value for safe insertion into HTML. */
  ROGUE.esc = function (s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  /**
   * A record card's stable deep-link DOM id (issue #45):
   * 'rec-<fileStem>-<recordId>'. Derived from the record's identity, so it
   * is VERSION-INDEPENDENT: a Vanilla/EX re-render emits the same id for
   * the same record (a record that only exists in one build simply is not
   * rendered under the other). The search index (search-index.js) anchors
   * its record entries at this same string.
   *
   * HALF ONE OF THE ANCHOR SCHEME: `formKey` below is half two, and the
   * pair is one contract (issue #179 / PR 7 D1): this function builds the
   * `rec-<stem>-…` anchor, `formKey` builds the key that goes INSIDE it.
   * On the Pokédex page the second argument is an ENTRY key, not always a
   * bare record id: `record.id` for a base entry, `ROGUE.formKey(record.id,
   * form.name)` for a functional form, so a pokedex anchor is
   * 'rec-pokedex-<entryKey>' either way. Every other page passes a record
   * id and is untouched: no other data file carries forms.
   */
  ROGUE.recId = function (fileStem, recordId) {
    return 'rec-' + fileStem + '-' + recordId;
  };

  /**
   * A FORM entry's key (issue #179 / PR 7 D1 + D3): the record id, a `~`
   * separator, then the form's display name normalised: lowercase → every
   * character outside [a-z0-9] becomes '-' → collapse runs of '-' → trim
   * leading and trailing '-'. 'charizard' + 'Mega Charizard X' →
   * 'charizard~mega-charizard-x'. The slug is [a-z0-9-], so it is URL-safe
   * by construction and `~` is unreserved in a fragment (no %-encoding).
   *
   * THIS IS THE SINGLE SOURCE OF THE ENTRY-KEY SCHEME, and with recId above
   * (the anchor scheme) the two halves are one contract: a base entry's key
   * is its record id, a functional form's key is this, and every other
   * identity string on the Pokédex page: the article's DOM id, the tile
   * href, `data-dex-entry`, the entry index's map key, `state.selection`,
   * the prev/next and evolution-cell hrefs: is that SAME string. Tests
   * load this file into a node:vm sandbox to derive the expected keys rather
   * than mirror the normalisation.
   *
   * Injectivity is a DATA invariant, not a property of this function: two
   * forms of one record whose names normalise ALIKE (Ho-Oh / Ho Oh) would
   * share one URL. It is pinned per record (non-empty and unique) by
   * test/mega-roster.test.mjs, so a future collision fails loudly instead of
   * silently repointing a link.
   *
   * ⚠️ HARD RULE: a form key contains `~`, which is a CSS COMBINATOR, so a
   * form anchor is NEVER a valid CSS selector:
   * '#rec-pokedex-charizard~mega-charizard-x' parses as a sibling
   * combinator, and querySelector on it throws or matches nothing. EVERY
   * lookup of a form entry is document.getElementById(key), in the page and
   * in every test.
   *
   * Pure, dependency-free and total: any string in, any string out. An empty
   * result (a name with no [a-z0-9] character at all) is a DATA fault the
   * test guard catches, not a condition this function special-cases.
   */
  ROGUE.formKey = function (recordId, formName) {
    var slug = String(formName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return recordId + '~' + slug;
  };

  /**
   * A page's canonical LINK form (issue #175 D-A): `'./<id>'`: relative,
   * extension-less. A LINK change, not a file move: the shells keep their
   * `.html` names and every `.html` URL keeps resolving, because GitHub
   * Pages already serves the extension-less path. That premise is measured,
   * not assumed, by test/e2e.test.mjs's "served clean URLs return 200
   * byte-identical to their .html twin and an unknown path 404s", which runs
   * against test/helpers/static-server.mjs: the helper that implements
   * Pages' two URL rules. `/quests` and `/quests.html` share a directory,
   * so every `./`-relative asset resolves identically: no asset path
   * changes.
   *
   * Home is `'./index'`, NOT `'./'`: `index` is data/site.json's nav[0], so
   * ONE rule covers all eleven pages with no special case, and the result
   * keeps the `[a-z-]+` shape that test/search.test.mjs's shape assertion
   * and this module's consumers rely on. The link form and the DECLARED
   * form (the sitemap `<loc>` and the shells' `og:url`) then agree, which
   * is what crawl consistency needs.
   *
   * This is the single source of the site's page-link form. Build-time
   * rewriting is not an alternative: the shells' hrefs are static, but
   * nav.js builds `'./' + id` from data/site.json at run time, so the rule
   * has to be callable from the page.
   *
   * Pure, dependency-free and total: any string in, any string out. It does
   * NOT validate the id: a nav id with no `pages` entry is rejected at
   * build time (scripts/build.mjs), and a table value that names no real
   * page is what the search index's sanity check is for, so neither is
   * special-cased here.
   */
  ROGUE.pageHref = function (pageId) {
    return './' + pageId;
  };

  /**
   * The DOCUMENTED game release entry (issue #211): the `releases.list`
   * entry `releases.documented` names, or null when the releases block is
   * absent or unresolvable. THE single lookup every release surface shares:
   * the footer line (nav.js releaseParagraph), the home hero's above-the-fold
   * release line (pages/home.js) and the Versions page #releases selector
   * (pages/versions.js + js/release.js) all derive from the data/site.json
   * `releases` block, so a future release is a data change only.
   */
  ROGUE.documentedRelease = function (site) {
    var releases = site && site.releases;
    if (!releases || typeof releases !== 'object') return null;
    var list = Array.isArray(releases.list) ? releases.list : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === releases.documented) return list[i];
    }
    return null;
  };

  /**
   * The per-branch version clauses of a `releases.list` entry (issue #211):
   * one "Label version" string per branch of `versions.order` that the
   * entry's `versions` actually carries, in versions.order order. A
   * historical entry may lack a branch (scripts/build.mjs validateReleases
   * accepts a non-empty subset for non-documented entries), and a lacking
   * branch is SKIPPED, never rendered as a bare label. A version string
   * that already carries its branch label as a whole-word prefix is kept
   * as-is (the expansion's "EX v…" does), so a naive label join never
   * doubles it; a bare indexOf prefix check would silently drop the label
   * for a version that merely starts with its letters, e.g. "EX" vs a
   * future "EXclusive v1".
   */
  ROGUE.releaseParts = function (site, entry) {
    var vs = (site && site.versions) || {};
    var order = Array.isArray(vs.order) ? vs.order : [];
    var labels = vs.labels || {};
    var versions = (entry && entry.versions) || {};
    var parts = [];
    order.forEach(function (id) {
      var version = versions[id];
      if (typeof version !== 'string' || version === '') return;
      var label = labels[id] || id;
      parts.push(version === label || version.indexOf(label + ' ') === 0 ? version : label + ' ' + version);
    });
    return parts;
  };

  /**
   * The shared documented-release SENTENCE (issue #211): "These docs are
   * based on game release <name>: <per-branch clauses>." The ONE copy of
   * the factual line the footer carries (nav.js releaseParagraph) and the
   * home hero repeats above the fold (pages/home.js), built entirely from
   * data/site.json: no release name or version string is hardcoded by any
   * caller. Null when the entry is unresolvable, carries no name, or has
   * no version clauses, so callers omit the line (the same defensive
   * pattern the footer's text/source lines use).
   */
  ROGUE.releaseSentence = function (site, entry) {
    if (!entry || typeof entry.name !== 'string' || entry.name === '') return null;
    var parts = ROGUE.releaseParts(site, entry);
    if (!parts.length) return null;
    return 'These docs are based on game release ' + entry.name + ': ' + parts.join(', ') + '.';
  };

  /** Version badge CSS class for a record: badge--both | badge--ex | badge--vanilla. */
  ROGUE.badgeClass = function (record) {
    var vs = record && Array.isArray(record.versions) ? record.versions : [];
    var hasVanilla = vs.indexOf('vanilla') !== -1;
    var hasEx = vs.indexOf('ex') !== -1;
    if (hasVanilla && hasEx) return 'badge--both';
    if (hasEx) return 'badge--ex';
    if (hasVanilla) return 'badge--vanilla';
    return 'badge--both';
  };

  function siteOrEmpty() {
    try {
      return ROGUE.site();
    } catch (e) {
      return {};
    }
  }

  function badgeHtml(record) {
    var labels = ((siteOrEmpty().versions || {}).labels) || {};
    var vs = record && Array.isArray(record.versions) ? record.versions : [];
    var label;
    if (vs.indexOf('vanilla') !== -1 && vs.indexOf('ex') !== -1) {
      label = labels.both || 'Both';
    } else {
      label = labels[vs[0]] || labels.both || 'Both';
    }
    return '<span class="badge ' + ROGUE.badgeClass(record) + '">' + ROGUE.esc(label) + '</span>';
  }


  /** Split prose text on blank lines into escaped <p> paragraphs. */
  function paragraphs(text) {
    return String(text === null || text === undefined ? '' : text)
      .split(/\n{2,}/)
      .map(function (t) {
        return t.trim();
      })
      .filter(Boolean)
      .map(function (t) {
        return '<p>' + ROGUE.esc(t) + '</p>';
      })
      .join('');
  }

  /** Prose text → escaped <p> paragraphs (the same rule ROGUE.proseSections uses). */
  ROGUE.paragraphs = function (text) {
    return paragraphs(text);
  };

  /** Version badge markup for a record (the same badge ROGUE.cards() emits). */
  ROGUE.badge = function (record) {
    return badgeHtml(record);
  };

  /**
   * Records → card markup (call ROGUE.filter(records) first for version
   * scoping). `fileStem`, when given, gives every card its deep-link id
   * (ROGUE.recId: issue #45).
   */
  ROGUE.cards = function (records, fileStem) {
    return (Array.isArray(records) ? records : [])
      .map(function (r) {
        var html = '<article class="card"' + (fileStem && r.id ? ' id="' + ROGUE.esc(ROGUE.recId(fileStem, r.id)) + '"' : '') + '>';
        html +=
          '<div class="card__head"><h3 class="card__title">' +
          ROGUE.esc(r.name) +
          '</h3>' + badgeHtml(r) + '</div>';
        if (r.description) html += '<p class="card__desc">' + ROGUE.esc(r.description) + '</p>';
        if (r.source) html += '<p class="card__source">' + ROGUE.citeHtml(r.source) + '</p>';
        return html + '</article>';
      })
      .join('');
  };

  /**
   * Records → table markup.
   * @param {Array} records data records
   * @param {Array<{key: string, label: string, html?: boolean}>} columns
   *   table columns; a column flagged `html: true` takes the record's
   *   field value as pre-escaped HTML (the caller owns the escaping):
   *   every other column is escaped as usual. The Pokedex move tables
   *   (pages/pokedex.js, issue #99) use it for the Move/Type/Pow/Acc/
   *   PP cells; their Effect column stays plain.
   */
  ROGUE.table = function (records, columns) {
    if (!Array.isArray(columns) || columns.length === 0) return '';
    var head =
      '<tr>' +
      columns.map(function (c) {
        return '<th scope="col">' + ROGUE.esc(c.label) + '</th>';
      }).join('') +
      '</tr>';
    var rows = (Array.isArray(records) ? records : [])
      .map(function (r) {
        return (
          '<tr>' +
          columns
            .map(function (c) {
              var v = r ? r[c.key] : '';
              var text = typeof v === 'string' ? v : v === null || v === undefined ? '' : JSON.stringify(v);
              return '<td>' + (c.html ? text : ROGUE.esc(text)) + '</td>';
            })
            .join('') +
          '</tr>'
        );
      })
      .join('');
    return '<table class="table"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>';
  };

  /** Prose array → stacked <section> markup. */
  ROGUE.proseSections = function (prose) {
    return (Array.isArray(prose) ? prose : [])
      .map(function (p, i) {
        var id = p.id ? ' id="' + ROGUE.esc(p.id) + '"' : '';
        return (
          '<section class="section"' + id + '>' +
          '<div class="section__head"><h2>' + ROGUE.esc(p.heading) + '</h2></div>' +
          '<div class="section__body">' + paragraphs(p.text) + '</div>' +
          '</section>'
        );
      })
      .join('');
  };

  /** Page section: .section with head (eyebrow + heading + optional intro line) and body. */
  ROGUE.section = function (id, eyebrow, heading, intro, body) {
    var html = '<section class="section" id="' + ROGUE.esc(id) + '">';
    html += '<div class="section__head">';
    if (eyebrow) html += '<p class="eyebrow">' + ROGUE.esc(eyebrow) + '</p>';
    html += '<h2>' + ROGUE.esc(heading) + '</h2>';
    if (intro) html += '<p>' + ROGUE.esc(intro) + '</p>';
    html += '</div>';
    html += '<div class="section__body">' + body + '</div></section>';
    return html;
  };

  /** A single .chip tag of escaped text. */
  ROGUE.chip = function (text) {
    return '<span class="chip">' + ROGUE.esc(text) + '</span>';
  };

  /* The 18 EX-standard Pokémon types (the typeChart order minus the
   * move-only non-defenders Mystery/Stellar): the values the .chip--<type>
   * modifier family in components.css is named for. */
  var TYPE_MODIFIERS = {
    normal: 'chip--normal',
    fighting: 'chip--fighting',
    flying: 'chip--flying',
    poison: 'chip--poison',
    ground: 'chip--ground',
    rock: 'chip--rock',
    bug: 'chip--bug',
    ghost: 'chip--ghost',
    steel: 'chip--steel',
    fire: 'chip--fire',
    water: 'chip--water',
    grass: 'chip--grass',
    electric: 'chip--electric',
    psychic: 'chip--psychic',
    ice: 'chip--ice',
    dragon: 'chip--dragon',
    dark: 'chip--dark',
    fairy: 'chip--fairy'
  };

  /** The .chip--<type> MODIFIER (leading space, '' when there is none) for one
   *  of the 18 EX-standard types (case-insensitive, trimmed): the plain
   *  '' for Mystery/Stellar/unknown. THE single source of the modifier map:
   *  ROGUE.typeChip wraps it in a <span>, and a caller building its own
   *  type-coloured element (the issue-#179 lens's <button> chips) reads it
   *  directly instead of re-typing the map or wrapping a span it cannot use. */
  ROGUE.typeModifier = function (type) {
    var key = typeof type === 'string' ? type.trim().toLowerCase() : '';
    return TYPE_MODIFIERS[key] ? ' ' + TYPE_MODIFIERS[key] : '';
  };

  /** A type chip (issue #173): the .chip--<type> modifier for one of the
   * 18 EX-standard types (case-insensitive, trimmed), the plain neutral
   * .chip for Mystery/Stellar/unknown: ROGUE.chip itself stays neutral
   * for the ~30 non-typing call sites (config/hub/section-nav/variants…).
   * The #171 tooltip reuses this: do not change its shape. */
  ROGUE.typeChip = function (type) {
    return '<span class="chip' + ROGUE.typeModifier(type) + '">' + ROGUE.esc(type) + '</span>';
  };

  /** The shared sticky in-page section strip (issue #98): one a.chip anchor
   *  per item. `items` = [{id, label, count?, anchor?, target?}]: each chip
   *  links to `#<anchor>` (defaulting to `#<id>`), and a present `count`
   *  appends a mono .section-nav__count span carrying data-count="<id>" (the
   *  quests page's live count updates key on that attribute, which is why
   *  `id` is the logical key while `anchor` may differ: the quest group
   *  divs are id'd `quest-<group>`). An item carrying a string `target`
   *  instead emits a `<button type="button" class="chip"
   *  data-target="<target>">` action chip (no anchor): an in-page jump the
   *  caller executes through its own delegated click listener (reopened
   *  #98: the pokedex species detail's strip). The `<button>` makes the
   *  hash contract unbreakable by construction (a chip click can never
   *  write the URL: sacred on hash-routed views, where any non-record hash
   *  would drop the page back to the overview), keeps the chip natively
   *  keyboard-activatable, and matches the .dex-filter__btn house pattern.
   *  `label` becomes the nav's aria-label. The sticky/pinned styling is the
   *  contract .section-nav rule in components.css: pages pass only their
   *  chips. */
  ROGUE.sectionNav = function (items, label) {
    if (!Array.isArray(items) || !items.length) return '';
    return (
      '<nav class="section-nav"' +
      (label ? ' aria-label="' + ROGUE.esc(label) + '"' : '') +
      '>' +
      items
        .map(function (item) {
          var count =
            item.count === undefined || item.count === null
              ? ''
              : ' <span class="section-nav__count" data-count="' +
                ROGUE.esc(item.id) +
                '">' +
                ROGUE.esc(String(item.count)) +
                '</span>';
          if (typeof item.target === 'string' && item.target) {
            return (
              '<button type="button" class="chip" data-target="' +
              ROGUE.esc(item.target) +
              '">' +
              ROGUE.esc(item.label) +
              count +
              '</button>'
            );
          }
          return (
            '<a class="chip" href="#' +
            ROGUE.esc(item.anchor || item.id) +
            '">' +
            ROGUE.esc(item.label) +
            count +
            '</a>'
          );
        })
        .join('') +
      '</nav>'
    );
  };

  /** A short true sequence (3–5 steps) as a wrapping numbered step strip. */
  ROGUE.stepStrip = function (steps, label) {
    if (!Array.isArray(steps) || !steps.length) return '';
    return (
      '<ol class="step-strip"' +
      (label ? ' aria-label="' + ROGUE.esc(label) + '"' : '') +
      '>' +
      steps
        .map(function (s, i) {
          return (
            '<li class="step-strip__step">' +
            '<span class="step-strip__index">' +
            (i + 1) +
            '</span>' +
            '<span class="step-strip__label">' +
            ROGUE.esc(s) +
            '</span>' +
            '</li>'
          );
        })
        .join('') +
      '</ol>'
    );
  };

  /** Plain record card: name, badge, description, diff note, source.
   *  `id`, when given, is the card's deep-link DOM id (ROGUE.recId). */
  ROGUE.simpleCard = function (record, id) {
    var html = '<article class="card"' + (id ? ' id="' + ROGUE.esc(id) + '"' : '') + '>';
    html += '<div class="card__head"><h3 class="card__title">' +
      ROGUE.esc(record.name) +
      '</h3>' +
      ROGUE.badge(record) +
      '</div>';
    if (record.description) html += '<p class="card__desc">' + ROGUE.esc(record.description) + '</p>';
    html += ROGUE.diffNote(record);
    if (record.source) html += '<p class="card__source">' + ROGUE.citeHtml(record.source) + '</p>';
    return html + '</article>';
  };

  /** One entry of a data file's `prose` array by id (null when absent). */
  ROGUE.proseById = function (data, id) {
    var list = data && Array.isArray(data.prose) ? data.prose : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  };

  /** The records of a data file whose `category` matches (unfiltered: apply ROGUE.filter). */
  ROGUE.byCategory = function (records, category) {
    return (Array.isArray(records) ? records : []).filter(function (r) {
      return r && r.category === category;
    });
  };

  /** The site's version label for a version id ("Vanilla"/"EX"), falling back to the id. */
  ROGUE.versionLabel = function (id) {
    var labels = ((siteOrEmpty().versions || {}).labels) || {};
    return labels[id] || id;
  };

  /**
   * A record's `source` citation string → HTML with every cited file (and
   * each of its line ranges) linked to a GitHub permalink at the pinned
   * baseline (data/site.json `citations`: repo URL + per-branch SHAs).
   *
   * Parses with the SAME grammar as scripts/verify/citations.mjs (keep in
   * sync): a citation is a `path @vanilla` / `path @origin/expansion` /
   * `path @<40-hex-sha>` match (the third form is commit-pinned: a
   * historical release with no tag cites its bump commit, and the ref
   * itself is the permalink SHA); its line refs are all `L<a>[-<b>]` from
   * that match up to the next one;
   * `identical`/`lines` are byte-identity claims (never linked); a
   * bare extension-less token (the `/` of `… / @origin/expansion L…`) is a
   * continuation of the previous citation's file on the other branch; `<…>`
   * is a glob (linked to its parent directory), and a continuation that
   * inherits a glob links that glob's parent directory on the new branch's
   * SHA instead of a broken literal `<…>` URL. No citation at all (method
   * cites, `(site data)`) or missing config → the whole string escaped
   * plain, so a page can never break on a source field.
   */
  ROGUE.citeHtml = function (source) {
    var text = String(source === null || source === undefined ? '' : source);
    // keep in sync with scripts/verify/citations.mjs (third ref form:
    // commit-pinned 40-hex SHA). Deliberate asymmetry: no trailing
    // (?![0-9a-f]) lookahead (the CI SHA fetch in .github/workflows/pages.yml
    // pins exactly 40), so a 41+ hex typo links its first 40 chars while the
    // verifier fails it loudly at its SHA existence gate: never a silent
    // skip, and CI never fetches a garbage prefix.
    // Token class (keep in sync with scripts/verify/citations.mjs): path
    // characters plus `*`/`?` wildcards and literal `+`/`~` filenames.
    var CITATION_RE = /([A-Za-z0-9_\-./<>*+~?]+)\s+@(vanilla|origin\/expansion|[0-9a-f]{40})/g;
    var LINE_REF_RE = /L(\d+)(?:-(\d+))?/g; // keep in sync with scripts/verify/citations.mjs
    var CLAIM_TOKENS = ['identical', 'lines']; // keep in sync with scripts/verify/citations.mjs
    var citations = siteOrEmpty().citations;
    var repo = citations && typeof citations.repo === 'string' ? citations.repo : '';
    var refShas = (citations && citations.ref) || {};
    if (!repo || !refShas.vanilla || !refShas.expansion) return ROGUE.esc(text);

    var shaFor = function (ref) {
      // Commit-pinned cite: the ref IS the pinned commit SHA (mirror of the
      // SHA_RE check in scripts/verify/citations.mjs, keep in sync).
      if (/^[0-9a-f]{40}$/.test(ref)) return ref;
      return ref === 'vanilla' ? refShas.vanilla : refShas.expansion;
    };
    // Token classification mirrors classifyToken() in scripts/verify/citations.mjs (order matters: claims first).
    var classifyToken = function (token) {
      if (CLAIM_TOKENS.indexOf(token) !== -1) return 'claim';
      if (token.indexOf('<') !== -1 || token.indexOf('*') !== -1 || token.indexOf('?') !== -1) return 'glob';
      if (token === 'Makefile' || /\.[A-Za-z0-9]+$/.test(token)) return 'path';
      return 'continuation';
    };
    var anchor = function (href, label) {
      return '<a href="' + ROGUE.esc(href) + '" target="_blank" rel="noopener">' + label + '</a>';
    };

    var matches = [];
    var m;
    CITATION_RE.lastIndex = 0;
    while ((m = CITATION_RE.exec(text)) !== null) {
      matches.push({ text: m[0], token: m[1], ref: m[2], start: m.index, end: m.index + m[0].length });
    }
    if (matches.length === 0) return ROGUE.esc(text);

    var html = '';
    var cursor = 0; // end of the region already emitted into `html`
    var lastValid = null; // most recent path/glob token: the file continuations inherit
    for (var i = 0; i < matches.length; i++) {
      var match = matches[i];
      html += ROGUE.esc(text.slice(cursor, match.start));
      // Line refs for this citation: from the end of the match to the next
      // match (annotation L-refs included): same segment as the verifier.
      var segmentEnd = i + 1 < matches.length ? matches[i + 1].start : text.length;
      var segment = text.slice(match.end, segmentEnd);
      var lineRefs = [];
      var lm;
      LINE_REF_RE.lastIndex = 0;
      while ((lm = LINE_REF_RE.exec(segment)) !== null) {
        lineRefs.push({ start: lm.index, end: lm.index + lm[0].length, a: Number(lm[1]), b: lm[2] ? Number(lm[2]) : Number(lm[1]), text: lm[0] });
      }

      var kind = classifyToken(match.token);
      if (kind === 'claim') {
        // Byte-identity claim: plain text, never a link target (the text up
        // to the next citation stays plain too).
        html += ROGUE.esc(match.text + text.slice(match.end, segmentEnd));
        cursor = segmentEnd;
        continue;
      }

      var file = kind === 'continuation' ? lastValid : match.token;
      var sha = shaFor(match.ref);
      if (!file || !sha) {
        // Continuation with nothing to inherit, or unconfigured SHA: plain.
        html += ROGUE.esc(match.text + text.slice(match.end, segmentEnd));
        cursor = segmentEnd;
        continue;
      }
      var baseHref = repo + '/blob/' + sha + '/' + file;

      var wildcardIndex = Math.min.apply(null, ['<', '*', '?'].map(function (c) { var idx = file.indexOf(c); return idx === -1 ? Number.POSITIVE_INFINITY : idx; }));
      if (kind === 'glob' || (kind === 'continuation' && wildcardIndex !== Number.POSITIVE_INFINITY)) {
        // Glob, or a continuation inheriting a glob file: link the parent
        // directory (strip from the first `<`/`*`/`?` wildcard, keep a
        // trailing "/"); the segment carries no line anchors (the verifier
        // skips glob line refs too, so the two parsers stay identical).
        var dirPrefix = wildcardIndex === Number.POSITIVE_INFINITY ? '' : file.slice(0, wildcardIndex);
        if (dirPrefix.indexOf('/') === -1) {
          // No directory to link to: render the citation plain.
          html += ROGUE.esc(match.text);
        } else {
          if (dirPrefix.charAt(dirPrefix.length - 1) !== '/') dirPrefix += '/';
          if (kind === 'continuation') {
            // The bare token stays plain; the "@ref" tail links the inherited
            // glob's parent directory on this branch's SHA.
            var at = match.text.indexOf('@');
            html += ROGUE.esc(match.text.slice(0, at));
            html += anchor(repo + '/blob/' + sha + '/' + dirPrefix, ROGUE.esc('@' + match.ref));
          } else {
            html += anchor(repo + '/blob/' + sha + '/' + dirPrefix, ROGUE.esc(match.text));
          }
        }
        html += ROGUE.esc(segment);
        cursor = segmentEnd;
        if (kind === 'glob') lastValid = match.token;
        continue;
      }

      if (kind === 'continuation') {
        // The bare token (e.g. "/ ") stays plain; the "@ref" tail links the
        // inherited file on the other branch's SHA.
        var at = match.text.indexOf('@');
        html += ROGUE.esc(match.text.slice(0, at));
        html += anchor(baseHref, ROGUE.esc('@' + match.ref));
      } else {
        // Concrete file: the whole "path @ref" match is the file link.
        html += anchor(baseHref, ROGUE.esc(match.text));
        lastValid = match.token;
      }

      // Each line ref in the segment gets its own anchor to that file's line(s).
      var segCursor = 0;
      for (var j = 0; j < lineRefs.length; j++) {
        var lr = lineRefs[j];
        html += ROGUE.esc(segment.slice(segCursor, lr.start));
        html += anchor(baseHref + '#L' + lr.a + (lr.b !== lr.a ? '-L' + lr.b : ''), ROGUE.esc(lr.text));
        segCursor = lr.end;
      }
      html += ROGUE.esc(segment.slice(segCursor));
      cursor = segmentEnd;
    }
    return html;
  };

  /**
   * Replace the game's {PKMN}/{POKEBLOCK} text placeholders with their
   * in-game words ("Pokémon"/"Pokéblock"): the single source of truth
   * for quest text (card rendering and search indexing both go through
   * this). Unknown {…} tokens stay as-is.
   */
  ROGUE.resolvePlaceholders = function (text) {
    return String(text === null || text === undefined ? '' : text).replace(/\{(PKMN|POKEBLOCK)\}/g, function (m, key) {
      return PLACEHOLDERS[key] || m;
    });
  };

  /**
   * A quest display-group id → its display title: "final_quests" →
   * "Final Quests" (underscore-split, each word first-letter capitalized).
   * The single source of the rule: the quests page (pages/quests.js) and
   * the search index (search-index.js) both use it.
   */
  ROGUE.groupTitle = function (id) {
    return String(id)
      .split('_')
      .map(function (w) {
        return w ? w.charAt(0).toUpperCase() + w.slice(1) : w;
      })
      .join(' ');
  };

  /**
   * A record's fields for the ACTIVE version: a shallow copy of the
   * record's top-level fields (the EX variant) with the active version's
   * structured `differences.<version>` object overrides applied on top.
   * `keys`, when given, is an allow-list: only those field names may be
   * overridden (all other top-level fields are copied either way). Records
   * whose `differences` is a string note (or absent) pass through
   * untouched.
   */
  ROGUE.effective = function (record, keys) {
    var out = {};
    if (record && typeof record === 'object') {
      for (var k in record) {
        if (Object.prototype.hasOwnProperty.call(record, k)) out[k] = record[k];
      }
    }
    var diff = record ? record.differences : null;
    var side = diff && typeof diff === 'object' ? diff[ROGUE.version] : null;
    if (side && typeof side === 'object') {
      Object.keys(side).forEach(function (key) {
        if (side[key] === undefined) return;
        if (Array.isArray(keys) && keys.indexOf(key) === -1) return;
        out[key] = side[key];
      });
    }
    return out;
  };

  /**
   * The "Differs in <other version>" footnote for a record whose data
   * carries per-version `differences`. The note text defaults to the other
   * side's `differences` string; pass a second argument to supply
   * pre-formatted text (e.g. structured per-version fields).
   *
   * VERSION-EXCLUSIVE fallback: a record that ships in only one build
   * (e.g. an EX-only item) with a single-sided `differences` keyed by its
   * own build has no other side to differ from, and `ROGUE.filter` never
   * renders it under the other build, so the other-side lookup would
   * silently drop its only note. When the other side is absent and the
   * record is version-exclusive for the active build, render the
   * own-side string instead, labelled with the active build ("In EX").
   * Shared records keep the other-side rule: a both-build record with
   * only an `ex` side still shows no note under EX. Structured sides
   * (non-strings) never take the fallback: callers that format them
   * pass `text` explicitly.
   */
  ROGUE.diffNote = function (record, text) {
    var other = ROGUE.version === 'vanilla' ? 'ex' : 'vanilla';
    var label = 'Differs in ' + ROGUE.versionLabel(other);
    if (text === undefined) {
      var diff = record && record.differences;
      if (!diff || typeof diff !== 'object') return '';
      if (typeof diff[other] === 'string') {
        text = diff[other].trim();
      } else {
        var versions = record && Array.isArray(record.versions) ? record.versions : [];
        var exclusive =
          versions.length === 1 && versions[0] === ROGUE.version && typeof diff[ROGUE.version] === 'string';
        if (!exclusive) return '';
        text = diff[ROGUE.version].trim();
        label = 'In ' + ROGUE.versionLabel(ROGUE.version);
      }
    }
    if (!text) return '';
    return (
      '<p class="card__diff"><span class="field-label card__diff-label">' +
      ROGUE.esc(label) +
      '</span>' +
      ROGUE.esc(text) +
      '</p>'
    );
  };
})();
