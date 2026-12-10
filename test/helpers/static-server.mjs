/**
 * Shared zero-dependency static file server for the test suite (node:http,
 * no DOM, no deps).
 *
 * Serves the files under `dir` on whatever port the caller listens on:
 * - maps the request path onto files under `dir` (path traversal → 403)
 * - resolves a request the way GitHub Pages does (issue #175, measured
 *   against production): an extension-less path naming a real
 *   `<path>.html` serves that file 200 with NO redirect (`/gameplay` is
 *   `/gameplay.html`), and a directory holding an `index.html` serves it
 * - content types for .html/.js/.css/.json, octet-stream otherwise
 * - 404 for anything missing — deliberately NO 404.html body fallback: the
 *   suite reaches the 404 page by navigating to it directly
 *   (test/ui/screenshot.mjs, test/ui/smoke.test.mjs), and
 *   test/e2e.test.mjs pins that an unpublished path 404s
 * The caller owns the server lifecycle (listen/close).
 */
import http from 'node:http';
import { readFile } from 'node:fs';
import path from 'node:path';

/**
 * sibling-prefix-safe containment: `/…/dist2/x` must not pass for
 * `dir = /…/dist`, while `dir` itself does.
 */
function isInside(dir, candidate) {
  return candidate === dir || candidate.startsWith(dir + path.sep);
}

export function createStaticServer(dir) {
  return http.createServer((req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }
    const filePath = path.normalize(path.join(dir, urlPath));
    if (!isInside(dir, filePath)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    // The files one request path may resolve to, in order: the exact path,
    // then the two Pages rules — extension resolution (only for an
    // extension-less path) and the directory index. Each candidate is
    // containment-checked, so the sibling-prefix rule above holds for both.
    const candidates = [filePath];
    if (path.extname(urlPath) === '') candidates.push(`${filePath}.html`);
    candidates.push(path.join(filePath, 'index.html'));
    const serve = candidates.filter((candidate) => isInside(dir, candidate));

    const readNext = (index) => {
      readFile(serve[index], (err, buf) => {
        if (err) {
          // a miss is a bare 404 — no 404.html fallback, no redirect
          if (index + 1 < serve.length) return readNext(index + 1);
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        // the type comes from the file actually served, so a clean URL
        // (`/gameplay`) is served as text/html like its `.html` twin
        const type =
          {
            '.html': 'text/html; charset=utf-8',
            '.js': 'text/javascript; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.json': 'application/json; charset=utf-8',
          }[path.extname(serve[index])] || 'application/octet-stream';
        res.writeHead(200, { 'content-type': type });
        res.end(buf);
      });
    };
    readNext(0);
  });
}
