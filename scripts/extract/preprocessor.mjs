// Shared miniature C preprocessor for the zero-dep extractors.
//
// Moved out of pokedex.mjs so sprites.mjs can run the SAME
// expression semantics (define/enum resolution, #if guards) when it
// parses the raw EVOLUTION tuples for the evolution-reference
// roster. No behaviour change: the class body, tokenizeExpression
// and collectEnums are byte-identical to the originals.

import path from "node:path";

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

// Command-line build defines (Makefile CPPFLAGS for the default
// release build), applied before any header is read.
export const seedDefines = (seeds) => {
  const map = new Map();
  for (const [name, value] of seeds) map.set(name, { params: null, body: String(value) });
  return map;
};

/**
 * Generic constant resolution shared by the extractors: enums first, then
 * object-like macros (the game expresses most constant tables as #defines).
 */
export function resolveConst(pp, name, where) {
  if (pp.enums.has(name)) return pp.enums.get(name);
  const def = pp.defines.get(name);
  if (!def) fail(`${where}: unresolved constant ${name}`);
  if (def.params) fail(`${where}: ${name} is a function-like macro`);
  if (def.body.includes('{') || def.body.includes(';')) fail(`${where}: ${name} has a non-constant body`);
  return pp.evalDefine(name, where);
}

// ---------------------------------------------------------------------------
// Miniature C preprocessor
// ---------------------------------------------------------------------------
//
// Handles: line continuations, // and /* */ comments (string-literal aware),
// #if / #ifdef / #ifndef / #elif / #else / #endif with integer-expression
// evaluation, #define (object-like values evaluated; function-like bodies kept
// verbatim for inlining), #undef, #error, #warning, and #include "..."
// resolved against the configured roots plus the including file's directory.
// Every other directive is rejected — each file this extractor touches uses
// only the above.
//
// A Preprocessor owns one shared `defines` map and one shared `enums` map.
// `process` returns the active source text (directives removed, includes
// inlined); files are re-walked whenever a #define/#undef has changed the
// macro state since their last expansion (see the outputCache handling).

export class Preprocessor {
  constructor({ provider, defines, enums, includeRoots, label }) {
    this.provider = provider;
    this.defines = defines; // Map name -> { params, body } (params null for object-like)
    this.enums = enums; // Map name -> int
    this.includeRoots = includeRoots;
    this.label = label;
    // Bumped on every #define/#undef: cached expansions are only reusable
    // while the macro state that produced them is still current.
    this.defineGeneration = 0;
    this.defCache = new Map(); // name -> int
    this.defInProgress = new Set();
    // file -> { text, generation, guarded }: a guarded file's first expansion
    // is the one callers want (a re-walk would be swallowed by its own
    // #ifndef guard); an unguarded file is cached only while the macro
    // state is unchanged.
    this.outputCache = new Map();
  }

  /** Lazily evaluate an object-like macro body (cycle-safe). */
  evalDefine(name, where) {
    if (this.defCache.has(name)) return this.defCache.get(name);
    const def = this.defines.get(name);
    if (!def || def.params) fail(`${where}: ${name} is not an object-like macro`);
    if (this.defInProgress.has(name)) fail(`${where}: macro cycle involving ${name}`);
    this.defInProgress.add(name);
    let value;
    try {
      value = def.body.trim() === '' ? 1 : this.evalExpr(def.body, `${where} (via ${name})`);
    } finally {
      this.defInProgress.delete(name);
    }
    this.defCache.set(name, value);
    return value;
  }

