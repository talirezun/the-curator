#!/usr/bin/env node
/**
 * test-cloud-take.js: src/brain/cloud-take.js, how the saves come from the server to this computer, a piece at a time.
 *
 *   §1  all of them, in order, each kept before the next piece is asked for
 *   §2  what is here or on GitHub is not asked for again
 *   §3  marked by another computer: held, by force, and by itself when GitHub has them all
 *   §4  answers that are none; the time is up
 *   §5  by chance: two computers, stops, a dumb count
 *
 * With the server's real store, gate and answers over Node's own SQLite. Offline, invented data.
 */
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.message)); done(); });
let M = null, S, G, AD;
try { M = await import('../src/brain/cloud-take.js'); } catch (err) { ok(false, 'src/brain/cloud-take.js can be loaded', err.message.split('\n')[0]); done(); }
S = await import('../cloud/worker/saves.js'); G = await import('../cloud/worker/gate.js'); AD = await import('../cloud/worker/admin-saves.js');
let DatabaseSync; try { ({ DatabaseSync } = await import('node:sqlite')); } catch { console.log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }
function memorySql() {
  const db = new DatabaseSync(':memory:');
  return { exec(q, ...v) { const list = db.prepare(q).all(...v).map((r) => ({ ...r })); return { toArray: () => list, one: () => list[0], [Symbol.iterator]: () => list[Symbol.iterator]() }; } };
}

const SERVER = 'curator-abc123', A = '0a1b2c3d', B = 'b0b1b2b3', T0 = Date.parse('2026-12-20T10:00:00Z');
const sha = (n) => n.toString(16).padStart(64, '0');
/** The person's server, as the app reaches it: `ask(action, json)` → { ok, status, body }. */
function serverOf() {
  const sql = memorySql(); const saves = S.openSaves(sql); const gate = G.openGate(sql, saves); const admin = AD.openAdminSaves({ saves, gate, server: SERVER });
  let day = 0;
  const w = { saves, asked: [], manifest: null, bend: null,
    fill(n, size = 20) { day++; for (let i = 0; i < n; i++) { const k = saves.count().highest + 1; const r = saves.add({ app: 'claude', tool: 'compile_to_wiki', brain: 'deadbeef', project: 'acme', scope: null, sha: sha(k), body: JSON.stringify({ title: `page ${k}`, x: 'x'.repeat(size) }) }, T0 + day * 86400000); if (!r.ok) throw new Error(r.reason); } },
    onGitHub(through) { this.manifest = { list_domains: { domains: [] }, cloud: { v: 1, server: SERVER, through, sha: sha(through), brains: {}, handoffs: [] } }; },
    ask: async (action, json) => { w.asked.push([action, json]); let body = action === 'savesCount' ? admin.count(w.manifest) : action === 'savesTake' ? admin.take(json, w.manifest, T0) : null; body = body && JSON.parse(JSON.stringify(body)); if (w.bend) { const r = w.bend(action, json, body, w.asked.length); if (r !== undefined) return r; } return { ok: !!body, status: body ? 200 : 404, body }; },
  };
  return w;
}
/** The saves on this computer (cloud-unsent.js), as far as this piece uses it. */
function box(start = []) { const m = new Map(start.map((n) => [n, { n }])); return { m, refuse: null, async list() { return [{ server: 'curator-000000', n: 1 }, ...[...m.keys()].sort((a, b) => a - b).map((n) => ({ server: SERVER, n }))]; }, async keep(server, saves) { if (server !== SERVER) throw new Error('wrong server'); if (this.refuse) throw Object.assign(new Error('x'), { code: this.refuse }); for (const s of saves) m.set(s.n, s); return saves.length; } }; }
const nums = (b) => [...b.m.keys()].sort((x, y) => x - y).join();
const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const go = (w, unsent, o = {}) => M.takeSaves({ ask: w.ask, unsent, server: SERVER, by: A, proven: 0, ...o });
const takes = (w) => w.asked.filter(([a]) => a === 'savesTake').map(([, j]) => j);
/** The other computer takes one piece (saves 1 to 4) and stops. */
const other = async (w) => { let t = 0; await go(w, box(), { by: B, until: 1, now: () => t++ }); w.asked.length = 0; };
const BIG = 120 * 1024;

