/**
 * Setup installer — the OpenCode writer (`opencode-merge`), v4.17.1 (A1–A3, A15).
 *
 * WHY THIS EXISTS. Until v4.17.0 OpenCode was connected with its own
 * `opencode mcp add --global`. That command writes into ONE file
 * (`opencode.json`) while OpenCode merges TWO (`opencode.json` and
 * `opencode.jsonc`, the `.jsonc` one last), so a person with both files got a
 * second my-curator entry that the planner had not backed up, and Undo could
 * not take it away (the owner's MacBook, 2026-12-13). This writer never runs a
 * vendor command: it writes the ONE entry itself, into the file that wins, and
 * takes every other my-curator entry OpenCode would read out of both files.
 *
 * WHAT OPENCODE READS (proven with the real CLIs in a sandbox HOME,
 * 2026-12-13; scripts/test-opencode-write.js keeps the facts):
 *   - Docs (opencode.ai/docs/mcp-servers, opencode.ai/docs/config, read
 *     2026-12-13): a local server is `"mcp": {"servers": {"<name>": {"type":
 *     "local", "command": [cmd, ...args], "environment": {...}}}}`, no
 *     `enabled` (a server is turned off with `disabled`). The global file is
 *     `~/.config/opencode/opencode.json(c)`; `$XDG_CONFIG_HOME` moves it.
 *   - opencode-cli 2.4.2 (the desktop app's own CLI) and opencode 1.19.2 both
 *     LOAD BOTH `opencode.json` and `opencode.jsonc` and merge them: the same
 *     server name in `.jsonc` WINS. Inside one file `mcp.servers.<name>` wins
 *     over the older flat `mcp.<name>`; both shapes are read.
 *   - `opencode mcp list` answers "No MCP servers configured" to the FIRST
 *     question a fresh OpenCode server gets for a folder (it loads lazily) —
 *     which is what made the vendor's entry look unseen on 2026-12-13. The
 *     check here is therefore OpenCode's own `debug config` (it reads the
 *     config documents and starts no MCP server), never a one-shot `mcp list`.
 *
 * THE WRITE. One plan item per file that changes:
 *   - the TARGET (`opencode.jsonc` when it exists, else `opencode.json`, else a
 *     new `opencode.json` when OpenCode is on this computer):
 *     `mcp.servers["my-curator"]` set to the planned entry, a flat
 *     `mcp["my-curator"]` there taken out;
 *   - the OTHER file, when it names my-curator in either shape: that entry
 *     taken out (the "stray" block a vendor command left behind).
 * Each item goes through the shared write (`replaceFile`: backup first into
 * the run's folder, compare-and-swap, atomic replace, read back), so Undo puts
 * back every file this run touched, and deletes a file it created.
 *
 * TEXT, NOT A RE-SERIALISATION. The file is JSONC: comments, trailing commas
 * and the person's layout stay as they were. Edits are made on the text by
 * offsets from a small scanner below; afterwards the WHOLE document is parsed
 * again and must equal the old one with exactly our change (`sameExcept`), or
 * nothing is written (`structure_changed`). A file that cannot be scanned
 * (`invalid_json`) is never touched.
 */
import { adapterFor } from '../harness-adapters.js';
import { ABSENT, P, decodeUtf8, hasBom, readExact, replaceFile } from './common.js';
import { entryLines } from './json-merge.js';

export const SERVER = 'my-curator';
export const FILES = Object.freeze(['opencode.json', 'opencode.jsonc']);
export const SCHEMA_URL = 'https://opencode.ai/config.json';

// ─────────────────────────────────────────────────────────────────────────
// A JSONC scanner with offsets
// ─────────────────────────────────────────────────────────────────────────

class ScanError extends Error {}

/**
 * Parse JSONC `text` into a node tree with offsets. A node:
 *   {type: 'object', start, end, props: [{key, keyStart, value, commaEnd|null}]}
 *   {type: 'array', start, end, items: [node]}
 *   {type: 'value', start, end, value}
 * `end` is exclusive. Throws ScanError on anything that is not JSONC.
 */