  /** Evaluate an integer expression; unknown identifiers fail loudly. */
  evalExpr(expr, where, opts = {}) {
    // In a #if condition the C preprocessor replaces identifiers left
    // undefined by macro expansion with 0; data expressions keep failing.
    const unresolvedZero = opts.unresolvedZero === true;
    const toks = tokenizeExpression(expr);
    let pos = 0;
    const peek = () => toks[pos];
    const next = () => toks[pos++];
    const accept = (v) => (peek() && peek().v === v ? (next(), true) : false);

    let pPrimary, pMul, pAdd, pShift, pRel, pEq, pBitAnd, pBitXor, pBitOr, pLogicAnd, pLogicOr, pTernary;
    pTernary = () => {
      const cond = pLogicOr();
      if (accept('?')) {
        const t = pTernary();
        if (!accept(':')) throw new Error(`missing ":" in ternary in ${where}`);
        const f = pTernary();
        return cond ? t : f;
      }
      return cond;
    };
    pLogicOr = () => {
      let l = pLogicAnd();
      let used = false;
      // no JS short-circuit: the right side must always be consumed
      while (peek() && peek().t === 'op' && peek().v === '||') { next(); const r = pLogicAnd(); l = l ? 1 : r; used = true; }
      return used ? (l ? 1 : 0) : l; // C: || yields 0/1; a bare operand keeps its value
    };
    pLogicAnd = () => {
      let l = pBitOr();
      let used = false;
      while (peek() && peek().t === 'op' && peek().v === '&&') { next(); const r = pBitOr(); l = l ? r : 0; used = true; }
      return used ? (l ? 1 : 0) : l;
    };
    pBitOr = () => {
      let l = pBitXor();
      while (peek() && peek().t === 'op' && peek().v === '|') { next(); l = l | pBitXor(); }
      return l;
    };
    pBitXor = () => {
      let l = pBitAnd();
      while (peek() && peek().t === 'op' && peek().v === '^') { next(); l = l ^ pBitAnd(); }
      return l;
    };
    pBitAnd = () => {
      let l = pEq();
      while (peek() && peek().t === 'op' && peek().v === '&') { next(); l = l & pEq(); }
      return l;
    };
    pEq = () => {
      let l = pRel();
      for (;;) {
        const tk = peek();
        if (tk && tk.t === 'op' && (tk.v === '==' || tk.v === '!=')) {
          next();
          const r = pRel();
          l = tk.v === '==' ? (l === r ? 1 : 0) : (l !== r ? 1 : 0);
        } else break;
      }
      return l;
    };
    pRel = () => {
      let l = pShift();
      for (;;) {
        const tk = peek();
        if (tk && tk.t === 'op' && ['<', '>', '<=', '>='].includes(tk.v)) {
          next();
          const r = pShift();
          l = tk.v === '<' ? (l < r ? 1 : 0) : tk.v === '>' ? (l > r ? 1 : 0) : tk.v === '<=' ? (l <= r ? 1 : 0) : (l >= r ? 1 : 0);
        } else break;
      }
      return l;
    };
    pShift = () => {
      let l = pAdd();
      for (;;) {
        const tk = peek();
        if (tk && tk.t === 'op' && (tk.v === '<<' || tk.v === '>>')) {
          next();
          const r = pAdd();
          l = tk.v === '<<' ? l << r : l >> r;
        } else break;
      }
      return l;
    };
    pAdd = () => {
      let l = pMul();
      for (;;) {
        const tk = peek();
        if (tk && tk.t === 'op' && (tk.v === '+' || tk.v === '-')) {
          next();
          const r = pMul();
          l = tk.v === '+' ? l + r : l - r;
        } else break;
      }
      return l;
    };
    pMul = () => {
      let l = pPrimary();
      for (;;) {
        const tk = peek();
        if (tk && tk.t === 'op' && (tk.v === '*' || tk.v === '/' || tk.v === '%')) {
          next();
          const r = pPrimary();
          if ((tk.v === '/' || tk.v === '%') && r === 0) {
            throw new Error(`division by zero in ${where}`);
          }
          l = tk.v === '*' ? l * r : tk.v === '/' ? Math.trunc(l / r) : l % r;
        } else break;
      }
      return l;
    };
    pPrimary = () => {
      const tk = next();
      if (!tk) throw new Error(`unexpected end of expression in ${where}`);
      if (tk.t === 'num') return tk.v;
      if (tk.t === 'op') {
        if (tk.v === '!') return pPrimary() ? 0 : 1;
        if (tk.v === '-') return -pPrimary();
        if (tk.v === '+') return pPrimary();
        if (tk.v === '(') {
          const v = pTernary();
          if (!accept(')')) throw new Error(`missing ")" in ${where}`);
          return v;
        }
      }
      if (tk.t === 'id') {
        if (tk.v === 'TRUE') return 1;
        if (tk.v === 'FALSE') return 0;
        if (tk.v === 'defined') {
          // C allows both `defined(X)` and the unparenthesised `defined X`.
          if (accept('(')) {
            const id = next();
            if (!id || id.t !== 'id') throw new Error(`bad defined() argument in ${where}`);
            if (!accept(')')) throw new Error(`missing ) after defined() in ${where}`);
            return this.defines.has(id.v) || this.enums.has(id.v) ? 1 : 0;
          }
          const id = next();
          if (!id || id.t !== 'id') throw new Error(`bad defined argument in ${where}`);
          return this.defines.has(id.v) || this.enums.has(id.v) ? 1 : 0;
        }
        if (tk.v === 'min' || tk.v === 'max') {
          const a = pTernary();
          if (accept(',')) {
            const b = pTernary();
            return tk.v === 'min' ? Math.min(a, b) : Math.max(a, b);
          }
          return a;
        }
        const def = this.defines.get(tk.v);
        if (def) {
          if (def.params) throw new Error(`function-like macro ${tk.v} used as object-like in ${where}`);
          if (def.body.includes('{') || def.body.includes(';')) fail(`${where}: macro ${tk.v} has a non-constant body and cannot appear in an expression`);
          return this.evalDefine(tk.v, where);
        }
        if (this.enums.has(tk.v)) return this.enums.get(tk.v);
        if (unresolvedZero) return 0;
        throw new Error(`unresolved identifier ${tk.v} in ${where}`);
      }
      throw new Error(`unexpected token ${JSON.stringify(tk)} in ${where}`);
    };

    const result = pTernary();
    if (pos !== toks.length) throw new Error(`leftover tokens ${JSON.stringify(toks.slice(pos))} in ${where}`);
    return result;
  }