section('§1 all of them');
{
  const w = serverOf(); w.fill(12, BIG); const u = box(); const seen = []; const keep = u.keep.bind(u); u.keep = async (s, l) => { seen.push(takes(w).length); return keep(s, l); };
  const r = await go(w, u);
  ok(r.ok && r.took === 12 && r.more === false && r.held === null && nums(u) === range(1, 12).join() && takes(w).length === 3, '12 saves of 120 KB in three pieces', [r, takes(w)]);
  ok(seen.join() === '1,2,3', 'each piece is kept before the next one is asked for: a stop in between loses no text', seen);
  ok(u.m.get(3).body.includes('page 3') && u.m.get(3).sha === sha(3) && takes(w).every((j) => j.by === A && j.force === false), 'whole, as the server gave them, under this computer’s name');
  const e = serverOf(); const q = await go(e, box()); ok(q.ok && q.took === 0 && q.more === false && e.asked.length === 1, 'nothing waits: one small question, nothing is marked', e.asked);
  const g = serverOf(); g.fill(3); g.onGitHub(3); const z = await go(g, box(), { proven: 3 }); ok(z.ok && z.took === 0 && g.saves.count().saves === 0, 'all stand on GitHub: they leave the server, none comes');
}

section('§2 not twice');
{
  const w = serverOf(); w.fill(9); const u = box([1, 2, 3, 4]); const r = await go(w, u);
  ok(r.took === 5 && takes(w)[0].after === 4 && nums(u) === range(1, 9).join(), 'four are here from a press that was stopped: only the rest is asked for', takes(w));
  const h = serverOf(); h.fill(9); const v = box([1, 2, 5, 6]); await go(h, v);
  ok(takes(h)[0].after === 2 && nums(v) === range(1, 9).join(), 'A HOLE IN WHAT IS HERE: asked from the hole on, never from the highest number; 3 and 4 would stay on the server and stop the number for ever', takes(h));
  const p = serverOf(); p.fill(9); const x = box([6]); await go(p, x, { proven: 5 });
  ok(takes(p)[0].after === 6 && nums(x) === '6,7,8,9', 'what GitHub proves is not asked for, also when the server has not heard it yet', takes(p));
  const s = serverOf(); s.fill(9); s.onGitHub(4); const y = box(); await go(s, y); ok(takes(s)[0].after === 4 && nums(y) === '5,6,7,8,9', 'nor what has left the server', takes(s));
  const f = serverOf(); f.fill(3); const full = await go(f, box([1, 2, 3])); ok(full.ok && full.took === 0 && full.more === false && takes(f).length === 0, 'all are here: nothing is asked for');
}

{
  // The server's "no more" is not enough: a number that did not come is missing here.
  for (const [name, cut] of [['in the middle', (l) => [l[0], l[1], l[3], l[4]]], ['at the start', (l) => l.slice(1)], ['at the end', (l) => l.slice(0, 4)], ['all', () => []]]) {
    const w = serverOf(); w.fill(5); w.bend = (a, j, b) => (a === 'savesTake' ? { ok: true, status: 200, body: { ...b, saves: cut(b.saves), more: false } } : undefined);
    const u = box(); const r = await go(w, u); const first = nums(u); w.bend = null; w.asked.length = 0; const q = await go(w, u); const hole = range(1, 6).find((n) => !first.split(',').includes(String(n))) - 1;
    ok(r.ok && r.more === true && takes(w)[0].after === hole && q.more === false && nums(u) === '1,2,3,4,5', `A PIECE THAT LACKS A NUMBER (${name}), and “no more” with it: never “that is all”; the next press asks from the hole`, [r, takes(w), q]);
  }
  const w = serverOf(); w.fill(12, BIG); w.bend = (a, j, b, n) => { if (n === 2) w.onGitHub(8); }; const u = box(); const r = await go(w, u);
  ok(r.took === 8 && r.more === false && nums(u) === '1,2,3,4,9,10,11,12', 'what leaves the server between two pieces stands on GitHub: no hole', [r, nums(u)]);
  const fresh = serverOf(); fresh.fill(2); fresh.bend = (a, j, b) => (a === 'savesTake' ? { ok: true, status: 200, body: { ...b, highest: 3 } } : undefined); const fr = await go(fresh, box()); ok(fr.took === 2 && fr.more === true, 'a save that came in during the press, and is not in the piece: “more”', fr);
  const many = serverOf(); many.fill(1); const m = box(); m.list = async () => Array.from({ length: 200000 }, (_, i) => ({ server: SERVER, n: i + 1 })); const z = await go(many, m).catch((e) => e.message); ok(z.ok === false && z.why === 'other-store', 'very many saves are here: an answer, no error', z);
}

