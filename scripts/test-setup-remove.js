#!/usr/bin/env node
/**
 * test-setup-remove.js — OFFLINE. v4.18.0 (P8b) "Remove from this computer":
 * Connect's exact reverse through the SAME installer (planRemove → applyRemove
 * → one `remove` run → ONE Undo), for every harness the installer can write,
 * in a fake home with FAKE vendor binaries (never a real `claude` or `agy`).
 *
 *   §1 Claude Code: ONLY `claude mcp remove --scope user my-curator` (argv
 *      recorded); the other servers stay; the skills come out when no other
 *      connected harness reads ~/.claude/skills; Undo re-adds the EXACT removed
 *      values (`claude mcp add … --env …`) from the run's 0600 copy, and puts
 *      the skill folders back byte-identical; the run row holds no env value
 *   §2 the Claude app (JSON): only our key goes (an emptied map is KEPT); the
 *      rest is byte-identical; Undo byte-identical; refused while the app runs;
 *      uploaded skills are a line, never a write
 *   §3 Codex (TOML): the exact-block cut — prefix + suffix byte-identical, at the
 *      end and in the middle; a comment in the block / a mention elsewhere is
 *      refused and the file is untouched; Undo byte-identical
 *   §4 OpenCode: both opencode.json and opencode.jsonc (flat and servers),
 *      comments kept, other servers kept; Undo byte-identical for both
 *   §5 Antigravity: `agy mcp remove my-curator` where a vetted agy exists, else
 *      the JSON writer; an also-read file naming it is refused, never written
 *   §6 compare-and-swap: a file (or entry, or skill folder) that moved after the
 *      preview is refused `config_changed` and left as it now is
 *   §7 skills: kept while another CONNECTED harness reads the folder; an edited
 *      copy is kept; Undo refused `changed_since` once the entry is back
 *   §8 removedHarnesses: removed → listed; undone → not; a newer Connect → not
 *   §9 a custom harness (Cursor) has no writer: nothing is planned to change
 * and the real home is untouched.
 */
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeWorld, snapshotReal, realHomeProblems, counter } from './test-helpers/setup-install-world.js';

