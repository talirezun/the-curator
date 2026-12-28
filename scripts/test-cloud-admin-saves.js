#!/usr/bin/env node
/**
 * test-cloud-admin-saves.js: cloud/worker/admin-saves.js, what the owner's computer may ask of the kept saves.
 *
 *   §1  the file, and the two small answers saves.js gives for it
 *   §2  hear: when a published list lets saves go, and when it does not
 *   §3  recording: the switch per app
 *   §4  take: letting go first, then in order, to one computer at a time
 *   §5  count
 *   §6  by chance against a simple model
 *
 * With the real saves.js and gate.js over Node's own SQLite in the shape of Cloudflare's SqlStorage. Offline, invented data.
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
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.message)); done(); });

let M = null, S = null, G = null;
try {
  M = await import('../cloud/worker/admin-saves.js'); S = await import('../cloud/worker/saves.js'); G = await import('../cloud/worker/gate.js');
} catch (err) { ok(false, 'cloud/worker/admin-saves.js can be loaded, with saves.js and gate.js', err.message.split('\n')[0]); done(); }
let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch { console.log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }

/** SqlStorage over node:sqlite, with its refusals. */
function memorySql() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    exec(query, ...values) {
      if (values.some((v) => v === undefined || typeof v === 'boolean' || (v && typeof v === 'object'))) throw new Error('SqlStorage takes null, numbers, text and bytes only');
      if (/\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b/i.test(query) || /;\s*\S/.test(query)) throw new Error('one statement in one exec(), no transaction statements');
      const list = db.prepare(query).all(...values).map((r) => ({ ...r }));
      return { toArray: () => list, one: () => { if (list.length !== 1) throw new Error(`one(): ${list.length} rows`); return list[0]; }, [Symbol.iterator]: () => list[Symbol.iterator]() };
    },
  };
}
const T0 = Date.parse('2026-12-20T10:00:00Z');
const SERVER = 'curator-abc123';
const A = '0a1b2c3d', B = 'b0b1b2b3';
const sha = (n) => n.toString(16).padStart(64, '0');
function fresh(o = {}) {
  const sql = o.sql || memorySql();
  const saves = S.openSaves(sql); const gate = G.openGate(sql, saves);
  return { sql, saves, gate, m: M.openAdminSaves({ saves, gate, server: SERVER }) };
}
/** `n` saves, the sha of number k is sha(k). */
function fill(w, n, o = {}) {
  for (let i = 0; i < n; i++) {
    const k = w.saves.count().highest + 1;
    const r = w.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: 'deadbeef', project: 'acme', scope: null, sha: sha(k), body: `{"title":"page ${k}"}`, ...o }, T0 + k * 1000);
    if (!r.ok) throw new Error(r.reason);
  }
}
const man = (through, o = {}, domains = ['articles', 'work']) => ({ list_domains: { domains }, cloud: { v: 1, server: SERVER, through, sha: sha(through), brains: {}, handoffs: [], ...o } });
const left = (w) => w.saves.waiting().map((r) => r.n).join();
const dump = (sql) => JSON.stringify(['saves', 'today', 'meta', 'brains', 'sqlite_sequence'].map((t) => sql.db.prepare(`SELECT * FROM ${t}`).all()));

