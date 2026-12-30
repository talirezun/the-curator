#!/usr/bin/env node
/**
 * test-changed.js — v4.22.0 (package "instant"): SOMETHING CHANGED HERE.
 *
 *   §1 every route of the server that writes is known: it tells the app (shared/changed.js COUNTS), or it is
 *      named below with why not. A new route in neither list fails: that is how a page "forgets".
 *   §2 the event itself, in the page's own fetch: once for a burst, never for a refusal, a stream or a look,
 *      never beside Setup's own word; the answer is handed on untouched.
 *   §3 Setup reads again on it (the real wire.js, a counted fetch). Home and the rail: e2e-instant.mjs.
 *   §4 the server: an answer kept for a minute is never served across a write, and is served while nothing is
 *      written (git-limit.js keptAnswer).
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { miniDocument } from './test-helpers/mini-dom.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; let fail = 0;
const ok = (c, label, got) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (got === undefined ? '' : ' — ' + JSON.stringify(got))); } };
const section = (t) => console.log('\n' + t);

// A small live page; the shell and the Projects view are stand-ins (as in test-setup-follow.js).
const APP = 'export const navigate = () => {}; export const afterViewMount = () => {}; export const requestDomain = () => {}; export const requestDomainFold = () => {}; export const ADD_SOURCES_FOLD = "x"; export const requestSettingsSection = () => {}; export const currentMountToken = () => 1; export const closeReader = () => {}; export const icon = () => ""; export const escapeHtml = (s) => String(s);';
const MEM = 'export const VIEWED_PROJECT = "curator:viewed-project"; export const viewedProject = () => null; export const requestProject = () => {};';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ const own = c.parentURL && c.parentURL.includes("/src/public/next/");'
  + 'if (own && /(^|\\/)app\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(APP) + '), shortCircuit: true };'
  + 'if (own && /(^|\\/)memory\\.js$/.test(s)) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(MEM) + '), shortCircuit: true }; return n(s,c); }'));
const doc = miniDocument('<main id="view-root"></main><button id="rail-setup" data-setup-toggle></button><div id="setup-dock" hidden></div>');
globalThis.document = doc;
globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
const C = await import('../src/public/next/shared/changed.js');

section('§1 every route that writes is known');
/** What does not tell the app, and why. A pattern per line; `+` is one name. */
const SILENT = {
  'looks, or opens something outside': '/config/pick-path /config/models/check /config/api-keys/validate /sync/preflight /sync/originals/reveal /sync/folder/reveal /memory/+/+/handoffs/reveal /setup/reveal /setup/connect/plan /setup/connect/undo-plan /setup/connect/remove-plan /setup/connect/instructions/scan /setup/connect/instructions/plan /setup/connect/extension/plan /setup/connect/extension/open /setup/connect/invite /setup/instructions-all/plan /github-access/refresh /github-access/check /github-access/look /cloud/check /team/repository/check /team/find /team/join/preview /team/+/+/check /sharedbrain/parse-invite /sharedbrain/check-clash /sharedbrain/generate-invite /sharedbrain/validate-pat /memory/+/+/session-start/preview /memory/+/+/orchestration/ticket /start/+/ticket /ingest-queue/estimate /wiki/+/source/reveal /reading-plan/+/+/suggest /mcp/self-test /mcp/exercise /mcp/reveal-config /mcp/install/plan /mcp/install/apply /mcp/install/check-entry /diagnostics/live /diagnostics/reveal-log /query /continue/+/+/open',
  'a choice of the screen, a model or the app itself: Home and Setup show none of it': '/config/background-mode /config/default-domain /config/ui-state /config/ui-detail /config/setup-dock /config/constellation /config/keep-handoffs /config/model-retirement/dismiss /config/context-window /config/api-keys/active /config/api-keys/model /config/openrouter/sync /config/openrouter/qualify /config/update /config/update/apply /cloud/pairing-code /cloud/sign-out-all /sharedbrain/+/admin-token/rotate /cloud/forget-token',
  'its page reads Home’s number itself, or the number is Health’s own': '/needs/snooze /health/ai-settings /health/+/fix /health/+/ai-suggest /health/+/semantic-dupes/forget /health/+/semantic-dupes/scan /health/+/semantic-dupes/compare-all/start /health/+/semantic-dupes/compare-all/pause /health/+/semantic-dupes/compare-all/resume /health/+/semantic-dupes/compare-all/stop /health/+/semantic-dupes/family /health/+/semantic-dupes/preview /health/+/broken-links/plan /health/+/broken-links/apply /health/+/orphans/plan /health/+/orphans/apply /health/+/index/plan /health/+/index/apply /health/+/fix-all-safe /health/+/semantic-dupes/merge-batch /health/+/fix-all /health/+/changes/+/undo /health/+/dismiss /health/+/undismiss',
  'answers as it goes: the write gate tells its end (app.js beginDomainWrite)': '/ingest /ingest-queue /ingest-queue/+/start /ingest-queue/+/pause /ingest-queue/+/cancel /ingest-queue/+ /sharedbrain/+/push /sharedbrain/+/pull /sharedbrain/+/synthesize /sharedbrain/+/revoke',
  'a page of its own domain or project, in no count': '/compile/conversation /chat/+ /chat/+/plan /chat/+/+/views /chat/+/+ /published-dates/fix /raw-names/fix /source-texts/keep /trash/+/+ /memory/+/+/knowledge/domains /memory/+/+/reading/budget /memory/+/+/tasks/github /memory/+/+/foundations/+ /memory/+/+/foundations/init /memory/+/+/foundations/add-local /memory/+/+/foundations/add-remote /memory/+/+/foundations/refresh /memory/+/+/foundations/source',
};
const silent = Object.values(SILENT).join(' ').split(/\s+/).map((p) => ({ p, re: new RegExp('^/api' + p.replaceAll('+', '[^/]+') + '$'), hit: false }));
const server = readFileSync(path.join(REPO, 'src/server.js'), 'utf8');
const mounts = {};   // router name → its prefixes
for (const m of server.matchAll(/app\.use\('(\/api\/[^']+)',\s*(\w+Router)\)/g)) (mounts[m[1]] ||= []).push(m[2]);
const fileOf = {};
for (const m of server.matchAll(/import (\w+Router)(?:,\s*\{[^}]*\})?\s+from '\.\/routes\/([\w-]+\.js)'/g)) fileOf[m[1]] = m[2];
for (const m of server.matchAll(/const (\w+Router) = later\(\(\) => import\('\.\/routes\/([\w-]+\.js)'\)\)/g)) fileOf[m[1]] = m[2];   // loaded at its first request
for (const m of server.matchAll(/import (?:\w+,\s*)?\{([^}]*)\}\s+from '\.\/routes\/([\w-]+\.js)'/g)) for (const n of m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop())) if (/Router$/.test(n)) fileOf[n] ||= m[2];
const routes = [];
for (const [prefix, names] of Object.entries(mounts)) for (const n of names) {
  const src = readFileSync(path.join(REPO, 'src/routes', fileOf[n] || 'missing-' + n), 'utf8');
  for (const m of src.matchAll(/^\s*(?:router|\w+Router)\.(post|put|patch|delete)\(\s*'([^']+)'/gm)) routes.push([m[1].toUpperCase(), prefix + (m[2] === '/' ? '' : m[2]).replace(/:\w+/g, 'x1'), fileOf[n]]);
  for (const m of src.matchAll(/^teamPress\('([^']+)'/gm)) routes.push(['POST', prefix + '/x1/x1/' + m[1], fileOf[n]]);
}
// /api/computers and /api/presence share a file: a route there answers under the prefix that serves it.
const writing = routes.filter(([, p]) => p !== '/api/presence/this');
ok(writing.length > 150, 'the walk found the server’s routes', writing.length);
const unknown = []; const both = []; let counted = 0;
for (const [m, p] of writing) {
  const tells = C.changesSomething(m, p);
  const s = silent.filter((x) => x.re.test(p)); for (const x of s) x.hit = true;
  if (tells) counted++;
  // A name's own address ("/github-access/+") also fits a word such as "check": the exact line decides.
  if (!tells && !s.length) unknown.push(m + ' ' + p); if (tells && s.length) both.push(m + ' ' + p);
}
ok(!unknown.length, 'every one tells the app or says here why not', unknown);
ok(!both.length, 'none is in both lists', both);
ok(counted >= 50, 'the ones that tell are the many first steps', counted);
ok(!silent.some((x) => !x.hit), 'no line here is about a route that is gone', silent.filter((x) => !x.hit).map((x) => x.p));
const shapes = [['POST', '/api/config/api-keys'], ['POST', '/api/config/api-keys/disconnect'], ['POST', '/api/config/pick-folder'], ['POST', '/api/config/domains-path'], ['POST', '/api/domains'], ['PUT', '/api/domains/plan'], ['DELETE', '/api/domains/check'],
  ['POST', '/api/setup/connect/apply'], ['POST', '/api/setup/connect/remove'], ['POST', '/api/setup/connect/undo'], ['PUT', '/api/setup/projects/a/b/repo'], ['POST', '/api/setup/connect/instructions/apply'], ['POST', '/api/sync/setup'], ['PUT', '/api/github-access/backup'], ['PUT', '/api/computers/this']];
ok(shapes.every(([m, p]) => C.changesSomething(m, p)), 'every first step tells, also for a domain called "plan"', shapes.filter(([m, p]) => !C.changesSomething(m, p)));
ok(!C.changesSomething('GET', '/api/domains') && !C.changesSomething('POST', '/api/chat/plan') && !C.changesSomething('POST', '/api/github-access/check') && !C.changesSomething(null, null), 'a read, a question and a look do not');

section('§2 the event');
let answer = { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }) };
const win = { fetch: async () => answer };
C.watchChanges(win); const once = win.fetch; C.watchChanges(win);
ok(win.fetch === once, 'installed once');
let told = 0; doc.addEventListener(C.CHANGED, () => { told++; });
const after = async (fn) => { told = 0; await fn(); await delay(C.TELL_MS + 40); return told; };
const post = (p, m = 'POST') => win.fetch(p, { method: m });
ok(await after(async () => { const r = await post('/api/config/api-keys'); ok(r === answer, 'the answer is handed on untouched'); }) === 1, 'a saved API key is told once', told);
ok(await after(async () => { await Promise.all([post('/api/domains'), post('/api/domains/x', 'PUT'), post('/api/setup/tools', 'PUT')]); }) === 1, 'three answers in one moment are one event', told);
ok(await after(() => win.fetch({ url: 'http://localhost:3000/api/domains', method: 'POST' })) === 1, 'a Request object counts too', told);
ok(await after(() => win.fetch('/api/domains')) === 0 && await after(() => post('/api/setup/connect/plan')) === 0, 'a read or a preview is not told', told);
ok(await after(async () => { await post('/api/setup/connect/apply'); doc.dispatchEvent(new CustomEvent('curator:setup-changed')); }) === 0, 'Setup said it itself: not told twice', told);
answer = { ok: false, status: 409, headers: new Headers() };
ok(await after(() => post('/api/config/api-keys')) === 0, 'a refusal changed nothing', told);
answer = { ok: true, status: 200, headers: new Headers({ 'content-type': 'text/event-stream' }) };
ok(await after(() => post('/api/sync/sync')) === 0, 'a stream has changed nothing when it begins', told);
win.fetch = async () => { throw new TypeError('Failed to fetch'); }; C.watchChanges(win);
ok(await after(async () => { let e = null; try { await post('/api/domains'); } catch (x) { e = x; } ok(e instanceof TypeError, 'a failed request still fails for its caller'); }) === 0, 'and is not told', told);

