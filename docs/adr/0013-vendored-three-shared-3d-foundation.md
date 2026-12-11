# ADR-0013: Vendor the last usable three.js release and share one 3D foundation across the site

> The site ships three.js 0.159.0 — the last release with a UMD build — vendored byte-identical,
> and every 3D surface mounts through a single shared foundation module that owns all the WebGL
> discipline.

- **Status:** Accepted
- **Date range:** 2026-11-10 → 2026-11-17
- **Category:** ux / 3D
- **Sources:**
  - git `cbbaec5` (2026-11-10, issue #78) — vendoring `three.min.js` with license + provenance header.
  - git `0b5c423` (2026-11-10) — deferred lazy injection on first species selection; static-`<img>`
    fallback; single rAF loop gated by `prefers-reduced-motion`.
  - git `b2b6ff1` (2026-11-17, issue #79) — rebuild as the shared `three-scene.js` foundation;
    `three-viewer.js` deleted.
  - git `9be6bc0` (2026-11-17, PR #121 merged `0d52ffb`) — home-hero run path as the second
    placement; deterministic screenshot grid.
  - Session digest `2026-11-08T22:56:17Z…` [02:46] — "three.js removed the UMD build in r160 …
    pin 0.159.0 … for a zero-build static site, UMD is the practical choice"; [02:51] (669 KB,
    byte-identical to upstream); [03:03] (lazy-load on species open; SwiftShader WebGL in CI).
  - Session digest `2026-11-16T07:02:56Z…` [07:12, 17:43, 19:22, 00:42] — the owner's scope
    correction and reopening of #79; the `ROGUE3D` dispatch contract; review cycle 1.
  - `site/css/DESIGN.md` §7 (3D contract) and §11 (third self-hosted asset family).
- **Related:** Assumes ADR-0001 (zero external requests; vendored, byte-identical assets with
  provenance) and ADR-0006 (deterministic screenshot grid; reduced-motion settle). ADR-0005 is
  assumed — the §7 motion contract and the token-only rule live in DESIGN.md, and the
  `design-refs` guard validates this ADR's section references.

## Context

three.js dropped its UMD build at r160, so "the newest release" and "the release that still works
without a build step" stopped being the same file. The site is zero-dependency and zero-build:
scripts are hand-written, attach to `window.ROGUE`, and are loaded as plain `<script>` tags. There
is no bundler, no `type="module"` support on the site's ES5-ish conventions, and no npm — so an
ES-module three.js (importmap or relative imports) would add machinery the rest of the site does
not have.

Meanwhile the repo's first 3D surface was a page-local Pokedex viewer (`three-viewer.js`). The
owner reopened issue #79 and rejected it outright — "the previous implementation was very bad and
didn't meet the requirements at all. Discard it" — and, on re-scout, corrected the scope: "3D
implementation scope is site-wide, not just the Pokedex … we want 3D to be more prevalent." Two
constraints collide: WebGL must be reachable across the site, but the screenshot suite must stay
deterministic, the page shells must stay no-JS-readable, and the layout must hold the 360px
contract. Each of the two placements (Pokedex sprite turntable, home-hero run path) would
otherwise have needed to re-derive the same WebGL discipline — one context, one load path,
token-only colours, a reduced-motion kill switch, a DPR cap, and a failure path that leaves the
static fallback visible. A third-party CDN host is barred by the zero-external-request rule
(ADR-0001) — and a CDN request had already caused real CI flakes during the 2026-10-30 security
audit (`net::ERR_NETWORK_CHANGED`).

## Decision

- **Vendor 0.159.0, the last release shipping `build/three.min.js`.** The file is byte-identical
  to upstream, ships with its unmodified MIT license, and carries a provenance header recording
  version / URL / date / deliberate pin. It is self-hosted in `site/vendor/`; no CDN host is
  referenced anywhere, and this is e2e-enforced.
- **Load it in exactly one place.** `ROGUE3D.load()` injects a deferred `<script>`, promise-
  memoized, on first need. The vendored script never appears in any page shell's markup — the
  shells remain static and no-JS-readable.
- **One shared foundation owns all the WebGL.** Every 3D surface on the site mounts through
  `site/js/three-scene.js` (`window.ROGUE3D`). No placement may own its own renderer, its own load
  path, or its own motion gate. A placement supplies a `build(THREE, scene, camera, colors)`
  callback (optionally with a `pose(t)`); the foundation owns:
  - ONE shared `WebGLRenderer` / WebGL context per page lifetime, deliberately kept across
    `dispose()`;
  - scene colours ONLY from named `--color-*` tokens read at mount — a missing or malformed token
    aborts the mount;
  - DPR capped at 2, antialias off, no per-frame allocations;
  - ONE rAF loop that runs only while `prefers-reduced-motion: no-preference` matches, tracked
    LIVE (a change listener flips state mid-session), so reduced motion renders exactly one static
    frame at `t=0`.
- **Fail silent, fall back cleanly.** Any failure path — no WebGL context, or a `build()` that
  throws — mounts no canvas and leaves the static `<img>` fallback in place: zero layout shift, no
  console error.
- **Placement is capped.** "No other 3D" is written into DESIGN.md §7: the hub/safari diagrams are
  layout surfaces where a WebGL layer would risk the 360px contract. The Pokedex sprite scene and
  the home-hero run path are the two placements; a future feature must argue against the cap
  explicitly.

## Alternatives considered

- **CDN three.js** — barred by the zero-external-request rule (ADR-0001); a third-party host had
  already produced CI flakes.
- **ES-module three.js** — weighed and rejected in the session digest: importmap / `type=module`
  complexity is foreign to a no-build, ES5-ish site.
- **Per-page viewers** (the previous state, `three-viewer.js`) — rejected by the owner's reopening
  of #79 as "very bad … discard it"; also violated the single-contract goal.
- **CSS pseudo-3D instead of WebGL** — not recorded as a discussion; the owner asked for three.js.
- **Expanding 3D to every page** ("more prevalent") — explicitly capped in DESIGN.md §7 per
  issue #79's own "use it only where it is useful".
- **Always-on animation** — would break screenshot determinism (ADR-0006's grid contract); the
  reduced-motion kill switch is the recorded mitigation.

## Consequences

- **Positive:** The zero-external-request promise and the deterministic-screenshot promise survive
  a 3D feature.
- **Positive:** The WebGL contract is written once; a broken or tokenless scene degrades to the
  static fallback rather than breaking layout or spamming the console.
- **Positive:** "No other 3D" is a documented ceiling — a future feature has to argue against it,
  not quietly ignore it.
- **Trade-offs:** A 669 KB vendored file is committed to the repo; the file's first load fires a
  three.js deprecation `console.warn` (noted and accepted in the digest). Future upgrades must
  repeat the "last usable release" analysis and re-prove byte-identity.
- **Trade-offs:** One module now carries every WebGL concern for the site, and each placement must
  respect `pose(t)` purity and token-only colours — an easy way to leak a hue or a per-frame
  allocation into a scene. Review of the foundation caught an unguarded `renderer.render()` in
  `tick()` and a `load()` that resolved true when `window.THREE` was undefined.

## Where it lives today

- `site/vendor/three.min.js` + `site/vendor/three/LICENSE` (provenance header inside).
- `site/js/three-scene.js` — `ROGUE3D.load` / `ROGUE3D.mount`; the full contract lives in the
  module's header.
- `site/js/pages/pokedex.js` and `site/js/pages/home.js` — the two `build` callbacks.
- `site/css/DESIGN.md` §7 (the 3D contract), §11 (self-hosted asset families).
- `test/e2e.test.mjs` — vendor guard: ships in `dist/`, no CDN host referenced, no page shell
  statically references the vendored script.
- `test/ui/pokedex-viewer.test.mjs`, `test/ui/screenshot.mjs` — deterministic capture under
  reduced motion.

## Caveats

None flagged in the session evidence for this ADR. All rules above trace to recorded digest
timestamps,
commit messages, DESIGN.md, or the module header; the "not recorded" alternatives (CSS pseudo-3D)
are marked as absent evidence rather than rejections the repo made.
