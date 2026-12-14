/**
 * Setup installer — the APPEND-ONLY TOML writer (`toml-append`), for Codex's
 * `config.toml` when no real `codex` executable is on this computer.
 *
 * There is no TOML parser in this repository, and Decision L forbids merging
 * into a document the app cannot read. So this writer never EDITS: its one
 * guarantee is that **the old bytes are an exact prefix of the new bytes**.
 *
 *   new = old + (a line ending if old did not end in one) + (a blank line
 *         when old is not empty) + our table
 *
 * Our table is `[mcp_servers.my-curator]` with `command`, `args`, and
 * `[mcp_servers.my-curator.env]` only when the launch line carries an env.
 * Strings are TOML basic strings with `\`, `"` and every control character
 * escaped (Windows paths). Line endings follow the file (CRLF stays CRLF); a
 * UTF-8 byte-order mark stays where it was (it is part of the prefix).
 *
 * REFUSALS (each leaves the file byte-identical):
 *   toml_has_entry      the text mentions `my-curator` anywhere — a table, a
 *                       dotted key, an inline table, a comment. An entry the
 *                       app did not append is changed only through the vendor
 *                       command or the prompt, never by a text edit. (An
 *                       entry that ALREADY equals the planned one is `none`.)
 *   toml_unreadable     not UTF-8, a NUL byte, larger than 4 MiB, or the file
 *                       ENDS inside a multi-line string, an array or an inline
 *                       table (appended text would land inside it).
 *   toml_shape_conflict `mcp_servers` is defined as an inline table, by
 *                       dotted keys outside a `[header]`, or as an array of
 *                       tables — a new `[mcp_servers.my-curator]` header could
 *                       make the whole file invalid and Codex would then load
 *                       NO servers.
 *   plus compare-and-swap, backup, read_only, file_locked (common.js).
 *
 * Undo removes exactly the appended bytes: the run records `{offset,
 * length, sha}` and Undo restores the old bytes only while the file is still
 * byte-for-byte what this writer left (`shaAfter`).
 *
 * `readTomlServer` is a NARROW reader for ONE table (ours) — used to tell
 * "already as planned" and to verify what `codex mcp add` wrote. It never
 * feeds a write: an unreadable table is simply "not verified".
 */
import { MCP_SERVER_NAME } from '../harness-adapters.js';
import { ABSENT, decodeUtf8, hasBom, MAX_FILE_BYTES, readExact, replaceFile } from './common.js';

export const TOML_KEY = 'mcp_servers';

/** A TOML basic string: `"`…`"`, with `\`, `"` and control characters escaped. */
export function tomlBasic(s) {
  let out = '"';
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else if (ch === '\b') out += '\\b';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\f') out += '\\f';
    else if (ch === '\r') out += '\\r';
    else if (c < 0x20 || c === 0x7f) out += `\\u${c.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return `${out}"`;
}

const BARE = /^[A-Za-z0-9_-]+$/;
const tomlKey = (k) => (BARE.test(k) ? k : tomlBasic(k));

