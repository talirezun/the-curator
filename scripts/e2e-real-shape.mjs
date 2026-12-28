#!/usr/bin/env node
/**
 * e2e-real-shape.mjs — THE PAGES ON A PROJECT SHAPED AS A REAL ONE (v4.24.0; LIVE_LOCAL, a real browser).
 *
 * v4.23.0 was green on small invented data and broken on the owner's: 53 rows for 3 agents, "read by …" running down
 * letter by letter, a handoff that filled two thirds of its card. This suite draws the same places over
 * writeLongProject() (30 old save names, long texts, two computers) in a code folder with its two instruction files:
 *   · no text is squeezed into a few letters, nothing is cut off sideways (1920, 1440, 900, 375 px)
 *   · the last handoff's words take their whole card; an instruction file is a row of normal height
 *     (v4.24.0, Pro restored by the owner: All projects first, then the project's three tabs; the last handoff is a picture card)
 *   · Setup › Orchestrate: one row per agent and computer; opening it writes nothing
 *   · every press in the panel, on the last handoff and in Orchestrate does something
 *   node scripts/e2e-real-shape.mjs [--shots <dir>]
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import * as K from './test-helpers/press-kit.mjs';
import * as WW from './test-helpers/work-world.mjs';
import { squeezedInPage } from './test-helpers/squeezed.mjs';
import { SERVER_PRELOAD } from './fixtures/world-v412/world.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const SHOTS = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let passed = 0; let failed = 0;
const step = (name, ok, detail) => { if (ok) { passed++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' — ' + JSON.stringify(detail).slice(0, 900))); } return !!ok; };
if (!K.findBrowser()) { console.log('⊘ e2e-real-shape: no Chrome / Chromium / Edge found — skipped (it needs a real browser).'); process.exit(0); }

const base = mkdtempSync(path.join(os.tmpdir(), 'curator-e2e-shape-'));
const dirs = Object.fromEntries(['home', 'userdata', 'domains', 'code'].map((n) => [n, path.join(base, n)]));
for (const d of Object.values(dirs)) mkdirSync(d);
const D = 'projects'; const P = WW.LONG_PROJECT; const NAMELESS = 'hall-of-early-computing-machines-redesign';
const HOME = process.env.HOME;
Object.assign(process.env, { HOME: dirs.home, CURATOR_TEST_USER_DATA_DIR: dirs.userdata, CURATOR_TEST_DOMAINS_DIR: dirs.domains, CURATOR_NO_OPEN: '1' });
const WS = await import('../src/brain/working-state.js');
const { composeProjectSection } = await import('../src/public/next/shared/agent-instructions.js');
const HERE = WS.machineId();
WW.writeDomain(dirs.domains, D, [P, NAMELESS]);
mkdirSync(path.join(dirs.domains, D, 'wiki', 'concepts'), { recursive: true });
WW.writeLongProject(dirs.domains, Date.now(), { here: HERE });
WW.writePair(dirs.domains, { domain: D, project: NAMELESS, scope: 'claude-code', machine: HERE, saves: [{ at: Date.now() - 5 * WW.HOUR, harness: 'Claude Code', headline: 'Second hall measured' }] });
const section = composeProjectSection({ domain: D, project: P });
let when = '';
const g = (...a) => execFileSync('git', ['-c', 'user.name=Ana', '-c', 'user.email=ana@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dirs.code, stdio: 'pipe', env: { ...process.env, ...(when ? { GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } : {}) } });
g('init', '-q', '-b', 'main');
for (const f of ['AGENTS.md', 'CLAUDE.md']) writeFileSync(path.join(dirs.code, f), '# Exhibit\n\n' + section + '\n');
writeFileSync(path.join(dirs.code, '.curator-project'), D + '/' + P + '\n');
// Committed a week apart, as real ones are: two different routes, two rows that say them.
when = new Date(Date.now() - 8 * 86400e3).toISOString(); g('add', 'AGENTS.md', '.curator-project'); g('commit', '-qm', 'Instructions');
when = new Date(Date.now() - 2 * WW.HOUR).toISOString(); g('add', '.'); g('commit', '-qm', 'Instructions for Claude');
writeFileSync(path.join(dirs.userdata, '.curator-config.json'), JSON.stringify({ computerName: 'Studio Mac', uiDetail: 'pro', projectRepos: { [D + '/' + P]: dirs.code } }), { mode: 0o600 });
const sumOf = (dir) => { const h = createHash('sha256'); const walk = (p) => { for (const n of readdirSync(p).sort()) { const f = path.join(p, n); if (statSync(f).isDirectory()) walk(f); else h.update(f).update(readFileSync(f)); } }; walk(dir); return h.digest('hex'); };

const port = await new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const env = { ...process.env, PORT: String(port), CURATOR_TEST_INSTALL_HOME: dirs.home, CURATOR_TEST_SETUP_HOME: dirs.home, DOTENV_CONFIG_PATH: path.join(base, 'no.env') };
for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
const origin = `http://localhost:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/api/version')).ok) break; } catch { /* not yet */ } await delay(200); }

