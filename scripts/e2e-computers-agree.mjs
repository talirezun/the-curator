#!/usr/bin/env node
/**
 * e2e-computers-agree.mjs — THE COMPUTERS-AGREE RELEASE GATE (v4.17.0,
 * contract §5 T1). One question, one number, on every screen of every
 * computer; and a fact that travels by Backup reads the same on each.
 * LIVE_LOCAL: real servers on 127.0.0.1 (scripts/world-computers.mjs: each
 * computer its own user data, knowledge folder and FAKE HOME, one local bare
 * repository as the Backup remote), a headless Chrome, every press a real
 * pointer press (scripts/test-helpers/press.mjs). No network, no model call.
 *
 * For a world of 2, then of 3 computers:
 *   1. computer A saves a handoff through the REAL MCP server (mcp/server.js
 *      over stdio, as an agent harness does: save_working_state, scope
 *      "antigravity", project engine-sim);
 *   2. Back up now on A, then on every other computer, then on A again (so
 *      every computer has every other's saves) — each a real press on the
 *      Backup page's Back up now;
 *   3. on EVERY computer:
 *      · THE TRAVELLED FACT: engine-sim's latest handoff is A's save, naming
 *        A's agent harness (Antigravity) and A's computer — the same on all;
 *        Home's "Who is working where" names A on the others;
 *      · SETUP'S FIGURE: the rail's Setup figure = the server's ready/counted
 *        = the Setup panel's head;
 *      · HOME'S COUNT: the rail's Home badge = Home's "Needs you" figure;
 *      · PER PROJECT, one number: the ◆ count on the project's row in Agents'
 *        brain's sidebar = Setup's item for that project (its mark's count,
 *        0 unless it needs you) = the Needs you rows on Home that name the
 *        project = the ◆ figure on the project page's Handoffs tab;
 *      · SETUP'S SECTION LINE: "N projects need you" in Setup's Agents' brain
 *        section = the projects Setup itself marks as needing you;
 *      · every project's Handoffs, Agent harnesses and What they read tabs
 *        draw with no "Could not draw", console error, exception, failed /api
 *        or vocabulary fault, in Simple and in Pro.
 *
 *   node scripts/e2e-computers-agree.mjs [--only 2|3] [--no-tabs] [--wall <min>] [--out <dir>] [--keep]
 * Exits 1 when any check fails; writes <out>/agree-report.json.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { upWorld, downWorld, PROJECTS, COMPUTERS } from './world-computers.mjs';
import { findBrowser, openBrowser, makeGatePage, goto, settled, evalSafe, pressSel, setUiDetail, couldNotDraw, vocabFaults, errorsOf, fmtErr, withTimeout, hardExit } from './test-helpers/press.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
const SIZES = val('--only') ? [Number(val('--only'))] : [2, 3];
const TABS = !args.includes('--no-tabs');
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
    return await rpc('tools/call', { name: 'save_working_state', arguments: argsObj });
  } finally {
    child.kill('SIGTERM');
  }
}

async function load(page, origin, view, { pro = false } = {}) {
  await goto(page, origin + '/api/version');
  await setUiDetail(page, pro);
  await evalSafe(page, (v) => {
    localStorage.setItem('curator-next-theme', 'light');
    localStorage.setItem('curator-next-view', v);
    localStorage.setItem('curator-next-onboarding-dismissed-v1', '1');
    sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1');
  }, view);
  await goto(page, origin + '/');
  await settled(page, { quiet: 700, max: 20000 });
}

async function backUpNow(page, s, label) {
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
}

/**
 * v4.17.0 gate (bug 6): never a raw machine id on Home — before this
 * computer pulled another's computer file it reads "Another computer", after
 * it the computer's name. Checks Home's main text (the Needs you rows, Who is
 * working where) for any of the world's machine ids or their install ids.
 */
