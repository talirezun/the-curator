#!/usr/bin/env node
/**
 * test-setup-team.js — OFFLINE. v4.19.0 (CONTRACT-v4190 §1.3, §6, §14; pictures 02–04d, 08a, 08b): Setup › Work with
 * other people, pressed as a person presses it. The REAL panel (views/setup/wire.js) over a small document, its requests
 * answered by the REAL /api/team and /api/memory routers, the real store and transport, and the fake GitHub. Ana, Ben and
 * Cara, one computer each. No network, no real data.
 *
 *   §1 Ana starts without a Shared Brain: at most three steps, every refusal says what to do, nothing typed is lost
 *   §2 the GitHub token: one password field, one request, never in the page's markup, gone once accepted
 *   §3 the invitation; Undo; a second project starts in ONE step
 *   §4 Ben joins from the whole message; an old, a cut and a wrong invitation; GitHub does not let him in yet (04c, 04d)
 *   §5 how it stands: people, the short handoff's switch, the exact text, who plans, what stopped
 *   §6 remove, leave, stop, each with its own page and Undo; Recent changes uses the team's route
 *   §7 a project of one's own with the same name; no domain; a project found in a Shared Brain
 *   §8 EVERY screen met on the way: one Back, at most one primary, one control per action, no raw time, no word that
 *      never appears in Simple, names introduced, no token anywhere
 *
 * Mutations (file copy, shasum): keep the token in `st` → §2; drop `connection` reuse → §3; send the press without
 * `expect` → §5; Setup's Undo for a team run → §6; a second Back in a flow → §8.
 * U1_DUMP=<dir> writes the screens of the acceptance pictures as HTML.
 */
import http from 'node:http';
import { register } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import './test-helpers/format-globals.js';
import { miniDocument } from './test-helpers/mini-dom.js';
import { screenFaults } from './test-helpers/screen-controls.js';
import { makeTeamWorld, REPO, ANA, BEN, CARA, mod } from './test-helpers/team-world.mjs';
import { makeFakeGithub } from './fixtures/fake-github.js';
import { W as words, proj, harness } from './fixtures/setup-left/macbook.mjs';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')); } };
const section = (t) => console.log('\n' + t);

const APP = `globalThis.__pages = []; export const navigate = (v) => globalThis.__pages.push(v); export const afterViewMount = () => {}; export const requestDomain = () => {}; export const requestDomainFold = () => {};
export const ADD_SOURCES_FOLD = 'x'; export const requestSettingsSection = () => {}; export const currentMountToken = () => 1; export const closeReader = () => {};
export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
const MEM = `export const VIEWED_PROJECT = 'curator:viewed-project'; export const viewedProject = () => globalThis.__viewed; export const requestProject = (d, p, o) => { globalThis.__asked = [d, p, o]; globalThis.__pages.push(d + '/' + p); };`;
const SHARED = `export const goToTeamBrain = (id, o) => globalThis.__pages.push('team:' + (id || '') + (o ? ':' + o.chosen : ''));`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ const own = c.parentURL && c.parentURL.includes("/src/public/next/views/setup/");'
  + 'const front = c.parentURL && c.parentURL.includes("/src/public/next/"); const to = (t) => ({ url: "data:text/javascript," + encodeURIComponent(t), shortCircuit: true });'
  + 'if (front && /(^|\\/)app\\.js$/.test(s)) return to(' + JSON.stringify(APP) + ');'
  + 'if (front && /(^|\\/)memory\\.js$/.test(s)) return to(' + JSON.stringify(MEM) + ');'
  + 'if (own && /\\.\\.\\/shared\\.js$/.test(s)) return to(' + JSON.stringify(SHARED) + '); return n(s,c); }'));

// ── the computers, the routers, GitHub ───────────────────────────────────
const W = await makeTeamWorld('setup-team');
let clock = Date.now();
const gh = makeFakeGithub({ now: () => clock });
globalThis.fetch = gh.fetch;
const T = await import(mod('src/brain/sharedbrain-team.js'));
T.__setTeamDepsForTest({ now: () => clock, sleep: async (ms) => { clock += ms; } });
const CFG = await import(mod('src/brain/sharedbrain-config.js'));
const tokens = {}; const acc = {};
for (const p of [ANA, BEN, CARA]) { acc[p.id] = gh.account(p.id, p.login); tokens[p.id] = gh.token(acc[p.id]); }
const repo = gh.repo(REPO, { people: { 100: 'admin' }, empty: true });
gh.repo('acme-demo/open-place', { people: { 100: 'admin' }, isPrivate: false, empty: false });
const own = gh.repo('ana-demo/search-team', { ownerType: 'User', people: { 100: 'admin' }, empty: false });
const express = (await import('express')).default;
const TEAM = await import(mod('src/routes/team.js'));
const MEMORY = await import(mod('src/routes/memory.js'));
const CONNECT = await import(mod('src/routes/setup-connect.js'));
const OVIEW = await import(mod('src/brain/orchestration-view.js'));
const { invalidatePresence } = await import(mod('src/routes/computers.js'));
TEAM.__setTeamRoutesForTest({ wake: async () => {} });
const app = express(); app.use(express.json()); app.use('/api/team', TEAM.default); app.use('/api/memory', MEMORY.default); app.use('/api/setup/connect', CONNECT.default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const port = server.address().port;
const raw = (method, url, body) => new Promise((resolve, reject) => {
  const data = body === undefined ? null : body;
  const rq = http.request({ host: '127.0.0.1', port, method, path: url, headers: { origin: `http://127.0.0.1:${port}`, ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) } }, (rs) => {
    let t = ''; rs.on('data', (d) => { t += d; }); rs.on('end', () => resolve({ status: rs.statusCode, text: t, type: rs.headers['content-type'] || '' }));
  });
  rq.on('error', reject); if (data) rq.write(data); rq.end();
});
const ana = await W.computer(ANA, 'anabook-k7.local', 'a1a1a1a1');
const ben = await W.computer(BEN, 'benpad-x9', 'b2b2b2b2');
const car = await W.computer(CARA, 'caramac-q3', 'c3c3c3c3');
await W.project(ana, 'code', 'ticket-search', ['claude-code', 'codex']);
await W.on(ana, async () => { for (const p of ['docs-site', 'empty-one']) await W.WS.createProject('code', p, {}); await W.WS.saveWorkingState('code', { project: 'docs-site', scope: 'codex', headline: 'x', nowState: 'Ready.', harness: 'codex' }); });
await W.project(ben, 'work', 'their-notes', ['codex']);
await W.project(car, 'jobs', 'other', ['antigravity']);
W.domain(car, 'lab');
await W.on(car, () => W.WS.createProject('jobs', 'ticket-search', {}));

// ── the page ─────────────────────────────────────────────────────────────
const doc = miniDocument('<button id="rail-setup" data-setup-toggle></button><div id="setup-dock" hidden></div>');
globalThis.document = doc;
const opened = []; let clip = '';
globalThis.window = { open: (u) => opened.push(u), scrollX: 0, scrollY: 0, scrollTo: () => {} };
Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async (t) => { clip = t; } } }, configurable: true });
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0' });
let me = ana; let last = null; let queue = Promise.resolve(); let waiting = 0;
const sent = [];                         // every request of the page: [method, url, body text]
const asMe = (c, fn) => W.on(c, async () => { if (last !== c) { T.__resetTeamForTest(); invalidatePresence(); last = c; } return fn(); });
const answer = (b) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(JSON.stringify(b)) });
const names = { [ANA.id]: 'MacBook Pro', [BEN.id]: 'ThinkPad', [CARA.id]: 'iMac' };
const agent = { [ANA.id]: ['claude-code', 'Claude Code'], [BEN.id]: ['codex', 'Codex'], [CARA.id]: ['antigravity', 'Antigravity'] };
async function overview() {
  const list = await asMe(me, async () => { const out = []; for (const d of me.who.id === ANA.id ? ['code'] : me.who.id === BEN.id ? ['work'] : ['jobs', 'lab']) for (const p of (await W.WS.listProjects(d)).projects) out.push([d, p.project]); return out; });
  // What the real overview reads for a Team project without a GitHub token here (routes/setup-overview.js projectFacts).
  const seats = await asMe(me, () => OVIEW.teamSeats());
  const sec = (id, title, items, o) => ({ id, title, place: 'main', counted: true, state: 'ready', summary: words(''), items, ...o });
  return { ok: true, v: 2, counted: 2, ready: 2, computer: { name: names[me.who.id], platform: 'darwin' }, sections: [sec('connect', 'Connect your AI agent', [harness(...agent[me.who.id])]),
    sec('agents-brain', 'Agents’ brain', list.map(([d, p]) => ({ ...proj(p), id: `project:${d}/${p}`, ...(seats.has(`${d}/${p}`) ? { teamToken: seats.get(`${d}/${p}`) } : {}) }))), sec('team', 'Team’s brain', [], { place: 'more', counted: false }), sec('backup', 'Backup', [], { place: 'more', counted: false })] };
}
const real = gh.fetch;
globalThis.fetch = (url, o = {}) => {
  const u = String(url);
  if (!u.startsWith('/')) return real(url, o);
  sent.push([o.method || 'GET', u, o.body || '']);
  const run = async () => {
    if (u.startsWith('/api/setup/connect/overview')) return answer(await overview());
    if (u.startsWith('/api/team') || u.startsWith('/api/memory') || /^\/api\/setup\/connect\/(runs|undo-plan|undo)$/.test(u)) {
      const r = await asMe(me, () => raw(o.method || 'GET', u, o.body));
      return { ok: r.status < 400, status: r.status, headers: { get: () => r.type }, json: async () => JSON.parse(r.text) };
    }
    return answer({ ok: false });
  };
  waiting++;
  const p = queue.then(run, run); queue = p.catch(() => {}).then(() => { waiting--; });
  return p;
};
const settle = async () => { for (let calm = 0; calm < 6;) { await new Promise((r) => setTimeout(r, 1)); calm = waiting ? 0 : calm + 1; } };