section('§3 another computer');
{
  const w = serverOf(); w.fill(12, BIG); await other(w); const u = box(); const r = await go(w, u);
  ok(r.ok && r.held && r.held.by === B && r.held.count === 4 && r.held.last === 4 && typeof r.held.since === 'string' && r.took === 0 && r.more === true && nums(u) === '', 'taken by the other computer and not backed up: this one takes nothing and says who, how many, since when', r);
  w.asked.length = 0; const f = await go(w, u, { force: true });
  ok(f.took === 12 && f.held === null && takes(w).length === 3 && takes(w).every((j) => j.force === true) && nums(u) === range(1, 12).join(), '“Make them here”: BY FORCE WITH EVERY PIECE, from the first one on', takes(w).map((j) => [j.after, j.force]));
  const o = await go(w, box(), { by: B }); ok(o.held && o.held.by === A, 'then they are this computer’s');
}
{
  const w = serverOf(); w.fill(12, BIG); await other(w); const u = box(); const r = await go(w, u, { proven: 4 });
  ok(r.held === null && r.took === 8 && nums(u) === range(5, 12).join() && takes(w).map((j) => j.force).join() === 'false,true,true', 'GitHub has everything the other one took: it goes on after that, without a word', takes(w));
  const v = serverOf(); v.fill(12, BIG); await other(v); const q = await go(v, box(), { proven: 3 });
  ok(q.held && q.held.last === 4 && takes(v).every((j) => j.force === false), 'one of them is not on GitHub: held, and never by force on its own', takes(v));
  const d = serverOf(); d.fill(12, BIG); await other(d); const dq = await go(d, box([1, 2, 3, 4]), { proven: 3 }); ok(dq.held && dq.took === 0 && takes(d).every((j) => j.force === false), 'WHAT LIES ON THIS DISK PROVES NOTHING: they are here, but 4 is not on GitHub: held', [dq, takes(d)]);
  const m = serverOf(); m.fill(12, BIG); m.bend = (a, j, b, n) => (n === 3 ? { ok: true, status: 200, body: { ok: true, server: SERVER, heard: false, settled: 0, highest: 12, held: { by: B, since: 'x', count: 1, last: 12 } } } : undefined);
  const x = box(); const y = await go(m, x); ok(y.ok && y.held && y.held.by === B && y.took === 4 && nums(x) === '1,2,3,4', 'the other one takes over in the middle: what came stays here, and it is said', y);
  const l = serverOf(); l.fill(3); l.bend = (a, j, b) => (a === 'savesTake' ? { ok: true, status: 200, body: { ...b, saves: undefined, held: { by: B, since: 'x', count: 1, last: 0 } } } : undefined);
  const z = await Promise.race([go(l, box()), new Promise((res) => { setTimeout(() => res({ endless: true }), 2000).unref(); })]); ok(z.held && takes(l).length === 2, '“held” although it was asked by force: said, not asked for ever', [z, takes(l).length]);
}