async function noRawMachineId(page, s, label, when) {
  await load(page, s.origin, 'home');
  await delay(1200);
  await settled(page, { quiet: 700, max: 15000 });
  const text = await evalSafe(page, () => (document.querySelector('#main') || document.body).textContent.replace(/\s+/g, ' '));
  const ids = COMPUTERS.flatMap((c) => [c.machine, c.id]);
  const hits = ids.filter((id) => String(text || '').includes(id));
  step(label, `${s.name} (${when}): Home names no computer by a raw machine id`, typeof text === 'string' && hits.length === 0, json({ hits, around: hits.map((h) => text.slice(Math.max(0, text.indexOf(h) - 60), text.indexOf(h) + 60)) }));
}

const num = (t) => { const m = String(t || '').match(/\d+/); return m ? Number(m[0]) : 0; };
const json = (o) => JSON.stringify(o);

async function onComputer(page, W, s, A, label, isA) {
  const c = W.W.computers.find((x) => x.key === s.key);

  // ── The travelled fact: engine-sim's latest handoff.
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
  step(label, `${s.name}: engine-sim's latest handoff is A's save ("${A.headline}")`, typeof card === 'string' && card.includes(A.headline), card);
  step(label, `${s.name}: …naming A's agent harness (Antigravity)`, /Antigravity/.test(card || ''), card);
  step(label, `${s.name}: …and A's computer (${A.name})`, (card || '').includes(A.name), card);

  // ── Home and the rail.
  await load(page, s.origin, 'home');
  await delay(1500);
  await settled(page, { quiet: 700, max: 15000 });
  const home = await evalSafe(page, () => {
    const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const head = document.querySelector('.hm-needs .hm-sec-head');
    const homeBtn = document.querySelector('#rail .rail-btn[data-view="home"]');
    return {
      titles: [...document.querySelectorAll('.hm-presence .hm-pc-title')].map(t),
      needsHead: t(head),
      needsFigure: head && head.querySelector('.kit-count') ? t(head.querySelector('.kit-count')) : '',
      railHome: homeBtn && homeBtn.querySelector('.rail-badge') ? t(homeBtn.querySelector('.rail-badge')) : '',
      railSetup: t(document.querySelector('#rail-setup .rail-setup-sub')),
      // Each agents' need row and the projects its detail names ("Agents’ brain · a, b · …").
      agentRows: [...document.querySelectorAll('.hm-needs .hm-need[data-brain="agents"]:not(.hm-need-snoozed)')].map((n) => {
        const d = t(n.querySelector('.hm-need-detail'));
        const m = d.match(/^Agents[’'] brain · ([^·]+)/);
        return { title: t(n.querySelector('.hm-need-title')), projects: m ? m[1].split(',').map((x) => x.trim()).filter(Boolean) : [] };
      }),
    };
  });
  if (!isA) step(label, `${s.name}: Home's "Who is working where" names ${A.name}`, (home.titles || []).some((x) => x.startsWith(A.name)), json(home.titles));
  step(label, `${s.name}: the rail's Home badge says Home's Needs you figure (${home.needsFigure || 'none'})`, num(home.railHome) === num(home.needsFigure), json({ rail: home.railHome, head: home.needsHead }));

  const ov = await evalSafe(page, async () => (await fetch('/api/setup/connect/overview')).json());
  const fig = ov && typeof ov.ready === 'number' ? `${ov.ready}/${ov.counted}` : null;
  step(label, `${s.name}: the rail's Setup figure is the server's ready/counted (${fig})`, !!fig && home.railSetup === fig, json({ rail: home.railSetup, fig }));
  try {
    await pressSel(page, '#rail-setup');
    await delay(600);
    await settled(page, { quiet: 600, max: 15000 });
    const head = await evalSafe(page, () => { const e = document.getElementById('su-title'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    const want = ov.ready >= ov.counted ? /all|\b(\d+) of \1\b|ready/i : new RegExp('\\b' + ov.ready + ' of ' + ov.counted + '\\b');
    step(label, `${s.name}: the Setup panel's head says the same figure (${fig})`, want.test(head), json({ head, fig }));
  } catch (e) { step(label, `${s.name}: the rail's Setup entry opens the panel`, false, e.message); }

  // Setup's Agents' brain section: its line and its items.
  const sec = ((ov && ov.sections) || []).find((x) => x.id === 'agents-brain') || { items: [] };
  const needItems = (sec.items || []).filter((i) => i.state === 'needs-you');
  const lineN = (() => { const m = String((sec.summary && sec.summary.simple) || '').match(/(\d+) projects? needs? you/); return m ? Number(m[1]) : 0; })();
  step(label, `${s.name}: Setup's Agents' brain line ("${sec.summary && sec.summary.simple}") counts the projects Setup marks as needing you (${needItems.length})`, lineN === needItems.length,
    json({ line: sec.summary, items: (sec.items || []).map((i) => i.id + ':' + i.state) }));
  const setupCount = (p) => { const it = (sec.items || []).find((i) => i.id === 'project:' + p.domain + '/' + p.project); return it && it.state === 'needs-you' && it.mark ? Number(it.mark.count) || 0 : 0; };
  const listedInSetup = (p) => (sec.items || []).some((i) => i.id === 'project:' + p.domain + '/' + p.project);

  // ── Agents' brain: the sidebar's ◆ per project, and each project page's Handoffs ◆.
  await load(page, s.origin, 'memory');
  await delay(2000);
  await settled(page, { quiet: 700, max: 15000 });
  const rows = await evalSafe(page, () => [...document.querySelectorAll('#sidebar .cur-sb-row')].map((r) => {
    const cnt = r.querySelector('.kit-count-need');
    return { name: ((r.querySelector('.cur-sb-name') || r).textContent || '').trim(), need: cnt ? Number((cnt.textContent.match(/\d+/) || ['0'])[0]) : 0 };
  }));
  for (const p of PROJECTS) {
    const sb = (Array.isArray(rows) ? rows : []).find((r) => r.name === p.project);
    if (!sb) { step(label, `${s.name}: ${p.project} is listed in Agents' brain`, false, json(rows)); continue; }
    let tab = null;
    try {
      await pressSel(page, '#sidebar .cur-sb-row', p.project);
      await settled(page, { quiet: 700, max: 15000 });
      tab = await evalSafe(page, () => { const t = [...document.querySelectorAll('#main [role="tab"]')].find((x) => /^\s*Handoffs/.test(x.textContent)); const n = t && t.querySelector('.kit-count-need'); return n ? Number((n.textContent.match(/\d+/) || ['0'])[0]) : 0; });
    } catch (e) { tab = 'unreachable: ' + e.message; }
    const homeN = (home.agentRows || []).filter((r) => r.projects.includes(p.project)).length;
    const setupN = setupCount(p);
    const nums = { sidebar: sb.need, page: tab, setup: listedInSetup(p) ? setupN : '(not listed in Setup)', home: homeN };
    const vals = [sb.need, tab, homeN, ...(listedInSetup(p) ? [setupN] : [])];
    step(label, `${s.name}: ${p.project} — one number for "needs you" (sidebar ${nums.sidebar}, page ${nums.page}, Setup ${nums.setup}, Home ${nums.home})`, vals.every((v) => v === vals[0]), json({ ...nums, homeRows: home.agentRows }));
  }

  // ── Every project's three tabs draw, in Simple and in Pro.
  if (!TABS) return;
  for (const pro of [false, true]) {
    for (const p of PROJECTS) {
      const kind = c.repos[p.domain + '/' + p.project] ? c.repos[p.domain + '/' + p.project].kind : 'no folder';
      for (const tabName of ['Handoffs', 'Agent harnesses', 'What they read']) {
        const m = page.mark();
        let reach = null;
        try {
          await load(page, s.origin, 'memory', { pro });
          await pressSel(page, '#sidebar .cur-sb-row', p.project);
          await settled(page, { quiet: 600, max: 15000 });
          await pressSel(page, '#main [role="tab"]', '^\\s*' + tabName);
          await delay(400);
          await settled(page, { quiet: 700, max: 15000 });
        } catch (e) { reach = e.message; }
        const cnd = (await couldNotDraw(page)).filter((x) => x.visible).map((x) => x.text);
        const vf = await vocabFaults(page);
        const e = errorsOf(page.since(m)).map(fmtErr);
        step(label, `${s.name} ${pro ? 'Pro' : 'Simple'}: ${p.project} (folder here: ${kind}) › ${tabName} draws without error`, !reach && !cnd.length && !e.length && !vf.length,
          json({ reach, couldNotDraw: cnd, vocabulary: vf, errors: e.slice(0, 6) }));
      }
    }
  }
}

mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
// BOUNDED: each Back up now ≤ 3 min, each computer's checks ≤ 10 min, the whole
// run under its wall clock (default 25 min; --wall <min>) — past it the run
// FAILS saying what it was doing, and stops its servers and browser.
const WALL_MS = Number(val('--wall', '25')) * 60_000;
let doing = 'starting';
let liveWorld = null;
const writeReport = () => writeFileSync(path.join(OUT, 'agree-report.json'), JSON.stringify({ passed, failed, minutes: (Date.now() - t0) / 60000, checks }, null, 1));
const wallTimer = setTimeout(() => {
  failed++;
  checks.push({ name: 'wall clock', ok: false, detail: `exceeded ${WALL_MS / 60000} min while ${doing}` });
  console.log(`  \x1b[31m✗\x1b[0m wall clock (${WALL_MS / 60000} min) exceeded while ${doing}`);
  try { for (const s of (liveWorld && liveWorld.servers) || []) s.child.kill('SIGKILL'); } catch { /* gone */ }
  try { if (b && b.browser) b.browser.close().catch(() => {}); } catch { /* gone */ }
  writeReport();
  console.log(`\n${passed} passed, ${failed} failed`);
  hardExit(1, 'e2e-computers-agree');
}, WALL_MS);
let b = null;
try {
  b = await openBrowser();
  for (const n of SIZES) {
    const label = `${n} computers`;
    console.log(`\n═══ A world of ${n} computers ═══`);
    doing = `building a world of ${n} computers`;
    const W = await upWorld({ computers: n });
    liveWorld = W;
    const cleanup = async () => { if (b) await b.close(); await downWorld(W, { keep: KEEP }); process.exit(130); };
    process.once('SIGINT', cleanup); process.once('SIGTERM', cleanup);
    try {
      const [sA, ...rest] = W.servers;
      const cA = W.W.computers[0];
      const A = { name: cA.name, headline: `Carry reaches the third column (${n}-computer run)` };
      const r = await mcpSave(cA, { project: 'engine-sim', domain: 'early-computing', scope: 'antigravity', harness: 'Antigravity', model: 'gemini-3-pro',
        headline: A.headline, now_state: 'The carry from the second into the third column works.', next_steps: ['Carry into the fourth column.'] }, 'antigravity');
      step(label, `${cA.name}: save_working_state through the real MCP server succeeds`, r && r.result && !r.result.isError, JSON.stringify(r && r.result || r).slice(0, 400));
      const page = await makeGatePage(b.conn);
      await page.setViewport(1440, 1000, 1);
      const bounded = async (what, ms, fn) => { doing = what + ` (${label})`; try { await withTimeout(fn(), ms, what); } catch (e) { step(label, what + ' finishes in time', false, e.message); } };
      for (const s of W.servers) await bounded(`Home on ${s.name} before Back up now`, 120_000, () => noRawMachineId(page, s, label, 'before it pulled the others\' files'));
      for (const s of [sA, ...rest, sA]) await bounded(`Back up now on ${s.name}`, 180_000, () => backUpNow(page, s, label));
      for (const s of W.servers) await bounded(`Home on ${s.name} after Back up now`, 120_000, () => noRawMachineId(page, s, label, 'after Back up now'));
      for (const s of W.servers) { console.log(`  — on ${s.name}`); await bounded(`the checks on ${s.name}`, 600_000, () => onComputer(page, W, s, A, label, s === sA)); }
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
writeReport();
console.log(`\n${passed} passed, ${failed} failed (${((Date.now() - t0) / 60000).toFixed(1)} min) — ${path.join(OUT, 'agree-report.json')}`);
clearTimeout(wallTimer);
hardExit(failed ? 1 : 0, 'e2e-computers-agree');