const REAL = snapshotReal();
const W = makeWorld('remove');
const { ok, eq, section, done } = counter();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_SRC = path.join(ROOT, 'skills');
const { planRemove } = await import('../src/brain/setup-install/plan.js');
const { applyRemove, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const { removedHarnesses, readRuns } = await import('../src/brain/setup-install/runs.js');
const { appendBytesFor } = await import('../src/brain/setup-install/toml-append.js');
const { getSetupRunsPath } = await import('../src/brain/paths.js');

const HOME = W.HOME;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const shaOf = (f) => sha(readFileSync(f));
const J = (o) => JSON.stringify(o, null, 2);

// ── fake vendor binaries (node scripts, absolute shebang; they record argv) ──
const FAKE = `#!${process.execPath}
const fs = require('fs'); const path = require('path');
const self = __filename; const argv = process.argv.slice(2);
fs.appendFileSync(self + '.log', JSON.stringify(argv) + '\\n');
const mode = fs.existsSync(self + '.mode') ? fs.readFileSync(self + '.mode', 'utf8').trim() : 'ok';
if (mode === 'fail') { process.stderr.write('boom\\n'); process.exit(3); }
const kind = path.basename(self);
const home = process.env.HOME;
const file = kind === 'claude' ? path.join(home, '.claude.json') : path.join(home, '.gemini', 'config', 'mcp_config.json');
const doc = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
doc.mcpServers = doc.mcpServers || {};
const dd = argv.indexOf('--');
if (argv[1] === 'remove') delete doc.mcpServers[argv[argv.length - 1]];
else {
  const name = kind === 'claude' ? argv[6] : argv[dd - 1];
  const env = {}; for (let k = 0; k < dd; k++) if (argv[k] === '--env' || argv[k] === '-e') { const [a, ...b] = argv[k + 1].split('='); env[a] = b.join('='); }
  doc.mcpServers[name] = kind === 'claude' ? { type: 'stdio', command: argv[dd + 1], args: argv.slice(dd + 2), env } : { command: argv[dd + 1], args: argv.slice(dd + 2), ...(Object.keys(env).length ? { env } : {}) };
}
fs.writeFileSync(file, JSON.stringify(doc, null, 2));
`;
function fake(name) {
  const p = path.join(W.BIN, name);
  writeFileSync(p, FAKE);
  chmodSync(p, 0o755);
  return p;
}
const CLAUDE = fake('claude');
const AGY = fake('agy');
const calls = (p) => (existsSync(`${p}.log`) ? readFileSync(`${p}.log`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const clearCalls = (p) => rmSync(`${p}.log`, { force: true });
const clis = { byBin: { claude: CLAUDE, agy: AGY, codex: null, opencode: null } };
const undoCtx = { platform: 'darwin', home: HOME, env: {}, clis };

const input = (h, o = {}) => ({ harness: h, platform: 'darwin', home: HOME, env: {}, clis, skillsSource: SKILLS_SRC, connected: [], running: { 'claude-desktop': { checked: true, running: false } }, ...o });
async function remove(h, o = {}) {
  const inp = input(h, o);
  const preview = planRemove(inp);
  const res = await applyRemove(inp, {}, { expectBasis: preview.basis });
  return { preview, res };
}
async function undo(runId) {
  const p = planUndo(runId, undoCtx);
  if (!p.ok) return { plan: p, res: null };
  return { plan: p, res: await executeUndo(runId, undoCtx, { expectBasis: p.basis }) };
}
function treeSig(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const n of (existsSync(d) ? readdirSync(d).sort() : [])) {
      const a = path.join(d, n);
      if (statSync(a).isDirectory()) walk(a, `${rel}/${n}`); else out.push(`${rel}/${n}:${shaOf(a)}`);
    }
  };
  walk(dir, '');
  return out.join('\n');
}
function putSkills(root) {
  for (const n of ['my-curator', 'curator-continuity']) {
    rmSync(path.join(root, n), { recursive: true, force: true });
    mkdirSync(root, { recursive: true });
    cpSync(path.join(SKILLS_SRC, n), path.join(root, n), { recursive: true });
  }
}

// ═══════════════════════════════════════════════════════════════════════
section('§1 Claude Code: only `claude mcp remove --scope user my-curator`; Undo re-adds the exact values');
const CLAUDE_JSON = path.join(HOME, '.claude.json');
const CC_SKILLS = path.join(HOME, '.claude', 'skills');
const ENTRY = { type: 'stdio', command: '/Applications/The Curator.app/Contents/MacOS/node', args: ['/Applications/The Curator.app/Contents/Resources/mcp/server.js'], env: { CURATOR_SECRET_TEST: 'planted-value-7731' } };
{
  const others = { github: { type: 'stdio', command: 'gh-mcp', args: ['--x'], env: {} }, linear: { type: 'http', url: 'https://mcp.linear.app' }, playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp'], env: {} } };
  const state = { numStartups: 9, projects: { '/p': { mcpServers: { 'my-curator': { command: 'project-scope-not-ours' } } } }, mcpServers: { ...others, 'my-curator': ENTRY } };
  writeFileSync(CLAUDE_JSON, J(state));
  const before = readFileSync(CLAUDE_JSON);
  putSkills(CC_SKILLS);
  const skillsBefore = treeSig(CC_SKILLS);
  clearCalls(CLAUDE);
  const { preview, res } = await remove('claude-code');
  const mcp = preview.items.find((i) => i.part === 'mcp');
  eq('planned: vendor-remove, remove', [mcp.method, mcp.action], ['vendor-remove', 'remove']);
  eq('the preview names the other servers (names only)', mcp.others, ['github', 'linear', 'playwright']);
  ok('the preview never shows an env VALUE', !String(mcp.removedText).includes('planted-value-7731') && String(mcp.removedText).includes('CURATOR_SECRET_TEST'));
  eq('the Pro command is the exact remove', mcp.command, 'claude mcp remove --scope user my-curator');
  eq('two skill folders planned to come out (nobody else reads ~/.claude/skills)', preview.items.filter((i) => i.part === 'skills').map((i) => [i.skillName, i.action]), [['my-curator', 'remove'], ['curator-continuity', 'remove']]);
  ok('applied, one run', res.ok && !!res.runId);
  eq('argv EXACTLY: mcp remove --scope user my-curator (one call)', calls(CLAUDE), [['mcp', 'remove', '--scope', 'user', 'my-curator']]);
  const after = JSON.parse(readFileSync(CLAUDE_JSON, 'utf8'));
  eq('our user-scope entry is gone', Object.hasOwn(after.mcpServers, 'my-curator'), false);
  eq('the other servers stay, exactly', after.mcpServers, others);
  eq('a project-scope my-curator is not ours and stays', after.projects['/p'].mcpServers['my-curator'], { command: 'project-scope-not-ours' });
  ok('both skill folders are gone', !existsSync(path.join(CC_SKILLS, 'my-curator')) && !existsSync(path.join(CC_SKILLS, 'curator-continuity')));
  const r = res.results.find((x) => x.part === 'mcp');
  ok('the vendor file was backed up first (original bytes)', r.backup && readFileSync(r.backup).equals(before));
  ok('the removed entry is kept 0600 in the run folder', r.entryCopy && (statSync(r.entryCopy).mode & 0o777) === 0o600 && JSON.parse(readFileSync(r.entryCopy, 'utf8')).env.CURATOR_SECRET_TEST === 'planted-value-7731');
  ok('the run row never holds the env value', !readFileSync(getSetupRunsPath(), 'utf8').includes('planted-value-7731'));
  eq('the run is kind remove', readRuns().rows.find((x) => x.runId === res.runId).kind, 'remove');
  ok('removedHarnesses lists it', removedHarnesses().has('claude-code'));
  // Undo
  clearCalls(CLAUDE);
  const u = await undo(res.runId);
  ok('undo planned (all or nothing)', u.plan.ok, JSON.stringify(u.plan.refusals));
  ok('undo done', u.res && u.res.ok && u.res.complete);
  eq('Undo ran the vendor add with the EXACT kept values', calls(CLAUDE), [['mcp', 'add', '--transport', 'stdio', '--scope', 'user', 'my-curator', '--env', 'CURATOR_SECRET_TEST=planted-value-7731', '--', ENTRY.command, ...ENTRY.args]]);
  ok('~/.claude.json byte-identical after Undo', readFileSync(CLAUDE_JSON).equals(before));
  eq('the skill folders byte-identical after Undo', treeSig(CC_SKILLS), skillsBefore);
  ok('removedHarnesses no longer lists it', !removedHarnesses().has('claude-code'));
  const again = planUndo(res.runId, undoCtx);
  eq('a second Undo is refused already_undone', again.reason, 'already_undone');
}

section('§1b Claude Code: entry absent → nothing to change; entry with keys a re-add would drop → refused');
{
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { github: { command: 'gh' } } }));
  rmSync(CC_SKILLS, { recursive: true, force: true });
  const p = planRemove(input('claude-code'));
  eq('nothing of ours: no write', [p.writes, p.items.map((i) => i.action)], [false, ['none']]);
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { 'my-curator': { ...ENTRY, timeout: 9000 } } }));
  const q = planRemove(input('claude-code'));
  const m = q.items[0];
  eq('own keys → remove_own_keys, naming the key', [m.action, m.reason, m.dropped], ['refuse', 'remove_own_keys', ['timeout']]);
  const noBin = planRemove(input('claude-code', { clis: { byBin: {} } }));
  eq('no vetted claude → by hand, with the exact command', [noBin.items[0].reason, noBin.items[0].words.simple.endsWith('claude mcp remove --scope user my-curator')], ['remove_by_hand', true]);
}