  /**
   * A resolved include candidate stays inside the virtual repo root:
   * `path.posix.join` normalises `..` segments, so an escape shows up
   * as a leading `../` (or a bare `..`) and must never reach the
   * provider's `has`/`fetch`.
   */
  /**
   * True when the file's first directives are `#ifndef NAME` / `#define NAME`
   * and its last directive is `#endif` — an include guard. Such a file's
   * second walk is swallowed by the guard itself, so its first expansion is
   * the only one callers can use.
   */
  static isIncludeGuarded(lines) {
    const directives = lines
      .map((line) => line.trim())
      .filter((line) => line.startsWith('#'))
      .map((line) => line.replace(/^#\s*/, ''))
      .map((line) => line.replace(/\s*\/\/.*$/, '').trimEnd());
    if (directives.length < 3) return false;
    const guard = /^ifndef\s+([A-Za-z_][A-Za-z0-9_]*)$/.exec(directives[0]);
    if (!guard) return false;
    return directives[1] === `define ${guard[1]}` && directives[directives.length - 1] === 'endif';
  }

  static isInsideVirtualRoot(candidate) {
    const normalized = path.posix.normalize(candidate);
    return normalized !== '..' && !normalized.startsWith('../') && !path.posix.isAbsolute(normalized);
  }

  /**
   * Preprocess one file (recursing into includes) and return the active
   * source text. A cached expansion is reused only while the macro state
   * that produced it is still current (or the file is include-guarded, whose
   * first expansion is the meaningful one); after any #define/#undef the
   * file is re-walked so a header re-included under changed defines
   * expands as the compiler would see it.
   */
  process(file, mode = 'output', depth = 0) {
    if (mode !== 'output') fail(`${this.label}: unsupported preprocessor mode ${JSON.stringify(mode)}`);
    if (depth > 64) fail(`${this.label}: include depth exceeded at ${file}`);
    if (!Preprocessor.isInsideVirtualRoot(file)) {
      fail(`${this.label}: refusing to process ${file} outside the repo root`);
    }
    const cached = this.outputCache.get(file);
    if (cached && (cached.guarded || cached.generation === this.defineGeneration)) return cached.text;
    const generationAtEntry = this.defineGeneration;

    const text = this.provider.fetch(file);
    // join line continuations
    const rawLines = text.split('\n');
    const lines = [];
    for (let i = 0; i < rawLines.length; i++) {
      let line = rawLines[i];
      while (line.trimEnd().endsWith('\\') && i + 1 < rawLines.length) {
        i++;
        line = line.trimEnd().slice(0, -1) + ' ' + rawLines[i];
      }
      lines.push(line);
    }

    const guarded = Preprocessor.isIncludeGuarded(lines);
    const out = [];
    const stack = [];
    const condActive = () => stack.every((f) => f.active);

    let blockComment = false;
    for (const rawLine of lines) {
      let line = '';
      let inString = false;
      for (let i = 0; i < rawLine.length; i++) {
        const ch = rawLine[i];
        // Block comments win over string state: a quote inside /* ... */
        // is comment text, not the start of a string literal.
        if (blockComment) {
          if (ch === '*' && rawLine[i + 1] === '/') { blockComment = false; i++; }
          continue;
        }
        if (inString) {
          line += ch;
          if (ch === '\\' && i + 1 < rawLine.length) { line += rawLine[++i]; continue; }
          if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') { inString = true; line += ch; continue; }
        if (ch === '/' && rawLine[i + 1] === '/') break;
        if (ch === '/' && rawLine[i + 1] === '*') { blockComment = true; i++; continue; }
        line += ch;
      }
      const trimmed = line.trim();
      if (!trimmed.startsWith('#')) {
        if (condActive()) out.push(line);
        continue;
      }
      const dm = /^\s*#\s*(if|ifdef|ifndef|elif|else|endif|define|undef|include|error|warning)\b\s*(.*)$/.exec(trimmed);
      if (!dm) fail(`${this.label}: unrecognized directive in ${file}: ${trimmed.slice(0, 60)}`);
      const [, kind, rest] = dm;
      const flow = ['if', 'ifdef', 'ifndef', 'elif', 'else', 'endif'].includes(kind);
      if (!flow && !condActive()) continue; // inactive non-flow directive: ignored

      if (['if', 'ifdef', 'ifndef', 'elif', 'else'].includes(kind)) {
        const top = stack[stack.length - 1];
        if (kind === 'if' || kind === 'ifdef' || kind === 'ifndef') {
          let value;
          if (kind === 'ifdef') value = (this.defines.has(rest.trim()) || this.enums.has(rest.trim())) ? 1 : 0;
          else if (kind === 'ifndef') value = (this.defines.has(rest.trim()) || this.enums.has(rest.trim())) ? 0 : 1;
          else value = this.evalExpr(rest, `${file} #${kind} ${rest.trim()}`, { unresolvedZero: true }) ? 1 : 0;
          stack.push({ active: Boolean(value), taken: Boolean(value), hasElse: false });
        } else if (!top) {
          fail(`${this.label}: #${kind} without #if in ${file}`);
        } else if (kind === 'else') {
          if (top.hasElse) fail(`${this.label}: duplicate #else in ${file}`);
          top.hasElse = true;
          top.active = !top.taken;
        } else {
          // #elif
          if (!top.taken && !top.hasElse) {
            const value = this.evalExpr(rest, `${file} #elif ${rest.trim()}`, { unresolvedZero: true }) ? 1 : 0;
            top.taken = Boolean(value);
            top.active = Boolean(value);
          } else {
            top.active = false;
          }
        }
        continue;
      }
      if (kind === 'endif') {
        if (!stack.length) fail(`${this.label}: #endif without #if in ${file}`);
        stack.pop();
        continue;
      }
      if (kind === 'define') {
        const md = /^([A-Za-z_][A-Za-z0-9_]*)(\(([^)]*)\))?\s*(.*)$/.exec(rest);
        if (!md) fail(`${this.label}: bad #define in ${file}: ${rest.slice(0, 60)}`);
        const [, name, , paramList, body] = md;
        // The new binding invalidates every cached macro value (a cached
        // value may transitively depend on this macro) and every cached
        // expansion produced under the old state.
        this.defCache.clear();
        this.defineGeneration += 1;
        if (paramList !== undefined) {
          const params = paramList.split(',').map((p) => p.trim()).filter(Boolean);
          this.defines.set(name, { params, body: body.trim() });
        } else {
          // Object-like: keep the body and evaluate lazily on first use in an
          // expression (type aliases like `#define RAND_TYPE u32` are never
          // evaluated and cost nothing). Bodies that are struct fragments
          // (the X_MISC_INFO blocks, OLD_UNOWN_BASE_STATS) are marked raw so
          // inlineMacros pastes them in verbatim.
          const bodyTrim = body.trim();
          // A raw (paste-in) body is either a struct fragment (carries a
          // designated-initializer field, `.field =`) or a braced list (the
          // X_FAMILY_TYPES macros). Constant expression bodies are neither.
          const isRaw = bodyTrim.includes('{') || /(^|[^A-Za-z0-9_.])\.[A-Za-z_]\w*\s*=/.test(bodyTrim);
          this.defines.set(name, { params: null, body: bodyTrim, raw: isRaw });
        }
        continue;
      }
      if (kind === 'undef') {
        this.defines.delete(rest.trim());
        this.defCache.clear();
        this.defineGeneration += 1;
        continue;
      }
      if (kind === 'include') {
        if (rest.startsWith('<') && rest.endsWith('>')) {
          // System headers (<string.h> & co): compiler-provided, never game
          // code — nothing the species data needs comes from them.
          if (condActive()) out.push('');
          continue;
        }
        const im = /^"([^"]+)"$/.exec(rest);
        if (!im) fail(`${this.label}: unsupported #include form in ${file}: ${rest}`);
        const target = im[1];
        const candidates = [
          ...this.includeRoots.map((root) => path.posix.join(root, target)),
          path.posix.normalize(path.posix.join(path.posix.dirname(file), target)),
        ];
        const resolved = candidates.filter((c) => Preprocessor.isInsideVirtualRoot(c)).find((c) => this.provider.has(c));
        if (!resolved) {
          // generated/*.h are build-time artifacts (e.g. the quest const
          // table) pulled in by the include chain; the extractor never reads
          // their contents, so they stub out as empty.
          if (/^generated\/|\/generated\//.test(target)) {
            if (condActive()) out.push('');
            continue;
          }
          fail(`${this.label}: cannot resolve #include "${target}" (from ${file})`);
        }
        const included = this.process(resolved, 'output', depth + 1);
        if (condActive()) out.push(included);
        continue;
      }
      if (kind === 'warning') continue;
      fail(`${this.label}: #error in ${file}: ${rest}`);
    }
    if (stack.length !== 0) fail(`${this.label}: unbalanced #if in ${file}`);
    if (blockComment) fail(`${this.label}: unterminated block comment in ${file}`);
    const result = out.join('\n');
    // Cache only when the expansion is still valid under the current macro
    // state: guarded files (whose first expansion is the only usable one)
    // or walks that saw no #define/#undef at all.
    if (guarded || this.defineGeneration === generationAtEntry) {
      this.outputCache.set(file, { text: result, generation: this.defineGeneration, guarded });
    }
    return result;
  }

