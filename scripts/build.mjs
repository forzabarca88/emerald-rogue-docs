#!/usr/bin/env node
/**
 * Zero-dependency build for the Emerald Rogue docs site.
 *
 * 1. Copies `site/` into a temp dir (`dist.tmp-<pid>` — gitignored, see
 *    .gitignore), then publishes it in place: every file is atomically
 *    renamed onto its `dist/` path (a per-file atomic replace on the same
 *    filesystem — readers never observe a missing or half-written file,
 *    even while builds run concurrently under `node --test`) — excluding
 *    `site/css/DESIGN.md`, the internal design contract, which stays in the
 *    repo (referenced by AGENTS.md and the CSS sheets) but is never shipped
 * 2. Validates every `data/*.json` against the binding data envelope:
 *    - `meta.id` must equal the filename stem and match `/^[a-z][a-z0-9-]*$/`
 *      (starts with a lowercase letter; lowercase letters, digits, hyphens —
 *      the strict shape that keeps the derived `ROGUE_DATA_*` bundle global
 *      name from injecting into the generated JavaScript)
 *    - `meta.title` must be a non-empty string
 *    - at least one of `prose` / `records` must be present with content
 *    - every record needs `name` and `source`
 *    - every record's `versions` is a non-empty subset of { "vanilla", "ex" }
 *    - every record's optional `differences` maps version keys ("vanilla",
 *      "ex") — a subset of the record's `versions`, except for the
 *      whitelisted EX-only settings toggles — to either a free-form string or, for structured differences
 *      (data/quests.json), an object whose keys are a subset of
 *      { description, trigger, rewards, requirements, display_group }
 * 2b. Asserts the four prose contracts the UI parses at run time (the site
 *    re-reads these phrasings with regexes; reword the data and the build
 *    fails instead of the page degrading silently):
 *    - quests: every record's `display_group` (and any per-version
 *      `differences.*.display_group`) is a member of the file's `display_groups`
 *    - safari: the `pool-slot-layout` record's description contains the
 *      "N–M are regular" / "N–M are legendary" ranges safari.js parses
 *    - routes: every record with a vanilla difference starts with the
 *      "Wild types:" phrasing routes.js parses
 *    - campaigns: the `campaign-trigger` record's description lists ≥5
 *      "'PHRASE' (Name)" hidden phrases in the format config.js parses
 * 3. Emits `dist/data/bundle.js` with one line per non-lazy data file:
 *    `;window.ROGUE_DATA_<ID> = <json>;`  (ID = meta.id uppercased;
 *     bracket notation `window["..."]` for hyphenated ids — the only
 *     non-identifier characters that pass the meta.id validation).
 *    A data file that opts in with `meta.lazy: true` is validated exactly
 *    like every other file (same envelope + prose contracts) but is kept
 *    out of the shared bundle — it is emitted as its own
 *    `dist/data/<stem>.js` chunk in the same line format, so only the page
 *    that needs it has to load it. Both the bundle and the chunks are
 *    written into the temp dir before the atomic swap, like everything else.
 *    A lazy file whose stem collides with one of the build's own
 *    dist/data/ outputs (bundle) fails the build — it would otherwise be
 *    emitted as dist/data/<stem>.js on top of that output, clobbering it
 * 4. Emits `dist/sitemap.xml` (one absolute URL per nav page; 404.html is a
 *    fallback, not a page, so it is omitted; `<lastmod>` is omitted unless
 *    `SOURCE_DATE_EPOCH` pins it, so builds are deterministic) and
 *    `dist/robots.txt` (allow all + a `Sitemap:` reference),
 *    generated from `data/site.json`'s `nav` order, per-page `pages` titles
 *    and descriptions, and the single base URL `site.url`. Both files are
 *    written into the temp dir BEFORE the rename, so they are part of the
 *    atomic publish. The build also fails (naming site.json) when `site.url`
 *    is missing or not an absolute http(s) URL, when a nav entry has no
 *    `pages` entry with a non-empty title + description, or when a nav id
 *    is off-shape: nav ids share the `meta.id` convention (NAV_ID) because
 *    they become dist file names, sitemap URLs and canonical hrefs, so an
 *    off-shape id must never reach `path.join` or the generated markup.
 *    The same gate validates the `releases` block (the game releases the
 *    site renders, issue #211): `list` must be a non-empty array,
 *    newest-first, whose entries carry a non-empty unique `id`, a
 *    non-empty `name`, a real calendar `date` (YYYY-MM-DD, unique and
 *    strictly descending across the list), a `saveVersion`
 *    SAVE_VER_ID-style marker (format only; the build never reads
 *    references/), a `versions` object with non-empty string values
 *    keyed exactly by the `versions.order` ids for the documented entry
 *    (a non-empty subset for historical entries) and, for the documented
 *    entry, equal to `scripts/verify/baseline.json`'s version fields
 *    (`vanilla`/`ex` map to the baseline's `vanilla`/`expansion`), and a
 *    non-empty
 *    `source`; `documented` must name exactly one list id and that
 *    entry must be `list[0]`. Release ids are plain strings (not
 *    BUNDLE_ID-shaped): "2.2.1" legitimately starts with a digit, and
 *    release ids never become file names, globals or URLs.
 * 5. Injects one `<link rel="canonical" href="<base>/<id>">` into each nav
 *    page's copied shell in the temp dir, anchored after its static
 *    `og:url` meta line (issue #191): GitHub Pages serves both `/<id>` and
 *    `/<id>.html` as 200 with no redirect, so the canonical is the signal
 *    that converges crawlers on the clean URL in both forms (the same file
 *    is served either way). A shell missing the anchor fails the build by
 *    name; 404.html is not a nav page and carries no canonical (it already
 *    carries no og tags).
 *
 * Aborts with a non-zero exit and a clear message on any violation.
 * This script only ever reads `site/` and `data/` — never `references/`
 * (which is gitignored and absent in CI).
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const siteDir = path.join(root, 'site');
const dataDir = path.join(root, 'data');
const distDir = path.join(root, 'dist');
const tmpDir = path.join(root, `dist.tmp-${process.pid}`);

/**
 * Strict shape for meta.id (and therefore for the derived bundle global
 * `window["ROGUE_DATA_<ID>"]`): starts with a lowercase letter, then
 * lowercase letters, digits and hyphens. The id is interpolated into the
 * generated bundle, so anything else (quotes, brackets, semicolons, …)
 * would be an injection into dist/data/bundle.js — the build fails instead.
 * Hyphens are the only allowed non-identifier character (ids like
 * "game-modes"), so the bracket-notation fallback in the bundle emitter
 * below only ever fires for hyphenated ids.
 */