const SU = await import('../src/public/next/views/setup/wire.js');
const WD = await import('../src/public/next/shared/words.js');
const dock = () => doc.getElementById('setup-dock');
/** What a person reads: every text with a space between two elements; the rail's and marks' words for a screen reader left out. */
const read = (n) => (n.nodeType === 3 ? n.nodeValue : / (visually-hidden|is-off) /.test(' ' + ((n.getAttribute && n.getAttribute('class')) || '') + ' ') ? '' : n.childNodes.map(read).join(n.closest && n.closest('.su-card-s, .su-line') ? '' : ' '));
const text = (n) => (n ? read(n).replace(/\s+/g, ' ').trim() : '');
/** …and what is on the page while every fold is closed. */
const readOpen = (n) => (n.nodeType === 1 && /^details$/i.test(n.nodeName) ? read(n.querySelector('summary')) : n.nodeType === 3 ? n.nodeValue : / (visually-hidden|is-off) /.test(' ' + ((n.getAttribute && n.getAttribute('class')) || '') + ' ') ? '' : n.childNodes.map(readOpen).join(' '));
const bodyOpen = () => readOpen(dock().querySelector('.su-body')).replace(/\s+/g, ' ').trim();
const body = () => text(dock().querySelector('.su-body'));
const el = (id) => doc.getElementById(id);
// v4.22.0: a step's title names its project too ("ticket-search · Work with other people").
const crumb = () => text(dock().querySelector('.su-crumb-t')).replace(/^[a-z-]+ · /, '');

