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
section('§3 one reading, three places, one number');
{
  const numberOf = (html, re) => { const m = re.exec(html); return m ? Number(m[1]) : null; };
  const placesFrom = (st) => {
    const railHtml = rail.syncBadgeMarkup(rail.syncNeedsFromStatus(st), rail.syncPendingFromStatus(st));
    const chip = HM.backupChip(st);
    const page = homePageHtml({ pro: false, needs: [], cards: { you: { rows: [], more: 0, empty: '' }, team: { rows: [], more: 0, empty: '' }, agents: { rows: [], more: 0, empty: '' } },
      sentence: HM.homeSentence({ sync: st, now: NOW }), chip, presence: { thisComputer: 'Mac mini', chips: [], idleLine: '', idleCount: 0, others: [{ key: 'k', name: 'MacBook Pro', asOf: 'as of its last backup, 1 hr ago', waiting: '', saves: [] }] },
      backupLine: 'this computer: ' + HM.backupWords(st, NOW), folder: '~/Curator' });
    const backup = SM.backupHeadline(SM.backupFacts({ status: st, overview: { ok: true, configured: true, thisComputer: { pending: 3 }, needs: [] } }));
    return {
      rail: numberOf(railHtml, /(\d+)<\/span>$/),
      chip: numberOf(page, /data-hm-backup-count="(\d+)"/),
      line: numberOf(page, /Your backup<\/strong><span class="hm-pc-line">[^<]*?(\d+) changes? waiting/),
      backup: numberOf(backup.lead, /^(\d+) change/),
    };
  };
  const p = placesFrom(status(20));
  ok(p.rail === 20 && p.chip === 20 && p.line === 20 && p.backup === 20, 'one reading of 20 → rail 20, Home chip 20, "Your backup" 20, Backup headline 20 (never the overview’s stale 3)', JSON.stringify(p));
  // Behaviour across reads: the rail paints EVERY reading; Home reads fresh
  // through the store — so after Home's read, the rail shows Home's number.
  store.__resetSyncStatus();
  let railNow = null;
  store.onSyncStatus((r) => { railNow = rail.syncPendingFromStatus(r.ok ? r.data : null); });
  answers = [{ body: status(20) }, { body: status(44) }];
  await store.readSyncStatus({ origin: 'rail' });
  eq(railNow, 20, 'the rail’s poll: 20');
  const home = await store.readSyncStatus({ origin: 'home' });
  const homeN = HM.backupChip(home.data).count;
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

console.log('\n' + (failed ? '✗' : '✓') + ' test-sync-status-store: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