export function scanJsonc(text) {
  let i = 0;
  const n = text.length;
  const ws = () => {
    for (;;) {
      while (i < n && /\s/.test(text[i])) i++;
      if (text[i] === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
      if (text[i] === '/' && text[i + 1] === '*') {
        const e = text.indexOf('*/', i + 2);
        if (e === -1) throw new ScanError('unterminated comment');
        i = e + 2; continue;
      }
      return;
    }
  };
  const str = () => {
    const s = i;
    if (text[i] !== '"') throw new ScanError('string expected');
    i++;
    while (i < n && text[i] !== '"') { if (text[i] === '\\') i++; if (text[i] === '\n') throw new ScanError('newline in string'); i++; }
    if (i >= n) throw new ScanError('unterminated string');
    i++;
    return { start: s, end: i, value: JSON.parse(text.slice(s, i)) };
  };
  const value = () => {
    ws();
    const c = text[i];
    if (c === '{') {
      const start = i; i++;
      const props = [];
      ws();
      while (text[i] !== '}') {
        const k = str();
        ws();
        if (text[i] !== ':') throw new ScanError('colon expected');
        i++;
        const v = value();
        ws();
        let commaEnd = null;
        if (text[i] === ',') { i++; commaEnd = i; ws(); }
        props.push({ key: k.value, keyStart: k.start, value: v, commaEnd });
        if (commaEnd === null && text[i] !== '}') throw new ScanError('comma expected');
        if (i >= n) throw new ScanError('unterminated object');
      }
      i++;
      return { type: 'object', start, end: i, props };
    }
    if (c === '[') {
      const start = i; i++;
      const items = [];
      ws();
      while (text[i] !== ']') {
        items.push(value());
        ws();
        if (text[i] === ',') { i++; ws(); } else if (text[i] !== ']') throw new ScanError('comma expected');
        if (i >= n) throw new ScanError('unterminated array');
      }
      i++;
      return { type: 'array', start, end: i, items };
    }
    if (c === '"') { const s = str(); return { type: 'value', ...s }; }
    const m = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i, i + 64));
    if (!m) throw new ScanError('value expected');
    const start = i; i += m[0].length;
    return { type: 'value', start, end: i, value: JSON.parse(m[0]) };
  };
  const root = value();
  ws();
  if (i !== n) throw new ScanError('trailing text');
  return root;
}

/** The plain value of a scanned node (duplicate keys: the last wins, as JSON.parse). */
export function toValue(node) {
  if (node.type === 'object') {
    const o = {};
    for (const p of node.props) {
      if (p.key === '__proto__') Object.defineProperty(o, p.key, { value: toValue(p.value), enumerable: true, configurable: true, writable: true });
      else o[p.key] = toValue(p.value);
    }
    return o;
  }
  if (node.type === 'array') return node.items.map(toValue);
  return node.value;
}

/** Parse JSONC text to a plain value, or throw ScanError. */
export function parseJsonc(text) { return toValue(scanJsonc(text)); }

const propOf = (obj, key) => (obj && obj.type === 'object' ? [...obj.props].reverse().find((p) => p.key === key) || null : null);

function lineStartOf(text, pos) { const k = text.lastIndexOf('\n', pos - 1); return k + 1; }
function indentAt(text, pos) { const s = lineStartOf(text, pos); return /^[ \t]*/.exec(text.slice(s))[0]; }
function unitOf(text) {
  const m = /\n([ \t]+)\S/.exec(text);
  if (!m) return '  ';
  return m[1].startsWith('\t') ? '\t' : ' '.repeat(Math.min(m[1].length, 8));
}
function eolOf(text) { return /\r\n/.test(text) ? '\r\n' : '\n'; }

/** `value` serialised at `indent` (lines after the first are indented). */
function serialiseAt(value, indent, unit, eol) {
  return JSON.stringify(value, null, unit).split('\n').join(eol + indent);
}