let b = null;
try {
  process.env.HOME = HOME;
  b = await K.openBrowser();
  const page = await K.makePage(b.conn);
  const until = async (what, fn, arg, ms = 25000) => { for (const t0 = Date.now(); ;) { const v = await K.evalSafe(page, fn, arg); if (v && !v.__error) return v; if (Date.now() - t0 > ms) throw new Error('timed out: ' + what); await delay(100); } };
  const shot = async (name) => { if (!SHOTS) return; await delay(300); const { data } = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
  const press = async (sel, text) => { await K.settled(page); await K.pressSel(page, sel, text); await K.settled(page); };
  const fresh = async () => { await K.evalSafe(page, () => { sessionStorage.clear(); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); localStorage.setItem('curator-next-view', 'memory'); }); await K.goto(page, origin + '/');
    // v4.24.0 (Pro restored, owner): Agents' brain opens on All projects in Pro; the project is one press on its row.
    const row = `[data-ap-act="project"][data-project="${P}"]`; await until('All projects', (s) => !!window.__curatorBooted && !!document.querySelector(s), row); await K.settled(page);
    const closeSetup = async () => { if (await page.evaluate(() => { const d = document.getElementById('setup-dock'); return !!d && !d.hidden; })) { await K.pressSel(page, '[data-su-close]'); await K.settled(page); } };
    await closeSetup(); await press(row);
    await until('the tabs', () => !!document.querySelector('#prj-tab-now')); if (await page.evaluate(() => document.querySelector('#prj-tab-now').getAttribute('aria-selected') !== 'true')) await press('#prj-tab-now');
    await until('the project', (p) => !!window.__curatorBooted && (document.querySelector('.prj-page .kit-op-title') || {}).textContent === p && (!!document.querySelector('.pp-continue .kit-ho-title') && !document.querySelector('.pp-continue [aria-busy]') || /Orchestrated: one agent plans/.test(document.querySelector('.prj-page').textContent)), P); await K.settled(page);
    await closeSetup(); };
  // v4.24.0 (owner): Orchestrate begins with the situation; these agents are on several computers.
  const situation = async () => { await until('the situation', () => !!document.querySelector('#su-orch-s-computers, #su-orch-change')); if (await page.evaluate(() => !!document.querySelector('#su-orch-s-computers'))) await press('#su-orch-s-computers'); };
  const panel = () => page.evaluate(() => { const t = document.querySelector('#reader-root .reader-scrim:not(.reader-closing) #kit-drawer-title'); return t ? t.textContent : ''; });
  const good = async (where, root) => { const r = await page.evaluate(squeezedInPage, root); step(where + ': no text squeezed, none cut off sideways', r.squeezed.length === 0 && r.over.length === 0, r); };
  await K.goto(page, origin + '/api/version');
  await page.evaluate((d, p) => { localStorage.clear(); localStorage.setItem('curator-next-view', 'memory'); localStorage.setItem('curator-next-theme', 'dark'); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); localStorage.setItem('curator-memory-last-project-v1', JSON.stringify({ [d]: p })); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, D, P);

  for (const w of [1920, 1440, 900, 375]) {
    console.log('\n' + w + ' px');
    await page.setViewport(w, 1000, 1); await fresh();
    await delay(800);
    const last = await page.evaluate(() => { const c = document.querySelector('.pp-continue .kit-ho-main'); const room = c.clientWidth - parseFloat(getComputedStyle(c).paddingLeft) - parseFloat(getComputedStyle(c).paddingRight); const n = c.querySelector('.kit-ho-note'); const t = n.querySelector('.kit-ho-title'); return { room: Math.round(room), card: Math.round(n.getBoundingClientRect().width), across: Math.round(Math.max(...[...c.children].map((x) => x.getBoundingClientRect().right)) - Math.min(...[...c.children].map((x) => x.getBoundingClientRect().left))), words: Math.round(t.getBoundingClientRect().width), text: n.textContent.replace(/\s+/g, ' ').slice(0, 200) }; });
    // The card and who can continue, side by side or stacked: between them the whole width, no empty third.
    step('the last handoff takes its whole card', last.across >= last.room - 1 && last.words >= last.card - 80, last);
    await good('the project page', '#main'); await shot('page-' + w);
    if (w > 600) step('a long project name is read whole beside its state', await page.evaluate(() => { const l = [...document.querySelectorAll('#sidebar .cur-sb-name')]; return l.some((x) => /redesign/.test(x.textContent)) && l.every((x) => x.scrollWidth <= x.clientWidth + 1); }));
    await press('#prj-tab-agents'); await until('the file rows', () => { const x = (document.querySelector('.pp-two') || {}).textContent || ''; return /AGENTS\.md/.test(x) && /changed/.test(x); });
    const rows = await page.evaluate(() => [...document.querySelectorAll('.pp-two .kit-row')].filter((r) => /AGENTS\.md|CLAUDE\.md/.test(r.textContent)).map((r) => ({ h: Math.round(r.getBoundingClientRect().height), text: r.textContent.replace(/\s+/g, ' ') })));
    step('AGENTS.md and CLAUDE.md are rows of normal height', rows.length === 2 && rows.every((r) => r.h <= (w === 375 ? 125 : 105) && /read by/.test(r.text)), rows);
    // Pro: branch and commit under each file, whole or not at all; a cell's sign stands beside its word.
    const small = await page.evaluate(() => ({ git: [...document.querySelectorAll('.prj-reads-git')].map((g) => { const a = g.getBoundingClientRect(); const t = g.firstElementChild; const b = t.getBoundingClientRect(); return { shown: b.top < a.bottom - 2, whole: b.right <= a.right + 1, text: t.textContent }; }),
      cellCount: document.querySelectorAll('.pp-agents td svg').length,
      cells: [...document.querySelectorAll('.pp-agents td')].filter((c) => { const s = c.querySelector('svg'); if (!s) return false; const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim()) break; if (!n) return false; const r = document.createRange(); r.selectNodeContents(n); const a = s.getBoundingClientRect(); const b = r.getClientRects()[0]; return !!b && a.width > 0 && a.bottom <= b.top; }).map((c) => c.textContent) }));
    step('branch and commit under each file, never cut; no sign alone over its word', small.git.length === 2 && small.git.every((x) => /^git main @ [0-9a-f]{7}/.test(x.text) && (x.whole || !x.shown)) && (w === 375 || small.git.every((x) => x.shown)) && small.cellCount > 0 && !small.cells.length, small);
    await good('Which agent can continue here', '#main');
    await page.evaluate(() => { document.querySelector('.pp-two').scrollIntoView(); }); await shot('panel-' + w);
    if (w === 375) continue;
    await fresh(); const before = sumOf(path.join(dirs.domains, D, 'state'));
    await press('.prj-page button', 'Setup for this project'); await press('#setup-dock button', 'Orchestrate this project'); await situation(); await until('who plans', () => !!document.querySelector('[id^="su-orch-p-"]'));
    if (w === 1440) { await press('#su-wide'); await until('the wide form', () => !!document.querySelector('[id^="su-orch-b-"]')); }
    const n = await page.evaluate(() => ({ plans: document.querySelectorAll('[id^="su-orch-p-"]').length, builds: [...document.querySelectorAll('[id^="su-orch-b-"]')].map((x) => x.checked) }));
    step('Orchestrate: 4 agents to pick from, not 34' + (n.builds.length ? '; 2 of 3 builders ticked' : ''), n.plans === 4 && (!n.builds.length || n.builds.join() === 'true,true,false'), n);
    step('opening it wrote nothing', sumOf(path.join(dirs.domains, D, 'state')) === before);
    await good('Setup › Orchestrate', '#setup-dock'); await shot('orchestrate-' + w);
  }

  console.log('\na file that is not committed');
  writeFileSync(path.join(dirs.code, 'CLAUDE.md'), readFileSync(path.join(dirs.code, 'CLAUDE.md'), 'utf8') + '\nOne more line.\n');
  await page.setViewport(900, 1000, 1); await fresh(); await press('#prj-tab-agents'); await press('#prj-check-again');
  await until('its route', () => /not committed yet/.test((document.querySelector('.pp-two') || {}).textContent || ''));
  const own = await page.evaluate(() => { const r = [...document.querySelectorAll('.pp-two .kit-row')].find((x) => /CLAUDE\.md/.test(x.textContent)); return { h: Math.round(r.getBoundingClientRect().height), text: r.textContent.replace(/\s+/g, ' ') }; });
  step('it says so on its own row, in full, in a row of normal height', own.h <= 125 && /won’t get it/.test(own.text), own);
  await good('… and', '#main'); await shot('uncommitted-900');
  g('add', '.'); g('commit', '-qm', 'One more line');

  console.log('\nevery press');
  await page.setViewport(1440, 1000, 1);
  const doors = async (open, root) => { await fresh(); if (open) await open(); return (await K.enumerate(page)).filter((t) => root.test(t.key)); };
  const said = [];
  const each = async (name, open, root, skip = /$^/) => {
    const list = await doors(open, root);
    for (const t of list.filter((x) => !skip.test(x.key + ' ' + x.label) && !(x.current && /^(tab|radio)$/.test(x.role)))) {
      await fresh(); if (open) await open();
      await K.enumerate(page); const at = await K.hitPoint(page, 'return [...document.querySelectorAll("[data-pe-key]")].find((e) => e.getAttribute("data-pe-key") === a) || null;', t.key);
      const was = await page.evaluate(() => document.body.innerText + location.hash + [...document.querySelectorAll('input')].map((x) => x.checked).join());
      if (!at || !Number.isFinite(at.x)) { step(name + ' · ' + t.label + ': can be pressed', false, at); continue; }
      const m = page.mark(); await page.evaluate(() => window.__pe.startWatch()); await K.pressPoint(page, at.x, at.y); await K.settled(page);
      const saw = await page.evaluate(() => { const w = window.__pe.stopWatch(); return { opened: w.opened.length, clip: w.clip.length, moved: w.focusMoved, now: document.body.innerText + location.hash + [...document.querySelectorAll('input')].map((x) => x.checked).join(), muts: w.muts,
        lands: [(document.querySelector('#setup-dock:not([hidden]) h2, #setup-dock:not([hidden]) #su-title') || {}).textContent, (document.querySelector('#reader-root .reader-scrim:not(.reader-closing) #kit-drawer-title') || {}).textContent, (document.querySelector('.prj-page .kit-op-title') || {}).textContent].filter(Boolean).join(' / ') }; });
      // Backup not connected: its one read answers 409 by design and the page falls back (routes/sync.js /overview).
      const bad = page.since(m).filter((e) => /error|exception|api-fail/.test(e.kind) && !(e.status === 409 && /\/api\/sync\/overview$/.test(e.url || '')));
      step(name + ' · “' + t.label.slice(0, 60) + '” → ' + (saw.clip ? 'copied' : saw.lands), (saw.now !== was || saw.clip || saw.opened || saw.muts) && !bad.length, { t, bad }); said.push(t.label);
    }
  };
  const agents = async () => { await press('#prj-tab-agents'); await until('the file rows', () => /changed/.test((document.querySelector('.pp-two') || {}).textContent || '')); };
  await each('the project', null, /^main\|/);
  await each('the Agents tab', agents, /^main\|/);
  await each('Orchestrate, wide', async () => { await press('.prj-page button', 'Setup for this project'); await press('#setup-dock button', 'Orchestrate this project'); await situation(); await until('who plans', () => !!document.querySelector('[id^="su-orch-p-"]')); }, /^setup\|.*(su-orch|Back|Open the project)/);
  const on = async () => { await press('.prj-page button', 'Setup for this project'); await press('#setup-dock button', 'Orchestrate this project'); await until('orchestrated', () => !!document.querySelector('#su-orch-change')); };
  await each('Orchestrate, turned on', on, /^setup\|.*(su-orch|Back)/);
  step('there was something to press', said.length > 15, said.length);
} catch (e) { step('the run', false, String(e && e.stack)); if (log) console.log(log.slice(-800)); }
finally { if (b) await b.close(); child.kill('SIGTERM'); await delay(600); rmSync(base, { recursive: true, force: true }); }
console.log(`\n${failed ? '✗' : '✓'} e2e-real-shape: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
