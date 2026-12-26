# Security

This repository publishes a static, zero-dependency documentation site
for the Pokémon Emerald Rogue fan game. There is no server, no
authentication, no cookies, no analytics and no user accounts: the
site is plain HTML, CSS and JavaScript served from GitHub Pages, and
the only runtime data is the committed `data/*.json` files.

## Reporting a vulnerability

Please report security issues privately through GitHub's
[private vulnerability reporting](https://github.com/forzabarca88/emerald-rogue-docs/security/advisories/new)
for this repository. Do not open a public issue for a suspected
vulnerability. Please include enough detail to reproduce the problem
(the page or script, the input that triggers it, and the observed
effect), and we will look into it and respond there.

## Audit approach

Security reviews of this codebase are performed by static review of
the shipped site JavaScript, the build and dev scripts, the GitHub
Actions workflow and the repository configuration, with findings
recorded locally and tracked through remediation batches. The site's
own defences are deliberately simple: every data-derived string
rendered by a page script goes through an HTML escaper, data file
shapes are validated at build time, and the workflow runs with
read-only permissions by default.

This project was primarily implemented with generative AI. Please review all code/content accordingly before use.