/** Text with one property `key: value` inserted into the object node `obj`. */
function insertProp(text, obj, key, value) {
  const unit = unitOf(text);
  const eol = eolOf(text);
  const objIndent = indentAt(text, obj.start);
  const last = obj.props[obj.props.length - 1];
  const indent = last ? indentAt(text, last.keyStart) : objIndent + unit;
  const body = `${JSON.stringify(key)}: ${serialiseAt(value, indent, unit, eol)}`;
  if (!last) {
    // `{}` or `{ /* comment */ }` → keep the inside, add the property before the brace.
    const inner = text.slice(obj.start + 1, obj.end - 1);
    const pad = inner.trim() ? `${inner.replace(/\s+$/, '')}${eol}` : eol;
    return text.slice(0, obj.start + 1) + pad + indent + body + eol + objIndent + text.slice(obj.end - 1);
  }
  if (last.commaEnd !== null) {
    // A trailing comma (JSONC): the new property goes after it, with its own.
    return text.slice(0, last.commaEnd) + eol + indent + body + ',' + text.slice(last.commaEnd);
  }
  return text.slice(0, last.value.end) + ',' + eol + indent + body + text.slice(last.value.end);
}

/** Text with the property `prop` of `obj` taken out (its comma, and its own line when it has one). */
function removeProp(text, obj, prop) {
  const idx = obj.props.indexOf(prop);
  const isLast = idx === obj.props.length - 1;
  const prev = idx > 0 ? obj.props[idx - 1] : null;
  const from = prop.keyStart;
  const to = prop.commaEnd !== null ? prop.commaEnd : prop.value.end;
  // Cut [from, to); whole lines when the property sits on lines of its own.
  const ls = lineStartOf(text, from);
  const nl = text.indexOf('\n', to);
  const own = /^[ \t]*$/.test(text.slice(ls, from)) && nl !== -1 && /^[ \t\r]*$/.test(text.slice(to, nl));
  let out = own ? text.slice(0, ls) + text.slice(nl + 1) : text.slice(0, from) + text.slice(to).replace(/^[ \t]*/, '');
  // The last one gone: the previous property's comma would now trail. Strict
  // JSON (opencode.json) has none, so it goes too — just that one character.
  if (isLast && prev && prev.commaEnd !== null && prop.commaEnd === null) {
    out = out.slice(0, prev.commaEnd - 1) + out.slice(prev.commaEnd);
  }
  return out;
}

/**
 * v4.18.0 audit m4: the text of a strict-JSON file with ONE property taken out
 * by its span — `text[outer][name]` — every other byte kept (another server's
 * hand-formatted line, tabs, CRLF, escapes). Null when the path is not there
 * or the text cannot be scanned; the caller then checks the parsed result.
 */
export function removePropText(text, outer, name) {
  let root;
  try { root = scanJsonc(text); } catch { return null; }
  const o = propOf(root, outer);
  if (!o || o.value.type !== 'object') return null;
  const p = propOf(o.value, name);
  if (!p) return null;
  return removeProp(text, o.value, p);
}

/** Replace a node's text with `value` serialised at the node's indent. */
function replaceNode(text, node, value) {
  const unit = unitOf(text);
  const eol = eolOf(text);
  const indent = indentAt(text, node.start);
  return text.slice(0, node.start) + serialiseAt(value, indent, unit, eol) + text.slice(node.end);
}

// ─────────────────────────────────────────────────────────────────────────
// The entry, and what OpenCode would resolve
// ─────────────────────────────────────────────────────────────────────────

