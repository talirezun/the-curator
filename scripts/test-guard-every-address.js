#!/usr/bin/env node
/**
 * test-guard-every-address.js — OFFLINE. Every address of the app that changes something, asked the way a foreign web page can ask.
 *
 * The app listens on this computer only, but every web page the person has open can send requests there. Two guards in
 * server.js stop that (Host, Origin). This suite asks EVERY changing route, and finds them by walking the real app
 * (fixtures/walk-routes.mjs), so a new route is covered without anybody thinking of it.
 *
 *   §1 the walk is complete, and each address really leads to its route (asked by the app's own page).
 *   §2 what a foreign page can send today is refused with 403, before the route's own code, and nothing is written.
 *   §3 a request that has no Origin and does not say where it comes from, only a foreign Referer. No browser of today sends
 *      a changing request like that; the app-wide guard lets it through on purpose (curl, scripts). Which routes refuse it by
 *      their own gate is pinned in fixtures/open-without-origin.json. The list only gets shorter: a NEW route has to refuse.
 *   §4 the proof: with the guard taken off one route, and a new route in front of it, exactly these two are named.
 *
 * No route's own code runs, no network, temp folders only.
 * Run: node scripts/test-guard-every-address.js
 */
import http from 'node:http';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as RW from './test-helpers/real-world.mjs';

let passed = 0; let failed = 0;
const ok = (c, m) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}`); } };
const few = (l) => l.slice(0, 6).join(', ') + (l.length > 6 ? ` and ${l.length - 6} more` : '');
const FX = path.join(RW.REPO, 'scripts', 'fixtures');
const OPEN_FILE = path.join(FX, 'open-without-origin.json');

const BODIES = {
  json: ['application/json', '{"confirm":true}'],
  form: ['application/x-www-form-urlencoded', 'confirm=true'],
  text: ['text/plain', '{"confirm":true}'],
  parts: ['multipart/form-data; boundary=x', '--x\r\nContent-Disposition: form-data; name="file"; filename="a.txt"\r\nContent-Type: text/plain\r\n\r\nhello\r\n--x--\r\n'],
};
const EVIL = 'https://pages.example';
/** What a page can make a browser send. `p`: the app's port, `q`: another one. */
const refused = (p, q) => [
  ['a foreign Origin, JSON', { origin: EVIL, 'sec-fetch-site': 'cross-site' }, 'json'],
  ['a foreign Origin, a form', { origin: EVIL, 'sec-fetch-site': 'cross-site' }, 'form'],
  ['a foreign Origin, text/plain', { origin: EVIL, 'sec-fetch-site': 'cross-site' }, 'text'],
  ['a foreign Origin, a file', { origin: EVIL, 'sec-fetch-site': 'cross-site' }, 'parts'],
  ['a foreign Origin, no body', { origin: EVIL }, null],
  ['Origin null (a sandboxed frame, a file)', { origin: 'null', 'sec-fetch-site': 'cross-site' }, 'form'],
  ['a foreign Origin with our Referer', { origin: EVIL, referer: `http://localhost:${p}/` }, 'text'],
  ['another port of localhost', { origin: `http://localhost:${q}`, 'sec-fetch-site': 'same-site' }, 'form'],
  ['another port of 127.0.0.1, asked as localhost', { origin: `http://127.0.0.1:${q}`, 'sec-fetch-site': 'cross-site' }, 'text'],
  ['our address as https', { origin: `https://localhost:${p}` }, 'json'],
  ['a name that begins like ours', { origin: `http://localhost:${p}.pages.example` }, 'json'],
  ['localhost without our port', { origin: 'http://localhost' }, 'json'],
  ['rebinding: a foreign Host with its own Origin', { host: `pages.example:${p}`, origin: `http://pages.example:${p}`, 'sec-fetch-site': 'same-origin' }, 'json'],
  ['rebinding, no Origin', { host: `pages.example:${p}`, 'sec-fetch-site': 'same-origin' }, 'json'],
  ['rebinding with our Origin', { host: `pages.example:${p}`, origin: `http://localhost:${p}` }, 'json'],
  ['a Host that begins like ours', { host: `localhost.pages.example:${p}` }, 'form'],
  ['our Host with another port', { host: `127.0.0.1:${q}` }, 'form'],
  ['no Origin, Sec-Fetch-Site: cross-site', { 'sec-fetch-site': 'cross-site' }, 'form'],
  ['no Origin, Sec-Fetch-Site: same-site (another port)', { 'sec-fetch-site': 'same-site' }, 'text'],
  ['our Origin, but Sec-Fetch-Site: cross-site', { origin: `http://localhost:${p}`, 'sec-fetch-site': 'cross-site' }, 'json'],
  ['a page at 127.0.0.1 asking localhost', { origin: `http://127.0.0.1:${p}`, 'sec-fetch-site': 'cross-site' }, 'json'],
  ['a page at localhost asking 127.0.0.1', { host: `127.0.0.1:${p}`, origin: `http://localhost:${p}`, 'sec-fetch-site': 'cross-site' }, 'json'],
];
const withoutOrigin = () => [
  ['referer', 'only a foreign Referer', { referer: `${EVIL}/page` }, 'form'],
];

