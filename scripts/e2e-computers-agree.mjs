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
 * THE RULE (v4.22.0): what needs you is one number everywhere, on every computer; an update
 * is listed and is never in that number; and a project wears the same word on every screen.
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
 *      · SETUP'S COUNT (v4.17.1, A31 rule 1; v4.22.0: updates are in no number): the rail's
 *        Setup figure = Setup's "N left" (views/setup/left.js) = the panel head "Setup · N
 *        left" = Home's red + amber rows that open Setup, thing by thing; every other item
 *        of Setup is a grey row on Home ("When you have time"), again thing by thing;
 *      · HOME'S COUNT: the rail's Home badge = Home's red + amber rows;
 *      · PER PROJECT, one answer: Setup has an item for it ⇔ ONE Home row titled "Project
 *        ‹it›", amber when it needs you and grey when it is an update; the sidebar says
 *        Setup's word for it, or "Needs you" when the page holds a need Setup does not own,
 *        which Home then lists too (F18). Since v4.21.0 (H4) a word Setup can do something
 *        about is drawn as the action chip: it shows the ACTION ("Set folder", "Update"),
 *        carries the state in its name and leads to this project; the suite reads the state
 *        and holds the action to it. The project page's Handoffs ◆ shows iff Home lists an
 *        amber need for the project, and its figure is the rows its page draws under Needs
 *        you (steps, where Setup and Home count the project once: two figures, two names);
 *        a project that waits for its first handoff wears none (v4.17.0);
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
import { actionLabel } from '../src/public/next/shared/status.js';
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
  } catch (e) { step(label, `${s.name}: reach Agents' brain › engine-sim`, false, e.message); }
  const card = await evalSafe(page, () => {
    const h = document.querySelector('.prj-page .prj-last');
    return h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 1200) : '';
  });
  step(label, `${s.name}: engine-sim's latest handoff is A's save ("${A.headline}")`, typeof card === 'string' && card.includes(A.headline), card);
  step(label, `${s.name}: …naming A's agent harness (Antigravity)`, /Antigravity/.test(card || ''), card);
  step(label, `${s.name}: …and A's computer (${A.name})`, (card || '').includes(A.name), card);

  // ── Home and the rail.
  await load(page, s.origin, 'home');
  await delay(1500);
  await settled(page, { quiet: 700, max: 15000 });
  // v4.26.0: extra and grey rows stand in the in-place fold behind #hn-more; opened with a real press.
  if (await evalSafe(page, () => !!document.getElementById('hn-more'))) {
    await pressSel(page, '#hn-more');
    await delay(400);
  }
  const home = await evalSafe(page, () => {
    const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const head = document.querySelector('#view-root .hm-near .hn-head .hm-sec-head');
    const homeBtn = document.querySelector('#rail .rail-btn[data-view="home"]');
    return {
      needsHead: t(head),
      needsFigure: head && head.querySelector('.hn-count') ? t(head.querySelector('.hn-count')) : '',
      railHome: homeBtn && homeBtn.querySelector('.rail-badge') ? t(homeBtn.querySelector('.rail-badge')) : '',
      railSetup: t(document.querySelector('#rail-setup .rail-setup-sub')),
      // v4.17.1 (A31): every row, with its key ("left:…" = a row that opens Setup), title and detail.
      agentRows: [...document.querySelectorAll('#view-root .hm-near .hn-need:not(.hn-put-item)')].map((n) => ({
        key: n.getAttribute('data-need') || '', level: n.getAttribute('data-level') || '', title: t(n.querySelector('.hn-full-title')), detail: t(n.querySelector('.hn-full-detail')) })),
      // red + amber: what "needs you" counts (the rail's Home badge); grey rows are listed, never counted.
      urgent: document.querySelectorAll('#view-root .hm-near .hn-need:not(.hn-put-item)[data-level="red"], #view-root .hm-near .hn-need:not(.hn-put-item)[data-level="amber"]').length,
    };
  });
  // Setup's ONE answer on this computer (views/setup/left.js), read in the page.
  const left = await evalSafe(page, async () => { const m = await import('/next/views/setup/wire.js'); const L = m.setupLeftNow();
    return { known: L.known, count: L.count, needs: L.needs.map((i) => i.key), rest: L.items.filter((i) => !L.needs.includes(i)).map((i) => i.key), projects: L.projects.map((l) => ({ key: l.key, word: l.word })) }; });
  // v4.17.1 (A31 rule 1): the rail's Home badge counts Home's red + amber rows.
  step(label, `${s.name}: the rail's Home badge says Home's red + amber rows (${home.urgent})`, num(home.railHome) === home.urgent, json({ rail: home.railHome, head: home.needsHead, urgent: home.urgent }));

  const ov = await evalSafe(page, async () => (await fetch('/api/setup/connect/overview')).json());
  // ONE count — Setup's "N left" = the rail's Setup figure = Home's red + amber rows that open Setup, the same things;
  // what Setup lists without counting (updates) is grey on Home, never amber and never missing (v4.22.0).
  const setupKeys = (grey) => (home.agentRows || []).filter((r) => /^left:/.test(r.key) && (r.level === 'grey') === grey).map((r) => r.key.slice(5).replace(/^commit:.*/, 'commit')).filter((k, i, a) => a.indexOf(k) === i).sort();   // v4.26.0: agent instructions, one row per project
  const same = (a, b) => json(a) === json([...(b || [])].sort());
  const [urgentKeys, greyKeys] = [setupKeys(false), setupKeys(true)];
  step(label, `${s.name}: the rail's Setup figure is Setup's "left" (${left && left.count}) and Home's red + amber rows that open Setup (${urgentKeys.length}), thing by thing`,
    !!left && left.known && num(home.railSetup) === left.count && left.needs.length === left.count && same(urgentKeys, left.needs), json({ rail: home.railSetup, left, urgentKeys }));
  step(label, `${s.name}: what Setup lists and does not count (${left && left.rest.length}) is grey on Home, thing by thing`, !!left && same(greyKeys, left.rest), json({ rest: left && left.rest, greyKeys }));
  try {
    await pressSel(page, '#rail-setup');
    await delay(600);
    await settled(page, { quiet: 600, max: 15000 });
    const head = await evalSafe(page, () => { const e = document.getElementById('su-title'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    const want = left && left.count ? 'Setup · ' + left.count + ' left' : 'Setup · nothing left';
    step(label, `${s.name}: the Setup panel's head says the same count ("${want}")`, head === want, json({ head, want }));
  } catch (e) { step(label, `${s.name}: the rail's Setup entry opens the panel`, false, e.message); }

  // Setup's Agents' brain section: its line and its items.
  const sec = ((ov && ov.sections) || []).find((x) => x.id === 'agents-brain') || { items: [] };
  const needItems = (sec.items || []).filter((i) => i.state === 'needs-you');
  const lineN = (() => { const m = String((sec.summary && sec.summary.simple) || '').match(/(\d+) projects? needs? you/); return m ? Number(m[1]) : 0; })();
  step(label, `${s.name}: Setup's Agents' brain line ("${sec.summary && sec.summary.simple}") counts the projects Setup marks as needing you (${needItems.length})`, lineN === needItems.length,
    json({ line: sec.summary, items: (sec.items || []).map((i) => i.id + ':' + i.state) }));

  // ── Agents' brain: the sidebar's ◆ per project, and each project page's Handoffs ◆.
  await load(page, s.origin, 'memory');
  await delay(2000);
  await settled(page, { quiet: 700, max: 15000 });
  const rows = await evalSafe(page, () => [...document.querySelectorAll('#sidebar .cur-sb-row')].map((r) => {
    const chip = (r.closest('.cur-sb-pair') || r).querySelector('.cur-sb-fix');
    const mk = r.querySelector('.kit-mk');
    const words = mk && mk.querySelector('.kit-mk-word, .visually-hidden');
    return { name: ((r.querySelector('.cur-sb-name') || r).textContent || '').trim(),
      // The state's word: what the action chip says of itself, else the plain mark's (a ✓ says it to a screen reader only).
      word: (chip ? chip.getAttribute('data-said') || '' : words ? words.textContent : '').trim(),
      chip: chip ? { label: ((chip.querySelector('.kit-mk-need-act-word') || {}).textContent || '').trim(), state: chip.getAttribute('data-state'), name: chip.getAttribute('aria-label') || '',
        about: chip.getAttribute('data-mem-fix-domain') + '/' + chip.getAttribute('data-mem-fix-project'), seen: chip.getClientRects().length > 0 } : null };
  }));
  for (const p of PROJECTS) {
    const sb = (Array.isArray(rows) ? rows : []).find((r) => r.name === p.project);
    if (!sb) { step(label, `${s.name}: ${p.project} is listed in Agents' brain`, false, json(rows)); continue; }
    let tab = null;
    let drawn = null;
    let waiting = false;
    try {
      await pressSel(page, '#sidebar .cur-sb-row', p.project);
      await settled(page, { quiet: 700, max: 15000 });
      // v4.23.0: the page's figure stands beside its own Needs you (and beside An agent can't work); the list only marks the project.
      ({ tab, drawn, waiting } = await evalSafe(page, () => ({ tab: [...document.querySelectorAll('.prj-page .kit-home-needs-head')].reduce((n, h) => n + Number((h.textContent.match(/\d+/) || ['0'])[0]), 0),
        drawn: document.querySelectorAll('.prj-page .kit-home-need').length, waiting: !!document.querySelector('.prj-page .prj-rail') })));
    } catch (e) { tab = 'unreachable: ' + e.message; }
    // ONE answer per project (A31 rules 1–4, C1/C3/C5; the head of this file has the rule).
    const key = 'project:' + p.domain + '/' + p.project;
    const kind = !left ? '' : left.needs.includes(key) ? 'needs you' : left.rest.includes(key) ? 'update' : 'nothing';
    const line = left && left.projects.find((l) => l.key === key);
    // v4.19.0 (owner: a name is introduced by what it is, shared/words.js projectRow): Home's row for it is titled "Project ‹name›", exactly.
    const title = 'Project ' + p.project;
    const titled = (home.agentRows || []).filter((r) => r.title === title);
    const named = (home.agentRows || []).filter((r) => r.title === title || r.detail.split(' · ')[0] === p.project);
    const amber = named.some((r) => r.level !== 'grey');
    const nums = { setup: kind, setupWord: line ? line.word : '(not listed)', homeTitled: titled.map((r) => r.level), homeNamed: named.length, sidebar: sb, page: tab, drawn };
    const homeOk = kind === 'nothing' ? titled.length === 0 : titled.length === 1 && (titled[0].level === 'grey') === (kind === 'update');
    const wordOk = !!line && !!sb.word && (sb.word === line.word || (sb.word === 'Needs you' && tab > 0));
    step(label, `${s.name}: ${p.project} — one answer: Setup says ${nums.setupWord} (${kind}), Home rows titled by it ${titled.length}, sidebar "${sb.word}", page ◆ ${tab}`,
      homeOk && wordOk && typeof tab === 'number' && (tab > 0) === amber, json({ ...nums, homeRows: home.agentRows }));
    // Setup's own word that asks for something is a press; "Ready" never is.
    // "Needs you" is a plain mark: its row opens the project, where the needs are.
    const asks = !!line && sb.word !== 'Needs you' && sb.word === line.word && (kind !== 'nothing' || actionLabel(sb.word) !== sb.word);
    step(label, `${s.name}: ${p.project} — ${sb.chip ? 'its chip "' + sb.chip.label + '" is the action for "' + sb.word + '" and leads to this project' : 'no chip: nothing here for Setup to do'}`,
      sb.chip ? sb.chip.seen && sb.word !== 'Ready' && sb.chip.state === 'needs-you' && sb.chip.label === actionLabel(sb.word) && sb.chip.name.startsWith(sb.chip.label + ' for ' + p.project) && sb.chip.about === p.domain + '/' + p.project
        : !asks, json({ sidebar: sb, line }));
    // v4.17.0 (contract §3.3): a project that waits for its first handoff shows its three steps and wears no figure, though its list may hold rows.
    step(label, `${s.name}: ${p.project} — the page's figure (${tab}) is ${waiting ? 'none: it waits for its first handoff' : 'the rows it draws under Needs you (' + drawn + ')'}`, tab === (waiting ? 0 : drawn), json({ ...nums, waiting }));
  }

  // ── Every project's page and its two panels draw, whatever the Pro switch says.
  if (!TABS) return;
  for (const pro of [false, true]) {
    for (const p of PROJECTS) {
      const kind = c.repos[p.domain + '/' + p.project] ? c.repos[p.domain + '/' + p.project].kind : 'no folder';
      for (const tabName of ['the page', 'which agent can continue', 'how much they read']) {
        const m = page.mark();
        let reach = null;
        try {
          await load(page, s.origin, 'memory', { pro });
          await pressSel(page, '#sidebar .cur-sb-row', p.project);
          await settled(page, { quiet: 600, max: 15000 });
          if (tabName !== 'the page') {
            const read = tabName === 'how much they read';
            // v4.24.0: in Pro the two are tabs of the project (Agents · What they read); in Simple they open beside the page.
            await pressSel(page, pro ? `[data-kit-tab="${read ? 'read' : 'agents'}"]` : read ? '#prj-open-reading' : '#prj-open-agents');
          }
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
        headline: A.headline, now_state: A.headline + '. The carry from the second into the third column works.', next_steps: ['Carry into the fourth column.'] }, 'antigravity');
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
