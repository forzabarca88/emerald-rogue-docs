# Contributing

Welcome, and thank you for helping make the Emerald Rogue docs better. The short version: every change lands the same way, through a branch, a pull request and green CI. The detail lives in the project docs linked below, so this file stays a friendly front door.

## Start here

- `AGENTS.md` — the rules that apply every time: core principles, writing style, and how to run commands safely.
- `project-maintenance.md` — the game-repo notes, citation rules and the landing loop in full.
- `project-structure.md` — a one-line description of every file, kept up to date in the same change as the file it describes.

If you are an agent working in this repo, `AGENTS.md` comes first.

## The landing loop

Nothing reaches `main` directly. Every change follows this loop:

1. Create a non-default branch from `main`.
2. Make the change, and update the matching one-line entry in `project-structure.md`.
3. Push the branch and open a pull request into `main`.
4. Wait for the Actions workflow to finish, and fix anything red before merging.
5. Merge with a merge commit.
6. Delete the merged branch, then fast-forward local `main` from `origin/main`.

`node scripts/github-workflow.mjs` automates this loop; see `project-maintenance.md` for its commands. The manual sequence is the fallback the script encodes.

## Ground rules

- Keep changes focused, and test the end result, not the implementation details.
- Game facts come from the cited game source at the recorded baseline in `scripts/verify/baseline.json`, never from memory of the wider franchise. Run `npm run verify:citations` after touching `data/*.json`.
- Keep `AGENTS.md` and the linked docs minimal and current.

This project was primarily implemented with generative AI. Please review all code/content accordingly before use.