const named = (h) => (h ? decodeURIComponent(h) : null);
const agent = new http.Agent({ keepAlive: true, maxSockets: 8 });
function ask(port, method, url, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const h = { host: `localhost:${port}`, ...headers };
    if (body) { h['content-type'] = BODIES[body][0]; h['content-length'] = Buffer.byteLength(BODIES[body][1]); }
    const r = http.request({ host: '127.0.0.1', port, method, path: url, headers: h, agent }, (res) => {
      res.resume(); res.on('end', () => resolve({ status: res.statusCode, reached: named(res.headers['x-reached']), entered: named(res.headers['x-entered']), cors: res.headers['access-control-allow-origin'] || null }));
    });
    r.on('error', reject); r.end(body ? BODIES[body][1] : undefined);
  });
}
async function each(list, f) { let i = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (i < list.length) await f(list[i++]); })); }
/** Every file of the test world by its bytes (a log line counts too). */
function everything(dir, out = new Map()) {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n); const st = lstatSync(p);
    if (st.isDirectory()) { out.set(p + '/', 'd'); everything(p, out); } else out.set(p, st.isSymbolicLink() ? readlinkSync(p) : createHash('sha256').update(readFileSync(p)).digest('hex'));
  }
  return out;
}
const changedFiles = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));

async function start(extraEnv) {
  const base = RW.tempBase('guard'); const dir = (n) => { const d = path.join(base, n); mkdirSync(d, { recursive: true }); return d; };
  const world = { base, env: { HOME: dir('home'), USERPROFILE: dir('home'), CURATOR_TEST_USER_DATA_DIR: dir('data'), CURATOR_TEST_DOMAINS_DIR: dir('domains'), CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1',
    CURATOR_TEST_LOG_FALLBACK_DIR: dir('logs'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } };
  dir('domains/demo/wiki'); writeFileSync(path.join(base, 'domains/demo/CLAUDE.md'), '# Demo\n'); writeFileSync(path.join(base, 'domains/demo/wiki/index.md'), '# Index\n');
  writeFileSync(path.join(base, 'data', '.curator-config.json'), '{"sharedBrainEnabled":true}\n', { mode: 0o600 });   // off, its routes answer 404 before anything else
  let server = null;
  const stop = async () => { try { if (server) await server.stop(); } finally { RW.removeBase(base); } };
  try {
    server = await RW.startRealServer(world, { ipc: true, extraEnv: { NODE_OPTIONS: `--import ${pathToFileURL(path.join(FX, 'walk-routes.mjs')).href}`, ...extraEnv } });
    const child = server.child;
    const walk = () => new Promise((resolve, reject) => {
      const gone = () => { child.off('message', got); reject(new Error('the server ended during the walk:\n' + server.log().slice(-2000))); };
      const got = (m) => { child.off('exit', gone); resolve(m); };
      if (child.exitCode !== null || child.signalCode !== null || !child.connected) return gone();
      child.once('exit', gone); child.once('message', got);
      child.send({ walk: 1 }, (err) => { if (err) { child.off('exit', gone); gone(); } });
    });
    // What the server loads at its first request: one harmless GET to every place that is no router yet.
    for (const p of (await walk()).places) await ask(server.port, 'GET', `${p}/load`);
    const w = await walk();
    const routes = w.walked.map((r) => ({ ...r, key: `${r.method} ${r.path}`, url: r.path.replace(/:[A-Za-z]\w*(\([^)]*\))?\??/g, 'x1') }));
    return { base, server, port: server.port, routes, unmounted: w.unmounted, stop };
  } catch (err) { await stop(); throw err; }
}

/** Send every address every shape. → { bad: 'route ← shape (answer)' } of those that were not refused before the route's own code. */
async function foreign(s) {
  const bad = []; const jobs = s.routes.flatMap((r) => refused(s.port, s.port === 3999 ? 3998 : 3999).map((x) => [r, x]));
  await each(jobs, async ([r, [name, headers, body]]) => {
    const a = await ask(s.port, r.method, r.url, headers, body);
    if (a.status !== 403 || a.entered) bad.push(`${r.key} ← ${name} (${a.status}${a.entered ? ', in the route' : ''})`);
  });
  return { bad: bad.sort(), sent: jobs.length };
}