  /**
   * Inline macro definitions into an entry body: function-like `NAME(args)`
   * calls expand with their arguments; object-like defines that carry a raw
   * body (the family X_MISC_INFO blocks) are pasted in; evaluated constant
   * defines are left in place for evalExpr.
   */
  /**
   * @param {number} budget total expansions left for this entry; each
   * replacement re-scans the whole text (budget - 1), so a genuine macro
   * cycle burns the budget down and fails instead of looping forever.
   */
  // String-valued macros: their argument IS the data (a pokedex description
  // or a string literal), so expanding them would erase the text. The text
  // resolvers parse their raw argument instead.
  static stringMacros = new Set(['POKEDEX_DESC_STRING', 'COMPOUND_STRING']);

  inlineMacros(text, where, budget = 400) {
    if (budget <= 0) fail(`${where}: macro expansion did not settle`);
    const re = /\b([A-Z][A-Z0-9_]*?)(?!\w)/g;
    let m;
    while ((m = re.exec(text))) {
      const def = this.defines.get(m[1]);
      if (!def) continue;
      if (Preprocessor.stringMacros.has(m[1])) continue;
      let j = m.index + m[1].length;
      while (j < text.length && /\s/.test(text[j])) j++;
      let replacement;
      let consumeTo;
      if (def.params) {
        if (text[j] !== '(') continue; // bare token, not a call
        let k = j + 1;
        let argStart = k;
        const args = [];
        let paren = 1;
        while (k < text.length && paren > 0) {
          if (text[k] === '(') paren++;
          else if (text[k] === ')') paren--;
          else if (text[k] === ',' && paren === 1) { args.push(text.slice(argStart, k).trim()); argStart = k + 1; }
          if (paren > 0) k++;
        }
        if (paren !== 0) fail(`${where}: unbalanced macro arguments for ${m[1]}`);
        args.push(text.slice(argStart, k).trim());
        if (args.length !== def.params.length) continue; // variadic: leave as-is
        replacement = this.expandBody(def.body, def.params, args, where);
        consumeTo = k + 1;
      } else {
        if (!def.raw) continue; // constant define: left in place for evalExpr
        replacement = def.body;
        consumeTo = m.index + m[1].length;
      }
      const out = text.slice(0, m.index) + replacement + text.slice(consumeTo);
      return this.inlineMacros(out, where, budget - 1);
    }
    return text;
  }

