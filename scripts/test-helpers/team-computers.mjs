// scripts/test-helpers/team-computers.mjs — FOUR INVENTED PEOPLE ON FIVE
// COMPUTERS (v4.19.0): real servers, real agents' connections (the MCP server
// over stdio) and one fake GitHub (scripts/fixtures/fake-github.js) between
// them. For scripts/e2e-team-people.mjs and for taking pictures of the app.
//
//   Ana   two computers (a, b) with one Backup between them: the world of
//         scripts/world-computers.mjs (a local bare repository)
//   Ben, Cara, Dan   one computer each, one empty domain, no Backup
//
// Everything lives in one folder under the OS temp folder; loopback only; no
// model, no real GitHub, no real home. Every press is a real pointer press
// (press.mjs: hit-tested, CDP mouse events). Only the processes started here
// are ever signalled, by the child handle.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { buildComputers, startServer, stopComputers } from '../world-computers.mjs';
import { makeFakeGithub } from '../fixtures/fake-github.js';
import { shiftSource } from '../fixtures/clock-shift.mjs';
import { goto, settled, evalSafe, pressSel, setUiDetail } from './press.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CLOCK = pathToFileURL(path.join(REPO, 'scripts', 'fixtures', 'clock-shift.mjs')).href;
export const PLACE = 'acme-demo/search-team';
export const PEOPLE = Object.freeze({
  ana: Object.freeze({ id: 100, login: 'ana-demo', name: 'Ana Kos' }),
  ben: Object.freeze({ id: 200, login: 'ben-demo', name: 'Ben Ito' }),
  cara: Object.freeze({ id: 300, login: 'cara-demo', name: 'Cara Lund' }),
  dan: Object.freeze({ id: 400, login: 'dan-demo', name: 'Dan Vale' }),
});
const OTHERS = Object.freeze([
  Object.freeze({ key: 'ben', name: 'ThinkPad', id: '5a1c77', machine: 'thinkpad-5a1c77', domain: 'work', scope: 'codex', harness: 'Codex' }),
  Object.freeze({ key: 'cara', name: 'Studio PC', id: '6b2d88', machine: 'studio-pc-6b2d88', domain: 'jobs', scope: 'antigravity', harness: 'Antigravity' }),
  Object.freeze({ key: 'dan', name: 'Desk Linux', id: '7c3e99', machine: 'desk-linux-7c3e99', domain: 'notes', scope: 'opencode', harness: 'OpenCode' }),
]);
export const PROJECT = 'engine-sim';

function plainComputer(base, spec) {
  const root = path.join(base, spec.key);
  const c = { ...spec, domains: path.join(root, 'domains'), userData: path.join(root, 'userdata'), home: path.join(root, 'home') };
  for (const d of [c.userData, c.home, path.join(c.domains, c.domain, 'wiki')]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(c.domains, c.domain, 'CLAUDE.md'), `# ${c.domain}\n\nAn invented domain.\n`);
  writeFileSync(path.join(c.domains, c.domain, 'wiki', 'index.md'), '# Index\n');
  writeFileSync(path.join(c.domains, c.domain, 'wiki', 'log.md'), '# Log\n');
  writeFileSync(path.join(c.userData, '.curator-install-id'), c.id + '\n', { mode: 0o600 });
  writeFileSync(path.join(c.userData, '.curator-machine-id'), c.machine + '\n', { mode: 0o600 });
  writeFileSync(path.join(c.userData, '.curator-config.json'), JSON.stringify({ activeProvider: 'gemini', domainsPath: c.domains, geminiApiKey: 'AIza-WORLD-FAKE-KEY-not-a-credential', computerName: c.name }, null, 2) + '\n', { mode: 0o600 });
  writeFileSync(path.join(c.userData, 'ps-stub.txt'), '');
  return c;
}

/** One agent's connection: the real MCP server over stdio, kept open as an agent harness keeps it. */
class Agent {
  constructor(c, scope, harness) { Object.assign(this, { c, scope, harness, child: null, id: 0, waiters: new Map(), err: '' }); }