const BUNDLE_ID = /^[a-z][a-z0-9-]*$/;

/** data/site.json nav ids share the meta.id shape (BUNDLE_ID above): each
 * nav id becomes a dist file name (`<id>.html`), a sitemap `<loc>` URL and
 * a canonical `<link>` href, so seoConfigFrom validates nav entries against
 * the same convention and fails the build by name on anything off-shape —
 * a malformed id can never reach `path.join` (path traversal) or the
 * generated markup. */
const NAV_ID = BUNDLE_ID;
/** Files under site/ that are never published to dist/ (repo-internal docs). */
const DIST_EXCLUDE = new Set(['css/DESIGN.md']);
/** Fixed file names the build itself emits into dist/data/ — a lazy data
 * file's stem must not match one, or its dist/data/<stem>.js chunk would
 * land on top of the build's own output and clobber it. */
const RESERVED_DATA_STEMS = new Set(['bundle']);

/** Every file under `dir` (recursive). */
function* walkFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkFiles(p);
    else if (entry.isFile()) yield p;
  }
}

/** Relative paths of every entry (files and directories) under `dir`. */
function collectEntryPaths(dir) {
  const paths = new Set();
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const p = path.join(current, entry.name);
      paths.add(path.relative(dir, p));
      if (entry.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return paths;
}

/** Every entry of `live` (recursive) that has no counterpart in `fresh` —
 * the stale entries a publish removes after the atomic per-file renames. */
function* staleEntries(live, fresh) {
  if (!existsSync(live)) return;
  for (const entry of readdirSync(live, { withFileTypes: true })) {
    const lp = path.join(live, entry.name);
    const fp = path.join(fresh, entry.name);
    if (!existsSync(fp)) yield lp;
    else if (entry.isDirectory()) yield* staleEntries(lp, fp);
  }
}

const ALLOWED_VERSIONS = new Set(['vanilla', 'ex']);
/* The structured-overlay field allow-list. The quests page scopes its
 * overlays to the first five (quests.js DIFF_KEYS); the items page
 * scopes its berry treat overlays to "treat" (items.js DIFF_KEYS: the
 * four EX stat-treat berries carry a differences.vanilla { treat:
 * "Friendship" } overlay, BerryItemToTreatBuff's ROGUE_EXPANSION
 * split). */
const DIFFERENCE_FIELDS = new Set(['description', 'trigger', 'rewards', 'requirements', 'display_group', 'treat']);
/**
 * EX-only settings toggles whose `differences` is intentionally keyed by
 * the `vanilla` build they do not ship in: the vanilla side explains the
 * absence ("Not present in the Vanilla settings menu"), and config.js
 * renders it through ROGUE.diffNote under EX, so the subset check below
 * must not reject it. Keyed by record id; a new record that needs a
 * foreign side must be added here with its own justification.
 */
const DIFFERENCE_VERSION_WHITELIST = new Set([
  'toggle-affection',
  'toggle-region-sinnoh',
  'toggle-region-unova',
  'toggle-region-kalos',
  'toggle-region-alola',
  'toggle-region-galar',
  'toggle-region-paldea',
]);
const errors = [];

/**
 * Validate a record's optional `differences` object. Each side (vanilla/ex)
 * is either a free-form string or an object of structured per-version field
 * values (keys limited to DIFFERENCE_FIELDS, non-empty values). The
 * difference sides must be a subset of the record's `versions` (a side
 * keyed by a build the record does not ship in is a data error, unless the
 * record is whitelisted above).
 */
function validateDifferences(ctx, record, differences) {
  const recordId = (record && typeof record.id === 'string' && record.id) || (record && record.name) || 'records[?]';
  const versions = record && Array.isArray(record.versions) ? record.versions : [];
  if (versions.length && !DIFFERENCE_VERSION_WHITELIST.has(recordId)) {
    for (const side of Object.keys(differences && typeof differences === 'object' && !Array.isArray(differences) ? differences : {})) {
      if (!versions.includes(side)) {
        fail(
          `${ctx} ${recordId}.differences.${side} describes a build the record does not ship in` +
            ` (record versions: ${versions.map((v) => JSON.stringify(v)).join(', ')}; differences sides must be a subset of versions)`,
        );
      }
    }
  }
  if (typeof differences !== 'object' || differences === null || Array.isArray(differences)) {
    fail(`${ctx} ${recordId}.differences must be an object`);
    return;
  }
  if (Object.keys(differences).length === 0) {
    fail(`${ctx} ${recordId}.differences must not be an empty object`);
    return;
  }
  for (const [side, value] of Object.entries(differences)) {
    if (!ALLOWED_VERSIONS.has(side)) {
      fail(`${ctx} ${recordId}.differences has unknown side ${JSON.stringify(side)} (allowed: "vanilla", "ex")`);
      continue;
    }
    if (typeof value === 'string') {
      if (value.trim().length === 0) fail(`${ctx} ${recordId}.differences.${side} must not be an empty string`);
      continue;
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      fail(`${ctx} ${recordId}.differences.${side} must be a string or an object`);
      continue;
    }
    if (Object.keys(value).length === 0) {
      fail(`${ctx} ${recordId}.differences.${side} must not be an empty object`);
      continue;
    }
    for (const [field, fieldValue] of Object.entries(value)) {
      if (!DIFFERENCE_FIELDS.has(field)) {
        fail(
          `${ctx} ${recordId}.differences.${side} has unknown field ${JSON.stringify(field)}` +
            ` (allowed: ${[...DIFFERENCE_FIELDS].map((f) => `"${f}"`).join(', ')})`,
        );
      }
      if (typeof fieldValue === 'string') {
        if (fieldValue.trim().length === 0) {
          fail(`${ctx} ${recordId}.differences.${side}.${field} must not be an empty string`);
        }
      } else if (Array.isArray(fieldValue)) {
        if (fieldValue.length === 0) {
          fail(`${ctx} ${recordId}.differences.${side}.${field} must not be an empty array`);
        } else if (fieldValue.some((v) => typeof v !== 'string' || v.trim().length === 0)) {
          fail(`${ctx} ${recordId}.differences.${side}.${field} must contain only non-empty strings`);
        }
      } else {
        fail(`${ctx} ${recordId}.differences.${side}.${field} must be a string or an array of strings`);
      }
    }
  }
}

function fail(message) {
  errors.push(message);
}

// ---------------------------------------------------------------------------
// UI prose contracts — the phrasings site/js/pages/*.js regex-parses at run
// time. These fail the build (naming file + record) instead of letting a
// reworded data file degrade the pages silently.
// ---------------------------------------------------------------------------

/** quests: display_group values must be members of the file's display_groups. */
function checkQuestDisplayGroups(file, data) {
  const ctx = `data/${file}`;
  const groupIds = new Set(
    (Array.isArray(data.display_groups) ? data.display_groups : []).map((g) =>
      typeof g === 'object' && g !== null ? g.id : g,
    ),
  );
  for (const record of Array.isArray(data.records) ? data.records : []) {
    const id = record.id ?? record.name ?? 'records[?]';
    if (typeof record.display_group === 'string' && !groupIds.has(record.display_group)) {
      fail(
        `${ctx}: quest ${id} has display_group ${JSON.stringify(record.display_group)}` +
          ` which is not a member of the file's display_groups`,
      );
    }
    const diff = record.differences;
    if (diff && typeof diff === 'object' && !Array.isArray(diff)) {
      for (const side of ALLOWED_VERSIONS) {
        const value = diff[side];
        if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.display_group === 'string' && !groupIds.has(value.display_group)) {
          fail(
            `${ctx}: quest ${id} differences.${side}.display_group ${JSON.stringify(value.display_group)}` +
              ` is not a member of the file's display_groups`,
          );
        }
      }
    }
  }
}

