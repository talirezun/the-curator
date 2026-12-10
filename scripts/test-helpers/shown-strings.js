/**
 * test-helpers/shown-strings.js — a small, dependency-free JS lexer that returns
 * every STRING the source carries (single-, double-quoted and template-literal
 * text), with comments excluded. A string is the unit a user can read, so a
 * word scan over these strings never trips on a comment or an identifier.
 *
 * Template literals: the text between `${ … }` holes is returned as one string
 * with each hole replaced by U+0000; the code inside a hole is lexed on its own
 * so strings nested in it are returned too. Regex literals are skipped.
 *
 * Returns [{ line, text }]. Escapes are decoded (\n \t \' \" \\ \uXXXX \xXX).
 */

const REGEX_PRECEDERS = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'else', 'do', 'yield', 'await']);

function decodeEscape(src, i, out) {
  // src[i] is the char after the backslash; returns the next index
  const c = src[i];
  if (c === 'n') { out.push('\n'); return i + 1; }
  if (c === 't') { out.push('\t'); return i + 1; }
  if (c === 'r') { out.push('\r'); return i + 1; }
  if (c === 'u') {
    if (src[i + 1] === '{') {
      const end = src.indexOf('}', i);
      out.push(String.fromCodePoint(parseInt(src.slice(i + 2, end), 16)));
      return end + 1;
    }
    out.push(String.fromCharCode(parseInt(src.slice(i + 1, i + 5), 16)));
    return i + 5;
  }
  if (c === 'x') { out.push(String.fromCharCode(parseInt(src.slice(i + 1, i + 3), 16))); return i + 3; }
  if (c === '\n') return i + 1; // line continuation
  out.push(c);
  return i + 1;
}

export function shownStrings(src, opts = {}) {
  const found = [];
  let line = 1;
  // lineAt(i): precomputed line starts
  const starts = [0];
  for (let k = 0; k < src.length; k++) if (src[k] === '\n') starts.push(k + 1);
  const lineAt = (idx) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };

  // lexCode: returns the index where it stopped (at the closing brace when `inHole`)
  function lexCode(i, inHole) {
    let depth = 0;
    let prev = ''; // last significant token (a char, or a word)
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
      if (c === '\'' || c === '"') {
        const q = c; const startLine = lineAt(i); const out = []; i++;
        const segStart = i;
        while (i < src.length && src[i] !== q && src[i] !== '\n') {
          if (src[i] === '\\') i = decodeEscape(src, i + 1, out); else out.push(src[i++]);
        }
        const segEnd = i;
        i++;
        found.push({ line: startLine, text: out.join(''), segs: [[segStart, segEnd]] });
        prev = 'str';
        continue;
      }
      if (c === '`') {
        const startLine = lineAt(i); const out = []; i++;
        const segs = []; let segStart = i;
        while (i < src.length && src[i] !== '`') {
          if (src[i] === '\\') { i = decodeEscape(src, i + 1, out); continue; }
          if (src[i] === '$' && src[i + 1] === '{') { segs.push([segStart, i]); out.push('\u0000'); i = lexCode(i + 2, true) + 1; segStart = i; continue; }
          out.push(src[i++]);
        }
        segs.push([segStart, i]);
        i++;
        found.push({ line: startLine, text: out.join(''), segs });
        prev = 'str';
        continue;
      }
      if (c === '/') {
        const isRegex = prev === '' || REGEX_PRECEDERS.has(prev) || REGEX_KEYWORDS.has(prev);
        if (isRegex) {
          i++; const reStart = i; let inClass = false;
          while (i < src.length && src[i] !== '\n') {
            if (src[i] === '\\') { i += 2; continue; }
            if (src[i] === '[') inClass = true; else if (src[i] === ']') inClass = false;
            else if (src[i] === '/' && !inClass) break;
            i++;
          }
          const reEnd = i;
          i++;
          while (/[a-z]/i.test(src[i] || '')) i++;
          if (opts.withRegex) found.push({ line: lineAt(reStart), text: src.slice(reStart, reEnd), segs: [[reStart, reEnd]], regex: true });
          prev = 're';
          continue;
        }
        prev = '/'; i++; continue;
      }
      if (c === '{') { depth++; prev = '{'; i++; continue; }
      if (c === '}') {
        if (inHole && depth === 0) return i;
        depth--; prev = '}'; i++; continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        let j = i; while (j < src.length && /[\w$]/.test(src[j])) j++;
        prev = src.slice(i, j); i = j; continue;
      }
      if (/\d/.test(c)) { let j = i; while (j < src.length && /[\w.]/.test(src[j])) j++; prev = 'num'; i = j; continue; }
      if (/\s/.test(c)) { i++; continue; }
      prev = c; i++;
    }
    return i;
  }
  lexCode(0, false);
  void line;
  return found;
}

/** Text of an HTML file with comments removed, split into [{line, text}] lines. */
export function htmlLines(src) {
  const stripped = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  return stripped.split('\n').map((text, k) => ({ line: k + 1, text }));
}