  expandBody(body, params, args, where) {
    let out = body;
    params.forEach((p, i) => {
      out = out.replace(new RegExp(`\\b${p}\\b`, 'g'), args[i] ?? '');
    });
    // C token pasting (##): splice the adjacent word tokens together.
    // Pasted names (gAlcremieVanillaCreamPokedexText, gfx symbols) are data,
    // so pasting must happen after substitution; chains (a##b##c) iterate.
    let prev;
    do {
      prev = out;
      out = out.replace(/([A-Za-z0-9_]+)\s*##\s*([A-Za-z0-9_]+)/g, '$1$2');
    } while (out !== prev);
    if (out.includes('##')) fail(`${where}: unresolvable ## paste in macro body`);
    return out;
  }
}

function tokenizeExpression(expr) {
  const toks = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "'") {
      // Character literal: 'a', '\\n', '\\0', ... -> its code point.
      let j = i + 1;
      let code;
      if (expr[j] === '\\') {
        const esc = expr[j + 1];
        const escapes = { n: 10, t: 9, r: 13, 0: 0, '\\': 92, "'": 39, '"': 34 };
        if (esc === undefined) throw new Error(`unterminated character literal in expression ${JSON.stringify(expr)}`);
        if (esc in escapes) { code = escapes[esc]; j += 2; }
        else if (/[0-7]/.test(esc)) {
          let k = j + 1;
          let oct = '';
          while (k < expr.length && /[0-7]/.test(expr[k]) && oct.length < 3) { oct += expr[k]; k++; }
          code = parseInt(oct, 8);
          j = k; // k is past the last digit, i.e. at the closing quote
        } else if (esc === 'x') {
          let k = j + 2;
          let hex = '';
          while (k < expr.length && /[0-9a-fA-F]/.test(expr[k])) { hex += expr[k]; k++; }
          if (hex === '') throw new Error(`bad hex escape in expression ${JSON.stringify(expr)}`);
          code = parseInt(hex, 16);
          j = k; // k is past the last digit, i.e. at the closing quote
        } else throw new Error(`unknown escape \\'${esc}\\ in expression ${JSON.stringify(expr)}`);
      } else if (j < expr.length && expr[j] !== "'") {
        code = expr.codePointAt(j);
        j += 1;
      } else {
        throw new Error(`bad character literal in expression ${JSON.stringify(expr)}`);
      }
      if (expr[j] !== "'") throw new Error(`unterminated character literal in expression ${JSON.stringify(expr)}`);
      toks.push({ t: 'num', v: code });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      if (expr[j] === '0' && (expr[j + 1] === 'x' || expr[j + 1] === 'X')) {
        j += 2;
        while (j < expr.length && /[0-9a-fA-F]/.test(expr[j])) j++;
        // Tolerate integer suffixes (U/L/UL) after the digits.
        while (j < expr.length && /[uUlL]/.test(expr[j])) j++;
        toks.push({ t: 'num', v: parseInt(expr.slice(i, j).replace(/[uUlL]+$/, ''), 16) });
      } else {
        while (j < expr.length && /[0-9]/.test(expr[j])) j++;
        if (expr[j] === '.' && j + 1 < expr.length && /[0-9]/.test(expr[j + 1])) {
          j++;
          while (j < expr.length && /[0-9]/.test(expr[j])) j++;
          toks.push({ t: 'num', v: parseFloat(expr.slice(i, j)) });
        } else {
          const digits = expr.slice(i, j);
          // Leading zero with only octal digits is an octal literal (010 == 8);
          // `0` itself is zero, and 8/9 in a leading-zero literal falls back
          // to decimal rather than failing the whole extraction.
          const isOctal = digits.length > 1 && digits.startsWith('0') && /^[0-7]+$/.test(digits);
          toks.push({ t: 'num', v: parseInt(digits, isOctal ? 8 : 10) });
        }
      }
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[A-Za-z0-9_]/.test(expr[j])) j++;
      toks.push({ t: 'id', v: expr.slice(i, j) });
      i = j;
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (['&&', '||', '<<', '>>', '<=', '>=', '==', '!='].includes(two)) { toks.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/%<>&|^!?:()'.includes(ch)) { toks.push({ t: 'op', v: ch }); i++; continue; }
    throw new Error(`bad char ${JSON.stringify(ch)} in expression ${JSON.stringify(expr)}`);
  }
  return toks;
}