/** Our table's lines (no line endings), from the launch line. */
export function ourTableLines(launch, name = MCP_SERVER_NAME) {
  const lines = [`[${TOML_KEY}.${tomlKey(name)}]`, `command = ${tomlBasic(launch.command)}`];
  const args = Array.isArray(launch.args) ? launch.args.map(String) : [];
  lines.push(`args = [${args.map(tomlBasic).join(', ')}]`);
  const env = launch.env && typeof launch.env === 'object' ? Object.entries(launch.env).filter(([k]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) : [];
  if (env.length) {
    lines.push('', `[${TOML_KEY}.${tomlKey(name)}.env]`);
    for (const [k, v] of env) lines.push(`${tomlKey(k)} = ${tomlBasic(String(v))}`);
  }
  return lines;
}

/**
 * Walk the TOML text once (strings, comments, brackets) and report:
 *   `openAtEnd`  the text ends inside a multi-line string, array or inline table;
 *   `conflict`   `mcp_servers` is an inline table / dotted key / array of tables;
 *   `bad`        something the walk could not follow (an unterminated
 *                single-line string) — read as unreadable.
 * Conservative: an unknown shape is never "fine".
 */
export function scanToml(text) {
  let i = 0;
  const n = text.length;
  let depth = 0; // [ ] and { } outside strings, on a value
  let lineStart = true;
  let conflict = false;
  let bad = false;
  const keyPathAt = (j) => {
    // A key path at the start of a line: bare or quoted segments joined by dots.
    const m = /^[ \t]*((?:[A-Za-z0-9_-]+|"(?:[^"\\\n]|\\.)*"|'[^'\n]*')(?:[ \t]*\.[ \t]*(?:[A-Za-z0-9_-]+|"(?:[^"\\\n]|\\.)*"|'[^'\n]*'))*)[ \t]*=/.exec(text.slice(j, j + 4096));
    if (!m) return null;
    return m[1].split(/[ \t]*\.[ \t]*/).map((s) => s.replace(/^["']|["']$/g, ''));
  };
  while (i < n) {
    const c = text[i];
    if (lineStart && depth === 0) {
      lineStart = false;
      let j = i;
      while (j < n && (text[j] === ' ' || text[j] === '\t')) j++;
      if (text[j] === '[') {
        // A header line: [a.b] or [[a.b]]. Read to the closing bracket.
        const dbl = text[j + 1] === '[';
        const end = text.indexOf(']', j);
        if (end === -1) { bad = true; break; }
        const head = text.slice(j + (dbl ? 2 : 1), end).trim();
        const first = head.split('.')[0].trim().replace(/^["']|["']$/g, '');
        if (dbl && first === TOML_KEY) conflict = true;
        i = dbl ? end + 2 : end + 1;
        continue;
      }
      const kp = keyPathAt(j);
      if (kp && kp[0] === TOML_KEY) conflict = true;
      continue;
    }
    if (c === '#') { const e = text.indexOf('\n', i); i = e === -1 ? n : e; continue; }
    if (c === '\n') { lineStart = true; i++; continue; }
    if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
      const q = text.slice(i, i + 3);
      let j = i + 3;
      for (;;) {
        const k = text.indexOf(q, j);
        if (k === -1) return { openAtEnd: true, conflict, bad };
        if (q === '"""') {
          let bs = 0; let b = k - 1;
          while (b >= i + 3 && text[b] === '\\') { bs++; b--; }
          if (bs % 2 === 1) { j = k + 1; continue; }
        }
        i = k + 3;
        while (text[i] === q[0]) i++; // up to two quotes may close the string
        break;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      for (;;) {
        if (j >= n || text[j] === '\n') { bad = true; break; }
        if (c === '"' && text[j] === '\\') { j += 2; continue; }
        if (text[j] === c) break;
        j++;
      }
      if (bad) break;
      i = j + 1;
      continue;
    }
    if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth = Math.max(0, depth - 1);
    i++;
  }
  return { openAtEnd: depth > 0, conflict, bad };
}

/**
 * Our server's table in a TOML text, narrowly. `{found: false}` when the
 * text does not name it; `{found: true, entry: {command, args, env?}}` when
 * the one shape this reads holds it; `{found: true, entry: null}` otherwise
 * (named, but not readable here — never "as planned").
 */
export function readTomlServer(text, name = MCP_SERVER_NAME) {
  if (!String(text).includes(name)) return { found: false };
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
  const heads = new Set([`[${TOML_KEY}.${name}]`, `[${TOML_KEY}."${name}"]`]);
  const envHeads = new Set([`[${TOML_KEY}.${name}.env]`, `[${TOML_KEY}."${name}".env]`]);
  let at = -1;
  let count = 0;
  lines.forEach((l, k) => { if (heads.has(l.trim())) { at = k; count++; } });
  if (count !== 1) return { found: true, entry: null };
  const entry = {};
  const strings = (raw) => {
    const out = [];
    const re = /\s*("(?:[^"\\]|\\.)*"|'[^']*')\s*(,|$)/y;
    let s = raw.trim();
    if (!s.startsWith('[') || !s.endsWith(']')) return null;
    s = s.slice(1, -1).trim();
    if (!s) return [];
    re.lastIndex = 0;
    while (re.lastIndex < s.length) {
      const m = re.exec(s);
      if (!m) return null;
      out.push(unq(m[1]));
      if (m[2] === '') break;
    }
    return out;
  };
  const unq = (q) => {
    if (q.startsWith("'")) return q.slice(1, -1);
    try { return JSON.parse(q.replace(/\\u([0-9a-fA-F]{4})/g, '\\u$1')); } catch { return null; }
  };
  let section = 'main';
  for (let k = at + 1; k < lines.length; k++) {
    const t = lines[k].trim();
    if (!t || t.startsWith('#')) continue;
    if (t.startsWith('[')) {
      if (envHeads.has(t)) { section = 'env'; entry.env = entry.env || {}; continue; }
      break;
    }
    const m = /^([A-Za-z0-9_-]+|"[^"]*")\s*=\s*(.+)$/.exec(t);
    if (!m) return { found: true, entry: null };
    const key = m[1].replace(/^"|"$/g, '');
    const val = m[2].replace(/\s+#.*$/, '').trim();
    if (section === 'env') {
      const v = /^("(?:[^"\\]|\\.)*"|'[^']*')$/.test(val) ? unq(val) : null;
      if (v === null) return { found: true, entry: null };
      entry.env[key] = v;
      continue;
    }
    if (key === 'command') { const v = /^("(?:[^"\\]|\\.)*"|'[^']*')$/.test(val) ? unq(val) : null; if (v === null) return { found: true, entry: null }; entry.command = v; }
    else if (key === 'args') { const v = strings(val); if (v === null) return { found: true, entry: null }; entry.args = v; }
    else if (key === 'env') {
      const im = /^\{(.*)\}$/.exec(val);
      if (!im) return { found: true, entry: null };
      entry.env = {};
      for (const part of im[1].split(',').map((x) => x.trim()).filter(Boolean)) {
        const pm = /^([A-Za-z0-9_-]+|"[^"]*")\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')$/.exec(part);
        if (!pm) return { found: true, entry: null };
        entry.env[pm[1].replace(/^"|"$/g, '')] = unq(pm[2]);
      }
    } else entry[key] = val; // another key (startup_timeout_sec …): kept as text
  }
  return { found: true, entry };
}

/** Is a TOML entry the planned one? command, args (absent ≡ []) and — when planned — env exactly. */
export function tomlEntryMatches(entry, launch) {
  if (!entry || entry.command !== launch.command) return false;
  const a = Array.isArray(entry.args) ? entry.args : [];
  const b = Array.isArray(launch.args) ? launch.args.map(String) : [];
  if (a.length !== b.length || a.some((x, i) => x !== b[i])) return false;
  const pe = launch.env && Object.keys(launch.env).length ? launch.env : null;
  if (pe) {
    const ee = entry.env || {};
    const ka = Object.keys(ee).sort();
    const kb = Object.keys(pe).sort();
    if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i] || ee[k] !== String(pe[k]))) return false;
  }
  return true;
}

/**
 * The text with every TOML escape that can spell a character (`\uXXXX`,
 * `\UXXXXXXXX`, TOML 1.1's `\xHH`) decoded — so a name written with an escape
 * (`[mcp_servers."my\u002dcurator"]`) is still seen as a mention (audit L2).
 * Decoded everywhere, comments and literal strings too: a false mention only
 * refuses (the prompt does it), a missed one would declare the table twice.
 */
export function unescapedTomlText(text) {
  return String(text).replace(/\\u([0-9a-fA-F]{4})|\\U([0-9a-fA-F]{8})|\\x([0-9a-fA-F]{2})/g, (m, a, b, c) => {
    try { return String.fromCodePoint(parseInt(a || b || c, 16)); } catch { return '\uFFFD'; }
  });
}

/** Why these CURRENT bytes cannot take an append, or null. Shared by plan and execute. */
export function tomlRefusal(bytes) {
  if (bytes.length > MAX_FILE_BYTES) return 'toml_unreadable';
  if (bytes.includes(0)) return 'toml_unreadable';
  const bom = hasBom(bytes);
  const text = decodeUtf8(bom ? bytes.subarray(3) : bytes);
  if (text === null) return 'toml_unreadable';
  if (text.includes(MCP_SERVER_NAME) || unescapedTomlText(text).includes(MCP_SERVER_NAME)) return 'toml_has_entry';
  const s = scanToml(text);
  if (s.bad || s.openAtEnd) return 'toml_unreadable';
  if (s.conflict) return 'toml_shape_conflict';
  return null;
}

/** The bytes to append to `old` (a Buffer, possibly empty) for this launch line. */
export function appendBytesFor(old, launch) {
  const bom = hasBom(old);
  const text = decodeUtf8(bom ? old.subarray(3) : old) || '';
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let lead = '';
  if (text.length) {
    if (!text.endsWith('\n')) lead += eol;
    lead += eol; // one blank line between the person's text and ours
  }
  return Buffer.from(lead + ourTableLines(launch).join(eol) + eol, 'utf8');
}

/**
 * Plan the append for one file. Returns a partial item:
 * `{action, reason?, basis, _append, _oldLength, diff}`.
 */
export function planTomlAppend({ file, launch, io, platform, createAllowed }) {
  const cur = readExact(file, io, { platform });
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason === 'too_large' ? 'toml_unreadable' : cur.reason, basis: cur.sha };
  if (cur.state === 'missing' && !createAllowed) return { action: 'refuse', reason: 'not_detected', basis: ABSENT };
  const old = cur.state === 'ok' ? cur.bytes : Buffer.alloc(0);
  const bom = hasBom(old);
  const text = decodeUtf8(bom ? old.subarray(3) : old);
  if (text !== null && text.includes(MCP_SERVER_NAME) && !old.includes(0)) {
    const r = readTomlServer(text);
    if (r.found && r.entry && tomlEntryMatches(r.entry, launch)) return { action: 'none', basis: cur.sha };
  }
  const why = tomlRefusal(old);
  if (why) return { action: 'refuse', reason: why, basis: cur.sha };
  const append = appendBytesFor(old, launch);
  return {
    action: 'add',
    basis: cur.sha,
    diff: { before: null, after: append.toString('utf8').replace(/^\r?\n+/, '') },
    _append: append,
    _oldLength: old.length,
    _next: Buffer.concat([old, append]),
    _create: cur.state === 'missing',
  };
}

/**
 * Execute: THE GUARANTEE asserted on the CURRENT bytes and on the bytes about
 * to be written — the current file is an exact prefix of them, and only the
 * planned table follows (a tampered or stale plan is refused, never written) —
 * then the shared write (backup → compare-and-swap → replace).
 */
export function execTomlAppend(item, ctx) {
  return replaceFile(item, item._next, (cur, next) => {
    const old = cur.state === 'ok' ? cur.bytes : Buffer.alloc(0);
    if (old.length !== item._oldLength) return { reason: 'config_changed' };
    const why = tomlRefusal(old);
    if (why) return { reason: why };
    if (!Buffer.isBuffer(item._append) || next.length !== old.length + item._append.length
      || !next.subarray(0, old.length).equals(old)
      || !next.subarray(old.length).equals(item._append)) return { reason: 'structure_changed' };
    return null;
  }, { ...ctx, newMode: 0o600 });
}

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b): Remove from this computer — the EXACT-BLOCK CUT (owner
// answer 5, 2026-12-14). Still no TOML parser and still no edit of anything
// that is not ours: the cut is allowed only when `[mcp_servers.my-curator]`
// (and its `.env` sub-table) is ONE contiguous block of nothing but
// `command`, `args` and `env` keys, with single-line values, and the text
// names my-curator NOWHERE else. Then new = old with exactly that byte range
// (and the one blank line before it) taken out — the bytes before and after
// stay byte-identical (prefix + suffix). Anything else is `toml_shape_conflict`
// and the preview shows the lines for the person to delete.
// ─────────────────────────────────────────────────────────────────────────

const STR_RE = /^("(?:[^"\\\n]|\\.)*"|'[^'\n]*')$/;
const KEY_LINE = /^([A-Za-z0-9_-]+|"[^"\n]*")[ \t]*=[ \t]*(.*?)[ \t]*$/;

/** A one-line array of strings `["a", 'b']` (nothing else). */
function oneLineStrings(v) {
  if (!/^\[.*\]$/.test(v)) return false;
  const inner = v.slice(1, -1).trim();
  if (!inner) return true;
  const re = /\s*("(?:[^"\\\n]|\\.)*"|'[^'\n]*')\s*(,|$)/y;
  re.lastIndex = 0;
  while (re.lastIndex < inner.length) {
    const m = re.exec(inner);
    if (!m) return false;
    if (m[2] === '') return re.lastIndex >= inner.length;
  }
  return true;
}