/** The planned entry in OpenCode's documented shape. */
export function plannedEntry(launch) {
  const command = [launch.command, ...(Array.isArray(launch.args) ? launch.args.map(String) : [])];
  const env = launch.env && typeof launch.env === 'object' && Object.keys(launch.env).length ? { ...launch.env } : null;
  return { type: 'local', command, ...(env ? { environment: env } : {}) };
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Our entries in one parsed document: `{servers, flat}` (undefined when absent). */
export function entriesIn(doc) {
  const mcp = isObj(doc) && isObj(doc.mcp) ? doc.mcp : null;
  const servers = mcp && isObj(mcp.servers) && Object.hasOwn(mcp.servers, SERVER) ? mcp.servers[SERVER] : undefined;
  const flat = mcp && Object.hasOwn(mcp, SERVER) ? mcp[SERVER] : undefined;
  return { servers, flat };
}

/**
 * The my-curator entry OpenCode resolves from its two files (docs in load
 * order: `.json`, then `.jsonc`; the later file wins; inside a file
 * `servers` wins over flat). `docs` = [{name, doc}] (a missing file left out).
 */
export function resolvedEntry(docs) {
  let out;
  for (const name of FILES) {
    const d = docs.find((x) => x.name === name);
    if (!d) continue;
    const e = entriesIn(d.doc);
    const here = e.servers !== undefined ? e.servers : e.flat;
    if (here !== undefined) out = here;
  }
  return out;
}

/** Does an entry OpenCode would read start the planned server, and is it on? */
export function entryMatches(entry, launch) {
  if (!isObj(entry)) return false;
  const want = plannedEntry(launch);
  if (entry.type !== undefined && entry.type !== 'local') return false;
  if (!Array.isArray(entry.command) || entry.command.length !== want.command.length || !entry.command.every((x, k) => x === want.command[k])) return false;
  if (entry.disabled === true || entry.enabled === false) return false;
  const env = isObj(entry.environment) ? entry.environment : {};
  const wenv = want.environment || {};
  return Object.keys(wenv).every((k) => env[k] === wenv[k]);
}

// ─────────────────────────────────────────────────────────────────────────
// Reading the two files
// ─────────────────────────────────────────────────────────────────────────

/** One file: `{name, file, state, sha, bytes, text, bom, root, doc, reason}`. */
export function readOne(dir, name, { io, platform }) {
  const file = P(platform, dir).join(dir, name);
  const r = readExact(file, io, { platform });
  if (r.state === 'missing') return { name, file, state: 'missing', sha: ABSENT };
  if (r.state !== 'ok') return { name, file, state: 'cant-read', reason: r.reason || 'unopenable', sha: r.sha };
  const bom = hasBom(r.bytes);
  const text = decodeUtf8(bom ? r.bytes.subarray(3) : r.bytes);
  if (text === null) return { name, file, state: 'cant-read', reason: 'unreadable_text', sha: r.sha };
  if (!text.trim()) return { name, file, state: 'ok', empty: true, sha: r.sha, bytes: r.bytes, text, bom, root: null, doc: {} };
  let root;
  try { root = scanJsonc(text); } catch { return { name, file, state: 'cant-read', reason: 'invalid_json', sha: r.sha }; }
  if (root.type !== 'object') return { name, file, state: 'cant-read', reason: 'not_object', sha: r.sha };
  const doc = toValue(root);
  if (doc.mcp !== undefined && !isObj(doc.mcp)) return { name, file, state: 'cant-read', reason: 'servers_not_object', sha: r.sha };
  if (isObj(doc.mcp) && doc.mcp.servers !== undefined && !isObj(doc.mcp.servers)) return { name, file, state: 'cant-read', reason: 'servers_not_object', sha: r.sha };
  return { name, file, state: 'ok', sha: r.sha, bytes: r.bytes, text, bom, root, doc };
}

/** Both files of OpenCode's global config folder. */
export function readBoth(dir, ctx) { return FILES.map((n) => readOne(dir, n, ctx)); }

/** What OpenCode would resolve for my-curator from the folder, read now. `{state, entry}`. */
export function readResolved(dir, ctx) {
  const both = readBoth(dir, ctx);
  const bad = both.find((f) => f.state === 'cant-read');
  if (bad) return { state: 'cant-read', reason: bad.reason, file: bad.file };
  return { state: 'ok', entry: resolvedEntry(both.filter((f) => f.state === 'ok').map((f) => ({ name: f.name, doc: f.doc }))) };
}

// ─────────────────────────────────────────────────────────────────────────
// Edits, checked
// ─────────────────────────────────────────────────────────────────────────

function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
function deepEqual(a, b) { return JSON.stringify(canon(a)) === JSON.stringify(canon(b)); }
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (isObj(v)) return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
  return v;
}