// §8, on every screen met: the faults are collected here and said once at the end.
const faults = { back: [], primary: [], control: [], time: [], words: [], token: [], names: [], cut: [] }; let screens = 0;
function look(where) {
  const h = dock().innerHTML; const t = body(); screens++;
  const backs = dock().querySelectorAll('button').filter((b) => /^(‹ ?)?back\b/i.test(text(b)));
  if (dock().querySelector('.su-panel').getAttribute('data-su-level') === '2' && backs.length !== 1) faults.back.push(where + ': ' + backs.length);
  const prim = dock().querySelectorAll('.btn-primary').length; if (prim > 1) faults.primary.push(where + ': ' + prim);
  for (const f of screenFaults(h, { pro: false })) faults.control.push(where + ': ' + f.key);
  // The exact text that was sent is shown as it is; everything around it is ours.
  const ours = dock().querySelectorAll('pre').reduce((x, p) => x.replace(text(p), ''), t);
  if (/\d{4}-\d\d-\d\dT\d\d/.test(ours)) faults.time.push(where);
  for (const w of WD.NEVER_IN_SIMPLE) if (new RegExp('\\b' + w + '\\b').test(ours)) faults.words.push(where + ': ' + w);
  for (const tk of Object.values(tokens)) if (h.includes(tk) || t.includes(tk)) faults.token.push(where);
  for (const m of t.matchAll(/(\S+) “(?:Platform team|search-team|acme-demo|ticket-search|docs-site)”/g)) if (!/^(Brain|project|Project|repository|organization|domain|for)$/.test(m[1])) faults.names.push(where + ': ' + m[0]);
  if (/undefined|null|\[object|NaN/.test(ours)) faults.cut.push(where + ': ' + ours.slice(0, 200));
  if (process.env.U1_DUMP) { mkdirSync(process.env.U1_DUMP, { recursive: true }); writeFileSync(path.join(process.env.U1_DUMP, where.replace(/[^\w-]+/g, '-') + '.html'), h); }
}
const press = async (id, where) => { const b = el(id); if (!b) { ok(false, 'the control ' + id + ' is on the screen', body()); return false; } b.press(); await settle(); look(where || id); return true; };
const type = async (id, v) => { const f = el(id); if (!f) { ok(false, 'the field ' + id + ' is on the screen', body()); return; } f.focus(); f.value = v; f.fire('input'); await settle(); };
const be = async (c) => { SU.closeSetup(); await settle(); SU.__resetSetup(); me = c; globalThis.__viewed = null; await SU.initSetup(); await settle(); SU.closeSetup(); await settle(); };
const open = async (t) => { await SU.openSetupAt({ ...t, from: 'rail-setup' }); await settle(); look('open'); };
const page = (d, p) => open({ section: 'agents-brain', item: `project:${d}/${p}` });
const ROW = (k) => 'su-tn-' + k.replace(/[^A-Za-z0-9_-]/g, '-');
const line = (d, p) => `su-li-team-${d}-${p}`;
const tick = async (...cs) => { for (const c of cs) { clock += 61000; await asMe(c, () => T.teamTick()); } for (const c of cs) { clock += 2000; await asMe(c, () => T.teamCheck(REPO, { force: true })); } };
const posts = (end) => sent.filter(([m, u]) => m === 'POST' && u.endsWith(end));
const lastBody = (end) => { const l = posts(end); return l.length ? JSON.parse(l[l.length - 1][2]) : null; };

section('§1 Ana starts; no Shared Brain yet');
await be(ana); await page('code', 'ticket-search');
ok(/Work with other people Off/.test(text(el(line('code', 'ticket-search')))), 'the project’s Setup page has the one line “Work with other people · Off”', body());
await press(line('code', 'ticket-search'), '03a-start-repository');
ok(crumb() === 'Work with other people' && /Step 1 of 3 Place on GitHub 2 GitHub token 3 What you share/.test(body()) && /a folder on GitHub that only people you invite can open/.test(body()) && !/Who do you want/.test(body()), '03a: the place on GitHub, step 1 of 3, and no question that has one answer', body());
await press('su-team-next');
ok(/That address is not a GitHub repository\. Paste the address as owner\/name/.test(body()) && doc.activeElement.id === 'su-team-repo', 'Continue with nothing: the sentence, the way, and the focus in the field', body());
gh.sw.offline = true; await type('su-team-repo', REPO); await press('su-team-next');
ok(/GitHub could not be reached\. Check your internet connection/.test(body()) && el('su-team-repo').value === REPO, 'GitHub offline: said, and the address stays', body());
gh.sw.offline = false; await type('su-team-repo', 'nobody-here-x/place'); await press('su-team-next');
ok(/GitHub does not know that organization or person/.test(body()), 'an owner GitHub does not know', body());
await press('su-team-new-repo'); ok(opened.pop() === 'https://github.com/new', '“Create a repository on GitHub” opens GitHub’s page');

section('§2 the GitHub token');
await type('su-team-repo', 'acme-demo/open-place'); await press('su-team-next', '03b-your-token');
ok(/A GitHub token is a password that GitHub makes for one app/.test(body()) && /owner acme-demo reads and writes lasts one year/.test(body()) && /Only select repositories open-place/.test(body()) && doc.activeElement.id === 'su-team-token' && el('su-team-token').getAttribute('type') === 'password', '03b: what a GitHub token is, what to choose, one password field with the focus', body());
await type('su-team-token', 'short'); await press('su-team-check');
ok(/That does not look like a GitHub token/.test(body()), 'not a token', body());
await type('su-team-token', tokens[100]); await press('su-team-check');
ok(/Everyone on the internet can open that repository\. Make it private/.test(body()) && !!el('su-team-private') && el('su-team-token').value === tokens[100], 'a public repository: the sentence, the door to its settings, and what was typed stays in its field', body());
await press('su-team-private'); ok(opened.pop() === 'https://github.com/acme-demo/open-place/settings', '…its settings on GitHub');
await press('su-level-back');
ok(/Address of the repository/.test(body()) && el('su-team-repo').value === 'acme-demo/open-place' && crumb() === 'Work with other people', 'Back goes ONE step back, with the address still there', body());
await type('su-team-repo', 'https://github.com/' + REPO); await press('su-team-next');
await type('su-team-token', tokens[200]); await press('su-team-check');
ok(/GitHub did not open this repository\./.test(body()) && /Check the address/.test(body()) && !/person who invited you/.test(body()), 'a GitHub token without access, for the one who starts: check the address and the token, nobody “invited” her', body());
const before = posts('/connect').length;
await type('su-team-token', tokens[100]); await press('su-team-check', '02-share-new-people');
ok(posts('/connect').length === before + 1 && lastBody('/connect').token === tokens[100], 'the token is sent once, to this computer’s own server');
ok(!el('su-team-token') && dock().querySelectorAll('input').every((i) => i.value !== tokens[100]) && sent.filter(([, , b]) => String(b).includes(tokens[100])).every(([, u]) => u === '/api/team/connect') && !sent.some(([, u]) => u.includes(tokens[100])), '★ accepted: its field is gone, and no other request or address ever held it');
ok(/Your name, as the team sees it/.test(body()) && /everyone you invite can read all of this/.test(body()) && /Your GitHub account ana-demo/.test(body()) && /Stays private: your brief, your full handoffs, your pages and your keys\./.test(body()), 'what the team sees, what stays private, the trust sentence, the account the token belongs to', body());
await press('su-team-go');
ok(/Write your name\./.test(body()) && !posts('/start').length && doc.activeElement.id === 'su-team-name', 'no name: asked for, nothing sent');
await type('su-team-name', 'Ana Kos'); await press('su-team-go', '02c-new-people-organization');
ok(/This is now a Team project\./.test(body()) && /1\. Give each person access on GitHub/.test(body()) && /2\. Send them the invitation/.test(body()) && /organization “acme-demo”/.test(body()) && el('su-team-copy').getAttribute('class').includes('btn-primary'), '02c: the outcome, Undo, the two cards, one primary', body());
await press('su-team-people'); ok(opened.pop() === 'https://github.com/orgs/acme-demo/people', 'the organization’s page of people');
await press('su-team-access'); ok(opened.pop() === `https://github.com/${REPO}/settings/access`, '…and the repository’s settings');
ok(JSON.stringify(Object.keys(lastBody('/start')).sort()) === JSON.stringify(['connection', 'domain', 'expect', 'name', 'planner', 'project']), 'the start carries exactly its fields', lastBody('/start'));

section('§3 the invitation, Undo, and one step the next time');
await press('su-team-copy');
const message = clip;
ok(/^Ana Kos invites you to work on the project “ticket-search” with The Curator\./.test(message) && /sbi_/.test(message) && !message.includes(tokens[100]), 'the copied invitation is the approved message', message);
await press('su-team-undo');
ok(/Put back as it was\./.test(body()) && /Start the Team project/.test(body()) && !!el('su-team-who-new') && !/has been stopped/.test(body()), 'Undo: the project is hers alone again, and she may start it again', body());
await press('su-level-back');
ok(crumb() === 'ticket-search' && /Work with other people Off/.test(body()), 'Back leads to the project’s own page', crumb());
await press(line('code', 'ticket-search'), '02-start-one-step');
ok(!/Place on GitHub/.test(body()) && /Who do you want to work with\?/.test(body()) && /People you already share with in your Shared Brain “search-team”/.test(body()) && /everyone in this Shared Brain can read all of this/.test(body()) && /Ana Kos \(you\) · MacBook Pro/.test(body()) && /Project “ticket-search”/.test(body()) && /Your (Codex|Claude Code) plans the tasks/.test(body()) && !el('su-team-name'), '★ 02: with a Shared Brain it is ONE step', body());
await press('su-team-who-new', '02-new-people-chosen');
ok(/Place on GitHub/.test(body()) && !!el('su-team-who-new') && doc.activeElement.id === 'su-team-who-new', '“New people”: the place is asked, the press keeps its focus', doc.activeElement.id);
await type('su-team-repo', REPO.toUpperCase()); await press('su-team-next');
ok(!el('su-team-token') && /Start the Team project/.test(body()), '★ a place this computer is connected to: no second GitHub token', body());
await press('su-level-back'); await press([...dock().querySelectorAll('.su-card')][0].id);
await press('su-team-go', '02b-started');
ok(/1\. Give each person access on GitHub/.test(body()) && /2\. Send them the invitation/.test(body()) && !!el('su-team-people') && !!el('su-team-copy'), '★ second review 7: coming back into Setup and choosing the place already connected, the step “Give each person access” is NOT skipped (both cards, as after a first start)', body());
ok(/Invite people on GitHub/.test(body()) && !/Add people on GitHub/.test(body()) && /members of the organization/.test(body()), '★ third review 1: an existing Shared Brain of an ORGANIZATION: "Invite people on GitHub" at once, never "Add people"', body());
// never a guess: GitHub does not answer -> the plain sentence and Check again; the answer comes -> the right card
await press('su-team-undo'); await press([...dock().querySelectorAll('.su-card')][0].id);
gh.sw.offline = true; await press('su-team-go');
ok(/GitHub did not say whose repository this is\./.test(body()) && !/Add people on GitHub|Invite people on GitHub/.test(body()) && !!el('su-team-place-again') && !!el('su-team-copy'), '★ third review 1: GitHub does not answer: it is said plainly, nothing is guessed, the invitation can still be copied', body());
gh.sw.offline = false; await press('su-team-place-again');
ok(/Invite people on GitHub/.test(body()) && !el('su-team-place-again'), '…and Check again, once GitHub answers, shows the right card', body());
await press('su-team-copy'); const invitation = clip;
await press('su-level-back');
ok(/Team project Nobody has joined yet On/.test(text(el(line('code', 'ticket-search')))), 'the line says it is a Team project', text(el(line('code', 'ticket-search'))));
await page('code', 'empty-one'); await press(line('code', 'empty-one'), 'no-agent');
ok(/No agent has worked on this project on this computer yet\./.test(body()) && !el('su-team-go') && !!el('su-team-reread') && !!el('su-team-connect'), 'a project no agent has saved: what is missing, how to get it, and Check again', body());

section('§4 Ben joins');
await be(ben); await open({ section: 'agents-brain' });
el(ROW('layer:team')).press(); await settle();
ok(/You were invited Paste the invitation you were sent/.test(body()) && /Join with an invitation…/.test(text(el('su-li-team-join'))), 'Team has the door for an invitation', body());
await press('su-li-team-join', '04a-empty');
await press('su-team-next');
ok(/This invite code is not complete\. Copy the whole invitation again/.test(body()), 'nothing pasted: what to do', body());
await type('su-team-code', 'sbi_' + 'A'.repeat(60));
ok(/This invite code is not complete/.test(body()), 'a code cut or changed on the way', body());
const brainCode = await asMe(ana, async () => (await import(mod('src/routes/sharedbrain.js'))).encodeInviteToken({ repo: REPO, name: 'Platform team', shared_domain: 'team', branch: 'main', data_handling_terms: 'contributor_retains' }));
await type('su-team-code', brainCode);
ok(/This invite code is for the Shared Brain “Platform team”\. It does not open a Team project\./.test(body()) && !!el('su-team-brain'), 'an old invitation, to the Shared Brain only: said, with both ways forward', body());
await press('su-team-brain'); for (let i = 0; i < 400 && globalThis.__pages.at(-1) !== 'team::join'; i++) await settle();   // the page's code is loaded on the press
ok(globalThis.__pages.pop() === 'team::join', '…the page where that code works');
const asked0 = posts('/join/preview').length;
await type('su-team-code', invitation.replace(/\n/g, ' ')); look('04a-join-invite');
ok(posts('/join/preview').length === asked0 + 1 && /Project “ticket-search”, in the Shared Brain “search-team”/.test(body()) && /GitHub also sent you an email/.test(body()) && el('su-team-code').value.includes('invites you'), '★ 04a: the whole message pasted: the code is read out of it, at once', body());
await press('su-team-next', '04-token');
await type('su-team-token', tokens[200]); await press('su-team-check', '04c-no-access-organization');
ok(/GitHub does not let you in yet\. Nothing is wrong on your computer\./.test(body()) && /Accept the invitation It is in an email/.test(body()) && /Already accepted\?/.test(body()) && /organization “acme-demo” may have to approve it/.test(body()) && /The message contains your GitHub username, ben-demo\./.test(body()), '04c: the ways forward, never a guess which one it is', body());
await press('su-team-ask');
ok(clip === 'I cannot open the project “ticket-search” yet. Please give me access on GitHub. My GitHub username is ben-demo.', 'the message to ask for access', clip);
ok(el('su-team-token').value === tokens[200], 'the GitHub token stays in its field (GitHub shows it only once)');
repo.people[200] = 'read'; await press('su-team-check', 'no-write');
ok(/You can read the team’s folder, but not write to it\. Ask the person who invited you for the role “Write”\./.test(body()) && !!el('su-team-check'), 'access without the right to write: what to ask for, and Try again', body());
repo.people[200] = 'write'; await tick(ana); await press('su-team-check', '04b-join-share');
ok(/Your name, as the team sees it/.test(body()) && /Codex on ThinkPad/.test(body()) && /is kept in your domain “work”/.test(body()) && /Joining starts no work\. You accept each task yourself\./.test(body()) && !el('su-team-token') && /Your GitHub account ben-demo/.test(body()) && !/was not found/.test(body()), '★ 04b: let in with the same token; exactly what leaves this computer', body());
{
  // Everything that leaves, before the press that shares, in Simple: one card for what goes, another for what stays.
  const cards = dock().querySelectorAll('.kit-drawer-card'); const goes = text(cards[0]); const stays = text(cards[1]); const h = dock().innerHTML;
  const LEAVES = [/Your name, as the team sees it/, /Codex on ThinkPad/, /last saved/, /when you joined/, /Your answers to tasks/, /how far each task is/, /pull request/, /agent’s note/, /A short handoff for each task/, /Your GitHub account ben-demo/, /app’s version/, /numbers/, /accounts, computers and changes/];
  ok(cards.length === 2 && cards[0].getAttribute('data-brain') === 'team' && !cards[1].getAttribute('data-brain') && /^Goes to the team/.test(goes) && LEAVES.every((x) => x.test(goes)), '★ Join: everything that leaves is in the first card, in Simple', LEAVES.filter((x) => !x.test(goes)).map(String).concat(goes));
  ok(/^Stays private · the team does not see it/.test(stays) && /Your brief, your full handoffs, your pages and your keys/.test(stays) && /Your copy of the project/.test(stays) && !LEAVES.some((x) => x.test(stays)), '★ …what stays is in the second, and nothing is in both', stays);
  ok(h.lastIndexOf('kit-drawer-card"') < h.indexOf('id="su-team-go"') && h.indexOf('everyone in this Shared Brain') < h.indexOf('id="su-team-go"') && !h.includes('data-pro-more') && !/<details/.test(h), '★ …all of it stands above the button that shares; nothing behind a chevron or in Pro');
}
await press('su-team-go'); ok(/Write your name\. The team sees it beside your tasks\./.test(body()) && !posts('/join').length && doc.activeElement.id === 'su-team-name' && el('su-team-name').getAttribute('aria-invalid') === 'true', '★ the name is empty: what is missing is said at the field, the focus is there, nothing is sent', body());
await type('su-team-name', '   '); await press('su-team-go'); ok(/Write your name\./.test(body()) && !posts('/join').length, 'only spaces: the same');
await type('su-team-name', 'Ben Ito');
await press('su-team-share'); ok(/Your short handoffs are not sent The team still sees how far your tasks are/.test(body()) && el('su-team-name').value === 'Ben Ito', '“Don’t send”: said on its line; the name stays', body());
await press('su-team-share'); await press('su-team-go', 'joined');
ok(/You joined the Team project\./.test(body()) && lastBody('/join').shareHandoffs === true && lastBody('/join').domain === 'work' && !('useExisting' in lastBody('/join')), 'Ben is in', body());
await press('su-team-open');
ok(globalThis.__pages.includes('work/ticket-search') && crumb() === 'ticket-search', '“Open the project”: the page goes there, Setup shows what is left for it', [globalThis.__pages, crumb()]);
await asMe(ben, () => W.WS.saveWorkingState('work', { project: 'ticket-search', scope: 'codex', headline: 's', nowState: 'Ready.', harness: 'codex' }));
await press('su-li-team-work-ticket-search', 'ben-stands');
ok(/Leave the project…/.test(body()) && !/Remove/.test(body()) && !/Invite/.test(body()), 'Ben’s own page: he may leave, not remove or invite', body());
await page('code', 'x'); await open({ section: 'team', flow: 'team-join' }); await type('su-team-code', invitation);
ok(/You already work in this Team project on this computer\./.test(body()) && !!el('su-team-open'), 'the invitation again: he is in, and the door there', body());

section('§4b a personal account: the broad token, said before it is made (03c, 04d)');
{
  await be(ana); await page('code', 'docs-site'); await press(line('code', 'docs-site')); await press('su-team-who-new');
  await type('su-team-repo', 'ana-demo/search-team'); await press('su-team-next', '03c-classic-token');
  // v4.20.0 (F66): it may be her own account, where the newer kind works. Only GitHub's own message leads to the older kind.
  ok(/owner ana-demo/.test(body()) && el('su-team-token').getAttribute('placeholder') === 'github_pat_…' && /GitHub says “Cannot find the specified resource owner”\?/.test(body()), '03c: the owner of the account is not asked for a token that opens everything', body());
  const older = dock().querySelector('[data-su-act="team-older"]'); ok(!!older, 'the way to the older kind'); older.press(); await settle(); look('03c-older');
  ok(/This token opens everything your GitHub account can open\./.test(body()) && /The repository search-team belongs to the account ana-demo/.test(body()) && el('su-team-token').getAttribute('placeholder') === 'ghp_…', '…and then the breadth of that token, before it is made', body());
  await press('su-team-create'); ok(/^https:\/\/github\.com\/settings\/tokens\/new\?.*scopes=repo/.test(opened.pop()), '…and GitHub’s page for that kind');
  await type('su-team-token', tokens[100]); await press('su-team-check');
  ok(!el('su-team-name') && /Ana Kos \(you\) · /.test(body()), 'her name is known from her first Team project: not asked again', body());
  await press('su-team-go', '02d-new-people-personal');
  ok(/Add people on GitHub/.test(body()) && /Add them as collaborators of the repository “search-team”\./.test(body()), '02d: collaborators', body());
  await press('su-team-people'); ok(opened.pop() === 'https://github.com/ana-demo/search-team/settings/access', '…on the repository’s own page');
  await press('su-team-copy'); const code = clip;
  await be(car); await open({ section: 'team' }); await press('su-li-team-join'); await type('su-team-code', code); await press('su-team-next');
  await type('su-team-token', tokens[300]); await press('su-team-check', '04d-no-access-personal');
  ok(/Your GitHub token is kept\. You do not need a new one\./.test(body()) && !/Already accepted/.test(body()), '04d: the older kind of token works as soon as she is let in', body());
  // B1 (the screens review): "kept" is true only while the token is in the open panel; the server stores nothing GitHub refused.
  const inHidden = (id) => { for (let n = el(id); n; n = n.parentNode) if (n.hasAttribute && n.hasAttribute('hidden')) return true; return false; };
  const stored = () => asMe(car, () => CFG.getSharedBrains().length);
  const was = await stored(); const sends = posts('/connect').length;
  ok(inHidden('su-team-token') && el('su-team-token').value === tokens[300] && !dock().innerHTML.includes(tokens[300]) && !body().includes(tokens[300]) && await stored() === was, '★ B1: the sentence says kept, the field is out of sight with the token still in it; never drawn as text; the server stored nothing it was refused', body());
  await press('su-team-check');
  ok(posts('/connect').length === sends + 1 && lastBody('/connect').token === tokens[300] && /Your GitHub token is kept/.test(body()), '★ B1: Try again without typing sends that same token and still says so');
  el('su-team-token').value = '';
  await press('su-team-check');
  ok(posts('/connect').length === sends + 1 && !inHidden('su-team-token') && !/Your GitHub token is kept/.test(body()) && doc.activeElement.id === 'su-team-token', '★ B1: the field was emptied (panel reopened): nothing is sent, the field is shown, the sentence is gone', body());
  await type('su-team-token', 'ghp_' + 'x'.repeat(36)); await press('su-team-check');
  ok(!inHidden('su-team-token') && !/Your GitHub token is kept/.test(body()) && !dock().innerHTML.includes('ghp_' + 'x'.repeat(36)) && await stored() === was, '★ B1: a refused token shows the field, not the sentence, and is stored nowhere', body());
  ok(own.name === 'ana-demo/search-team', 'control: that place is a person’s');
}

section('§5 how it stands, for Ana');
await tick(ana, ben);
await be(ana); await page('code', 'ticket-search');
ok(/Team project 2 people/.test(text(el(line('code', 'ticket-search')))), 'the line counts the people', text(el(line('code', 'ticket-search'))));
await press(line('code', 'ticket-search'), 'stands-owner');
ok(/Ana Kos \(you\) · started this project/.test(body()) && /Ben Ito as of their last update, /.test(body()) && /Remove Ben…/.test(body()) && /Project “ticket-search” Your (Claude|Codex) plans the tasks/.test(body()) && dock().querySelectorAll('.kit-drawer-card').map((c) => c.getAttribute('data-brain')).join() === 'team,agents,team' && !!el('su-team-invite'), 'the people, as of their last update; who plans; Invite more people behind one press', body());
const v0 = (await asMe(ana, () => W.WS.readTeam('code', 'ticket-search'))).version;
await press('su-team-share', 'share-off');
ok(lastBody('/share').handoffs === false && lastBody('/share').expect === v0 && /The short handoffs no longer go to the team\./.test(body()) && !!el('su-team-undo') && doc.activeElement.id === 'su-team-share', 'the switch: one press with the version that was on screen, its outcome, Undo, and the focus stays', body());
await press('su-team-undo'); ok(/Put back as it was\./.test(body()) && /Don’t send/.test(body()), 'Undo puts the switch back', body());
await press('su-team-sent', 'what-the-team-sees');
ok(crumb() === 'What the team sees' && /Nothing is left out\./.test(body()) && /ticket-search/.test(body()) && !/anabook|a1a1a1a1|\{|"|T\d\d:\d\d/.test(bodyOpen()) && dock().querySelectorAll('pre').every((x) => !!x.closest('details')) && /Also the app’s version, and a few numbers/.test(bodyOpen()) && dock().querySelectorAll('.su-body details').length === 2 && dock().querySelectorAll('.su-body details').every((d) => !d.hasAttribute('open')) && !/\bPro\b/.test(body()) && !/d2c60e21|since change/.test(bodyOpen()), '★ “What the team sees”: read as plain words, no file, no raw time, no hostname or install id', body());
await press('su-level-back'); ok(crumb() === 'Work with other people' && /Other people/.test(body()), 'Back to how it stands');
await press('su-team-plan', 'planner');
ok(crumb() === 'Who plans the tasks' && !/Who plans the tasks\?/.test(body()) && dock().innerHTML.includes('aria-label="Who plans the tasks?"') && /Ben Ito another person, who has to accept first/.test(body()) && el('su-team-plan-go').disabled && dock().querySelectorAll('.su-opt.is-on').length === 1 && /plans now/.test(text(dock().querySelector('.su-opt.is-on'))), '★ who plans: the one who plans now is marked and chosen, so there is nothing to change yet', body());
await press('su-team-a-person-200'); ok(/Ask Ben/.test(text(el('su-team-plan-go'))), 'another person is asked, by name');
await press('su-team-plan-go', 'planner-asked');
ok(/Ben Ito was asked to plan the tasks\. Nothing changes until Ben Ito accepts\./.test(body()) && !!el('su-team-plan-back'), 'an offer, and the way to take it back', body());
await tick(ana, ben);
await be(ben); await page('work', 'ticket-search');
ok(/Ana Kos asks you to plan the tasks\. Needs you/.test(text(el(line('work', 'ticket-search')))), 'Ben’s line says what waits for him', text(el(line('work', 'ticket-search'))));
await press(line('work', 'ticket-search'), 'plan-asked');
const planDoor = () => dock().querySelector('[data-su-act="team-plan-door"]');
ok(/Ana Kos asks you to plan the tasks\./.test(body()) && !/Which of your agents|AI plan/.test(body()) && !dock().querySelector('[data-su-act="team-plan-answer"]') && !dock().querySelector('.su-opt') && text(planDoor()) === 'Answer…', '★ Setup says who asks and has the door; it is neither accepted nor declined here', body());
globalThis.__asked = null; const answers = posts('/orchestrator/answer').length; planDoor().press(); await settle(); look('plan-door');
ok(JSON.stringify(globalThis.__asked) === '["work","ticket-search",{"needs":true,"plan":true}]' && globalThis.__pages.includes('work/ticket-search') && posts('/orchestrator/answer').length === answers, '★ the door opens the request on that project’s own page, and answers nothing', globalThis.__asked);
// He accepts there (the drawer itself: test-team-pages.js §11).
{ const t = await asMe(ben, () => W.WS.readTeam('work', 'ticket-search')); await asMe(ben, () => raw('POST', '/api/team/work/ticket-search/orchestrator/answer', JSON.stringify({ offer: t.view.orchestratorOffer.number, answer: 'accepted', agent: `codex/${ben.machine}`, expect: t.version }))); }
await tick(ben, ana);
await be(ana); await page('code', 'ticket-search'); await press(line('code', 'ticket-search')); await press('su-team-plan');
const mine = dock().querySelectorAll('.su-opt').find((b) => /Claude ·/.test(text(b))); await press(mine.id);
await press('su-team-plan-go'); ok(/Your Claude plans the tasks now\./.test(body()), 'and Ana takes it back for her own agent, at once', body());
{
  // Decided on her other window meanwhile: refused, read again, said; nothing is pressed by itself.
  await asMe(ana, async () => { const t = await W.WS.readTeam('code', 'ticket-search'); await W.TR.setTeamShare('code', 'ticket-search', { handoffs: false, expect: t.version }); });
  const n = posts('/share').length; await press('su-team-share');
  ok(/Someone changed this just now, so nothing was changed\. Look at the new state, then try again\./.test(body()) && /Send it/.test(body()) && posts('/share').length === n + 1, 'changed meanwhile: said, shown as it is now, not pressed again by itself', body());
  await press('su-team-share');
}
{
  // GitHub stops accepting her token: the page says so and leads to a new one.
  gh.revoke(tokens[100]); clock += 61000; await asMe(ana, () => T.teamCheck(REPO, { force: true }));
  await page('code', 'ticket-search'); await press(line('code', 'ticket-search'), 'stopped-token');
  ok(/The tasks are not exchanged with the team right now\. GitHub did not accept your GitHub token/.test(body()) && !!el('su-team-replace') && !!el('su-team-try'), 'the exchange stopped: why, Try again, and the way to a new GitHub token', body());
  await press('su-team-replace'); ok(/GitHub token/.test(crumb()) && sent.some(([m, u]) => m === 'POST' && u === '/api/github-access/refresh'), '…its row in GitHub access, where the token is replaced (v4.20.0)', crumb());
  await press('su-level-back'); ok(!!el('su-team-try'), 'Back: this page again', body());
  await asMe(ana, () => { for (const c of CFG.getSharedBrains()) { const full = CFG.getSharedBrainWithToken(c.id); CFG.saveSharedBrain({ ...full, github_pat: (tokens[100] = gh.token(acc[100])) }); } });
  clock += 3600000; await press('su-team-try', 'try-again');
  ok(/Checked just now\./.test(body()) && !/not exchanged/.test(body()), 'Try again: it works', body());
}

{
  // A task Ben has taken: both pages name it before the press.
  const spec = async () => asMe(ana, async () => { const o = await W.WS.readOrchestration('code', 'ticket-search'); return W.WS.saveSpec('code', 'ticket-search', { scope: 'claude-code', harness: 'claude-code', baseVersion: o.spec ? o.spec.version : 0, text: '# Spec: Search\n\n## Goal\nFast search.\n\n## Tasks\n- [ ] T-009 Highlight matches | status: todo | by: @ben-demo | note: Keep it fast.\n- [ ] T-010 Old one | status: merged | by: @ben-demo\n' }); });
  const sp = await spec(); ok(sp.ok === true, 'control: Ana’s agent gives Ben T-009', sp);
  await tick(ana, ben);
  await asMe(ben, async () => { const v = (await W.WS.readTeam('work', 'ticket-search')).view; const a = v.asked.find((x) => x.task === 'T-009'); const m = (await W.WS.listProjects('work')) && `codex/${ben.machine}`; return W.TR.answerTask('work', 'ticket-search', { task: 'T-009', kind: 'build', answer: 'accepted', text: a.text, agent: m }); });
  await tick(ben, ana);
  await be(ben); await page('work', 'ticket-search'); await press(line('work', 'ticket-search')); await press('su-team-end', '08a-with-task');
  ok(/Your open task goes back to Ana T-009, with your last handoff, so someone can go on/.test(body()), '08a: the open task, by its number', body());
  await be(ana); await page('code', 'ticket-search'); await press(line('code', 'ticket-search'));
}
section('§5b “What the team sees”: every value that was sent has its line');
{
  const SENT = await import('../src/public/next/views/setup/flows/team-sent.js');
  const { fmtAge } = await import('../src/public/next/shared/format.js');
  await asMe(ben, () => W.WS.saveWorkingState('work', { project: 'ticket-search', scope: 'codex', headline: 'private headline', nowState: 'private state', harness: 'codex',
    tasks: [{ id: 'T-009', state: 'in-review', pr: '#12', note: 'Uses the new index.', handoff: 'The slow part is the first search.\n\nNext: measure it again.' }] }));
  const sentOf = async (c, d) => { const r = await asMe(c, () => raw('GET', `/api/team/${d}/ticket-search/sent`)); const t = await asMe(c, () => raw('GET', `/api/team/${d}/ticket-search`)); return { files: JSON.parse(r.text).files, team: JSON.parse(t.text).team }; };
  await tick(ben, ana);
  // A second check that knows nothing of the page's own code: every single value of every file, looked for in the words on the page.
  // What is read is the DRAWN page (one version, v4.23.0): everything on it but the raw files' fold.
  const T1 = await import('../src/public/next/views/setup/flows/team.js');
  const drawn = (files, team) => T1.flow.html({ ...T1.flow.init({ args: { domain: 'code', project: 'ticket-search' } }), page: 'sent', sent: { sentAt: new Date().toISOString(), files }, data: { ok: true, on: true, team } }, {});
  const words1 = (h) => h.replace(/<[^>]+>/g, '\n').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const foldOf = (h, key) => (new RegExp('<details[^>]*data-fold-key="' + key + '"[^]*?</details>').exec(h) || [''])[0];
  const plain = (h) => words1(h.replace(foldOf(h, 'su-sent-raw'), ''));
  const open = (h) => words1(h.replace(foldOf(h, 'su-sent-raw'), '').replace(foldOf(h, 'su-sent-numbers'), ''));
  const codes = (h) => [...h.matchAll(/<dt>([^]*?)<\/dt>/g)].map((x) => x[1]);
  const check = (files, team, who) => {
    const m = SENT.sentModel(files, team); const now = Date.now();
    const html = drawn(files, team); const page = plain(html); const nums = foldOf(html, 'su-sent-numbers'); const raw = foldOf(html, 'su-sent-raw');
    ok(codes(nums).length === m.numbers.length && m.numbers.length > 0 && codes(html).length === m.numbers.length && !/^<details[^>]* open/.test(nums) && /Also the app’s version, and a few numbers/.test(open(html)), '★ ' + who + ': the codes are named in one sentence, every one of them in the closed fold under it');
    ok(!!raw && !/^<details[^>]* open/.test(raw) && files.every((f) => words1(raw).includes(f.path) && words1(raw).includes(f.text.trim())), '★ ' + who + ': the files as they were sent, whole, in a second closed fold');
    const lost = [];
    const person = (v) => (team.people.find((p) => p.person === v) || {}).name;
    const WORDS = { true: 'are sent', false: 'are not sent', build: 'the task', review: 'the review', accepted: 'accepted', declined: 'declined', 'given-back': 'gave back', 'in-review': 'In review', 'in-progress': 'In progress', todo: 'To do', merged: 'Merged', agent: 'an agent', 'changes-requested': 'asked for changes' };
    const seen = (v) => { const s = String(v); return page.includes(s) || (/^\d{4}-\d\d-\d\dT/.test(s) && page.includes(fmtAge(s, now))) || (typeof v === 'number' && !!person(v) && page.includes(person(v))) || (WORDS[s] && page.includes(WORDS[s])) || page.includes((team.people.flatMap((p) => p.agents).find((a) => a.id === s) || { label: '\u0000' }).label); };
    const refSeen = (v) => { const r = /^([a-z0-9._-]+)@([0-9a-f]{8})$/.exec(String(v)); return !!r && seen(r[1]) && page.includes(r[2]); };
    const walk = (v, at) => { if (v === null) return; if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) walk(x, at + '.' + k); return; } if (!seen(v) && !refSeen(v)) lost.push(at + '=' + v); };
    for (const f of files) {
      if (/\.jsonl$/.test(f.path)) f.text.split('\n').filter(Boolean).forEach((l, i) => walk(JSON.parse(l), f.path + i)); else if (/\.json$/.test(f.path)) walk(JSON.parse(f.text), f.path);
      else for (const l of f.text.split('\n')) for (const part of l.replace(/^(#+|- \[.\] T-\d+) /, '').split(' | ')) { const v = part.replace(/^[a-z-]+: ?/, '').trim(); if (v && !/^(---|Goal|Decisions|Tasks)$/.test(v) && !/^#/.test(l) && !/[@=]/.test(v) && !seen(v) && !page.includes(part.trim())) lost.push(f.path + ': ' + part); }
    }
    ok(!m.missing.length && !lost.length, '★ ' + who + ': ' + files.length + ' files, every value has a line', { missing: m.missing, lost });
    return page;
  };
  const dump = (files, team, name) => { if (process.env.U1_DUMP) writeFileSync(path.join(process.env.U1_DUMP, name + '.html'), drawn(files, team)); };
  const b = await sentOf(ben, 'work'); const pb = check(b.files, b.team, 'Ben');
  ok(/Ben Ito[^]*last save[^]*You accepted the task[^]*/.test(pb) && pb.includes('Your agent says: In review') && pb.includes('Uses the new index.') && pb.includes('The slow part is the first search.\n\nNext: measure it again.') && !/private/.test(pb), 'his name, his agent, his task with its state, note and short handoff word for word', pb);
  dump(b.files, b.team, 'flow-sent-ben');
  // v4.22.0: a worker may report "done" too; every state its agent can save has a word on this page.
  const words = ['todo', 'in-progress', 'in-review', 'merged', 'blocked', 'canceled', 'done'].filter((state) => { const files = b.files.map((f) => Object.assign({}, f, { text: f.text.replace(/"in-review"/g, JSON.stringify(state)) })); return !/Your agent says: [A-Z]/.test(plain(drawn(files, b.team))); });
  ok(!words.length, '★ every state an agent can report is said in a word, “Done” too', words);
  const a = await sentOf(ana, 'code'); dump(a.files, a.team, 'flow-sent-ana'); const pa = check(a.files, a.team, 'Ana');
  ok(pa.includes('Your Claude Code plans the tasks') && pa.includes('Highlight matches') && pa.includes('Keep it fast.') && pa.includes('Fast search.') && pa.includes('Ben Ito'), 'the tasks, whose they are, the goal, who plans', pa);
  // Everything the composer can write at once: an open request, earlier planners, a removed person, a stop.
  const TV = await import(mod('src/brain/team-view.js'));
  const rec = { v: 1, repo: REPO, key: 'u100-7f3c9a21', role: 'owner', version: 9, name: 'ticket-search', me: { id: 100, login: 'ana-demo', name: 'Ana Kos' }, share: { handoffs: true }, joinedAt: '2026-12-01T10:00:00.000Z', leftAt: '2026-12-10T10:00:00.000Z',
    orchestrates: { offer: 4, answer: 'accepted' }, orchestrator: { person: 200, agent: 'codex', since: 5 }, previous: [{ person: 100, since: 1 }], next: { person: 300, offer: 8 }, removed: [{ person: 400, until: { '1a2b3c4d': 'c'.repeat(40) }, at: '2026-12-09T10:00:00.000Z' }], stopped: '2026-12-11T10:00:00.000Z' };
  const team = { people: [{ person: 100, here: true, name: 'Ana Kos', agents: [{ id: 'codex', label: 'Codex' }] }, { person: 200, name: 'Ben Ito', agents: [] }, { person: 300, name: 'Cara Lund', agents: [] }] };
  const kinds = (l) => l.map((f) => ({ ...TV.matchTeamPath(f.path), path: f.path.replace(/^projects\/[^/]+\//, ''), text: f.text }));
  {
    // v4.20.0: the result of a review (the composer's six fields, test-team-privacy.js).
    const p = check([{ kind: 'reports', path: 'reports.json', text: JSON.stringify([{ task: 'T-009', agent: 'codex', review: 'changes-requested', commit: '1a2b3c4', about: 'b'.repeat(64), at: new Date().toISOString() }, { task: 'T-010', agent: 'codex', review: 'approved', commit: null, about: null, at: new Date().toISOString() }]) }], team, 'a review');
    ok(p.includes('Your agent’s review: asked for changes') && p.includes('commit 1a2b3c4') && p.includes('Your agent’s review: approved'), 'its result, commit and time in plain words', p);
  }
  for (const answer of ['accepted', 'declined']) check(kinds([...TV.composeMember({ name: 'Ana Kos', computer: { id: '9256112a', name: 'MacBook Pro' }, appVersion: '4.19.0' }),
    ...TV.composeTeamProject({ rec: { ...rec, orchestrates: { offer: 4, answer } }, view: { orchestrator: null, tasks: [], mine: [], plan: null }, machine: 'm-1a2b3c4d', computerOf: () => '9256112a' })]), team, 'the whole record, ' + answer);
  // A field a later version adds is shown by its own name, and turns the checks above red.
  const more = SENT.sentModel([{ kind: 'member', path: 'member.json', text: '{"name":"Ana Kos","computer":{"id":"9256112a","name":"Mac"},"mood":"calm"}' }, { kind: 'new', path: 'new.txt', text: 'hello' }], team);
  ok(more.missing.length === 2 && /Also sent[^]*mood[^]*calm[^]*hello/.test(open(drawn([{ kind: 'member', path: 'member.json', text: '{"name":"Ana Kos","computer":{"id":"9256112a","name":"Mac"},"mood":"calm"}' }, { kind: 'new', path: 'new.txt', text: 'hello' }], team))), '★ nothing sent can stay unsaid: an unknown field or file stands under “Also sent”, outside every fold', more.missing);
  // START AND JOIN KEEP ONE PROMISE: every field the composer can write is named before the press, in Simple. A field without a line in this table is red.
  const NAMED = { 'format.v': /few numbers/, 'format.app': /app’s version/, 'member.name': /\(you\)|Your name, as the team sees it/, 'member.computer.id': /numbers[^]*computers/, 'member.computer.name': /· MacBook Pro|on MacBook Pro/,
    'me.joinedAt': /when you joined/, 'me.agents': /(Your agents|Codex on)/, 'me.agents.id': /(Your agents|Codex on)/, 'me.agents.label': /(Your agents|Codex on)/, 'me.agents.lastSaved': /When each agent last saved/, 'me.share.handoffs': /short handoff/,
    'team.name': /Project “ticket-search”/, 'team.key': /numbers[^]*accounts/, 'team.version': /numbers[^]*changes/, 'team.v': /few numbers/, 'team.orchestrator.person': /GitHub account/, 'team.orchestrator.agent': /Your Codex plans the tasks/, 'team.orchestrator.since': /numbers[^]*changes/,
    'spec.title': /The tasks of this project/, 'spec.goal': /goal/, 'spec.decisions': /decisions/, 'spec.task': /For each task/, 'spec.status': /how far it is/, 'spec.by': /who does, reviews/, 'spec.review': /reviews/, 'spec.merge': /merges/, 'spec.needs': /waits for/, 'spec.pr': /pull request/, 'spec.note': /its note/,
    'spec.orchestrator': /plans the tasks/, 'spec.saved': /last saved/, 'spec.agents': /Your agents/, 'spec.people': /numbers[^]*accounts/, 'spec.offers': /numbers[^]*changes/, 'spec.version': /numbers[^]*changes/, 'spec.team': /numbers[^]*changes/, 'spec.project': /few numbers/, 'spec.curator-spec': /few numbers/,
    'reports.task': /tasks/i, 'reports.agent': /(Your agents|Codex on)/, 'reports.state': /how far/, 'reports.pr': /pull request/, 'reports.note': /note/, 'reports.at': /how far/, 'reports.review': /reviews [^.]*the result, the time and the commit/, 'reports.commit': /the time and the commit/, 'reports.about': /numbers/,
    'answers.task': /answers to tasks/, 'answers.kind': /answers to tasks/, 'answers.answer': /answers to tasks/, 'answers.text': /numbers/, 'answers.agent': /Codex on/, 'answers.at': /answers to tasks/,
    'handoff.text': /short handoff for each task/, 'handoff.task': /short handoff for each task/, 'handoff.agent': /short handoff for each task/, 'handoff.saved': /short handoff for each task/, 'handoff.curator-task-handoff': /few numbers/ };
  // Nothing is there when a person starts or joins: each is written by a later press of its own (Leave, Stop, Remove, Change who plans, the answer to a request).
  const LATER = /^(me\.(leftAt|orchestrates|orchestratesAgent|declined)|team\.(previous|next|removed|stopped)|spec\.earlier)/;
  const fieldsOf = (files) => { const out = new Set(); for (const f of files) {
    const kind = f.kind; const add = (k) => out.add(kind + '.' + k);
    const doc = kind === 'answers' ? f.text.split('\n').filter(Boolean).map((l) => JSON.parse(l)) : kind === 'spec' || kind === 'handoff' ? null : JSON.parse(f.text);
    if (doc) { for (const at of SENT.leavesOf(doc).keys()) add(at.split('.').filter((x) => !/^\d+$/.test(x)).join('.')); continue; }
    const [, front, text] = /^---\n([^]*?)\n---\n([^]*)$/.exec(f.text); for (const l of front.split('\n')) add(l.split(':')[0].trim());
    if (kind === 'handoff') { add('text'); continue; }
    for (const l of text.split('\n')) { if (/^# /.test(l)) add('title'); else if (/^## (Goal|Decisions)$/.test(l)) add(l.slice(3).toLowerCase()); else if (/^- \[/.test(l)) { add('task'); for (const p of l.split(' | ').slice(1)) add(p.split(': ')[0]); } }
  } return out; };
  const whole = kinds([...TV.composeMember({ name: 'Ana Kos', computer: { id: '9256112a', name: 'MacBook Pro' }, appVersion: '4.19.0' }), ...TV.composeTeamProject({ rec, view: { orchestrator: null, tasks: [], mine: [], plan: null }, machine: 'm-1a2b3c4d', computerOf: () => '9256112a' })]);
  // A list of tasks with every part publishSpec can write.
  const everyPart = { kind: 'spec', text: TV.publishSpec({ key: 'u100-7f3c9a21', team: 3, refOf: () => 'codex@9256112a', texts: { title: 'Search', goal: 'g', decisions: 'd', tasks: new Map([['T-001', { title: 't', note: 'n' }]]) },
    parsed: { front: { version: 1, orchestrator: 'codex/m-1a2b3c4d', saved: '2026-12-01T10:00:00.000Z' }, tasks: [{ id: 'T-001', status: 'todo', by: 'codex/m-1a2b3c4d', review: '@ben-demo', merge: 'you', pr: '#4', needs: ['T-002'] }] } }) };
  const mine = fieldsOf([...a.files, ...whole, everyPart]); const his = fieldsOf([...b.files, ...whole.filter((f) => f.kind !== 'team')]);
  for (const k of [...b.files, ...a.files].some((f) => f.kind === 'reports') ? fieldsOf(b.files.filter((f) => f.kind === 'reports' || f.kind === 'handoff')) : []) mine.add(k);
  for (const k of ['review', 'commit', 'about']) { mine.add('reports.' + k); his.add('reports.' + k); }   // a review's result (test-team-privacy.js)
  const JF = (await import('../src/public/next/views/setup/flows/team-join.js')).flow;
  const starts = { ...T1.flow.init({ args: { domain: 'code', project: 'ticket-search' } }), data: { ok: true, on: false, state: 'none' }, name: 'Ana Kos', known: true, planner: { agent: 'codex/m', name: 'Codex · MacBook Pro' }, opts: { ok: true, brains: [{ id: 'b1', label: 'Platform team', repo: REPO, canWrite: true }], sees: { computer: 'MacBook Pro' } } };
  const joins = { ...JF.init({}), code: 'x', step: 3, domain: 'work', found: { ok: true, project: { name: 'ticket-search' }, brain: { label: 'Platform team', repo: REPO }, domains: ['work'] } };
  const here = { pro: false, overview: { computer: { name: 'MacBook Pro' }, sections: [{ id: 'connect', items: [harness('codex', 'Codex')] }] } };
  const beforeThePress = (h) => plain(h.slice(0, h.indexOf('id="su-team-go"'))).replace(/\s+/g, ' ');
  for (const [name, html, fields] of [['Start in one step', T1.flow.html({ ...starts, who: 'b1' }, here), mine], ['Start with new people', T1.flow.html({ ...starts, who: 'new', step: 3, login: 'ana-demo' }, here), mine],
    ['Join', JF.html({ ...joins, login: 'ben-demo' }, here), his], ['Join, already connected', JF.html(joins, here), his]]) {
    const said = beforeThePress(html); const bad = [...fields].filter((k) => !LATER.test(k) && !(NAMED[k] && NAMED[k].test(said)));
    ok(fields.size > 25 && !bad.length && /GitHub account/.test(said) && !/data-pro-more|<details/.test(html), '★ ' + name + ': all ' + fields.size + ' fields that can be sent are named before the press, in Simple', { bad, said });
  }
  // Who planned before: a line only when it is somebody else than who plans now.
  const plan = (now, before) => { const files = [{ kind: 'team', path: 'team.json', text: JSON.stringify({ name: 'ticket-search', orchestrator: { person: now, agent: 'codex', since: 3 }, previous: before.map((person, i) => ({ person, since: i })) }) }]; return { s: open(drawn(files, team)).replace(/\s+/g, ' '), p: plain(drawn(files, team)).replace(/\s+/g, ' ') }; };
  const self = plan(100, [100]); const other = plan(100, [200, 200]); const you = plan(200, [100]);
  ok(/Your Codex plans the tasks/.test(self.s) && !/planned the tasks before/.test(self.s) && /Who planned before: you, since change 0/.test(self.p), '★ you plan and planned before: said once; the earlier change is in the codes', self);
  ok((other.s.match(/Ben Ito planned the tasks before/g) || []).length === 1 && /Who planned before: Ben Ito, since change 0/.test(other.p), '★ somebody else planned before: one line, however often', other);
  ok(/Ben Ito plans the tasks, with Codex/.test(you.s) && /You planned the tasks before/.test(you.s), '★ somebody else plans now and you did before: said', you);
  const st = { ...T1.flow.init({ args: { domain: 'code', project: 'ticket-search' } }), page: 'sent', sent: { sentAt: new Date().toISOString(), files: a.files }, data: { ok: true, on: true, team: a.team } };
  const h9 = T1.flow.html(st, {}); ok((h9.match(/<details/g) || []).length === 2 && !/<pre/.test(h9.replace(/<details[^]*?<\/details>/g, '')) && h9.includes('&quot;computer&quot;'), 'the files themselves: for everyone, behind one closed fold');
}

section('§6 remove, leave, stop, and Undo');
// The page is open since the last block.
await press('su-team-rm-200', '08b-ana-removes-ben');
ok(crumb() === 'Remove Ben Ito from the project' && /Ben’s open task comes back to you T-009, with Ben’s last handoff(?!s)/.test(body()) && /What Ben sends from now on is ignored/.test(body()) && /Ben can still read the project on GitHub\. To stop that, remove Ben on GitHub too\./.test(body()) && /Remove Ben/.test(text(el('su-team-remove'))) && !posts('/remove').length, '08b: what the app can do, and what only GitHub can do, before the press', body());
await press('su-team-list'); ok(opened.pop() === `https://github.com/${REPO}/settings/access`, 'the list of people on GitHub');
await press('su-team-remove', 'removed');
ok(/Ben Ito is removed from the project\./.test(body()) && lastBody('/remove').person === 200 && !!el('su-team-undo') && /can still read/.test(body()), 'removed; what stays open is still said', body());
await press('su-team-undo'); ok(/Put back as it was\./.test(body()) && /Ben Ito/.test(body()), 'Undo: Ben is back', body());
await tick(ana, ben);
await be(ben); await page('work', 'ticket-search'); await press(line('work', 'ticket-search')); await press('su-team-end', '08a-ben-leaves');
ok(crumb() === 'Leave this Team project' && /Your copy of the project stays On this computer, and only for you/.test(body()) && /You stay in the Shared Brain “search-team”/.test(body()) && /goes back to Ana/.test(body()), '08a: what happens, before the press', body());
el('su-team-erase').checked = true; await press('su-team-erase');
await press('su-team-leave', 'left');
ok(/You left the Team project\./.test(body()) && lastBody('/leave').deleteSent === true && !/delete the GitHub token/.test(body()), 'he left; what he sent is deleted as he ticked; no last step for a token that opens one repository', body());
await press('su-level-back'); await press('su-level-back');
ok(/Work with other people Off/.test(text(el(line('work', 'ticket-search')))), 'the project is his alone', body());
await press('su-level-back'); await press('su-li-recent', 'recent');
ok(/Left the Team project Project ticket-search · Today, \d\d:\d\d Undo/.test(body()) && /Joined the Team project/.test(body()), 'Recent changes names the press and the project', body());
const undo = dock().querySelectorAll('[data-su-act="undo-run"]')[0]; const n0 = sent.length; await press(undo.id, 'recent-undone');
ok(sent.slice(n0).filter(([m, u]) => m === 'POST' && u === '/api/team/work/ticket-search/undo').length === 1 && !sent.slice(n0).some(([, u]) => /connect\/undo/.test(u)) && /Put back as it was/.test(body()), '★ a Team project’s press is undone by its own route, never by Setup’s', sent.slice(n0).map((x) => x.slice(0, 2)));
ok((await asMe(ben, () => W.WS.readTeam('work', 'ticket-search'))).on === true && /put back/.test(body()) && dock().querySelectorAll('[data-su-act="undo-run"]').length >= 1, 'Ben is in again, and the line says “put back”', body());
{
  const r = JSON.parse((await asMe(ben, () => raw('GET', '/api/setup/connect/runs'))).text).runs.filter((x) => x.kind === 'team');
  ok(r.length >= 3 && r.every((x) => x.domain === 'work' && x.project === 'ticket-search') && r.filter((x) => x.undone).length === 1, 'the list itself names the domain and the project, and which one was put back', r);
}
const older = dock().querySelectorAll('[data-su-act="undo-run"]').pop(); await press(older.id);
ok(/Someone changed this just now, so nothing was changed/.test(body()), 'an older press with a newer decision after it: refused in plain words', body());
await tick(ben, ana);
await be(ana); await page('code', 'ticket-search'); await press(line('code', 'ticket-search')); await press('su-team-end', 'stop');
ok(crumb() === 'Stop this Team project' && /Everyone keeps their own copy/.test(body()) && /What was sent stays on GitHub/.test(body()), 'stopping says what stays', body());
await press('su-team-stop', 'stopped'); ok(/This Team project is stopped\./.test(body()) && !!el('su-team-undo'), 'stopped, with Undo', body());
await tick(ana); await press('su-team-undo'); ok(/Put back as it was\./.test(body()), 'and it goes on');

section('§7 the same name, another domain, a project found in a Shared Brain');
repo.people[300] = 'write';   // GitHub still holds the copy from before the Undo: stopped
await be(car); await open({ section: 'team' }); await press('su-li-team-join'); await type('su-team-code', invitation); await press('su-team-next');
await type('su-team-token', tokens[300]); await press('su-team-check', 'not-found'); await type('su-team-name', 'Cara Lund');
ok(/The project “ticket-search” was not found on GitHub\. It may have been stopped/.test(body()) && !!el('su-team-again'), 'an invitation to a project that was stopped: said before the press, with the way forward', body());
await tick(ana); await press('su-team-again', 'same-name');
ok(!/was not found/.test(body()) && el('su-team-name').value === 'Cara Lund', 'Check again, once it goes on: found; what she typed stays', body());
ok(/You already have a project with this name there/.test(body()) && !el('su-team-use').checked, 'her own project of that name is not taken by itself', body());
const j0 = posts('/join').length; await press('su-team-go'); ok(posts('/join').length === j0 && /Tick the box to use your project, or choose another domain/.test(body()), '…she must say so first', body());
await press('su-team-domain', 'pick-domain'); await press('su-team-d-lab');
ok(/is kept in your domain “lab”/.test(body()) && !el('su-team-use') && el('su-team-name').value === 'Cara Lund', 'or keeps them apart in another domain; what she typed stays', body());
const conn = await asMe(car, () => CFG.getSharedBrains()[0].id);
SU.closeSetup(); await open({ section: 'team', flow: 'team-join', args: { connection: conn, key: (await asMe(ana, () => W.WS.readTeam('code', 'ticket-search'))).view.key } }); look('found-in-brain');
ok(/Project “ticket-search”, in the Shared Brain “search-team”/.test(body()) && !/Step/.test(body()) && !!el('su-team-go'), 'found in a Shared Brain: only the last step, and it says what it is', body());
{
  await open({ section: 'team', flow: 'team-join', args: { connection: conn, key: 'u100-00000000' } });
  ok(/The project was not found on GitHub\. It may have been stopped/.test(body()) && !/invite code/.test(body()) && !!el('su-team-again'), 'offered a moment ago, gone now: no word about an invite code she never had', body());
  await open({ section: 'team', flow: 'team-join', args: { connection: conn, key: (await asMe(ana, () => W.WS.readTeam('code', 'ticket-search'))).view.key } });
}
await press('su-team-domain'); await press('su-team-d-lab'); await type('su-team-name', 'Cara Lund'); await press('su-team-go');
ok(/You joined the Team project\./.test(body()) && lastBody('/join').key && !lastBody('/join').invite, 'joined by its key', lastBody('/join'));
await press('su-team-undo'); ok(/Put back as it was\./.test(body()), 'and Undo', body());

section('§7b the panel and the project beside it');
{
  await be(ana); globalThis.__viewed = { domain: 'code', project: 'ticket-search' };
  await page('code', 'empty-one'); await page('code', 'docs-site'); globalThis.__viewed = { domain: 'code', project: 'docs-site' };
  await open({ section: 'agents-brain', item: 'project:code/docs-site', flow: 'team', args: { domain: 'code', project: 'docs-site' } });
  const go = async (p) => { globalThis.__viewed = { domain: 'code', project: p }; doc.dispatchEvent(new CustomEvent('curator:viewed-project')); await settle(); };
  await press('su-team-end'); await press('su-team-stop'); await press('su-level-back'); await press('su-team-who-new'); await type('su-team-repo', 'acme-demo/x'); await go('ticket-search');
  ok(/Setup for “docs-site” is still open with something you typed or chose\. Finish it, or press Back\./.test(body()) && el('su-team-repo').value === 'acme-demo/x', '★ typed for one project, another one chosen: it stays, and says whose it is', body());
  await press('su-level-back'); await go('empty-one'); ok(crumb() === 'empty-one', 'and follows again after Back', crumb());
}

section('§7c the doors of Team’s brain and of the question before deleting');
await be(ana); await open({ section: 'agents-brain', item: 'project:code/ticket-search', flow: 'team-leave', args: { domain: 'code', project: 'ticket-search' } });
ok(crumb() === 'Stop this Team project' && !!el('su-team-stop') && posts('/stop').length < 3, 'team-leave for the one who started it: Stop, not pressed', body());
await press('su-level-back'); ok(crumb() === 'Work with other people' && /Other people/.test(body()), 'Back: how it stands', body());
await open({ section: 'agents-brain', flow: 'team-leave', args: { domain: 'code', project: 'empty-one' } });
ok(/This project does not work with other people\./.test(body()) && !el('su-team-go'), 'no Team project: said, and no offer to start one', body());
await be(ben); await open({ section: 'agents-brain', item: 'project:work/ticket-search', flow: 'team-leave', args: { domain: 'work', project: 'ticket-search' } });
ok(crumb() === 'Leave this Team project' && !!el('su-team-leave'), 'for a person who joined: Leave', body());
await be(car); await open({ section: 'team', flow: 'team', args: { connection: conn, key: (await asMe(ana, () => W.WS.readTeam('code', 'ticket-search'))).view.key } });
ok(crumb() === 'Join a Team project' && !!el('su-team-go'), 'Team’s brain, Join…: the last step of joining', body());

section('§7d a person’s second computer: Backup brings the Team project, the GitHub token does not travel');
{
  const { cpSync, readFileSync: rf, existsSync } = await import('node:fs');
  const NS = await import(mod('src/brain/needs-summary.js'));
  const HM = await import('../src/public/next/views/home/model.js'); const LEFT = await import('../src/public/next/views/setup/left.js');
  const PT = await import('../src/public/next/views/projects/team.js'); 
  // A fresh Team project of Ana's, joined by Ben: both by the routes.
  const say = async (c, method, url, b) => JSON.parse((await asMe(c, () => raw(method, url, b === undefined ? undefined : JSON.stringify(b)))).text);
  const D = 'code'; const PJ = 'second-desk';
  await asMe(ana, async () => { await W.WS.createProject(D, PJ, {}); await W.WS.saveWorkingState(D, { project: PJ, scope: 'codex', headline: 'x', nowState: 'Ready.', harness: 'codex' }); });
  const opt = await say(ana, 'GET', `/api/team/options?domain=${D}&project=${PJ}`);
  const started = await say(ana, 'POST', '/api/team/start', { domain: D, project: PJ, connection: opt.brains.find((b) => b.repo === REPO).id, name: 'Ana Kos', planner: opt.planner.agent, expect: opt.version });
  await tick(ana);
  const code = /sbi_[\w-]+/.exec(started.message)[0];
  repo.people[200] = 'write';
  const bc = await asMe(ben, () => CFG.getGithubConnectionForRepo(REPO));
  const joined = await say(ben, 'POST', '/api/team/join', { invite: code, connection: bc.id, name: 'Ben Ito', domain: 'work', shareHandoffs: true });
  ok(started.ok && joined.ok, 'control: Ana started it, Ben joined', [started.reason, joined]);
  await tick(ana, ben); await tick(ana, ben);
  const branches = () => [...repo.refs.keys()].filter((r) => /curator-team/.test(r)).map((r) => r.split('curator-team/')[1]).sort();
  const peopleOf = async (c, d) => (await say(c, 'GET', `/api/team/${d}/${PJ}`)).team;
  for (const [role, first, who, d, host, id, other] of [['the one who started it', ana, ANA, D, 'anamini-q1', 'd4d4d4d4', ben], ['one who joined', ben, BEN, 'work', 'bendesk-q2', 'e5e5e5e5', ana]]) {
    const c = await W.computer(who, host, id); names[who.id] = who === ANA ? 'Mac mini' : 'Desk PC';
    cpSync(first.dom, c.dom, { recursive: true });                       // Backup: the knowledge folder, nothing of the user data
    const cfgFile = path.join(c.ud, '.sharedbrain-config.json'); const key = `${d}/${PJ}`; const at = `/api/team/${d}/${PJ}`;
    const before = branches(); clock += 120000; await asMe(c, () => T.teamTick());
    ok(JSON.stringify(branches()) === JSON.stringify(before) && await asMe(c, () => CFG.getSharedBrains().length) === 0, role + ': nothing is sent and no connection is made before a GitHub token is there', branches());
    // One sentence, everywhere.
    const needs = WD.TEAM_SEAT.needs(PJ);
    ok(needs === 'This computer needs your GitHub token to take part in the project “second-desk”.', 'the sentence');
    const rows = (await asMe(c, () => NS.readNeedsRows())).filter((r) => r.project === PJ);
    ok(rows.length === 1 && rows[0].detail === needs && rows[0].fix.target.flow === 'team', role + ': ★ Home’s row says it, with its door into Setup', rows);
    me = c; const left = LEFT.leftModel(await overview(), {}); const item = left.items.find((i) => i.key === 'project:' + key);
    const lv = HM.homeLevels(HM.teamNeedRows(rows), left); const homeRows = lv.amber.filter((r) => r.detail === needs);
    ok(item && item.level === 'amber' && item.detail === needs && homeRows.length === 1 && homeRows[0].setup === true, role + ': ★ Setup counts it as one thing left, and Home shows it once', [item, lv.amber.map((r) => [r.title, r.detail])]);
    const resp = await say(c, 'GET', `/api/memory/${d}/${PJ}/tasks`); const pm = PT.teamModel(resp, { domain: d, project: PJ });
    ok(pm.needs.filter((n) => n.reason === needs && /"flow":"team"/.test(n.fix.attrs['data-setup-door'])).length === 1 && !pm.needs.some((n) => n.reason === WD.TEAM_PAGE.stopped), role + ': ★ the project page says it too, with the same door', pm.needs);
    if (process.env.U1_DUMP && first === ana) { const HN = await import('../src/public/next/views/home/needs-near.js'); const TP = await import('../src/public/next/views/projects/tasks.js');
      writeFileSync(path.join(process.env.U1_DUMP, 'home-second.html'), HN.needsNearHtml({ levels: lv }, {}, { simple: true })); writeFileSync(path.join(process.env.U1_DUMP, 'project-second.html'), TP.tasksPanel(TP.tasksModel(resp, { domain: d, project: PJ }), {})); }
    // Setup: the card, then the one step.
    await be(c); await page(d, PJ); look('second-card');
    ok(body().includes(needs) && /Add the GitHub token…/.test(body()) && !el('su-li-team-' + d + '-' + PJ) && !/agent instructions/.test(body()), role + ': the project’s card in Setup', body());
    await press('su-card-2-go', role === 'one who joined' ? 'second-ben' : 'second-ana');
    ok(crumb() === 'Work with other people' && body().includes(needs) && body().includes('Use your GitHub account ' + who.login + ', the same as on your other computer.') && !!el('su-team-token') && !/Give each person access|Invite|Nobody has joined|Leave the project|Stop the Team project/.test(body()), role + ': ★ the one step that is missing, for which account, and nothing that cannot work here', body());
    // Not on this computer: an answer, kept, and no need any more.
    await press('su-team-apart', 'second-apart');
    const quiet = (await asMe(c, () => NS.readNeedsRows())).filter((r) => r.project === PJ); const l2 = LEFT.leftModel(await overview(), {});
    ok(/This computer does not take part in the project “second-desk”\. Your other computers go on as before\./.test(body()) && !el('su-team-token') && !quiet.length && !l2.items.some((i) => i.key === 'project:' + key) && !PT.teamModel(await say(c, 'GET', `/api/memory/${d}/${PJ}/tasks`), { domain: d, project: PJ }).needs.length, role + ': ★ “Not on this computer”: no need on Home, in Setup or on the project page', [quiet, l2.items, body()]);
    ok((await say(first, 'GET', at)).on === true && existsSync(path.join(c.ud, path.basename((await import(mod('src/brain/paths.js'))).getTeamChoicesPath()))) && !rf(path.join(c.dom, d, 'state', PJ, 'project.json'), 'utf8').includes('apart'), role + ': the answer stays on this computer; the Team project is as it was');
    await page(d, PJ); ok(/Team project Not on this computer Off/.test(text(el(line(d, PJ)))), role + ': its quiet line, which leads back', text(el(line(d, PJ))));
    await press(line(d, PJ)); await press('su-team-seat');
    ok(!!el('su-team-token') && !el('su-team-apart') && doc.activeElement.id === 'su-team-token', role + ': and back: the field', body());
    // Another GitHub account: refused, said, stored nowhere. Also one without access to the place.
    const stranger = other.who; const cfg0 = existsSync(cfgFile) ? rf(cfgFile, 'utf8') : ''; const b0 = branches();
    for (const id2 of [stranger.id, CARA.id]) {
      const had = repo.people[id2]; if (id2 === CARA.id) delete repo.people[id2];
      await type('su-team-token', tokens[id2]); await press('su-team-check', 'second-other-account');
      ok(body().includes('This GitHub token belongs to the account ' + (id2 === CARA.id ? CARA : stranger).login + '. You take part in this project as ' + who.login + '. Nothing was saved.') && (existsSync(cfgFile) ? rf(cfgFile, 'utf8') : '') === cfg0 && !dock().innerHTML.includes(tokens[id2]), role + ': ★ the token of another account is refused in plain words and stored nowhere', body());
      if (had) repo.people[id2] = had;
    }
    ok(JSON.stringify(branches()) === JSON.stringify(b0), '…and nothing was sent');
    ok((await say(c, 'POST', '/api/team/connect', { repo: 'acme-demo/open-place', name: '', token: tokens[who.id], domain: d, project: PJ })).reason === 'wrong-repository', role + ': only the project’s own place');
    // The right one.
    const was = await peopleOf(other, other === ana ? D : 'work'); const joins = posts('/join').length + posts('/start').length;
    await type('su-team-token', tokens[who.id]); await press('su-team-check', 'second-in');
    ok(/This computer takes part now\./.test(body()) && !el('su-team-token') && !body().includes(needs) && posts('/join').length + posts('/start').length === joins, role + ': ★ in, with no second join and no invitation', body());
    const mineNow = branches().filter((b) => b.startsWith('u' + who.id + '/'));
    await tick(c, first, other, c); await tick(first, other, c);
    const seen = await peopleOf(other, other === ana ? D : 'work'); const p = seen.people.filter((x) => x.person === who.id);
    ok(mineNow.length > before.filter((b) => b.startsWith('u' + who.id + '/')).length && p.length === 1 && p[0].computers.length === 2 && seen.people.length === was.people.length, role + ': ★ the team sees ONE person with two computers', [p, seen.people.map((x) => x.name)]);
    const hereNow = await peopleOf(c, d); const firstNow = await peopleOf(first, d);
    ok(hereNow.connection.reason === null && hereNow.people.length === firstNow.people.length && hereNow.you === firstNow.you, role + ': both computers stand the same', [hereNow.connection, hereNow.people.map((x) => x.name)]);
    ok(!(await asMe(c, () => NS.readNeedsRows())).some((r) => r.reason === 'team-no-connection') && !(await asMe(c, () => OVIEW.teamSeats())).has(key), role + ': and nothing is left to do');
  }
}

section('§8 every screen on the way');
ok(screens > 90, screens + ' screens looked at');
ok(!faults.back.length, 'ONE Back on each', faults.back);
ok(!faults.primary.length, 'at most one primary', faults.primary);
ok(!faults.control.length, 'one control per action', [...new Set(faults.control)]);
ok(!faults.time.length, 'no raw time', faults.time);
ok(!faults.words.length, 'no word that never appears in Simple', [...new Set(faults.words)]);
ok(!faults.names.length, 'every name is introduced by what it is', [...new Set(faults.names)]);
ok(!faults.token.length, '★ no GitHub token in any markup', faults.token);
ok(!faults.cut.length, 'nothing undefined or empty on screen', faults.cut);

SU.closeSetup(); server.close();
console.log(`\ntest-setup-team: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