/** safari: the slot diagram parses "N–M are regular/legendary" from the record. */
function checkSafariSlotLayout(file, data) {
  const rec = (Array.isArray(data.records) ? data.records : []).find((r) => r && r.id === 'pool-slot-layout');
  if (!rec) {
    fail(
      `data/${file}: missing the "pool-slot-layout" record the safari slot contract anchors to` +
        ' — the contract cannot pass vacuously; restore the record (with the "N–M are regular/legendary" phrasing) or remove the contract',
    );
    return;
  }
  const desc = String(rec.description || '');
  for (const role of ['regular', 'legendary']) {
    // the exact phrasing site/js/pages/safari.js slotRange() matches
    const pattern = new RegExp(`\\d+\\s*[\u2013\u2014-]\\s*\\d+\\s+are ${role}`);
    if (!pattern.test(desc)) {
      fail(
        `data/${file}: safari "pool-slot-layout" description must contain the "N–M are ${role}"` +
          ` phrasing that safari.js parses (pattern: /\\d+[–—-]\\d+ are ${role}/)`,
      );
    }
  }
}

/** routes: vanilla wild-type differences use the "Wild types:" phrasing. */
function checkRoutesWildTypes(file, data) {
  for (const rec of Array.isArray(data.records) ? data.records : []) {
    const diff = rec && rec.differences;
    if (diff && typeof diff === 'object' && typeof diff.vanilla === 'string') {
      // the exact prefix site/js/pages/routes.js effectiveTypes() parses
      if (!diff.vanilla.startsWith('Wild types:')) {
        fail(
          `data/${file}: route ${rec.id} differences.vanilla must start with "Wild types:"` +
            ` (the phrasing routes.js parses) — got ${JSON.stringify(diff.vanilla.slice(0, 40))}…`,
        );
      }
    }
  }
}