// ═══════════════════════════════════════════════════════════════════════
section('§2 the Claude app: only our key goes; the rest byte-identical; Undo byte-identical');
const APP = path.join(HOME, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
{
  mkdirSync(path.dirname(APP), { recursive: true });
  const doc = { globalShortcut: 'Cmd+Shift+Space', mcpServers: { github: { command: 'gh', args: ['mcp'] }, 'my-curator': { command: '/x/node', args: ['/x/server.js'] }, playwright: { command: 'npx', args: ['@playwright/mcp'] } }, preferences: { theme: 'dark' } };
  writeFileSync(APP, J(doc));
  const before = readFileSync(APP);
  const running = planRemove(input('claude-desktop', { running: { 'claude-desktop': { checked: true, running: true } } }));
  eq('refused while the Claude app runs', [running.items[0].action, running.items[0].reason], ['refuse', 'claude_app_running']);
  const { preview, res } = await remove('claude-desktop');
  eq('json-remove, remove; others named', [preview.items[0].method, preview.items[0].action, preview.items[0].others], ['json-remove', 'remove', ['github', 'playwright']]);
  eq('uploaded skills: a line, never a write', preview.items.filter((i) => i.part === 'skills').map((i) => [i.action, i.reason]), [['keep', 'skills_upload']]);
  ok('the skills line points to Customize › Skills', /Customize › Skills/.test(preview.items.find((i) => i.part === 'skills').words.simple));
  const want = { ...doc, mcpServers: { github: doc.mcpServers.github, playwright: doc.mcpServers.playwright } };
  ok('written, and the file is exactly the old one minus our key', res.ok && readFileSync(APP, 'utf8') === J(want));
  const oldLines = before.toString('utf8').split('\n');
  const newLines = readFileSync(APP, 'utf8').split('\n');
  const gone = oldLines.filter((l) => !newLines.includes(l));
  ok('every line of the new file is an old line, in order; only our entry\'s lines are gone', newLines.every((l, i, a) => oldLines.indexOf(l, i ? oldLines.indexOf(a[i - 1]) + 1 : 0) !== -1) && gone.length > 0 && gone.every((l) => /my-curator|\/x\//.test(l)), JSON.stringify(gone));
  const u = await undo(res.runId);
  ok('Undo byte-identical', u.res && u.res.ok && readFileSync(APP).equals(before));
  // Only ours in the map: the emptied map is kept.
  writeFileSync(APP, J({ mcpServers: { 'my-curator': { command: '/x/node' } } }));
  const solo = await remove('claude-desktop');
  eq('an emptied mcpServers map is KEPT (only our key changes)', JSON.parse(readFileSync(APP, 'utf8')), { mcpServers: {} });
  await undo(solo.res.runId);
  // Audit m4: a hand-formatted file (another server on one line, an escape, tabs, CRLF, a BOM):
  // only our key's span is cut; every other byte is kept.
  for (const [name, text] of [
    ['one-line other', '{\n  "mcpServers": {\n    "other": { "command": "x", "args": ["a"] },\n    "my-curator": { "command": "node", "args": ["s.js"] }\n  },\n  "theme": "dark"\n}\n'],
    ['escape', '{\n  "mcpServers": {\n    "other": {"command": "caf\\u00e9", "args": ["a\\/b"]},\n    "my-curator": {"command": "node"}\n  }\n}\n'],
    ['tabs + CRLF + BOM', '\ufeff{\r\n\t"mcpServers": {\r\n\t\t"my-curator": {"command": "node"},\r\n\t\t"other": {"command": "x"}\r\n\t}\r\n}\r\n'],
  ]) {
    writeFileSync(APP, text);
    const r = await remove('claude-desktop');
    const after = readFileSync(APP, 'utf8');
    const expected = text.replace(/\n    "my-curator": \{[^\n]*\}(?=\n)/, '').replace(/,(\n  \})/, '$1').replace(/\t\t"my-curator": \{"command": "node"\},\r\n/, '');
    ok(`m4 ${name}: only our key's span is cut, every other byte kept`, r.res && r.res.ok && after === expected, JSON.stringify([after, expected]));
    await undo(r.res.runId);
    ok(`m4 ${name}: Undo byte-identical`, readFileSync(APP, 'utf8') === text);
  }
}

// ═══════════════════════════════════════════════════════════════════════
section('§3 Codex: the exact-block cut; prefix + suffix byte-identical');
const TOML = path.join(HOME, '.codex', 'config.toml');
const LAUNCH = { command: '/Applications/The Curator.app/Contents/MacOS/node', args: ['/Applications/The Curator.app/Contents/Resources/mcp/server.js'], env: { ELECTRON_RUN_AS_NODE: '1' } };
{
  mkdirSync(path.dirname(TOML), { recursive: true });
  const head = 'model = "o3"\n# my settings\n\n[mcp_servers.github]\ncommand = "gh"\nargs = ["mcp"]\n';
  const whole = Buffer.concat([Buffer.from(head), appendBytesFor(Buffer.from(head), LAUNCH)]);
  writeFileSync(TOML, whole);
  const { preview, res } = await remove('codex');
  const m = preview.items[0];
  eq('toml-cut, remove; others named', [m.method, m.action, m.others], ['toml-cut', 'remove', ['github']]);
  ok('the preview masks the env value', !m.removedText.includes('"1"') && m.removedText.includes('ELECTRON_RUN_AS_NODE'));
  ok('at the end: the file is EXACTLY what it was before Connect appended', res.ok && readFileSync(TOML, 'utf8') === head);
  const u = await undo(res.runId);
  ok('Undo byte-identical', u.res && u.res.ok && readFileSync(TOML).equals(whole));
  // In the middle, CRLF, and a BOM.
  const tail = '\r\n[mcp_servers.linear]\r\ncommand = "linear"\r\n';
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const head2 = 'model = "o3"\r\n';
  const mid = Buffer.concat([bom, Buffer.from(head2), appendBytesFor(Buffer.from(head2), LAUNCH), Buffer.from(tail)]);
  writeFileSync(TOML, mid);
  const r2 = await remove('codex');
  ok('in the middle (CRLF, BOM): prefix + suffix byte-identical', r2.res.ok && readFileSync(TOML).equals(Buffer.concat([bom, Buffer.from(head2 + tail)])));
  const u2 = await undo(r2.res.runId);
  ok('Undo byte-identical (middle)', u2.res && u2.res.ok && readFileSync(TOML).equals(mid));
  // Refusals: a comment inside our block; a mention elsewhere.
  const commented = head + '\n[mcp_servers.my-curator]\n# mine\ncommand = "x"\n';
  writeFileSync(TOML, commented);
  const c1 = planRemove(input('codex'));
  eq('a comment inside the block → by hand', [c1.items[0].action, c1.items[0].reason], ['refuse', 'toml_remove_by_hand']);
  ok('the preview shows the lines to delete', /my-curator/.test(c1.items[0].removedText || ''));
  const elsewhere = head + '\n[mcp_servers.my-curator]\ncommand = "x"\n\n[profiles.p]\nnote = "uses my-curator"\n';
  writeFileSync(TOML, elsewhere);
  const c2 = await remove('codex');
  eq('a mention elsewhere → refused, the file untouched', [c2.preview.items[0].reason, readFileSync(TOML, 'utf8') === elsewhere, c2.res.runId], ['toml_remove_by_hand', true, null]);
}

// ═══════════════════════════════════════════════════════════════════════
section('§4 OpenCode: both files, comments and other servers kept; Undo byte-identical');
const OC = path.join(HOME, '.config', 'opencode');
{
  mkdirSync(OC, { recursive: true });
  const json = '{\n  "$schema": "https://opencode.ai/config.json",\n  "mcp": {\n    "my-curator": { "type": "local", "command": ["/old/node", "/old/server.js"] },\n    "context7": { "type": "remote", "url": "https://mcp.context7.com/mcp" }\n  }\n}\n';
  const jsonc = '// my OpenCode settings\n{\n  "theme": "opencode", // keep\n  "mcp": {\n    "servers": {\n      "github": { "type": "local", "command": ["gh", "mcp"] },\n      "my-curator": {\n        "type": "local",\n        "command": ["/x/node", "/x/server.js"],\n        "environment": { "ELECTRON_RUN_AS_NODE": "1" }\n      },\n    },\n  },\n}\n';
  writeFileSync(path.join(OC, 'opencode.json'), json);
  writeFileSync(path.join(OC, 'opencode.jsonc'), jsonc);
  const { preview, res } = await remove('opencode');
  const m = preview.items.filter((i) => i.part === 'mcp');
  eq('one remove per file that names it', m.map((i) => [i.fileName, i.method, i.action]), [['opencode.json', 'opencode-merge', 'remove'], ['opencode.jsonc', 'opencode-merge', 'remove']]);
  const a = readFileSync(path.join(OC, 'opencode.json'), 'utf8');
  const b = readFileSync(path.join(OC, 'opencode.jsonc'), 'utf8');
  ok('opencode.json: the flat entry gone, context7 line byte-identical', res.ok && !a.includes('my-curator') && a.includes('    "context7": { "type": "remote", "url": "https://mcp.context7.com/mcp" }\n'));
  ok('opencode.jsonc: comments kept, github line byte-identical, ours gone', b.startsWith('// my OpenCode settings\n') && b.includes('"theme": "opencode", // keep') && b.includes('      "github": { "type": "local", "command": ["gh", "mcp"] },\n') && !b.includes('my-curator'));
  const u = await undo(res.runId);
  ok('Undo: both files byte-identical', u.res && u.res.ok && readFileSync(path.join(OC, 'opencode.json'), 'utf8') === json && readFileSync(path.join(OC, 'opencode.jsonc'), 'utf8') === jsonc);
}

// ═══════════════════════════════════════════════════════════════════════
section('§5 Antigravity: `agy mcp remove my-curator` where agy is vetted, else the JSON writer');
const AG = path.join(HOME, '.gemini', 'config', 'mcp_config.json');
{
  mkdirSync(path.dirname(AG), { recursive: true });
  const doc = { mcpServers: { github: { command: 'gh', args: ['mcp'] }, 'my-curator': { command: '/x/node', args: ['/x/server.js'] } } };
  writeFileSync(AG, J(doc));
  const before = readFileSync(AG);
  clearCalls(AGY);
  const { preview, res } = await remove('antigravity');
  eq('vendor-remove with agy', [preview.items[0].method, preview.items[0].action], ['vendor-remove', 'remove']);
  eq('argv: mcp remove my-curator', calls(AGY), [['mcp', 'remove', 'my-curator']]);
  eq('github stays', JSON.parse(readFileSync(AG, 'utf8')).mcpServers, { github: doc.mcpServers.github });
  const u = await undo(res.runId);
  ok('Undo (agy mcp add) byte-identical', u.res && u.res.ok && readFileSync(AG).equals(before), JSON.stringify(u.plan.refusals));
  // No agy: the JSON writer.
  const noAgy = await remove('antigravity', { clis: { byBin: { claude: CLAUDE } } });
  eq('no vetted agy → json-remove', [noAgy.preview.items[0].method, noAgy.res.ok], ['json-remove', true]);
  const u2 = planUndo(noAgy.res.runId, { ...undoCtx, clis: { byBin: {} } });
  ok('Undo of the JSON remove needs no vendor', u2.ok && (await executeUndo(noAgy.res.runId, { ...undoCtx, clis: { byBin: {} } }, { expectBasis: u2.basis })).ok && readFileSync(AG).equals(before));
  // An also-read file naming it is refused, never written.
  const also = path.join(HOME, '.gemini', 'antigravity', 'mcp_config.json');
  mkdirSync(path.dirname(also), { recursive: true });
  writeFileSync(also, J({ mcpServers: { 'my-curator': { command: 'z' } } }));
  const alsoBytes = readFileSync(also);
  const r3 = await remove('antigravity');
  const it = r3.preview.items.find((i) => i.reason === 'also_read_entry');
  ok('the also-read file is said and refused', !!it && it.action === 'refuse');
  ok('the also-read file is untouched', readFileSync(also).equals(alsoBytes));
  await undo(r3.res.runId);
  rmSync(path.dirname(also), { recursive: true, force: true });
}

// ═══════════════════════════════════════════════════════════════════════
section('§6 compare-and-swap: a target that moved after the preview is refused and left as it is');
{
  // JSON
  writeFileSync(APP, J({ mcpServers: { 'my-curator': { command: '/x' }, a: { command: 'a' } } }));
  const p1 = planRemove(input('claude-desktop'));
  writeFileSync(APP, J({ mcpServers: { 'my-curator': { command: '/x' }, a: { command: 'a' }, b: { command: 'b' } } }));
  const moved = readFileSync(APP);
  const r1 = await applyRemove(input('claude-desktop'), {}, { expectBasis: p1.basis });
  eq('Claude app: config_changed, file as the person left it', [r1.results[0].outcome, r1.results[0].reason, readFileSync(APP).equals(moved)], ['refused', 'config_changed', true]);
  // TOML
  writeFileSync(TOML, Buffer.concat([Buffer.from('a = 1\n'), appendBytesFor(Buffer.from('a = 1\n'), LAUNCH)]));
  const p2 = planRemove(input('codex'));
  writeFileSync(TOML, readFileSync(TOML, 'utf8') + '\n[mcp_servers.new]\ncommand = "n"\n');
  const moved2 = readFileSync(TOML);
  const r2 = await applyRemove(input('codex'), {}, { expectBasis: p2.basis });
  eq('Codex: config_changed, untouched', [r2.results[0].reason, readFileSync(TOML).equals(moved2)], ['config_changed', true]);
  // OpenCode
  writeFileSync(path.join(OC, 'opencode.json'), '{ "mcp": { "my-curator": { "type": "local", "command": ["x"] } } }\n');
  rmSync(path.join(OC, 'opencode.jsonc'));
  const p3 = planRemove(input('opencode'));
  writeFileSync(path.join(OC, 'opencode.json'), '{ "mcp": { "my-curator": { "type": "local", "command": ["y"] } } }\n');
  const r3 = await applyRemove(input('opencode'), {}, { expectBasis: p3.basis });
  eq('OpenCode: config_changed', r3.results[0].reason, 'config_changed');
  // Vendor (Claude Code): the ENTRY changed.
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { 'my-curator': ENTRY } }));
  const p4 = planRemove(input('claude-code'));
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { 'my-curator': { ...ENTRY, args: ['/other.js'] } } }));
  clearCalls(CLAUDE);
  const r4 = await applyRemove(input('claude-code'), {}, { expectBasis: p4.basis });
  eq('Claude Code: config_changed, the vendor never ran', [r4.results.find((x) => x.part === 'mcp').reason, calls(CLAUDE).length], ['config_changed', 0]);
  // A skill folder that changed after the preview.
  putSkills(CC_SKILLS);
  const p5 = planRemove(input('claude-code'));
  writeFileSync(path.join(CC_SKILLS, 'my-curator', 'NOTES.md'), 'mine');
  const r5 = await applyRemove(input('claude-code'), {}, { expectBasis: p5.basis });
  const sk = r5.results.find((x) => x.part === 'skills' && /my-curator:/.test(x.id));
  eq('a skill folder that moved is re-planned from disk: not removed, my file still there', [sk.outcome !== 'removed', existsSync(path.join(CC_SKILLS, 'my-curator', 'NOTES.md'))], [true, true]);
  const { removeTree } = await import('../src/brain/setup-install/skills-copy.js');
  const t = removeTree({ file: path.join(CC_SKILLS, 'my-curator') }, p5.basis['remove:skills:my-curator:~/.claude/skills'], { io: (await import('../src/brain/setup-install/common.js')).defaultIO(), platform: 'darwin', home: HOME, runDir: path.join(W.TMP, 'cas'), slot: 1 });
  eq('and the writer itself refuses a tree whose hash moved (changed_since), leaving it', [t.outcome, t.reason, existsSync(path.join(CC_SKILLS, 'my-curator', 'NOTES.md'))], ['refused', 'changed_since', true]);
  if (r5.runId) await undo(r5.runId);
}

