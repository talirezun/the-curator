#!/usr/bin/env node
/**
 * test-cloud-saves.js: cloud/worker/saves.js, requests kept in order until somebody says up to which number they are safe elsewhere.
 *
 *   §1  the file: named exports the build understands, no clock, nothing printed, no outside text inside a query
 *   §2  add: order, the same request twice, a day's limit, the store's limit
 *   §3  take: in order, in pieces, by one at a time
 *   §4  settle: only up to the number, never backwards, no number used twice
 *   §5  waiting, count, search, meta
 *   §6  how many rows are read
 *
 * The store runs on Node's own SQLite in the shape of Cloudflare's SqlStorage (exec → toArray, one, rowsWritten), with its
 * refusals: no BEGIN, COMMIT, ROLLBACK or SAVEPOINT, and here one statement in one call. Offline.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => {
  if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); }
};
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let M = null;
try { M = await import('../cloud/worker/saves.js'); } catch (err) { ok(false, 'cloud/worker/saves.js can be loaded', err.message.split('\n')[0]); done(); }
let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch { console.log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }

/** SqlStorage over node:sqlite. Counts writes, keeps every query. `maxText`: a longer text is refused as Cloudflare refuses a row that is too large. */
function memorySql({ maxText = Infinity } = {}) {
  const db = new DatabaseSync(':memory:');
  const log = [];
  return {
    db, log,
    exec(query, ...values) {
      log.push({ query, values });
      if (values.some((v) => v === undefined || typeof v === 'boolean' || (v && typeof v === 'object' && !(v instanceof Uint8Array)))) throw new Error('SqlStorage takes null, numbers, text and bytes only');
      const bare = query.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"/g, "''").replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, ' ');
      if (/\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|END\s+TRANSACTION)\b/i.test(bare)) throw new Error('SqlStorage cannot execute transaction statements (BEGIN, COMMIT, ROLLBACK, SAVEPOINT)');
      if (/;\s*\S/.test(bare)) throw new Error('one statement in one exec()');
      if (values.some((v) => typeof v === 'string' && v.length > maxText)) throw new Error('string or blob too big: SQLITE_TOOBIG');
      const st = db.prepare(query);
      const before = db.prepare('SELECT total_changes() AS c').get().c;
      const rows = st.all(...values).map((r) => ({ ...r }));
      const rowsWritten = db.prepare('SELECT total_changes() AS c').get().c - before;
      return { toArray: () => rows, one: () => { if (rows.length !== 1) throw new Error(`one(): ${rows.length} rows`); return rows[0]; }, rowsWritten, [Symbol.iterator]: () => rows[Symbol.iterator]() };
    },
  };
}
const DAY = Date.parse('2026-12-20T10:00:00Z');
let count = 0;
const req = (o = {}) => { count++; return { app: 'claude', tool: 'compile_to_wiki', brain: 'b1', project: 'acme', scope: null, sha: `sha-${count}`, body: `{"text":"body ${count}"}`, ...o }; };
const fresh = () => { const sql = memorySql(); return { sql, s: M.openSaves(sql) }; };
const ns = (r) => r.saves.map((x) => x.n);