section('§3 Setup reads again on it, open or closed');
{
  const calls = [];
  globalThis.fetch = async (u) => { calls.push(String(u)); return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true, sections: [] }) }; };
  const SU = await import('../src/public/next/views/setup/wire.js');
  await SU.initSetup(); SU.closeSetup(); await delay(60); calls.length = 0;
  doc.dispatchEvent(new CustomEvent(C.CHANGED)); await delay(60);
  ok(!SU.isSetupOpen() && calls.filter((u) => /\/overview/.test(u)).length === 1, 'closed: one reading of the overview, at once', calls);
  await delay(200);
  ok(calls.length === 1, 'and nothing after it at rest', calls);
}

section('§4 a kept answer never outlives a write');
{
  const { keptAnswer, noteWrite } = await import('../src/brain/git-limit.js');
  const k = keptAnswer(1000); let n = 0; const read = async () => ({ n: ++n });
  await k.get(read, 0); await k.get(read, 500);
  ok(n === 1, 'kept while nothing is written', n);
  noteWrite(); await k.get(read, 501); ok(n === 2, 'read again after a write', n);
  await k.get(read, 1502); ok(n === 3, 'and when its time is over', n);
  await k.get(async () => { noteWrite(); return read(); }, 3000);
  ok(k.peek(3001) === null, 'a write while it was being read: not kept as new');
}
console.log(`\n${fail ? '✗' : '✓'} ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
