#!/usr/bin/env node
/**
 * e2e-computers-agree.mjs — INFORMATION THAT MUST AGREE ACROSS COMPUTERS, and
 * within one computer, on a real multi-computer world
 * (scripts/world-computers.mjs). LIVE_LOCAL: real servers on 127.0.0.1, a
 * headless Chrome, real pointer presses (press-kit.mjs), the Backup remote a
 * local bare repository. No network, no model call.
 *
 * For a world of 2, then of 3 computers:
 *   1. computer A saves a handoff through the REAL MCP server (mcp/server.js
 *      over stdio, as an agent harness would: save_working_state with
 *      harness "Antigravity", scope "antigravity", project engine-sim);
 *   2. Back up now on A, then on every other computer, each through the UI
 *      (a real pointer press on the Backup page's Back up now);
 *   3. on every computer but A:
 *      · Agents' brain › engine-sim › Handoffs: the latest handoff is A's
 *        save, naming A's harness (Antigravity) and A's computer;
 *      · Home's "Who is working where" names A by its computer name;
 *      · ONE NUMBER PER QUESTION on the same computer: the rail's Setup figure,
 *        the Setup panel's head, Home's Setup chip and the server's overview
 *        agree; the projects with a ◆ in Agents' brain's sidebar are the
 *        projects Home lists under Needs you for Agents' brain;
 *      · the Handoffs, Agent harnesses and What they read tabs draw with no
 *        "Could not draw", no console error, no exception, no failed /api,
 *        for every project — idle here, with an OLDER instruction block here,
 *        and with no folder here among them.
 *
 *   node scripts/e2e-computers-agree.mjs [--only 2|3] [--out <dir>] [--keep]
 * Exits 1 when any check fails; writes <out>/agree-report.json.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { upWorld, downWorld, PROJECTS } from './world-computers.mjs';
import { findBrowser, openBrowser, makePage, goto, reload, settled, evalSafe, pressSel, setUiDetail, couldNotDraw } from './test-helpers/press-kit.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
const SIZES = val('--only') ? [Number(val('--only'))] : [2, 3];
const OUT = path.resolve(val('--out', path.join(os.tmpdir(), 'curator-agree-' + new Date().toISOString().replace(/[:.]/g, '-'))));
const KEEP = args.includes('--keep');

if (!findBrowser()) {
  console.log('⊘ e2e-computers-agree: no Chrome / Chromium / Edge found — skipped (it needs a real browser).');
  process.exit(0);
}

let passed = 0;
let failed = 0;
const checks = [];
function step(world, name, ok, detail) {
  checks.push({ world, name, ok: !!ok, detail: ok ? undefined : String(detail ?? '').slice(0, 1500) });
  if (ok) { passed++; console.log('  \x1b[32m✓\x1b[0m ' + name); }
  else { failed++; console.log('  \x1b[31m✗\x1b[0m ' + name + (detail ? ' — ' + String(detail).slice(0, 700) : '')); }
  return !!ok;
}

/** One save through the real MCP server, as an agent harness makes it (stdio JSON-RPC). */
async function mcpSave(c, argsObj, clientName) {
  const env = { ...process.env, ...c.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH']) delete env[k];
  const child = spawn(process.execPath, [path.join(REPO, 'mcp', 'server.js'), '--domains-path', c.domains], { cwd: REPO, env, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  const waiters = new Map();
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { const m = JSON.parse(line); if (m.id !== undefined && waiters.has(m.id)) { waiters.get(m.id)(m); waiters.delete(m.id); } } catch { /* not JSON */ }
    }
  });
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  let id = 0;
  const rpc = (method, params) => new Promise((resolve, reject) => {
    const my = ++id;
    const t = setTimeout(() => reject(new Error('MCP ' + method + ' timed out: ' + err.slice(-500))), 30000);
    waiters.set(my, (m) => { clearTimeout(t); resolve(m); });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: my, method, params }) + '\n');
  });
  try {
    await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: clientName, version: '1.0.0' } });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const r = await rpc('tools/call', { name: 'save_working_state', arguments: argsObj });
    return r;
  } finally {
    child.kill('SIGTERM');
  }
}

async function load(page, origin, view, { pro = false } = {}) {
  await setUiDetail(page, pro);
  await evalSafe(page, (v) => {
    localStorage.setItem('curator-next-theme', 'light');
    localStorage.setItem('curator-next-view', v);
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
  }, view);
  await reload(page);
  await settled(page, { quiet: 700, max: 20000 });
}

