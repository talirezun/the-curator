#!/usr/bin/env node
/**
 * e2e-real-computer.mjs — LIVE_LOCAL. v4.17.1 GATE (G3, G4): THE REAL-COMPUTER
 * GATE. v4.17.0 passed every simulated gate and failed on the owner's real
 * machines; this runs a candidate on a COPY of this computer's real setup.
 *
 *   · the user-data folder and the knowledge folder of THIS computer are
 *     COPIED into the OS temp folder (API keys, tokens and Shared Brain
 *     settings left out; Backup's remote pointed at a folder that does not
 *     exist, so nothing is pushed or fetched);
 *   · each project folder the app knows is a fresh clone of the real one
 *     (shared objects, read-only on the original) with its root instruction
 *     files copied over from the real working tree — tracked, modified,
 *     git-ignored and symlinked exactly as they are;
 *   · HOME is a sandbox built from the owner's real harness settings
 *     (scripts/fixtures/real-states/, test-helpers/real-world.mjs), so Connect
 *     writes there and never into the real ~/.config, ~/.codex, ~/.claude…;
 *   · the server is the candidate's src/server.js, isolated
 *     (CURATOR_TEST_USER_DATA_DIR, CURATOR_TEST_DOMAINS_DIR,
 *     CURATOR_TEST_INSTALL_HOME, no browser opened, no outbound fetch), with a
 *     preload that counts every child process it starts
 *     (fixtures/real-states/spawn-counter.mjs);
 *   · a real browser over CDP, REAL pointer presses at hit-tested coordinates
 *     (test-helpers/press.mjs), Simple mode, 1440 px.
 *
 * It asserts, per finding id (FINDINGS-v4171):
 *   R2  page load ≤ 60 git children; idle on Home with Setup closed ≤ 1 git
 *       child per minute (measured over --idle minutes, default 3)
 *   C1  Home's Needs you: one row per project (never one per harness per file)
 *   C5  one word per state: never both words of a pair on one screen
 *   D4  Simple shows plain words: no ISO time, no reason code, no raw id
 *   R1  every need row on Home is resolved BY THE APP: its own button, then at
 *       most two more presses of the primary action Setup shows, and the row
 *       is gone from Home (owner: "no dead ends")
 *   D1  presses from Home to done ≤ 3 (the same walk, counted)
 *
 * Acceptance ratchet as the offline suites (test-helpers/pending-ratchet.mjs):
 * the ids in PENDING are what v4.17.0 fails here; REAL_STATES_STRICT=1 makes
 * them red (the release gate). Skips with ⊘ when this computer has no
 * The Curator user data, or no browser.
 *
 *   node scripts/e2e-real-computer.mjs [--idle <min>] [--wall <min>] [--keep] [--rows <n>]
 * Writes real-computer-report.json in the temp folder it prints (kept with --keep).
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync, copyFileSync, constants as fsc,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import * as RW from './test-helpers/real-world.mjs';
import { ratchet } from './test-helpers/pending-ratchet.mjs';
import * as P from './test-helpers/press.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const IDLE_MIN = Number(opt('--idle', '3'));
const WALL_MIN = Number(opt('--wall', '20'));
const MAX_ROWS = Number(opt('--rows', '20'));
const KEEP = args.includes('--keep');
const SCRIPT = 'e2e-real-computer.mjs';

const CODE_WORDS = ['cli_unverified_result', 'location_unverified', 'repo_not_set', 'block_edited', 'block_twice', 'block_wrong_project', 'block_cap', 'repo_missing', 'cli_not_found', 'cli_script_shim', 'cli_failed', 'config_unreadable', 'plan_changed', 'run_not_found'];
const PAIRS = [['Instructions old', 'Update available'], ['No instructions', 'has no Curator section'], ['need a step', 'Needs you'], ['Ready', 'Done'], ['To do', 'Needs you']];
let checker = null;

// R2 closed 2026-12-14 (v4.17.1 P): page load 195 → 58–63 git children (one reading per project
// repository, the instruction preview no longer a write, the Sync ref readers single flight),
// idle 2.3 → 0 a minute (the watched Sync status lives 5 min, growing to 20 while unchanged).
const PENDING = {};
const R = ratchet(PENDING);
const { check, section } = R;

let doing = 'starting';
const wall = setTimeout(() => {
  console.log(`  ✗ wall clock: past ${WALL_MIN} min while ${doing}`);
  cleanup().finally(() => P.hardExit(1, SCRIPT));
}, WALL_MIN * 60_000);
wall.unref();

// ── The real computer, read-only ────────────────────────────────────────
const REAL_UD = path.join(os.homedir(), 'Library', 'Application Support', 'The Curator');
if (!existsSync(path.join(REAL_UD, '.curator-config.json'))) {
  console.log('⊘ This computer has no The Curator user data (' + path.join('~', 'Library', 'Application Support', 'The Curator') + ') — the real-computer gate runs only on an owner\'s computer. Skipping.');
  P.hardExit(0, SCRIPT);
}
if (!P.findBrowser()) { console.log('⊘ No Chrome/Chromium/Edge on this computer — skipping.'); P.hardExit(0, SCRIPT); }

const base = RW.tempBase('computer');
let server = null; let B = null;
async function cleanup() {
  try { if (B) await B.close(); } catch { /* gone */ }
  try { if (server) await server.stop(); } catch { /* gone */ }
  if (!KEEP) RW.removeBase(base); else console.log('  kept: ' + base);
}