/** The document we INTEND: `before` with our change applied (the structural reference). */
export function intended(before, { set, entry, dropServersIfEmpty }) {
  const d = clone(before) || {};
  if (!isObj(d.mcp)) { if (set) d.mcp = {}; }
  if (isObj(d.mcp)) {
    if (Object.hasOwn(d.mcp, SERVER)) delete d.mcp[SERVER];
    if (set) {
      if (!isObj(d.mcp.servers)) d.mcp.servers = {};
      d.mcp.servers[SERVER] = entry;
    } else if (isObj(d.mcp.servers) && Object.hasOwn(d.mcp.servers, SERVER)) {
      delete d.mcp.servers[SERVER];
      if (dropServersIfEmpty && Object.keys(d.mcp.servers).length === 0) delete d.mcp.servers;
    }
  }
  return d;
}

/**
 * The new text of one file. `set`: our entry goes in (the target); else our
 * entries come out (the other file). Returns `{text}` or `{reason}`.
 */
export function editText(f, { set, entry }) {
  if (f.state === 'missing' || f.empty) {
    if (!set) return { text: f.text || '' };
    const eol = f.text && /\r\n/.test(f.text) ? '\r\n' : '\n';
    const doc = { $schema: SCHEMA_URL, mcp: { servers: { [SERVER]: entry } } };
    return { text: JSON.stringify(doc, null, 2).split('\n').join(eol) + eol, created: true };
  }
  let text = f.text;
  const step = (fn) => { text = fn(text, scanJsonc(text)); };
  const mcpOf = (root) => propOf(root, 'mcp');
  // 1. A flat my-curator out (either file).
  for (let guard = 0; guard < 8; guard++) {
    const m = mcpOf(scanJsonc(text));
    const flat = m && m.value.type === 'object' ? propOf(m.value, SERVER) : null;
    if (!flat) break;
    step((t, root) => { const mm = mcpOf(root); return removeProp(t, mm.value, propOf(mm.value, SERVER)); });
  }
  const serversOf = (root) => { const m = mcpOf(root); return m && m.value.type === 'object' ? propOf(m.value, 'servers') : null; };
  let droppedServers = false;
  if (set) {
    const root = scanJsonc(text);
    const m = mcpOf(root);
    if (!m) step((t, r) => insertProp(t, r, 'mcp', { servers: { [SERVER]: entry } }));
    else {
      const s = serversOf(root);
      if (!s) step((t, r) => insertProp(t, mcpOf(r).value, 'servers', { [SERVER]: entry }));
      else {
        const ours = propOf(s.value, SERVER);
        if (ours) step((t, r) => replaceNode(t, propOf(serversOf(r).value, SERVER).value, entry));
        else step((t, r) => insertProp(t, serversOf(r).value, SERVER, entry));
      }
    }
  } else {
    for (let guard = 0; guard < 8; guard++) {
      const s = serversOf(scanJsonc(text));
      const ours = s ? propOf(s.value, SERVER) : null;
      if (!ours) break;
      if (s.value.props.length === 1 && s.value.props[0] === ours) {
        // The servers object held only ours: it goes with it.
        step((t, r) => { const mm = mcpOf(r); return removeProp(t, mm.value, propOf(mm.value, 'servers')); });
        droppedServers = true;
      } else step((t, r) => removeProp(t, serversOf(r).value, propOf(serversOf(r).value, SERVER)));
    }
  }
  // The guarantee: the parsed result is the old document with exactly our change.
  let after;
  try { after = parseJsonc(text); } catch { return { reason: 'structure_changed' }; }
  const want = intended(f.doc, { set, entry, dropServersIfEmpty: droppedServers });
  if (!deepEqual(after, want)) return { reason: 'structure_changed' };
  return { text };
}