/** campaigns: the trigger record lists ≥5 "'PHRASE' (Name)" hidden phrases. */
function checkCampaignTrigger(file, data) {
  const rec = (Array.isArray(data.records) ? data.records : []).find((r) => r && r.id === 'campaign-trigger');
  if (!rec) {
    fail(
      `data/${file}: missing the "campaign-trigger" record the campaigns contract anchors to` +
        ' — the contract cannot pass vacuously; restore the record (with at least 5 hidden phrases) or remove the contract',
    );
    return;
  }
  // the exact pattern site/js/pages/config.js parsePhrases() uses
  const pattern = /'([A-Z][A-Z0-9 ]+?)'\s*\(([A-Za-z]+(?: [A-Za-z]+)*)\)/g;
  const count = (String(rec.description || '').match(pattern) ?? []).length;
  if (count < 5) {
    fail(
      `data/${file}: campaigns "campaign-trigger" description must list at least 5 hidden phrases` +
        ` in the "'PHRASE' (Name)" format config.js parses (found ${count})`,
    );
  }
}

/** Run the UI prose contract checks for one data file (by envelope stem). */
function validateUiContracts(file, stem, data) {
  switch (stem) {
    case 'quests':
      checkQuestDisplayGroups(file, data);
      break;
    case 'safari':
      checkSafariSlotLayout(file, data);
      break;
    case 'routes':
      checkRoutesWildTypes(file, data);
      break;
    case 'campaigns':
      checkCampaignTrigger(file, data);
      break;
  }
}

// ---------------------------------------------------------------------------
// SEO output — sitemap.xml + robots.txt + per-page canonical links from
// data/site.json (the `nav` order, the per-page `pages` titles/descriptions,
// and the single base URL `site.url`). The same strings back the shells'
// static `og:*` meta tags; this build keeps them honest by failing when the
// config is incomplete.
// ---------------------------------------------------------------------------

/** XML-escape a value for a sitemap text node (URLs here are plain, but
 * titles/descriptions are escaped the same way for safety). */