const words = (page, sel) => evalSafe(page, (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);
const errs = (evs) => evs.filter((e) => e.kind === 'console-error' || e.kind === 'exception' || e.kind === 'api-fail')
  .map((e) => e.kind === 'api-fail' ? `${e.method || ''} ${String(e.url).replace(/^https?:\/\/[^/]+/, '')} → ${e.status}` : `${e.kind}: ${e.text}`);

async function backUpNow(page, s, label) {
  await goto(page, s.origin + '/api/version');
  await load(page, s.origin, 'sync');
  let outcome = '';
  try {
    await pressSel(page, '#btn-sync-now');
    const t0 = Date.now();
    for (;;) {
      const st = await evalSafe(page, () => { const b = document.getElementById('btn-sync-now'); return { busy: !b || b.disabled || /Backing up/.test(b.textContent), text: (document.querySelector('#main') || document.body).textContent.replace(/\s+/g, ' ') }; });
      if (st && !st.busy && Date.now() - t0 > 1500) { outcome = (st.text.match(/(Backed up[^.]*\.|Nothing (new )?to back up[^.]*\.|Could not[^.]*\.|refused[^.]*\.)/) || [''])[0]; break; }
      if (Date.now() - t0 > 120000) { outcome = 'timed out'; break; }
      await delay(400);
    }
    await settled(page, { quiet: 700, max: 15000 });
  } catch (e) { outcome = 'press failed: ' + e.message; }
  step(label, `Back up now on ${s.name} (a real press) ends in a backed-up outcome`, /Backed up|Nothing (new )?to back up/.test(outcome), outcome || '(no outcome sentence on the page)');
  return outcome;
}

async function onComputer(page, W, s, A, label) {
  const c = W.W.computers.find((x) => x.key === s.key);
  await goto(page, s.origin + '/api/version');

  // ── The latest handoff of engine-sim names A's harness and A's computer.
  await load(page, s.origin, 'memory');
  try {
    await pressSel(page, '#sidebar .cur-sb-row', 'engine-sim');
    await settled(page, { quiet: 700, max: 15000 });
    await pressSel(page, '#main [role="tab"]', '^\\s*Handoffs');
    await settled(page, { quiet: 700, max: 15000 });
  } catch (e) { step(label, `${s.name}: reach Agents' brain › engine-sim › Handoffs`, false, e.message); }
  const card = await evalSafe(page, () => {
    const sec = document.querySelector('[data-prj-section="now"]');
    const h = sec && (sec.querySelector('.kit-ho-note') || sec);
    return h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 1200) : '';
  });
  step(label, `${s.name}: engine-sim's latest handoff is A's new save ("${A.headline}")`, typeof card === 'string' && card.includes(A.headline), card);
  step(label, `${s.name}: …and names A's agent harness (Antigravity)`, /Antigravity/.test(card || ''), card);
  step(label, `${s.name}: …and names A's computer (${A.name})`, (card || '').includes(A.name), card);

  // ── Home: Who is working where, Needs you, the Setup chip.
  await load(page, s.origin, 'home');
  await delay(1500);
  await settled(page, { quiet: 700, max: 15000 });
  const home = await evalSafe(page, () => ({
    presence: ((document.querySelector('.hm-presence') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    titles: [...document.querySelectorAll('.hm-presence .hm-pc-title')].map((t) => t.textContent.trim()),
    agentNeeds: [...document.querySelectorAll('.hm-needs .hm-need[data-brain="agents"]:not(.hm-need-snoozed)')].map((n) => (n.querySelector('.hm-need-title') || n).textContent.replace(/\s+/g, ' ').trim()),
    chip: ((document.getElementById('hm-setup-chip') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    rail: ((document.querySelector('#rail-setup .rail-setup-sub') || {}).textContent || '').trim(),
  }));
  step(label, `${s.name}: Home's "Who is working where" names ${A.name}`, (home.titles || []).some((t) => t.startsWith(A.name)) || (home.presence || '').includes(A.name), JSON.stringify(home.titles));
  const ov = await evalSafe(page, async () => (await fetch('/api/setup/connect/overview')).json());
  const fig = ov && typeof ov.ready === 'number' ? `${ov.ready}/${ov.counted}` : null;
  step(label, `${s.name}: the rail's Setup figure is the server's ready/counted (${fig})`, home.rail === fig, JSON.stringify({ rail: home.rail, fig }));
  if (home.chip) {
    const nums = (home.chip.match(/\d+/g) || []).map(Number);
    step(label, `${s.name}: Home's Setup chip says the same figure as the rail`, ov && nums.includes(ov.ready) && nums.includes(ov.counted) || (ov && ov.ready >= ov.counted && !/\d+ of \d+/.test(home.chip)), JSON.stringify({ chip: home.chip, fig }));
  }
  try {
    await pressSel(page, '#rail-setup');
    await delay(600);
    await settled(page, { quiet: 600, max: 15000 });
    const head = await words(page, '#su-title');
    const want = ov.ready >= ov.counted ? /all|\b(\d+) of \1\b/ : new RegExp('\\b' + ov.ready + ' of ' + ov.counted + '\\b');
    step(label, `${s.name}: the Setup panel's head says the same figure (${fig})`, want.test(head), JSON.stringify({ head, fig }));
    // The Agents' brain section of the panel, opened.
    const secHead = await evalSafe(page, () => { const b = document.querySelector('#setup-dock .su-sec-h[data-su-id="agents-brain"]'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : null; });
    const ovSec = (ov.sections || []).find((x) => x.id === 'agents-brain');
    if (ovSec && ovSec.shown !== false) step(label, `${s.name}: the panel draws the Agents' brain section the overview reports (${ovSec.state})`, secHead !== null, secHead);
  } catch (e) { step(label, `${s.name}: the rail's Setup entry opens the panel`, false, e.message); }

  // ── Agents' brain sidebar ◆ vs Home's Needs you (Agents' brain).
  await load(page, s.origin, 'memory');
  await delay(2500);
  await settled(page, { quiet: 700, max: 15000 });
  const marks = await evalSafe(page, () => [...document.querySelectorAll('#sidebar .cur-sb-row')].map((r) => {
    const name = ((r.querySelector('.cur-sb-name') || r).textContent || '').trim();
    const cnt = r.querySelector('.kit-count-need');
    const n = cnt ? Number((cnt.textContent.match(/\d+/) || ['0'])[0]) : 0;
    return { name, need: n, text: r.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) };
  }));
  const sbNeed = (marks || []).filter((m) => m.need > 0).map((m) => m.name).sort();
  const homeNeed = [...new Set(home.agentNeeds || [])].sort();
  step(label, `${s.name}: the projects with a ◆ in Agents' brain's sidebar are the projects under Home's Needs you`, JSON.stringify(sbNeed) === JSON.stringify(homeNeed.filter((n) => (marks || []).some((m) => m.name === n)).sort()) && homeNeed.every((n) => sbNeed.includes(n) || !(marks || []).some((m) => m.name === n)),
    JSON.stringify({ sidebar: sbNeed, home: homeNeed, rows: marks }));

  // ── Every project's three tabs draw without error, in Simple and in Pro.
  for (const pro of [false, true]) {
    for (const p of PROJECTS) {
      const kind = c.repos[p.domain + '/' + p.project] ? c.repos[p.domain + '/' + p.project].kind : 'no folder';
      for (const tab of ['Handoffs', 'Agent harnesses', 'What they read']) {
        const m = page.mark();
        let reach = null;
        try {
          await load(page, s.origin, 'memory', { pro });
          await pressSel(page, '#sidebar .cur-sb-row', p.project);
          await settled(page, { quiet: 600, max: 15000 });
          await pressSel(page, '#main [role="tab"]', '^\\s*' + tab);
          await delay(400);
          await settled(page, { quiet: 700, max: 15000 });
        } catch (e) { reach = e.message; }
        const cnd = (await couldNotDraw(page)).filter((x) => x.visible).map((x) => x.text);
        const e = errs(page.since(m));
        step(label, `${s.name} ${pro ? 'Pro' : 'Simple'}: ${p.project} (folder here: ${kind}) › ${tab} draws without error`, !reach && !cnd.length && !e.length,
          JSON.stringify({ reach, couldNotDraw: cnd, errors: e.slice(0, 6) }));
      }
    }
  }
}

mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
let b = null;
try {
  b = await openBrowser();
  for (const n of SIZES) {
    const label = `${n} computers`;
    console.log(`\n═══ A world of ${n} computers ═══`);
    const W = await upWorld({ computers: n });
    const cleanup = async () => { if (b) await b.close(); await downWorld(W, { keep: KEEP }); process.exit(130); };
    process.once('SIGINT', cleanup); process.once('SIGTERM', cleanup);
    try {
      const [sA, ...rest] = W.servers;
      const cA = W.W.computers[0];
      const A = { name: cA.name, headline: `Carry reaches the third column (${n}-computer run)` };
      const r = await mcpSave(cA, { project: 'engine-sim', domain: 'early-computing', scope: 'antigravity', harness: 'Antigravity', model: 'gemini-3-pro',
        headline: A.headline, now_state: 'The carry from the second into the third column works.', next_steps: ['Carry into the fourth column.'] }, 'antigravity');
      const text = JSON.stringify(r && r.result || r).slice(0, 400);
      step(label, `${cA.name}: save_working_state through the real MCP server succeeds`, r && r.result && !r.result.isError, text);
      const page = await makePage(b.conn);
      await page.setViewport(1440, 1000, 1);
      await backUpNow(page, sA, label);
      for (const s of rest) await backUpNow(page, s, label);
      for (const s of rest) { console.log(`  — on ${s.name}`); await onComputer(page, W, s, A, label); }
      await page.close();
    } finally {
      await downWorld(W, { keep: KEEP });
    }
  }
} catch (e) {
  console.error(e.stack || e);
  failed++;
  checks.push({ name: 'fatal', ok: false, detail: String(e.stack || e) });
} finally {
  if (b) await b.close();
}
writeFileSync(path.join(OUT, 'agree-report.json'), JSON.stringify({ passed, failed, minutes: (Date.now() - t0) / 60000, checks }, null, 1));
console.log(`\n${passed} passed, ${failed} failed (${((Date.now() - t0) / 60000).toFixed(1)} min) — ${path.join(OUT, 'agree-report.json')}`);
process.exit(failed ? 1 : 0);