/**
 * Evaluate an enum initializer after identifier substitution: integer
 * literals in decimal, hex (0x) and octal (leading 0), parentheses, unary
 * `+`/`-`, and binary `*` `/` `%` `<<` `>>` `+` `-` `&` `|` `^`. Anything
 * else fails loudly instead of being truncated by parseInt (which turned
 * `PREV + 1` into `PREV` and `0x10` into `0`).
 */
function evalEnumInitializer(expr, where, name) {
  const bad = () => fail(`${where}: bad enum initializer for ${name}: ${JSON.stringify(expr)}`);
  const toks = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9]/.test(ch)) {
      let j = i;
      if (expr[j] === '0' && (expr[j + 1] === 'x' || expr[j + 1] === 'X')) {
        j += 2;
        while (j < expr.length && /[0-9a-fA-F]/.test(expr[j])) j++;
        while (j < expr.length && /[uUlL]/.test(expr[j])) j++;
        toks.push({ v: parseInt(expr.slice(i, j).replace(/[uUlL]+$/, ''), 16) });
      } else {
        while (j < expr.length && /[0-9]/.test(expr[j])) j++;
        const digits = expr.slice(i, j);
        const isOctal = digits.length > 1 && digits.startsWith('0') && /^[0-7]+$/.test(digits);
        toks.push({ v: parseInt(digits, isOctal ? 8 : 10) });
      }
      i = j;
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (two === '<<' || two === '>>') { toks.push({ op: two }); i += 2; continue; }
    if ('+-*/%<>&|^~()'.includes(ch)) { toks.push({ op: ch }); i++; continue; }
    bad();
  }
  let pos = 0;
  const peek = () => toks[pos];
  const next = () => toks[pos++];
  const accept = (op) => (peek() && peek().op === op ? (next(), true) : false);
  let pBitOr, pBitXor, pBitAnd, pShift, pAdd, pMul, pUnary, pPrimary;
  pBitOr = () => { let l = pBitXor(); while (peek() && peek().op === '|') { next(); l = l | pBitXor(); } return l; };
  pBitXor = () => { let l = pBitAnd(); while (peek() && peek().op === '^') { next(); l = l ^ pBitAnd(); } return l; };
  pBitAnd = () => { let l = pShift(); while (peek() && peek().op === '&') { next(); l = l & pShift(); } return l; };
  pShift = () => { let l = pAdd(); while (peek() && (peek().op === '<<' || peek().op === '>>')) { const op = next().op; const r = pAdd(); l = op === '<<' ? l << r : l >> r; } return l; };
  pAdd = () => { let l = pMul(); while (peek() && (peek().op === '+' || peek().op === '-')) { const op = next().op; const r = pMul(); l = op === '+' ? l + r : l - r; } return l; };
  pMul = () => { let l = pUnary(); while (peek() && (peek().op === '*' || peek().op === '/' || peek().op === '%')) { const op = next().op; const r = pUnary(); if ((op === '/' || op === '%') && r === 0) bad(); l = op === '*' ? l * r : op === '/' ? Math.trunc(l / r) : l % r; } return l; };
  pUnary = () => {
    if (peek() && peek().op === '-') { next(); return -pUnary(); }
    if (peek() && peek().op === '+') { next(); return pUnary(); }
    if (peek() && peek().op === '~') { next(); return ~pUnary(); }
    return pPrimary();
  };
  pPrimary = () => {
    const tk = next();
    if (!tk) bad();
    if (tk.v !== undefined) return tk.v;
    if (tk.op === '(') {
      const v = pBitOr();
      if (!accept(')')) bad();
      return v;
    }
    bad();
  };
  const result = pBitOr();
  if (pos !== toks.length) bad();
  return result;
}

