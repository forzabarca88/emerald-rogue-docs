/*
 * search-index.js: pure, version-aware site-wide search index + query for
 * the search palette (issue #23). Loads after data.js + render.js (it uses
 * ROGUE.data/ROGUE.site and ROGUE.resolvePlaceholders) and before the page
 * scripts; the overlay UI that consumes this lands later. No DOM access:
 * the whole module is testable in a vm sandbox with the real data/*.json.
 *
 * Exposes:
 *   ROGUE.buildSearchIndex() → Array<Entry>
 *   ROGUE.searchQuery(entries, query, activeVersion) →
 *     { results: Array<Result>, total: number }
 *       results  the ranked list capped at search.maxResults
 *       total    the TOTAL number of matches found, before the cap:
 *                results.length when the cap does not bind; the overlay
 *                uses it to signpost truncation ("30 of 135" vs "30 of 30")
 *
 * Entry shape:
 *   { id, title, titleLower, text, textCase, page, anchor, versions,
 *     foldedText, foldMap, titleFolded, tokens, tokenPos, editions? }
 *     id          stable unique key ('page-…' / 'prose-…' / 'rec-…')
 *     title       display title (quest {PKMN}/{POKEBLOCK} placeholders resolved)
 *     titleLower  lowercased title
 *     text        the lowercased search haystack; ALWAYS starts with
 *                 titleLower, so a title match is also a body match
 *     textCase    the SAME haystack with its original casing: a 1:1
 *                 per-code-unit parallel of `text` (sanityCheck asserts
 *                 textCase.toLowerCase() === text), so matchIndex/matchEnd
 *                 (computed against the folded lowercased text) slice it
 *                 identically; the palette slices snippets from it
 *     page        relative page link in the site's CLEAN form ('./quests',
 *                 issue #175 D-A), written by ROGUE.pageHref: every caller
 *                 passes the bare page id (data/site.json nav), so the form
 *                 has ONE owner and cannot drift per table
 *     anchor      the deep-link target: the per-card DOM id
 *                 ('#rec-<file>-<recordId>') for record entries (issue
 *                 #45), the section/block id for prose entries, or ''
 *                 (page top)
 *     section     record entries only: the containing section's anchor,
 *                 the same-page scroll fallback when the card element is
 *                 absent (search.js navigate); absent for prose/page
 *                 entries and for the one cardless record
 *     versions    entry's version availability, e.g. ['vanilla','ex']:
 *                 used to scope results at QUERY time, not index time
 *     foldedText  `text` NFD-folded (combining marks stripped): precomputed
 *                 ONCE at build for the query (the fuzzy tier's unit, issue
 *                 #46); matching stays accent-insensitive
 *     foldMap     foldAccents' index map for foldedText: maps a folded
 *                 offset back to the un-folded text (identity for the
 *                 current precomposed data)
 *     titleFolded titleLower NFD-folded (the tier 0/1 exact tests)
 *     tokens      the whole tokens of foldedText (runs of [a-z0-9]),
 *                 first-occurrence order
 *     tokenPos    parallel first-occurrence position of each token in
 *                 foldedText (the fuzzy tier's matchIndex source)
 *     editions    split records ONLY (quest `differences` object sides, the
 *                 pokedex `vanilla` overlay, settings `optionsByVersion`):
 *                 { vanilla: Ed, ex: Ed }: one edition-scoped haystack per
 *                 build, Ed having the same { text, textCase, foldedText,
 *                 foldMap, tokens, tokenPos } shape as the entry (the
 *                 active build's field values, no other-edition text). The
 *                 entry's own text stays the UNION (issue #50 coverage);
 *                 searchQuery re-scopes the RESULT's text/textCase/span to
 *                 the active edition's Ed (issue #151: see the snippet
 *                 policy below) and labels other-edition-only matches
 *                 result.crossVersion
 *
 * Entry sources: one entry each: every data/site.json nav page (title +
 * description, anchor ''), data/site.json's own home-page content: the
 * `hero` block (eyebrow, title, subtitle, the stat value+label pairs)
 * and every `prose` block (heading + text; issue #50): every `prose`
 * block of the 17 content data files (heading + text + the structured
 * diagram fields), and every record of the 17 content files (name +
 * description + the per-version variant fields + the data-specific chip
 * text the rendering page emits + the structured diagram fields + both
 * string-form `differences` notes). The pokedex file is a LAZY chunk
 * (meta.lazy): pages that don't load dist/data/pokedex.js throw from
 * ROGUE.data('pokedex') and the file is skipped with a warn: the index
 * there simply has no pokedex entries (the pokedex page's palette is the
 * only one that indexes its ~1025 species). Array order: nav pages in site.json
 * nav order, then site.json's hero + prose blocks, then per content file
 * (in CONTENT_FILES order) its prose blocks in data order followed by its
 * records in data order. Prose blocks are anchored at the block's
 * own DOM id when the page renders it via ROGUE.proseSections, else at
 * the containing section's id. Three blocks (hub what-the-hub-is /
 * hub-in-the-loop, safari entry-criteria) are ALSO rendered on the
 * gameplay page: they get one entry per page (duplicate entries on
 * different pages are allowed; duplicate identical entries are not).
 *
 * Version strategy: the index is built ONCE, version-INDEPENDENT:
 *   - Where a record's content differs per build, the haystack is the
 *     UNION of both variants: quest `differences` object sides contribute
 *     every overridable field for BOTH sides (broader than the renderer's
 *     5-key scope: see variantValues below), and the six FAIRY-swap
 *     routes additionally contribute the Vanilla wild types parsed out of
 *     `differences.vanilla` the same way routes.js effectiveTypes() does,
 *     so Vanilla type names are searchable under EX and vice versa.
 *     ROGUE.effective is intentionally NOT called here: it is pinned to
 *     the ACTIVE version, and a version-independent index needs both
 *     sides at build time. variantValues() is the same "top-level +
 *     structured overrides" resolution parameterised by side; the B3
 *     tests lock its parity against ROGUE.effective for both versions.
 *     String-side notes likewise contribute BOTH sides to the union,
 *     while each edition haystack carries only its OWN note
 *     (stringDiffNotes): a note IS that build's wording, and the
 *     FAIRY-swap routes additionally swap their wild types per edition
 *     (the vanilla edition carries the parsed vanilla types, mirroring
 *     routes.js's effectiveTypes; the top-level `type` is the EX
 *     wording), so no edition's haystack carries the other build's types.
 *   - The entry's `versions` array (straight from the record) scopes
 *     results at query time, so EX-only quests never surface under
 *     Vanilla.
 *   - Tradeoff: nothing per-version exists that the union can't express:
 *     every per-build difference lives in an explicit field (structured
 *     `differences`, `optionsByVersion`, the routes "Wild types:" note).
 *     The structured diagram fields (see structuredText below) render
 *     identically in both builds: the one per-version structured value
 *     (the Grace `stack.caps` 90/150) is numeric and skipped by the
 *     strings-only rule. The only version-dependent rendered text outside
 *     the union is auto-generated page chrome (e.g. "19 on/off switches
 *     in EX"), which is not record content and is deliberately not
 *     indexed.
 *   - Snippets (issue #151): the union makes a shared record match on
 *     either build's wording (that coverage stays, issue #50), but the
 *     RESULT shown to the reader is edition-scoped: searchQuery re-scopes
 *     the result's text/textCase/matchIndex/matchEnd to the ACTIVE build's
 *     haystack (entry.editions[activeVersion]) whenever the entry carries
 *     one, and sets result.crossVersion to the other build's id when the
 *     match exists ONLY in the other build's text (the overlay then labels
 *     the row explicitly, e.g. "Match in EX"). A match in the active
 *     build's text is never labeled, and its snippet carries none of the
 *     other build's wording. (The one unlabelable edge: a multi-word match
 *     that exists only at the seam between the union's two edition
 *     segments (neither edition text contains it) keeps the union
 *     snippet without a label.) Snippets are sliced from `textCase`
 *     (original casing) at the matchIndex/matchEnd computed against the
 *     folded lowercased `text`: the two strings are 1:1 aligned per code
 *     unit, inside the selected haystack.
 *
 * Deep-link granularity (issue #45): record entries anchor at the
 * per-card DOM id 'rec-<fileId>-<recordId>': the id every page renderer
 * emits on its record cards (ROGUE.recId in render.js is the single
 * source of the scheme). The id is derived from the record's identity,
 * so it is VERSION-INDEPENDENT: a Vanilla/EX re-render emits the same
 * ids for the same records, and a record that only exists in one build
 * is simply not rendered under the other (its id never appears in the
 * DOM, and query-time version scoping keeps the entry out of the
 * results there). Prose entries keep their section anchors (section-level
 * deep links). The one record with no card of its own: the campaigns
 * trigger (its description is parsed into the config easter-egg phrase
 * table): keeps the section anchor (#config-campaigns). The card's
 * containing section rides along as the entry's `section` field: search.js
 * uses it as the same-page fallback when the card element is absent (a
 * re-render race, or the card hidden by an on-page filter). Quests used
 * to anchor at their display-group section (a quest whose group differs
 * per build: The Final Run. at the whole log, #quest-log); the
 * card-level id supersedes that: the card renders in the active
 * version's group under either build and keeps the same id in both.
 *
 * Matching (searchQuery) is accent-INSENSITIVE: query and haystack are
 * NFD-folded (combining marks stripped) before the substring test, so a
 * query for "pokemon" finds "Pokémon". Entry `text` stays plain
 * lowercased (the display casing lives in the 1:1 `textCase` parallel),
 * and folding is per-code-unit with an index map, so `matchIndex`/
 * `matchEnd` always bound a span of the un-folded `text`/`textCase`
 * (identity for the current precomposed data): the palette slices
 * `textCase` at that span for the original-cased snippet + highlight.
 *
 * Ranking is 4-tier, and every tier keeps the stable index order:
 *   tier 0  the folded title STARTS with the folded query (exact substring)
 *   tier 1  the folded title INCLUDES it (exact substring)
 *   tier 2  the folded body INCLUDES it (exact substring)
 *   tier 3  FUZZY-ONLY (issue #46, typo tolerance): the entry matches the
 *           full query NOWHERE exactly, but one of the query's folded
 *           tokens equals a whole folded text token at Levenshtein
 *           distance 1. Exact tiers are unchanged and ALWAYS rank before
 *           fuzzy-only matches (tier 0 < 1 < 2 < 3); a result carries
 *           `fuzzy: true` on tier 3 and `fuzzy: false` on tiers 0–2.
 *
 * Fuzzy-layer rules (issue #46): all deterministic, pure JS:
 *   - FOLD FIRST, then distance: both sides are NFD-folded + lowercased
 *     before Levenshtein, so the layer is accent-insensitive ("Pokémonn"
 *     folds to "pokemonn", one deletion from "pokemon").
 *   - TOKEN level: a query token (a run of [a-z0-9] in the folded query)
 *     matches a WHOLE text token at distance exactly 1: one deletion,
 *     insertion, substitution or transposition. The whole-query substring
 *     always wins: an entry the full query matches exactly never falls
 *     into tier 3, so a typo query surfaces the entries carrying the real
 *     word, ranked after the exact matches of the clean word.
 *   - UNKNOWN-WORD GUARD: a query token only contributes tier-3 matches
 *     when it appears NOWHERE as a whole token in the index. A word the
 *     site actually contains ("mega", "spring", "badge", …) is an exact
 *     word: counting its distance-1 neighbours would flood the results
 *     ("mega" would pull in the "meta" entries, "spring" the "string"
 *     ones, "mega evolution" would match 17 entries instead of the 4
 *     that contain the phrase). Fuzzy is a rescue for misspelled words,
 *     not an augmentation of known ones. The guard is version-independent
 *     (the index is built once, like everything else here); query-time
 *     version scoping still applies to the tier-3 results it produces.
 *   - MULTI-TOKEN QUERIES: a query matches if AT LEAST ONE of its tokens
 *     matches: exact substring on the full query (tiers 0–2) or an
 *     unknown token at distance 1 (tier 3); all tokens are NOT required.
 *     In practice tier 3 fires only when the query carries at least one
 *     unknown token, so a clean multi-token phrase ("mega evolution")
 *     stays exact-only.
 *   - SNIPPET/HIGHLIGHT: a fuzzy match has no contiguous matched
 *     substring. The result's matchIndex/matchEnd point at the FOLDED
 *     best-aligned token occurrence in the text: the candidate token
 *     with the EARLIEST first occurrence in the folded text (all
 *     candidates are at distance exactly 1, so earliest wins), so the
 *     palette's snippet still centres on it. The `fuzzy` flag tells the
 *     palette NOT to wrap that span in a <mark>: only exact-substring
 *     rows are highlighted (search.js snippet()).
 *   - `total` counts tier-3 matches too; the cap applies to the combined
 *     tier-ordered list.
 *
 * Performance: every entry's foldedText/foldMap/titleFolded/tokens/
 * tokenPos are precomputed ONCE at index build time (makeEntry): never
 * per query. Per query the work is: fold the query once, one linear pass
 * over all entries' token lists to build the presence set (≈ the index's
 * total token count), ≤ ~1100 candidate-variant lookups per unknown query
 * token, then one candidate scan per entry's token list: linear in the
 * index size, no entries×tokens×tokens blowup (the full index: all 16
 * files incl. the ~1025 pokedex records and the ~672 item records: is
 * ~2300 entries, and the pokedex page is the only one that ever loads
 * that many).
 *
 * Config: data/site.json `search` block: searchQuery caps the returned
 * list at `search.maxResults` (and reports the pre-cap `total`);
 * placeholder/hint/shortcut/moreResults are read by the overlay UI (B4),
 * not this module. The FALLBACK_MAX_RESULTS constant below is
 * only consulted when the block is missing/invalid (defensive: the
 * config is the source of truth, like version.js's 'ex' fallback).
 */