  async open() {
    const env = { ...process.env, ...this.c.env };
    for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH']) delete env[k];
    const child = spawn(process.execPath, [path.join(REPO, 'mcp', 'server.js'), '--domains-path', this.c.domains], { cwd: REPO, env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d;
      for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
        const text = buf.slice(0, i); buf = buf.slice(i + 1);
        try { const m = JSON.parse(text); const w = this.waiters.get(m.id); if (w) { this.waiters.delete(m.id); w(m); } } catch { /* not a reply */ }
      }
    });
    child.stderr.on('data', (d) => { this.err = (this.err + d).slice(-4000); });
    child.stdin.on('error', () => { /* it ended: the call's own time-out says so */ });
    await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: this.scope, version: '1.0.0' } });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  }

  rpc(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.waiters.delete(id); reject(new Error(`${this.harness} on ${this.c.name}: ${method} timed out. ${this.err.slice(-400)}`)); }, 45_000);
      this.waiters.set(id, (m) => { clearTimeout(t); resolve(m); });
      this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  /** A tool's reply as the agent reads it (JSON where it is JSON). */
  async call(name, args) {
    if (!this.child || this.child.exitCode !== null) await this.open();
    const m = await this.rpc('tools/call', { name, arguments: args });
    const text = ((m.result && m.result.content) || []).map((x) => x.text || '').join('\n');
    try { return JSON.parse(text); } catch { return { ok: false, text, error: m.error || null }; }
  }

  context(extra = {}) { return this.call('get_project_context', { domain: this.c.at.domain, project: this.c.at.project, scope: this.scope, ...extra }); }
  save(extra = {}) {
    return this.call('save_working_state', { domain: this.c.at.domain, project: this.c.at.project, scope: this.scope, harness: this.harness, replace: true,
      headline: `${this.harness} worked on ${this.c.name}`, now_state: 'The column steps.', next_steps: ['Go on.'], ...extra });
  }
  /** The whole list of tasks, over the version this agent just read. */
  async plan(text) {
    const r = await this.context();
    const spec = r && r.orchestration && r.orchestration.spec;
    return this.call('save_spec', { domain: this.c.at.domain, project: this.c.at.project, scope: this.scope, harness: this.harness, base_version: (spec && spec.version) || 0, text });
  }
  close() { if (this.child && this.child.exitCode === null) { try { this.child.kill('SIGTERM'); } catch { /* gone */ } } this.child = null; }
}

