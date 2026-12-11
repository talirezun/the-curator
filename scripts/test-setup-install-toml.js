#!/usr/bin/env node
/**
 * test-setup-install-toml.js — OFFLINE. The APPEND-ONLY TOML writer
 * (src/brain/setup-install/toml-append.js) for Codex's config.toml, on a real
 * disk inside a scratch fake home.
 *
 * What it proves, over 23 real-world-shaped config.toml fixtures:
 *   - every add: the old bytes are an EXACT PREFIX of the new, and the whole
 *     file parses (a test-only TOML reader, independent of the writer's own
 *     narrow one) with `mcp_servers.my-curator` equal to the launch line —
 *     Windows paths with backslashes and quotes, and the env table, included;
 *   - CRLF stays CRLF, a BOM stays, a file with no final newline gets one;
 *   - every refusal leaves the file byte-identical: any `my-curator` mention
 *     (table, quoted key, comment) → toml_has_entry; an entry already as
 *     planned → none; inline / dotted / array-of-tables `mcp_servers` →
 *     toml_shape_conflict; open multi-line string or array at the end, a NUL,
 *     invalid UTF-8, > 4 MiB → toml_unreadable;
 *   - Undo restores the exact old bytes, and refuses after a later edit;
 *   - M3: a plan whose bytes do not keep the current file as a prefix is
 *     refused, never written; M4: the my-curator mention refusal.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';
import { makeLocations } from './test-helpers/setup-locations-stub.js';

const REAL = snapshotReal();
const W = makeWorld('toml');
const { ok, eq, section, done } = counter();
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, executeSetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const T = await import('../src/brain/setup-install/toml-append.js');

const LOC = makeLocations();
const HOME = W.HOME;
const FILE = path.join(HOME, '.codex', 'config.toml');
mkdirSync(path.dirname(FILE), { recursive: true });
const sha = (b) => createHash('sha256').update(b).digest('hex');
const POSIX = { command: '/Applications/The Curator.app/Contents/Resources/mcp-launcher', args: ['--domains-path', '/Users/dana/My "Brain"'] };
const WIN = { command: 'C:\\Users\\dana\\AppData\\Local\\Programs\\The Curator\\The Curator.exe', args: ['C:\\Users\\dana\\AppData\\Local\\Programs\\The Curator\\resources\\app\\mcp\\server.js', '--domains-path', 'D:\\Notes\\"quoted"\\x'], env: { ELECTRON_RUN_AS_NODE: '1' } };
const input = (launch, o = {}) => ({ harness: 'codex', role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: HOME, env: {}, launch, locations: LOC, detected: { codex: true }, ...o });

// ── a test-only TOML reader (independent of the writer) ──────────────────
function parseToml(src) {
  const text = src.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const root = {};
  let cur = root;
  let i = 0;
  const err = (m) => { throw new Error(`toml: ${m} at ${i}`); };
  const ws = () => { while (text[i] === ' ' || text[i] === '\t') i++; };
  const nl = () => { for (;;) { ws(); if (text[i] === '#') { while (i < text.length && text[i] !== '\n') i++; } if (text[i] === '\n') { i++; continue; } break; } };
  const str = () => {
    if (text.startsWith('"""', i) || text.startsWith("'''", i)) { const q = text.slice(i, i + 3); const e = text.indexOf(q, i + 3); if (e < 0) err('open ml'); const v = text.slice(i + 3, e); i = e + 3; return v; }
    const q = text[i]; i++; let v = '';
    while (text[i] !== q) { if (text[i] === '\n' || i >= text.length) err('open str'); if (q === '"' && text[i] === '\\') { const c = text[i + 1]; const m = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\' }; if (c === 'u') { v += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16)); i += 6; continue; } if (!(c in m)) err('bad escape'); v += m[c]; i += 2; continue; } v += text[i++]; }
    i++; return v;
  };
  const key = () => { ws(); const parts = []; for (;;) { ws(); if (text[i] === '"' || text[i] === "'") parts.push(str()); else { const m = /^[A-Za-z0-9_-]+/.exec(text.slice(i)); if (!m) err('key'); parts.push(m[0]); i += m[0].length; } ws(); if (text[i] === '.') { i++; continue; } return parts; } };
  const val = () => {
    ws();
    if (text[i] === '"' || text[i] === "'") return str();
    if (text[i] === '[') { i++; const a = []; for (;;) { nl(); if (text[i] === ']') { i++; return a; } a.push(val()); nl(); if (text[i] === ',') { i++; continue; } nl(); if (text[i] !== ']') err('array'); } }
    if (text[i] === '{') { i++; const o = {}; ws(); if (text[i] === '}') { i++; return o; } for (;;) { const k = key(); if (text[i] !== '=') err('='); i++; set(o, k, val()); ws(); if (text[i] === ',') { i++; continue; } if (text[i] !== '}') err('inline'); i++; return o; } }
    const m = /^(true|false|[+-]?\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i)); if (!m) err('value'); i += m[0].length; return m[0] === 'true' ? true : m[0] === 'false' ? false : Number(m[0].replace(/_/g, ''));
  };
  const walk = (o, ks, make) => { let t = o; for (const k of ks) { if (t[k] === undefined) t[k] = make ? {} : undefined; if (Array.isArray(t[k])) t = t[k][t[k].length - 1]; else t = t[k]; if (typeof t !== 'object') err('not a table'); } return t; };
  const set = (o, ks, v) => { const t = walk(o, ks.slice(0, -1), true); const k = ks[ks.length - 1]; if (Object.hasOwn(t, k)) err(`dup ${k}`); t[k] = v; };
  const defined = new Set();
  for (;;) {
    nl(); if (i >= text.length) break;
    if (text[i] === '[') {
      const dbl = text[i + 1] === '['; i += dbl ? 2 : 1; const ks = key(); i += dbl ? 2 : 1;
      if (dbl) { const parent = walk(root, ks.slice(0, -1), true); const k = ks[ks.length - 1]; if (parent[k] === undefined) parent[k] = []; if (!Array.isArray(parent[k])) err('aot'); parent[k].push({}); cur = parent[k][parent[k].length - 1]; }
      else { const id = ks.join('\u0000'); if (defined.has(id)) err(`table twice ${ks.join('.')}`); defined.add(id); cur = walk(root, ks, true); }
      continue;
    }
    const ks = key(); if (text[i] !== '=') err('expected ='); i++; set(cur, ks, val());
    ws(); if (text[i] === '#') while (i < text.length && text[i] !== '\n') i++;
    if (i < text.length && text[i] !== '\n') err('trailing');
  }
  return root;
}

const FIXTURES = [
  ['empty file', ''],
  ['plain keys', 'model = "o3"\napproval_policy = "on-request"\n'],
  ['no trailing newline', 'model = "o3"'],
  ['CRLF', 'model = "o3"\r\n[profiles.fast]\r\nmodel = "o4-mini"\r\n'],
  ['BOM', '\uFEFFmodel = "o3"\n'],
  ['comments everywhere', '# top\nmodel = "o3" # trailing\n\n# [mcp_servers.commented] is only a comment\n[tui] # header comment\nnotifications = true\n'],
  ['an mcp_servers neighbour', '[mcp_servers.docs]\ncommand = "npx"\nargs = ["-y", "docs-mcp"]\n\n[mcp_servers.docs.env]\nTOKEN_NAME = "DOCS"\n'],
  ['an explicit [mcp_servers] table', '[mcp_servers]\n\n[mcp_servers.x]\ncommand = "x"\n'],
  ['a multi-line string holding header-like text', 'notes = """\n[mcp_servers.fake]\ncommand = "nope"\n"""\nmodel = "o3"\n'],
  ['literal strings and quoted keys', "path = 'C:\\tools\\x'\n\"weird key\" = 1\n[profiles.'a.b']\nmodel = \"o3\"\n"],
  ['arrays of tables elsewhere', '[[profiles.list]]\nname = "a"\n[[profiles.list]]\nname = "b"\n'],
  ['several blank lines at the end', 'model = "o3"\n\n\n'],
  ['a multi-line array, closed', 'trusted = [\n  "/a",\n  "/b",\n]\n'],
  ['inline table not named mcp_servers', 'shell_environment_policy = { inherit = "core" }\n'],
];
const REFUSED = [
  ['mentions my-curator in a comment', '# my-curator was here once\nmodel = "o3"\n', 'toml_has_entry'],
  ['a different my-curator table', '[mcp_servers.my-curator]\ncommand = "/old"\n', 'toml_has_entry'],
  ['a quoted my-curator key', '[mcp_servers."my-curator"]\ncommand = "/old"\nargs = []\n', 'toml_has_entry'],
  ['dotted mcp_servers keys', 'mcp_servers.docs.command = "npx"\n', 'toml_shape_conflict'],
  ['inline mcp_servers', 'mcp_servers = { docs = { command = "npx" } }\n', 'toml_shape_conflict'],
  ['array of tables mcp_servers', '[[mcp_servers]]\nname = "x"\n', 'toml_shape_conflict'],
  ['ends inside a multi-line string', 'notes = """\nunfinished\n', 'toml_unreadable'],
  ['ends inside an array', 'trusted = [\n  "/a",\n', 'toml_unreadable'],
  ['a NUL byte', 'model = "o3"\u0000\n', 'toml_unreadable'],
];

async function applyFile(bytes, launch) {
  writeFileSync(FILE, bytes);
  const inp = input(launch);
  const preview = planSetup(inp);
  const res = await applySetup(inp, {}, { expectBasis: preview.basis });
  return { preview, res, after: readFileSync(FILE) };
}

section('§1 adds: prefix guarantee, whole file parses, entry equal to the launch line');
let undoRun = null;
for (const [name, text] of FIXTURES) {
  for (const [lname, launch] of [['POSIX', POSIX], ['Windows', WIN]]) {
    const old = Buffer.from(text, 'utf8');
    const { preview, res, after } = await applyFile(old, launch);
    const it = preview.items[0];
    ok(`${name} (${lname}): add by toml-append`, it.method === 'toml-append' && it.action === 'add' && res.results[0].outcome === 'written', `${it.method} ${it.action} ${it.reason} ${res.results[0].outcome}`);
    ok(`${name} (${lname}): old bytes are an exact prefix`, after.subarray(0, old.length).equals(old));
    let doc = null;
    try { doc = parseToml(after.toString('utf8')); } catch (e) { doc = e; }
    ok(`${name} (${lname}): the whole file parses`, !(doc instanceof Error), doc instanceof Error ? doc.message : '');
    if (!(doc instanceof Error)) {
      const e = doc.mcp_servers && doc.mcp_servers['my-curator'];
      eq(`${name} (${lname}): entry = launch line`, e && { command: e.command, args: e.args, env: e.env }, { command: launch.command, args: launch.args, env: launch.env });
    }
    const r = T.readTomlServer(after.toString('utf8'));
    ok(`${name} (${lname}): the writer's narrow reader agrees`, r.found && r.entry && T.tomlEntryMatches(r.entry, launch));
    if (text.includes('\r\n')) ok(`${name} (${lname}): CRLF stays CRLF`, !/[^\r]\n/.test(after.toString('utf8')));
    if (text.startsWith('\uFEFF')) ok(`${name} (${lname}): BOM kept`, after[0] === 0xef && after[1] === 0xbb);
    if (name === 'plain keys' && lname === 'POSIX') undoRun = { runId: res.runId, old, after };
  }
}

section('§2 refusals leave the file byte-identical');
for (const [name, text, code] of REFUSED) {
  const old = Buffer.from(text, 'utf8');
  const { preview, res, after } = await applyFile(old, POSIX);
  eq(`${name} → ${code}`, [preview.items[0].action, preview.items[0].reason], ['refuse', code]);
  ok(`${name}: byte-identical`, after.equals(old));
  eq(`${name}: nothing executed`, res.results[0].outcome, 'refused');
}
{
  const bad = Buffer.concat([Buffer.from('model = "'), Buffer.from([0xc3, 0x28]), Buffer.from('"\n')]);
  const { preview, after } = await applyFile(bad, POSIX);
  eq('invalid UTF-8 → toml_unreadable', preview.items[0].reason, 'toml_unreadable');
  ok('invalid UTF-8: byte-identical', after.equals(bad));
  const big = Buffer.alloc(4 * 1024 * 1024 + 10, 0x61);
  const b = await applyFile(big, POSIX);
  eq('> 4 MiB → toml_unreadable', b.preview.items[0].reason, 'toml_unreadable');
  // An entry already exactly as planned: none.
  const mine = Buffer.from(`model = "o3"\n\n${T.ourTableLines(POSIX).join('\n')}\n`);
  const m = await applyFile(mine, POSIX);
  eq('our table already as planned → none, unchanged', [m.preview.items[0].action, m.res.results[0].outcome], ['none', 'unchanged']);
  ok('none: byte-identical', m.after.equals(mine));
  // A missing file is created only when Codex is on this computer.
  rmSync(FILE);
  const nd = planSetup(input(POSIX, { detected: {} }));
  eq('missing file, Codex not found → not_detected', nd.items[0].reason, 'not_detected');
  const cr = await applySetup(input(POSIX), {}, { expectBasis: planSetup(input(POSIX)).basis });
  eq('missing file, Codex found → created', cr.results[0].outcome, 'created');
}

section('§3 Undo removes exactly the appended bytes');
{
  writeFileSync(FILE, 'model = "o3"\n');
  const inp = input(POSIX);
  const res = await applySetup(inp, {}, { expectBasis: planSetup(inp).basis });
  const u = planUndo(res.runId, { home: HOME, platform: 'darwin' });
  eq('undo preview: restore, ok', [u.ok, u.items[0].action], [true, 'restore']);
  const r = await executeUndo(res.runId, { home: HOME, platform: 'darwin' }, { expectBasis: u.basis });
  eq('undo: restored', [r.ok, r.results[0].outcome], [true, 'restored']);
  eq('undo: the exact old bytes', readFileSync(FILE, 'utf8'), 'model = "o3"\n');
  eq('a second undo is refused already_undone', planUndo(res.runId, { home: HOME, platform: 'darwin' }).reason, 'already_undone');
  const res2 = await applySetup(inp, {}, { expectBasis: planSetup(inp).basis });
  writeFileSync(FILE, `${readFileSync(FILE, 'utf8')}# edited after\n`);
  const u2 = planUndo(res2.runId, { home: HOME, platform: 'darwin' });
  eq('undo after a later edit → changed_since, nothing offered', [u2.ok, u2.refusals[0].reason], [false, 'changed_since']);
  const r2 = await executeUndo(res2.runId, { home: HOME, platform: 'darwin' });
  eq('executeUndo refuses too', [r2.ok, r2.reason], [false, 'changed_since']);
  ok('the edited file is untouched', readFileSync(FILE, 'utf8').endsWith('# edited after\n'));
}

section('§4 guards: M3 prefix, M4 my-curator mention');
{
  writeFileSync(FILE, 'model = "o3"\n');
  const plan = planSetup(input(POSIX));
  // A tampered plan: the bytes to write no longer keep the current file as a prefix.
  plan.items = plan.items.map((it) => ({ ...it, _next: Buffer.concat([Buffer.from('model = "o4"\n'), it._append]) }));
  const r = await executeSetup(plan);
  eq('M3: refused structure_changed', [r.results[0].outcome, r.results[0].reason], ['refused', 'structure_changed']);
  eq('M3: byte-identical', readFileSync(FILE, 'utf8'), 'model = "o3"\n');
  eq('M4: a comment naming my-curator refuses', T.tomlRefusal(Buffer.from('# see my-curator\n')), 'toml_has_entry');
  eq('M4: a dotted key naming my-curator refuses', T.tomlRefusal(Buffer.from('mcp_servers."my-curator".command = "x"\n')), 'toml_has_entry');
  // Audit L2: the name spelled with a TOML escape is still a mention.
  for (const [name, text] of [
    ['\\u002d', '[mcp_servers."my\\u002dcurator"]\ncommand = "x"\n'],
    ['\\u006D (upper hex)', '[mcp_servers."\\u006Dy-curator"]\ncommand = "x"\n'],
    ['\\U0000002D', '[mcp_servers."my\\U0000002Dcurator"]\ncommand = "x"\n'],
    ['\\x2d (TOML 1.1)', '[mcp_servers."my\\x2dcurator"]\ncommand = "x"\n'],
    ['a dotted key with an escape', 'mcp_servers."my\\u002Dcurator".command = "x"\n'],
  ]) eq(`L2: an escaped name (${name}) refuses toml_has_entry`, T.tomlRefusal(Buffer.from(text)), 'toml_has_entry');
  writeFileSync(FILE, '[mcp_servers."my\\u002dcurator"]\ncommand = "x"\n');
  const esc = readFileSync(FILE);
  const pl = planSetup(input(POSIX));
  eq('L2: planned as a refusal, never an append', [pl.items[0].action, pl.items[0].reason], ['refuse', 'toml_has_entry']);
  await executeSetup(pl);
  ok('L2: the file is byte-identical', readFileSync(FILE).equals(esc));
  eq('L2: an out-of-range escape is not a mention (and does not throw)', T.tomlRefusal(Buffer.from('x = "\\U0011FFFF"\n')), null);
  eq('escapes: control characters', T.tomlBasic('a\tb\u0001"\\'), '"a\\tb\\u0001\\"\\\\"');
}

const problems = realHomeProblems(REAL);
ok('the real home is untouched', problems.length === 0, problems.join('; '));
done('test-setup-install-toml');