(function () {
  'use strict';

  var ROGUE = window.ROGUE = window.ROGUE || {};

  var VERSION_IDS = ['vanilla', 'ex'];
  var BOTH_VERSIONS = ['vanilla', 'ex'];

  /** The 17 content data files (every data/*.json except site.json). */
  var CONTENT_FILES = [
    'adventure',
    'ai',
    'campaigns',
    'charms',
    'followmons',
    'game-modes',
    'gameshow',
    'hub',
    'items',
    'pokedex',
    'quests',
    'routes',
    'safari',
    'settings',
    'timeofday',
    'unique-mons',
    'versions'
  ];

  /** Only used when data/site.json lacks a valid `search.maxResults`. */
  var FALLBACK_MAX_RESULTS = 30;

  /* ------------------------------------------------------------------ *
   * Small value guards: ROGUE.effective returns fields RAW (absent
   * fields are absent; requirements/rewards may be absent, description/
   * trigger can be absent, flags/rewards are arrays).
   * ------------------------------------------------------------------ */

  /** null/undefined-safe string. */
  function str(x) {
    return x === null || x === undefined ? '' : String(x);
  }

  /** null/undefined-safe single-value array. */
  function arr(x) {
    if (Array.isArray(x)) return x;
    if (x === null || x === undefined) return [];
    return [x];
  }

  /** A field value (string | array of strings | missing) → string parts. */
  function toParts(value) {
    if (value === null || value === undefined) return [];
    if (Array.isArray(value)) {
      var out = [];
      for (var i = 0; i < value.length; i++) out = out.concat(toParts(value[i]));
      return out;
    }
    var s = String(value);
    return s === '' ? [] : [s];
  }

  /* ------------------------------------------------------------------ *
   * Per-version variants
   * ------------------------------------------------------------------ */

  /**
   * The union of BOTH per-version variants of one record field: the
   * top-level (EX base) value plus the value held in each side of a
   * structured `differences` object (object sides only: string-side
   * notes are handled by stringDiffNotes). Records whose `differences`
   * sides are plain strings (charms, routes, hub, …) yield the
   * top-level value only. This is ROGUE.effective's "top-level +
   * structured overrides" resolution for an explicit side instead of the
   * active version: the index is built once, version-independent.
   */
  function variantValues(record, key) {
    var parts = toParts(record ? record[key] : undefined);
    var diff = record && record.differences;
    if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
      for (var i = 0; i < VERSION_IDS.length; i++) {
        var side = diff[VERSION_IDS[i]];
        if (side && typeof side === 'object' && !Array.isArray(side) && side[key] !== undefined) {
          parts = parts.concat(toParts(side[key]));
        }
      }
    }
    return parts;
  }

  /**
   * One field value SCOPED to a single edition (issue #151): the record's
   * `differences` object side for that edition (object sides only:
   * string-side notes are that build's own wording and are handled by
   * stringDiffNotes), falling back to the top-level (EX base) value when
   * the side does not override the key. edition null/absent → the UNION
   * via variantValues (the issue-#50 coverage).
   */
  function fieldValues(record, key, edition) {
    if (!edition) return variantValues(record, key);
    var diff = record && record.differences;
    if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
      var side = diff[edition];
      if (side && typeof side === 'object' && !Array.isArray(side) && side[key] !== undefined) {
        return toParts(side[key]);
      }
    }
    return toParts(record ? record[key] : undefined);
  }

  /** String-form `differences` notes (the "Differs in …" card text).
   *  edition null/absent: BOTH notes (the union: the other side's
   *  wording is searchably included, the issue-#50 coverage). edition
   *  set: only that build's own note: a note IS that build's wording,
   *  so the other build's note must stay out of this edition's haystack
   *  (issue #151). */
  function stringDiffNotes(record, edition) {
    var out = [];
    var diff = record && record.differences;
    if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
      for (var i = 0; i < VERSION_IDS.length; i++) {
        var side = diff[VERSION_IDS[i]];
        if (typeof side !== 'string') continue;
        if (edition && VERSION_IDS[i] !== edition) continue;
        out.push(side);
      }
    }
    return out;
  }

  /**
   * The FAIRY-swap routes' Vanilla wild types, parsed out of the
   * `differences.vanilla` STRING note ("Wild types: A, B, C.") with the
   * SAME rule as routes.js effectiveTypes() (3 types or none).
   */
  function vanillaWildTypes(record) {
    var diff = record && record.differences;
    if (diff && typeof diff === 'object' && typeof diff.vanilla === 'string') {
      var m = diff.vanilla.match(/Wild types:\s*([^.;]+)/i);
      if (m) {
        var types = m[1]
          .split(',')
          .map(function (t) {
            return t.trim();
          })
          .filter(Boolean);
        if (types.length === 3) return types;
      }
    }
    return [];
  }

  /* ------------------------------------------------------------------ *
   * Structured diagram fields (issue #31): the CLOSED allow-list of
   * structured fields whose strings the pages render as visible
   * captions/diagram text (the #31 batch trimmed the prose they
   * replaced), so the palette indexes them like that prose. Everything
   * else on a record is deliberately NOT walked: ids, versions, source
   * citations and bare numbers/booleans (weights, odds, stage indexes)
   * are data, not user text: where a number IS the visible label it
   * arrives inside a string (the placement bar's "odd badge" condition,
   * the routes "−20"/"65%" cells). Version-neutral: each field renders
   * identically in both builds (the Grace per-version `stack.caps` are
   * numbers: skipped).
   *
   * Prose-block fields (PROSE_STRUCTURED):
   *   ladder    settings difficulty-scale: tier labels + weather caption
   *   steps     game-modes rule-application: the numbered rule steps
   *   cycles    hub time-weather-season: the day/season phase names
   *   roll      routes calm-average-tough: the phase labels
   *   values    routes calm-average-tough: row labels + the per-sub-type
   *             cells (string cells: "5", "−20", "65%"…)
   *   terrains  routes type-taxonomy: the terrain names
   *   list      prose fact lists: plain string items (the charms
   *             where-they-come-from sources; the pokedex four-block
   *             rewrite, issue #84: the pokedex page renders them as
   *             .dex-facts lists; the contract .chip is nowrap)
   *   eligibility game-modes rule-application: the quest-eligibility
   *             fixed/live lists (the label/detail rows config.js's
   *             ruleApplicationBlock renders; the prose-style guard
   *             has scanned them since sweep 3/4, this fold keeps the
   *             guard and the index telling the same story)
   * Record fields (RECORD_STRUCTURED: the safari `legends-cave` record's
   * `steps` is already indexed by the safari extractor, so `steps` is
   * prose-only here):
   *   short     safari entry-criterion: the one-line flow essence
   *   score     safari priority-eviction: term labels, result, note
   *   eviction  safari priority-eviction: the numbered steps
   *   placement adventure room-type: condition note + bar labels/conds
   *   modes     adventure room-type: the per-mode condition chips (issue
   *             #196: mode id + condition text, rendered by the gameplay
   *             room cards' .mode-chip row)
   *   stack     charms: the unit (per/cap/caps are numbers)
   * ------------------------------------------------------------------ */

  /** Prose-block allow-list, in the order the parts are folded in. */
  var PROSE_STRUCTURED = ['ladder', 'steps', 'cycles', 'roll', 'values', 'terrains', 'list', 'eligibility'];

  /** Record allow-list, in the order the parts are folded in. */
  var RECORD_STRUCTURED = ['short', 'score', 'eviction', 'placement', 'stack', 'modes'];

  /**
   * The user-visible string parts of ONE allow-listed structured field
   * (shape per the comment above). Strings only: bare numbers/booleans
   * are data values and stay out of the haystack.
   */
  function structuredFieldParts(field, value) {
    if (value === null || value === undefined) return [];
    if (field === 'ladder') {
      if (typeof value !== 'object' || Array.isArray(value)) return [];
      var parts = [];
      if (Array.isArray(value.tiers)) {
        for (var t = 0; t < value.tiers.length; t++) {
          var tier = value.tiers[t];
          if (tier && typeof tier === 'object') parts = parts.concat(toParts(tier.label));
        }
      }
      return parts.concat(toParts(value.weather));
    }
    if (field === 'cycles') {
      if (typeof value !== 'object' || Array.isArray(value)) return [];
      var parts2 = toParts(value.day);
      if (value.season && typeof value.season === 'object') parts2 = parts2.concat(toParts(value.season.phases));
      return parts2;
    }
    if (field === 'roll') {
      if (!Array.isArray(value)) return [];
      var parts3 = [];
      for (var r = 0; r < value.length; r++) {
        var phase = value[r];
        if (phase && typeof phase === 'object') parts3 = parts3.concat(toParts(phase.phase));
      }
      return parts3;
    }
    if (field === 'values') {
      if (!Array.isArray(value)) return [];
      var parts4 = [];
      for (var v = 0; v < value.length; v++) {
        var row = value[v];
        if (row && typeof row === 'object') {
          parts4 = parts4.concat(toParts(row.label), toParts(row.calm), toParts(row.average), toParts(row.tough));
        }
      }
      return parts4;
    }
    if (field === 'score') {
      if (typeof value !== 'object' || Array.isArray(value)) return [];
      var parts5 = [];
      if (Array.isArray(value.terms)) {
        for (var s = 0; s < value.terms.length; s++) {
          var term = value.terms[s];
          if (term && typeof term === 'object') parts5 = parts5.concat(toParts(term.label));
        }
      }
      return parts5.concat(toParts(value.result), toParts(value.note));
    }
    if (field === 'placement') {
      if (typeof value !== 'object' || Array.isArray(value)) return [];
      var parts6 = [];
      var bars = Array.isArray(value.bars) ? value.bars : [];
      for (var b = 0; b < bars.length; b++) {
        var bar = bars[b];
        if (bar && typeof bar === 'object') parts6 = parts6.concat(toParts(bar.t), toParts(bar.l));
      }
      return parts6.concat(toParts(value.note));
    }
    if (field === 'stack') {
      return typeof value === 'object' && !Array.isArray(value) ? toParts(value.unit) : [];
    }
    if (field === 'modes') {
      // issue #196: the room cards' mode chips: each entry's mode id +
      // condition text (the chip's visible strings)
      if (!Array.isArray(value)) return [];
      var parts7 = [];
      for (var m = 0; m < value.length; m++) {
        var mode = value[m];
        if (mode && typeof mode === 'object') parts7 = parts7.concat(toParts(mode.mode), toParts(mode.text));
      }
      return parts7;
    }
    if (field === 'eligibility') {
      // game-modes rule-application: the two quest-eligibility lists
      // config.js's ruleApplicationBlock renders as label/detail rows
      // (fixed when the run starts, then checked while the run is
      // active), in the group order the page renders them in
      if (typeof value !== 'object' || Array.isArray(value)) return [];
      var parts8 = [];
      var groups = ['fixed', 'live'];
      for (var g = 0; g < groups.length; g++) {
        var items = value[groups[g]];
        if (!Array.isArray(items)) continue;
        for (var n = 0; n < items.length; n++) {
          var item = items[n];
          if (item && typeof item === 'object') parts8 = parts8.concat(toParts(item.label), toParts(item.detail));
        }
      }
      return parts8;
    }
    // 'steps', 'terrains', 'list', 'short', 'eviction': plain string (array) fields
    return toParts(value);
  }

  /**
   * Every allow-listed structured field of one prose block / record, in
   * the list's order (absent fields skipped): the user-visible diagram
   * text folded into the haystack (see the allow-list comment above).
   */
  function structuredText(holder, fields) {
    if (!holder || typeof holder !== 'object' || Array.isArray(holder)) return [];
    var parts = [];
    for (var i = 0; i < fields.length; i++) {
      var field = fields[i];
      if (holder[field] !== undefined) parts = parts.concat(structuredFieldParts(field, holder[field]));
    }
    return parts;
  }

  /* ------------------------------------------------------------------ *
   * Prose + record → page/anchor mapping (derived from site/js/pages/*)
   * ------------------------------------------------------------------ */

  /**
   * Prose block targets. `anchor` = one section for every block; `map`
   * = per-block overrides; `self` = the block keeps its own DOM id (the
   * page renders it via ROGUE.proseSections). Unmapped blocks fall back
   * to '' (page top): every current data block is mapped.
   */
  var PROSE_TARGETS = {
    adventure: {
      page: 'gameplay',
      map: { 'how-the-path-works': '#gp-run', 'boss-ladder': '#gp-boss', 'reading-the-rooms': '#gp-rooms' }
    },
    // the mechanics AI section (issue #221 T3b): the page-local prose
    // blocks + the record cards render into #mech-ai
    ai: { page: 'mechanics', anchor: '#mech-ai' },
    campaigns: { page: 'mechanics', anchor: '#mech-campaigns' },
    charms: { page: 'mechanics', anchor: '#mech-charms' },
    followmons: { page: 'mechanics', anchor: '#mech-followmons' },
    'game-modes': { page: 'config', anchor: '#config-modes' },
    gameshow: { page: 'mechanics', anchor: '#mech-gameshow' },
    hub: {
      page: 'hub',
      self: true,
      map: { 'wander-mons': '#hub-wander', 'time-weather-season': '#hub-time', 'hub-in-the-loop': '#hub-loop' }
    },
    // the items page renders every prose block via its page-local
    // proseBlockHtml (pages/items.js): each block keeps its own DOM id
    // (intro, berry-field, berry-treats, berry-pokeblocks, berry-potions,
    // pokeblock-anatomy, and one per non-berry category)
    items: { page: 'items', self: true },
    quests: { page: 'quests', self: true, map: { 'display-groups': '#quest-log' } },
    // the pokedex page renders its five prose blocks via the page-local
    // proseBlockHtml (pages/pokedex.js): each block keeps its own DOM id
    // (the-dex, reading-entries, moves, sprite-provenance, viability)
    pokedex: { page: 'pokedex', self: true },
    routes: {
      page: 'routes',
      map: {
        'naming-scheme': '#routes-naming',
        'type-taxonomy': '#routes-types',
        'calm-average-tough': '#routes-subtypes',
        'on-the-path': '#routes-path'
      }
    },
    safari: {
      page: 'safari',
      map: {
        'where-it-fits': '#safari-intro',
        'the-pool': '#safari-pool',
        'entry-criteria': '#safari-entry',
        'priority-eviction': '#safari-priority',
        'legends-cave': '#safari-legends'
      }
    },
    settings: { page: 'config', self: true },
    timeofday: { page: 'mechanics', anchor: '#mech-timeofday' },
    'unique-mons': { page: 'mechanics', anchor: '#mech-uniquemons' },
    versions: { page: 'versions', self: true }
  };

  /**
   * Prose blocks ALSO rendered (via ROGUE.proseById) on a second page:
   * each gets one extra entry so the deep link works from that page.
   */
  var PROSE_CROSS_PAGES = {
    hub: [
      { id: 'what-the-hub-is', page: 'gameplay', anchor: '#gp-hub' },
      { id: 'hub-in-the-loop', page: 'gameplay', anchor: '#gp-return' }
    ],
    safari: [{ id: 'entry-criteria', page: 'gameplay', anchor: '#gp-post-run' }]
  };

  /** The safari record id → its section id (entry-criterion and
   * run-start-ribbon → the entry section, where their cards render). */
  var SAFARI_ANCHORS = {
    'pool-slot-layout': '#safari-pool',
    'priority-eviction': '#safari-priority',
    'legends-cave': '#safari-legends',
    'pool-sign': '#safari-sign',
    'run-start-ribbon': '#safari-entry'
  };

  /**
   * The page + deep-link anchor a record's card renders into.
   * `anchor` is the per-card DOM id (ROGUE.recId: issue #45), stable
   * across Vanilla/EX re-renders; `section` is the containing section's
   * anchor (the same-page scroll fallback when the card element is
   * absent: search.js). The one cardless record (the campaigns trigger)
   * anchors at its section instead.
   */
  function recordTarget(fileId, record) {
    var card = record.id ? '#' + ROGUE.recId(fileId, record.id) : '';
    switch (fileId) {
      case 'adventure':
        return { page: 'gameplay', anchor: card, section: record.category === 'boss' ? '#gp-boss' : '#gp-rooms' };
      case 'ai':
        return { page: 'mechanics', anchor: card, section: '#mech-ai' };
      case 'campaigns':
        // config.js owns the trigger record (the easter-egg phrase table
        // is parsed out of its description): it has no card of its own,
        // so the section owns the deep link; the modes render as cards
        // on mechanics.
        if (record.id === 'campaign-trigger') return { page: 'config', anchor: '#config-campaigns' };
        return { page: 'mechanics', anchor: card, section: '#mech-campaigns' };
      case 'charms':
        return { page: 'mechanics', anchor: card, section: '#mech-charms' };
      case 'followmons':
        return { page: 'mechanics', anchor: card, section: '#mech-followmons' };
      case 'game-modes':
        return { page: 'config', anchor: card, section: '#config-modes' };
      case 'gameshow':
        return { page: 'mechanics', anchor: card, section: '#mech-gameshow' };
      case 'hub':
        if (record.category === 'hub-area') return { page: 'hub', anchor: card, section: '#hub-areas' };
        if (record.category === 'hub-upgrade') return { page: 'hub', anchor: card, section: '#hub-upgrades' };
        if (record.category === 'home-decor') return { page: 'hub', anchor: card, section: '#hub-decor' };
        return { page: 'hub', anchor: card };
      case 'items':
        // the card renders in the record's category section (the page is
        // paged: search.js re-pages through ROGUE.itemsNavigate when the
        // card is not on the current page); the section anchor is the
        // same-page fallback for a record the active version excludes
        return { page: 'items', anchor: card, section: '#items-' + record.category };
      case 'quests':
        // the card id is version-independent: The Final Run. moves between
        // its per-build display groups, but the card keeps the same id in
        // both (and is absent from the DOM under a build it doesn't exist in)
        return { page: 'quests', anchor: card, section: '#quest-log' };
      case 'pokedex':
        // the species detail panel's root carries the per-card id while a
        // selection is open; the containing overview section is the
        // same-page fallback when no selection is rendered
        return { page: 'pokedex', anchor: card, section: '#dex-overview' };
      case 'routes':
        return { page: 'routes', anchor: card, section: '#routes-table' };
      case 'safari':
        return { page: 'safari', anchor: card, section: SAFARI_ANCHORS[record.id] || (record.category === 'entry-criterion' ? '#safari-entry' : '') };
      case 'settings':
        if (record.category === 'preset') return { page: 'config', anchor: card, section: '#config-difficulty' };
        if (record.category === 'toggle') return { page: 'config', anchor: card, section: '#config-toggles' };
        if (record.category === 'range') return { page: 'config', anchor: card, section: '#config-ranges' };
        return { page: 'config', anchor: card };
      case 'timeofday':
        return { page: 'mechanics', anchor: card, section: '#mech-timeofday' };
      case 'unique-mons':
        return { page: 'mechanics', anchor: card, section: '#mech-uniquemons' };
      case 'versions':
        return { page: 'versions', anchor: card, section: '#version-diffs' };
      default:
        return { page: '', anchor: '' };
    }
  }

  /* ------------------------------------------------------------------ *
   * Record haystack extras: the data-specific chip/field text each
   * rendering page emits (name + description + both string diff notes
   * are added centrally by recordParts).
   * ------------------------------------------------------------------ */

  /** Edition-scoped description parts (union when edition is null). */
  function descriptionParts(record, edition) {
    return fieldValues(record, 'description', edition);
  }

  var RECORD_EXTRACTORS = {
    adventure: descriptionParts,
    // the AI record cards render their `steps` list as card content,
    // their `stages` pipeline as a numbered stage list (label + detail),
    // their `factors` rows as stacked scored evidence (label + note)
    // and their `flow` branches as condition / outcome / note
    // (pages/mechanics.js, ADR-0023): the guard scans the same fields
    // (test/prose-style.test.mjs RECORD_TEXT_PATHS). Stages, factor rows
    // and flow branches are edition-scoped (an entry's `versions`
    // absent = always visible, the same convention as the record-level
    // versions); the structured delta numbers stay OUT of the haystack
    // (ADR-0008: structured numbers are data, the rendered badge
    // carries them, and `stages`/`flow` carry no delta).
    ai: function (r, edition) {
      var parts = descriptionParts(r, edition);
      var steps = arr(r.steps);
      for (var i = 0; i < steps.length; i++) parts = parts.concat(toParts(steps[i]));
      var stages = arr(r.stages);
      for (var s = 0; s < stages.length; s++) {
        var stage = stages[s];
        if (!stage || typeof stage !== 'object') continue;
        if (edition && Array.isArray(stage.versions) && stage.versions.indexOf(edition) === -1) continue;
        parts = parts.concat(toParts(stage.label), toParts(stage.detail));
      }
      var factors = arr(r.factors);
      for (var j = 0; j < factors.length; j++) {
        var f = factors[j];
        if (!f || typeof f !== 'object') continue;
        if (edition && Array.isArray(f.versions) && f.versions.indexOf(edition) === -1) continue;
        parts = parts.concat(toParts(f.label), toParts(f.note));
      }
      var flow = arr(r.flow);
      for (var b = 0; b < flow.length; b++) {
        var branch = flow[b];
        if (!branch || typeof branch !== 'object') continue;
        if (edition && Array.isArray(branch.versions) && branch.versions.indexOf(edition) === -1) continue;
        parts = parts.concat(toParts(branch.condition), toParts(branch.outcome), toParts(branch.note));
      }
      return parts;
    },
    campaigns: descriptionParts,
    charms: descriptionParts,
    followmons: descriptionParts,
    gameshow: descriptionParts,
    timeofday: descriptionParts,
    'unique-mons': descriptionParts,

    'game-modes': function (r) {
      var parts = descriptionParts(r);
      for (var i = 0; i < arr(r.rules).length; i++) {
        var rule = r.rules[i];
        if (rule && typeof rule === 'object') parts = parts.concat(toParts(rule.label), toParts(rule.detail));
      }
      return parts;
    },

    hub: function (r) {
      var parts = descriptionParts(r);
      if (r.category === 'hub-area') {
        // the area card's cost chip, same rule as hub.js areaCard()
        parts.push(
          r.initiallyPresent
            ? 'Present from the start'
            : typeof r.buildCost === 'number' && r.buildCost > 0
              ? r.buildCost + ' Build Parts'
              : 'Free to build'
        );
        parts = parts.concat(toParts(r.code));
      } else if (r.category === 'hub-upgrade') {
        parts = parts.concat(toParts(r.area));
        // divergent upgrades drop the cost chip and wear "differs by version"
        var diff = r.differences;
        if (!diff && typeof r.cost === 'number' && r.cost > 0) parts.push(r.cost + ' Build Parts');
        parts = parts.concat(toParts(r.code), toParts(r.requirements));
      }
      return parts;
    },

    // the pokedex record's haystack: the SAME field union pokedex.js's
    // on-page filter uses (ROGUE.pokedexSearchText below wraps this via
    // recordParts): name (added centrally), dex number, category, region,
    // description and ALL MOVE NAMES across BOTH per-version variants
    // (top level = EX, plus the vanilla overlay's differing fields), the
    // FORM DISPLAY NAMES (issue #85's structured form objects contribute
    // names only: their per-form types/stats/abilities/descriptions stay
    // out of the haystack), the dex-variant names ("all" keeps the
    // shorthand word), the ride moves and the notes. Strings only: the
    // bare stat numbers, the catch rate and the EXP are data, not user
    // text (the module's rule).
    pokedex: function (r, edition) {
      return pokedexParts(r, edition);
    },

    // the item record's haystack: the SAME field union items.js writes
    // into each card's data-search via ROGUE.itemsSearchText below (name
    // is added centrally by recordParts): the one-line effect, the price
    // wording (ROGUE.yen: only when the price is > 0, the cards render
    // it only then) and every interaction's `with` name + effect in
    // data order. Nothing the card does not display. The string-form
    // per-build `differences` notes ride on centrally (recordParts):
    // the cards render them via ROGUE.diffNote, the edition-scoped
    // haystacks carry only the active build's note (issue #151).
    items: function (r) {
      var parts = [];
      if (typeof r.effect === 'string' && r.effect) parts.push(r.effect);
      if (typeof r.price === 'number' && r.price > 0) parts.push(ROGUE.yen(r.price));
      var ixs = Array.isArray(r.interactions) ? r.interactions : [];
      for (var i = 0; i < ixs.length; i++) {
        var ix = ixs[i];
        if (!ix) continue;
        if (typeof ix.with === 'string' && ix.with) parts.push(ix.with);
        if (typeof ix.effect === 'string' && ix.effect) parts.push(ix.effect);
      }
      return parts;
    },

    quests: function (r, edition) {
      // name is added centrally; everything else is the UNION of both
      // per-version variants (broader than the renderer's 5-key scope)
      // when edition is null, or the single edition's own values when it
      // is set (issue #151: the edition haystacks carry no other-
      // edition text).
      var parts = fieldValues(r, 'description', edition);
      parts = parts.concat(toParts(r.flags));
      parts = parts.concat(fieldValues(r, 'trigger', edition));
      parts = parts.concat(fieldValues(r, 'requirements', edition));
      parts = parts.concat(fieldValues(r, 'rewards', edition));
      // the display group(s) as rendered group headings (both variants in
      // the union; the edition's own in a scoped haystack)
      var groups = {};
      var pushGroup = function (g) {
        if (typeof g === 'string' && g) groups[g] = true;
      };
      if (edition) {
        pushGroup(fieldValues(r, 'display_group', edition)[0]);
      } else {
        pushGroup(r.display_group);
        var diff = r.differences;
        if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
          for (var i = 0; i < VERSION_IDS.length; i++) {
            var side = diff[VERSION_IDS[i]];
            if (side && typeof side === 'object' && !Array.isArray(side)) pushGroup(side.display_group);
          }
        }
      }
      for (var g in groups) {
        if (Object.prototype.hasOwnProperty.call(groups, g)) parts.push(ROGUE.groupTitle(g));
      }
      return parts;
    },

    routes: function (r, edition) {
      var parts = descriptionParts(r, edition);
      parts = parts.concat(toParts(r.region), toParts(r.terrain));
      // Wild types, edition-scoped (the top-level `type` is the EX
      // wording): the union carries the EX types + the parsed Vanilla
      // variant (the 6 FAIRY-swap routes); the ex edition carries the EX
      // types; the vanilla edition carries the parsed vanilla types:
      // mirroring routes.js's effectiveTypes, which is what the card
      // displays per build (issue #151: the other build's types stay
      // out of this edition's haystack)
      if (edition === 'vanilla') {
        var vt = vanillaWildTypes(r);
        parts = parts.concat(vt.length ? vt : arr(r.type));
      } else {
        parts = parts.concat(arr(r.type));
        if (!edition) {
          var vtU = vanillaWildTypes(r);
          if (vtU.length) parts = parts.concat(vtU);
        }
      }
      if (typeof r.dropRarity === 'number') parts.push('Drop +' + r.dropRarity);
      return parts;
    },

    safari: function (r) {
      var parts = descriptionParts(r);
      return parts.concat(toParts(r.steps)); // Legends Cave catch-flow steps
    },

    settings: function (r, edition) {
      var parts = descriptionParts(r, edition);
      if (r.category === 'toggle') {
        parts = parts.concat(toParts(r.menu), toParts(r.code));
        if (r.values && typeof r.values === 'object' && !Array.isArray(r.values)) {
          parts = parts.concat(toParts(r.values.on), toParts(r.values.off));
        }
      } else if (r.category === 'range') {
        parts = parts.concat(toParts(r.menu), toParts(r.code));
        // option lists: top-level, or BOTH per-version variants (the
        // Pokédex slider is 7 options in Vanilla vs 37 in EX) in the
        // union, or the single edition's own list when scoped (issue
        // #151)
        var options = [];
        if (r.optionsByVersion && typeof r.optionsByVersion === 'object' && !Array.isArray(r.optionsByVersion)) {
          if (edition) {
            options = arr(r.optionsByVersion[edition]);
          } else {
            for (var i = 0; i < VERSION_IDS.length; i++) {
              options = options.concat(arr(r.optionsByVersion[VERSION_IDS[i]]));
            }
          }
        } else {
          options = arr(r.options);
        }
        var values = arr(r.optionValues);
        for (var j = 0; j < options.length; j++) {
          parts.push(values[j] !== undefined ? values[j] + ' \u00b7 ' + options[j] : options[j]);
        }
        if (r.optionDescriptions && typeof r.optionDescriptions === 'object' && !Array.isArray(r.optionDescriptions)) {
          for (var k in r.optionDescriptions) {
            if (Object.prototype.hasOwnProperty.call(r.optionDescriptions, k)) parts = parts.concat(toParts(r.optionDescriptions[k]));
          }
        }
      } else if (r.category === 'preset') {
        var forces = function (list) {
          var out = [];
          for (var i = 0; i < arr(list).length; i++) {
            var f = list[i];
            if (f && typeof f === 'object') out.push(f.name + ': ' + f.value);
          }
          return out;
        };
        parts = parts.concat(forces(r.forcedToggles), forces(r.forcedRanges));
      }
      parts = parts.concat(toParts(r.note));
      return parts;
    },

    versions: function (r) {
      var parts = descriptionParts(r);
      return parts.concat(toParts(r.category));
    }
  };

  /**
   * The pokedex record's haystack parts: one string per user-visible
   * field, BOTH per-version variants unioned (top-level = EX, the vanilla
   * overlay's differing fields on top; mirrors the on-page reader), in
   * the order the local pokedex.js filter used before Step 7 promoted
   * this to the shared ROGUE.pokedexSearchText. The species name itself
   * is added centrally by recordParts (the canonical `name`), and its
   * `gameName`: the actual in-game spelling of a name-mangled species
   * (issue #149, e.g. "Dudunsprce" for Dudunsparce): is repeated here,
   * right after the name, so the menu's own truncated spelling still
   * finds the species; only the overlay's DIFFERING vanilla name is
   * repeated again at the end of the union. When `edition` is set
   * (issue #151) the parts are the single build's own values: the
   * vanilla overlay's overriding fields for the vanilla edition, the
   * top level otherwise, and the edition's own name spelling closes
   * the list instead of the overlay block. `forms` is the structured object list
   * (issue #85) and contributes the form display NAMES only: the
   * per-form types/stats/abilities/descriptions stay out of the haystack.
   * Strings only: a field value that is not a string (a bare number, a
   * null) contributes nothing.
   */
  function pokedexParts(r, edition) {
    var parts = [];
    var push = function (v) {
      if (typeof v === 'string' && v) parts.push(v);
    };
    // edition scope (issue #151): the vanilla overlay's overriding fields
    // replace the top level for the vanilla edition; ex / null keep the
    // top level (ex IS the top level; null = the union, the overlay block
    // below adds the differing vanilla values on top)
    var overlay = edition === 'vanilla' && r.vanilla && typeof r.vanilla === 'object' ? r.vanilla : null;
    var get = function (key) {
      return overlay && overlay[key] !== undefined ? overlay[key] : r[key];
    };
    var pushList = function (v) {
      if (Array.isArray(v)) {
        for (var i = 0; i < v.length; i++) push(v[i]);
      }
    };
    // the structured form objects (issue #85): the display NAME per form,
    // in the same position the old string[] forms occupied: the per-form
    // types/stats/abilities/descriptions deliberately stay out of the
    // haystack (the pinned search counts depend on the names-only union)
    var pushForms = function (v) {
      if (Array.isArray(v)) {
        for (var i = 0; i < v.length; i++) {
          var f = v[i];
          push(f && typeof f === 'object' ? f.name : f);
        }
      }
    };
    var pushVariants = function (v) {
      if (v === 'all') push('all');
      else pushList(v);
    };
    var pushMoves = function (m) {
      if (!m || typeof m !== 'object') return;
      var levelUp = Array.isArray(m.levelUp) ? m.levelUp : [];
      for (var i = 0; i < levelUp.length; i++) push(Array.isArray(levelUp[i]) ? levelUp[i][0] : levelUp[i]);
      pushList(m.tm);
      pushList(m.tutor);
    };
    // issue #149: the in-game spelling (a mangled name's alias, present
    // only when it diverges from the canonical name recordParts added)
    push(r.gameName);
    if (typeof r.dexNum === 'number') push(String(r.dexNum));
    push(get('category'));
    push(r.region);
    push(get('description'));
    pushList(get('types'));
    pushForms(get('forms'));
    pushList(get('ride'));
    pushList(get('notes'));
    pushVariants(get('dexVariants'));
    pushMoves(get('moves'));
    if (edition === 'vanilla') {
      // the vanilla build's own name spelling (the scoped form of the
      // union's closing overlay block: no EX values in this haystack)
      push(get('name'));
    } else {
      var v = r.vanilla;
      if (v && typeof v === 'object') {
        push(v.name);
        push(v.category);
        push(v.description);
        pushList(v.types);
        pushForms(v.forms);
        pushList(v.ride);
        pushList(v.notes);
        pushVariants(v.dexVariants);
        pushMoves(v.moves);
      }
    }
    return parts;
  }

  /** name + file-specific parts + structured diagram fields + the string-form difference notes (both in the union; the edition's own when scoped). */
  function recordParts(fileId, record, edition) {
    var parts = [str(record.name)];
    var extract = RECORD_EXTRACTORS[fileId];
    if (extract) parts = parts.concat(extract(record, edition));
    parts = parts.concat(structuredText(record, RECORD_STRUCTURED));
    return parts.concat(stringDiffNotes(record, edition));
  }

  /**
   * True when a record's haystack differs per build (issue #151): any of
   * the data shapes carrying per-edition values: a `differences` side
   * that is an OBJECT (overriding fields) or a STRING (that build's own
   * variant note), the pokedex `vanilla` overlay, settings
   * `optionsByVersion`, or an `ai` record with a `factors` row, a
   * `stages` entry or a `flow` branch whose `versions` is restricted
   * (not both builds: a missing or non-array `versions` belongs to
   * both, the same convention the `ai` extractor and the mechanics
   * renderer use). Without that last shape, the edition-scoped
   * factor/stage/flow indexing in the `ai` extractor would never be
   * exercised: the factor records carry no `differences`, and a
   * stages/flow-only record would likewise have no other split
   * trigger (ADR-0023).
   */
  function hasEditionSplit(fileId, record) {
    if (fileId === 'ai') {
      var aiEntryArrays = ['factors', 'stages', 'flow'];
      for (var a = 0; a < aiEntryArrays.length; a++) {
        var aiEntries = record[aiEntryArrays[a]];
        if (!Array.isArray(aiEntries)) continue;
        for (var k = 0; k < aiEntries.length; k++) {
          var entry = aiEntries[k];
          if (!entry || typeof entry !== 'object') continue;
          if (Array.isArray(entry.versions) && !(entry.versions.indexOf('vanilla') !== -1 && entry.versions.indexOf('ex') !== -1)) return true;
        }
      }
    }
    if (fileId === 'pokedex' && record.vanilla && typeof record.vanilla === 'object') return true;
    if (fileId === 'settings') {
      if (record.optionsByVersion && typeof record.optionsByVersion === 'object' && !Array.isArray(record.optionsByVersion)) return true;
    }
    var diff = record && record.differences;
    if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
      for (var i = 0; i < VERSION_IDS.length; i++) {
        var side = diff[VERSION_IDS[i]];
        if (side && (typeof side === 'object' || typeof side === 'string')) return true;
      }
    }
    return false;
  }

  /**
   * The two edition-scoped haystacks of a split record (issue #151):
   * the same precomputed shape as an entry's own fields, each carrying
   * ONLY that build's field values (placeholder-resolved once). Used by
   * searchQuery to re-scope a result's text/textCase/span to the active
   * edition and to label other-edition-only matches.
   */
  function buildEditions(fileId, record) {
    var out = {};
    for (var i = 0; i < VERSION_IDS.length; i++) {
      var ed = VERSION_IDS[i];
      var resolved = ROGUE.resolvePlaceholders(recordParts(fileId, record, ed).join(' '));
      var text = resolved.toLowerCase();
      var folded = foldAccents(text);
      var toks = foldedTokens(folded.text);
      out[ed] = {
        text: text,
        textCase: resolved,
        foldedText: folded.text,
        foldMap: folded.map,
        tokens: toks.tokens,
        tokenPos: toks.pos
      };
    }
    return out;
  }

  /**
   * A quest record's search haystack, placeholder-resolved and lowercased.
   * `edition` null/absent: the field UNION the palette indexes (name +
   * description, trigger, requirements and rewards across BOTH per-version
   * variants + flags + the display group(s) as rendered group headings):
   * the palette's quest entry `text` IS this string (issue #50: a query
   * findable in one surface is findable in the other). `edition` set:
   * that build's own field values only (issue #151): the Quests page
   * writes ROGUE.questSearchText(record, ROGUE.version) into each card's
   * data-search, so a card's haystack carries the same wording the card
   * displays, and no other-edition reward text.
   */
  ROGUE.questSearchText = function (record, edition) {
    return ROGUE.resolvePlaceholders(recordParts('quests', record, edition).join(' ')).toLowerCase();
  };

  /**
   * A pokedex record's search haystack, lowercased. `edition`
   * null/absent: the SAME field union the palette indexes (name, dex
   * number, category, region, description, both variants' types, all move
   * names, form display names, variant names, ride, notes: strings only,
   * bare stat numbers out): the palette's pokedex entry `text` and the
   * Pokedex page's on-page filter are BOTH this string (the issue-#50
   * on-page/palette parity for the dex), version-independent by design.
   * `edition` set (issue #151): that build's own fields only.
   */
  ROGUE.pokedexSearchText = function (record, edition) {
    return ROGUE.resolvePlaceholders(recordParts('pokedex', record, edition).join(' ')).toLowerCase();
  };

  /**
   * ¥ with thousands separators ("¥2,500"): the single source of the
   * price wording, used both for the on-page price display (items.js
   * itemCard) and for the item haystack's price part, so the two can
   * never drift apart. The data's convention: the price renders only
   * when it is > 0.
   */
  ROGUE.yen = function (n) {
    return '\u00A5' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  /**
   * An item record's search haystack, lowercased: BYTE-IDENTICAL to the
   * string items.js writes into each card's data-search (the issue-#50
   * on-page/palette parity for items): the record's name, then the
   * one-line effect, then the price as ¥<thousands> when the price is
   * > 0 (ROGUE.yen: the same formatter the card displays), then each
   * interaction's `with` name + effect in data order, then the
   * string-form `differences` notes (both in the union; the edition's
   * own when scoped: the cards render them via ROGUE.diffNote).
   * `edition` null/absent: the palette's entry text; `edition` set:
   * that build's own note only (issue #151: a per-build berry note
   * matched from the other build is labeled "Match in …").
   */
  ROGUE.itemsSearchText = function (record, edition) {
    return ROGUE.resolvePlaceholders(recordParts('items', record, edition).join(' ')).toLowerCase();
  };

  /* ------------------------------------------------------------------ *
   * Entry + index construction
   * ------------------------------------------------------------------ */

  function safeSite() {
    try {
      return ROGUE.site();
    } catch (e) {
      return {};
    }
  }

  /**
   * The whole tokens of a folded lowercased string (runs of [a-z0-9])
   * in first-occurrence order, each with its first-occurrence index in
   * the string. The fuzzy tier's unit (issue #46); used both at build
   * time (the entry's tokens/tokenPos) and defensively per query for
   * hand-built entry lists that lack the precomputed fields.
   * @returns {{tokens: string[], pos: number[]}}
   */
  function foldedTokens(s) {
    var tokens = [];
    var pos = [];
    var seen = {};
    var m;
    var re = /[a-z0-9]+/g;
    while ((m = re.exec(s)) !== null) {
      if (!Object.prototype.hasOwnProperty.call(seen, m[0])) {
        seen[m[0]] = true;
        tokens.push(m[0]);
        pos.push(m.index);
      }
    }
    return { tokens: tokens, pos: pos };
  }

  /**
   * Build one Entry; `textParts` are joined and placeholder-resolved
   * ONCE: `text` keeps the result lowercased (matching), `textCase`
   * keeps the original casing (the 1:1 parallel the palette slices
   * its snippets from). `text` may be precomputed (the quest entries
   * pass ROGUE.questSearchText so the on-page filter shares the exact
   * same lowercased haystack: issue #50). `section` (record entries
   * only) is the containing section's anchor: the same-page scroll
   * fallback when the card element is absent (issue #45). The
   * fuzzy-tier fields (foldedText, foldMap, titleFolded, tokens,
   * tokenPos) are precomputed HERE, once: the query never re-folds a
   * built entry (issue #46, see the header contract).
   */
  function makeEntry(id, title, textParts, page, anchor, versions, text, section) {
    var resolvedTitle = ROGUE.resolvePlaceholders(title);
    var haystack = ROGUE.resolvePlaceholders(textParts.join(' '));
    if (text === undefined) text = haystack.toLowerCase();
    var titleLower = resolvedTitle.toLowerCase();
    var folded = foldAccents(text);
    var toks = foldedTokens(folded.text);
    return {
      id: id,
      title: resolvedTitle,
      titleLower: titleLower,
      text: text,
      textCase: haystack,
      // issue #175 D-A: the page link is BUILT here, from the bare page id,
      // so no table and no call site can hold a stale './<id>.html' literal
      page: page ? ROGUE.pageHref(page) : '',
      anchor: anchor,
      versions: versions,
      section: section,
      foldedText: folded.text,
      foldMap: folded.map,
      titleFolded: foldAccents(titleLower).text,
      tokens: toks.tokens,
      tokenPos: toks.pos
    };
  }

  function proseAnchor(fileId, block) {
    var t = PROSE_TARGETS[fileId] || {};
    var id = block && block.id ? block.id : '';
    if (t.map && t.map[id]) return t.map[id];
    if (t.anchor) return t.anchor;
    if (t.self && id) return '#' + id;
    return '';
  }

  /**
   * A prose block's haystack parts: heading + text, plus the optional
   * `trailing` paragraph some blocks carry (charms where-they-come-from)
   * and the allow-listed structured fields (PROSE_STRUCTURED: `list`
   * fact lists fold in there, issue #84) so list-form content stays as
   * searchable as the prose it replaced.
   */
  function proseParts(block) {
    var parts = [str(block && block.heading), str(block && block.text)];
    if (block && block.trailing) parts.push(str(block.trailing));
    parts = parts.concat(structuredText(block, PROSE_STRUCTURED));
    return parts;
  }

  /**
   * Build the full site search index (version-independent: see the
   * header doc). Every nav page, data/site.json's own hero + prose
   * blocks, and every prose block and record of the 17 content data
   * files gets one entry (three prose blocks also render on the gameplay
   * page and get a second entry there).
   */
  ROGUE.buildSearchIndex = function () {
    var entries = [];
    var site = safeSite();
    var pages = site.pages && typeof site.pages === 'object' ? site.pages : {};

    /* 1: the nav pages (derived from site.json, not assumed). */
    var nav = arr(site.nav);
    /* The home page id: data/site.json nav[0], DERIVED per build, so it is
     * the SAME expression nav.js builds the header brand's href from: one
     * source of truth for "home", and the hero + the site.json `prose`
     * entries below (content with no per-page target of its own) can never
     * point somewhere other than where the brand points. A literal 'index'
     * was a SECOND source, and nothing policed the pair: sanityCheck tests nav
     * membership only, which 'index' keeps satisfying however the nav is
     * ordered (measured: 0 sanity warnings under a nav[0] swap, with the
     * literal in place as with this derivation). What a swap does trip is
     * test/e2e.test.mjs's serving test, which requires GET / to return the
     * bytes of GET /<nav[0]>.html, and, now that the value is derived rather
     * than mirrored, test/search.test.mjs, which pins the hero's page and so
     * goes red instead of quietly agreeing with the literal (measured: 1 fail
     * derived against 0 with the literal). An empty nav yields '' rather than
     * an invented page, so makeEntry emits page '' and sanityCheck reports it
     * (scripts/build.mjs rejects an empty nav, so that branch needs a
     * hand-built sandbox to reach). The bare id (not a link) is what
     * makeEntry/ROGUE.pageHref expects (issue #175 D-A). */
    var homeId = nav.length ? nav[0] : '';
    for (var n = 0; n < nav.length; n++) {
      var navId = nav[n];
      var page = pages[navId];
      if (!page) continue;
      entries.push(makeEntry('page-' + navId, str(page.title), [str(page.title), str(page.description)], navId, '', BOTH_VERSIONS));
    }

    /* 2: data/site.json's own home-page content (issue #50): the hero
     * block (eyebrow/title/subtitle + the stat value+label pairs the home
     * page renders) and every prose block ("About these docs"). The home
     * page renders the hero at the top of the page (anchor '') and the
     * prose via ROGUE.proseSections (anchor = the block's own DOM id). */
    var hero = site.hero && typeof site.hero === 'object' ? site.hero : {};
    if (hero.title) {
      var heroParts = [str(hero.eyebrow), str(hero.title), str(hero.subtitle)];
      var stats = Array.isArray(hero.stats) ? hero.stats : [];
      for (var s = 0; s < stats.length; s++) {
        var stat = stats[s];
        if (stat && typeof stat === 'object') heroParts = heroParts.concat(toParts(stat.value), toParts(stat.label));
      }
      entries.push(makeEntry('prose-site-hero', str(hero.title), heroParts, homeId, '', BOTH_VERSIONS));
    }
    var siteProse = Array.isArray(site.prose) ? site.prose : [];
    for (var sp = 0; sp < siteProse.length; sp++) {
      var spBlock = siteProse[sp];
      if (!spBlock || typeof spBlock !== 'object') continue;
      var spKey = spBlock.id || 'p' + sp;
      entries.push(
        makeEntry('prose-site-' + spKey, str(spBlock.heading), proseParts(spBlock), homeId, spBlock.id ? '#' + spBlock.id : '', BOTH_VERSIONS)
      );
    }

    /* 3 + 4: every prose block and every record of the content files. */
    for (var f = 0; f < CONTENT_FILES.length; f++) {
      var fileId = CONTENT_FILES[f];
      var data;
      try {
        data = ROGUE.data(fileId);
      } catch (e) {
        if (window.console && console.warn) console.warn('ROGUE.buildSearchIndex: no bundled data for "' + fileId + '": skipped');
        continue;
      }
      var target = PROSE_TARGETS[fileId] || {};

      var prose = Array.isArray(data.prose) ? data.prose : [];
      for (var p = 0; p < prose.length; p++) {
        var block = prose[p];
        if (!block || typeof block !== 'object') continue;
        var key = block.id || 'p' + p;
        entries.push(makeEntry('prose-' + fileId + '-' + key, str(block.heading), proseParts(block), target.page || '', proseAnchor(fileId, block), BOTH_VERSIONS));
        var cross = PROSE_CROSS_PAGES[fileId];
        if (cross) {
          for (var c = 0; c < cross.length; c++) {
            if (cross[c].id === (block.id || '')) {
              // the cross-page entry id carries the bare target page id:
              // already bare now that PROSE_CROSS_PAGES holds ids, so no strip
              entries.push(makeEntry('prose-' + fileId + '-' + key + '-' + cross[c].page, str(block.heading), proseParts(block), cross[c].page, cross[c].anchor, BOTH_VERSIONS));
            }
          }
        }
      }

      var records = Array.isArray(data.records) ? data.records : [];
      for (var i = 0; i < records.length; i++) {
        var record = records[i];
        if (!record || typeof record !== 'object') continue;
        var recKey = record.id || 'r' + i;
        var recTarget = recordTarget(fileId, record);
        // The union parts are computed ONCE per record and reused for
        // both the entry text and the shared haystack below (the quest
        // entry's haystack IS ROGUE.questSearchText, the pokedex entry's
        // IS ROGUE.pokedexSearchText and the items entry's IS
        // ROGUE.itemsSearchText — each of those helpers is exactly
        // resolvePlaceholders(recordParts(...).join(' ')).toLowerCase(),
        // so deriving the shared haystack from the same unionParts is
        // byte-identical to calling the helper, without recomputing the
        // parts; the record entry's anchor is the per-card DOM id
        // (issue #45)). buildEditions() still computes the two
        // edition-scoped parts sets, which are distinct from the union.
        var unionParts = recordParts(fileId, record);
        var sharedHaystack =
          fileId === 'quests' || fileId === 'pokedex' || fileId === 'items'
            ? ROGUE.resolvePlaceholders(unionParts.join(' ')).toLowerCase()
            : undefined;
        var entry = makeEntry(
          'rec-' + fileId + '-' + recKey,
          str(record.name),
          unionParts,
          recTarget.page,
          recTarget.anchor,
          Array.isArray(record.versions) ? record.versions : BOTH_VERSIONS,
          sharedHaystack,
          recTarget.section
        );
        // issue #151: split records (per-edition field values) carry the
        // two edition-scoped haystacks alongside the union entry text;
        // searchQuery uses them to re-scope the result and to label
        // other-edition-only matches
        if (hasEditionSplit(fileId, record)) entry.editions = buildEditions(fileId, record);
        entries.push(entry);
      }
    }

    return sanityCheck(entries);
  };

  /**
   * Structural sanity over a built index. Silent when healthy: measured, not
   * assumed: 0 sanity warnings over the index built from all 18 bundled data
   * files. Warns once on any violation: a real check that should only fire if
   * the mapping tables and data drift apart.
   *
   * Censusing it on an UNBUNDLED tree proves nothing, and has been done by
   * mistake once: buildSearchIndex warns "no bundled data" and skips every
   * content file, so the index collapses to the nav pages plus the hero and
   * site.json's `prose`, and NONE of those carries a table-derived `page`,
   * which is exactly what the nav-membership check below guards. Both were
   * measured side by side: 13 entries / 0 sanity warnings unbundled against
   * 2301 / 0 bundled, the whole difference being the 17 content files.
   */
  function sanityCheck(entries) {
    var problems = [];
    var seen = {};
    var navIds = arr(safeSite().nav);
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (seen[e.id]) problems.push('duplicate id: ' + e.id);
      seen[e.id] = true;
      if (!e.title || !e.text) {
        problems.push('empty title/text: ' + e.id);
        continue;
      }
      if (e.text !== String(e.text).toLowerCase()) problems.push('text not lowercased: ' + e.id);
      // the 1:1 original-case parallel: if a data character ever lowercases
      // to a different LENGTH (e.g. İ → i + combining dot), textCase and
      // text would misalign and matchIndex/matchEnd would slice it wrongly
      if (typeof e.textCase !== 'string' || e.textCase.toLowerCase() !== e.text)
        problems.push('textCase not the 1:1 original-case parallel of text: ' + e.id);
      if (e.editions) {
        // issue #151: the edition haystacks carry the same invariants
        for (var ed = 0; ed < VERSION_IDS.length; ed++) {
          var editionText = e.editions[VERSION_IDS[ed]];
          if (!editionText) {
            problems.push('missing edition haystack: ' + e.id + ' ' + VERSION_IDS[ed]);
          } else if (editionText.text !== String(editionText.text).toLowerCase()) {
            problems.push('edition text not lowercased: ' + e.id + ' ' + VERSION_IDS[ed]);
          } else if (typeof editionText.textCase !== 'string' || editionText.textCase.toLowerCase() !== editionText.text) {
            problems.push('edition textCase not the 1:1 original-case parallel: ' + e.id + ' ' + VERSION_IDS[ed]);
          }
        }
      }
      // issue #175 D-E: the entry's page must name a page that actually
      // exists, read off data/site.json's nav. Membership in that id set is
      // the WHOLE check, and it REPLACES a shape check ('./' prefix +
      // '.html' suffix): a nav id contains no '/', '.' or '.html', so a
      // stale link form ('./quests.html'), a nested path ('quests/index.html')
      // and '' are all rejected by the same lookup: while a new nav page is
      // accepted without touching this file. The old shape check also proved
      // less: './nonexistent.html' passed it. A problem here surfaces only as
      // a console.warn, which no page-error collector reads, so
      // test/search.test.mjs is the tripwire for a broken table
      var pageId = String(e.page === undefined || e.page === null ? '' : e.page).replace(/^\.\//, '');
      if (navIds.indexOf(pageId) === -1) problems.push('page is not one of data/site.json nav: ' + e.id + ' → ' + e.page);
      if (e.anchor !== '' && e.anchor.charAt(0) !== '#') problems.push('anchor must be "" or "#<id>": ' + e.id + ' → ' + e.anchor);
      var badVersions = !Array.isArray(e.versions) || e.versions.length === 0;
      if (!badVersions) {
        for (var v = 0; v < e.versions.length; v++) {
          if (VERSION_IDS.indexOf(e.versions[v]) === -1) badVersions = true;
        }
      }
      if (badVersions) problems.push('bad versions: ' + e.id);
    }
    if (problems.length && window.console && console.warn) {
      console.warn('ROGUE.buildSearchIndex: ' + problems.length + ' sanity problem(s): ' + problems.slice(0, 5).join('; '));
    }
    return entries;
  }

  /* ------------------------------------------------------------------ *
   * Query
   * ------------------------------------------------------------------ */

  /** data/site.json `search.maxResults` (fallback only when missing/invalid). */
  function searchMaxResults() {
    var search = safeSite().search;
    search = search && typeof search === 'object' ? search : {};
    var n = Number(search.maxResults);
    if (!isFinite(n) || n <= 0) return FALLBACK_MAX_RESULTS;
    return Math.floor(n);
  }

  /**
   * NFD-fold a string (strip combining marks) per code unit: "Pokémon"
   * → "pokemon". `out.map[i]` is the index in the ORIGINAL string of the
   * i-th folded unit: the identity map while the data is precomposed
   * (every current data file is), which keeps matchIndex valid against
   * the un-folded `text`.
   * @returns {{text: string, map: number[]}}
   */
  function foldAccents(s) {
    var out = [];
    var map = [];
    for (var i = 0; i < s.length; i++) {
      var d = s.charAt(i).normalize('NFD');
      for (var j = 0; j < d.length; j++) {
        var cu = d.charCodeAt(j);
        if (cu >= 0x0300 && cu <= 0x036f) continue; // combining mark
        out.push(d.charAt(j));
        map.push(i);
      }
    }
    return { text: out.join(''), map: map };
  }

  /**
   * An entry's folded haystack + fold map + whole tokens (first-
   * occurrence order) with their first-occurrence positions: the
   * precomputed build-time fields when present, derived on the fly
   * otherwise (defensive for hand-built entry lists, e.g. in tests:
   * the same per-query fold the pre-fold era did).
   * @returns {{text: string, map: number[], tokens: string[], pos: number[]}}
   */
  function entryFolded(e) {
    var text = typeof e.text === 'string' ? e.text : '';
    if (typeof e.foldedText === 'string' && Array.isArray(e.foldMap) && Array.isArray(e.tokens) && Array.isArray(e.tokenPos)) {
      return { text: e.foldedText, map: e.foldMap, tokens: e.tokens, pos: e.tokenPos };
    }
    var folded = foldAccents(text);
    var toks = foldedTokens(folded.text);
    return { text: folded.text, map: folded.map, tokens: toks.tokens, pos: toks.pos };
  }

  /** Record `v` in the candidate set when the presence set holds it. */
  function addIfPresent(out, present, v) {
    if (v && present[v]) out[v] = 1;
  }

  /**
   * Every string at Levenshtein distance EXACTLY 1 from the folded
   * token `t`: one deletion, one adjacent transposition, one
   * substitution or one insertion (a-z only: folded tokens contain
   * nothing else): recording in `out` the ones the presence set holds.
   * Pure string ops, no libraries: the whole of the edit-distance
   * machinery (issue #46). ≤ ~1100 variants for a 20-char token.
   */
  function addLev1Variants(t, present, out) {
    var n = t.length;
    var i, c, ch;
    for (i = 0; i < n; i++) addIfPresent(out, present, t.slice(0, i) + t.slice(i + 1)); // deletion
    for (i = 0; i + 1 < n; i++) addIfPresent(out, present, t.slice(0, i) + t.charAt(i + 1) + t.charAt(i) + t.slice(i + 2)); // transposition
    for (i = 0; i < n; i++) {
      for (c = 97; c <= 122; c++) {
        ch = String.fromCharCode(c);
        if (ch !== t.charAt(i)) addIfPresent(out, present, t.slice(0, i) + ch + t.slice(i + 1)); // substitution
      }
    }
    for (i = 0; i <= n; i++) {
      for (c = 97; c <= 122; c++) {
        ch = String.fromCharCode(c);
        addIfPresent(out, present, t.slice(0, i) + ch + t.slice(i)); // insertion
      }
    }
  }

  /**
   * Search a built index. PURE: no DOM, no globals beyond the site
   * config (for the result cap).
   *
   * @param {Array} entries     from ROGUE.buildSearchIndex()
   * @param {string} query      trimmed; matched accent-insensitively
   * @param {string} activeVersion 'vanilla' | 'ex': entries whose
   *                             `versions` omit it are excluded (scoping
   *                             happens HERE, at query time)
   * @returns {{results: Array<Result>, total: number}} `results` is
   *   ranked: tier 0 (title starts with the query) before tier 1 (title
   *   includes it) before tier 2 (body match) before tier 3 (fuzzy-only,
   *   issue #46: see the header contract for the layer's rules);
   *   stable index order within a tier; capped at search.maxResults.
   *   `total` is the TOTAL number of matches found before the cap
   *   (tier 3 included), so the UI can distinguish "30 of 135" from
   *   "30 of 30" (it appends the search.moreResults overflow copy when
   *   total > results.length). Result = the entry's fields (including
   *   the original-case `textCase` parallel) plus:
   *     tier         0 | 1 | 2 | 3 (3 = fuzzy-only)
   *     fuzzy        true on tier 3, false on tiers 0–2: the palette
   *                  highlights ONLY exact-substring rows (fuzzy spans
   *                  centre the snippet but are never <mark>-wrapped)
   *     matchIndex   tiers 0–2: first index of the (folded) query in
   *                  `text` (for the snippet); tier 3: the EARLIEST
   *                  distance-1 token occurrence in the folded text
   *                  (mapped back through the fold map: the snippet
   *                  centres on it); -1 when the body doesn't contain it
   *     matchEnd     EXCLUSIVE end of that span in `text`/`textCase`
   *                  (-1 with matchIndex): the snippet's highlight span
   *                  for exact rows; the fuzzy rows' snippet anchor
   *     text/        for entries carrying `editions` (issue #151): the
   *     textCase     result's haystacks are re-scoped to the ACTIVE build's
   *                  edition haystack (see the snippet policy in the header
   *                  doc), and matchIndex/matchEnd are recomputed inside it
   *     crossVersion the OTHER build's id ('vanilla' | 'ex') when the match
   *                  exists ONLY in the other build's text: the overlay
   *                  labels such rows explicitly (e.g. "Match in EX");
   *                  absent for active-edition matches and for entries
   *                  without `editions`
   */
  ROGUE.searchQuery = function (entries, query, activeVersion) {
    // fold the QUERY the same way the haystacks are folded at match time
    var q = foldAccents(str(query).trim().toLowerCase()).text;
    if (!q || !Array.isArray(entries)) return { results: [], total: 0 };

    /* The fuzzy tier's candidate set (issue #46): a query token is a
     * candidate ONLY when it appears nowhere as a whole token in the
     * index (the unknown-word guard: see the header contract); its
     * distance-1 neighbours that DO exist are the tier-3 targets. Every
     * candidate is at distance exactly 1 (the guard rules out 0: the
     * token itself is absent). null = no unknown tokens → no tier 3. */
    var qTokens = [];
    var qm;
    var qre = /[a-z0-9]+/g;
    while ((qm = qre.exec(q)) !== null) qTokens.push(qm[0]);
    var candidates = null;
    if (qTokens.length) {
      var present = {};
      for (var p = 0; p < entries.length; p++) {
        var pt = entries[p] ? entryFolded(entries[p]).tokens : [];
        for (var k = 0; k < pt.length; k++) present[pt[k]] = true;
      }
      candidates = {};
      for (var qt = 0; qt < qTokens.length; qt++) {
        if (present[qTokens[qt]]) continue; // known word: exact matching only
        addLev1Variants(qTokens[qt], present, candidates);
      }
    }

    var buckets = [[], [], [], []];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e || !Array.isArray(e.versions) || e.versions.indexOf(activeVersion) === -1) continue;
      var f = entryFolded(e);
      var titleLower = typeof e.titleLower === 'string' ? e.titleLower : str(e.title).toLowerCase();
      var titleFolded = typeof e.titleFolded === 'string' ? e.titleFolded : foldAccents(titleLower).text;
      var tier = -1;
      if (titleFolded.indexOf(q) === 0) tier = 0;
      else if (titleFolded.indexOf(q) !== -1) tier = 1;
      else if (f.text.indexOf(q) !== -1) tier = 2;
      var result = {
        id: e.id,
        title: e.title,
        titleLower: titleLower,
        text: e.text,
        textCase: e.textCase,
        page: e.page,
        anchor: e.anchor,
        versions: e.versions,
        section: e.section
      };
      var best = null;
      if (tier !== -1) {
        // exact substring: the first occurrence of the folded query in
        // the folded haystack, mapped back to the un-folded text via the
        // fold map: snippet + highlight ready
        var fi = f.text.indexOf(q);
        result.tier = tier;
        result.fuzzy = false;
        result.matchIndex = fi === -1 ? -1 : f.map[fi];
        result.matchEnd = fi === -1 ? -1 : f.map[fi + q.length - 1] + 1;
      } else if (candidates) {
        // fuzzy tier 3: the candidate token with the EARLIEST first
        // occurrence in the folded text (all candidates are at distance
        // exactly 1): the snippet centres on it; the `fuzzy` flag keeps
        // the palette from highlighting it (no contiguous match)
        for (var t = 0; t < f.tokens.length; t++) {
          if (!candidates[f.tokens[t]]) continue;
          if (!best || f.pos[t] < best.pos) best = { pos: f.pos[t], len: f.tokens[t].length, tok: f.tokens[t] };
        }
        if (best) {
          result.tier = 3;
          result.fuzzy = true;
          result.matchIndex = f.map[best.pos];
          result.matchEnd = f.map[best.pos + best.len - 1] + 1;
        }
      }
      if (result.tier !== undefined) {
        // issue #151: edition-scoped snippet: MATCHING stays on the
        // union (issue #50 coverage: every edition's field values are
        // findable), but the RESULT the reader sees is re-scoped to the
        // ACTIVE build's haystack whenever the entry carries one. When
        // the match exists ONLY in the other build's text, the result
        // takes that build's text/span and is flagged crossVersion, so
        // the overlay labels the row explicitly (e.g. "Match in EX"). A
        // match in the active build's text is never labeled. (The one
        // unlabelable edge: a multi-word match at the seam between the
        // union's two edition segments, absent from both edition texts:
        // keeps the union text/span without a label.)
        if (e.editions) {
          var otherId = activeVersion === 'vanilla' ? 'ex' : 'vanilla';
          var activeEd = e.editions[activeVersion];
          var otherEd = e.editions[otherId];
          if (!activeEd || !otherEd) {
            /* a hand-built or partial entry: fall through with the union text */
          } else {
            var inActive =
              result.tier === 3 ? activeEd.tokens.indexOf(best.tok) !== -1 : activeEd.foldedText.indexOf(q) !== -1;
            var inOther =
              result.tier === 3 ? otherEd.tokens.indexOf(best.tok) !== -1 : otherEd.foldedText.indexOf(q) !== -1;
            if (inActive || inOther) {
              var sel = inActive ? activeEd : otherEd;
              if (result.tier === 3) {
                var tIdx = sel.tokens.indexOf(best.tok);
                result.matchIndex = sel.tokenPos[tIdx];
                result.matchEnd = sel.foldMap[sel.tokenPos[tIdx] + best.len - 1] + 1;
              } else {
                var sIdx = sel.foldedText.indexOf(q);
                result.matchIndex = sel.foldMap[sIdx];
                result.matchEnd = sel.foldMap[sIdx + q.length - 1] + 1;
              }
              result.text = sel.text;
              result.textCase = sel.textCase;
              if (!inActive) result.crossVersion = otherId;
            }
          }
        }
        buckets[result.tier].push(result);
      }
    }

    var out = buckets[0].concat(buckets[1], buckets[2], buckets[3]);
    // total = the full pre-cap match count, so the overlay can signpost
    // truncation even though the returned list is capped
    return {
      results: out.slice(0, searchMaxResults()),
      total: out.length
    };
  };
})();
