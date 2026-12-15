#!/usr/bin/env node
/**
 * test-browser-cache.js — OFFLINE (v4.19.0). Nothing of the person's text in a browser's disk cache.
 *
 * THE FINDING: 842 MB in 23,174 files in the desktop app's `Cache` folder — the app's own files once
 * per launch (every launch has a new port, and the cache is keyed by address) and the replies of
 * /api/wiki and /api/memory, outside the knowledge folder. desktop/lib/browser-cache.js has the argument.
 *
 *   §1 THE REAL SERVER: every /api reply — good, refused, unknown, malformed, an event stream, the
 *      map's with its ETag — carries `no-store`; a static file does NOT, and still revalidates
 *      (max-age=0 + ETag → 304, and a changed file → 200), which is what a browser tab on port 3333
 *      needs after an update. Cross-check: no route names `no-cache` (it stores, then asks).
 *   §2 the old folder: only Chromium's names inside `Cache` are removed, in batches with pauses;
 *      cookies, local storage and everything beside it are untouched; a link is never followed; a run
 *      that stopped part-way is finished by the next.
 *   §3 the shell: the switch is set before `ready`, the clean-up is late, quiet and never throws.
 *
 * NOT PROVEN HERE: that Electron obeys the switch. That needs the packaged app (the gate window).
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as RW from './test-helpers/real-world.mjs';
import * as BC from '../desktop/lib/browser-cache.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : ' :: ' + JSON.stringify(d).slice(0, 600))); } };
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-cache-'));
let server = null;

try {
  console.log('\n§1 what the server tells a browser to keep');
  const w = { base, home: path.join(base, 'home'), domains: path.join(base, 'domains'), userData: path.join(base, 'ud') };
  for (const d of [w.home, w.domains, w.userData]) fs.mkdirSync(d, { recursive: true });
  const dom = path.join(w.domains, 'garden');
  fs.mkdirSync(path.join(dom, 'wiki', 'concepts'), { recursive: true });
  fs.writeFileSync(path.join(dom, 'CLAUDE.md'), '# garden\n');
  fs.writeFileSync(path.join(dom, 'wiki', 'index.md'), '# Index\n');
  fs.writeFileSync(path.join(dom, 'wiki', 'concepts', 'soil.md'), '# Soil\n\nPrivate words.\n');
  server = await RW.startRealServer({ ...w, env: RW.serverEnv(w) });
  const get = (u, o = {}) => fetch(server.origin + u, { ...o, headers: { Origin: server.origin, 'Sec-Fetch-Site': 'same-origin', ...(o.headers || {}) } });
  const cc = (r) => r.headers.get('cache-control');
  for (const [u, o, want] of [
    ['/api/version'], ['/api/config'], ['/api/domains'], ['/api/memory'], ['/api/wiki/garden'], ['/api/presence'],
    ['/api/constellation/garden/facts', {}, 200],
    ['/api/nothing-here', {}, 404], ['/api/constellation/nowhere/layout', {}, 404],
    ['/api/chat/garden', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' }, 400],
  ]) {
    const r = await get(u, o || {});
    const text = await r.text();
    ok(cc(r) === 'no-store' && (want === undefined || r.status === want), `${(o && o.method) || 'GET'} ${u} → ${r.status}, no-store`, [r.status, cc(r), text.slice(0, 120)]);
  }
  const facts = await get('/api/constellation/garden/facts');
  const tag = facts.headers.get('etag');
  const same = await get('/api/constellation/garden/facts', { headers: { 'If-None-Match': tag } });
  ok(!!tag && same.status === 304, 'the map keeps its ETag: the page asks with it and gets 304 (no browser cache needed)', [tag, same.status]);

  const js = await get('/next/app.js');
  ok(js.status === 200 && /max-age=0/.test(cc(js) || '') && !/no-store/.test(cc(js)) && !!js.headers.get('etag'), 'a static file: kept, but asked about every time (max-age=0, ETag)', [cc(js), js.headers.get('etag')]);
  // http, not fetch: fetch adds its own `Cache-Control: no-cache` to a conditional request, which a browser does not.
  const conditional = (etag) => new Promise((res, rej) => http.get(server.origin + '/next/app.js', { headers: { 'If-None-Match': etag } }, (r) => { r.resume(); res({ status: r.statusCode }); }).on('error', rej));
  const again = await conditional(js.headers.get('etag'));
  const other = await conditional('W/"an-older-version"');
  ok(again.status === 304 && other.status === 200, 'unchanged → 304; after an update (another ETag) → the new file', [again.status, other.status]);

  // A dumb cross-check, over every route: no-cache means "store it, ask before using it".
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const loose = walk(path.join(ROOT, 'src', 'routes')).filter((f) => /Cache-Control['"]\s*,\s*['"](?!no-store)/i.test(fs.readFileSync(f, 'utf8')));
  ok(loose.length === 0, 'no route replaces it with a weaker word', loose);
  const streams = walk(path.join(ROOT, 'src', 'routes')).filter((f) => /text\/event-stream/.test(fs.readFileSync(f, 'utf8')));
  ok(streams.length >= 5, `CONTROL: that sweep reads the ${streams.length} files with event streams`);

  console.log('\n§2 the old folder');
  const make = (name) => {
    const ud = path.join(base, name);
    for (const d of ['Cache/Cache_Data/index-dir', 'Cache/No_Vary_Search', 'Local Storage/leveldb', 'Code Cache/js', 'Network']) fs.mkdirSync(path.join(ud, d), { recursive: true });
    for (let i = 0; i < 250; i++) fs.writeFileSync(path.join(ud, 'Cache', 'Cache_Data', `${i}_0`), 'x');
    fs.writeFileSync(path.join(ud, 'Cache', 'Cache_Data', 'index-dir', 'the-real-index'), 'x');
    fs.writeFileSync(path.join(ud, 'Cache', 'No_Vary_Search', 'snapshot.baf'), 'x');
    for (const f of ['Cookies', 'Local Storage/leveldb/000003.log', 'Code Cache/js/a_0', 'Network/Cookies', '.curator-config.json', 'window-state.json']) fs.writeFileSync(path.join(ud, f), 'keep me');
    return ud;
  };
  const tree = (d) => walk(d).map((p) => path.relative(d, p)).sort();
  {
    const ud = make('a');
    const beside = tree(ud).filter((p) => !p.startsWith('Cache' + path.sep));
    let sleeps = 0;
    const r = await BC.removeOldHttpCache(ud, { batch: 100, sleep: async () => { sleeps++; } });
    ok(r.found && r.done && r.removed === 251 && !fs.existsSync(path.join(ud, 'Cache')), 'the cache folder is gone', r);
    ok(JSON.stringify(tree(ud)) === JSON.stringify(beside) && beside.length === 6, 'cookies, local storage, settings and the rest are untouched', tree(ud));
    ok(sleeps === 2, 'it pauses after every 100 files', sleeps);
    const twice = await BC.removeOldHttpCache(ud);
    ok(twice.found === false && twice.removed === 0, 'the next launch finds nothing to do');
  }
  {
    const ud = make('b');
    let n = 0;
    const stop = BC.removeOldHttpCache(ud, { batch: 50, sleep: () => { n++; return n === 2 ? new Promise(() => {}) : Promise.resolve(); } });
    await Promise.race([stop, new Promise((r) => setTimeout(r, 300))]);
    const left = fs.readdirSync(path.join(ud, 'Cache', 'Cache_Data')).length;
    ok(left > 0 && left < 251, `CONTROL: a run cut short leaves part of it (${left})`);
    ok((await BC.removeOldHttpCache(ud)).done && !fs.existsSync(path.join(ud, 'Cache')), 'the next launch finishes it');
  }
  {
    const ud = make('c');
    fs.mkdirSync(path.join(ud, 'Cache', 'My notes'));
    fs.writeFileSync(path.join(ud, 'Cache', 'My notes', 'a.md'), 'mine');
    await BC.removeOldHttpCache(ud);
    ok(tree(path.join(ud, 'Cache')).join() === path.join('My notes', 'a.md'), 'anything in there that is not Chromium\'s stays', tree(path.join(ud, 'Cache')));
  }
  if (process.platform !== 'win32') {
    const ud = path.join(base, 'd'); const mine = path.join(base, 'mine');
    fs.mkdirSync(ud); fs.mkdirSync(path.join(mine, 'Cache_Data'), { recursive: true });
    fs.writeFileSync(path.join(mine, 'Cache_Data', 'a.md'), 'mine');
    fs.symlinkSync(mine, path.join(ud, 'Cache'));
    ok((await BC.removeOldHttpCache(ud)).found === false && fs.existsSync(path.join(mine, 'Cache_Data', 'a.md')), 'a link in place of the folder is never followed');
    const ud2 = path.join(base, 'e'); fs.mkdirSync(path.join(ud2, 'Cache'), { recursive: true });
    fs.symlinkSync(path.join(mine, 'Cache_Data'), path.join(ud2, 'Cache', 'Cache_Data'));
    await BC.removeOldHttpCache(ud2);
    ok(fs.existsSync(path.join(mine, 'Cache_Data', 'a.md')), 'nor a link inside it');
  }
  ok((await BC.removeOldHttpCache('')).found === false && (await BC.removeOldHttpCache('relative')).found === false, 'no folder, or a relative one: nothing');

  console.log('\n§3 the shell');
  {
    const said = [];
    BC.disableHttpCache({ commandLine: { appendSwitch: (...a) => said.push(a) } });
    ok(JSON.stringify(said) === '[["disable-http-cache"]]', 'the one switch, without a value', said);
    const order = []; let fire = null; let unref = false; const logs = [];
    const cancel = BC.scheduleCacheCleanup({
      userDataDir: '/x', log: (l) => logs.push(l), remove: async (d) => { order.push('files ' + d); return { found: true, removed: 7, done: true }; },
      session: { clearCodeCaches: async (o) => { order.push('code ' + JSON.stringify(o)); throw new Error('no'); } },
      setTimer: (fn, ms) => { fire = fn; order.push('in ' + ms); return { unref: () => { unref = true; } }; }, clearTimer: () => order.push('cancelled'),
    });
    ok(order.join() === 'in 30000' && unref, 'nothing at start: a timer 30 s later, which never keeps the app alive', order);
    await fire(); cancel();
    ok(order.join() === 'in 30000,files /x,code {},cancelled' && logs.length === 1 && /removed 7 files/.test(logs[0]) && !logs[0].includes('/x'), 'then the files, then the compiled scripts; a failure is silent; one log line, no path', [order, logs]);
    const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '');
    const iSwitch = main.indexOf('disableHttpCache(app)'); const iReady = main.indexOf('app.whenReady()');
    ok(iSwitch > 0 && iSwitch < iReady && /v8CacheOptions: MAIN_WINDOW_V8_CACHE/.test(main) && /scheduleCacheCleanup\(\{/.test(main.slice(main.indexOf('createWindow();'))), 'main.js: the switch before ready, the window without a script cache, the clean-up after the window');
  }
} finally {
  if (server) await server.stop();
  fs.rmSync(base, { recursive: true, force: true, maxRetries: 3 });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