function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Validate the site.json config the SEO output needs and return
 * `{ base, pages }` where `pages` is the nav order mapped to
 * `{ id, title, description, url }` with each page's absolute URL
 * (`<base>/<id>` — the clean form issue #175 D-D declares, matching the
 * shells' `og:url`, the injected canonical <link> and the sitemap `<loc>`).
 * Adds a named error instead of returning when the config is missing or
 * incomplete; every nav id is shape-validated against the id convention
 * (NAV_ID) before it is used, because the ids become file names and URLs
 * downstream.
 */
function seoConfigFrom(siteData) {
  const ctx = 'data/site.json:';
  if (!siteData) {
    fail(`${ctx} not found — required to emit sitemap.xml + robots.txt`);
    return null;
  }
  const site = siteData.site;
  if (typeof site !== 'object' || site === null || Array.isArray(site)) {
    fail(`${ctx} missing the "site" object`);
    return null;
  }
  const url = site.url;
  if (!isNonEmptyString(url)) {
    fail(`${ctx} "site.url" must be a non-empty string (the live site's base URL)`);
    return null;
  }
  /* site.url flows unescaped into robots.txt's Sitemap: line, so a
   * newline/control/whitespace character would inject robots
   * directives: parse it as a URL and require http(s) + a hostname. */
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    fail(`${ctx} "site.url" (${JSON.stringify(url)}) must be an absolute http(s) URL`);
    return null;
  }
  if ((parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') || !parsedUrl.hostname || /[\s\u0000-\u001F\u007F]/.test(url)) {
    fail(`${ctx} "site.url" (${JSON.stringify(url)}) must be an absolute http(s) URL with a hostname and no whitespace or control characters`);
    return null;
  }
  const base = url.replace(/\/+$/, '');
  const nav = siteData.nav;
  const pages = siteData.pages;
  if (!Array.isArray(nav) || nav.length === 0) {
    fail(`${ctx} "nav" must be a non-empty array of page ids`);
    return null;
  }
  if (typeof pages !== 'object' || pages === null || Array.isArray(pages)) {
    fail(`${ctx} "pages" must be an object of page id → { title, description }`);
    return null;
  }
  const out = [];
  for (const id of nav) {
    // shape-validate before the id flows into `pages[id]`, the sitemap URL
    // and injectCanonicalLinks' path.join(tmpDir, `${id}.html`)
    if (!NAV_ID.test(id)) {
      fail(
        `${ctx} nav entry ${JSON.stringify(id)} must match ${NAV_ID} (the repo's id convention,` +
          ` shared with data meta.id): nav ids become dist file names, sitemap URLs and canonical hrefs`,
      );
      continue;
    }
    const page = pages[id];
    if (typeof page !== 'object' || page === null || Array.isArray(page)) {
      fail(`${ctx} nav entry ${JSON.stringify(id)} has no matching "pages.${id}" object`);
      continue;
    }
    if (!isNonEmptyString(page.title)) fail(`${ctx} pages.${id}.title must be a non-empty string`);
    if (!isNonEmptyString(page.description)) fail(`${ctx} pages.${id}.description must be a non-empty string`);
    out.push({ id, title: page.title, description: page.description, url: `${base}/${id}` });
  }
  if (errors.length) return null;
  return { base, pages: out };
}

/**
 * Validate the site.json `releases` block (the game releases the site
 * renders, issue #211): `list` must be a non-empty array, newest-first,
 * whose entries each carry a non-empty unique string `id`, a non-empty
 * `name`, a real calendar `date` (YYYY-MM-DD shape, unique across the
 * list and strictly descending so "older release" is data, not luck), a
 * `saveVersion` SAVE_VER_ID-style marker (format only: the build never
 * reads references/), a non-empty `source` (the game-repo citation the
 * release line is backed by), and a `versions` object with non-empty
 * string values keyed exactly by the `versions.order` ids for the
 * documented entry (the baseline lockstep) or by a non-empty subset of
 * them for historical entries (their evidence may cover fewer branches).
 * `documented` must name exactly one `list` id and that entry must be
 * `list[0]`: the documented release is the one the site's records are
 * extracted from, so a newer release can only enter the list together
 * with the baseline bump. Release ids are plain strings, NOT the
 * BUNDLE_ID convention: "2.2.1" legitimately starts with a digit, and
 * release ids never become file names, bundle globals or URLs. Fails
 * loudly naming data/site.json (ADR-0002: the build never publishes a
 * release the data does not back).
 */
function validateReleases(siteData) {
  const ctx = 'data/site.json:';
  const releases = siteData && siteData.releases;
  if (typeof releases !== 'object' || releases === null || Array.isArray(releases)) {
    fail(`${ctx} missing the "releases" object (the documented game release the site renders; bump it together with scripts/verify/baseline.json)`);
    return;
  }
  const order = siteData.versions && siteData.versions.order;
  if (!Array.isArray(order) || order.length === 0 || !order.every((id) => isNonEmptyString(id))) {
    fail(`${ctx} "versions.order" must be a non-empty array of version ids (the releases entries are keyed against it)`);
    return;
  }
  const list = releases.list;
  if (!Array.isArray(list) || list.length === 0) {
    fail(`${ctx} "releases.list" must be a non-empty array of release entries`);
    return;
  }
  const documented = releases.documented;
  const seenIds = new Set();
  const seenDates = new Set();
  // The ordering anchor: the previous VALID date, so a malformed date
  // reports its shape error only, never a bogus ordering complaint too
  let prevDate = null;
  list.forEach((entry, i) => {
    const where = `releases.list[${i}]`;
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      fail(`${ctx} ${where} must be an object`);
      return;
    }
    if (!isNonEmptyString(entry.id)) {
      fail(`${ctx} ${where}.id must be a non-empty string`);
    } else if (seenIds.has(entry.id)) {
      fail(`${ctx} ${where}.id (${JSON.stringify(entry.id)}) is duplicated (release ids must be unique)`);
    } else {
      seenIds.add(entry.id);
    }
    if (!isNonEmptyString(entry.name)) fail(`${ctx} ${where}.name must be a non-empty string`);
    // date: strict YYYY-MM-DD shape AND a real calendar date, unique and
    // strictly descending across the list (newest-first is data, not luck)
    const date = entry.date;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      fail(`${ctx} ${where}.date (${JSON.stringify(date)}) must be a YYYY-MM-DD release date`);
    } else {
      const [year, month, day] = date.split('-').map(Number);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
        fail(`${ctx} ${where}.date (${JSON.stringify(date)}) is not a real calendar date`);
      } else {
        const time = parsed.getTime();
        if (seenDates.has(date)) {
          fail(`${ctx} ${where}.date (${JSON.stringify(date)}) is duplicated; every release carries a distinct date`);
        } else {
          seenDates.add(date);
        }
        if (prevDate !== null && time >= prevDate.time) {
          fail(`${ctx} ${where}.date (${JSON.stringify(date)}) must be older than releases.list[${prevDate.index}].date (${JSON.stringify(prevDate.date)}): the list is newest-first (strictly descending)`);
        }
        prevDate = { index: i, date, time };
      }
    }
    // saveVersion: the game's SAVE_VER_ID_* marker for this release
    // (format only; the build never reads references/, ADR-0003/0011)
    if (typeof entry.saveVersion !== 'string' || !/^[A-Z][A-Z0-9_]*$/.test(entry.saveVersion)) {
      fail(`${ctx} ${where}.saveVersion (${JSON.stringify(entry.saveVersion)}) must be a non-empty uppercase identifier (letters, digits and underscores only; format-only per ADR-0003: the build never reads references/)`);
    }
    const versions = entry.versions;
    if (typeof versions !== 'object' || versions === null || Array.isArray(versions)) {
      fail(`${ctx} ${where}.versions must be an object keyed by the "versions.order" ids (${order.join(', ')})`);
    } else {
      const keys = Object.keys(versions);
      if (entry.id === documented) {
        // the documented entry pins the baseline: the exact key set
        if (keys.length !== order.length || !order.every((id) => keys.includes(id))) {
          fail(`${ctx} ${where}.versions keys must be exactly the "versions.order" ids (${order.join(', ')})`);
        }
      } else if (keys.length === 0) {
        fail(`${ctx} ${where}.versions must hold at least one branch key: a non-documented entry carries a non-empty subset of the "versions.order" ids (${order.join(', ')})`);
      } else {
        const outside = keys.filter((id) => !order.includes(id));
        if (outside.length > 0) {
          fail(`${ctx} ${where}.versions keys must be a non-empty subset of the "versions.order" ids (${order.join(', ')}), but ${outside.map((id) => JSON.stringify(id)).join(', ')} ${outside.length === 1 ? 'is' : 'are'} outside it`);
        }
      }
      for (const [id, value] of Object.entries(versions)) {
        if (!isNonEmptyString(value)) fail(`${ctx} ${where}.versions.${id} must be a non-empty string`);
      }
    }
    if (!isNonEmptyString(entry.source)) {
      fail(`${ctx} ${where}.source must be a non-empty string (the game-repo citation for the release versions)`);
    }
  });
  if (!isNonEmptyString(documented)) {
    fail(`${ctx} "releases.documented" must be a non-empty string naming a "releases.list" id`);
  } else {
    const matches = list.filter((entry) => entry && typeof entry === 'object' && entry.id === documented);
    if (matches.length !== 1) {
      fail(`${ctx} "releases.documented" (${JSON.stringify(documented)}) must name exactly one "releases.list" entry (found ${matches.length})`);
    } else if (!list[0] || typeof list[0] !== 'object' || list[0].id !== documented) {
      fail(`${ctx} "releases.documented" (${JSON.stringify(documented)}) must name the first entry of "releases.list" (list[0] is ${JSON.stringify(list[0] && list[0].id)}): the list is newest-first and the documented release leads it`);
    } else {
      // The documented release is the baseline lockstep (issue #253): its
      // per-branch versions must equal scripts/verify/baseline.json's
      // version fields (this file is in scripts/, not references/, so
      // reading it keeps the build's never-read-references/ rule intact).
      const baseline = loadBaselineVersions();
      if (baseline) {
        const entry = list[0];
        if (entry.versions && typeof entry.versions === 'object' && !Array.isArray(entry.versions)) {
          for (const orderId of order) {
            const baselineKey = BASELINE_KEY_BY_ORDER_ID[orderId];
            if (!baselineKey || !(orderId in entry.versions)) continue;
            const expected = baseline[baselineKey];
            if (entry.versions[orderId] !== expected) {
              fail(
                `${ctx} releases.list[0].versions.${orderId} (${JSON.stringify(entry.versions[orderId])})` +
                  ` must equal scripts/verify/baseline.json ${baselineKey}.version (${JSON.stringify(expected)})` +
                  ' — bump data/site.json and scripts/verify/baseline.json together',
              );
            }
          }
        }
      }
    }
  }
}