// ═══════════════════════════════════════════════════════════════════════
section('§7 skills: kept while another connected harness reads the folder; an edited copy kept');
{
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { 'my-curator': ENTRY } }));
  putSkills(CC_SKILLS);
  for (const other of ['claude-desktop', 'opencode']) {
    const p = planRemove(input('claude-code', { connected: [other] }));
    eq(`${other} connected → ~/.claude/skills stays`, p.items.filter((i) => i.part === 'skills').map((i) => [i.action, i.reason]), [['keep', 'skills_shared'], ['keep', 'skills_shared']]);
  }
  const pc = planRemove(input('claude-code', { connected: ['codex'] }));
  eq('codex reads another folder → ~/.claude/skills comes out', pc.items.filter((i) => i.part === 'skills').map((i) => i.action), ['remove', 'remove']);
  const sigBefore = treeSig(CC_SKILLS);
  const shared = await remove('claude-code', { connected: ['opencode'] });
  ok('applied with the skills shared: the folders are byte-identical', shared.res.ok && treeSig(CC_SKILLS) === sigBefore);
  await undo(shared.res.runId);
  const AGENTS = path.join(HOME, '.agents', 'skills');
  putSkills(AGENTS);
  const pk = planRemove(input('codex', { connected: ['cursor'] }));
  eq('a custom harness (Cursor) connected reads ~/.agents/skills → kept', pk.items.filter((i) => i.part === 'skills').map((i) => i.reason), ['skills_shared', 'skills_shared']);
  writeFileSync(path.join(CC_SKILLS, 'my-curator', 'SKILL.md'), readFileSync(path.join(CC_SKILLS, 'my-curator', 'SKILL.md'), 'utf8') + '\nmy own line\n');
  const pe = planRemove(input('claude-code'));
  eq('an edited copy stays (not a shipped version); the untouched one goes', pe.items.filter((i) => i.part === 'skills').map((i) => [i.skillName, i.action, i.reason || null]), [['my-curator', 'keep', 'skills_edited'], ['curator-continuity', 'remove', null]]);
  // Undo refused when the entry is back.
  putSkills(CC_SKILLS);
  const r = await remove('claude-code');
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { 'my-curator': { command: '/again' } } }));
  const u = planUndo(r.res.runId, undoCtx);
  eq('Undo refused changed_since once an entry is there again (all or nothing)', [u.ok, u.reason], [false, 'changed_since']);
}

