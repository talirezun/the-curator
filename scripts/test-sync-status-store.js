#!/usr/bin/env node
/**
 * v4.12.1 (owner F1, approved 2026-12-05; supersedes v4.12.0's OQ-3 "nothing
 * at 0, whatever is pending"): ONE backup count, from ONE reading.
 *
 *   §1 the store (shared/sync-status.js): one fetch per read, every
 *      subscriber told, newest wins (a slow old answer never paints over a
 *      fresh one), never rejects.
 *   §2 the rail (the REAL app.js functions, extracted): 20 pending and no
 *      need → a GREY "20" (the kit's waiting mark, never amber); a need →
 *      ◆ N amber; 0 → nothing.
 *   §3 ONE reading, THREE places: the rail's number, Home's chip and its
 *      "Your backup" line, and the Backup page's headline say the same N —
 *      also when Home asks for a fresh reading after the rail's (the rail
 *      repaints from Home's reading; a Home with its own fetch would not).
 *   §4 ONE fetch site for the COUNT: the rail (app.js), Home
 *      (views/home.js) and Backup (views/sync.js) never fetch
 *      /api/sync/status themselves (Projects' token-door read asks only
 *      whether Sync is connected, never a count) — only the store does. (Mutation: give
 *      Home its own fetch → red here, and behaviourally in e2e-world-v412's
 *      one-number check.)
 */
import { readFileSync } from 'node:fs';

