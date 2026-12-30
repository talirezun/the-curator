#!/usr/bin/env node
/**
 * test-real-states-readings.js — OFFLINE. v4.17.1 GATE (G1, G3's offline half).
 *
 * v4.17.0 passed every simulated world and failed on the owner's machines.
 * This suite runs the REAL server (src/server.js, isolated: temp HOME, user
 * data and knowledge folder) over a sandbox computer built from the owner's
 * REAL states (scripts/fixtures/real-states/, scripts/test-helpers/real-world.mjs):
 * his repositories' actual instruction sections (shipped wordings in other line
 * wraps, a hand-written one, a git-ignored CLAUDE.md, an AGENTS.md symlink, team
 * repositories), OpenCode's opencode.json + .jsonc pair, Codex's config.toml,
 * the Claude configs, the 11-project knowledge folder — and asks the app's own
 * routes what it shows and what it can do.
 *
 * The rule under test is the owner's R1: WHATEVER THE APP SHOWS AS A NEED, THE
 * APP CAN RESOLVE. Per finding id (FINDINGS-v4171), with an acceptance ratchet
 * (test-helpers/pending-ratchet.mjs): ids in PENDING are known to fail on the
 * release this was written against and are the other packages' checklist;
 * each package removes its ids when its fix lands (a pending id that passes is
 * red). REAL_STATES_STRICT=1 makes every pending failure red (release gate).
 *
 *   §1 instruction files on the real repositories: every file the READING
 *      marks as needing work is one the INSTALLER can act on (B1, B2, B4)
 *   §2 a git-ignored CLAUDE.md is "kept on this computer", not "not committed" (B3)
 *   §3 Home's needs on the real knowledge folder (C3, B7)
 *   §4 OpenCode, connected the way OpenCode 2.4.2's own `mcp add --global`
 *      writes (measured: `mcp.servers.<name>`, beside the jsonc) — the app
 *      says Connected only when OpenCode reads it, backs up the file the
 *      vendor wrote, and Undo restores it (A1, A2, A3, A13, C4)
 *   §5 Codex connect by direct TOML append: the control that works (A4's macOS half is §7)
 *   §6 Claude Code's own ~/.claude.json is read (A9's control: holds on v4.17.0)
 *   §7 Windows shapes, as pure functions over the fixture tree (A4, A6, A7, F3)
 *
 * Nothing outside the OS temp folder is read or written; the real home is
 * never touched (a snapshot of the owner-facing folders is compared at the end).
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync, unlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as RW from './test-helpers/real-world.mjs';
import { ratchet } from './test-helpers/pending-ratchet.mjs';

// Known to fail (measured on these fixtures, 2026-12-13). Each line: the id, then why.
// v4.17.1 FIX1: B1, B2, B3, B4, C3 and F3 landed and left (the pending ratchet).
const PENDING = {};
const R = ratchet(PENDING);
const { check, section } = R;
const sha = (b) => createHash('sha256').update(b).digest('hex');

// The owner-facing folders this suite must never touch (compared at the end).
const REAL_HOME = os.homedir();
const REAL_CLAUDE_JSON = path.join(REAL_HOME, '.claude.json');
const WATCH = ['.config/opencode/opencode.json', '.config/opencode/opencode.jsonc', '.codex/config.toml', '.claude.json', '.gemini/config/mcp_config.json',
  'Library/Application Support/Claude/claude_desktop_config.json'].map((r) => path.join(REAL_HOME, r));

const isPlainObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const canonJson = (v) => (Array.isArray(v) ? v.map(canonJson) : isPlainObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonJson(v[k])])) : v);
/**
 * Hash only the MCP server maps in a ~/.claude.json file (top-level `mcpServers`
 * and each `projects.<path>.mcpServers`), ignoring empty objects and Claude Code's
 * own housekeeping keys. Keeps only a sha256 digest (or status tag) in memory so
 * no file content or secret can ever be printed.
 */
