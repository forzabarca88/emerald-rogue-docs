# DESIGN.md: Emerald Rogue Docs · design contract

**This file is the binding design contract for all page and stylesheet work.**
Read it before writing markup or CSS. The four stylesheets are loaded in a
fixed order: `tokens.css` → `base.css` → `components.css` → `pages.css`.
Do not reorder, remove, or add stylesheets.

## 1. Identity

A **field guide for a GBA-era roguelite**. The site is set in a night-Hoenn
forest: deep green-tinted darks (never neutral black), a faint 28px
tile-grid texture (the GBA screen), chunky 2px borders and small radii (GBA
menu panels), and a pixel display face used with restraint. Two accents
carry the whole system: **Emerald** (the Vanilla edition, and the primary
interactive color) and **Amber Gold** (the EX edition, after the gold "EX"
card symbol of the Pokémon TCG). The home hero opens with the game's most
characteristic artifact, a generated **run path**, instead of a stock
graphic. Everything else (cards, tables, badges) stays quiet and
disciplined; the boldness is spent on the run path and the version toggle.

## 2. Palette

Six named hex tokens in `tokens.css`: **the identity hues**. All other
colors are the three *derived* tokens below or a named token added under
the rule that follows: applied once by the 18 type-hue rows (issue
#173, the `.chip--<type>` family the clause anticipated for routes). If a
page needs a new hue (e.g. a per-type `.chip--fire` modifier), add a
**named token to tokens.css** and a row to this table **in the same task**.

| Token | Hex | Name | Use |
| --- | --- | --- | --- |
| `--color-bg` | `#10241b` | Deep Pine | page background only |
| `--color-surface` | `#152a20` | Canopy | header, footer, cards, tables, stat blocks |
| `--color-raised` | `#1b3529` | Moss | hovers, table headers, chips, `code` |
| `--color-ink` | `#eaf5ee` | Moonlight | primary text, active nav/tabs, table text |
| `--color-muted` | `#96b5a4` | Fern | secondary text, labels, inactive options |
| `--color-emerald` | `#2ec27e` | Emerald | Vanilla accent, links, focus ring, eyebrows, active tab indicator, Vanilla toggle fill, default (inactive) run-path nodes |
| `--color-gold` | `#f2b63c` | Amber | EX accent: link hover, EX badge/toggle fill, boss node, anything that says "EX" |
| `--type-normal` | `#a8a77a` | Normal | `.chip--normal` fill (issue #173): `--color-bg` text, 6.6:1 |
| `--type-fighting` | `#c22e28` | Fighting | `.chip--fighting` fill: `--color-ink` text, 5.1:1 |
| `--type-flying` | `#a98ff3` | Flying | `.chip--flying` fill: `--color-bg` text, 6.1:1 |
| `--type-poison` | `#a33ea1` | Poison | `.chip--poison` fill: `--color-ink` text, 5.0:1 |
| `--type-ground` | `#e2bf65` | Ground | `.chip--ground` fill: `--color-bg` text, 9.2:1 |
| `--type-rock` | `#b6a136` | Rock | `.chip--rock` fill: `--color-bg` text, 6.3:1 |
| `--type-bug` | `#a6b91a` | Bug | `.chip--bug` fill: `--color-bg` text, 7.4:1 |
| `--type-ghost` | `#735797` | Ghost | `.chip--ghost` fill: `--color-ink` text, 5.3:1 |
| `--type-steel` | `#b7b7ce` | Steel | `.chip--steel` fill: `--color-bg` text, 8.3:1 |
| `--type-fire` | `#ee8130` | Fire | `.chip--fire` fill: `--color-bg` text, 6.1:1 |
| `--type-water` | `#6390f0` | Water | `.chip--water` fill: `--color-bg` text, 5.3:1 |
| `--type-grass` | `#7ac74c` | Grass | `.chip--grass` fill: `--color-bg` text, 7.8:1 |
| `--type-electric` | `#f7d02c` | Electric | `.chip--electric` fill: `--color-bg` text, 10.9:1 |
| `--type-psychic` | `#f95587` | Psychic | `.chip--psychic` fill: `--color-bg` text, 5.2:1 |
| `--type-ice` | `#96d9d6` | Ice | `.chip--ice` fill: `--color-bg` text, 10.2:1 |
| `--type-dragon` | `#6f35fc` | Dragon | `.chip--dragon` fill: `--color-ink` text, 5.2:1 |
| `--type-dark` | `#705746` | Dark | `.chip--dark` fill: `--color-ink` text, 6.0:1 |
| `--type-fairy` | `#d685ad` | Fairy | `.chip--fairy` fill: `--color-bg` text, 6.1:1 |

Derived (pre-computed mixes/shades: no new hues, do not edit without
re-deriving):

| Token | Hex | Derivation | Use |
| --- | --- | --- | --- |
| `--color-both` | `#90bc5d` | 50/50 emerald + amber | "Both" badge fill only |
| `--color-line` | `#2f4a3d` | fern @ ~30% on bg | all borders, table row rules, run-path links |
| `--color-grid` | `#173127` | fern @ ~5% on bg | page background tile-grid only |

Contrast (measured, all pass WCAG AA for text; badges pass AAA):
ink on bg 14.57:1 · muted on bg 7.32:1 · emerald on bg 7.08:1 · gold on bg
8.94:1 · dark bg text on emerald/gold/both fills 7–9:1 · type chips
(issue #173): dark `--color-bg` text on the 13 light type fills
5.2–10.9:1, `--color-ink` on the 5 dark fills (fighting/poison/ghost/
dragon/dark) 5.0–6.0:1, all ≥ 4.5:1 AA; the badge 7–9:1 style holds on
the six lightest fills (bug, grass, steel, ground, electric, ice), the
rest sit at 5.0–6.6:1.

## 3. Typography

Exactly **two web font families**, self-hosted from `site/fonts/` (the
`@font-face` rules at the top of `tokens.css`; SIL OFL licenses beside the
woff2 files): do not add families or weights, and no external font links:

| Role | Stack (see `--font-*`) | Where |
| --- | --- | --- |
| Display: *Pixelify Sans* (pixel face; GBA vocabulary) | `--font-display` | brand, h1–h3, eyebrows, tab labels, hero stat values, `.card__title`. **Never below 14px, never for body text.** |
| Body: *IBM Plex Sans* | `--font-body` | everything else: prose, nav links, buttons, table cells |
| Data: system mono stack (no web font) | `--font-mono` | version toggle, badges, chips, table headers, `.card__source` citations, `code`, stat labels |

Full system fallbacks are in the token stacks: the site must render
offline. Type scale tokens: `--text-xs` 12 · `--text-sm` 14 · `--text-base`
16 (body) · `--text-md` 18 · `--text-lg` 22 · `--text-xl` 28 (h2) ·
`--text-2xl` 38 (inner h1) · `--text-3xl` 52 (hero/404). Display sizes:
`--tile-sprite-size` 80 (pokedex overview-tile sprite) · `--sprite-size`
128 (pokedex species-detail sprite). Body line-height 1.65–1.7; headings
1.15.

## 4. Layout

- `.container` / `.page` cap content at `--container` (1120px) with
  `--gutter` side padding (16px below 560px).
- Header is **sticky**, 2px bottom border: brand (pixel face + 9px emerald
  square) · `.site-nav` (active link = GBA menu-cursor `▶` + emerald
  underline) · `.site-search-trigger` (icon-only search button, opens the
  `.search-palette` overlay) · `.version-toggle` · `.release-toggle`
  (the game-release sibling, §5.4). The header is **two rows at desktop
  widths and three at narrow widths** (issue #90: the eleven nav links must
  never sit in an invisible horizontal scroll region; issue #211 r3: the
  release control is reachable from every page): row 1 = brand + (JS-only)
  search trigger + version toggle + release toggle (the version toggle's
  `margin-left: auto` right-aligns the toggle pair); the nav row = the full
  eleven-link nav at full content width (`.site-nav` carries `order: 3;
  flex: 1 1 100%`, so it wraps to the last row even though it precedes the
  trigger/toggles in the `js/nav.js` DOM). The release toggle WRAPS to its
  own row between row 1 and the nav wherever row 1 runs out of room
  (measured crossover: inline from 680px up, plus a 559–560px sliver of the
  compact band; wrapped at 360px and through 561–679px), so the header is
  three rows there: at 360px the row-1 budget leaves ~25px of headroom and
  the control measures ~207px, so the wrap is the design, not a break.
  Flex lines never backfill, which is why `js/nav.js` emits the release
  toggle LAST in row 1 (a control placed earlier in the DOM would drag the
  version toggle down with it when the row wraps). The
  eleven links must **not** horizontally scroll at any width ≥ 821px:
  measured: the row's natural width is ≤ 852px ("Configuration" active),
  which the full content width (viewport − 2×gutter) reaches from 900px
  up; the 821–855px band tightens the links' horizontal padding
  10px → 6px (the row is 764px: 9px of margin at 821) and the
  856–899px band 10px → 8px (the row is 808px) to close the gap (the
  bands were re-measured and widened when the 11th link (Items)
  landed, issue #172); below 820px the nav row keeps the
  scrollable-nav allowance (`overflow-x: auto`, scrollbar hidden: the
  360px safety net). The static no-JS header baked into the shells
  carries only brand + nav (the search trigger, version toggle and release
  toggle are JS-only: omitted, never rendered inert) and lays out as brand
  row 1 + nav row 2 under the same rules; `js/nav.js` replaces it wholesale when
  JS runs. This must never break at 360px: verify with a screenshot at
  that width.
- Sections: `.section` owns vertical rhythm (`--space-6` padding-block);
  `.section__head > * + *` provides the 8px stack gap: **do not add your
  own margins between eyebrow/title/intro** (the `> *` margin reset is
  deliberate and load-bearing).
- Prose: paragraphs cap at 70ch; lists are plain with token spacing.

## 5. Signature elements

### 5.1 The run path (home hero + gameplay diagrams)

A rendering of a generated adventure path:
hub (filled emerald square) → route node → **fork of two lanes** → boss
(gold diamond, rotated square). Three instances, all decorative
(`aria-hidden="true"` on the root, with the meaning carried by visible
captions or surrounding prose): two pure-CSS runs of the path (the
index hero, the wild-den callout) and the one inline-SVG variant (the
example path board, below):

- **Index hero**: one per site. **The binding markup is in the comment
  block above `.run-path` in `pages.css`**: copy it verbatim. The hero
  wraps it in a fixed-height `.hero-stage` box (132px; 96px at ≤560px),
  which is also the mount for the second 3D placement (§7): the pure-CSS
  path stays the no-JS / no-WebGL fallback layer in the same box, and a
  WebGL canvas renders the same path in 3D over it: both layers emitted
  from the single `HERO_PATH` source of truth in `js/pages/home.js`. The
  stage's own surface is a plain `--color-bg` fill (the same colour the
  3D scene paints as its backdrop), so the stage looks identical in the
  no-WebGL and WebGL states.
- **The hero release line** (issue #211, round 2): the hero's
  `.section__head` also carries a `.hero__release` paragraph between the
  h1 and the subtitle (the 360x640 above-the-fold gate measured the
  subtitle at ~300px tall at 360px, so a line after it falls below the
  fold): the same factual sentence the footer carries, composed at
  runtime from data/site.json's `releases` block (the shared
  `ROGUE.documentedRelease`/`ROGUE.releaseParts`/`ROGUE.releaseSentence`
  composers in `js/render.js`, so no release literal lives in any page
  script), plus a link to the Versions page's `#releases` selector. It is
  JS-only like the search trigger and the version toggle (omitted, never
  rendered inert: no-JS readers keep the line in the static footer, whose
  own contract is unchanged). HISTORY: round 2 (issue #211 r2, ADR-0018)
  considered a header release chip and rejected it against §4's then
  row-1 contract and the ≤560px compact header contract: row 1 carried
  brand + search trigger + version toggle, all three measured to fit at
  360px, and a fourth item would have overflowed it. The owner later
  directed a global release control instead (issue #211 round 3, ADR-0019),
  which supersedes that rejection: §4 now carries the wrap mechanics (the
  header grows a third row where the control wraps) and the control is
  documented in §5.4. The hero line itself is unchanged: the above-the-fold
  fact stays above the fold whatever the header does.
- **Gameplay example path board** (issue #119, `.path-board*`): ONE
  *example* Classic segment (badge 1 → Gym 2: “the board rolled right
  after the first badge”), not a run of 14 segments: a static inline SVG
  of the in-game generated board: the `--color-raised` sand, the
  `--color-emerald` start line, the `--color-line` elbow lane wiring
  (the in-game T-junctions), 3 room columns × 1–3 lanes (a 2-lane column
  takes the top/bottom lane rows, the lanes drifting row by row like the
  in-game board), the room nodes (muted squares: the rest stop dashed,
  the wild den gold, the sibling of the gold boss diamond: each with
  its inline mono label `route`/`rest`/`den`/`gap`/`show` in `--font-mono`
  12 viewBox units / `--color-muted`; the labels replace a legend), the
  route squares' per-type marker glyphs (grass triangle / water circle /
  fire diamond in `--color-bg`), the always-empty split space in front
  of the gym, and the
  gold boss diamond labelled from the ladder. A lane with no marker is
  just empty sand: the path still runs through it (the micro-note
  under the caption says so). The board is fixed, hand-authored and
  rules-valid from the `data/adventure.json` `placement` rules (no RNG:
  deterministic so screenshots stay stable;
  `test/gameplay-run-data.test.mjs` re-validates the cells and the lane
  wiring). It sits in the `.path-diagram` panel with the visible caption
  + the mono `.path-diagram__note` micro-note under it (the diagram root
  is `aria-hidden="true"`, the caption carries the meaning). The 336-unit
  viewBox scales to the panel (`max-width: 520px`): at 360px it draws
  at ~296px wide and nothing overflows; no animation (a static SVG: the
  page entrance already carries the motion, §7).
- **Gameplay wild-den callout**: a Fast Path hidden-route segment
  (hub → den nodes → boss) drawn with the same labelled structure.

Nodes are `<span>`s, never images. Node classes: base `.run-path__node`
(a route: a plain muted square), `--hub` (filled emerald), `--rest`
(dashed outline), `--den` (gold square outline: the hollow sibling of
the boss diamond), `--boss` (gold diamond). The example path board is
the one place the path becomes an inline SVG (`.path-board*`, above),
token-filled the same way. Motion: a slow staggered brightness wave on
the CSS run-path instances, already gated behind
`prefers-reduced-motion: no-preference`: do not add per-page
animations to them (the board SVG stays static).

### 5.2 The version toggle

A segmented switch in the sticky header (`.version-toggle` >
`.version-toggle__option[data-version]` buttons, emitted by `js/nav.js`).
**Each edition fills with its own hue when active**: Vanilla → emerald,
EX → gold. The active state is styled from both the
`.version-toggle__option--active` modifier *and*
`[aria-pressed="true"]`; keep both selectors in sync if you touch it.
Page content reacts to version changes via `ROGUE.filter()` /
`ROGUE.onChange()` (see `js/version.js`), not by restyling the header.

### 5.3 Supporting motifs (do not invent new ones)

- Eyebrow: pixel-face uppercase label with a solid 8px emerald square
  prefix (`.eyebrow::before`).
- Active nav link: `▶` cursor + emerald underline (GBA menu selection).
- Dashed rule above `.card__source` (the "cited fact").
- Pixel-grid page texture (set on `body`, not per page).

### 5.4 The release toggle

The game-release sibling of the version toggle (issue #211 r3, ADR-0019):
a segmented group in the sticky header (`.release-toggle` >
`.release-toggle__option[data-release]` buttons, emitted by `js/nav.js` on
every page), one option per `data/site.json` `releases.list` entry (the
list's own newest-first order, the entry name as the label). Rules:

- **Own classes, never reused:** `.release-toggle` /
  `.release-toggle__option` are the release control's own class family;
  the version toggle's `.version-toggle__option` classes are NEVER reused
  for it (two independent components that share an idiom, not one
  component).
- **Dual-selector active styling:** the active option is styled from both
  the `.release-toggle__option--active` modifier AND
  `[aria-pressed="true"]`; keep both selectors in sync if you touch it
  (the §5.2 keep-both rule, applied to the release axis).
- **The `--historical` honesty cue:** a non-documented selection raises the
  `.release-toggle--historical` modifier on the group: the active fill drops
  from Emerald to Ink (the selected-but-distinct semantic) and the group
  carries a `title` naming the documented release ("the guide's records are
  extracted from the <name> baseline"). The control never reads as if the
  records were re-extracted from the older release; the Versions page's
  honesty note carries the same fact.
- **Emission + state:** `js/nav.js` emits the group LAST in row 1 (flex
  lines never backfill: an earlier control would drag the version toggle
  down when the row wraps) and syncs it through `ROGUE.onReleaseChange`
  (first paint included, so a `?release=` param or stored selection can
  never land on an un-synced group). The state is `js/release.js`
  (`ROGUE.release` / `ROGUE.setRelease` / `ROGUE.onReleaseChange`, the
  `?release=` > localStorage > documented precedence), loaded on all 12
  shells. The Versions page `#releases` chips remain the detail surface;
  the header control drives the same state and the two stay in sync in
  both directions.
- **Wrap behaviour:** the control wraps to its own row wherever row 1 runs
  out of room (measured: inline from 680px up and in the 559–560px compact
  sliver; a three-row header at 360px and through 561–679px), per §4/§9.

## 6. Components

All contract classes are styled in `components.css`; the header/footer/toggle
classes in `base.css`. **Use only these classes** (plus `pages.css` scaffolds
under your own `.page--<stem>`):

| Class | Notes |
| --- | --- |
| `.container` | max-width wrapper (used by header/footer) |
| `.section` / `.section__head` / `.section__body` | section scaffolding; head = eyebrow+title+intro; body = content. `ROGUE.proseSections()` emits exactly this. |
| `.eyebrow` | pixel label, emerald square prefix, always sentence-case source text uppercased in CSS |
| `.grid` | auto-filling card grid (min 240px columns); put cards/links directly inside |
| `.card` / `.card__head` / `.card__title` / `.card__desc` / `.card__source` | record card as emitted by `ROGUE.cards()`: head = title + `.badge` |
| `.card--link` | whole-card `<a>` (home quick links); hover lift is motion-gated |
| `.table` | `ROGUE.table()` output; block-scrolled on mobile; header row is mono uppercase on `--color-raised`. A column flagged `html: true` passes its cell through pre-escaped (the caller owns escaping): the Pokedex move tables' Move/Type/Pow/Acc/PP cells (issue #99); their Effect column stays plain |
| `.chip` | mono tag (types, regions, modes). Neutral by default; the 18 `.chip--<type>` modifiers (issue #173: the family the §2 clause anticipated for routes) fill from the `--type-*` tokens with the text token each row's §2 contrast note measured (dark `--color-bg` on the light fills, `--color-ink` on fighting/poison/ghost/dragon/dark): emitted by `ROGUE.typeChip`; Mystery/Stellar (move-only non-defenders) and unknown values keep the neutral chip |
| `.chip-row` | flex-wrap container for inline `.chip`s (quest flags, forced toggles, option lists) |
| `.chip-row.card__modes` `.mode-chip(-__mode)` | the gameplay room cards' RUN-MODE CHIPS (issue #196): one `.chip` per entry of a room-type record's `modes` field (`data/adventure.json`: the Classic/Fast Path/Gauntlet conditions the issue asked to make visual indicators instead of words), emitted by the gameplay-LOCAL `roomCard()` renderer in `js/pages/gameplay.js` (the shared `ROGUE.cards()` stays untouched): an uppercase mono `.mode-chip__mode` label + the condition text, text-bearing by contract (ADR-0010: never colour-alone; no per-mode hues, the neutral `.chip` base); unlike the contract `.chip` (nowrap) these wrap (`white-space: normal`) because the condition is a sentence fragment, and `.card__modes` is the chip-row wrapper + spacing |
| `.section-nav` (`__count`) | the shared sticky SECTION STRIP (issue #98): one `<nav class="section-nav">` of `.chip` anchor links to the page's own sections/records, emitted by `ROGUE.sectionNav(items, label)` in `js/render.js` (items = `{id, label, count?, anchor?, target?}`; the `anchor` override is how quests keep the live `[data-count]` key = the raw group id while linking to the prefixed group div; an item carrying a string `target` emits a `<button type="button" class="chip" data-target>` ACTION chip instead of an anchor: an in-page jump the caller executes through its own delegated click listener, which makes a hash-routed page's hash contract unbreakable by construction (reopened #98: the pokedex species detail's strip). The variant also serves a hash-routed page's FILTER chips (issue #184: the items page's category strip): a leading `All` reset carrying no count: the SHORT label is load-bearing and the margin is measured thin: the eleven chips need 1062.91px against the strip's 1072px container, a width reached only at ≥1120px viewports (1062px at 1110, 1032 at 1080), so 9.09px of headroom, and a longer label (`All items` needs 1106.25px) wraps the pinned strip to a second row at every desktop width: one row therefore holds only from ≥1111px, two rows below it and three in 561–601px, while the pre-PR ten chips (1013.22px) held one row down to 1062px, so 1062–1110px costs this page a row; the strip's height is MEASURED (`--items-section-clear` tracks it at 286/320/353px), so nothing clips or overflows and the cost is pinned-chrome height, not occlusion: then one chip per present category, each carrying `aria-pressed` (the pressed state is caller-owned: `sectionNav` emits none, and the pressed style is a page-scoped rule off existing tokens); the page owns the click and writes the `#items-<category>` hash itself (a chip press replaces a stale `#rec-items-<id>` hash too, so the URL can never claim a record the view does not have), so that page's chips are no longer all anchors. `position: sticky; top: var(--site-header-h, 118px)`: the header's MEASURED height published on `<html>` by `js/nav.js` (never hardcoded; the 118px is a pre-measurement fallback), z-index 10 (above content, below the header's 20 and the search palette), solid `--color-bg` fill + 1px hairline. At ≤820px it is ONE line that scrolls horizontally (hidden scrollbar): chips never wrap (the range widened from ≤560px by ADR-0024). `__count` is the per-chip live count (quests group sizes). On the ten strip pages (gameplay, versions, quests, config, hub, safari, routes, pokedex, mechanics, items) it sits at the top of the content (just under the site `h1`, except on items where it follows the intro prose block); the pokedex carries TWO strips: the overview's sits between the sticky `.dex-browse` bar and the grid and pins UNDER the bar instead (a `pages.css` `top: var(--dex-scroll-clear)` override scoped to `#dex-overview .section-nav`) so it pins while paging, releases with its section, and hides with the overview when a detail is open, while the species detail carries its OWN strip (after the head/prev-next, before the body; record-derived action chips: one `button.chip[data-target]` per present section in body order) that jump via a delegated `scrollIntoView()` WITHOUT writing the hash (the detail's hash is always `#rec-pokedex-<entryKey>`: the entry key, so a form detail keeps its own form anchor) and pins at the base `--site-header-h` for the whole detail. The home page carries NO strip by design: it is a short landing whose quick-link cards ARE the navigation |
| `.field-label` | small mono uppercase label above a card field (quests: Trigger/Requirements/Rewards; config: forced toggles/options) |
| `.card__diff` | per-version "Differs in …" footnote on a record card (emitted by `ROGUE.diffNote` on hub/safari/routes/mechanics/quests) |
| `.badge` / `.badge--vanilla` / `.badge--ex` / `.badge--both` | version badge from `ROGUE.badgeClass()`: solid fill, dark text, one hue per edition (§2). Do not restyle per page. |
| `.search` | filter input: `<input class="search">` or `<div class="search"><input …>` |
| `.search-palette*` (`__backdrop` `__panel` `__form` `__input` `__count` `__empty` `__list` `__row` `__row-head` `__row-name` `__row-snippet` `__row-meta` `__highlight`) | site-wide search overlay (a `role="dialog"` command palette) emitted by `js/search.js` from the data/site.json `search` config; opened by the header's `.site-search-trigger` or the `search.shortcut` key; sits below the sticky header so the version toggle can re-scope open results; the box reuses `.search` input styling; `__highlight` is the token-colored mark around the matched substring in each snippet |
| `.equation` / `.equation__term(-op)` / `.equation__result` / `.equation__note` | chip equation: mono chips joined by operator glyphs (from the data record's `op` fields), ending in an emerald result chip, with an optional muted note line inside the same panel; for compact score/formula breakdowns (safari priority score) |
| `.step-strip` / `.step-strip__step` / `.step-strip__index` / `.step-strip__label` | compact wrapping numbered strip (mono index square + short label per step) for short TRUE sequences of 3–5 steps (safari eviction batch); longer true sequences keep a page-scoped numbered `<ol>` (boss ladder, Legends Cave steps) |
| `.mech-ai__list` | the mechanics page Battle AI section's (`#mech-ai`, ADR-0023) full-width stacked record list, page-scoped in `pages.css` under `.page--mechanics #mech-ai`: one single `minmax(0, 1fr)` track, NOT the shared `.grid.mech-grid`, so record cards keep the section's full content width; each card keeps the shared `card()` composition (rec-ai-* deep-link id, `.badge`, `.card__diff`, `.card__source`) via `mechanics.js`. The shared `.grid`, `.card` and `.table` in `components.css` are untouched, and `ROGUE.table` is no longer used for AI factors |
| `.ai-factors` / `.ai-factor` / `.ai-factor__delta` (`--positive` / `--negative` / `--zero` / `--no-delta`) / `.ai-factor__body` / `.ai-factor__label` / `.ai-factor__note` | the Battle AI scored-evidence rows (ADR-0023, `mechanics.js aiFactorRows()` from a record's `factors` array, version-filtered per entry: omitted `versions` = both builds, present = listed only, data order): one stacked row per factor, a two-track grid (`auto minmax(0, 1fr)`) so the label and wrapping note survive 360px/390px without a scroller. Every row carries exactly one `.ai-factor__delta` badge whose text is byte-exact `+N` / `−N` (U+2212) / `0` / `No fixed delta` when `delta` is absent; the text carries the sign, the modifier classes only tint. A row without a `note` renders no note element |
| `.ai-stages` / `.ai-stage` / `.ai-stage__index` / `.ai-stage__body` / `.ai-stage__label` / `.ai-stage__detail` | the Battle AI stage pipeline (ADR-0023, `mechanics.js aiStages()` from a record's `stages` array, same per-entry version filtering): a numbered full-width single-column `minmax(0, 1fr)` stack, label then wrapping detail. Carried by `ai-teams` (11 stages, one EX-only) |
| `.ai-flow` / `.ai-flow__branch` / `.ai-flow__condition` / `.ai-flow__arrow` / `.ai-flow__outcome` / `.ai-flow__note` | the Battle AI decision flow (ADR-0023, `mechanics.js aiFlow()` from a record's `flow` array, same per-entry version filtering): one single-column `minmax(0, 1fr)` stack of branches, each a separate condition segment and outcome segment joined by a decorative `aria-hidden` arrow, with the optional `note` underneath. Carried by the five branching-decision records: `ai-forced-switch`, `ai-switch-target`, `ai-terastallize-dynamax`, `ai-z-moves` and `ai-mega-ultra-burst` (the last three EX-only). Canonical inner order in a card: step strip, then stages, then factor rows, then flow |
| `.version-toggle` / `.version-toggle__option` | see §5.2 (styled in `base.css`) |
| `.release-toggle` / `.release-toggle__option` (`--active`, group `--historical`) | see §5.4 (styled in `base.css`, the keep-both rule of §5.2) |
| `.site-brand` `.site-nav` `.site-nav__link(-–active)` `.site-search-trigger` `.site-header__inner` `.site-footer__inner` `.site-footer__source` | emitted by `js/nav.js`: do not restyle (the trigger's overlay is `.search-palette`, above). The shells hand-write only the static no-JS subset (brand + nav links + footer inner) so the page navigates without JS; `js/nav.js` replaces it wholesale when JS runs |
| `.hero` `.hero__subtitle` `.hero__release` `.hero-stage` `.hero__stats` `.hero__stat(-value/-label)` `.run-path*` (incl. `--labeled`, `__cell`, `__label`, `--den`/`--boss` nodes) `.path-board(-__sand/-__line/-__start/-__node(---rest/---den)/-__mark/-__label(---boss)/-__boss)` `.path-diagram(-__caption/-__note)` `.rooms__den` | index hero + run path, emitted by `js/pages/home.js` (including the run-path markup and the data-driven documented release line `.hero__release`, issue #211 r2, §5.1): the `.hero-stage` fixed-height box carries the binding pure-CSS path (the no-JS / no-WebGL fallback layer) plus the 3D canvas the shared 3D foundation appends over it when WebGL is available (the second 3D placement live: §7), and the home re-renders (re-mounting the 3D scene through the shared renderer) on version toggle; the gameplay page's example path board (ONE Classic segment (badge 1 → Gym 2), a static inline SVG of the in-game generated board: sand, start line, elbow lane wiring, room nodes with inline mono labels, gold boss diamond, drawn from the `placement` rules (no RNG), issue #119, §5.1) + wild-den path diagram, emitted by `js/pages/gameplay.js`; run-path rules in `pages.css` (unscoped family), the `.path-board*` figure and `.path-diagram` scaffolds under `.page--gameplay` |
| `.dex-browse` `.dex-toolbar` `.dex-search` `.dex-filter(-__btn)` `.dex-variant__select` `.dex-sort__select` `.dex-type__select` `.dex-count` `.dex-grid` `.dex-tile(-__sprite/__num/__ph, --placeholder)` `.dex-empty` `.dex-facts` `.dex-pager(-__btn/-__page)` `.dex-filters(-__toggle)` `.dex-active-filters` `.dex-back` `.dex-nav(-__link(-prev/-next)/__label/__name/-__end)` `.dex-viewer` `.dex-species(-__head/__sprite/__id/__types/__category/__body)` `.dex-stats` `.dex-stat(-__label/__bar/__fill)` `.dex-meta(-__row/__label/__value)` `.dex-desc` `.dex-ability(-__name/__desc)` `.dex-evo(-__branch/-__cell/-__link/-__method/-__dir(-–into/---from))` `.dex-forms` `.dex-form(-__sprite/-__name/-__meta/-__evo, --plain)` `.dex-moves(-__group/__none)` `.dex-notes` | the pokedex page (10th nav page, issue #78): the in-game Pokedex recreated as two views of one page: the `#dex-overview` view is grid-first (issue #86): it leads with the STICKY `.dex-browse` bar (one container: the on-page `.search` + region filter + the three native `<select>`s: the dex-variant `.dex-variant__select` (issue #92: the in-game Pokédex-variant menu: "All variants" + the active build's `settings.json` option names), the issue-#100 sort `.dex-sort__select` (one (asc|desc) pair per key: Dex #, BST, HP, Atk, Def, Sp. Atk, Sp. Def, Speed, Catch rate, Base EXP: a stable sort, the default "Dex # (asc)" is the entry list's own order, so it reorders nothing) and the issue-#100 type `.dex-type__select` ("All types" + the active build's `typeChart` standard types, Mystery/Stellar excluded): all sharing one tokens-only box style (line border, surface background, `--text-sm` type, `--radius-sm` rounding, `max-width: 170px`) that rides the toolbar's flex-wrap and takes its own line at narrow widths, no new breakpoint; then the live `#dex-count` line, the `.dex-pager` between count and grid: `position: sticky` under the site header, z-index below `--z-header`, solid page-background fill; the top offset `--dex-browse-top`, the strip's sticky top `--dex-scroll-clear` (header + measured bar height + 16px) and the overview sections' scroll clearance `--dex-section-clear` (that value + the measured strip height) are set on `<main>` by `js/pages/pokedex.js` (`setBrowseTop`) because the bar's and strip's heights vary with the viewport: at ≤820px the region chips and the three selects collapse behind the `.dex-filters` disclosure (see the `.dex-filters` row below) and are never hardcoded), then the shared `.section-nav` strip (Grid + Type matchups + the prose blocks: see its row above), then the tile grid (exactly `data/site.json` `dex.pageSize` `.dex-tile` `<a>` links per page: 24, the site's tile page; the in-game Overview draws 28: lazy sprites at the larger 80px tile token with the onerror placeholder tile) and the prose blocks below it (issue #84: each block's short `text` plus its `list` facts as a plain scannable `.dex-facts` list; the contract `.chip` is `white-space: nowrap`, so the fact sentences are list items, not chips: including the issue-#100 "Viability" block, whose fact list documents the metrics the analytics visualisations (PR 4b: the `.dex-radar` / `.dex-match` rows below) compute from the top-level `typeChart` + records + `data/routes.json`), and the `#dex-species` detail panel (root id = `ROGUE.recId('pokedex', entry.key)`, the #45 anchor scheme over the ENTRY key: a record id for a base entry, `ROGUE.formKey(record.id, form.name)` for a functional form (issue #179 / PR 7 D1); the `.dex-viewer` sprite box: the shared 3D foundation's canvas mount (issue #79: its first placement, §7) with the static sprite `<img>` inside as the no-WebGL fallback layer, same box either way, stat bars with the BST row last, meta, the abilities (issue #99: one `.dex-ability` block per ability: the display-face name + the in-game description from the top-level `catalog`, resolved per active version (`catalog.vanilla` under Vanilla); a name-only block when the build's catalog has no entry, never a fake dash: the catalog details are visible but NOT indexed by the site search, the documented #99 trade-off), the `.dex-nav` prev/next strip (issue #86: the neighbours in the active version's ENTRY list, the same list the grid pages, so the strip's neighbours are the grid's own (issue #179 / PR 7 D6), two-sided with the `--end` slot at a list end, mono label + display-face name that is the 360px ellipsis point, full name in the link's title), the record-derived `.section-nav` section strip (reopened #98: one `button.chip[data-target]` action chip per PRESENT section in body order: Type matchups (unconditional and FIRST: the issue-#179 readout is always the detail's first field), Base stats, Abilities, Evolutions, Forms, Moves, Included in, Ride, Notes (Evolutions/Forms/Ride/Notes only when the record has them: the evo field renders / forms / ride / notes): placed between the head/prev-next and the body; the chips jump via ONE delegated `scrollIntoView()` (no `behavior` arg: CSS-gated motion) WITHOUT writing the hash (the detail's hash is always `#rec-pokedex-<entryKey>`), and the fields' `dex-f-*` ids are JS-only jump targets: never hash anchors; pinned at the base `--site-header-h` for the whole detail (the `--dex-scroll-clear` override is scoped to `#dex-overview .section-nav`), with its measured clearance `--dex-detail-clear` (header + strip height + 16px, `setBrowseTop`) as the `scroll-margin-top` of every `dex-f-*` field), the `.dex-evo` evolution field (issue #97: the record's own cell on top, then one `.dex-evo__branch` row per branch the in-game Pokédex shows after the game's own rewrite pass: a `.dex-evo__dir` label stating the row's direction in words + a glyph (`→ Evolves into` forward, `← Evolves from` backward, uppercased by CSS) + the bare mono method caption + the target hash link: the target/pre-ev cell shows the entry's `form` name when the data names one (Hisuian Typhlosion, Galarian Yamask), and links that FORM's own entry when the active build carries it as a `functional` form: otherwise the record link, exactly as before (issue #179 / PR 7 D7); issue #178: the direction is STATED per row and the arrow lives only in the label, so a terminal species or form (whose only row is the prev one: 369 records + 58 forms in EX, 141 records under Vanilla, whose overlays carry `forms: []` so no form block renders there) can never read as an evolution source; the prev row keeps the cell first and trails the branch list, and a branch target the active build lacks renders as a plain non-link cell), the structured forms section ABOVE the three move groups (reopened #98: the owner had to scroll through up to 292 move rows to see a species' forms; one `.dex-form` block per form: the form's sprite (`.dex-form__sprite` at the tile token: the form's own `<formEntryId>.png` via the data's `form.sprite` field, else the base record's sprite for the forms with no art of their own; the img hides itself if its file is ever missing), name, type chips, per-form stat rows, the abilities (the same `.dex-ability` blocks), height/weight, Pokédex text; `--plain` is the box-less sprite+name row for a name-only custom form), the three move groups (issue #99, the contract `.table` per group. Move: name + the mono `Lv n` level tag (Level Up only; level 0 → `(Evo)`), the Type `.chip`, the mono Pow/Acc/PP, the in-game effect; cells the active build's catalog lacks render “n/a”), "Included in" / ride chips, notes, `.card__source` citation; the deep-link target is the ARTICLE itself: its measured header-only `scroll-margin-top` (`var(--site-header-h)`; the old 112px rule sat inert on the wrapping `section` (absorbed: the detail opens with its sprite visible under the sticky header))); emitted by `js/pages/pokedex.js` from the lazy `data/pokedex.json` chunk; rules in `pages.css` under `.page--pokedex` |
| `.dex-filters` `.dex-filters__toggle` `.dex-active-filters` | the Pokédex filters disclosure (ADR-0024, issue #228, ≤820px only, page-scoped in `pages.css`/`js/pages/pokedex.js` — no shared component, no `<details>`): the 10 region chips and the variant/sort/type selects move into `#dex-filters` behind a Filters `button` carrying `aria-expanded` + `aria-pressed` + `aria-controls="dex-filters"`, bound in `bindToolbar()`; the open state is `state.filtersOpen` (default `false`, preserved across full renders and `updateBrowse()` swaps, no auto-collapse on selection) and the toggle calls `setBrowseTop()` so the sticky clearances re-measure. Above 820px the wrapper is `display: contents` and the toggle and summary are hidden, so the desktop toolbar layout is unchanged; at ≤820px the wrapper is hidden unless the toggle's `aria-expanded` is `"true"`. Always visible at ≤820px: the search input, the toggle, the `.dex-active-filters` summary, `#dex-count` and the pager; the summary is rendered from the single `activeFilterSummary()` helper in both `browseSection()` and `updateBrowse()` (non-default = region/variant/type ≠ `all` or sort ≠ `dexnum-asc`; the query is excluded), hidden when every filter is default, and the collapsed bar compacts (padding/margins) so header + `.dex-browse` + overview `.section-nav` total ≤350px at 390×844 |
| `.dex-radar(-__svg/__stage/__controls/__legend/__key/__swatch/__label/__tick/__ring/__axis/__dot/__hit/__caption)` `.dex-radar__poly(---main/---compare)` `.dex-radar__swatch(---main/---compare)` `.dex-radar__dot(---main/---compare)` `.dex-radar__compare(-list/-row)` | the pokedex's base-stat RADAR (issue #100, PR 4b): a STATIC-SVG block `js/pages/pokedex.js` emits from the records' version-scoped stats (a live toggle re-renders it): in the detail's "Stat profile" field under the stat bars: a six-axis polygon (HP/ATK/DEF/SP.A/SP.D/SPE, 0–255 scale) on 4 ring guides + 6 axis lines + mono labels (the "255" tick centred above the outer ring's top vertex: clear of the ring's slanted top edges); the selected species' polygon in `--color-emerald` (fill 0.3) and the optional COMPARE polygon in `--color-gold` (fill 0.25: the EX accent on the dark surface) from the `.dex-radar__compare` compare TYPEAHEAD (issue #110: the old full-dex native select replaced by a `type="search"` input reusing the `.search` tokens-only treatment: accent-insensitive substring over the shared `ROGUE.pokedexSearchText` haystacks of the active build's dex, name-first ranked rows capped at 12: picking a row keeps the species' name in the input, clearing the input (or a re-render the new build lacks) clears the compare, and a compare change re-swaps ONLY the SVG stage + legend + caption so the input keeps its value/focus), vertex dots per polygon, and the 6 invisible hit sectors (`fill: none` + `pointer-events: all`, crosshair) as the only pointer targets: one delegated `pointerover` on the container (pointerover fires for hover AND tap) writes the mono `.dex-radar__caption` "\<STAT\>: \<value\>[ vs \<compare\>]": the last axis read, never auto-cleared (a touch tap must persist; there is deliberately no pointerleave). **Rules:** static SVG only: no animation, no transitions, no hover paint (reduced-motion-safe by construction, §7); interaction is delegated with `data-*` attributes so the few listeners survive the innerHTML re-swaps; the square SVG STAGE (`.dex-radar__stage`) caps at 420px while the `.dex-radar` container spans the full `.dex-species__body` field like `.dex-meta` (issue #118: the field's compare control, result list, legend and caption ride the full width); every color is a token (no new hues, no rgba): the two accents (emerald main / gold compare) are reserved for interactive state |
| `.dex-match` `.dex-match__btns` `.dex-match__btn` `.dex-match__thesis` `.dex-match__tline` `.dex-match__panes` `.dex-match__pane` `.dex-match__head` `.dex-match__note` `.dex-match__groups` `.dex-match__group` `.dex-match__ghead` `.dex-match__glabel` `.dex-match__count` `.dex-match__list` `.dex-match__cell` `.dex-match__mult` `.dex-match__empty` | the pokedex's TYPE-MATCHUP READOUT (issue #179): the site's answer to "what does this Pokémon hit for, and what hits it for?", and the FIRST field of every ENTRY detail: a base entry or a functional form alike (issue #179 / PR 7 D4/D5: `speciesMatchHtml(entry)` reads the entry's OWN types, so a differently-typed form's readout is over the form's typing; `#dex-f-matchups`, emitted by `speciesMatchHtml()` in `js/pages/pokedex.js`); MARKUP, not a picture: no `<svg>`, no `role="img"`, no fill derived from a multiplier. Every value is read from the top-level `typeChart` through the page's two single-source gates (`activeTypeChart()` + `typeOptions()`: 18 EX standard types / 17 Vanilla, Mystery/Stellar stripped), so a live toggle re-renders it. **TWO rules, and each pane's note says which is which**: the asymmetry is the feature's whole teaching value: OFFENCE ("What it hits for") = BEST of its own types (a move carries ONE type, so the strongest own-type move decides, never the product: issue #150); DEFENCE ("What hits it") = PRODUCT over its DISTINCT own types (incoming damage genuinely multiplies, so a dual type reaches ×4 / ×0.25 / ×0, and a mono type is never squared: the product runs over distinct types, so a single-type read is exactly the plain chart column). Structure: `.dex-match` → `.dex-match__thesis` (two mono `.dex-match__tline` headline lines, "Super-effective against X of N types" / "Weak to Y of N types", both quoting the group they summarise) + `.dex-match__panes` (two columns, stacking to one at ≤820px) of `.dex-match__pane[role=group][aria-label]`: each an uppercase mono `.dex-match__head` + the `.dex-match__note` stating its rule + `.dex-match__groups` of `.dex-match__group`, ONE per NON-EMPTY bin in `MATCH_BINS` order (an empty bin renders no heading at all, so "No effect 0" never appears as a dead label): each group a `.dex-match__ghead` (`.dex-match__glabel` word + muted mono `.dex-match__count`) over a `.chip-row.dex-match__list` of `.dex-match__cell` = the shared `ROGUE.typeChip(type)` label chip + the mono `.dex-match__mult` (`×0`/`×0.25`/`×0.5`/`×1`/`×2`/`×4`, the data's value un reformatted). The wording is DIRECTION-CORRECT and must not be harmonised: the offence pane says `Resisted` (the target resists) where the defence pane says `Resists` (the subject resists), and likewise `Super-effective` vs `Weak`. **Encoding:** the NUMBER is the encoding and colour carries IDENTITY only: the sanctioned 18 `.chip--<type>` fills (§2), so there is no ramp, no per-cell bin class and no `--i0…--i3`; the component is static by construction, hence no `transition`/`animation`/`transform`/`box-shadow`/gradient and nothing for `prefers-reduced-motion` to gate (§7). The one interactive piece is the overview lens's `.dex-match__btns` of `button.chip.dex-match__btn[aria-pressed]` (one per `typeOptions()`, the region filter's `role="group"` toggle idiom: a fixed 18-item set needs buttons, not a combobox); the selected type rings in `--color-ink`, NOT emerald (emerald is the global `:focus-visible` ring, §8: selected and focused must stay distinguishable, and ink-on-bg is ≈14.57:1, far clear of WCAG 1.4.11's 3:1). The degenerate state (no usable chart, or an entry with no chart-known type) is a single muted `.dex-match__empty` line, never a pair of empty panes |

## 7. Motion

Budget (all already implemented: **reuse, don't invent**): page/header
entrance (480ms, once), hover color/border (120ms), card lift + toggle
(220ms, transform only under `no-preference`), run-path pulse (2.8s loop).
Every animation and animated/hover transform in the site lives inside
`@media (prefers-reduced-motion: no-preference)` (static layout
transforms — the run-path boss diamond's 45° rotation, centring
translations — are exempt: they do not move); the `reduce` kill switch
in `base.css` is final. If a page wants to animate, the pattern is: define
the `@keyframes` in `pages.css` under your `.page--<stem>` scope and apply
it only inside the `no-preference` block.

**3D (the shared 3D foundation, issue #79):** every 3D surface on the
site mounts through ONE disciplined foundation module (`js/three-scene.js`,
`window.ROGUE3D`) that owns all the WebGL: ONE shared `WebGLRenderer`:
hence ONE WebGL context: per page lifetime (reused across mounts,
deliberately kept across `dispose()`), the scene/camera PER MOUNT (their
objects disposed on unmount), scene colors ONLY from named `--color-*`
tokens read at mount via `getComputedStyle` (a missing/malformed token
aborts the mount), devicePixelRatio capped at 2, antialias off, unlit
`MeshBasicMaterial` scenes, and no per-frame allocations: the single rAF
loop advances a plain-number scene clock and calls the placement's
`pose(t)`, a pure function of scene time mutating pre-built objects. The
vendored three.js loads ONLY through the foundation's promise-memoized
`ROGUE3D.load()` deferred `<script>` injection (never in any shell's static
markup: §11); no WebGL context or a failed build → the placement mounts
no canvas and its static fallback layer stays (no layout shift, no console
error). **Motion rule:** the loop runs **only** when
`matchMedia('(prefers-reduced-motion: no-preference)')` matches, tracked
LIVE (a change listener flips the end state mid-session); under reduced
motion the scene renders exactly **one** static frame at `t=0` and no loop
starts (deterministic for the screenshot pipeline).

Placements (each supplies its own scene/pose to the foundation):
- **The Pokedex species detail**: the first placement live: the
  `.dex-viewer` box mounts a GBA-affine-style perspective sway of the
  in-game sprite (issue #111: the sprite plane swings toward/away from
  the viewer within a limited Y tilt, never a full 360° turntable, plus a
  gentle idle bob) on a plain `--color-bg` backdrop: no floor, no grid
  (the in-game Pokedex sprite floats on a plain background).
- **The home-hero run path**: the second placement live (issue #79):
  the hero's fixed-height `.hero-stage` box (§5.1) mounts the same §5.1
  path in 3D: unlit token-coloured boxes on a plain `--color-bg`
  backdrop (the hub `--color-emerald`, the route tiles and thin link
  boxes `--color-line`, the rest stop `--color-raised`, the fork as two
  lanes diverging in depth, the boss a `--color-gold` diamond): under a
  fixed downward-tilted perspective camera whose only per-frame change is
  a slow yaw drift of the whole path group (a pure function of scene time;
  reduced motion → exactly one static frame at `t=0`). The §5.1 binding
  pure-CSS path stays in the same box as the no-JS / no-WebGL fallback
  layer (markup unchanged), so mounting never shifts the layout.
No other 3D: the hub/safari diagrams are §9-tested layout surfaces where a
WebGL layer would risk the 360px contract: per issue #79's "use it only
where it is useful".

## 8. Accessibility

- **Focus:** one global `:focus-visible` style (2px emerald outline, 2px
  offset) from `base.css`. Never `outline: none` without a replacement.
- **Contrast:** WCAG AA minimum for all text (values in §2); dark
  `--color-bg` text on any badge fill.
- **Semantics:** header/nav/footer are single landmarks (static in the shells
  for no-JS, replaced in place by `nav.js` when JS runs);
  keep `<main class="page page--<stem">` as the only main landmark; tables
  keep `<th scope="col">` (from `ROGUE.table()`); the run path and any
  decorative motif is `aria-hidden="true"`.
- **Reduced motion:** see §7.

## 9. Responsive

Breakpoints (media queries can't read tokens: values live in
`tokens.css` header comment, kept in sync here):

| Width | Changes |
| --- | --- |
| ≤ 1024px | `.grid` naturally drops a column (auto-fill) |
| ≤ 820px | hero stats 2×2 (the header is already multi-row at every width: two rows at desktop widths, three where the release toggle wraps to its own row: §4, §5.4; the brand font drops to `--text-base` here); 44px min-height floor for the header's `.site-search-trigger` (44px wide too, issue #334), `.version-toggle__option`, `.release-toggle__option` and `.site-nav__link`, and for `.dex-pager__btn` / `.items-pager__btn` (ADR-0024, with the header padding/gaps tightened so row 1 still fits at 360px); the `.section-nav` strip is ONE scrolling line through this whole range; the Pokédex `.dex-filters` disclosure collapses the region chips (44px tall when expanded, issue #334; the scrolling `.section-nav` chips stay base-height — a 44px chip would leave 1px of the 350px sticky budget) and variant/sort/type selects behind a Filters button (search, summary, count and pager stay visible; the collapsed header + `.dex-browse` + overview strip must total ≤350px at 390×844) |
| ≤ 640px | the Safari entry-flow stacks (events, then a down arrow, then the pool block) |
| ≤ 560px | gutter 16px; brand 0.875rem (the 14px display-floor); compact header row (4px gaps, tighter toggle options, the search trigger at its ≤820px 44px width/height floor — no 28px shrink, ADR-0024) so brand + trigger + version toggle fit row 1 at 360px; the release toggle cannot fit there (~25px of headroom against a ~207px control), so it wraps to its own row and the header is three rows (§4, §5.4); h1 2rem; grid 1 column; the Pokédex browse section's top rhythm compacts so the first tile clears the fold at 360×640; the `.section-nav` strip stays one scrolling line (≤820px, above) |

**Rule: the site must not break at 360px** (nav scrolls, tables scroll via
`.table`'s overflow, run path fits at ~210px, the section strips stay one
line). Screenshot-verify at 360px in the task that touches the header, a
table, the hero, or a strip (the 360px header is now THREE rows: brand +
trigger + version toggle, the wrapped release toggle, the nav; §4, §5.4). The sections' anchor scroll-margins use the MEASURED `--section-nav-clear`
(`js/nav.js`: header + strip + 16px). The strips' sticky top is the MEASURED header
height (`--site-header-h`, `js/nav.js`): the pokedex strip's the measured
bar bottom (`--dex-scroll-clear`): never a hardcoded offset.

## 10. Do / Don't

**Do**
- Take every color from the `--color-*` tokens; every size from the
  spacing/type/radius/motion tokens.
- Use contract classes; scope page-specific rules under `.page--<stem>`.
- Cite facts in records (`source` field): the mono citation styling is
  part of the identity.
- Keep headings in the pixel face and body in the sans.

**Don't**
- Don't add font families, weights, or external font links (two families,
  fixed; the woff2 files live in `site/fonts/` with their OFL licenses).
- Don't introduce colors outside `tokens.css`: including hex in shadows,
  gradients, or `rgba()` literals. **No gradients anywhere**; fills are
  solid. One exception: the `body` tile-grid texture in `base.css` uses
  1px `linear-gradient` lines in the token `--color-grid` (the §1 pixel
  grid only).
- Don't inject SEO or metadata with JavaScript: Open Graph and other
  meta tags are static in the page shells only (meta tags only, no
  JS-injected SEO).
- Don't restyle `.badge*`, the version toggle, the release toggle, or
  `.site-*` header/footer classes from a page task.
- Don't add margins between `.section__head` children or `.section`
  padding-block overrides that fight the rhythm (override only inside your
  `.page--<stem>` scope, and only where a layout truly needs it).
- Don't copy any asset, sprite, or image from `references/` (license).
  CSS/SVG/typography only; SVG must be inline, token-colored. One scoped
  exception: the pre-converted species sprites in `site/assets/pokemon/`:
  each species' in-game front art (its 4bpp
  `graphics/pokemon/<species>/front.png`, or the first frame of the animated
  front where the branch ships no still front) composited with its
  ≤16-colour JASC `normal.pal`, rendered 2× (128×128) by the dev-only
  `scripts/extract/sprites.mjs` from the vendored game repo at the pinned
  `scripts/verify/baseline.json` baseline: ship as plain RGBA PNGs, are
  generated + committed at dev time (the build and tests never read
  `references/`), and are the **only** `references/` assets on the site;
  everything else remains banned. The Pokedex page carries a provenance
  note and the site footer's non-affiliation disclaimer applies.
- Don't number sections with "01 / 02 / 03" markers: numbering is only
  for true sequences (e.g. the 14-boss ladder, Legends Cave steps).

## 11. Extending the system

1. **New component** → style it in `components.css` (generic, reusable) and
   document it in §6 **in the same task**.
2. **Page-specific layout** → `pages.css`, under your `.page--<stem>`
   block only. The Versions page's documented releases selector (issue
   #211, round 2) follows this convention: its `.releases-*` scaffolds
   and the `#releases` scroll-margin live under `.page--versions`, and
   the index hero's `.hero__release` rule lives under `.page--index`
   (§5.1, §6).
3. **New color/hue** → named token in `tokens.css` + row in §2, same task.
4. **New motion** → follow §7 (no-preference gate, pages.css scope).
5. After changing any of the above, re-run `npm run build` + `npm test` and
   screenshot the affected page at 1280px and 360px.

**Vendored three.js (issue #79):** `site/vendor/three.min.js`: three.js
0.159.0, the last release to ship a UMD `build/three.min.js` (the site
loads it as a classic script; no modules, no build step) with the
unmodified MIT license beside it (`site/vendor/three/LICENSE`): is the
third self-hosted asset family after `site/fonts/` (issue #49) and
`site/assets/pokemon/` (issue #78): fetched from upstream at pin time,
committed at dev time, zero npm dependencies. It loads on the two pages that host 3D: the
Pokedex page (**only** when a species detail first opens) and the
home page (after the hero's first paint): a deferred `<script>`
injection from `js/three-scene.js`'s `ROGUE3D.load()` (the ONE place the
vendored script is ever loaded: each page script calls it through
`window.ROGUE3D`), **never** in any shell's static markup:
and its motion follows the §7 rule above.