/** The bytes for `text` in the file's own encoding (its BOM kept). */
function bytesOf(f, text) {
  const body = Buffer.from(text, 'utf8');
  return f.bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body;
}

// ─────────────────────────────────────────────────────────────────────────
// The plan and the write
// ─────────────────────────────────────────────────────────────────────────

/**
 * Plan OpenCode's connection. `dir` is OpenCode's global config folder
 * (absolute, verified by the location table); `createAllowed` only when
 * OpenCode is on this computer. Returns `[partialItem]` — the target first:
 *   {file, name, role: 'target'|'stray', action, reason?, basis, _next, diff}
 */
export function planOpenCode({ dir, launch, io, platform, createAllowed }) {
  const a = adapterFor('opencode');
  if (!a || !a.mcpConfig) return [{ role: 'target', action: 'refuse', reason: 'no_writer', basis: null }];
  const both = readBoth(dir, { io, platform });
  const bad = both.find((f) => f.state === 'cant-read');
  const entry = plannedEntry(launch);
  if (bad) return [{ role: 'target', file: bad.file, name: bad.name, action: 'refuse', reason: bad.reason, basis: bad.sha }];
  const [json, jsonc] = both;
  // The file that wins: .jsonc when it exists, else .json (created when neither does).
  const target = jsonc.state === 'ok' ? jsonc : json;
  const other = target === jsonc ? json : jsonc;
  const docs = both.filter((f) => f.state === 'ok').map((f) => ({ name: f.name, doc: f.doc }));
  const now = resolvedEntry(docs);
  const tEntries = target.state === 'ok' ? entriesIn(target.doc) : { servers: undefined, flat: undefined };
  const oEntries = other.state === 'ok' ? entriesIn(other.doc) : { servers: undefined, flat: undefined };
  const strayHere = oEntries.servers !== undefined || oEntries.flat !== undefined;
  const targetClean = tEntries.flat === undefined && tEntries.servers !== undefined && entryMatches(tEntries.servers, launch)
    && deepEqual(stripOwn(tEntries.servers), stripOwn(entry));
  const items = [];
  if (targetClean && !strayHere && entryMatches(now, launch)) {
    items.push({ role: 'target', file: target.file, name: target.name, action: 'none', basis: target.sha });
    return items;
  }
  if (target.state === 'missing' && !createAllowed) {
    return [{ role: 'target', file: target.file, name: target.name, action: 'refuse', reason: 'not_detected', basis: ABSENT }];
  }
  // Keep the person's own keys of an existing entry (a timeout, a cwd); ours replace the rest.
  const existing = isObj(tEntries.servers) ? tEntries.servers : isObj(tEntries.flat) ? tEntries.flat : null;
  const nextEntry = existing ? mergeEntry(existing, entry) : entry;
  if (targetClean) items.push({ role: 'target', file: target.file, name: target.name, action: 'none', basis: target.sha });
  else {
    const e = editText(target, { set: true, entry: nextEntry });
    if (e.reason) return [{ role: 'target', file: target.file, name: target.name, action: 'refuse', reason: e.reason, basis: target.sha }];
    items.push({
      role: 'target', file: target.file, name: target.name, action: existing ? 'update' : 'add', basis: target.sha,
      _next: bytesOf(target, e.text), _create: target.state === 'missing',
      kept: existing ? Object.keys(existing).filter((k) => !['type', 'command', 'environment', 'enabled', 'disabled'].includes(k)) : [],
      diff: { before: existing ? '(the current my-curator entry)' : null, after: JSON.stringify(plannedEntry(launch), null, 2) },
    });
  }
  if (strayHere) {
    const e = editText(other, { set: false });
    if (e.reason) items.push({ role: 'stray', file: other.file, name: other.name, action: 'refuse', reason: e.reason, basis: other.sha });
    else {
      items.push({
        role: 'stray', file: other.file, name: other.name, action: 'update', basis: other.sha, _next: bytesOf(other, e.text),
        diff: { before: '(an older my-curator entry)', after: null },
      });
    }
  }
  return items;
}