// ═══════════════════════════════════════════════════════════════════════
section('§8 removedHarnesses: this computer\'s runs log');
{
  const rows = [
    { runId: '20261214T100000Z-aaaaaa', at: '2026-12-14T10:00:00Z', kind: 'apply', items: [{ id: 'mcp:codex', part: 'mcp', harness: 'codex', outcome: 'created' }] },
    { runId: '20261214T110000Z-bbbbbb', at: '2026-12-14T11:00:00Z', kind: 'remove', items: [{ id: 'remove:mcp:codex', part: 'mcp', harness: 'codex', outcome: 'written' }] },
    { runId: '20261214T120000Z-cccccc', at: '2026-12-14T12:00:00Z', kind: 'remove', items: [{ id: 'remove:mcp:opencode', part: 'mcp', harness: 'opencode', outcome: 'written' }] },
    { runId: '20261214T130000Z-dddddd', at: '2026-12-14T13:00:00Z', kind: 'undo', undoes: '20261214T120000Z-cccccc', complete: true, items: [] },
    { runId: '20261214T140000Z-eeeeee', at: '2026-12-14T14:00:00Z', kind: 'remove', items: [{ id: 'remove:mcp:antigravity', part: 'mcp', harness: 'antigravity', outcome: 'removed' }] },
    { runId: '20261214T150000Z-ffffff', at: '2026-12-14T15:00:00Z', kind: 'apply', items: [{ id: 'mcp:antigravity', part: 'mcp', harness: 'antigravity', outcome: 'created' }] },
    { runId: '20261214T160000Z-111111', at: '2026-12-14T16:00:00Z', kind: 'remove', items: [{ id: 'remove:mcp:claude-code', part: 'mcp', harness: 'claude-code', outcome: 'refused' }] },
  ];
  eq('removed: codex only (undone, reconnected and refused removes are not)', [...removedHarnesses({ rows })], ['codex']);
}