const g = (a, o = {}) => RW.git(a, o);

/** A clone that shares the real repository's objects (read-only there) with its root files as they really are. */
function copyRepo(real, dest) {
  g(['clone', '-q', '--shared', '--no-checkout', real, dest]);
  g(['sparse-checkout', 'set', '--no-cone', '/*', '!/*/'], { cwd: dest });
  g(['checkout', '-q'], { cwd: dest });
  for (const n of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md', '.curator-project', '.gitignore', 'CLAUDE.local.md']) {
    const s = path.join(real, n); const d = path.join(dest, n);
    let st = null;
    try { st = lstatSync(s); } catch { st = null; }
    rmSync(d, { force: true });
    if (!st) continue;
    if (st.isSymbolicLink()) symlinkSync(readlinkSync(s), d); else if (st.isFile()) copyFileSync(s, d);
  }
  try { const url = execFileSync('git', ['-C', real, 'remote', 'get-url', 'origin']).toString().trim().replace(/\/\/[^@/]*@/, '//'); g(['remote', 'set-url', 'origin', url], { cwd: dest }); } catch { /* no origin */ }
}

const report = { base, startedAt: new Date().toISOString(), spawns: {}, rows: [], words: [], findings: {} };
let code = 1;
try {
  section('the copy of this computer');
  doing = 'building the sandbox home from the real-state fixtures';
  const world = await RW.buildRealWorld(base, { knowledge: false, only: [] });
  const realCfg = JSON.parse(readFileSync(path.join(REAL_UD, '.curator-config.json'), 'utf8'));
  doing = 'copying the knowledge folder';
  const realDomains = realCfg.domainsPath && existsSync(realCfg.domainsPath) ? realCfg.domainsPath : null;
  check(null, !!realDomains, 'this computer has a knowledge folder', realCfg.domainsPath ? '(set, missing)' : '(not set)');
  if (!realDomains) throw new Error('no knowledge folder to copy');
  rmSync(world.domains, { recursive: true, force: true });
  execFileSync('cp', ['-cR', realDomains, world.domains]);
  doing = 'copying the user data';
  for (const n of ['.curator-install-id', '.curator-machine-id', '.health-summary.json', '.mcp-usage.jsonl', 'needs-snooze.json', '.mcp-installs.json']) {
    if (existsSync(path.join(REAL_UD, n))) copyFileSync(path.join(REAL_UD, n), path.join(world.userData, n));
  }
  for (const d of ['.setup-readings', '.recent-new-pages']) if (existsSync(path.join(REAL_UD, d))) cpSync(path.join(REAL_UD, d), path.join(world.userData, d), { recursive: true });
  if (existsSync(path.join(REAL_UD, '.setup-install', 'runs.jsonl'))) { mkdirSync(path.join(world.userData, '.setup-install'), { recursive: true }); copyFileSync(path.join(REAL_UD, '.setup-install', 'runs.jsonl'), path.join(world.userData, '.setup-install', 'runs.jsonl')); }
  // Backup: the real knowledge git, copied, its remote a folder that does not exist.
  let sync = null;
  try { sync = JSON.parse(readFileSync(path.join(REAL_UD, '.sync-config.json'), 'utf8')); } catch { sync = null; }
  if (sync && sync.gitDir && existsSync(sync.gitDir)) {
    doing = 'copying the Backup git folder';
    const gd = path.join(base, 'knowledge-git');
    execFileSync('cp', ['-cR', sync.gitDir, gd]);
    g(['--git-dir', gd, 'remote', 'set-url', 'origin', 'file://' + path.join(base, 'no-such-remote.git')]);
    g(['--git-dir', gd, 'config', 'curator.workTree', world.domains]);
    writeFileSync(path.join(world.userData, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/no-such-brain.git', token: '', gitDir: gd }, null, 2), { mode: 0o600 });
  }
  // Every project folder: a clone of the real one.
  doing = 'copying the project folders';
  const projectRepos = {};
  for (const [id, real] of Object.entries(realCfg.projectRepos || {})) {
    if (!existsSync(path.join(real, '.git'))) continue;
    const dest = path.join(base, 'repos', id.replace(/[^\w.-]+/g, '__'));
    mkdirSync(path.dirname(dest), { recursive: true });
    try { copyRepo(real, dest); projectRepos[id] = dest; } catch (e) { console.log('  (could not copy the folder of ' + id + ': ' + String(e.message).split('\n')[0] + ')'); }
  }
  const cfg = { ...realCfg, domainsPath: world.domains, projectRepos, geminiApiKey: 'AIza-COPY-FAKE-not-a-credential', uiDetail: 'simple' };
  for (const k of ['openrouterApiKey', 'anthropicApiKey', 'githubReadToken', 'sharedBrainEnabled']) delete cfg[k];
  writeFileSync(path.join(world.userData, '.curator-config.json'), JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  console.log(`  copied: knowledge folder, ${Object.keys(projectRepos).length} project folders, user data (no keys, no Shared Brain)`);

  // OpenCode's real CLI as the vendor command (the app runs it only from the temp folder).
  const bin = path.join(base, 'bin');
  mkdirSync(bin, { recursive: true });
  const ocDir = path.join(os.homedir(), 'Library', 'Application Support', 'ai.opencode.desktop', 'cli');
  try { const v = readdirSync(ocDir).filter((n) => /^\d/.test(n)).sort().pop(); if (v) copyFileSync(path.join(ocDir, v, 'opencode-cli'), path.join(bin, 'opencode'), fsc.COPYFILE_FICLONE); } catch { /* no OpenCode here */ }

  const spawnLog = path.join(base, 'spawns.jsonl');
  writeFileSync(spawnLog, '');
  doing = 'starting the server';
  server = await RW.startRealServer(world, {
    preload: [path.join(RW.FIX, 'spawn-counter.mjs')],
    extraEnv: { CURATOR_GATE_SPAWN_LOG: spawnLog, CURATOR_TEST_SETUP_BIN_DIR: bin },
  });
  const spawns = () => readFileSync(spawnLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const gitIn = (t0, t1) => spawns().filter((s) => s.file === 'git' && s.t >= t0 && s.t < t1);

  doing = 'opening the browser';
  B = await P.openBrowser();
  check(null, !!B, 'a browser opened');
  const page = await P.makeGatePage(B.conn);
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await P.applyCombo(page, { mode: 'simple', theme: 'light' }).catch(() => {});

  // ── R2: page load ───────────────────────────────────────────────────
  section('R2 — the computer is never overloaded');
  doing = 'loading Home';
  const tLoad = Date.now();
  await P.goto(page, server.origin + '/');
  await P.evalSafe(page, () => { localStorage.setItem('curator-next-view', 'home'); localStorage.setItem('curator-next-pro', '0'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); });
  await P.reload(page);
  await P.settled(page, { quiet: 800, max: 20000 });
  await delay(10_000);
  const load = gitIn(tLoad, Date.now());
  report.spawns.pageLoad = { git: load.length, bySub: tally(load.map((s) => s.sub)) };
  console.log(`  page load (until settled + 10 s): ${load.length} git children ${JSON.stringify(report.spawns.pageLoad.bySub)}`);
  check('R2', load.length <= 60, 'page load: at most 60 git children', load.length);   // v4.19.0: 59 → 52 measured on the fixture computer (resource-gate.mjs)
  if (process.env.CURATOR_GATE_SPAWN_WHERE === '1') await printSites(server.origin, 'page load');
  doing = `idling on Home for ${IDLE_MIN} min`;
  const tIdle = Date.now();
  await delay(IDLE_MIN * 60_000);
  const idle = gitIn(tIdle, Date.now());
  const perMin = idle.length / IDLE_MIN;
  report.spawns.idle = { minutes: IDLE_MIN, git: idle.length, perMinute: perMin, bySub: tally(idle.map((s) => s.sub)) };
  console.log(`  idle on Home, Setup closed, ${IDLE_MIN} min: ${idle.length} git children (${perMin.toFixed(1)}/min) ${JSON.stringify(report.spawns.idle.bySub)}`);
  check('R2', perMin <= 1, 'idle: at most 1 git child per minute', perMin.toFixed(1) + '/min');
  if (process.env.CURATOR_GATE_SPAWN_WHERE === '1') await printSites(server.origin, 'after idle');

  // ── C1, C5, D4 on Home ──────────────────────────────────────────────
  section('Home in Simple — one row per project, one word per state, plain words');
  doing = 'reading Home';
  const rows0 = await homeRows(page);
  report.home = rows0;
  console.log(`  Needs you: ${rows0.length} row(s)` + rows0.map((r) => '\n    · ' + r.title + (r.detail ? '  [' + r.detail + ']' : '')).join(''));
  const projectsKnown = await projectNames(server.origin);
  const perProject = {};
  // v4.17.1 (A31 rule 2, picture 01b): a row is TITLED by its project (or its agent); its detail is
  // free text ("Curator skills not found" is not the project "curator"), so only the title counts.
  for (const r of rows0) for (const p of projectsKnown) if (new RegExp('^' + esc(p) + '$').test(r.title.trim())) perProject[p] = (perProject[p] || 0) + 1;
  const twice = Object.entries(perProject).filter(([, n]) => n > 1);
  check('C1', twice.length === 0, 'one Needs you row per project', JSON.stringify(Object.fromEntries(twice)));
  // v4.17.1 (A31, picture 01b, owner question 1): an AGENT's own need (connect, skills) is one row
  // titled by the agent alone ("OpenCode", "Codex"); a harness-per-file row ("Antigravity: its skills
  // are not installed yet", "Codex · Instructions old") is the C1 failure.
  const harnessRows = rows0.filter((r) => /^(Claude app|Claude Code|Codex|Antigravity|OpenCode)\b/.test(r.title));
  const perFile = harnessRows.filter((r) => !/^(Claude app( \(chat\))?|Claude Code|Codex|Antigravity|OpenCode)$/.test(r.title.trim()));
  const agentTwice = harnessRows.map((r) => r.title.trim()).filter((t, i, a) => a.indexOf(t) !== i);
  check('C1', perFile.length === 0 && agentTwice.length === 0, 'an agent\'s row is titled by the agent alone, once (never one row per harness per file)', harnessRows.map((r) => r.title).join(' | '));
  await wordChecks(page, 'Home');

  // ── R1 / D1: press every need to done ───────────────────────────────
  section('R1 / D1 — every need on Home is resolved by the app, in at most 3 presses');
  const tried = new Set();
  for (let n = 0; n < MAX_ROWS; n++) {
    doing = 'opening Home for the next need';
    await openHome(page);
    const rows = await homeRows(page);
    const row = rows.find((r) => !tried.has(r.key) && r.fixId);
    if (!row) break;
    tried.add(row.key);
    // A Health review is a DECISION the person makes (R5: lower urgency): its press
    // must land where the choices are; it is not pressed through on their behalf.
    if (/\bHealth\b/.test(row.detail)) {
      await ensureInSight(page, row);
      await P.pressSel(page, '#' + CSS_ID(row.fixId)).catch(() => {});
      await delay(400); await P.settled(page, { quiet: 600, max: 15000 });
      const t = await screenText(page);
      check(null, /choice|review|duplicate|merge/i.test(t), `"${row.title}" lands where its choices are`, t.slice(0, 200));
      report.rows.push({ title: row.title, detail: row.detail, decision: true });
      console.log(`  · ${row.title}: a decision for the person (Health) — lands on its choices`);
      continue;
    }
    doing = `resolving "${row.title}"`;
    const res = await resolveRow(page, row);
    report.rows.push({ title: row.title, detail: row.detail, ...res });
    console.log(`  · ${row.title}: ${res.resolved ? 'resolved' : 'NOT resolved'} after ${res.presses} press(es)${res.why ? ' — ' + res.why : ''}`);
    check('R1', res.resolved, `the app resolves "${row.title}"`, res.why || res.trail.join(' → '));
    check('D1', res.resolved && res.presses <= 3, `"${row.title}" is done in at most 3 presses from Home`, (res.resolved ? 'done in ' : 'not done after ') + res.presses + ': ' + res.trail.join(' → '));
    for (const w of res.words || []) report.words.push(w);
  }
  if (!tried.size) check(null, true, 'Home showed no need with a button (nothing to resolve)');
  const left = await (async () => { await openHome(page); return homeRows(page); })();
  report.left = left;
  console.log(`  left on Home after the walk: ${left.length} row(s)`);

  code = R.done('e2e-real-computer');
} catch (e) {
  console.log('  ✗ the gate crashed while ' + doing + ': ' + (e && e.stack || e));
  code = 1;
} finally {
  try { writeFileSync(path.join(base, 'real-computer-report.json'), JSON.stringify(report, null, 2)); } catch { /* gone */ }
  if (KEEP) console.log('  report: ' + path.join(base, 'real-computer-report.json'));
  await cleanup();
}
P.hardExit(code, SCRIPT);

// ── helpers ─────────────────────────────────────────────────────────────
/** Diagnosis only (CURATOR_GATE_SPAWN_WHERE=1): the app's own content-free count by call site, cumulative. */
async function printSites(origin, when) {
  try {
    const j = await (await fetch(origin + '/api/diagnostics/spawns')).json();
    const list = (j.bySite || (j.spawns && j.spawns.bySite) || []).slice(0, 30);
    console.log(`  call sites (${when}, cumulative):` + list.map((x) => `\n    ${String(x.n).padStart(4)}  ${x.site}`).join(''));
  } catch (e) { console.log('  (call sites unavailable: ' + String(e.message || e).slice(0, 80) + ')'); }
}
function tally(list) { const o = {}; for (const x of list) o[x || '?'] = (o[x || '?'] || 0) + 1; return o; }
function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

async function projectNames(origin) {
  try {
    const r = await (await fetch(origin + '/api/memory/projects/needs-summary')).json();
    return [...new Set((r.projects || []).map((p) => p.slug))].filter((s) => s && s.length > 2);
  } catch { return []; }
}

async function openHome(page) {
  await P.evalSafe(page, () => { localStorage.setItem('curator-next-view', 'home'); });
  await P.reload(page);
  await P.settled(page, { quiet: 800, max: 20000 });
  // Home re-reads while the needs run computes: wait for it to finish (≤ 30 s).
  for (let i = 0; i < 30; i++) {
    const busy = await P.evalSafe(page, () => !!document.querySelector('.hm-near [aria-busy="true"]'));
    if (busy !== true) break;
    await delay(1000);
  }
}

async function homeRows(page) {
  const r = await P.evalSafe(page, () => [...document.querySelectorAll('li.hn-need[data-state="needs-you"]:not(.hn-put-item)')].map((li) => {
    const b = li.querySelector('.hn-acts button:not([data-put-away]), .hn-acts a');
    return { key: li.getAttribute('data-need'), title: (li.querySelector('.hn-full-title') || {}).textContent || '', detail: ((li.querySelector('.hn-full-detail') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
      fixId: b && b.id ? b.id : null, fixLabel: b ? b.textContent.replace(/\s+/g, ' ').trim() : null, inFold: !!li.closest('#hn-fold') };
  }));
  return Array.isArray(r) ? r : [];
}

async function ensureInSight(page, row) {
  if (!row.inFold) return;
  const closed = await P.evalSafe(page, () => document.getElementById('hn-fold')?.getAttribute('data-open') !== 'true' && !!document.getElementById('hn-more'));
  if (closed) { await P.pressSel(page, '#hn-more'); await delay(400); }
}

/** The visible text of the screen (Home, Setup's panel, an open drawer or dialog). */
async function screenText(page, o) {
  const t = await P.evalSafe(page, (words) => {
    const parts = [];
    for (const el of [document.getElementById('main'), document.getElementById('setup-dock'), ...document.querySelectorAll('[role="dialog"], .kit-drawer')]) {
      if (!el || el.hidden || !(el.getBoundingClientRect().width > 0) || !el.innerText) continue;
      if (!words) { parts.push(el.innerText); continue; }
      // The app's OWN words only: a file's lines shown as they are (a diff, a path, code) are the
      // file's text, not words the app chose (picture 03a draws the short section's own lines).
      const c = el.cloneNode(true);
      c.querySelectorAll('.kit-diff, code, pre').forEach((x) => x.remove());
      document.body.appendChild(c); c.style.cssText = 'position:absolute;left:-99999px;top:0;width:' + el.getBoundingClientRect().width + 'px';
      parts.push(c.innerText); c.remove();
    }
    return parts.join('\n');
  }, !!(o && o.words));
  return typeof t === 'string' ? t : '';
}

async function wordChecks(page, where) {
  const t = await screenText(page, { words: true });
  const iso = t.match(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z?\b/g) || [];
  check('D4', iso.length === 0, `${where}: no ISO time in Simple`, iso.slice(0, 3).join(' '));
  const codes = (t.match(/\b[a-z]+(?:_[a-z]+)+\b/g) || []).filter((w) => CODE_WORDS.includes(w) || w.split('_').length >= 3);
  check('D4', codes.length === 0, `${where}: no reason code in Simple`, [...new Set(codes)].slice(0, 5).join(' '));
  const ids = t.match(/\b(claude-desktop|claude-code|gemini-cli)\b|\b(no|older) block\b|\b[a-z]+\/[a-z][\w-]+ ·|\b[a-z][\w-]+-[0-9a-f]{6}\b/g) || [];
  check('D4', ids.length === 0, `${where}: no raw id in Simple`, [...new Set(ids)].slice(0, 5).join(' | '));
  for (const [a, b] of PAIRS) {
    const both = new RegExp('\\b' + esc(a) + '\\b').test(t) && new RegExp('\\b' + esc(b) + '\\b').test(t);
    check('C5', !both, `${where}: one word per state ("${a}" and "${b}" never together)`);
  }
}

/**
 * Press the row's own button, then up to two primaries Setup (or a preview)
 * shows; after each press go Home and see whether the row is gone.
 */
async function resolveRow(page, row) {
  const trail = [];
  let presses = 0;
  const words = [];
  try {
    await ensureInSight(page, row);
    await P.pressSel(page, '#' + CSS_ID(row.fixId));
    presses++; trail.push(row.fixLabel || 'its button');
    await delay(400); await P.settled(page, { quiet: 600, max: 15000 });
    await wordChecks(page, `after "${row.fixLabel}" on "${row.title}"`);
    for (let k = 0; k < 4; k++) {
      if (await rowGone(page, row)) return { resolved: true, presses, trail, words };
      const next = await P.evalSafe(page, () => {
        const scope = [...document.querySelectorAll('[role="dialog"], .kit-drawer, #setup-dock')].filter((e) => !e.hidden && e.getBoundingClientRect().width > 0);
        for (const s of scope) {
          const b = [...s.querySelectorAll('button[data-kit-btn="primary"]')].find((x) => !x.disabled && x.getBoundingClientRect().width > 0);
          if (b) { if (!b.id) b.id = 'gate-next-' + Math.random().toString(36).slice(2, 8); return { id: b.id, label: b.textContent.replace(/\s+/g, ' ').trim() }; }
        }
        return null;
      });
      if (!next || next.__error) {
        const seen = await P.evalSafe(page, () => {
          const scope = [...document.querySelectorAll('[role="dialog"], .kit-drawer, #setup-dock, #main')].filter((e) => !e.hidden && e.getBoundingClientRect().width > 0);
          const where = scope.map((s) => s.id || s.className.split(' ')[0]).join(',');
          const btns = scope.flatMap((s) => [...s.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => (b.getAttribute('data-kit-btn') || '-') + ':' + b.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)));
          return where + ' | ' + [...new Set(btns)].slice(0, 14).join(' ; ');
        });
        return { resolved: false, presses, trail, words, why: 'no primary action the app can take after ' + presses + ' press(es); on screen: ' + String(seen).slice(0, 600) };
      }
      if (/copy/i.test(next.label)) return { resolved: false, presses, trail: [...trail, next.label], words, why: 'the only action is to copy a prompt for someone else to do it' };
      await P.pressSel(page, '#' + CSS_ID(next.id));
      presses++; trail.push(next.label);
      await delay(600); await P.settled(page, { quiet: 800, max: 30000 });
      await wordChecks(page, `after "${next.label}" on "${row.title}"`);
    }
    return { resolved: await rowGone(page, row), presses, trail, words, why: 'still on Home after ' + presses + ' presses' };
  } catch (e) {
    return { resolved: false, presses, trail, words, why: 'a press failed: ' + String(e.message || e).slice(0, 200) };
  }
}

function CSS_ID(id) { return String(id).replace(/([^\w-])/g, '\\$1'); }

/** Is the row gone from Home's Needs you? Read in a SECOND tab, so the flow in the first is never disturbed. */
async function rowGone(_page, row) {
  if (!checker) {
    checker = await P.makeGatePage(B.conn);
    await checker.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await P.goto(checker, server.origin + '/');
  }
  await openHome(checker);
  const rows = await homeRows(checker);
  return !rows.some((r) => r.key === row.key);
}