export async function upTeamWorld({ laneMs = 5000 } = {}) {
  const base = mkdtempSync(path.join(os.tmpdir(), 'curator-team-people-'));
  const W = { base, shift: 0, servers: new Map(), agents: [] };
  const kill = () => { for (const s of W.servers.values()) { try { s.child.kill('SIGKILL'); } catch { /* gone */ } } for (const a of W.agents) { try { if (a.child) a.child.kill('SIGKILL'); } catch { /* gone */ } } };
  process.on('exit', kill);
  try {
    const gh = makeFakeGithub({ now: () => Date.now() + W.shift });
    W.gh = gh;
    W.tokens = {};
    for (const [k, p] of Object.entries(PEOPLE)) W.tokens[k] = gh.token(gh.account(p.id, p.login), { kind: k === 'ana' ? 'fine-grained' : 'classic' });
    W.place = gh.repo(PLACE, { ownerType: 'Organization', people: { 100: 'admin' }, empty: true });
    W.api = await gh.listen();

    const two = await buildComputers(path.join(base, 'ana'), { computers: 2 });
    const [a, b] = two.computers;
    Object.assign(a, { who: PEOPLE.ana, token: W.tokens.ana, at: { domain: 'early-computing', project: PROJECT }, scope: 'claude-code', harness: 'Claude Code' });
    Object.assign(b, { who: PEOPLE.ana, token: W.tokens.ana, at: { domain: 'early-computing', project: PROJECT }, scope: 'claude-code', harness: 'Claude Code' });
    W.c = { a, b };
    for (const spec of OTHERS) {
      const c = plainComputer(base, spec);
      const env = { HOME: c.home, CURATOR_TEST_USER_DATA_DIR: c.userData, CURATOR_TEST_DOMAINS_DIR: c.domains, CURATOR_TEST_INSTALL_HOME: c.home, CURATOR_TEST_SETUP_HOME: c.home, CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1',
        CURATOR_TEST_BRIDGE_PS: path.join(c.userData, 'ps-stub.txt'), CURATOR_TEST_MCP_LAUNCHER_DIR: path.join(c.userData, 'launcher'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
      W.c[c.key] = Object.assign(c, { env, who: PEOPLE[c.key], token: W.tokens[c.key], at: { domain: c.domain, project: PROJECT } });
    }
    for (const c of Object.values(W.c)) {
      Object.assign(c.env, { CURATOR_TEST_GITHUB_API: W.api, CURATOR_LANE_TIMER: '1', CURATOR_TEST_LANE_MS: String(laneMs), NODE_OPTIONS: `--import=${CLOCK}`, CURATOR_TEST_CLOCK_SHIFT_MS: '0' });
      c.agent = new Agent(c, c.scope, c.harness);
      W.agents.push(c.agent);
    }
    W.start = async (c) => { const s = await startServer(c); W.servers.set(c.key, s); c.origin = s.origin; c.log = s.log; return s; };
    W.stop = async (c) => { c.agent.close(); const s = W.servers.get(c.key); W.servers.delete(c.key); if (s) await stopComputers([s]); };
    /** Time passes. Every server must be stopped first; start the ones that are used again. */
    W.later = (ms) => { if (W.servers.size) throw new Error('stop every computer before the clock moves'); W.shift += ms; for (const c of Object.values(W.c)) { c.env.CURATOR_TEST_CLOCK_SHIFT_MS = String(W.shift); c.agent.close(); } };
    W.down = async ({ keep = false } = {}) => {
      for (const x of W.agents) x.close();
      await stopComputers([...W.servers.values()]);
      W.servers.clear(); gh.close(); process.removeListener('exit', kill);
      if (!keep && path.basename(base).startsWith('curator-team-people-')) rmSync(base, { recursive: true, force: true });
    };
    for (const c of Object.values(W.c)) await W.start(c);
    return W;
  } catch (err) {
    kill();
    rmSync(base, { recursive: true, force: true });
    throw err;
  }
}

// ── the page ─────────────────────────────────────────────────────────────

/** Wait until `fn` (in this process) answers something true; its last answer, or null after `ms`. */
export async function waitFor(fn, ms = 150_000, every = 2000) {
  const end = Date.now() + ms;
  for (;;) {
    let v = null;
    try { v = await fn(); } catch { v = null; }
    if (v) return v;
    if (Date.now() > end) return null;
    await delay(every);
  }
}
/** The same for a function that runs in the page; throws with what it waited for. */
export async function until(page, what, fn, arg, ms = 30_000) {
  const v = await waitFor(() => page.evaluate(fn, arg), ms, 200);
  if (!v) throw new Error(`timed out waiting for ${what}: ${String(await evalSafe(page, () => ((document.querySelector('#setup-dock:not([hidden])') || document.querySelector('#main') || document.body).innerText || '').replace(/\s+/g, ' ').slice(0, 400)))}`);
  return v;
}
const clocks = new WeakMap();
async function pageClock(page, ms) {
  const was = clocks.get(page);
  if (was && was.ms === ms) return;
  if (was) await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: was.id });
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: shiftSource(ms) });
  clocks.set(page, { ms, id: identifier });
}
/** One computer's app at one rail view, freshly loaded. */
export async function visit(page, W, c, view = 'home', { pro = false, theme = 'light' } = {}) {
  await pageClock(page, W.shift);
  await goto(page, c.origin + '/api/version');
  await setUiDetail(page, pro);
  await evalSafe(page, (v, t) => { localStorage.setItem('curator-next-theme', t); localStorage.setItem('curator-next-view', v); localStorage.setItem('curator-next-onboarding-dismissed-v1', '1'); sessionStorage.setItem('curator-next-instance-banner-dismissed-v1', '1'); }, view, theme);
  await goto(page, c.origin + '/');
  await until(page, 'the app', () => !!document.getElementById('rail-setup'));
  await settled(page, { quiet: 700, max: 15_000 });
}
/** A project's one page (v4.23.0); `panel` 'agents' opens which agent can continue here. */
export async function visitProject(page, W, c, panel = null, o = {}) {
  await visit(page, W, c, 'memory', o);
  await pressSel(page, '#sidebar .cur-sb-row', c.at.project);
  await until(page, 'the project page', () => !!document.querySelector('.prj-page .rd-tile'));
  await settled(page, { quiet: 600, max: 12_000 });
  if (panel === 'agents') { await pressSel(page, '#prj-open-agents'); await settled(page, { quiet: 600, max: 12_000 }); }
}
export async function typeIn(page, sel, text) {
  await pressSel(page, sel);
  await page.evaluate((s) => { document.querySelector(s).select(); }, sel);
  await page.send('Input.insertText', { text });
  await delay(300);
}
export const dockText = (page) => page.evaluate(() => { const d = document.getElementById('setup-dock'); return d && !d.hidden ? d.innerText.replace(/\s+/g, ' ').trim() : ''; });
export const dockSays = (page, re, what, ms = 30_000) => until(page, what || re, (s) => { const d = document.getElementById('setup-dock'); return !!d && new RegExp(s).test(d.innerText.replace(/\s+/g, ' ')); }, re, ms);
/** Setup at this project's "Work with other people" line, pressed open. */
export async function openTeamPage(page, W, c, o = {}) {
  await visit(page, W, c, 'home', o);
  await page.evaluate((a) => document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: { section: 'agents-brain', item: 'project:' + a.domain + '/' + a.project } })), c.at);
  const line = `#su-li-team-${c.at.domain}-${c.at.project}`.replace(/[^#A-Za-z0-9_-]/g, '-');
  await until(page, 'the line of the Team project', (s) => !!document.querySelector(s), line);
  await pressSel(page, line);
  await until(page, 'its page', () => !!document.querySelector('#setup-dock #su-team-repo, #setup-dock #su-team-go, #setup-dock #su-team-end'));
  await settled(page, { quiet: 400, max: 8000 });
}

// ── the presses ──────────────────────────────────────────────────────────

/** New people: the place, the token, what you share, Start. → the invitation, as it was copied. `stop` = leave it open before that step (2 or 3). */
export async function pressStart(page, W, c, { stop = 0, o = {} } = {}) {
  await openTeamPage(page, W, c, o);
  await typeIn(page, '#su-team-repo', PLACE);
  await pressSel(page, '#su-team-next');
  await until(page, 'the token step', () => !!document.getElementById('su-team-token'));
  if (stop === 2) return null;
  await typeIn(page, '#su-team-token', c.token);
  await pressSel(page, '#su-team-check');
  await until(page, 'the last step', () => !!document.getElementById('su-team-go'));
  if (stop === 3) return null;
  await typeIn(page, '#su-team-name', c.who.name);
  await pressSel(page, '#su-team-go');
  await dockSays(page, 'This is now a Team project');
  await page.evaluate(() => { window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, get: () => ({ writeText: async (t) => { window.__copied = String(t); } }) }); });
  await pressSel(page, '#su-team-copy');
  return until(page, 'the copied invitation', () => window.__copied || '');
}
/** Join with the whole message pasted. `hold` runs while GitHub still refuses (then access is given). `stop` as above. */
export async function pressJoin(page, W, c, invitation, { hold = null, stop = 0, o = {} } = {}) {
  await visit(page, W, c, 'home', o);
  await pressSel(page, '#rail-setup');
  await until(page, 'the row Team', () => !!document.getElementById('su-tn-layer-team'));
  await pressSel(page, '#su-tn-layer-team');
  await until(page, 'the button Join', () => !!document.getElementById('su-li-team-join'));
  await pressSel(page, '#su-li-team-join');
  await until(page, 'the code field', () => !!document.getElementById('su-team-code'));
  if (stop === 1) return;
  await typeIn(page, '#su-team-code', invitation);
  await dockSays(page, 'Project .' + c.at.project, 'the project of the invitation');
  await pressSel(page, '#su-team-next');
  await until(page, 'the token step', () => !!document.getElementById('su-team-token'));
  if (stop === 2) return;
  await typeIn(page, '#su-team-token', c.token);
  if (hold) {
    await pressSel(page, '#su-team-check');
    await dockSays(page, 'GitHub does not let you in yet', 'GitHub’s no');
    await hold();
  }
  W.place.people[c.who.id] = 'write';
  await pressSel(page, '#su-team-check');
  await until(page, 'the last step', () => !!document.getElementById('su-team-go'));
  if (stop === 3) return;
  await typeIn(page, '#su-team-name', c.who.name);
  await pressSel(page, '#su-team-go');
  await dockSays(page, 'You joined the Team project');
}
/** In an open drawer whose text must be seen: read it to its end, then press Accept. */
export async function readAndAccept(page) {
  await until(page, 'the request', () => !!document.getElementById('prj-team-accept'));
  await page.evaluate(async () => {
    const el = document.querySelector('#reader-root .kit-drawer-scroll');
    for (const x of document.querySelectorAll('#reader-root [data-seen]')) { x.scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 650)); }
    if (el) el.scrollTop = el.scrollHeight;
  });
  await until(page, 'Accept to open', () => document.getElementById('prj-team-accept').getAttribute('aria-disabled') !== 'true', null, 10_000);
  await pressSel(page, '#prj-team-accept');
  await until(page, 'the drawer to close', () => !document.getElementById('prj-team-accept'), null, 20_000);
}
/** From Home's row to the accepted task. */
export async function pressAcceptFromHome(page, W, c, task) {
  await visit(page, W, c, 'home');
  const row = `[data-need="offer:build:${c.at.domain}/${c.at.project}"]`;
  await until(page, 'Home’s row', (s) => !!document.querySelector(s), row);
  if (await page.evaluate((s) => !!document.querySelector('#hn-fold[data-open="false"] ' + s), row)) { await pressSel(page, '#hn-more'); await delay(400); }
  await pressSel(page, row + ' .hn-acts button');
  await until(page, 'the drawer of ' + task, (t) => (document.querySelector('#reader-root [data-offer-task]') || { getAttribute: () => '' }).getAttribute('data-offer-task') === t, task);
  await readAndAccept(page);
}
/** A change of who plans: 'person:200', or one of the own agents. */
export async function pressPlanner(page, W, c, to) {
  await openTeamPage(page, W, c);
  await pressSel(page, '#su-team-plan');
  const id = '#su-team-a-' + to.replace(/[^A-Za-z0-9_-]/g, '-');
  await until(page, 'the choice ' + to, (s) => !!document.querySelector(s), id);
  await pressSel(page, id);
  await pressSel(page, '#su-team-plan-go');
  await until(page, 'it to be kept', () => !document.getElementById('su-team-plan-go') && !!document.getElementById('su-team-end'));
}
/** Back up now, pressed on the Backup page. → its outcome in words. */
export async function pressBackup(page, W, c) {
  await visit(page, W, c, 'sync');
  await pressSel(page, '#btn-sync-now');
  await delay(1500);
  await until(page, 'Back up now to end', () => { const b = document.getElementById('btn-sync-now'); return !!b && !b.disabled && !/Backing up/.test(b.textContent); }, null, 150_000);
  await settled(page, { quiet: 700, max: 12_000 });
  return page.evaluate(() => ((document.querySelector('#main') || document.body).innerText.replace(/\s+/g, ' ').match(/(Backed up[^.]*\.|Nothing (new )?to back up[^.]*\.|Could not[^.]*\.|refused[^.]*\.)/) || [''])[0]);
}

// ── what every place says ────────────────────────────────────────────────

const getJson = (c, p) => fetch(c.origin + p, { signal: AbortSignal.timeout(30_000) }).then((r) => r.json());
export const teamNow = (c) => getJson(c, `/api/team/${c.at.domain}/${c.at.project}`);
export const tasksNow = (c) => getJson(c, `/api/memory/${c.at.domain}/${c.at.project}/tasks`);
export const glanceNow = (c) => getJson(c, '/api/glance');