section('§9 a custom harness has no writer: nothing to change');
{
  const p = planRemove(input('cursor'));
  eq('cursor → refused no_writer, no write', [p.writes, p.items.map((i) => i.reason)], [false, ['no_writer']]);
}

section('§10 the panel: a removed agent is quiet; Remove appears once, on its own item only');
{
  const { leftModel, nextCard } = await import('../src/public/next/views/setup/left.js');
  const { agentHtml } = await import('../src/public/next/views/setup/wide.js');
  const { treeHtml } = await import('../src/public/next/views/setup/tree.js');
  const itemPageHtml = (line) => agentHtml(line, null, { dm: { rows: [] } });
  const { removeModel, removeBody, shortPath } = await import('../src/public/next/views/setup/flows/remove.js');
  const harness = (id, o) => ({ id: 'harness:' + id, kind: 'harness', title: { simple: id === 'claude-code' ? 'Claude Code' : id === 'cursor' ? 'Cursor' : 'Codex' }, state: 'ready', summary: { simple: 'Connected' }, ...o });
  const ov = { ok: true, v: 2, sections: [{ id: 'connect', items: [
    harness('claude-code', { state: 'off', removed: true, skills: null }),
    harness('codex', { removable: true, skills: 'current' }),
    harness('cursor', { skills: 'current' }),
  ] }, { id: 'agents-brain', items: [] }] };
  const m = leftModel(ov, {});
  const cc = m.agents.find((l) => l.harness === 'claude-code');
  eq('removed: "Not connected" (F36: one word), sub "removed from this computer", dim, not counted', [cc.word, cc.sub, cc.dim, cc.counted, cc.markKind], ['Not connected', 'removed from this computer', true, false, 'off']);
  eq('no item, no count, no card for it', [m.count, m.items.length, nextCard(m)], [0, 0, null]);
  const one = treeHtml(m, { row: 'left', kid: null }, { left: false });
  ok('level 1 holds no Remove control', !/Remove from this computer/.test(one));
  const codexPage = itemPageHtml(m.agents.find((l) => l.harness === 'codex'), null, {});
  eq('Codex item: ONE Remove, the destructive outline that asks', [(codexPage.match(/Remove from this computer…/g) || []).length, /btn-danger[^"]*"[^>]*data-kit-btn="destructive"/.test(codexPage), /btn-primary/.test(codexPage)], [1, true, false]);
  const cursorPage = itemPageHtml(m.agents.find((l) => l.harness === 'cursor'), null, {});
  ok('Cursor (custom): no Remove, one line naming where to remove it', !/Remove from this computer/.test(cursorPage) && /delete the my-curator entry in Cursor’s own MCP settings/.test(cursorPage));
  const ccPage = itemPageHtml(cc, null, {});
  ok('the removed agent\'s page: no Remove, the calm words of picture 03', !/Remove from this computer/.test(ccPage) && /Nothing on this computer asks about it again\. A Claude Code session that is open now keeps it until you start a new one\. Your other computers are not changed\./.test(ccPage));
  const plan = { ok: true, token: 't', writes: true, items: [
    { part: 'mcp', action: 'remove', display: '~/.claude.json', command: 'claude mcp remove --scope user my-curator', others: ['github', 'linear', 'playwright'], removedText: '"my-curator": {\n"type": "stdio",\n"command": "/Applications/The Curator.app/Contents/Resources/node",\n"args": ["/Applications/The Curator.app/Contents/Resources/app/mcp/server.js"]\n}', words: { simple: 'Claude Code’s settings: The Curator’s entry comes out', pro: 'x' } },
    { part: 'skills', action: 'keep', reason: 'skills_shared', display: '~/.claude/skills/my-curator', words: { simple: 'The Curator skills stay: the Claude app’s Code tab reads them too' } },
    { part: 'skills', action: 'keep', reason: 'skills_shared', display: '~/.claude/skills/curator-continuity', words: { simple: 'The Curator skills stay: the Claude app’s Code tab reads them too' } },
  ] };
  const rm = removeModel(plan, false);
  eq('the preview\'s three lines (picture 02)', rm.lines.map((l) => [l.kind, l.text]), [['off', 'Claude Code’s settings: The Curator’s entry comes out.'], ['ready', 'Your other 3 servers there stay: github, linear, playwright.'], ['ready', 'The Curator skills stay: the Claude app’s Code tab reads them too.']]);
  eq('Simple shortens the launch paths', rm.file.removed.slice(2, 4), ['"command": "…/The Curator.app/…/node",', '"args": ["…/mcp/server.js"]']);
  const html = removeBody({ plan, label: 'Claude Code' }, { pro: false });
  ok('the confirm: quiet Keep it, then the SOLID red Remove, no primary; the note says "This computer only"', /class="btn btn-ghost[^"]*"[^>]*id="su-rm-keep"/.test(html) && /class="btn btn-danger-solid[^"]*"[^>]*id="su-rm-go"/.test(html) && html.indexOf('su-rm-keep') < html.indexOf('su-rm-go') && !/btn-primary/.test(html) && /This computer only: your other computers, your brain and your projects are not changed\. Undo puts it back for 30 days\./.test(html));
  const pro = removeBody({ plan, label: 'Claude Code' }, { pro: true });
  ok('Pro adds the command and the whole paths', pro.includes('claude mcp remove --scope user my-curator') && pro.includes('/Applications/The Curator.app/Contents/Resources/node'));
  eq('shortPath leaves a short value alone', shortPath('"type": "stdio",'), '"type": "stdio",');
}

section('§11 the routes: POST /remove-plan {harness} → POST /remove {token}; the same gate as /plan and /apply');
{
  const M = await import('../src/brain/mcp-install.js');
  M.__setPlatformOverride('darwin');
  const R = await import('../src/routes/setup-connect.js');
  const express = (await import('express')).default;
  R.__setSetupDeps({ clis: { checked: true, byBin: { claude: CLAUDE } }, env: {}, running: { 'claude-desktop': { checked: true, running: false } }, machineRows: [] });
  const app = express();
  app.use(express.json());
  app.use('/api/setup/connect', R.default);
  const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  const port = srv.address().port;
  const post = async (url, body, origin = `http://127.0.0.1:${port}`) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/setup/connect${url}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { github: { command: 'gh' }, 'my-curator': ENTRY } }));
  const before = readFileSync(CLAUDE_JSON);
  rmSync(CC_SKILLS, { recursive: true, force: true });
  eq('no Origin → 403 origin_required', (await post('/remove-plan', { harness: 'claude-code' }, null)).status, 403);
  eq('another origin → 403', (await post('/remove-plan', { harness: 'claude-code' }, 'http://evil.test')).status, 403);
  eq('an extra key → 400 (body {harness} only)', (await post('/remove-plan', { harness: 'claude-code', file: '/etc/passwd' })).status, 400);
  eq('a custom harness → 400 (no writer, no control)', (await post('/remove-plan', { harness: 'cursor' })).status, 400);
  const pl = await post('/remove-plan', { harness: 'claude-code' });
  ok('a preview with a token; no path or entry value in it', pl.status === 200 && typeof pl.body.token === 'string' && !JSON.stringify(pl.body).includes(HOME) && !JSON.stringify(pl.body).includes('planted-value-7731'), JSON.stringify(pl.body).slice(0, 200));
  ok('nothing written by the preview', readFileSync(CLAUDE_JSON).equals(before));
  eq('/remove with an extra key → 400', (await post('/remove', { token: pl.body.token, harness: 'x' })).status, 400);
  // Moved since the preview → plan_changed, nothing written.
  const pl2 = await post('/remove-plan', { harness: 'claude-code' });
  writeFileSync(CLAUDE_JSON, J({ mcpServers: { github: { command: 'gh' }, 'my-curator': { ...ENTRY, args: ['/moved.js'] } } }));
  const moved = await post('/remove', { token: pl2.body.token });
  eq('moved since the preview → 409 plan_changed', [moved.status, moved.body.reason], [409, 'plan_changed']);
  writeFileSync(CLAUDE_JSON, before);
  const pl3 = await post('/remove-plan', { harness: 'claude-code' });
  const done1 = await post('/remove', { token: pl3.body.token });
  ok('removed, with a run id and Undo words', done1.status === 200 && done1.body.removed === true && !!done1.body.runId && !!done1.body.undoWords, JSON.stringify(done1.body).slice(0, 300));
  eq('the token is single-use', (await post('/remove', { token: pl3.body.token })).body.reason, 'token_invalid');
  const up = await post('/undo-plan', { runId: done1.body.runId });
  const un = await post('/undo', { token: up.body.token });
  ok('the same /undo-plan and /undo put it back byte-identical', un.status === 200 && un.body.complete === true && readFileSync(CLAUDE_JSON).equals(before));
  srv.close();
  R.__setSetupDeps(null);
}

section('the real home');
{
  const probs = realHomeProblems(REAL);
  ok('the real home is untouched', probs.length === 0, probs.join('; '));
}
done('test-setup-remove');