function snapClaudeJson(file) {
  let raw;
  try { raw = readFileSync(file, 'utf8'); } catch (e) { return e && e.code === 'ENOENT' ? 'absent' : 'unreadable'; }
  let doc;
  try { doc = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { return 'unparsable'; }
  if (!isPlainObj(doc)) return 'unparsable';
  const picked = {};
  if (isPlainObj(doc.mcpServers) && Object.keys(doc.mcpServers).length > 0) picked.mcpServers = canonJson(doc.mcpServers);
  if (isPlainObj(doc.projects)) {
    const projects = {};
    for (const p of Object.keys(doc.projects).sort()) {
      const ms = isPlainObj(doc.projects[p]) ? doc.projects[p].mcpServers : null;
      if (isPlainObj(ms) && Object.keys(ms).length > 0) projects[p] = canonJson(ms);
    }
    if (Object.keys(projects).length > 0) picked.projects = projects;
  }
  return 'ok:' + sha(JSON.stringify(picked));
}

const snapOne = (f) => {
  if (f === REAL_CLAUDE_JSON) return snapClaudeJson(f);
  try { const s = statSync(f); return s.size + ':' + s.mtimeMs; } catch { return 'absent'; }
};
const snap = () => Object.fromEntries(WATCH.map((f) => [f, snapOne(f)]));
const before = snap();

const base = RW.tempBase('readings');
let server = null;
let server2 = null;
let code = 1;
try {
  const world = await RW.buildRealWorld(base, { codex: 'before-connect' });
  // OpenCode 2.4.2's command, as MEASURED with the real CLI (2026-12-13):
  // `opencode mcp add --global <name> [--env K=V] -- <cmd…>` writes
  // `mcp.servers.<name> = {type:'local', command:[…], environment?}` into
  // ~/.config/opencode/opencode.json (creating `mcp.servers` beside the
  // old-shape entries, leaving the .jsonc alone), and OpenCode reads BOTH
  // shapes from BOTH files (`opencode debug config`). This fake does exactly
  // that, and answers --help/--version the way 2.4.2 does.
  const bin = path.join(base, 'bin');
  mkdirSync(bin, { recursive: true });
  const { jsHelpPrelude } = await import('./test-helpers/fake-vendor-help.js');
  writeFileSync(path.join(bin, 'opencode'), `#!${process.execPath}\n${jsHelpPrelude('opencode', '2.4.2')}
const fs = require('fs'); const path = require('path');
const a = process.argv.slice(2);
if (a[0] !== 'mcp' || a[1] !== 'add') process.exit(0);
let i = 2; let global = false; const env = {}; let name = null; const cmd = [];
for (; i < a.length; i++) {
  if (a[i] === '--global') { global = true; continue; }
  if (a[i] === '--env') { const [k, ...v] = a[++i].split('='); env[k] = v.join('='); continue; }
  if (a[i] === '--') { cmd.push(...a.slice(i + 1)); break; }
  if (!name) name = a[i]; else cmd.push(a[i]);
}
const dir = path.join(process.env.HOME, '.config', 'opencode');
fs.mkdirSync(dir, { recursive: true });
const f = path.join(dir, 'opencode.json');
let j = {}; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
j.mcp = j.mcp || {}; j.mcp.servers = j.mcp.servers || {};
j.mcp.servers[name] = { type: 'local', command: cmd, ...(Object.keys(env).length ? { environment: env } : {}) };
fs.writeFileSync(f, JSON.stringify(j, null, 2) + '\\n');
console.log('MCP server "' + name + '" added to ' + f);
`, { mode: 0o755 });
  server = await RW.startRealServer(world, { extraEnv: { CURATOR_TEST_SETUP_BIN_DIR: bin } });
  const A = RW.api(server.origin);
  const D = 'projects';

  // ── §1 ──────────────────────────────────────────────────────────────
  section('§1 instruction files on the real repositories — a need the reading shows is one the installer resolves (R1)');
  const reading = {};
  const scans = {};
  const plans = {};
  for (const p of ['relay', 'civic-shield', 'lantern', 'notebook', 'pipeline', 'owner-site', 'curator']) {
    reading[p] = (await A('GET', `/api/setup/projects/${D}/${p}`)).body;
    scans[p] = (await A('POST', '/api/setup/connect/instructions/scan', { domain: D, project: p })).body;
    for (const f of ['CLAUDE.md', 'AGENTS.md']) {
      const r = await A('POST', '/api/setup/connect/instructions/plan', { domain: D, project: p, files: [f], confirmWarning: true });
      const it = ((r.body && r.body.items) || []).find((x) => x.part === 'instructions') || null;
      plans[p + ':' + f] = { status: r.status, item: it, reason: r.body && r.body.reason };
    }
  }
  const act = (p, f) => { const x = plans[p + ':' + f]; return x.item ? x.item.action + (x.item.reason ? ':' + x.item.reason : '') : 'http-' + x.status + ':' + x.reason; };
  // Controls (must pass today): the sections the app already knows.
  check(null, act('notebook', 'CLAUDE.md') === 'update' && act('notebook', 'AGENTS.md') === 'update', 'notebook: an earlier shipped section (as committed) is updated in place', act('notebook', 'CLAUDE.md') + ' / ' + act('notebook', 'AGENTS.md'));
  // Owner decision A30 (v4.17.1): the SHORT section is current; the v4.17.0 four
  // paragraphs (owner-site's files, and this app's own repository 'curator' at
  // its release tag) are an earlier section: offered the update, never refused.
  check(null, ['owner-site', 'curator'].every((p) => act(p, 'CLAUDE.md') === 'update'), 'owner-site and curator: the v4.17.0 four paragraphs are offered the update to the short section', act('owner-site', 'CLAUDE.md') + ' / ' + act('curator', 'CLAUDE.md'));
  check(null, act('owner-site', 'AGENTS.md') === 'update' && !/^refuse/.test(act('curator', 'AGENTS.md')), 'owner-site and curator AGENTS.md: the same', act('owner-site', 'AGENTS.md') + ' / ' + act('curator', 'AGENTS.md'));
  {
    // The control's other half: once updated, a project holding the SHORT section needs nothing.
    const pl = await A('POST', '/api/setup/connect/instructions/plan', { domain: D, project: 'owner-site', files: ['CLAUDE.md'], confirmWarning: true });
    const ap = pl.body && pl.body.token ? await A('POST', '/api/setup/connect/instructions/apply', { token: pl.body.token }) : { status: 0, body: null };
    check(null, ap.status === 200 && ap.body && ap.body.ok, 'owner-site CLAUDE.md: the update applies', ap.status + ' ' + JSON.stringify(ap.body || {}).slice(0, 200));
    const again = await A('POST', '/api/setup/connect/instructions/plan', { domain: D, project: 'owner-site', files: ['CLAUDE.md'], confirmWarning: true });
    const it = ((again.body && again.body.items) || []).find((x) => x.part === 'instructions') || null;
    check(null, !!it && it.action === 'none' && !it.reason, 'owner-site and curator: a project holding the SHORT section needs nothing', it ? it.action + (it.reason ? ':' + it.reason : '') : 'http-' + again.status);
  }
  // B1: the same shipped wording in the owner's OTHER line wraps and with "the name exists in two domains".
  check('B1', act('pipeline', 'CLAUDE.md') === 'update', 'pipeline CLAUDE.md (a shipped section, other line wraps): updated, not refused', act('pipeline', 'CLAUDE.md'));
  check('B1', act('pipeline', 'AGENTS.md') === 'update', 'pipeline AGENTS.md (the same): updated, not refused', act('pipeline', 'AGENTS.md'));
  check('B1', act('civic-shield', 'CLAUDE.md') === 'update', 'civic-shield CLAUDE.md (a shipped section, domain named twice): updated, not refused', act('civic-shield', 'CLAUDE.md'));
  check('B1', !/^refuse/.test(act('relay', 'AGENTS.md')), 'relay AGENTS.md (the owner\'s own item naming the tools, no Curator section): not a dead end', act('relay', 'AGENTS.md'));
  // B2: an AGENTS.md that is a link to CLAUDE.md inside the repository.
  check('B2', act('lantern', 'AGENTS.md') !== 'refuse:symlink', 'lantern AGENTS.md (a symlink to CLAUDE.md): handled, not refused `symlink`', act('lantern', 'AGENTS.md'));
  // B4 / R1: every file the reading puts in "to fix" or calls outdated is one the installer acts on.
  const NEED_WORD = /outdated|missing|older|Update/i;
  for (const p of Object.keys(reading)) {
    for (const t of (reading[p] && reading[p].tools) || []) {
      const b = t.block || {};
      if (!b.file || !['CLAUDE.md', 'AGENTS.md'].includes(b.file)) continue;
      if (!(b.state === 'fix' || b.updateReady || NEED_WORD.test(String(b.word || '')))) continue;
      const a = act(p, b.file);
      const id = p === 'lantern' && b.file === 'AGENTS.md' ? 'B2' : 'B4';
      check(id, !/^refuse/.test(a), `${p} ${b.file}: the reading says "${b.word}" (${t.id}) and the installer can act on it`, a);
    }
  }
  // B4: the scan (the flow) and the reading (the overview) say the same of each file.
  for (const p of Object.keys(scans)) {
    for (const f of (scans[p] && scans[p].files) || []) {
      if (!f.present || f.name === 'GEMINI.md') continue;
      const tools = ((reading[p] && reading[p].tools) || []).filter((t) => t.block && t.block.file === f.name);
      const readingSaysOld = tools.some((t) => t.block.updateReady || /outdated|Update/i.test(String(t.block.word || '')));
      if (readingSaysOld) check('B4', f.block !== 'edited' && f.block !== 'unreadable', `${p} ${f.name}: the flow does not call "hand-edited" what the overview calls an update`, 'flow: ' + f.block);
    }
  }

  // ── §2 ──────────────────────────────────────────────────────────────
  section('§2 a git-ignored CLAUDE.md is kept on this computer (B3)');
  const pc = (scans.pipeline.files || []).find((f) => f.name === 'CLAUDE.md');
  check(null, !!pc && pc.present, 'pipeline CLAUDE.md is found');
  check('B3', scans.pipeline.a13 !== 'not-committed', 'pipeline (CLAUDE.md git-ignored on purpose): not reported as "not committed"', 'a13 ' + JSON.stringify(scans.pipeline.a13));
  const itemText = JSON.stringify((await A('GET', '/api/setup/connect/item?id=' + encodeURIComponent('project:' + D + '/pipeline'))).body || {});
  check('B3', !/not in the project.s repository|not committed/i.test(itemText), 'pipeline\'s Setup item never says the ignored file is "not in the project\'s repository"');

  // ── §3 ──────────────────────────────────────────────────────────────
  section('§3 Home\'s needs on the real knowledge folder (C3, B7)');
  let needs = null;
  for (let i = 0; i < 40; i++) {
    needs = (await A('GET', '/api/memory/projects/needs-summary')).body;
    if (needs && !needs.computing && Array.isArray(needs.projects) && needs.projects.length) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  check(null, needs && Array.isArray(needs.projects) && needs.projects.length >= 10, 'the needs summary covers the 11 projects', needs && needs.projects && needs.projects.length);
  const rows = (needs.projects || []).flatMap((p) => (p.needs || []).map((n) => ({ ...n, project: p.domain + '/' + p.slug })));
  const old = rows.filter((n) => /Instructions old/i.test(n.title || '') || n.kind === 'block-outdated');
  check('C3', old.length === 0, 'an older but working section is never a need (quiet "Update available")', old.map((n) => n.project + ' ' + n.title).join('; '));
  const shape = RW.readKnowledgeShape();
  for (const n of rows) {
    if (!n.tool) continue;
    const p = shape.projects.find((x) => x.domain + '/' + x.project === n.project);
    if (!p) continue;
    const HID = { claude: 'claude-desktop', 'claude-app': 'claude-desktop', 'claude-code': 'claude-code', antigravity: 'antigravity', opencode: 'opencode', codex: 'codex' };
    const used = p.scopes.some((s) => s.scope === n.tool || s.saves.some((v) => HID[String(v.harness || '').toLowerCase().replace(/\s+/g, '-')] === n.tool));
    if (/save|No save/i.test(n.title || '') || n.needId === 'save:' + n.tool) check('B7', used, `${n.project}: "${n.title}" only where ${n.tool} is used`, 'never saved there');
    // v4.18.0 (P5): EVERY need that names a harness names one that saved this project (on any computer).
    // (A Claude Code save may be credited to the Claude app's Code tab row: rowOfSave, v4.13.0.)
    const usedP5 = used || (n.tool === 'claude-desktop' && p.scopes.some((x) => x.scope === 'claude-code' || x.saves.some((v) => /claude/i.test(String(v.harness || '')))));
    check('P5', usedP5, `${n.project}: "${n.title}" names ${n.tool}, which saved this project`, 'never saved there: not on this project');
  }
  // B7/C3: a project whose instruction files hold a Curator section (an earlier
  // one that still works) is never told its instructions "don't mention this project".
  for (const p of ['projects/civic-shield', 'projects/pipeline', 'projects/notebook', 'projects/owner-site']) {
    const bad = rows.filter((n) => n.project === p && /mention this project/i.test(n.title || ''));
    check('B7', bad.length === 0, `${p}: no "instructions don't mention this project" while its files hold a section`, bad.map((n) => n.title).join('; '));
  }

  // ── §4 ──────────────────────────────────────────────────────────────
  section('§4 OpenCode connected the way OpenCode 2.4.2 writes it (A2, A3, A13, C4)');
  const ocJson = path.join(world.home, '.config', 'opencode', 'opencode.json');
  const ocJsonc = path.join(world.home, '.config', 'opencode', 'opencode.jsonc');
  const ocBefore = readFileSync(ocJson);
  const jsoncBefore = readFileSync(ocJsonc);
  const plan = await A('POST', '/api/setup/connect/plan', { harness: 'opencode', role: 'knowledge' });
  check(null, plan.status === 200 && plan.body && plan.body.ok, 'the OpenCode plan answers', plan.status + ' ' + JSON.stringify(plan.body).slice(0, 200));
  const mcpItem = ((plan.body && plan.body.items) || []).find((x) => x.part === 'mcp');
  check(null, !!mcpItem, 'the plan has an MCP part', JSON.stringify((plan.body && plan.body.items) || []).slice(0, 300));
  let apply = { status: 0, body: null };
  if (plan.body && plan.body.token) apply = await A('POST', '/api/setup/connect/apply', { token: plan.body.token });
  const mcpRes = ((apply.body && apply.body.results) || []).find((x) => x.part === 'mcp') || {};
  // OpenCode reads BOTH files and BOTH shapes (`mcp.<name>`, `mcp.servers.<name>`; measured on 2.4.2).
  // Whichever file the app writes, OpenCode must end with ONE my-curator, and every other server —
  // the .jsonc's secret environment value included — exactly as it was.
  const readOc = (f) => { try { return JSON.parse(readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '')); } catch { return null; } };
  const serversOf = (j) => { const m = (j && j.mcp) || {}; const out = { ...(m.servers || {}) }; for (const [k, v] of Object.entries(m)) if (k !== 'servers' && v && typeof v === 'object' && (v.command || v.url || v.type)) out[k] = v; return out; };
  const ocAfter = readFileSync(ocJson, 'utf8');
  const sJson = serversOf(readOc(ocJson));
  const sJsonc = serversOf(readOc(ocJsonc));
  const mine = [sJson['my-curator'], sJsonc['my-curator']].filter(Boolean);
  check(null, mine.length === 1, 'after Connect, OpenCode\'s two files hold exactly one my-curator entry (a shape 2.4.2 reads)', ocAfter.slice(0, 300));
  const others = (j) => Object.fromEntries(Object.entries(serversOf(j)).filter(([k]) => k !== 'my-curator'));
  const beforeOthers = { ...others(JSON.parse(ocBefore.toString())), ...others(JSON.parse(jsoncBefore.toString().replace(/^\s*\/\/.*$/gm, ''))) };
  const afterOthers = { ...others(readOc(ocJson)), ...others(readOc(ocJsonc)) };
  check(null, JSON.stringify(Object.keys(afterOthers).sort()) === JSON.stringify(Object.keys(beforeOthers).sort())
    && Object.keys(beforeOthers).every((k) => JSON.stringify(afterOthers[k].environment || afterOthers[k].env || null) === JSON.stringify(beforeOthers[k].environment || beforeOthers[k].env || null)),
    'every other OpenCode server is kept, its environment values (the secret ***) unchanged', JSON.stringify(Object.keys(afterOthers)));
  check('A2', mcpRes.outcome === 'written' || mcpRes.outcome === 'created' || mcpRes.outcome === 'verified', 'the MCP part is reported done because OpenCode reads it (not unverified)', JSON.stringify({ outcome: mcpRes.outcome, reason: mcpRes.reason }));
  const cl = (await A('GET', '/api/setup/connect/checklist?harness=opencode&role=knowledge')).body || {};
  const clText = JSON.stringify(cl);
  const mcpRow = ((cl.rows || cl.items || []).find((r) => /mcp/i.test(r.id || r.part || ''))) || null;
  // "waiting" (entry written, OpenCode has not started a session yet) agrees with the harness; "off" / "no entry" does not.
  check('A13', !!mcpRow ? !/^(off|fix|broken)$/i.test(String(mcpRow.state || mcpRow.status || '')) && !/No my-curator entry found/i.test(clText) : !/No my-curator entry found/i.test(clText), 'the checklist says OpenCode is connected when OpenCode reads the entry', clText.slice(0, 400));
  // A3: the run backed up the file the vendor's command wrote, and Undo restores it byte-for-byte.
  const runs = (await A('GET', '/api/setup/connect/runs')).body || {};
  const run = ((runs.runs || []).find((r) => r.runId === (apply.body && apply.body.runId))) || null;
  const runText = JSON.stringify(run || {});
  check('A3', /opencode\.json"/.test(runText) || /opencode\.json\b(?!c)/.test(runText), 'the run names opencode.json (the file the vendor wrote) among its backups', runText.slice(0, 300));
  if (apply.body && apply.body.runId) {
    const up = await A('POST', '/api/setup/connect/undo-plan', { runId: apply.body.runId });
    if (up.body && up.body.token) await A('POST', '/api/setup/connect/undo', { token: up.body.token });
    check('A3', readFileSync(ocJson).equals(ocBefore) && readFileSync(ocJsonc).equals(jsoncBefore), 'Undo puts opencode.json and opencode.jsonc back exactly as they were', up.status + ' ' + JSON.stringify(up.body).slice(0, 200));
  } else {
    check('A3', false, 'the OpenCode apply produced a run that can be undone', apply.status + ' ' + JSON.stringify(apply.body).slice(0, 200));
  }
  // C4: a half-connected harness adds no instruction needs.
  const needs2 = (await A('GET', '/api/memory/projects/needs-summary')).body || {};
  const ocRows = (needs2.projects || []).flatMap((p) => (p.needs || []).filter((n) => n.tool === 'opencode' && /instruction|block/i.test((n.kind || '') + ' ' + (n.title || ''))));
  check('C4', ocRows.length === 0, 'OpenCode adds no ◆ instruction rows while it is not connected', ocRows.map((n) => n.title).join('; '));

  // ── §5 ──────────────────────────────────────────────────────────────
  section('§5 Codex connect by direct TOML append — the control that works on both computers');
  const cxFile = path.join(world.home, '.codex', 'config.toml');
  const cxBefore = readFileSync(cxFile);
  const cplan = await A('POST', '/api/setup/connect/plan', { harness: 'codex', role: 'knowledge', parts: ['mcp'] });
  let capply = { body: null };
  if (cplan.body && cplan.body.token) capply = await A('POST', '/api/setup/connect/apply', { token: cplan.body.token });
  const cxRes = ((capply.body && capply.body.results) || []).find((x) => x.part === 'mcp') || {};
  const cxAfter = readFileSync(cxFile);
  check(null, cxRes.outcome === 'written' && cxAfter.subarray(0, cxBefore.length).equals(cxBefore), 'Codex: the entry is appended and every earlier byte is kept', JSON.stringify(cxRes).slice(0, 200));
  check(null, (cxAfter.toString().match(/^\[mcp_servers\.my-curator\]/gm) || []).length === 1, 'exactly one [mcp_servers.my-curator] table');

  await server.stop(); server = null;

  // ── §6 ──────────────────────────────────────────────────────────────
  section('§6 Claude Code\'s own ~/.claude.json is read (A9)');
  // The shape `claude mcp add --scope user` writes; the Claude app's file no longer names us.
  const cj = JSON.parse(readFileSync(path.join(world.home, '.claude.json'), 'utf8'));
  cj.mcpServers['my-curator'] = { type: 'stdio', command: path.join(world.home, 'Library', 'Application Support', 'The Curator', 'bin', 'my-curator-mcp'), args: [], env: {} };
  writeFileSync(path.join(world.home, '.claude.json'), JSON.stringify(cj, null, 2) + '\n');
  const cdf = path.join(world.home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');
  const cd = JSON.parse(readFileSync(cdf, 'utf8'));
  delete cd.mcpServers['my-curator'];
  writeFileSync(cdf, JSON.stringify(cd, null, 2) + '\n');
  server2 = await RW.startRealServer(world);
  const A2 = RW.api(server2.origin);
  const r6 = (await A2('GET', `/api/setup/projects/${D}/curator`)).body || {};
  const cc = (r6.tools || []).find((t) => t.id === 'claude-code') || {};
  check(null, cc.bridge && /ok/.test(cc.bridge.state || ''), 'the project reading: Claude Code with my-curator in ~/.claude.json reads as connected', JSON.stringify(cc.bridge || {}).slice(0, 200));
  // …and Setup (the panel the owner reads) says the same.
  const it6 = JSON.stringify((await A2('GET', '/api/setup/connect/item?id=' + encodeURIComponent('project:' + D + '/curator'))).body || {});
  const ccLine = (it6.match(/"simple":"Claude Code[^"]*"/g) || []).join(' ');
  // MEASURED on v4.17.0: both already hold (the app DOES read ~/.claude.json). On the owner's
  // MacBook ~/.claude.json has NO my-curator: his Claude Code sessions run in the Claude app's
  // Code tab, which reads claude_desktop_config.json — A9's "not connected" is that, not this.
  check(null, !!ccLine && !/not connected/i.test(ccLine), 'Setup: Claude Code with my-curator in ~/.claude.json is not "not connected"', ccLine);
  await server2.stop(); server2 = null;

  // ── §7 ──────────────────────────────────────────────────────────────
  section('§7 Windows shapes (pure functions over the fixture tree: A4, A6, A7, F3)');
  const WIN = 'C:\\Users\\owner';
  const winRoot = path.join(RW.FIX, 'windows', 'home');
  const toPosix = (p) => { const n = String(p).replace(/\//g, '\\'); if (!n.toLowerCase().startsWith(WIN.toLowerCase())) throw Object.assign(new Error('outside'), { code: 'ENOENT' }); return path.join(winRoot, ...n.slice(WIN.length).split('\\').filter(Boolean)); };
  const winFs = {
    readdir: (p) => readdirSync(toPosix(p)),
    lstat: (p) => { const s = lstatSync(toPosix(p)); return { isFile: () => s.isFile(), isDirectory: () => s.isDirectory(), isSymbolicLink: () => s.isSymbolicLink(), mode: s.mode, size: s.size }; },
    realpath: (p) => { realpathSync(toPosix(p)); return path.win32.normalize(p); },
  };
  const env = { APPDATA: WIN + '\\AppData\\Roaming', LOCALAPPDATA: WIN + '\\AppData\\Local', USERPROFILE: WIN };
  const disc = await import('../src/brain/harness-bin-discovery.js');
  const find = (h) => { try { return disc.findBundledCli(h, { platform: 'win32', home: WIN, env, fs: winFs }); } catch { return null; } };
  const oc = find('opencode');
  check('A7', typeof oc === 'string' && /ai\.opencode\.desktop\\cli\\2\.2\.5-x64\\opencode-cli\.exe$/i.test(oc), 'Windows: OpenCode desktop\'s CLI is found in %APPDATA%\\ai.opencode.desktop\\cli\\<ver>', oc);
  const cx = find('codex');
  check('A4', typeof cx === 'string' && /OpenAI\\Codex\\bin\\[0-9a-f]{16}\\codex\.exe$/i.test(cx), 'Windows: Codex\'s CLI is found in %LOCALAPPDATA%\\OpenAI\\Codex\\bin\\<hash>', cx);
  const sc = await import('../src/brain/setup-check.js');
  let zero;
  try { zero = sc.readJsonFile(path.join(winRoot, '.gemini', 'config', 'mcp_config.json')); } catch (e) { zero = { threw: e.message }; }
  check('A6', zero && zero.status === 'empty' && !zero.threw, 'Antigravity\'s 0-byte mcp_config.json reads as empty, never throws', JSON.stringify(zero));
  let tg = [];
  try { tg = sc.harnessTargets({ home: WIN, platform: 'win32' }); } catch (e) { tg = [{ threw: e.message }]; }
  const mixed = JSON.stringify(tg).match(/C:\\\\Users\\\\owner[^"]*\//g) || [];
  check('F3', mixed.length === 0, 'Windows paths in the readings use one separator', mixed.slice(0, 3).join(' | '));
  // macOS half of A4: the ChatGPT app's bundled Codex CLI.
  const macHome = path.join(base, 'mac-a4');
  const cxMac = path.join(macHome, 'Applications', 'ChatGPT.app', 'Contents', 'Resources', 'codex-cli', 'bin', 'codex');
  mkdirSync(path.dirname(cxMac), { recursive: true });
  writeFileSync(cxMac, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const nodeFs = { readdir: (p) => readdirSync(p), lstat: (p) => lstatSync(p), realpath: (p) => realpathSync(p) };
  let cxm = null;
  try { cxm = disc.findBundledCli('codex', { platform: 'darwin', home: macHome, env: {}, fs: nodeFs }); } catch { cxm = null; }
  check('A4', typeof cxm === 'string' && /ChatGPT\.app\/Contents\/Resources\/codex-cli\/bin\/codex$/.test(cxm), 'macOS: Codex\'s CLI inside the ChatGPT app is a candidate', cxm);

  // ── §8 ──────────────────────────────────────────────────────────────
  section('§8 ~/.claude.json snapshot ignores Claude Code housekeeping and catches MCP edits');
  {
    const cjDir = path.join(base, 'claude-json-snap');
    mkdirSync(cjDir, { recursive: true });
    const cjFile = path.join(cjDir, '.claude.json');
    const writeCj = (obj) => writeFileSync(cjFile, JSON.stringify(obj, null, 2) + '\n');

    check(null, snapClaudeJson(cjFile) === 'absent', 'absent .claude.json reports absent');

    const badDir = path.join(cjDir, 'unreadable-dir');
    mkdirSync(badDir, { recursive: true });
    check(null, snapClaudeJson(badDir) === 'unreadable', 'unreadable .claude.json is its own value, not absent');

    writeFileSync(cjFile, '{ not valid json');
    check(null, snapClaudeJson(cjFile) === 'unparsable', 'unparsable .claude.json is its own value, not absent');
    writeFileSync(cjFile, '[]');
    check(null, snapClaudeJson(cjFile) === 'unparsable', 'non-object .claude.json is unparsable, not absent');

    writeCj({ numStartups: 1, mcpServers: {}, projects: { '/tmp/a': { allowedTools: [], mcpServers: {} } } });
    const sBase = snapClaudeJson(cjFile);
    check(null, sBase.startsWith('ok:'), 'valid .claude.json hashes to an ok:<sha> tag');

    writeCj({
      numStartups: 42,
      lastTip: 'hello',
      projects: {
        '/tmp/b': { allowedTools: ['Read'], mcpServers: {} },
        '/tmp/a': { allowedTools: ['Edit'] },
      },
    });
    check(null, snapClaudeJson(cjFile) === sBase, 'changing numStartups and adding a project with no servers is ignored');

    // Top-level my-curator: add, change, key-order stability, remove.
    const secretVal = 'sk-test-never-print-this-value';
    writeCj({ numStartups: 42, mcpServers: { 'my-curator': { type: 'stdio', command: '/bin/curator', args: ['--a'], env: { TOKEN: secretVal } } } });
    const sTopAdd = snapClaudeJson(cjFile);
    check(null, sTopAdd !== sBase, 'adding a top-level my-curator entry is caught');
    check(null, !sTopAdd.includes(secretVal) && !sTopAdd.includes('my-curator'), 'snapshot holds only a hash, never file values');

    writeCj({ numStartups: 42, mcpServers: { 'my-curator': { env: { TOKEN: secretVal }, args: ['--a'], command: '/bin/curator', type: 'stdio' } } });
    check(null, snapClaudeJson(cjFile) === sTopAdd, 'reordering keys inside a server entry produces the same hash');

    writeCj({ numStartups: 42, mcpServers: { 'my-curator': { type: 'stdio', command: '/bin/curator', args: ['--b'], env: { TOKEN: secretVal } } } });
    const sTopChg = snapClaudeJson(cjFile);
    check(null, sTopChg !== sTopAdd, 'changing a top-level my-curator entry is caught');

    writeCj({ numStartups: 42, mcpServers: {} });
    check(null, snapClaudeJson(cjFile) !== sTopChg && snapClaudeJson(cjFile) === sBase, 'removing a top-level my-curator entry is caught');

    // Per-project my-curator: add, change, remove.
    writeCj({ numStartups: 42, projects: { '/tmp/a': { mcpServers: { 'my-curator': { command: '/bin/curator', args: [] } } } } });
    const sProjAdd = snapClaudeJson(cjFile);
    check(null, sProjAdd !== sBase, 'adding a per-project my-curator entry is caught');

    writeCj({ numStartups: 42, projects: { '/tmp/a': { mcpServers: { 'my-curator': { command: '/bin/curator-2', args: [] } } } } });
    const sProjChg = snapClaudeJson(cjFile);
    check(null, sProjChg !== sProjAdd, 'changing a per-project my-curator entry is caught');

    writeCj({ numStartups: 42, projects: { '/tmp/a': { mcpServers: {} } } });
    check(null, snapClaudeJson(cjFile) !== sProjChg && snapClaudeJson(cjFile) === sBase, 'removing a per-project my-curator entry is caught');

    // Another server changed.
    writeCj({ numStartups: 1, mcpServers: { other: { command: '/bin/other', args: ['1'] } } });
    const sOther1 = snapClaudeJson(cjFile);
    writeCj({ numStartups: 9, mcpServers: { other: { command: '/bin/other', args: ['1'] } } });
    check(null, snapClaudeJson(cjFile) === sOther1, 'housekeeping change with another server present is still ignored');
    writeCj({ numStartups: 9, mcpServers: { other: { command: '/bin/other', args: ['2'] } } });
    check(null, snapClaudeJson(cjFile) !== sOther1, 'changing another MCP server entry is caught');

    // Deleting the file is caught (even when it had no MCP servers).
    writeCj({ numStartups: 1 });
    const sBeforeDel = snapClaudeJson(cjFile);
    unlinkSync(cjFile);
    check(null, snapClaudeJson(cjFile) === 'absent' && snapClaudeJson(cjFile) !== sBeforeDel, 'deleting .claude.json is caught');
  }

  const after = snap();
  const changed = WATCH.filter((f) => after[f] !== before[f]);
  check(null, changed.length === 0, 'the real home\'s harness settings were not touched', changed.join(', '));
  code = R.done('test-real-states-readings');
} catch (e) {
  console.log('  ✗ the suite crashed: ' + (e && e.stack || e));
  code = 1;
} finally {
  if (server) await server.stop();
  if (server2) await server2.stop();
  RW.removeBase(base);
}
process.exit(code);
