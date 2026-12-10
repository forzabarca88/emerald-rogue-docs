# `test/fixtures/pr7-base-detail/` — the PR 7 byte-identity baseline

**Frozen snapshots.** Five captures of `#dex-species`' `outerHTML` — one
`<article>` per file — taken from the tree **before** PR 7 (issue #179, forms
as first-class entries) landed, at a 1280×800 viewport. `sidecar.json` records
which deep link and which build each file came from, the byte count and the
settle protocol.

## What consumes them

`test/ui/pokedex-form-detail.test.mjs`, test **(1b)** — the PR's strongest
guard. It re-renders each of these five base deep links and proves the
change is **confined**: every byte of the article outside the `.dex-nav` and
`.dex-evo` subtrees must equal the capture, and inside those two subtrees
every delta must be exactly the D6 (prev/next now walks entries) or D7
(form-named evolution cells link the form) change, each attributed against
`data/pokedex.json`. Anything else — a stat read, a head chip, a sprite, a
radar vertex, a bar width, a reordered entry — lands in a run compared whole
and fails.

The fixtures are the **default** `BASELINE_DIR`. A missing or unusable
baseline in this directory is a **hard failure**, not a skip, so the guard can
never silently degrade into a no-op on a clean checkout or in CI. Point
`PR7_BASELINE_DIR` at another directory to run the same comparison against a
different set of captures (that override may skip with a message).

## Why there is no generator script here, on purpose

**Do not go looking for one — these files cannot be regenerated.** The
capture is only meaningful against a tree at or before the PR 7 baseline: the
pre-change code no longer exists in this repo, and a capture taken now would
compare the change against itself and prove nothing. That is exactly why the
snapshots are committed rather than produced on demand.

The protocol they were captured under is recorded in `sidecar.json`'s `settle`
field and repeated in the test's `settleDetail()` helper, so a maintainer who
ever needs a fresh baseline (e.g. after an intentional, reviewed change to a
base detail) can re-capture against the old tree and replace these files in
one step:

1. check out a tree at or before the PR 7 baseline;
2. serve `dist/` and open `pokedex.html#rec-pokedex-<recordId>` at 1280×800
   for each capture in `sidecar.json`;
3. wait for `#dex-species article.dex-species`, then for its `outerHTML` to be
   **byte-stable across four consecutive polls 300 ms apart and ≥2 s after the
   article first appeared** (`mountViewer()` appends a `<canvas>`
   asynchronously, so a raw capture can be timing-dependent), then re-read once
   and assert it still matches;
4. write each `outerHTML` to `<name>.dex-species.html` here and update
   `sidecar.json`.

## Provenance of the committed copy

The five `.dex-species.html` files are byte-for-byte the captured files
(checked with `sha256sum` when they were copied in; re-check with
`sha256sum test/fixtures/pr7-base-detail/*.dex-species.html`). `sidecar.json` is the captured
sidecar with one change: each capture's `file` is a **basename relative to
this directory** instead of an absolute path on the machine that took the
capture, so the fixture is portable and the test never depends on a scratch
path. `note` records the same fact.

Cost, measured with `du -sb`: this directory is **195,488 bytes** against
`data/`'s **7,283,512 bytes** — 2.7% of the repo's data, for the one claim the
whole PR rests on.