let passed = 0;
let failed = 0;
function ok(c, label, detail) {
  if (c) { passed++; console.log('  ✓ ' + label); return; }
  failed++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''));
}
const eq = (a, b, label) => ok(a === b, label + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')');
const section = (s) => console.log('\n' + s);
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function extractFunction(src, name) {
  const m = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`).exec(src);
  if (!m) throw new Error('extractFunction: ' + name + ' not found');
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start); let d = 0;
  for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (d === 0) { p++; break; } } }
  let i = src.indexOf('{', p); d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (d === 0) { i++; break; } } }
  const out = src.slice(start, i);
  if (!/\n\}$/.test(out)) throw new Error('extractFunction: ' + name + ' desynced');
  return out;
}

const store = await import('../src/public/next/shared/sync-status.js');
const HM = await import('../src/public/next/views/home/model.js');
const { homePageHtml } = await import('../src/public/next/views/home/page.js');
const SM = await import('../src/public/next/views/sync/model.js');
const appJs = read('src/public/next/app.js');
const rail = new Function(['syncPendingFromStatus', 'syncNeedsFromStatus', 'syncBadgeMarkup'].map((n) => extractFunction(appJs, n)).join('\n\n')
  + '\nreturn { syncPendingFromStatus, syncNeedsFromStatus, syncBadgeMarkup };')();

const NOW = Date.parse('2026-12-05T12:00:00Z');
const status = (changesCount, needs = []) => ({ configured: true, lastSync: '2026-12-05T11:00:00Z', changesCount, needsCount: needs.length, needs });
let answers = [];
let calls = 0;
globalThis.fetch = async (url) => {
  calls++;
  if (url !== '/api/sync/status') throw new Error('unexpected url ' + url);
  const a = answers.shift();
  if (a && a.delay) await new Promise((r) => setTimeout(r, a.delay));
  if (a && a.fail) throw new Error('offline');
  return { ok: true, status: 200, json: async () => a.body };
};

// ═════════════════════════════════════════════════════════════════════════
section('§1 the store');
{
  store.__resetSyncStatus();
  const seen = [];
  const off = store.onSyncStatus((r) => seen.push([r.origin, r.data && r.data.changesCount]));
  answers = [{ body: status(20) }];
  calls = 0;
  const r = await store.readSyncStatus({ origin: 'rail' });
  eq(calls, 1, 'one read is one fetch');
  ok(r.ok && r.data.changesCount === 20 && store.lastSyncStatus() === r, 'the reading lands in the store', JSON.stringify(r));
  ok(seen.length === 1 && seen[0][0] === 'rail' && seen[0][1] === 20, 'every subscriber is told, with who asked', JSON.stringify(seen));
  // Newest wins: an old slow read never paints over a newer one.
  answers = [{ body: status(5), delay: 60 }, { body: status(44) }];
  const slow = store.readSyncStatus({ origin: 'rail' });
  const fast = store.readSyncStatus({ origin: 'home' });
  const [a, b] = await Promise.all([slow, fast]);
  ok(b.data.changesCount === 44 && a.data.changesCount === 44 && store.lastSyncStatus().data.changesCount === 44,
    'newest wins: the slow older answer (5) is dropped, its caller gets the newer (44)', JSON.stringify([a.data, b.data]));
  ok(!seen.some((x) => x[1] === 5), 'no subscriber ever sees the stale 5', JSON.stringify(seen));
  answers = [{ fail: true }];
  const f = await store.readSyncStatus({ origin: 'rail' });
  ok(f.ok === false && f.networkError && f.data === null, 'a failed request is a reading that says so — never a throw', JSON.stringify(f));
  eq(store.pendingOf(f), 0, 'a failed reading counts 0 (fail quiet, never a guess)');
  off();
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 the rail: grey while waiting, ◆ for a need, nothing at 0');
{
  const draw = (st) => rail.syncBadgeMarkup(rail.syncNeedsFromStatus(st), rail.syncPendingFromStatus(st));
  const g = draw(status(20));
  ok(/class="rail-badge rail-wait" data-state="waiting"/.test(g) && />20<\/span>$/.test(g) && !/needs-you|rail-need/.test(g), '20 pending, no need → a GREY "20"', g);
  const n = draw(status(20, [{ id: 'stale-changes' }]));
  ok(/class="rail-badge rail-need" data-state="needs-you"/.test(n) && />1<\/span>$/.test(n), 'a need → ◆ 1 amber', n);
  eq(draw(status(0)), '', '0 pending, no need → nothing');
  eq(draw({ configured: false, changesCount: 9 }), '', 'not connected → nothing');
}

// ═════════════════════════════════════════════════════════════════════════
const { livePicture } = await import('../src/public/next/views/sync/live.js');
section('§3 one reading, two places, one number');
{
  const numberOf = (html, re) => { const m = re.exec(html); return m ? Number(m[1]) : null; };
  const placesFrom = (st) => {
    const railHtml = rail.syncBadgeMarkup(rail.syncNeedsFromStatus(st), rail.syncPendingFromStatus(st));
    const backup = livePicture({ now: NOW, f: SM.backupFacts({ status: st, overview: { ok: true, configured: true, thisComputer: { pending: 3 }, needs: [] } }) }).lines[0];
    return {
      rail: numberOf(railHtml, /(\d+)<\/span>$/),
      backup: numberOf(backup.words, /^(\d+) change/),
    };
  };
  const p = placesFrom(status(20));
  // v4.23.0: Home says no count of its own (the rail beside it does); a need among them is still its row.
  ok(p.rail === 20 && p.backup === 20, 'one reading of 20 → rail 20, Backup headline 20 (never the overview’s stale 3)', JSON.stringify(p));
  // Behaviour across reads: the rail paints EVERY reading; Home reads fresh
  // through the store — so after Home's read, the rail shows Home's number.
  store.__resetSyncStatus();
  let railNow = null;
  store.onSyncStatus((r) => { railNow = rail.syncPendingFromStatus(r.ok ? r.data : null); });
  answers = [{ body: status(20) }, { body: status(44) }];
  await store.readSyncStatus({ origin: 'rail' });
  eq(railNow, 20, 'the rail’s poll: 20');
  const home = await store.readSyncStatus({ origin: 'home' });
  const homeN = rail.syncPendingFromStatus(home.data);
  ok(homeN === 44 && railNow === 44, 'Home opens a minute later (44): the rail repaints from Home’s reading — the same 44 (the owner’s 44 vs 20)', JSON.stringify({ homeN, railNow }));
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 one fetch site');
{
  const own = /fetch\(\s*['"`]\/api\/sync\/status['"`]|getJson\(\s*['"`]\/api\/sync\/status['"`]/;
  for (const f of ['src/public/next/app.js', 'src/public/next/views/home.js', 'src/public/next/views/sync.js']) {
    ok(!own.test(read(f)), f + ' never fetches /api/sync/status itself');
  }
  for (const f of ['src/public/next/app.js', 'src/public/next/views/home.js', 'src/public/next/views/sync.js']) {
    ok(/readSyncStatus\(\{ origin: '[a-z]+' \}\)/.test(read(f)), f + ' reads through the store');
  }
  ok((read('src/public/next/shared/sync-status.js').match(/fetch\('\/api\/sync\/status'\)/g) || []).length === 1, 'the store holds the ONE fetch site');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 the subscribers and the re-read after a run (fix round 1, audit F3 · F4) — the REAL functions, sandboxed');
{
  const homeJs = read('src/public/next/views/home.js');
  const syncJs = read('src/public/next/views/sync.js');
  const HM = await import('../src/public/next/views/home/model.js');
  // What Home keeps beside the status: which parts were read.
  const READ = { missing: [], known: ['backup'], projects: [], presence: null };
  // Home's subscriber: a reading someone else asked for repaints Home.
  const H = new Function('HM', `
    let homeCache = { ...arguments[1], sync: { configured: true, changesCount: 20 } }; let painted = true; let myToken = 1; const paints = []; let homeNeeds = null;
    const isCurrentMount = (t) => t === 1; const setHomeNeedsCount = (n) => { homeNeeds = n; }; const paint = () => { paints.push(homeCache.sync.changesCount); };
    ${extractFunction(homeJs, 'withSync')}
    ${extractFunction(homeJs, 'onHomeSyncStatus')}
    return { onHomeSyncStatus, paints, cache: () => homeCache, setPainted: (v) => { painted = v; } };`)(HM, READ);
  H.onHomeSyncStatus({ origin: 'rail', ok: true, data: { configured: true, changesCount: 44 } });
  ok(H.cache().sync.changesCount === 44 && H.paints.join() === '44', 'F4: Home repaints from a reading the RAIL asked for (44)', JSON.stringify(H.paints));
  H.onHomeSyncStatus({ origin: 'rail', ok: false, data: null });
  ok(H.cache().sync.changesCount === 44 && H.cache().missing.includes('backup') && H.paints.length === 2 && H.paints.every((x) => x === 44), 'a failed reading keeps the old 44, marks backup missing, and never paints with nothing', JSON.stringify({ sync: H.cache().sync, missing: H.cache().missing, paints: H.paints }));
  H.onHomeSyncStatus({ origin: 'rail', ok: false, data: null });
  ok(H.paints.length === 2, 'a second failed reading while backup is already missing does not repaint again', JSON.stringify(H.paints));
  // F3: newest wins on Home — its early reading never overwrites a newer store reading.
  const N = new Function('HM', `
    let latest = null; const lastSyncStatus = () => latest;
    ${extractFunction(homeJs, 'withSync')}
    ${extractFunction(homeJs, 'withNewestSync')}
    return { withNewestSync, set: (r) => { latest = r; } };`)(HM);
  N.set({ ok: true, data: { configured: true, changesCount: 44 }, seq: 9 });
  ok(N.withNewestSync({ ...READ, missing: ['backup'], sync: { configured: true, changesCount: 20 }, x: 1 }).sync.changesCount === 44, 'F3: Home takes the store’s newer 44 over its own early 20');
  ok(N.withNewestSync({ ...READ, missing: ['backup', 'team'], sync: null }).missing.join() === 'team', '★ v4.23.0: a status that landed is Backup read: Home no longer says it could not be');
  N.set(null);
  ok(N.withNewestSync({ sync: { configured: true, changesCount: 20 } }).sync.changesCount === 20, 'F3 control: with no store reading, Home keeps its own');
  // Backup's subscriber: the page takes a reading the rail or Home asked for.
  const B = new Function(`
    let state = { loading: false }; const applied = []; const paints = [];
    const isCurrentMount = (t) => t === 3; const applyStatusReading = (t, r) => { applied.push(r.data.changesCount); }; const paintIdle = () => { paints.push(1); };
    ${extractFunction(syncJs, 'onBackupSyncStatus')}
    return { onBackupSyncStatus, applied, paints };`)();
  B.onBackupSyncStatus(3, { origin: 'home', ok: true, data: { configured: true, changesCount: 44 } });
  ok(B.applied.join() === '44' && B.paints.length === 1, 'F4: the Backup page applies and paints a reading HOME asked for', JSON.stringify(B.applied));
  B.onBackupSyncStatus(3, { origin: 'backup', ok: true, data: { configured: true, changesCount: 5 } });
  ok(B.applied.length === 1, 'its own reading is applied by loadStatus, not twice');
  // Re-audit R3: during the page's own refresh a reading is QUEUED (no paint
  // mid-refresh, one checking mark) and applied when the refresh ends — the
  // newest one, and only if it is newer than the page's own.
  const Q = new Function(`
    let state = { loading: false, revalidating: true }; const applied = []; const paints = []; let queuedStatus = null; let ownStatusSeq = 0;
    const isCurrentMount = () => true; const applyStatusReading = (t, r) => { applied.push(r.data.changesCount); }; const paintIdle = () => { paints.push(1); };
    ${extractFunction(syncJs, 'onBackupSyncStatus')}
    ${extractFunction(syncJs, 'takeQueuedStatus')}
    return { onBackupSyncStatus, takeQueuedStatus, applied, paints, setOwn: (n) => { ownStatusSeq = n; }, end: () => { state.revalidating = false; } };`)();
  Q.onBackupSyncStatus(1, { origin: 'rail', ok: true, seq: 5, data: { configured: true, changesCount: 3 } });
  Q.onBackupSyncStatus(1, { origin: 'rail', ok: true, seq: 7, data: { configured: true, changesCount: 4 } });
  ok(Q.applied.length === 0 && Q.paints.length === 0, 'R3: while the page revalidates, a rail reading is not painted (one checking mark)', JSON.stringify(Q));
  Q.setOwn(6); Q.end(); Q.takeQueuedStatus(1);
  ok(Q.applied.join() === '4', 'R3: when the refresh ends the NEWEST queued reading (4) lands — rail and page agree', JSON.stringify(Q.applied));
  Q.onBackupSyncStatus(1, { origin: 'home', ok: true, seq: 8, data: { configured: true, changesCount: 9 } });
  ok(Q.applied.join() === '4,9' && Q.paints.length === 1, 'R3: after the refresh, a reading applies and paints at once', JSON.stringify(Q.applied));
  const Q2 = new Function(`
    let state = { loading: true, revalidating: false }; const applied = []; let queuedStatus = null; let ownStatusSeq = 0;
    const isCurrentMount = () => true; const applyStatusReading = (t, r) => { applied.push(r.data.changesCount); }; const paintIdle = () => {};
    ${extractFunction(syncJs, 'onBackupSyncStatus')}
    ${extractFunction(syncJs, 'takeQueuedStatus')}
    return { onBackupSyncStatus, takeQueuedStatus, applied, setOwn: (n) => { ownStatusSeq = n; } };`)();
  Q2.onBackupSyncStatus(1, { origin: 'rail', ok: true, seq: 2, data: { configured: true, changesCount: 3 } });
  Q2.setOwn(4); Q2.takeQueuedStatus(1);
  ok(Q2.applied.length === 0, 'R3 control: a queued reading OLDER than the page’s own is dropped (newest wins)', JSON.stringify(Q2.applied));
  // Re-audit R4: the wiring — Home's and the Backup page's subscribers are
  // registered, and Home's refresh goes through withNewestSync (each line
  // removed went green before).
  ok(/\nonSyncStatus\(onHomeSyncStatus\);/.test(homeJs), 'R4: views/home.js registers onHomeSyncStatus with the store');
  ok(/unsubscribeStatus = onSyncStatus\(\(r\) => onBackupSyncStatus\(mountToken, r\)\);/.test(extractFunction(syncJs.replace(/^[\s\S]*?registerView\('sync', \{/, 'function __view() {'), '__view')), 'R4: the Backup page registers onBackupSyncStatus on mount');
  ok(/const data = withNewestSync\(data0\);/.test(extractFunction(homeJs, 'refresh')), 'R4: Home’s refresh takes the newest reading (withNewestSync) before it paints');
  ok(/takeQueuedStatus\(token\);/.test(extractFunction(syncJs, 'loadAll')), 'R3: loadAll applies the queued reading when its reads have landed');
  // The shell re-reads the ONE status when a run settles, wherever the user is.
  const R = new Function(`
    let _syncRunActive = false; let run = null; const state = { view: 'home' }; let reads = 0;
    const currentSyncRun = () => run; const applySyncBadge = () => {}; const lastSyncOutcome = () => ({ ok: true, seen: true });
    const showToast = () => {}; const syncToastErrorLine = () => ''; const refreshSyncBadge = () => { reads++; };
    ${extractFunction(appJs, 'onShellSyncRunChange')}
    return { onShellSyncRunChange, start: () => { run = { kind: 'sync' }; }, end: () => { run = null; }, reads: () => reads };`)();
  R.start(); R.onShellSyncRunChange();
  ok(R.reads() === 0, 'a run starting does not re-read');
  R.end(); R.onShellSyncRunChange();
  ok(R.reads() === 1, 'F4: a run settling re-reads the ONE status (the rail, Home and Backup repaint)');
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-sync-status-store: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