/** `versions.order` id → `scripts/verify/baseline.json` branch key. */
const BASELINE_KEY_BY_ORDER_ID = { vanilla: 'vanilla', ex: 'expansion', expansion: 'expansion' };

/** Read baseline version strings (fail by name on a missing/invalid baseline). */
function loadBaselineVersions() {
  const baselinePath = path.join(root, 'scripts', 'verify', 'baseline.json');
  let baseline;
  try {
    baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  } catch (err) {
    fail(`data/site.json: cannot read scripts/verify/baseline.json to check the documented release against it — ${err.message}`);
    return null;
  }
  const versions = {};
  for (const key of ['vanilla', 'expansion']) {
    const version = baseline && baseline[key] ? baseline[key].version : undefined;
    if (!isNonEmptyString(version)) {
      fail(`data/site.json: scripts/verify/baseline.json ${key}.version must be a non-empty string to check the documented release against it`);
      return null;
    }
    versions[key] = version;
  }
  return versions;
}

/** sitemap.xml: one `<url>` per nav page (404.html is a fallback, not a page —
 * never listed). `<lastmod>` is optional in the sitemap protocol and is
 * emitted only when a caller supplies one (derived from
 * SOURCE_DATE_EPOCH), so the default build output is deterministic. */
function sitemapXml(pages, lastmod) {
  const urls = pages
    .map(
      (p) =>
        `  <url>\n    <loc>${xmlEscape(p.url)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/** Deterministic `<lastmod>` from SOURCE_DATE_EPOCH (seconds), else undefined. */
function sourceDateEpochLastmod(env = process.env) {
  const raw = env.SOURCE_DATE_EPOCH;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return undefined;
  const epoch = Number(raw);
  if (!Number.isSafeInteger(epoch)) return undefined;
  const date = new Date(epoch * 1000);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** robots.txt: allow every crawler and point at the sitemap. */
function robotsTxt(base) {
  return `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`;
}

/**
 * Inject one `<link rel="canonical" href="<base>/<id>">` per nav page into
 * the COPIED shells in the temp dir (issue #191). GitHub Pages serves both
 * `/<id>` and `/<id>.html` as 200 with no redirect (ADR-0009 clean URLs),
 * so every page is reachable at two URLs and the canonical is what
 * converges crawlers on the clean form — static markup only (DESIGN.md §10:
 * no JS-injected SEO). The link lands right after the shell's static
 * `og:url` meta line and reuses the same base URL the sitemap/robots carry,
 * keeping site.json the single source. A shell missing the anchor fails the
 * build by name (the injection point is a contract, not a best effort).
 * 404.html is not a nav page, so it is never touched and carries no
 * canonical.
 */
function injectCanonicalLinks(tmpDir, pages) {
  for (const page of pages) {
    const file = path.join(tmpDir, `${page.id}.html`);
    if (!existsSync(file)) {
      fail(`site/${page.id}.html is missing — cannot inject its canonical <link>`);
      continue;
    }
    const html = readFileSync(file, 'utf8');
    // the anchor: the shell's static og:url meta line (indentation included)
    const anchor = html.match(/^[ \t]*<meta property="og:url"[^>]*>[ \t]*$/m);
    if (!anchor) {
      fail(
        `site/${page.id}.html is missing the <meta property="og:url"> line the build` +
          ` anchors its canonical <link> to (issue #191) — restore it with the value` +
          ` ${page.url} or the build cannot inject the canonical`,
      );
      continue;
    }
    const indent = anchor[0].match(/^[ \t]*/)[0];
    const link = `${indent}<link rel="canonical" href="${xmlEscape(page.url)}">`;
    // function replacement: the inserted line is never interpreted for `$&`
    // style patterns, whatever the anchor or URL happen to contain
    writeFileSync(file, html.replace(anchor[0], () => `${anchor[0]}\n${link}`), 'utf8');
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate one parsed data file against the envelope.
 * @returns {string|null} meta.id when valid enough to bundle, else null.
 */
function validateEnvelope(file, stem, data) {
  const ctx = `data/${file}:`;

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    fail(`${ctx} top level must be an object`);
    return null;
  }

  const meta = data.meta;
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) {
    fail(`${ctx} missing "meta" object`);
    return null;
  }
  if (!isNonEmptyString(meta.id)) {
    fail(`${ctx} "meta.id" must be a non-empty string`);
  } else if (meta.id !== stem) {
    fail(`${ctx} "meta.id" (${JSON.stringify(meta.id)}) must equal the filename stem (${JSON.stringify(stem)})`);
  } else if (!BUNDLE_ID.test(meta.id)) {
    fail(`${ctx} "meta.id" (${JSON.stringify(meta.id)}) must match ${BUNDLE_ID} (starts with a lowercase letter; lowercase letters, digits and hyphens only)`);
  }
  if (!isNonEmptyString(meta.title)) {
    fail(`${ctx} "meta.title" must be a non-empty string`);
  }
  if ('lazy' in meta && typeof meta.lazy !== 'boolean') {
    fail(`${ctx} "meta.lazy" must be a boolean when present, got ${JSON.stringify(meta.lazy)}`);
  }

  const hasProse = Array.isArray(data.prose);
  const hasRecords = Array.isArray(data.records);
  if (!hasProse && !hasRecords) {
    fail(`${ctx} must contain at least one of "prose" or "records"`);
    return null;
  }
  if (
    (!hasProse || data.prose.length === 0) &&
    (!hasRecords || data.records.length === 0)
  ) {
    fail(`${ctx} "prose" and "records" are both empty — at least one must contain content`);
  }

  if (hasProse) {
    data.prose.forEach((entry, i) => {
      if (typeof entry !== 'object' || entry === null) {
        fail(`${ctx} prose[${i}] must be an object`);
        return;
      }
      if (!isNonEmptyString(entry.heading)) fail(`${ctx} prose[${i}].heading must be a non-empty string`);
      if (!isNonEmptyString(entry.text)) fail(`${ctx} prose[${i}].text must be a non-empty string`);
    });
  }

  if (hasRecords) {
    data.records.forEach((record, i) => {
      if (typeof record !== 'object' || record === null) {
        fail(`${ctx} records[${i}] must be an object`);
        return;
      }
      if (!isNonEmptyString(record.name)) fail(`${ctx} records[${i}].name must be a non-empty string`);
      if (!isNonEmptyString(record.source)) fail(`${ctx} records[${i}].source must be a non-empty string`);
      const versions = record.versions;
      if (!Array.isArray(versions) || versions.length === 0) {
        fail(`${ctx} records[${i}].versions must be a non-empty array`);
      } else {
        const seenVersions = new Set();
        versions.forEach((v) => {
          if (!ALLOWED_VERSIONS.has(v)) {
            fail(`${ctx} records[${i}].versions contains unknown version ${JSON.stringify(v)} (allowed: "vanilla", "ex")`);
          } else if (seenVersions.has(v)) {
            fail(`${ctx} records[${i}].versions contains duplicate version ${JSON.stringify(v)}`);
          } else {
            seenVersions.add(v);
          }
        });
      }
      if (record.differences !== undefined) {
        validateDifferences(ctx, record, record.differences);
      }
    });
  }

  return isNonEmptyString(meta.id) ? meta.id : null;
}

