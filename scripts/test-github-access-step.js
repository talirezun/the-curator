#!/usr/bin/env node
/**
 * test-github-access-step.js — OFFLINE. v4.20.0 (F66): Setup › GitHub access and
 * its one step, pressed on the REAL panel (views/setup/wire.js with its real
 * tree and flow) over a small live document. The server is a recorder.
 *
 *   §1 the address opened on GitHub: owner, permission, duration and a fixed name, nothing else
 *   §2 the page: one row per token; asking GitHub once when it opens, never while hidden, never by itself
 *   §3 paste, check, Save: what is sent, when, and that the token is nowhere else
 *   §4 refusals: the old token stays and the screen says so; GitHub not reachable
 *   §5 the field: emptied at Save, on closing and on another row; kept between wide and narrow
 *   §6 the older kind, Remove, a token nobody set
 *   §7 What is left: each token once; Backup's and the team's branch do not count it again
 *   §8 the doors that existed before lead to the row
 */
import './test-helpers/format-globals.js';
import { register } from 'node:module';
import { miniDocument } from './test-helpers/mini-dom.js';
import { screenFaults } from './test-helpers/screen-controls.js';
import { W } from './fixtures/setup-left/macbook.mjs';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n    └─ ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); } };
const section = (t) => console.log('\n' + t);
const tick = async (n = 16) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const APP = `export const navigate = (v) => { globalThis.__nav.push(v); }; export const afterViewMount = () => {}; export const requestDomain = () => {}; export const requestDomainFold = () => {};
export const ADD_SOURCES_FOLD = 'x'; export const requestSettingsSection = () => {}; export const currentMountToken = () => 1; export const closeReader = () => {};
export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
const MEM = `export const VIEWED_PROJECT = 'curator:viewed-project'; export const viewedProject = () => null; export const requestProject = () => {};`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ const own = c.parentURL && c.parentURL.includes("/src/public/next/");'
  + 'if (own && /(^|\\/)app\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(APP) + '), shortCircuit: true };'
  + 'if (own && /(^|\\/)memory\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(MEM) + '), shortCircuit: true }; return n(s,c); }'));

const doc = miniDocument('<nav id="rail"><button id="rail-setup" data-setup-toggle></button></nav><main id="main"><button id="page-btn"></button></main><div id="setup-dock" hidden></div>');
const kept = new Map(); const opened = []; const logged = [];
globalThis.window = { history: { state: null, pushState() {}, back() {} }, scrollX: 0, scrollY: 0, scrollTo() {}, addEventListener() {}, open: (u) => { opened.push(u); },
  localStorage: { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, matchMedia: () => ({ matches: true, addEventListener() {} }) };
globalThis.__nav = []; globalThis.document = doc;
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0' });
for (const k of ['warn', 'error']) { const was = console[k]; console[k] = (...a) => { logged.push(a.map(String).join(' ')); was(...a); }; }

// No literal credential shape stands in this file.
const TOK = 'github' + '_pat_' + 'A1b2C3d4E5f6G7h8I9j0K1' + '_' + 'z9Y8x7W6v5'.repeat(6).slice(0, 59);
const OLDER = 'gh' + 'p_' + 'Qq1Ww2Ee3R'.repeat(4).slice(0, 36);
const YEAR = new Date(Date.now() + 364 * 864e5).toISOString();
const base = { level: null, stopped: false, teams: undefined, saved: true, removable: false, endsAt: YEAR, checkedAt: new Date().toISOString(), refusedAt: null, account: 'ana-demo', tokenKind: 'fine-grained', own: false, ownerKind: 'organization', knowsAccount: true, state: 'ok' };
const bk = (o = {}) => ({ ...base, id: 'backup', kind: 'backup', name: 'Backup', owner: 'ana-demo', can: 'rw', own: true, ownerKind: 'person', repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true }], ...o });
const sb = (o = {}) => ({ ...base, id: 'sb:1111', kind: 'sharedbrain', name: 'Platform team', owner: 'acme-demo', can: 'rw', teams: 2, repos: [{ repo: 'acme-demo/platform-brain', name: 'acme-demo/platform-brain', opens: true }], ...o });
const code = (o = {}) => ({ ...base, id: 'code:acme-demo', kind: 'code', name: 'Your code', owner: 'acme-demo', can: 'r', removable: true, repos: ['api-gateway', 'docs-site', 'support-bot'].map((n) => ({ repo: 'acme-demo/' + n, name: n, opens: true })), ...o });
const world = { rows: [], sent: [], check: null, save: null, sections: {} };
const overview = () => { const sec = (id, title, x) => ({ id, title, place: 'more', counted: false, state: 'ready', summary: W(''), items: [], actions: [], ...x });
  return { ok: true, v: 2, counted: 0, ready: 0, sections: [sec('get-started', 'Get started'), sec('connect', 'Connect your AI agent'), sec('agents-brain', 'Agents’ brain'), sec('backup', 'Backup', { items: [{ id: 'backup', kind: 'backup', state: 'ready', title: W('Backup'), summary: W('') }], ...world.sections.backup }),
    sec('team', 'Team’s brain', world.sections.team), sec('github', 'GitHub access', { rows: world.rows, ...(world.rows.length ? {} : { state: 'off' }) })] }; };   // always a branch, as the server builds it (owner, 2026-12-18)
const answer = (b) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => JSON.parse(JSON.stringify(b)) });
globalThis.fetch = async (url, o = {}) => {
  const u = String(url); const m = o.method || 'GET';
  if (/github-access/.test(u)) world.sent.push({ m, u, body: o.body || '' });
  if (u.startsWith('/api/setup/connect/overview')) return answer(overview());
  if (u === '/api/github-access/refresh') return answer({ ok: true, rows: world.refresh ? world.refresh(JSON.parse(o.body || '{}')) : world.rows, reached: true });
  if (u === '/api/github-access/check') { const r = typeof world.check === 'function' ? await world.check() : world.check; if (r instanceof Error) throw r; return answer(r); }
  if (u.startsWith('/api/github-access/') && m === 'PUT') { const r = world.save; if (r instanceof Error) throw r; return answer(r); }
  if (u.startsWith('/api/github-access/') && m === 'DELETE') { world.rows = world.rows.filter((x) => encodeURIComponent(x.id) !== u.split('/').pop()); return answer({ ok: true, rows: world.rows }); }
  if (u === '/api/config/setup-dock') return answer({ setupDock: o.method ? JSON.parse(o.body).setupDock : kept.get('curator-next-setup-dock') === 'wide' ? 'wide' : 'normal' });
  if (u.startsWith('/api/setup/connect/item')) return answer({ ok: true, id: 'backup', kind: 'backup', title: W('Backup'), rows: [], actions: [] });
  return answer({ ok: false });
};
const see = (r, o = {}) => ({ ok: true, kind: 'fine-grained', known: true, account: 'ana-demo', reached: true, limited: false, endsAt: YEAR, writes: r.can === 'rw', enough: true, repos: r.repos.map((x) => ({ repo: x.repo, name: x.name, opens: true, push: r.can === 'rw' })), ...o });

const SU = await import('../src/public/next/views/setup/wire.js');
const G = await import('../src/public/next/shared/github-step.js');
const P = await import('../src/public/next/views/setup/github.js');
const F = await import('../src/public/next/views/setup/flows/github-token.js');
const TG = await import('../src/public/next/views/setup/target.js');
const T = await import('../src/public/next/views/setup/tree.js');
const dock = () => doc.getElementById('setup-dock');
const $ = (id) => doc.getElementById(id);
const text = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
const body = () => text(dock().querySelector('.su-body'));
const press = async (n) => { if (!n) throw new Error('nothing to press'); n.press(); await tick(); };
const field = (row) => $(F.fieldId(row));
const paste = async (row, v) => { const f = field(row); f.value = v; f.fire('input'); await tick(); };
const everywhere = () => dock().innerHTML + [...kept.values()].join() + logged.join() + opened.join() + world.sent.map((s) => s.u).join();
async function fresh(rows, o = {}) {
  SU.closeSetup(); await tick(); SU.__resetSetup(); kept.clear();
  if (o.wide !== false) kept.set('curator-next-setup-dock', 'wide');
  world.rows = rows; world.sections = o.sections || {}; world.check = null; world.save = null; world.refresh = null; opened.length = 0;
  await SU.initSetup(); await tick(); SU.closeSetup(); world.sent = [];
}
const open = async (row) => { await SU.openSetupAt({ section: 'github', ...(row ? { flow: 'github-token', args: { row } } : {}), from: 'page-btn' }); await tick(); };

section('§1 the address opened on GitHub');
{
  const u = (o) => new URL(G.githubTokenUrl(o));
  const keys = (x) => [...x.searchParams.keys()].sort().join();
  const b = u({ use: 'backup', owner: 'ana-demo', can: 'rw' });
  ok(b.origin + b.pathname === 'https://github.com/settings/personal-access-tokens/new' && keys(b) === 'contents,expires_in,name,target_name', 'owner, permission, duration and a name; nothing else', String(b));
  ok(b.searchParams.get('contents') === 'write' && b.searchParams.get('expires_in') === '365' && b.searchParams.get('target_name') === 'ana-demo' && b.searchParams.get('name') === 'The Curator Backup', 'Backup: Contents read and write, one year');
  const c = u({ use: 'code', owner: 'acme-demo', can: 'r' });
  ok(c.searchParams.get('contents') === 'read' && c.searchParams.get('name') === 'The Curator code' && c.searchParams.get('pull_requests') === 'read' && keys(c) === 'contents,expires_in,name,pull_requests,target_name' && JSON.stringify(G.CODE_PERMISSIONS) === '{"contents":"read","pull_requests":"read"}', 'Your code: files and pull requests, read only, and no more (v4.27.0)');
  ok(/only reads: files and pull requests/.test(G.stepsHtml({ use: 'code', owner: 'acme-demo', can: 'r', repos: ['site'] })), '…and the step says both before the person opens GitHub');
  const ph = u({ use: 'phone', owner: 'ana-demo', can: 'r' });
  ok(ph.searchParams.get('contents') === 'read' && !ph.searchParams.has('pull_requests') && !/pull requests/.test(G.stepsHtml({ use: 'phone', owner: 'ana-demo', can: 'r', repos: ['my-knowledge'] })), 'Claude & ChatGPT still asks for the files alone');
  ok(u({ use: 'sharedbrain', owner: 'x', can: 'r' }).searchParams.get('contents') === 'read', 'a reader of a Shared Brain asks for reading only');
  ok(!u({ use: 'code', owner: 'not an owner&contents=write' }).searchParams.has('target_name'), 'an odd owner is left out, never written into the address');
  const o = u({ use: 'code', owner: 'ben-demo', older: true });
  ok(o.pathname === '/settings/tokens/new' && keys(o) === 'description,scopes' && o.searchParams.get('scopes') === 'repo', 'the older kind');
}

section('§2 the page');
{
  await fresh([bk(), sb(), code({ state: 'missing', level: 'grey', repos: [{ repo: 'acme-demo/api-gateway', name: 'api-gateway', opens: true }, { repo: 'acme-demo/support-bot', name: 'support-bot', opens: false }] })]);
  await SU.openSetupAt({ section: 'get-started', from: 'page-btn' }); await tick();
  ok(!world.sent.length, 'another page of Setup asks GitHub nothing');
  await open();
  ok(world.sent.filter((s) => /refresh$/.test(s.u)).length === 1, 'opening this page asks once', world.sent);
  await tick(60);
  ok(world.sent.length === 1, 'and not again by itself');
  const rows = dock().querySelectorAll('[data-su-gh-id]');
  ok(rows.length === 3 && /Backup.*reads and writes.*12 months left.*Replace….*ana-demo\/my-knowledge/.test(text(rows[0])), 'one row per token: what it may do, how long, which repositories', rows.map(text));
  ok(/also for its 2 Team projects/.test(text(rows[1])) && /only reads/.test(text(rows[2])) && /support-bot · not in this token/.test(text(rows[2])) && /Add support-bot…/.test(text(rows[2])), 'a repository that is missing is named, and is what the button says', text(rows[2]));
  ok(/Tokens stay on this computer\. Your other computers have their own\./.test(body()) && !dock().querySelector('.su-d .btn-primary'), 'each computer has its own; nothing is wrong, so no button is the main one');
  ok(!screenFaults(dock().innerHTML, { pro: false }).length, 'no two controls for one thing', screenFaults(dock().innerHTML, { pro: false }));
  doc.hidden = true; await fresh([bk()]); await open(); ok(!world.sent.length, 'a hidden window asks nothing'); doc.hidden = false;
  const life = (d) => P.lifeOf(new Date(Date.UTC(2026, 11, 16) + d * 864e5).toISOString(), Date.UTC(2026, 11, 16), d < 14).words;
  ok(life(365) === '12 months left' && life(40) === '40 days left' && life(9) === 'Ends in 9 days' && life(1) === 'Ends tomorrow' && life(0.2) === 'Ends today', 'how long, in words', [365, 40, 9, 1, 0.2].map(life));
  ok(P.lifeOf(null).words === 'End date not known', 'no date from GitHub: not known, and never "no end"');
  // L4 (owner, 2026-12-18): a fine-grained token without an end. GitHub named none: a fact, no warning.
  ok(P.lifeOf(null, Date.now(), false, true).words === 'No end date' && P.lifeOf(null, Date.now(), false, true).pct === null, 'L4: GitHub named no end: "No end date", no bar');
  const oneTok = [bk({ endsAt: null, noEnd: true, tokenKind: 'fine-grained' })]; const noEnd = P.githubPageHtml(oneTok, { now: Date.now() }); const noEndFold = P.tokenDetailsHtml(oneTok);
  ok(/No end date/.test(noEnd) && !/Fine-grained/.test(noEnd) && /Fine-grained · no end date/.test(noEndFold) && /^<details(?![^>]* open)/.test(noEndFold) && !/not known/.test(noEnd), 'L4: the row says it, and the kind is in the closed fold "GitHub token details"', noEnd + noEndFold);
  ok(/End date not known/.test(P.githubPageHtml([bk({ endsAt: null })], { now: Date.now() })), 'L4 control: without GitHub\'s answer it stays "not known"');
  const unusedNoEnd = P.githubPageHtml([code({ repos: [], state: 'unused', endsAt: null, noEnd: true, named: ['ana-demo/curator'] })], { now: Date.now() });
  ok(/No end date/.test(unusedNoEnd), 'L4: also on a row that nothing here uses yet (the owner saw none there)', unusedNoEnd);
  // Item 2: a Your code token that no project here reads with yet names what the person gave it.
  const given = P.githubPageHtml([code({ owner: 'ana-demo', id: 'code:ana-demo', repos: [], state: 'unused', named: ['ana-demo/curator'] })], { now: Date.now() });
  ok(/<li>curator<\/li>/.test(given) && /only reads/.test(given) && /Saved\. No project on this computer uses it yet/.test(given) && !/Nothing on this computer uses it now/.test(given),
    'a code token nothing here uses: the repository the person gave, and a line that does not read as if nothing happened', given);
  const all = P.githubPageHtml([code({ owner: 'ana-demo', id: 'code:ana-demo', repos: [], state: 'unused', named: ['ana-demo/curator'], allRepos: true })], { now: Date.now() });
  ok(/all your repositories/.test(all) && !/<li>curator<\/li>/.test(all), 'a token that opens every repository says so', all);
  // Item 3: the tree and the row read one mark.
  for (const [k, rows] of [['an unused, checked code token', [code({ repos: [], state: 'unused', named: [] })]], ['only an optional row', [code({ saved: false, state: 'none', checkedAt: null })]], ['a working Backup', [bk()]], ['not checked yet', [bk({ state: 'unchecked', checkedAt: null })]]]) {
    const face = P.githubFace(rows);
    const marks = rows.map(P.markOf);
    ok((face.markKind === 'ready') === marks.includes('ready'), `the tree is green only when a row is green: ${k}`, { face, marks });
  }
  ok(P.markOf(code({ repos: [], state: 'unused' })) === 'ready' && P.githubFace([code({ repos: [], state: 'unused' })]).markKind === 'ready', 'an unused token that GitHub knows: green on the row and in the tree, one answer');
  ok(P.githubFace([code({ saved: false, state: 'none', checkedAt: null })]).word === 'Not yet', 'a page of only optional rows nobody set: "Not yet", never green');
}

section('§3 paste, check, Save');
{
  const r = bk();
  await fresh([r]); await open('backup');
  ok(text($('su-dh')) === 'GitHub token for Backup' && $(T.rowId('layer:github')).getAttribute('aria-selected') === 'true', 'the step stands on its layer\'s row; the title says it', text($('su-dh')));
  const f = field('backup');
  ok(f.getAttribute('type') === 'password' && f.getAttribute('value') === null && f.getAttribute('autocomplete') === 'off', 'a password field, drawn without a value');
  ok($('su-gh-save').hasAttribute('disabled') && !/resource owner/.test(body()), 'Save waits; the person\'s own account needs no way out for guests');
  await press($('su-gh-create')); ok(opened.length === 1 && opened[0] === G.githubTokenUrl({ use: 'backup', owner: 'ana-demo', can: 'rw' }), 'the button opens GitHub\'s form');
  world.sent = [];
  await paste('backup', 'github' + '_pat_A1b2'); ok(!world.sent.length, 'the start of a token is not sent');
  let free; world.check = () => new Promise((res) => { free = () => res(see(r)); });
  await paste('backup', ' ' + TOK + '\n');
  ok(world.sent.length === 1 && world.sent[0].m === 'POST' && JSON.parse(world.sent[0].body).token === TOK && JSON.parse(world.sent[0].body).row === 'backup', 'a whole token is looked at at once, in the request\'s body');
  ok(/Checking with GitHub…/.test(body()) && $('su-gh-save').hasAttribute('disabled'), 'while GitHub is asked: said, and nothing to press');
  free(); await tick();
  ok(/Opens my-knowledge/.test(body()) && /Works until/.test(body()) && !$('su-gh-save').hasAttribute('disabled'), 'what it opens and until when, before Save', body());
  ok(!everywhere().includes(TOK) && !everywhere().includes(TOK.slice(0, 24)) && !everywhere().includes(TOK.slice(-12)), 'the token is in no markup, store, address or log line');
  world.sent = []; world.save = { ok: true, rows: [bk()] };
  await press($('su-gh-save'));
  ok(world.sent[0].m === 'PUT' && world.sent[0].u === '/api/github-access/backup' && JSON.parse(world.sent[0].body).token === TOK, 'Save sends it once more, to be looked at again and kept', world.sent.map((s) => s.m + ' ' + s.u));
  ok(/Backup: the new GitHub token is saved\./.test(body()) && dock().querySelectorAll('[data-su-gh-id]').length === 1 && f.value === '', 'then the page again, saying so; the field was emptied', body());
  // A late answer of an earlier paste never speaks for the one that stands there now.
  await fresh([r]); await open('backup');
  let a; world.check = () => new Promise((res) => { a = () => res(see(r)); });
  await paste('backup', TOK); world.check = { ok: true, ...see(r), known: false, enough: false, repos: see(r).repos.map((x) => ({ ...x, opens: null, push: null })) };
  await paste('backup', TOK.replace('A1b2', 'Z1z2')); a(); await tick();
  ok(/GitHub doesn’t know this token/.test(body()) && !$('su-gh-save'), 'a late answer about an earlier paste is thrown away', body());
}

section('§4 refusals');
{
  const r = bk();
  const told = async (c, row = r) => { await fresh([row]); world.check = c; await open(row.id); await paste(row.id, TOK); return body(); };
  let b = await told(see(r, { enough: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true, push: false }] }));
  ok(/GitHub knows this token.*account ana-demo.*Opens.*It cannot write there.*Backup needs to.*Nothing was changed: Backup keeps the token it had.*Contents: Read and write/.test(b) && !$('su-gh-save') && $('su-gh-again') && $('su-gh-check'), 'it can only read: which check failed, and that the old one stays', b);
  b = await told(new Error('offline'));
  ok(/GitHub could not be reached.*Nothing was changed: Backup keeps the token it had/.test(b) && !$('su-gh-save') && $('su-gh-check') && field('backup').value === TOK, 'not reachable: nothing changed, Check again, and the paste is still there', b);
  world.check = see(r); await press($('su-gh-check')); ok(!!$('su-gh-save') && !$('su-gh-save').hasAttribute('disabled'), 'Check again asks about the same paste');
  for (const [why, c] of [['an answer that is none', see(r, { enough: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'x', opens: null, push: null }] })], ['GitHub\'s limit', see(r, { limited: true, enough: false })], ['an unknown right to write', see(r, { enough: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'x', opens: true, push: null }] })]]) {
    b = await told(c); ok(!$('su-gh-save') && /Nothing was changed/.test(b) && /no clear answer|asks to wait/.test(b), why + ': never "opens", and no Save', b);
  }
  const c = code(); const some = see(c, { enough: false }); some.repos[1].opens = false;
  b = await told(some, c); ok(/It cannot open docs-site/.test(b) && !$('su-gh-save') && /An owner of acme-demo may have to approve it first/.test(b), 'it would lose a repository the old one opens', b);
  const first = code({ saved: false, removable: false, state: 'none', repos: code().repos.map((x) => ({ ...x, opens: null })) }); const two = see(first); two.repos[2].opens = false;
  b = await told(two, first); ok(/Doesn’t open support-bot/.test(b) && $('su-gh-save') && !$('su-gh-save').hasAttribute('disabled'), 'the first one may open some of them', b);
  await fresh([r]); world.check = see(r); await open('backup'); await paste('backup', TOK); world.save = { ok: false, reason: 'not-enough', see: see(r, { enough: false, repos: [{ repo: 'ana-demo/my-knowledge', name: 'my-knowledge', opens: false, push: false }] }) };
  await press($('su-gh-save')); ok(/It cannot open my-knowledge/.test(body()) && /keeps the token it had/.test(body()) && field('backup').value === '', 'refused at the last look: said, and the field is empty', body());
  await press($('su-gh-check')); ok(/Paste the token again/.test(body()), 'Check again without a token says what to do');
  await fresh([r]); await open('backup'); await paste('backup', 'not a token but quite long text'); await new Promise((res) => setTimeout(res, 700)); await tick();
  ok(/doesn’t look like a whole GitHub token/.test(body()) && !world.sent.some((s) => /check$/.test(s.u)), 'something else is never sent');
}

section('§5 the field');
{
  await fresh([bk(), code()]); world.check = see(bk()); await open('backup'); await paste('backup', TOK);
  const f = field('backup');
  for (const form of ['narrow', 'wide']) { await press($('su-wide')); ok(field('backup') === f && f.value === TOK && !!$('su-gh-save') && !$('su-gh-save').hasAttribute('disabled'), form + ': the same field with the paste, and what was checked'); }
  await SU.openSetupAt({ section: 'github', flow: 'github-token', args: { row: 'code:acme-demo' } }); await tick();
  ok(field('code:acme-demo') && field('code:acme-demo').value === '' && !field('backup') && $('su-gh-save').hasAttribute('disabled'), 'another row: an empty field and nothing checked');
  await open('backup'); ok(field('backup').value === '', 'and back: still empty');
  await paste('backup', TOK); SU.closeSetup(); await tick(); await open('backup');
  ok(field('backup').value === '' && !/Works until/.test(body()), 'closed and opened again: empty');
}

section('§6 the older kind, Remove, a token nobody set');
{
  const c = code({ saved: false, removable: false, state: 'none' });
  await fresh([c]); await open('code:acme-demo');
  ok(/Cannot find the specified resource owner/.test(body()) && /With it The Curator reads project documents/.test(body()) && !$('su-gh-remove'), 'an organization: the way out for a guest; nothing to remove yet');
  await press(dock().querySelector('[data-su-act="gh-older"]'));
  ok(/This token opens everything your GitHub account can open\./.test(body()) && field('code:acme-demo').getAttribute('placeholder') === 'ghp_…', 'the older kind says what it opens', body());
  await press($('su-gh-create')); ok(/settings\/tokens\/new/.test(opened.pop()), 'and opens that form');
  world.check = see(c, { kind: 'classic' }); await paste('code:acme-demo', OLDER); ok(!!$('su-gh-save') && !$('su-gh-save').hasAttribute('disabled'), 'a token of the older kind is checked alike');
  await press($('su-level-back')); ok(/Only select repositories/.test(body()) && field('code:acme-demo').value === '', 'Back: the newer kind again, the field empty');
  await fresh([sb({ ownerKind: 'person', owner: 'ben-demo', name: 'Book club' })]); await open('sb:1111');
  ok(/This token opens everything/.test(body()) && /ben-demo/.test(body()), 'a guest in somebody\'s own repository starts with the older kind');
  await fresh([code()]); await open('code:acme-demo'); await press($('su-gh-remove'));
  ok(/does not see when a change is merged/.test(body()) && !world.sent.some((s) => s.m === 'DELETE') && !!$('su-gh-keep'), 'Remove asks first', body());
  await press($('su-gh-keep')); ok(!!$('su-gh-remove') && !world.sent.some((s) => s.m === 'DELETE'), 'Keep it keeps it');
  await press($('su-gh-remove')); await press($('su-gh-remove-go'));
  ok(world.sent.some((s) => s.m === 'DELETE' && s.u === '/api/github-access/code%3Aacme-demo'), 'the press in the question removes it', world.sent.map((s) => s.m + s.u));
}

section('§7 What is left');
{
  const L = () => SU.setupLeftNow();
  await fresh([bk()]); ok(L().count === 0 && L().layers.find((s) => s.key === 'layer:github').word === 'Ready', 'all well: nothing left');
  await fresh([code({ saved: false, state: 'none' })]); ok(L().count === 0, 'a token nobody set is never counted or amber');
  await fresh([bk({ state: 'refused', level: 'amber', stopped: true, refusedAt: new Date(Date.now() - 72e5).toISOString() }), sb({ state: 'ends', level: 'amber', endsAt: new Date(Date.now() + 9.5 * 864e5).toISOString() }), code()],
    { sections: { backup: { place: 'main', counted: true, state: 'needs-you', tokenRefused: true } } });
  ok(L().count === 2 && L().amber === 2 && L().red === 0, 'a stopped one and one that ends: 2 left, though Backup is a counted part of Setup too', L().items.map((i) => i.key));
  const face = (id) => { const s = L().layers.find((x) => x.key === 'layer:' + id); return s.word + '/' + s.markKind; };
  ok(face('github') === 'Stopped/error', 'the layer says it; a red mark never stands beside “Needs you”', face('github'));
  await open(); const d = text(dock().querySelector('.su-d'));
  ok(/Stopped working.*GitHub refused it 2 hr ago\. Nothing is backed up until you replace it; your files are safe here\..*Ends in 9 days/.test(d) && dock().querySelectorAll('.su-d .btn-primary').length === 1, 'the page says what that means; one main button', d);
  await press($(T.rowId('left'))); ok(/Backup.*Nothing is backed up until you replace it/.test(text(dock().querySelector('.su-d'))), 'What is left names it'); await press($('su-card-go')); ok(!!field('backup'), 'and its button opens the step');
  await fresh([code({ state: 'missing', level: 'grey', repos: [{ repo: 'acme-demo/support-bot', name: 'support-bot', opens: false }, { repo: 'acme-demo/api-gateway', name: 'api-gateway', opens: true }] })]);
  ok(L().count === 0 && L().later.length === 1 && L().grey === 1 && /support-bot is not in this token/.test(L().items[0].detail), 'a missing repository: when you have time, and in no number (v4.22.0, B2 F15)', L().items);
  const NOBACKUP = { sections: { backup: { state: 'off', items: [{ id: 'backup', kind: 'backup', state: 'off', title: W('Backup'), summary: W('Not connected') }] } } };
  await fresh([], NOBACKUP); { const g = L().layers.find((s) => s.key === 'layer:github'); ok(g && g.markKind === 'off' && L().count === 0, 'no token and no use: still a branch, quiet and never counted', g); }
}

section('§8 the doors');
{
  const t = (o) => { const x = TG.setupTarget(o); return x.valid && x.section + '/' + x.flow + '/' + (x.args.row || ''); };
  ok(t({ section: 'backup', item: 'backup', flow: 'backup-token' }) === 'github/github-token/backup', 'Backup\'s token');
  ok(t({ section: 'team', item: 'sharedbrain:1111', flow: 'sb-token', args: { id: '1111' } }) === 'github/github-token/sb:1111', 'a Shared Brain\'s token');
  ok(t({ section: 'agents-brain', flow: 'read-token', args: { domain: 'a', project: 'b' } }) === 'github/null/', 'the read token: the page');
  ok(TG.setupTarget({ section: 'github', flow: 'github-token', args: { row: '../x' } }).fallback === 'section', 'a malformed row opens the page, never a guess');
}

section('§10 nothing yet: the branch is there, and a first token for your code can be added (owner, 2026-12-18)');
{
  await fresh([], { sections: { backup: { state: 'off', items: [{ id: 'backup', kind: 'backup', state: 'off', title: W('Backup'), summary: W('Not connected') }] } } });
  await SU.openSetupAt({ section: 'get-started', from: 'page-btn' }); await tick();
  const tree = dock().querySelector('.su-tree');
  ok(!!$(T.rowId('layer:github')) && /GitHub and your computers/.test(text(tree)), 'GitHub and your computers stands in the tree', text(tree));
  ok(SU.setupLeftNow().count === 0, 'and is not in What is left');
  await press($(T.rowId('layer:github')));
  ok(/Read your code on GitHub/.test(body()) && /Shows when a change is merged\. Optional/.test(body()), 'the page says what it is for', body());
  const add = $('su-gh-add-code');
  ok(!!add && !dock().querySelector('.su-d .btn-primary'), 'one way to add one; nothing here is needed, so no main button');
  ok(!screenFaults(dock().innerHTML, { pro: false }).length, 'no two controls for one thing', screenFaults(dock().innerHTML, { pro: false }));
  world.sent = [];   // opening the page asked once (§2); from here only the step
  await press(add);
  ok(!!$('su-gh-repo') && !world.sent.length, 'it asks for a repository of your code first, and asks GitHub nothing yet', world.sent);
  $('su-gh-repo').value = 'not a repository'; await press($('su-gh-repo-go'));
  ok(/owner\/name/.test(body()) && !world.sent.length, 'something that is no repository is said, and nothing is sent');
  world.refresh = (b) => (b.row === 'code:acme-demo' && b.repo === 'acme-demo/support-bot' ? [code({ saved: false, state: 'none', removable: false, repos: [{ repo: 'acme-demo/support-bot', name: 'support-bot', opens: null }] })] : []);
  $('su-gh-repo').value = 'https://github.com/acme-demo/support-bot'; await press($('su-gh-repo-go'));
  const r = world.sent.find((x) => /refresh$/.test(x.u));
  ok(r && JSON.parse(r.body).row === 'code:acme-demo' && JSON.parse(r.body).repo === 'acme-demo/support-bot', 'then the step of that owner\'s row, for that repository', r);
  ok(!!field('code:acme-demo') && /Only select repositories|support-bot/.test(body()), 'the one step that adds every token: the field for the token', body().slice(0, 300));
  world.check = see(code({ repos: [{ repo: 'acme-demo/support-bot', name: 'support-bot' }] })); world.save = { ok: true, rows: [] };
  await paste('code:acme-demo', TOK); await press($('su-gh-save'));
  const put = world.sent.find((x) => x.m === 'PUT');
  ok(put && put.u === '/api/github-access/code%3Aacme-demo' && JSON.parse(put.body).repo === 'acme-demo/support-bot', 'Save names the owner\'s row and the repository', put && put.u);
  await fresh([bk()]); await open();
  ok(!!$('su-gh-add-code') && !$('su-gh-add-code').classList.contains('btn-primary'), 'with Backup only, the same press stands under its row, not the main one');
  await fresh([code()]); await open(); ok(!$('su-gh-add-code'), 'once your code has a row, its own Add / Replace is the way');
}

section('§9 the pasted token is in its field and in two request bodies, never in the step\'s memory');
{
  const row = { id: 'backup', kind: 'backup', name: 'Backup', owner: 'ana-demo', can: 'rw', state: 'ok', repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true }], saved: true, own: true };
  const st = F.flow.init(TG.setupTarget({ section: 'github', flow: 'github-token', args: { row: 'backup' } }), { githubRows: [row] });
  const id = F.fieldId('backup'); const fields = { [id]: TOK }; const bodies = []; const kept = [];
  const look = () => kept.push(JSON.stringify(st, (k, v) => (k === 'timer' ? undefined : v)) + F.flow.html(st, { pro: true }));
  const see = { ok: true, known: true, reached: true, limited: false, account: 'ana-demo', endsAt: null, writes: true, enough: true, repos: [{ repo: 'ana-demo/my-knowledge', name: 'ana-demo/my-knowledge', opens: true, push: true }] };
  const api = { render: look, isCurrent: () => true, value: (i) => fields[i] || '', clear: (i) => { fields[i] = ''; }, set() {}, focus() {}, github() {}, changed() {}, finish() {}, external() {},
    post: async (u, b) => { bodies.push(b); return see; }, put: async (u, b) => { bodies.push(b); return { ok: true, rows: [row] }; } };
  F.flow.input({ id, value: TOK }, st, api); await new Promise((r) => setTimeout(r, 5)); look();
  await F.flow.press('gh-save', null, st, api); look();
  ok(bodies.length === 2 && bodies.every((b) => b.token === TOK) && kept.length >= 5 && fields[id] === '', 'CONTROL: checked, saved, and the field emptied', [bodies.length, kept.length]);
  ok(!kept.some((k) => k.includes(TOK.slice(0, 20)) || k.includes(TOK.slice(-6))), 'at no paint was it, or its end, in the step\'s memory or its page');
}
console.log('\nPassed: ' + passed + '   Failed: ' + failed);
if (failed) { console.log('❌ FAILURES'); process.exit(1); }
console.log('✅ test-github-access-step green');
process.exit(0);