section('§4 no answer, a wrong one, no time');
{
  const wrong = [];
  const good = (o) => (b) => ({ ok: true, status: 200, body: { ...b, ...o } }); const none = (status) => () => ({ ok: false, status, body: null });
  const cases = [
    ['offline at once', 1, none(0), 'no-answer', 0], ['offline at the second piece', 3, none(0), 'no-answer', 4],
    ['the key is not right', 1, none(401), 'no-answer', 0], ['another server', 1, good({ server: 'curator-ffffff' }), 'other-server', 0], ['another server at a piece', 2, good({ server: 'curator-ffffff' }), 'other-server', 0],
    ['no list', 2, good({ saves: undefined }), 'bad-answer', 0], ['nothing, but more', 2, good({ saves: [], more: true }), 'bad-answer', 0], ['no word about more', 2, good({ more: undefined }), 'bad-answer', 0],
    ['an older piece again', 3, (b) => good({ saves: [{ ...b.saves[0], n: 1 }] })(b), 'bad-answer', 4], ['in the wrong order, in second place', 2, (b) => good({ saves: [b.saves[0], b.saves[2], b.saves[1]] })(b), 'bad-answer', 0], ['a save that is none', 2, (b) => good({ saves: [b.saves[0], null] })(b), 'bad-answer', 0],
    ['a number the server never gave', 2, (b) => good({ saves: [b.saves[0], { ...b.saves[1], n: 900 }], more: false })(b), 'bad-answer', 0], ['the same in the second piece', 3, (b) => good({ saves: [{ ...b.saves[0], n: 13 }], more: false })(b), 'bad-answer', 4], ['fewer numbers than before', 3, good({ saves: [], more: false, highest: 4 }), 'other-store', 4],
    ['refused', 2, () => ({ ok: true, status: 200, body: { ok: false, error: 'bad-request', server: SERVER } }), 'no-answer', 0], ['its numbers are smaller than what is known here', 2, () => ({ ok: true, status: 200, body: { ok: false, error: 'after-unknown', server: SERVER, settled: 0, highest: 0 } }), 'other-store', 0],
    ['no numbers', 1, good({ highest: undefined }), 'bad-answer', 0], ['a number as text', 1, good({ settled: '0' }), 'bad-answer', 0],
  ];
  for (const [name, n, make, why, took] of cases) { const w = serverOf(); w.fill(12, BIG); w.bend = (a, j, b, k) => (k === n ? make(b) : undefined); const u = box(); let r; try { r = await go(w, u); } catch (e) { r = { threw: e.message }; } if (r.ok !== false || r.why !== why || r.took !== took || u.m.size !== took || w.asked.length !== n) wrong.push([name, r, u.m.size, w.asked.length]); }
  ok(wrong.length === 0, `${cases.length} answers that are none: it stops at once, says why, and what was kept before stays`, wrong);
  const nine = serverOf(); nine.fill(5); nine.bend = (a, j, b) => (a === 'savesTake' ? good({ saves: b.saves.map((x, i) => (i === 4 ? { ...x, n: 900 } : x)) })(b) : undefined); const bx = box(); await go(nine, bx); nine.bend = null; const later = await go(nine, bx); ok(later.ok && later.more === false && nums(bx) === '1,2,3,4,5', 'and after such an answer the next press goes on as if nothing had been', [later, nums(bx)]);
  const w = serverOf(); w.bend = none(401); const r401 = await go(w, box()); ok(r401.status === 401, 'the status goes along (a key that is not right is no “offline”)', r401);
  const t = serverOf(); t.fill(2); const o = await go(t, box(), { proven: 5 }); ok(o.ok === false && o.why === 'other-store' && takes(t).length === 0, 'GitHub proves more than this server ever gave: another store under the same name. Nothing is taken as “known”', o);
  const u = box(); u.refuse = 'text-damaged'; const k = serverOf(); k.fill(12, BIG); const d = await go(k, u); ok(d.ok === false && d.why === 'text-damaged' && d.took === 0 && takes(k).length === 1, 'a piece that could not be kept: no next one is asked for', d);
  let clock = 0; const l = serverOf(); l.fill(30, BIG); const x = box(); const y = await go(l, x, { until: 2, now: () => clock++ }); ok(y.ok && y.more === true && y.held === null && y.took === 8 && x.m.size === 8, 'the time is up: it stops between two pieces and says that more wait', y);
  let threw = 0; for (const o2 of [{ ask: null }, { unsent: null }, { server: '' }, { by: undefined }, { proven: undefined }, { proven: '3' }, { proven: -1 }, { force: 'yes' }]) { try { await go(serverOf(), box(), o2); } catch (e) { if (e instanceof TypeError) threw++; } } ok(threw === 8, 'something not handed in: it throws, and `proven` is never guessed', threw);
}

section('§5 by chance');
{
  let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; }; const wrong = []; let rounds = 0; const t0 = Date.now();
  for (let i = 0; i < 300; i++) {
    const w = serverOf(); const boxes = { [A]: box(), [B]: box() }; let proven = 0, highest = 0;
    for (let s = 0; s < 8; s++) {
      rounds++; const by = rnd(2) ? A : B; const k = rnd(5);
      if (k === 0) { const n = 1 + rnd(6); w.fill(n, (60 + rnd(200)) * 1024); highest += n; continue; }
      // One computer backs up: everything it has without a hole from `proven` on stands on GitHub then.
      if (k === 1) { let p = proven; while (boxes[by].m.has(p + 1)) p++; proven = p; if (proven && rnd(2)) w.onGitHub(proven); continue; }
      const stopAt = rnd(4); w.asked.length = 0; w.bend = stopAt ? (a, j, b, n) => (n > stopAt ? { ok: false, status: 0, body: null } : undefined) : null; const force = rnd(3) === 0; const before = boxes[by].m.size;
      const r = await go(w, boxes[by], { by, proven, force }); w.bend = null;
      const missing = range(proven + 1, highest).filter((n) => !boxes[by].m.has(n));
      if (boxes[by].m.size - before > r.took || (r.ok && !r.held && (r.more === (missing.length < 1))) || (r.ok && !r.held && !r.more && missing.length)) wrong.push([i, s, r, proven, highest, nums(boxes[by])]);
    }
    const last = await go(w, boxes[A], { proven, force: true }); if (!last.ok || range(proven + 1, highest).some((n) => !boxes[A].m.has(n))) wrong.push([i, 'end', last]);
  }
  ok(wrong.length === 0, `300 histories of two computers (${rounds} steps): whoever is told “that is all” has every save that GitHub does not have`, wrong.slice(0, 2)); ok(Date.now() - t0 < 60000, `in ${Date.now() - t0} ms`);
}
done();