/** A one-line inline table of string values `{ K = "v", … }`. */
function oneLineStringTable(v) {
  const m = /^\{(.*)\}$/.exec(v);
  if (!m) return false;
  const parts = m[1].split(',').map((x) => x.trim()).filter(Boolean);
  return parts.every((p) => /^([A-Za-z0-9_-]+|"[^"]*")\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')$/.test(p));
}

/**
 * Where our block is in `text`: `{start, end, lines}` (character offsets; the
 * cut is [start, end)) or `{reason}`. `lines` are the block's lines for the
 * preview (env VALUES masked).
 */
export function tomlCutRange(text, name = MCP_SERVER_NAME) {
  const heads = new Set([`[${TOML_KEY}.${name}]`, `[${TOML_KEY}."${name}"]`]);
  const envHeads = new Set([`[${TOML_KEY}.${name}.env]`, `[${TOML_KEY}."${name}".env]`]);
  // Lines with their offsets (the line ending belongs to its line).
  const lines = [];
  for (let at = 0; at < text.length;) {
    const nl = text.indexOf('\n', at);
    const end = nl === -1 ? text.length : nl + 1;
    lines.push({ start: at, end, body: text.slice(at, nl === -1 ? text.length : nl).replace(/\r$/, '') });
    at = end;
  }
  const hk = lines.map((l, k) => (heads.has(l.body.trim()) ? k : -1)).filter((k) => k !== -1);
  if (hk.length !== 1) return { reason: 'toml_shape_conflict' };
  const h = hk[0];
  if (lines[h].body !== lines[h].body.trim()) return { reason: 'toml_shape_conflict' };
  // The header must be a real header: the text before it ends outside any string or array.
  const pre = scanToml(text.slice(0, lines[h].start));
  if (pre.bad || pre.openAtEnd) return { reason: 'toml_shape_conflict' };
  let section = 'main';
  let envSeen = false;
  let last = h;
  const shown = [lines[h].body];
  const seen = new Set();
  for (let k = h + 1; k < lines.length; k++) {
    const t = lines[k].body.trim();
    if (!t) continue;
    if (t.startsWith('#')) return { reason: 'toml_shape_conflict' };
    if (t.startsWith('[')) {
      if (envHeads.has(t) && section === 'main' && !envSeen && lines[k].body === t) {
        section = 'env'; envSeen = true; last = k;
        for (let j = shown.length; j < k - h; j++) shown.push('');
        shown.length = k - h; shown.push(t);
        continue;
      }
      break;
    }
    const m = KEY_LINE.exec(t);
    if (!m) return { reason: 'toml_shape_conflict' };
    const key = m[1].replace(/^"|"$/g, '');
    const val = m[2];
    if (section === 'env') {
      if (!STR_RE.test(val)) return { reason: 'toml_shape_conflict' };
    } else {
      if (!['command', 'args', 'env'].includes(key) || seen.has(key)) return { reason: 'toml_shape_conflict' };
      seen.add(key);
      if (key === 'command' && !STR_RE.test(val)) return { reason: 'toml_shape_conflict' };
      if (key === 'args' && !oneLineStrings(val)) return { reason: 'toml_shape_conflict' };
      if (key === 'env' && (envSeen || !oneLineStringTable(val))) return { reason: 'toml_shape_conflict' };
    }
    while (shown.length < k - h) shown.push('');
    shown.push(section === 'env' ? `${m[1]} = "…"` : key === 'env' ? 'env = { … }' : t);
    last = k;
  }
  if (!seen.has('command')) return { reason: 'toml_shape_conflict' };
  let start = lines[h].start;
  // The one blank line before our header (the one the append wrote) goes with it.
  if (h > 0 && !lines[h - 1].body.trim()) start = lines[h - 1].start;
  const end = lines[last].end;
  const rest = text.slice(0, start) + text.slice(end);
  if (rest.includes(name) || unescapedTomlText(rest).includes(name)) return { reason: 'toml_shape_conflict' };
  const after = scanToml(rest);
  if (after.bad || after.openAtEnd) return { reason: 'toml_shape_conflict' };
  return { start, end, lines: shown.slice(0, last - h + 1).filter((l, i, a) => l || (i > 0 && i < a.length - 1)) };
}

/** The other `[mcp_servers.X]` names in a TOML text (names only, for the preview). */
export function otherTomlServers(text, name = MCP_SERVER_NAME) {
  const out = [];
  const re = new RegExp(`^[ \\t]*\\[${TOML_KEY}\\.("([^"]+)"|([A-Za-z0-9_-]+))\\][ \\t]*$`, 'gm');
  let m;
  while ((m = re.exec(String(text)))) { const n = m[2] || m[3]; if (n && n !== name && !out.includes(n)) out.push(n); }
  return out;
}

/** The cut on BYTES: `{offset, length}` of the range in `bytes` (a BOM stays in the prefix), or `{reason}`. */
export function tomlCutBytes(bytes) {
  if (bytes.length > MAX_FILE_BYTES || bytes.includes(0)) return { reason: 'toml_unreadable' };
  const bom = hasBom(bytes);
  const text = decodeUtf8(bom ? bytes.subarray(3) : bytes);
  if (text === null) return { reason: 'toml_unreadable' };
  const r = tomlCutRange(text);
  if (r.reason) return r;
  const lead = bom ? 3 : 0;
  const offset = lead + Buffer.byteLength(text.slice(0, r.start), 'utf8');
  const length = Buffer.byteLength(text.slice(r.start, r.end), 'utf8');
  return { offset, length, lines: r.lines, others: otherTomlServers(text) };
}

/**
 * Plan the cut for one file. → `{action: 'remove'|'none'|'refuse', basis,
 * _next, _cutOffset, _cutLength, _oldLength, removedText, others}`.
 */
export function planTomlCut({ file, io, platform }) {
  const cur = readExact(file, io, { platform });
  if (cur.state === 'cant-read') return { action: 'refuse', reason: cur.reason === 'too_large' ? 'toml_unreadable' : cur.reason, basis: cur.sha };
  if (cur.state === 'missing') return { action: 'none', basis: ABSENT };
  const old = cur.bytes;
  const bom = hasBom(old);
  const text = decodeUtf8(bom ? old.subarray(3) : old);
  if (text === null || old.includes(0)) return { action: 'refuse', reason: 'toml_unreadable', basis: cur.sha };
  if (!text.includes(MCP_SERVER_NAME) && !unescapedTomlText(text).includes(MCP_SERVER_NAME)) return { action: 'none', basis: cur.sha };
  const c = tomlCutBytes(old);
  if (c.reason) {
    // The person deletes the lines; the preview shows what names my-curator.
    const named = text.split(/\r?\n/).filter((l) => l.includes(MCP_SERVER_NAME));
    return { action: 'refuse', reason: c.reason, basis: cur.sha, removedText: named.slice(0, 6).join('\n') };
  }
  return {
    action: 'remove',
    basis: cur.sha,
    others: c.others,
    removedText: c.lines.join('\n'),
    _next: Buffer.concat([old.subarray(0, c.offset), old.subarray(c.offset + c.length)]),
    _cutOffset: c.offset,
    _cutLength: c.length,
    _oldLength: old.length,
  };
}

/**
 * Execute: THE GUARANTEE on the CURRENT bytes and the bytes about to be
 * written — the same block is found at the same offset, and new = old
 * without exactly that range — then the shared write.
 */
export function execTomlCut(item, ctx) {
  return replaceFile(item, item._next, (cur, next) => {
    const old = cur.state === 'ok' ? cur.bytes : null;
    if (!old || old.length !== item._oldLength) return { reason: 'config_changed' };
    const c = tomlCutBytes(old);
    if (c.reason) return { reason: c.reason };
    if (c.offset !== item._cutOffset || c.length !== item._cutLength) return { reason: 'structure_changed' };
    const want = Buffer.concat([old.subarray(0, c.offset), old.subarray(c.offset + c.length)]);
    if (!next.equals(want)) return { reason: 'structure_changed' };
    return null;
  }, { ...ctx, newMode: 0o600 });
}