section('§1 the files');
{
  const code = readFileSync(path.join(ROOT, 'cloud/worker/admin-saves.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/^export\s+default\b/m.test(code) && !/\bimport\s*\(/.test(code) && !/^import\s+(?!\{)/m.test(code), 'named imports and exports only (scripts/build-cloud.mjs)');
  ok(!/Date\.now\s*\(|new\s+Date\s*\(\s*\)|\bconsole\b|\bMath\.random\b|\bcrypto\b|\bprocess\b|\bfetch\s*\(/.test(code), 'no clock, no chance, no network, nothing printed');
  const w = fresh();
  ok(w.saves.count().highest === 0 && w.saves.count().settled === 0 && w.saves.shaOf(1) === null, 'saves.js: count() says that no number was given and none has left; no save there');
  fill(w, 3);
  ok(w.saves.count().highest === 3 && w.saves.shaOf(2) === sha(2) && [0, 4, -1, 1.5, '2', null, undefined].every((n) => w.saves.shaOf(n) === null), 'saves.js: the highest number, and the sha of one that waits');
  w.saves.settle(3);
  ok(w.saves.count().highest === 3 && w.saves.count().settled === 3 && w.saves.shaOf(2) === null, 'saves.js: the highest number stays when all have left, and count() says up to which that is');
  let threw = 0; for (const server of ['', null, undefined, 7]) { try { M.openAdminSaves({ saves: w.saves, gate: w.gate, server }); } catch { threw++; } }
  ok(threw === 4, 'without the name of this server nothing is opened');
}

section('§2 hear');
{
  const w = fresh(); fill(w, 5);
  ok(w.m.hear(man(2)) === true && left(w) === '3,4,5', 'up to the number the list names, they leave', left(w));
  ok(w.m.hear(man(2)) === true && w.m.hear(man(1)) === false && left(w) === '3,4,5', 'the same list again; an older one');
  ok(w.m.hear(man(5)) === true && left(w) === '' && w.m.hear(man(5)) === true, 'all of them; and again when nothing is left to compare with');
  fill(w, 1);
  ok(w.saves.waiting()[0].n === 6 && w.m.hear(man(6)) === true && left(w) === '', 'the next one has the next number');
}
{
  const bad = {
    'no list at all': null, 'a text': 'x', 'a list without the part': { list_domains: { domains: ['work'] } },
    'another server': man(3, { server: 'curator-ffffff' }), 'no server': man(3, { server: undefined }), 'a newer form': man(3, { v: 2 }),
    'no sha': man(3, { sha: undefined }), 'an empty sha': man(3, { sha: '' }), 'the sha of the save before': man(3, { sha: sha(2) }), 'the sha in capitals': man(3, { sha: sha(3).toUpperCase().replace('3', 'A') }),
    'a number never given': man(6), 'a very large number': man(Number.MAX_SAFE_INTEGER), 'a number as text': man(3, { through: '3' }), 'half a number': man(3, { through: 2.5 }), 'below nothing': man(3, { through: -1 }),
    'no brains': man(3, { brains: undefined }), 'brains as a list': man(3, { brains: [] }), 'the part as a list': { list_domains: { domains: [] }, cloud: [man(3).cloud] },
  };
  const wrong = [];
  for (const [name, m] of Object.entries(bad)) { const w = fresh(); fill(w, 5); let r; try { r = w.m.hear(m); } catch (e) { r = e.message; } if (r !== false || left(w) !== '1,2,3,4,5') wrong.push([name, r, left(w)]); }
  ok(wrong.length === 0, `${Object.keys(bad).length} lists that prove nothing: no save leaves, nothing throws`, wrong);
  const w = fresh(); fill(w, 5); w.saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: 'x', project: 'x', scope: null, sha: null, body: '{}' }, T0);
  ok(w.m.hear(man(6, { sha: null })) === false && w.m.hear(man(6, { sha: undefined })) === false && left(w) === '1,2,3,4,5,6', 'a save that was kept without a sha is never matched by a list without one');
}
{
  const w = fresh(); fill(w, 5);
  const listed = { handoffs: [{ domain: 'work', project: 'site' }] };
  w.gate.setRecording('claude', true);
  const note = { app: 'claude', tool: 'save_working_state', domain: 'work', project: 'site', scope: 'claude' };
  w.m.hear(man(4, { ...listed, sha: sha(1) }));
  ok(w.gate.admit(note).ok === false && left(w) === '1,2,3,4,5', 'a list made for another store: the gate learns no project from it either');
  w.m.hear(man(4, listed));
  ok(w.gate.admit(note).ok === true && left(w) === '5', 'the right one: its projects count, and up to 4 all leave');
  w.m.hear({ list_domains: { domains: ['new-at-home'] } });
  w.m.hear(man(4, { server: 'curator-ffffff', handoffs: [] }, ['also-new']));
  const names = ['new-at-home', 'also-new', 'articles'].map((d, i) => w.gate.start({ id: `a000000${i}`, name: d, slug: d, project: d, brief: 'x', sha: 'x', app: 'claude' }, T0).slug);
  ok(names.join() === 'new-at-home-2,also-new-2,articles-2' && w.gate.admit(note).ok === true, 'any list may add a name from home; none of these took one away', names);
}

{
  const w = fresh(); fill(w, 5); const heard = []; const spy = { ...w.gate, learn: (...a) => { heard.push(a); return w.gate.learn(...a); } }; const m = M.openAdminSaves({ saves: w.saves, gate: spy, server: SERVER });
  m.hear(man(2)); m.hear({ list_domains: { domains: ['work'] } }); m.count(man(9)); m.take({ by: A }, man(3), T0);
  ok(heard.length === 4 && heard.every((a) => a[1] === SERVER && a[2] === 5), 'the gate is always told the highest number this server gave: without it, it believes a list that names a far too high one', heard.map((a) => a[2]));
}

section('§3 recording');
{
  const w = fresh();
  ok(JSON.stringify(w.m.recording(undefined, null).recording) === '{"claude":false,"chatgpt":false}', 'asked without a change: off at first');
  const early = w.m.recording({ claude: true }, null);
  ok(early.ok === false && early.error === 'names-unknown' && w.gate.recording().claude === false, 'on, before any list with the names from home was read: refused, or a new brain could take one of them', early);
  ok(w.m.recording({ claude: true }, { list_domains: { domains: ['work', 7] } }).error === 'names-unknown' && w.m.recording({ claude: true }, { list_domains: {} }).error === 'names-unknown', 'a damaged list of names is none');
  const on = w.m.recording({ claude: true }, { list_domains: { domains: ['work'] } });
  ok(on.ok && on.recording.claude === true && on.recording.chatgpt === false && on.server === SERVER, 'on for one app, with the names in the same call', on);
  ok(w.m.recording({ chatgpt: true }, null).recording.chatgpt === true && w.m.recording({ claude: false }, null).recording.claude === false, 'heard once is enough; off needs no list at all');
  const before = dump(w.sql);
  const bad = [{}, [], null, 'claude', { claude: 'true' }, { claude: 1 }, { claude: true, gemini: true }, { chatgpt: false, claude: null }, JSON.parse('{"__proto__":true}')];
  const r = bad.map((c) => w.m.recording(c, null));
  ok(r.every((x) => x.ok === false && x.error === 'bad-request') && dump(w.sql) === before, 'half understood is not done: nothing changes, also when the first part was right', r);
  const v = fresh(); v.m.recording({ claude: true }, { list_domains: { domains: [] } });
  ok(v.gate.recording().claude === true, 'an owner without a single domain has a list too: an empty one');
}

section('§4 take');
{
  const w = fresh(); fill(w, 6);
  const a = w.m.take({ by: A }, null, T0);
  ok(a.ok && a.saves.map((s) => s.n).join() === '1,2,3,4,5,6' && a.more === false && a.heard === false && a.settled === 0 && a.highest === 6 && a.server === SERVER, 'GitHub did not answer: they are handed out, and the answer says that no list was heard', { ...a, saves: a.saves && a.saves.length });
  ok(Object.keys(a.saves[1]).sort().join() === 'app,at,body,brain,n,project,scope,sha,tool' && a.saves[1].body === '{"title":"page 2"}' && a.saves[1].sha === sha(2), 'each with what the computer needs, and nothing of who took it before', a.saves[1]);
  const b = w.m.take({ by: B }, null, T0 + 5000);
  ok(b.ok && !b.saves && b.held.by === A && b.held.count === 6 && b.held.last === 6 && b.held.since === '2026-12-20T10:00:00.000Z', 'another computer: who has them, since when, how many, up to which', b);
  const c = w.m.take({ by: B, after: 4 }, man(4), T0 + 6000);
  ok(c.held && c.held.count === 2 && c.settled === 4 && c.heard === true, 'what the list lets go is no longer held', c);
  const d = w.m.take({ by: B }, man(6), T0 + 7000);
  ok(!d.held && d.saves.length === 0 && d.more === false && d.settled === 6, 'the first computer has sent them: LETTING GO COMES FIRST, so nothing is held and nothing comes twice', d);
  fill(w, 3); w.m.take({ by: A }, null, T0);
  const f = w.m.take({ by: B, after: 7, force: true }, null, T0 + 1);
  ok(f.saves.map((s) => s.n).join() === '8,9' && w.m.take({ by: A }, null, T0 + 2).held.by === B, 'by force, after a number: from there on they are this computer\'s', f);
}
{
  const w = fresh(); fill(w, 7, { body: 'x'.repeat(200 * 1024) });
  const got = []; let after = 0, rounds = 0, r;
  do { r = w.m.take({ by: A, after }, null, T0 + rounds); got.push(...r.saves.map((s) => s.n)); after = got.at(-1); rounds++; } while (r.more && rounds < 20);
  ok(got.join() === '1,2,3,4,5,6,7' && rounds === 4, 'large ones come in pieces, in order, each once', [got, rounds]);
}
{
  const w = fresh(); fill(w, 3); const before = dump(w.sql);
  const bad = [null, {}, { by: '' }, { by: 'My MacBook' }, { by: '../x' }, { by: 7 }, { by: A, after: -1 }, { by: A, after: '2' }, { by: A, after: 1.5 }, { by: A, after: null }, { by: A, force: 'yes' }, { by: A, force: 1 }];
  const r = bad.map((q) => w.m.take(q, null, T0));
  ok(r.every((x) => x.ok === false && x.error === 'bad-request') && dump(w.sql) === before, 'a request that is not understood hands out nothing and marks nothing', r.map((x) => x.error || x));
  const far = w.m.take({ by: A, after: 4 }, null, T0);
  ok(far.ok === false && far.error === 'after-unknown' && far.highest === 3 && w.m.take({ by: A, after: 3 }, null, T0).saves.length === 0, 'after a number this server never gave: said, or a computer that knew another store would believe that nothing waits', far);
}

section('§5 count');
{
  const w = fresh(); w.m.recording({ claude: true }, { list_domains: { domains: [] } });
  const none = w.m.count(null);
  ok(none.ok && none.saves === 0 && none.bytes === 0 && none.oldest === null && none.heldBy === null && none.settled === 0 && none.highest === 0 && none.recording.claude === true, 'nothing waits', none);
  fill(w, 4); w.m.take({ by: A }, null, T0);
  const c = w.m.count(man(3));
  ok(c.saves === 1 && c.settled === 3 && c.highest === 4 && c.heard === true && c.heldBy === A && c.oldest === c.newest && c.server === SERVER, 'counting lets go first too: without it Remove would never see 0', c);
  const mine = dump(w.sql); w.m.count(man(3)); w.m.count(null); w.m.count(man(4, { sha: sha(1) }));
  ok(dump(w.sql) === mine, 'asking again changes nothing');
}

section('§6 by chance against a simple model');
{
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  const t = Date.now(); let wrong = null, steps = 0, let_go = 0;
  for (let round = 0; round < 60 && !wrong; round++) {
    const w = fresh(); const model = { rows: [], highest: 0, settled: 0, lastThrough: 0 };
    for (let i = 0; i < 40 && !wrong; i++) {
      steps++; const did = rnd(5); let list = null, expectHeard = false;
      if (did > 0 && rnd(3) > 0) {
        const n = rnd(model.highest + 3); const how = rnd(7);
        list = man(n, how === 0 ? { server: 'curator-000000' } : how === 1 ? { sha: sha(n + 1) } : how === 2 ? { v: 0 } : how === 3 ? { sha: undefined } : {});
        const known = n <= model.highest && n >= model.lastThrough && how !== 0 && how !== 2;
        expectHeard = known && (n <= model.settled || (how !== 1 && how !== 3));
        if (expectHeard) { model.lastThrough = n; if (n > model.settled) { let_go += n - model.settled; model.settled = n; model.rows = model.rows.filter((r) => r.n > n); } }
      }
      let got, want;
      if (did === 0) { fill(w, 1); model.highest++; model.rows.push({ n: model.highest, by: null }); got = want = 0; }
      else if (did === 1) { got = w.m.hear(list); want = expectHeard; }
      else if (did === 2) { const c = w.m.count(list); got = [c.heard, c.saves, c.settled, c.highest, c.heldBy]; want = [expectHeard, model.rows.length, model.settled, model.highest, (model.rows.find((r) => r.by) || { by: null }).by]; }
      else {
        const by = [A, B][rnd(2)], after = rnd(model.highest + 1), force = rnd(4) === 0;
        const r = w.m.take({ by, after, force }, list, T0 + i);
        const other = force ? null : model.rows.find((x) => x.by && x.by !== by);
        got = r.held ? ['held', r.held.by, r.held.last] : r.saves.map((s) => s.n);
        if (other) want = ['held', other.by, model.rows.filter((x) => x.by === other.by).at(-1).n];
        else { const part = model.rows.filter((x) => x.n > after); want = part.map((x) => x.n); for (const x of part) x.by = by; }
      }
      if (JSON.stringify(got) !== JSON.stringify(want) || left(w) !== model.rows.map((r) => r.n).join()) wrong = { round, i, did, got, want, there: left(w), model: model.rows.map((r) => r.n) };
    }
  }
  ok(!wrong && let_go > 100, `${steps} steps, ${let_go} saves let go: never one that no right list named`, wrong || let_go);
  ok(Date.now() - t < 2000, 'in under two seconds', Date.now() - t);
}
done();
