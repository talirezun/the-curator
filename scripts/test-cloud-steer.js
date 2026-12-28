#!/usr/bin/env node
/**
 * test-cloud-steer.js: how the person steers what Claude and ChatGPT may record: the switch, the number that waits, Remove.
 *
 *   §1  the number that waits: asked rarely, kept ten minutes, never guessed
 *   §2  the switch: on the server first, then noted here
 *   §3  Remove: recording off, nothing waits, then delete, in this order and never otherwise
 *   §4  the routes
 *
 * The app's real files over a stand-in for Cloudflare and for the person's server, which answers as worker/admin-saves.js
 * does. Offline, invented data.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 400)); done(); });
console.error = console.warn = () => {};
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-steer-'))); const D = path.join(T, 'domains');
for (const d of ['domains', 'user', 'logs']) mkdirSync(path.join(T, d));
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(T, 'user'), CURATOR_TEST_DOMAINS_DIR: D, CURATOR_TEST_LOG_FALLBACK_DIR: path.join(T, 'logs'), CURATOR_NO_OPEN: '1' });
(await import('../src/brain/config.js')).__setDomainsDirOverride(D);
const P = await import('../src/brain/paths.js'); const CC = await import('../src/brain/cloud-config.js'); const CD = await import('../src/brain/cloud-deploy.js');
if (typeof CD.savesState !== 'function' || typeof CD.setRecording !== 'function') { ok(false, 'cloud-deploy.js exports savesState and setRecording'); done(); }
const { installId } = await import('../src/brain/working-state.js');

const WORKER = 'curator-abc123', ACCOUNT = 'a'.repeat(32), CF = ['cfT', 'oken', 'Q'.repeat(12), 'w9', 'Z'.repeat(22)].join(''), KEY = 'k'.repeat(43), OTHER = 'beef01';
const J = (status, body) => ({ status, headers: new Headers(), json: async () => body });
let sv, cfThere, calls;   // the server's store, is it on Cloudflare, what was asked in order
async function fetchImpl(url, init = {}) {
  const u = new URL(url), method = init.method || 'GET', body = typeof init.body === 'string' ? JSON.parse(init.body) : null;
  if (u.host === 'api.cloudflare.com') {
    const p = u.pathname.replace('/client/v4', ''); const yes = (result) => J(200, { success: true, errors: [], result }), no = (st, code) => J(st, { success: false, errors: [{ code }], result: null });
    if (p === '/user/tokens/verify') return yes({ status: 'active' });
    if (p === '/accounts') return yes([{ id: ACCOUNT, name: 'Mine' }]);
    if (p.endsWith('/workers/subdomain')) return yes({ subdomain: 'ana' });
    if (p.includes(`/workers/scripts/${WORKER}`)) { calls.push(`${method} script`); if (sv.hold?.[`${method} script`]) await sv.hold[`${method} script`](); if (sv.cfSays) return no(...sv.cfSays); if (!cfThere) return no(404, 10007); if (method === 'DELETE') cfThere = false; return yes({}); }
    if (p.includes('/storage/kv/namespaces/')) { calls.push(`${method} kv`); return sv.kvFails ? no(500, 1) : yes(null); }
    return no(404, 7003);
  }
  if (!cfThere && sv.gone404) return J(404, null);
  if (!cfThere || sv.offline) throw new Error('no such host');
  const what = u.pathname.replace('/admin/saves/', ''); calls.push(`${what}${body && body.recording ? ` ${JSON.stringify(body.recording)}` : ''}`);
  if (sv.old) return J(404, {});
  if (init.headers.authorization !== `Bearer ${KEY}`) return J(401, {});
  if (sv.say) return sv.say(what);
  const all = () => ({ ok: true, server: sv.name || WORKER, heard: true, settled: 0, highest: 20, recording: { ...sv.recording } });
  if (what === 'recording') { if (sv.names === false && Object.values(body.recording).includes(true)) return J(200, { ...all(), ok: false, error: 'names-unknown' }); Object.assign(sv.recording, body.recording); return J(200, all()); }
  if (what === 'count') { const saves = typeof sv.saves === 'function' ? sv.saves() : sv.saves; const res = J(200, { ...all(), saves, bytes: 10 * saves, oldest: saves ? '2026-12-22T10:00:00.000Z' : null, newest: null, heldBy: sv.heldBy || null, limit_today: sv.limit || [] }); if (sv.hold?.count) await sv.hold.count(); return res; }
  return J(404, {});
}
const deps = { chatgptMaySave: true, fetchImpl, sleep: async () => {}, git: async () => ({ code: 0, stdout: '', stderr: '' }), backupRepo: async () => 'ana/backup', backupRunning: async () => false, bundle: Buffer.from('x'),
  backup: async () => ({}) };   // only for block A (Remove backs up by itself): here it brings nothing home
const base = { on: true, worker: WORKER, subdomain: 'ana', accountId: ACCOUNT, kvId: 'c'.repeat(32), domains: ['work'], deployedVersion: '6' };
function fresh({ key = KEY, settings = {}, ...o } = {}) {
  rmSync(P.cloudSettingsDir(D), { recursive: true, force: true }); CC.clearAdminSecret(); CC.clearRemoveLeft(); CC.keepSavesCount(null);
  sv = { recording: { claude: false, chatgpt: false }, saves: 0, ...o }; cfThere = true; calls = []; CD.__setCloudDeployForTest(deps);
  CC.writeCloudSettings({ ...base, ...settings });
  if (key) { mkdirSync(path.dirname(P.getCloudAdminSecretPath()), { recursive: true }); writeFileSync(P.getCloudAdminSecretPath(), JSON.stringify({ v: 1, worker: WORKER, secret: key }), { mode: 0o600 }); }
}
const noted = () => CC.readCloudSettings()?.recording;
const asked = (what) => calls.filter((c) => c.startsWith(what)).length;
const files = () => readdirSync(P.cloudSettingsDir(D)).map((f) => readFileSync(path.join(P.cloudSettingsDir(D), f), 'utf8')).join();

section('§1 the number that waits');
{
  fresh({ saves: 14, recording: { claude: true, chatgpt: false }, limit: ['chatgpt'], heldBy: OTHER });
  const a = await CD.savesState();
  ok(a.ok && a.waiting === 14 && a.recording.claude === true && a.limitToday.join() === 'chatgpt' && a.heldBy === OTHER && a.oldest === '2026-12-22T10:00:00.000Z' && Number.isFinite(Date.parse(a.askedAt)), 'how many, since when, which app may record, which one reached its day\'s limit, which other computer took them', a);
  ok(noted()?.claude === true, 'THE SERVER KNOWS BEST: an older app had dropped the switch from the settings; it is noted again', noted());
  sv.saves = 15; const b = await CD.savesState(); ok(b.waiting === 14 && b.askedAt === a.askedAt && asked('count') === 1, 'kept ten minutes: no second question');
  const c = await CD.savesState({ fresh: true }); ok(c.waiting === 15 && asked('count') === 2, 'asked anew when told to', c);
  CC.recordPublished({ asOf: '2026-12-22T11:00:00.000Z' }); sv.saves = 0; ok((await CD.savesState()).waiting === 0, 'after a list went to the server the kept number is forgotten: “14 saves wait” is not said when they are pages');
  fresh({ heldBy: installId(), saves: 3 }); ok((await CD.savesState()).heldBy === null, 'taken by this very computer: nobody is in the way');
  fresh({ heldBy: 'some other computer said this', saves: 3 }); ok((await CD.savesState()).heldBy === null, 'a sentence from the server is not taken for another computer holding the saves');
  fresh({}); const plain = files(); await CD.savesState(); ok(files() === plain && noted() === undefined, 'never switched on: nothing is written into the settings');
  fresh({ key: null }); const n = await CD.savesState(); ok(n.code === 'saves-no-key' && calls.length === 0, 'a computer without the key asks nothing and says so', n);
  fresh({ key: 'z'.repeat(43) }); ok((await CD.savesState()).code === 'saves-no-key', 'a key the server refuses is no key');
  fresh({ key: null, settings: { deployedVersion: CD.WORKER_CONTRACT.version, deployedAt: new Date().toISOString() } });
  const fk = CC.makeAdminSecret(WORKER, { fresh: true }); const swk = await CD.savesState();
  CC.settleAdminSecret({ worker: WORKER, secret: fk }); const nkk = await CD.savesState();
  ok(swk.code === 'switching' && nkk.code === 'saves-no-key', 'right after an Update, a fresh key the old server refuses says switching, not missing key', [swk, nkk]);
  fresh({ old: true }); ok((await CD.savesState()).code === 'saves-older', 'a server from before: Update first');
  const silent = []; for (const o of [{ offline: true }, { say: () => J(500, {}) }, { say: () => J(200, { ok: true }) }, { name: 'curator-ffffff', saves: 0 }, { saves: 'none' }, { saves: -1 }, { say: () => J(200, null) }]) { fresh(o); const r = await CD.savesState(); if (r.ok !== false || r.code !== 'saves-silent' || r.waiting !== null) silent.push([Object.keys(o), r]); }
  ok(!silent.length, 'NEVER A NUMBER THAT NOBODY SAID: offline, an error, half an answer, another server, no number: “nobody knows”, never 0', silent);
  fresh({ say: () => J(503, { ok: false, error: 'store-asleep' }) }); const s = await CD.savesState(); const t = new Date(s.wakesAt); ok(s.code === 'store-asleep' && t > new Date() && t - Date.now() <= 864e5 && t.getUTCHours() === 0 && t.getUTCMinutes() === 0, 'asleep: said, with the time it wakes (the next midnight UTC)', s);
  rmSync(P.cloudSettingsDir(D), { recursive: true, force: true }); ok((await CD.savesState()).code === 'not-set-up', 'not set up');
}

section('§2 the switch');
{
  fresh({ saves: 2 }); await CD.savesState(); calls = [];
  const on = await CD.setRecording({ claude: true }); ok(on.ok && on.recording.claude === true && on.recording.chatgpt === false && noted()?.claude === true && noted()?.chatgpt === false && calls.join() === 'recording {"claude":true}', 'one app: only that one is sent, and what the SERVER answered is noted', [on, calls, noted()]);
  sv.saves = 5; ok((await CD.savesState()).waiting === 5, 'the number is asked anew after it');
  const off = await CD.setRecording({ claude: false }); ok(off.ok && noted()?.claude === false, 'and off again');
  fresh({ names: false }); const un = await CD.setRecording({ claude: true }); ok(un.code === 'saves-names' && un.fix.includes('Back up now') && !noted()?.claude, 'the server does not know the brains from home yet: Back up now first; nothing is noted', un);
  const bad = []; for (const o of [{ offline: true }, { say: () => J(503, { error: 'store-asleep' }) }, { key: null }, { old: true }, { say: () => J(200, { ok: true, server: WORKER }) }, { say: () => J(200, { ok: true, server: WORKER, recording: {} }) }]) { fresh(o); const r = await CD.setRecording({ claude: true }); if (r.ok !== false || noted()?.claude) bad.push([Object.keys(o), r]); }
  ok(!bad.length, 'no answer, asleep, no key, an old server, half an answer: never called on, and never noted as on', bad);
  const atCount = Promise.withResolvers(), goCount = Promise.withResolvers();
  fresh({ hold: { count: () => (atCount.resolve(), goCount.promise) } });
  let q, sw, mid;
  try { q = CD.savesState(); await atCount.promise; sw = CD.setRecording({ claude: true }); await new Promise((r) => setImmediate(r)); mid = calls.length; } finally { goCount.resolve(); }
  await Promise.all([q, sw]);
  ok(mid === 1 && noted()?.claude === true, 'questions wait their turn: a late count never turns the switch back off', [mid, calls, noted()]);
  const atDel = Promise.withResolvers(), goDel = Promise.withResolvers();
  fresh({ hold: { 'DELETE script': () => (atDel.resolve(), goDel.promise) } });
  const rem = CD.remove({ cfToken: CF }); let before, after, busy;
  try { await atDel.promise; before = calls.length; busy = await CD.setRecording({ claude: true }); after = calls.length; } finally { goDel.resolve(); }
  const end = await rem;
  ok(busy.code === 'busy' && after === before && end.ok, 'while Remove deletes the server, flipping the switch says busy and asks nobody', [busy, calls.slice(before, after), end]);
}

section('§3 Remove');
const gone = () => !cfThere;
{
  fresh({ saves: 0, recording: { claude: true, chatgpt: true }, settings: { recording: { claude: true, chatgpt: true } } });
  const r = await CD.remove({ cfToken: CF }); const at = (c) => calls.findIndex((x) => x.startsWith(c));
  ok(r.ok && gone() && at('recording {"claude":false,"chatgpt":false}') === 0 && at('count') === 1 && at('DELETE script') > 1, 'recording off, then the count, then the deletion', calls);

  fresh({ saves: 14, recording: { claude: true, chatgpt: false }, heldBy: OTHER, settings: { recording: { claude: true, chatgpt: false } } });
  const w = await CD.remove({ cfToken: CF });
  ok(w.ok === false && w.code === 'saves-wait' && w.waiting === 14 && w.heldBy === OTHER && !gone() && !calls.some((c) => c.startsWith('DELETE')) && /Back up now/.test(w.fix), 'SAVES WAIT: nothing is deleted; how many, and what to press', [w, calls]);
  ok(sv.recording.claude === false && noted()?.claude === false && CC.readCloudSettings().on === true && !!CC.readAdminSecret(WORKER), 'recording is off now, here and there; the server and its key are still there');
  const l0 = await CD.remove({ cfToken: CF, lose: 13 }); ok(l0.code === 'saves-wait' && l0.waiting === 14 && !gone(), 'he said yes to losing 13, now 14 wait: asked again');
  const l1 = await CD.remove({ cfToken: CF, lose: 14 }); ok(l1.ok && gone(), 'his own second press, with the number he saw: removed', l1);
  fresh({ saves: 0, settings: {} }); sv.saves = () => (calls.some((c) => c.startsWith('recording')) ? 1 : 0); ok((await CD.remove({ cfToken: CF })).code === 'saves-wait' && !gone(), 'one that came in just before the switch went off is counted');

  const kept = []; for (const o of [{ offline: true }, { say: () => J(500, {}) }, { say: (x) => (x === 'count' ? J(500, {}) : J(200, { ok: true, server: WORKER, recording: { claude: false, chatgpt: false } })) }, { say: () => J(200, { ok: true, server: WORKER, recording: {} }) }]) { fresh(o); const x = await CD.remove({ cfToken: CF }); if (x.code !== 'saves-silent' || !cfThere || calls.some((c) => c.startsWith('DELETE'))) kept.push([Object.keys(o), x, calls]); }
  ok(!kept.length, 'THE SERVER IS SILENT, or silent about the number: nothing is deleted', kept);
  const unsure = []; for (const cfSays of [[500, 1], [403, 10000], [429, 971]]) { fresh({ offline: true, cfSays }); const x = await CD.remove({ cfToken: CF }); if (x.code !== 'saves-silent' || !cfThere) unsure.push([cfSays, x]); }
  ok(!unsure.length, 'silent, and Cloudflare cannot say either: only “it is not there” counts as gone', unsure);
  fresh({ say: () => J(200, { ok: true, server: WORKER, recording: { claude: false, chatgpt: true }, saves: 0 }) }); const on = await CD.remove({ cfToken: CF }); ok(on.code === 'saves-silent' && !gone() && !calls.includes('count'), 'told to stop, and it answers that an app still records: nothing is deleted', [on, calls]);
  fresh({ saves: 0 }); await CD.savesState(); sv.saves = 14; const anew = await CD.remove({ cfToken: CF }); ok(anew.code === 'saves-wait' && anew.waiting === 14 && !gone() && asked('count') === 2, 'the number is asked anew, never the kept one', [anew, calls]);
  fresh({ saves: 14 }); await CD.savesState(); sv.offline = true; const q = await CD.remove({ cfToken: CF }); ok(q.code === 'saves-silent' && q.waiting === 14, 'and it is said how many waited when it was last asked', q);
  const q2 = await CD.remove({ cfToken: CF, lose: 'unknown' }); ok(q2.ok && gone(), 'silent and his own second press: removed', q2);
  fresh({ say: () => J(503, { ok: false, error: 'store-asleep' }) }); const z = [await CD.remove({ cfToken: CF }), await CD.remove({ cfToken: CF, lose: 99 })]; ok(z.every((x) => x.code === 'store-asleep' && x.wakesAt) && !gone(), 'ASLEEP: not removed, not even with the second press; it wakes by itself');

  fresh({ key: null }); const nk = await CD.remove({ cfToken: CF }); ok(nk.code === 'saves-no-key' && /Update/.test(nk.fix) && !gone(), 'no key here, and the switch is not in the settings: that is “not known”, never “off”', nk);
  const rid = []; for (const key of [null, 'z'.repeat(43)]) { fresh({ key, saves: 14 }); const first = await CD.remove({ cfToken: CF }); const kept = !gone(); const second = await CD.remove({ cfToken: CF, lose: 'unknown' }); if (first.code !== 'saves-no-key' || !kept || !second.ok || !gone()) rid.push([first.code, kept, second.code]); }
  ok(!rid.length, 'nobody is held for ever: without a key the server accepts, his own second press removes it', rid);
  fresh({ key: null, settings: { deployedVersion: '5' }, saves: 14 }); const blind = await CD.remove({ cfToken: CF }); ok(blind.code === 'saves-no-key' && /cannot see whether saves are waiting/.test(blind.words) && !gone() && (await CD.remove({ cfToken: CF, lose: 'unknown' })).ok && gone(), 'WITHOUT A KEY NEVER ON THE FIRST PRESS, also when the settings here name a server from before: another computer may have updated it', blind);
  fresh({ old: true }); ok((await CD.remove({ cfToken: CF })).ok && gone(), 'the server itself is from before, whatever the settings say: as before');
  fresh({ kvFails: true }); const half = await CD.remove({ cfToken: CF }); sv.kvFails = false; const rest = await CD.remove({ cfToken: CF }); ok(half.code === 'remove-partial' && rest.ok, 'the server is deleted and its sign-in storage was not: the next press finishes it, although nobody answers any more', [half.code, rest]);
  const now = { deployedVersion: CD.WORKER_CONTRACT.version, deployedAt: new Date().toISOString(), recording: { claude: true, chatgpt: false } };
  fresh({ kvFails: true, gone404: true, recording: { claude: true, chatgpt: false }, settings: now }); const h2 = await CD.remove({ cfToken: CF }); sv.kvFails = false; const r2 = await CD.remove({ cfToken: CF }); ok(h2.code === 'remove-partial' && r2.ok, 'the same right after an Update, when the address of the deleted server answers 404', [h2.code, r2]);
  fresh({ old: true, settings: now }); ok((await CD.remove({ cfToken: CF })).code === 'switching' && !gone(), 'right after an Update, and the server is there: not switched over yet, nothing is deleted');

  const numSilent = []; for (const lose of [0, 7, 999]) { fresh({ offline: true, saves: 7 }); const x = await CD.remove({ cfToken: CF, lose }); if (x.code !== 'saves-silent' || !cfThere || calls.some((c) => c.startsWith('DELETE'))) numSilent.push([lose, x.code, cfThere]); }
  ok(!numSilent.length, 'a number (0, 7, 999) does not remove when the server is silent', numSilent);
  const numNoKey = []; for (const key of [null, 'z'.repeat(43)]) for (const lose of [0, 7, 999]) { fresh({ key, saves: 7 }); const x = await CD.remove({ cfToken: CF, lose }); if (x.code !== 'saves-no-key' || !cfThere || calls.some((c) => c.startsWith('DELETE'))) numNoKey.push([!!key, lose, x.code, cfThere]); }
  ok(!numNoKey.length, 'a number (0, 7, 999) does not remove without a key the server accepts', numNoKey);
  fresh({ saves: 7 }); const uWait = await CD.remove({ cfToken: CF, lose: 'unknown' });
  ok(uWait.code === 'saves-wait' && uWait.waiting === 7 && !gone() && !calls.some((c) => c.startsWith('DELETE')), 'unknown does not remove while the server answers with saves waiting', uWait);
  fresh({ saves: 0 }); const uZero = await CD.remove({ cfToken: CF, lose: 'unknown' });
  ok(uZero.ok && gone(), 'unknown still removes when the server answers with 0 saves waiting', uZero);
  fresh({ say: () => J(503, { ok: false, error: 'store-asleep' }) }); const zU = await CD.remove({ cfToken: CF, lose: 'unknown' });
  ok(zU.code === 'store-asleep' && zU.wakesAt && !gone(), 'ASLEEP: not removed even with lose unknown', zU);
}

section('§4 the routes');
{
  const express = (await import('express')).default; const app = express(); app.use(express.json()); app.use('/api/cloud', (await import('../src/routes/cloud.js')).default);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); const at = `http://127.0.0.1:${server.address().port}`; const seen = [];
  const call = async (method, p, body, headers = { Origin: at }) => { const r = await fetch(`${at}/api/cloud${p}`, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); const t = await r.text(); seen.push(t); let json = null; try { json = JSON.parse(t); } catch { /* none */ } return { status: r.status, json }; };
  fresh({ saves: 14, heldBy: OTHER });
  const { computerObject, serializeComputer } = await import('../src/brain/computers.js'); mkdirSync(P.computersDir(D), { recursive: true });
  writeFileSync(path.join(P.computersDir(D), `${OTHER}.json`), serializeComputer(computerObject({ name: 'MacBook', nameSource: 'user', platform: 'darwin', siblings: [], installId: OTHER, updatedAt: new Date().toISOString() })));
  const g = await call('GET', '/saves', undefined, {}); ok(g.status === 200 && g.json.waiting === 14 && g.json.heldByName === 'MacBook', 'GET /saves: the number, and the other computer by its name', g);
  sv.saves = 9; ok((await call('GET', '/saves', undefined, {})).json.waiting === 14 && (await call('GET', '/saves?fresh=1', undefined, {})).json.waiting === 9, '?fresh=1 asks anew');
  ok((await call('GET', '/saves', undefined, { 'Sec-Fetch-Site': 'cross-site' })).status === 403, 'same site only');
  calls = []; ok((await call('PUT', '/recording', { claude: true }, {})).status === 403 && (await call('PUT', '/recording', { claude: true }, { Origin: 'https://evil.test' })).status === 403 && !calls.length && !sv.recording.claude, 'PUT /recording: only from the app\'s own page');
  const wrong = []; for (const b of [{}, { claude: 'yes' }, { claude: 1 }, { gemini: true }, { claude: true, gemini: true }, []]) { const r = await call('PUT', '/recording', b); if (r.status !== 400) wrong.push([b, r.status]); }
  ok(!wrong.length && !calls.length, 'a wrong wish is refused before anybody is asked', wrong);
  const on = await call('PUT', '/recording', { claude: true, chatgpt: false }); ok(on.status === 200 && on.json.recording.claude === true && 'cloudIndex' in on.json, 'on; and the settings go to GitHub at once, as with the brains it reads', on);
  const codes = []; for (const [o, status] of [[{ key: null }, 409], [{ old: true }, 409], [{ names: false }, 409], [{ offline: true }, 504], [{ say: () => J(503, { error: 'store-asleep' }) }, 503]]) { fresh(o); const r = await call('PUT', '/recording', { claude: true }); if (r.status !== status || !r.json.words || !r.json.fix) codes.push([o, r]); }
  ok(!codes.length, 'every no has its status, its words and what to do', codes);
  fresh({}); for (const f of readdirSync(P.cloudSettingsDir(D))) writeFileSync(path.join(P.cloudSettingsDir(D), f), '{');
  const ur = await call('PUT', '/recording', { claude: true });
  ok(ur.status === 409 && ur.json?.code === 'config_unreadable' && !calls.length, 'PUT /recording refuses when the settings file cannot be read, without asking the server', [ur, calls]);
  fresh({}); const { registerWrite } = await import('../src/brain/write-registry.js'); const rel = registerWrite('work', 'ingest'); let wr;
  try { wr = await call('PUT', '/recording', { claude: true }); } finally { rel(); }
  ok(wr.status === 409 && !calls.length, 'PUT /recording refuses while another write is running, without asking the server', [wr, calls]);
  fresh({ saves: 3 }); const w = await call('POST', '/remove', { token: CF }); ok(w.status === 409 && w.json.code === 'saves-wait' && w.json.waiting === 3, 'POST /remove: saves wait', w);
  const lb = []; for (const lose of [true, '3', -1, 1.5, null]) { const r = await call('POST', '/remove', { token: CF, lose }); if (r.status !== 400) lb.push([lose, r.status]); }
  ok(!lb.length && !gone(), '`lose` must be a whole number or "unknown"', lb);
  ok((await call('POST', '/remove', { token: CF, lose: 3 })).status === 200 && gone(), 'with the number he saw: removed');
  const badStr = []; for (const lose of ['', 'UNKNOWN', 'yes', 'all', 'none']) { const r = await call('POST', '/remove', { token: CF, lose }); if (r.status !== 400) badStr.push([lose, r.status]); }
  ok(!badStr.length, 'POST /remove refuses strings other than unknown', badStr);
  fresh({ offline: true }); const uRoute = await call('POST', '/remove', { token: CF, lose: 'unknown' });
  ok(uRoute.status === 200 && gone(), 'POST /remove accepts unknown when the server is silent', uRoute);
  ok(!seen.some((t) => t.includes(CF) || t.includes(KEY)), 'no answer holds a token or a key');
  server.close();
}
done();