let s = null; let hole = null;
try {
  console.log('\n§1 the walk');
  s = await start({});
  const own = { origin: `http://localhost:${s.port}`, 'sec-fetch-site': 'same-origin' };
  ok(s.routes.length > 100 && s.unmounted === 0, `${s.routes.length} changing addresses found, every one with its place`);
  ok(new Set(s.routes.map((r) => r.key)).size === s.routes.length, 'none twice');
  // A dumb cross-check: every address written out in the source was found. (A few are made in a loop, from a name.)
  const text = [path.join(RW.REPO, 'src/server.js'), ...readdirSync(path.join(RW.REPO, 'src/routes')).filter((f) => f.endsWith('.js')).map((f) => path.join(RW.REPO, 'src/routes', f))]
    .map((f) => readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(?:\*|\/\/)/.test(l)).join('\n')).join('\n');
  const said = [...text.matchAll(/\b(?:app|\w*[rR]outer)\.(post|put|patch|delete)\(\s*'([^']+)'/g)].map((m) => [m[1].toUpperCase(), m[2]]);
  const unseen = said.filter(([m, p]) => p !== '/' && !s.routes.some((r) => r.method === m && r.path.endsWith(p))).map((x) => x.join(' '));
  // '/' ends no path: such a route stands at its router's own place, /api/<name>, and is counted there.
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const written = said.filter(([w, p]) => w === m && p === '/').length;
    const found = s.routes.filter((r) => r.method === m && /^\/api\/[a-z-]+$/.test(r.path) && !said.some(([w, p]) => w === m && p === r.path)).length;
    if (found < written) unseen.push(`${m} / (written ${written} times, found ${found})`);
  }
  ok(said.length > 100 && !unseen.length, `the ${said.length} written out in the source are among them${unseen.length ? `: not ${few(unseen)}` : ''}`);
  const lost = [];
  await each(s.routes, async (r) => { const a = await ask(s.port, r.method, r.url, own, 'json'); if (a.entered !== r.key || a.status === 403) lost.push(`${r.key} (${a.status}, ${a.entered})`); });
  ok(!lost.length, `the app's own page reaches each of them${lost.length ? `: not ${few(lost)}` : ''}`);

  console.log('\n§2 what a foreign page can send');
  const before = everything(s.base);
  const f = await foreign(s);
  ok(!f.bad.length, `${f.sent} requests, each refused with 403 before the route's own code${f.bad.length ? `: NOT ${few(f.bad)}` : ''}`);
  const allowed = [];
  await each(s.routes, async (r) => { const a = await ask(s.port, 'OPTIONS', r.url, { origin: EVIL, 'access-control-request-method': r.method, 'access-control-request-headers': 'content-type' }); if (a.cors) allowed.push(r.key); });
  ok(!allowed.length, `asked beforehand (OPTIONS), no address gives a foreign page leave${allowed.length ? `: ${few(allowed)}` : ''}`);
  const wrote = changedFiles(before, everything(s.base));
  ok(!wrote.length, `and nothing was written${wrote.length ? `: ${few(wrote)}` : ''}`);

  console.log('\n§3 without an Origin');
  const open = {};
  for (const [id, , headers, body] of withoutOrigin()) await each(s.routes, async (r) => {
    const a = await ask(s.port, r.method, r.url, headers, body);
    if (a.status !== 403 || a.reached) (open[r.key] ||= []).push(id);
  });
  const now = Object.fromEntries(Object.keys(open).sort().map((k) => [k, open[k].sort()]));
  if (process.argv.includes('--write-open')) writeFileSync(OPEN_FILE, JSON.stringify(now, null, 1) + '\n');
  const known = JSON.parse(readFileSync(OPEN_FILE, 'utf8'));
  const more = Object.keys(now).filter((k) => now[k].some((x) => !(known[k] || []).includes(x)));
  const less = Object.keys(known).filter((k) => known[k].some((x) => !(now[k] || []).includes(x)));
  ok(!more.length, `no address beyond the known ${Object.keys(known).length} lets such a request through${more.length ? `: ${few(more)}. A new route needs its own gate (routes/setup-connect.js \`gate\`)` : ''}`);
  ok(!less.length, `and the known list is not longer than the truth${less.length ? `: take out ${few(less)}` : ''}`);
  await s.stop(); s = null;

  console.log('\n§4 the proof');
  hole = await start({ CURATOR_TEST_HOLE: '1' });
  const seen = new Set((await foreign(hole)).bad.map((l) => l.split(' ← ')[0]));
  ok(seen.has('POST /api/restart'), '★ the guard taken off one route: it is named');
  ok(seen.has('DELETE /api/brand-new/thing/:id'), '★ a new route in front of the guard: found by itself and named');
  ok(seen.size === 2, `and nothing else is${seen.size === 2 ? '' : `: ${few([...seen])}`}`);
} catch (err) { failed++; console.error(err); } finally {
  if (s) await s.stop(); if (hole) await hole.stop(); agent.destroy();
}
console.log(`\ntest-guard-every-address: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