/** An entry without the keys this writer owns (for "is it already ours exactly"). */
function stripOwn(e) {
  const { type, command, environment } = e || {};
  return { type: type === undefined ? 'local' : type, command, ...(environment && Object.keys(environment).length ? { environment } : {}) };
}

/** The person's other keys kept; type/command/environment ours; `enabled:false`/`disabled` dropped. */
function mergeEntry(existing, entry) {
  const out = {};
  for (const [k, v] of Object.entries(existing)) {
    if (['type', 'command', 'environment', 'enabled', 'disabled'].includes(k)) continue;
    out[k] = v;
  }
  const env = { ...(isObj(existing.environment) ? existing.environment : {}), ...(entry.environment || {}) };
  return { ...entry, ...out, ...(Object.keys(env).length ? { environment: env } : {}) };
}

/** Execute one planned OpenCode item through the shared write. */
export function execOpenCode(item, ctx) {
  return replaceFile(item, item._next, (cur) => {
    // Re-scan the CURRENT bytes: the file must still be one this writer can read exactly.
    const name = item.fileName || (String(item.file).endsWith('.jsonc') ? 'opencode.jsonc' : 'opencode.json');
    const dir = P(ctx.platform, item.file).dirname(item.file);
    const f = readOne(dir, name, { io: ctx.io, platform: ctx.platform });
    if (f.state === 'cant-read') return { reason: f.reason };
    if (f.sha !== cur.sha) return { reason: 'config_changed' };
    return null;
  }, { ...ctx, newMode: 0o600 });
}

// ─────────────────────────────────────────────────────────────────────────
// v4.18.0 (P8b): Remove from this computer — the same text edit, every file
// ─────────────────────────────────────────────────────────────────────────

function masked(e) {
  if (!isObj(e)) return e;
  const out = { ...e };
  if (isObj(out.environment)) out.environment = Object.fromEntries(Object.keys(out.environment).map((k) => [k, '…']));
  return out;
}

/** The other server names OpenCode would read from one parsed document (names only). */
function othersIn(doc) {
  const mcp = isObj(doc) && isObj(doc.mcp) ? doc.mcp : null;
  if (!mcp) return [];
  const names = new Set(isObj(mcp.servers) ? Object.keys(mcp.servers) : []);
  for (const [k, v] of Object.entries(mcp)) if (k !== 'servers' && isObj(v)) names.add(k);
  names.delete(SERVER);
  return [...names];
}

/**
 * Plan taking my-curator OUT of BOTH of OpenCode's files (`mcp.servers` and
 * the flat `mcp`), by text offsets: comments and layout stay, and
 * `editText`'s guarantee holds (the parsed result is the old document minus
 * exactly our key). One item per file that names it; a file that cannot be
 * read exactly is refused (never guessed). → [partialItem].
 */
export function planOpenCodeRemove({ dir, io, platform }) {
  const both = readBoth(dir, { io, platform });
  const out = [];
  for (const f of both) {
    if (f.state === 'missing') continue;
    if (f.state === 'cant-read') { out.push({ file: f.file, name: f.name, action: 'refuse', reason: f.reason, basis: f.sha }); continue; }
    const e = entriesIn(f.doc);
    if (e.servers === undefined && e.flat === undefined) continue;
    const r = editText(f, { set: false });
    if (r.reason) { out.push({ file: f.file, name: f.name, action: 'refuse', reason: r.reason, basis: f.sha }); continue; }
    out.push({
      file: f.file, name: f.name, action: 'remove', basis: f.sha, _next: bytesOf(f, r.text),
      others: othersIn(f.doc),
      removedText: entryLines(masked(e.servers !== undefined ? e.servers : e.flat), SERVER),
    });
  }
  if (!out.length) {
    const t = both.find((f) => f.name === 'opencode.jsonc' && f.state === 'ok') || both[0];
    out.push({ file: t.file, name: t.name, action: 'none', basis: t.sha });
  }
  return out;
}