section('§1 the file');
{
  const src = readFileSync(path.join(ROOT, 'cloud/worker/saves.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/^export\s+default\b/m.test(code) && !/\bimport\s*\(/.test(code) && !/^import\s+(?!\{)/m.test(code), 'named imports and exports only (scripts/build-cloud.mjs)');
  ok(!/Date\.now\s*\(|new\s+Date\s*\(\s*\)|\bconsole\b|\bMath\.random\b|\bprocess\b/.test(code), 'no clock of its own, nothing printed');
  const { sql, s } = fresh();
  const evil = "x'); DROP TABLE saves; --";
  const r = s.add(req({ app: evil, brain: evil, project: evil, scope: evil, tool: evil, sha: evil, body: evil }), DAY);
  s.waiting({ brain: evil, project: evil }); s.search([evil], { brain: evil }); s.take({ by: evil }, DAY); s.setMeta(evil, evil);
  ok(r.ok && s.getMeta(evil) === evil && s.count().saves === 1 && sql.log.every((q) => !q.query.includes('DROP TABLE saves')), 'text from outside is always a bound value');
  const again = M.openSaves(sql);
  ok(again.count().saves === 1, 'opened a second time: what is there stays');
}

section('§2 add');
{
  const { s } = fresh();
  const a = s.add(req(), DAY), b = s.add(req(), DAY + 1), c = s.add(req({ app: 'chatgpt' }), DAY + 2);
  ok(a.ok && a.n === 1 && b.n === 2 && c.n === 3 && a.already === undefined, 'numbers rise by one', [a, b, c]);
  const row = s.waiting().find((x) => x.n === b.n);
  ok(row && row.at === '2026-12-20T10:00:00.001Z' && row.body === '{"text":"body 3"}' && row.bytes === 17 && row.app === 'claude' && row.scope === null && !row.taken_by, 'a row holds the request as it came, its time in UTC and its size', row);
  const same = req({ sha: 'same' }); const first = s.add(same, DAY + 3), twice = s.add(same, DAY + 4);
  ok(twice.ok && twice.already === true && twice.n === first.n && s.count().saves === 4, 'the same request again: the first number, nothing kept twice', twice);
  ok(s.add({ ...same, app: 'chatgpt' }, DAY + 5).already === undefined, 'another app with the same text is another request');
  s.settle(first.n);
  ok(s.add(same, DAY + 6).already === true, 'still known after the save has left the store');
  const next = s.add(same, DAY + 24 * 3600e3);
  ok(next.ok && !next.already && next.n > first.n, 'on the next UTC day it is a new one', next);
  ok(s.add(req({ body: 'č€' }), DAY + 25 * 3600e3).ok && s.waiting().at(-1).bytes === 5, 'the size is in bytes');
}
{
  const { s } = fresh();
  let last; for (let i = 0; i < 200; i++) last = s.add(req(), DAY + i);
  const over = s.add(req(), DAY + 300);
  ok(last.ok && eq(over, { ok: false, reason: 'limit-day' }) && s.count().saves === 200, 'the 201st of an app that day: limit-day, nothing kept', over);
  ok(s.add(req({ app: 'chatgpt' }), DAY + 301).ok && s.add(req(), DAY + 24 * 3600e3).ok, 'another app goes on; the next day too');
  ok(s.add(req(), DAY + 24 * 3600e3 + 1).n === 203, 'a refused request uses no number up');
  const refusedTwice = req(); s.add(refusedTwice, DAY + 302);
  ok(s.add(refusedTwice, DAY + 25 * 3600e3).already === undefined, 'a refused request is not remembered as kept');
}
{
  const { s } = fresh(); const tryAdd = (r, t) => { try { return s.add(r, t); } catch { return null; } };
  const a = tryAdd(req({ sha: '', body: 'one text' }), DAY), b = tryAdd(req({ sha: '', body: 'another text' }), DAY + 1);
  ok(a === null ? b === null && s.count().saves === 0 : !!b && a.ok && b.ok && b.already === undefined && b.n !== a.n && s.count().saves === 2, 'an empty sha is no sha: two different requests are never taken for one', [a, b]);
}
{
  const { s } = fresh();
  for (let i = 0; i < 200; i++) s.add(req(), DAY + i);
  s.add(req({ app: 'chatgpt' }), DAY + 300);
  ok(eq(s.add(req(), DAY + 301), { ok: false, reason: 'limit-day' }), 'the first save of another app that day gives nobody a new 200');
}
{
  const sql = memorySql({ maxText: 1000 }); const s = M.openSaves(sql);
  s.add(req(), DAY); const before = s.count();
  let r; try { r = s.add(req({ body: 'x'.repeat(2000) }), DAY + 1); } catch { r = null; }
  ok((r === null || r.ok === false) && eq(s.count(), before) && s.waiting().length === 1 && s.add(req(), DAY + 2).n === 2, 'a row the store cannot take: nothing was written, the sums and the next number are as before', [r, s.count()]);
}
{
  const { s } = fresh(); let last;
  for (let i = 0; i < 150; i++) last = s.add(req(), DAY + i);
  s.settle(last.n);
  const r = []; for (let i = 0; i < 51; i++) r.push(s.add(req(), DAY + 1000 + i));
  ok(r.slice(0, 50).every((x) => x.ok) && eq(r[50], { ok: false, reason: 'limit-day' }) && s.count().saves === 50, 'the day counts what was given, not what still waits: 150, all left, then 50 more and no 51st', r[50]);
}
{
  const { sql, s } = fresh(); const days = () => sql.db.prepare('SELECT DISTINCT day FROM today').all().length;
  for (let d = 0; d < 5; d++) { s.add(req(), DAY + d * 86400e3); s.add(req(), DAY + d * 86400e3 + 1); }
  ok(days() === 1, 'what was needed for one day only is gone the next day', days());
}
{
  const { s } = fresh(); const h = (sha) => req({ tool: 'save_working_state', scope: 'claude', sha });
  const n = ['A', 'B', 'A', 'A'].map((x, i) => s.add(h(x), DAY + i));
  ok(eq(n.map((x) => x.n), [1, 2, 3, 4]) && n.every((x) => x.ok && x.already === undefined), 'a request with a scope is always a new one, also with a text sent before: else an older text would stay the latest', n);
}
{
  const { s } = fresh(); const big = 'x'.repeat(100 * 1024); let n = 0, r;
  for (let d = 0; d < 3; d++) for (let i = 0; i < 100; i++) { r = s.add(req({ body: big + i }), DAY + d * 86400e3 + i); if (r.ok) n++; else break; }
  const st = s.count();
  ok(r.reason === 'full' && st.bytes <= 20 * 1024 * 1024 && st.bytes > 20 * 1024 * 1024 - 110 * 1024 && st.saves === n, '20 MB waiting: full, and what is there stays', [r, st]);
  s.settle(50); ok(s.add(req(), DAY + 3 * 86400e3).ok, 'after some have left there is room again');
}
{
  const { s } = fresh(); let r, n = 0;
  for (let i = 0; i < 2001; i++) { r = s.add(req(), DAY + Math.floor(i / 200) * 86400e3); if (r.ok) n++; }
  ok(n === 2000 && r.reason === 'full', '2,000 saves waiting: full', [n, r]);
}
{
  const { s } = fresh(); const h = (scope, x = {}) => req({ tool: 'save_working_state', scope, ...x });
  const one = s.add(h('claude'), DAY), two = s.add(h('claude'), DAY + 60e3), other = s.add(h('chatgpt'), DAY + 61e3), elsewhere = s.add(h('claude', { project: 'other' }), DAY + 62e3);
  ok(one.replaced === undefined && eq(two.replaced, { n: one.n, app: 'claude', at: '2026-12-20T10:00:00.000Z' }), 'a second handoff of one scope says which came before', two);
  ok(other.replaced === undefined && elsewhere.replaced === undefined && s.count().saves === 4, 'another scope or project: nothing before it; every handoff stays');
  ok(s.add(req(), DAY + 70e3).replaced === undefined && s.add(req(), DAY + 71e3).replaced === undefined, 'a request without a scope never says it');
}

section('§3 take');
{
  const { s } = fresh(); const body = 'x'.repeat(200 * 1024);
  for (let i = 0; i < 7; i++) s.add(req({ body: body + i }), DAY + i);
  const a = s.take({ by: 'aaaaaa' }, DAY + 100);
  ok(eq(ns(a), [1, 2]) && a.more === true && a.saves[0].body === body + 0, 'the first ones, whole, up to 512 KB', [ns(a), a.more]);
  ok(eq(ns(s.take({ by: 'aaaaaa' }, DAY + 101)), [1, 2]), 'the same one asks again: the same ones');
  const seen = [...ns(a)]; let r = a; while (r.more) { r = s.take({ by: 'aaaaaa', after: seen.at(-1) }, DAY + 102); seen.push(...ns(r)); }
  ok(eq(seen, [1, 2, 3, 4, 5, 6, 7]) && r.more === false, 'on from a number until nothing is left', seen);
  ok(eq(s.take({ by: 'aaaaaa', after: 7 }, DAY + 103), { saves: [], more: false }), 'nothing left');
  ok(ns(s.take({ by: 'aaaaaa', after: 0, maxBytes: 10 }, DAY + 104)).length === 1, 'one save larger than the piece is handed out alone');
  s.add(req(), DAY + 200);
  const held = s.take({ by: 'bbbbbb' }, DAY + 201);
  ok(eq(held, { held: { by: 'aaaaaa', since: '2026-12-20T10:00:00.100Z', count: 7, last: 7 } }), 'somebody else asks: held, by whom, since when, how many, up to which number', held);
  ok(!s.waiting().find((x) => x.n === 8).taken_by, 'and nothing was marked for them');
  ok(eq(s.take({ by: 'bbbbbb', after: 7 }, DAY + 202), held) && !s.waiting().find((x) => x.n === 8).taken_by, 'also when they ask on from behind the other one\'s last number');
  const f = s.take({ by: 'bbbbbb', force: true, maxBytes: 1e9 }, DAY + 300);
  ok(f.saves.length === 8 && s.take({ by: 'aaaaaa' }, DAY + 301).held.by === 'bbbbbb', 'with force they are theirs');
  const later = s.add(req(), DAY + 350).n; const past = s.take({ by: 'cccccc', force: true, after: 8 }, DAY + 351);
  ok(eq(ns(past), [later]) && s.waiting().filter((x) => x.taken_by === 'bbbbbb').length === 8, 'with force from a number on: only those are handed out and marked');
  s.settle(later); s.add(req(), DAY + 400);
  ok(ns(s.take({ by: 'aaaaaa' }, DAY + 401)).length === 1, 'after all of it has left, anybody may take what came since');
}

section('§4 settle');
{
  const { s } = fresh(); for (let i = 0; i < 6; i++) s.add(req(), DAY + i);
  s.take({ by: 'aaaaaa', maxBytes: 1 }, DAY + 10);
  ok(s.settle(3) === 3 && eq(s.waiting().map((x) => x.n), [4, 5, 6]), 'up to the number, no further', s.waiting().map((x) => x.n));
  ok(s.settle(1) === 3 && s.settle(0) === 3 && s.count().saves === 3, 'a lower number changes nothing');
  ok([null, undefined, NaN, -1, 2.5, '5', 1e99].every((v) => s.settle(v) === 3) && s.count().saves === 3, 'what is no whole number, or no number this store ever gave, changes nothing', s.count());
  ok(s.settle(7) === 3 && s.settle(1000) === 3 && s.count().saves === 3, 'a number above the highest one given changes nothing: a save born under it would be lost', s.count());
  s.settle(6); const n = s.add(req(), DAY + 20).n;
  ok(n === 7, 'an emptied store goes on counting', n);
  s.settle(7);
  ok(s.settle(1000) === 7 && s.add(req(), DAY + 21).n === 8 && s.settle(8) === 8 && s.count().saves === 0, 'an emptied store takes no number it never gave either: the next save still leaves', s.count());
  const { sql } = { sql: memorySql() }; const x = M.openSaves(sql); x.add(req(), DAY); x.settle(1);
  ok(M.openSaves(sql).settle(0) === 1 && M.openSaves(sql).add(req(), DAY + 1).n === 2, 'also after it was opened again');
}

section('§5 reading');
{
  const { s } = fresh();
  ok(eq(s.count(), { saves: 0, bytes: 0, oldest: null, newest: null, heldBy: null, settled: 0, highest: 0 }), 'an empty store', s.count());
  s.add(req({ body: 'The LOGIN costs 50% of my_time, "quoted"' }), DAY); s.add(req({ brain: 'b2', project: 'other', body: 'login and basket' }), DAY + 1); s.add(req({ project: 'other', body: 'Čebela pije čaj' }), DAY + 2);
  const c = s.count(); s.take({ by: 'aaaaaa' }, DAY + 3);
  ok(c.saves === 3 && c.oldest === '2026-12-20T10:00:00.000Z' && c.newest === '2026-12-20T10:00:00.002Z' && s.count().heldBy === 'aaaaaa', 'count: how many, from when to when, held by whom', c);
  ok(s.waiting({ brain: 'b1' }).length === 2 && s.waiting({ brain: 'b1', project: 'other' }).length === 1 && s.waiting({ project: 'nobody' }).length === 0, 'waiting: by brain, by project');
  const f = (w, o) => s.search(w, o).map((x) => x.n);
  ok(eq(f(['login']), [2, 1]) && eq(f(['login', 'basket']), [2]) && eq(f(['LOGIN'], { brain: 'b1' }), [1]), 'search: every word, any case, newest first, one brain', [f(['login']), f(['login', 'basket'])]);
  ok(eq(f(['50%']), [1]) && eq(f(['%']), [1]) && eq(f(['my_time']), [1]) && eq(f(['myxtime']), []) && eq(f(['"quoted"']), [1]), 'signs with a meaning in SQL are ordinary signs');
  ok(eq(f([]), []) && eq(f(['']), []) && eq(f([null, 7]), []) && eq(f('login'), []), 'no words: nothing, not everything');
  ok(eq(f(['login'], { limit: 1 }), [2]) && f(Array.from({ length: 30 }, () => 'login')).length === 2, 'a limit, and thirty words do no harm');
  ok(eq(f(['čaj']), [3]) && eq(f(['ČAJ']), [3]) && eq(f(['ČEBELA', 'Pije']), [3]), 'letters beyond a to z, small and capital the same', [f(['čaj']), f(['ČAJ'])]);
  for (let i = 0; i < 198; i++) s.add(req({ app: 'chatgpt', body: 'filler' }), DAY + 10 + i);
  ok(eq(f(['basket']), [2]) && eq(f(['quoted']), []), 'only the newest 200 that wait are looked through', [f(['basket']), f(['quoted'])]);
  for (let i = 0; i < 250; i++) s.add(req({ app: `app${i % 2}`, brain: 'b9', body: 'filler' }), DAY + 86400e3 + i);
  ok(eq(f(['basket'], { brain: 'b2' }), [2]) && eq(f(['basket']), []), 'in one brain: the newest 200 of that brain, however many other brains saved since', [f(['basket'], { brain: 'b2' }), f(['basket'])]);
  s.setMeta('k', 'v'); s.setMeta('k', 'w');
  ok(s.getMeta('k') === 'w' && s.getMeta('none') === null, 'meta: written over, null when not there');
}

section('§6 rows read');
{
  const { sql, s } = fresh(); for (let i = 0; i < 500; i++) s.add(req({ scope: 'claude', tool: 'save_working_state', project: `p${i % 50}` }), DAY + Math.floor(i / 200) * 86400e3 + i);
  // SQLite calls the first or last row of a table a scan too; it is one row.
  const scans = (fn) => { sql.log.length = 0; fn(); const q = sql.log.filter((x) => !/^SELECT [^()]* FROM saves ORDER BY n( ASC| DESC)? LIMIT 1$/i.test(x.query.trim())); return q.flatMap(({ query, values }) => sql.db.prepare(`EXPLAIN QUERY PLAN ${query}`).all(...values).map((r) => r.detail)).filter((d) => /^SCAN (?!CONSTANT|sqlite_sequence)/.test(d)); };
  const add = scans(() => s.add(req({ scope: 'claude', tool: 'save_working_state', project: 'p7' }), DAY + 5 * 86400e3));
  ok(add.length === 0, 'add goes through no whole table', add);
  const cnt = scans(() => s.count());
  ok(cnt.length === 0, 'count goes through no whole table', cnt);
  for (let i = 0; i < 20; i++) s.add(req({ brain: 'b2', app: 'chatgpt' }), DAY + 6 * 86400e3 + i);
  const one = scans(() => s.search(['body'], { brain: 'b2', limit: 5 }));
  ok(one.length === 0 && s.search(['body'], { brain: 'b2', limit: 5 }).length === 5, 'search in one brain goes through no whole table', one);
}

section('§7 the time handed in, and long words');
{
  const { sql, s } = fresh(); s.add(req(), DAY);
  const changes = () => sql.db.prepare('SELECT total_changes() AS c').get().c; const before = changes();
  const LAST = Date.parse('9999-12-31T23:59:59.999Z');
  const bad = [null, undefined, true, false, '2026-12-20', String(DAY), NaN, Infinity, -Infinity, -1, LAST + 1, 1e15, -1e15, {}];
  const passes = (fn) => bad.filter((now) => { try { fn(now); return true; } catch { return false; } }).map(String);
  const add = passes((now) => s.add(req(), now)), take = passes((now) => s.take({ by: 'aaaaaa' }, now));
  ok(add.length === 0 && take.length === 0 && changes() === before, 'a time that is no number, or outside the years 1970 to 9999, throws and writes nothing', { add, take, written: changes() - before });
  const edge = fresh().s;
  ok(edge.add(req(), 0).n === 1 && edge.add(req(), LAST).n === 2 && eq(edge.waiting().map((x) => x.at), ['1970-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z']), 'the first and the last millisecond of those years are taken');
}
{
  const { s } = fresh(); const a = 'a'.repeat(99);
  s.add(req({ body: `${a}\u010d` }), DAY); s.add(req({ body: `${a}c` }), DAY + 1);
  const found = s.search([`${a}c\u030c`]).map((x) => x.n);
  ok(eq(found, [1]), 'a word of 100 characters that ends in c and a separate caron finds č, not c', found);
}
done();