/** Collect enum constants (`enum { A, B = 3, C }`) from raw header text. */
export function collectEnums(text, where, enums) {
  const re = /\benum\s*(?:[A-Za-z_]\w*\s*)?\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(text))) {
    let value = 0;
    const stripped = m[1].replace(/\/\*[^]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const part of stripped.split(',')) {
      const item = part.trim();
      if (!item) continue;
      const em = /^([A-Za-z_][A-Za-z0-9_]*)(?:\s*=\s*(.+))?$/.exec(item);
      if (!em) fail(`${where}: unrecognized enum member ${JSON.stringify(item)}`);
      if (em[2] !== undefined) {
        // Substitute identifiers, but leave hex literals (0x...) intact:
        // a plain /[A-Za-z_].../ replace would eat the `x10` out of `0x10`.
        const raw = em[2].trim();
        let simplified = '';
        for (let k = 0; k < raw.length; k++) {
          const ch = raw[k];
          if (/[0-9]/.test(ch)) {
            let j = k;
            while (j < raw.length && /[0-9a-fA-FxX]/.test(raw[j])) j++;
            simplified += raw.slice(k, j);
            k = j - 1;
            continue;
          }
          if (/[A-Za-z_]/.test(ch)) {
            let j = k;
            while (j < raw.length && /[A-Za-z0-9_]/.test(raw[j])) j++;
            const id = raw.slice(k, j);
            if (!enums.has(id)) fail(`${where}: enum initializer references unknown ${id}`);
            simplified += String(enums.get(id));
            k = j - 1;
            continue;
          }
          simplified += ch;
        }
        value = evalEnumInitializer(simplified, where, em[1]);
      }
      enums.set(em[1], value);
      value++;
    }
  }
  return enums;
}