function main() {
  if (!existsSync(siteDir)) fail('site/ directory not found');
  if (!existsSync(dataDir)) fail('data/ directory not found');
  if (errors.length) return report();

  const dataFiles = readdirSync(dataDir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  if (dataFiles.length === 0) {
    fail('data/ contains no .json files (expected at least site.json)');
    return report();
  }

  const bundleLines = [];
  // meta.lazy: true files opt out of the shared bundle (same validation,
  // different emit) — each becomes its own dist/data/<stem>.js chunk, so
  // the pages that don't need it never load it.
  const lazyChunks = new Map(); // filename stem → the one-line chunk code
  let siteData = null;
  for (const file of dataFiles) {
    const stem = file.replace(/\.json$/, '');
    let data;
    try {
      data = JSON.parse(readFileSync(path.join(dataDir, file), 'utf8'));
    } catch (err) {
      fail(`data/${file}: invalid JSON — ${err.message}`);
      continue;
    }
    if (file === 'site.json') siteData = data;
    const id = validateEnvelope(file, stem, data);
    if (id) {
      validateUiContracts(file, stem, data);
      const globalName = `ROGUE_DATA_${id.toUpperCase()}`;
      // ids are validated against BUNDLE_ID, so the only non-identifier
      // character a global name can contain is a hyphen (e.g. "game-modes")
      // — emit bracket notation for those: `window.ROGUE_DATA_GAME-MODES = …`
      // would be parsed as a subtraction and fail with a SyntaxError.
      const lhs = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(globalName)
        ? `window.${globalName}`
        : `window["${globalName}"]`;
      const line = `;${lhs} = ${JSON.stringify(data)};`;
      if (data.meta.lazy === true) {
        if (RESERVED_DATA_STEMS.has(stem)) {
          fail(
            `data/${file}: lazy data files may not use the reserved stem ${JSON.stringify(stem)}` +
              ` — it would be emitted as dist/data/${stem}.js, clobbering the build's own output (rename the data file)`,
          );
        }
        lazyChunks.set(stem, line);
      } else {
        bundleLines.push(line);
      }
    }
  }
  if (errors.length) return report();

  // sitemap.xml, robots.txt and the per-page canonical links are generated
  // from site.json (nav order, pages titles/descriptions, and the single
  // base URL site.url) and must be complete before the atomic publish.
  const seo = seoConfigFrom(siteData);
  if (!seo) return report();
  // The documented game release the site renders must be backed by the data
  // (issue #211): validate the releases contract before anything publishes.
  validateReleases(siteData);
  if (errors.length) return report();

  // Assemble the complete build in the temp dir, then publish it in place
  // (below). Readers of dist/ only ever see complete files — never a
  // missing or half-written one (matters when builds run concurrently,
  // e.g. under npm test, while other suites serve the same dist/).
  rmSync(tmpDir, { recursive: true, force: true });
  try {
    cpSync(siteDir, tmpDir, {
      recursive: true,
      // keep the repo-internal docs out of the published build
      filter: (src) => !DIST_EXCLUDE.has(path.relative(siteDir, src).split(path.sep).join('/')),
    });
    mkdirSync(path.join(tmpDir, 'data'), { recursive: true });
    writeFileSync(path.join(tmpDir, 'data', 'bundle.js'), `${bundleLines.join('\n')}\n`, 'utf8');
    // Lazy chunks share the bundle's line format and land next to it in the
    // temp dir, so they are part of the same atomic publish.
    for (const [stem, line] of lazyChunks) {
      writeFileSync(path.join(tmpDir, 'data', `${stem}.js`), `${line}\n`, 'utf8');
    }
    // SEO files are written into the temp dir BEFORE the publish below, so
    // they are part of the same in-place publish — readers of dist/ never
    // see a build missing its sitemap.xml / robots.txt.
    writeFileSync(path.join(tmpDir, 'sitemap.xml'), sitemapXml(seo.pages, sourceDateEpochLastmod()), 'utf8');
    writeFileSync(path.join(tmpDir, 'robots.txt'), robotsTxt(seo.base), 'utf8');
    // Canonical links (issue #191) are injected into the copied shells the
    // same way — same temp dir, same atomic publish, same base URL.
    injectCanonicalLinks(tmpDir, seo.pages);
  } catch (err) {
    rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
  if (errors.length) {
    // a canonical injection failure (missing shell or missing og:url anchor)
    // must not publish: drop the half-assembled tree and report by name
    rmSync(tmpDir, { recursive: true, force: true });
    return report();
  }
  // Publish in place on the same filesystem: create each target dir, then
  // rename every temp file onto its dist/ path — a per-file atomic replace.
  // dist/ itself is never removed or re-parented, so a reader mid-publish
  // sees, for every file, either the previous complete bytes or the new
  // complete ones — never a missing file and never a half-written one
  // (a directory swap, even a double rename, leaves a window in which
  // dist/ itself is gone, and the suites serve dist/ while other suites
  // build it under node --test). The published bytes are deterministic
  // for a given site/ + data/ state, so even a crash mid-publish cannot
  // leave a visible mix. Concurrent builds publish identical trees and
  // last-writer-wins on every rename is therefore harmless. Stale entries
  // (files a previous build shipped that this one no longer does) are
  // removed only after every rename has landed.
  // Stale entries must be enumerated BEFORE the renames — the files are
  // moved out of the temp dir as they are published, so the comparison
  // tree has to be read while it is still complete. The fresh entry set
  // is captured at the same moment, so each stale entry can be
  // re-verified against it immediately before deletion.
  //
  // Concurrency contract: this re-verification only guards against an
  // entry this build itself ships. Concurrent builds MUST use identical
  // inputs (site/ + data/ + baseline) — as under `node --test`, where
  // every build publishes the same tree and last-writer-wins is harmless.
  // Builds with different inputs must be serialised (e.g. with a lock);
  // one build's stale set can otherwise name a file another build
  // legitimately publishes, and this build would delete it.
  const stale = [...staleEntries(distDir, tmpDir)];
  const freshPaths = collectEntryPaths(tmpDir);
  try {
    for (const file of walkFiles(tmpDir)) {
      const target = path.join(distDir, path.relative(tmpDir, file));
      mkdirSync(path.dirname(target), { recursive: true });
      // A fresh file cannot atomically rename onto a directory of the
      // same name (and vice versa): drop a target whose type differs
      // from the fresh entry first, then rename onto the clear path.
      if (existsSync(target) && statSync(target).isDirectory()) {
        rmSync(target, { recursive: true, force: true });
      }
      renameSync(file, target);
    }
    for (const entry of stale) {
      // Re-verify immediately before deletion: if the entry is in the
      // fresh set captured above, a concurrent build (or this publish)
      // has shipped it since enumeration — never delete fresh output.
      if (freshPaths.has(path.relative(distDir, entry))) continue;
      rmSync(entry, { recursive: true, force: true });
    }
  } catch (err) {
    // A mid-publish failure must not strand an orphaned dist.tmp-<pid>.
    rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
  rmSync(tmpDir, { recursive: true, force: true });

  const lazyCount = lazyChunks.size;
  console.log(
    `build ok — ${bundleLines.length + lazyCount} data file(s) bundled` +
      (lazyCount ? ` (${lazyCount} lazy)` : '') +
      `, sitemap.xml (${seo.pages.length} URLs) + robots.txt + ${seo.pages.length} canonical link(s) → dist/`,
  );
}

function report() {
  for (const error of errors) console.error(`ERROR: ${error}`);
  console.error(`\nbuild failed with ${errors.length} error(s)`);
  process.exit(1);
}

main();
