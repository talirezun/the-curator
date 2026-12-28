#!/usr/bin/env node
/**
 * test-cloud-gate.js: cloud/worker/gate.js, which app may write where.
 *
 *   §1  the file: named exports the build understands, no clock, no outside text inside a query
 *   §2  the switch per app: off at first, an unknown app never
 *   §3  start: a name once, names from home, 5 a day
 *   §4  admit: pages and briefs only into an open brain started here, handoffs also into listed projects
 *   §5  learn: only this server's, never backwards, closed stays closed
 *   §6  the brief: which one counts, and when the server lets go of it
 *   §7  nothing said by a writer or a damaged manifest opens a door
 *
 * Node's own SQLite in the shape of Cloudflare's SqlStorage; the store's getMeta and setMeta are stood in. Offline, invented data.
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

let M = null;
try { M = await import('../cloud/worker/gate.js'); } catch (err) { ok(false, 'cloud/worker/gate.js can be loaded', err.message.split('\n')[0]); done(); }
let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch { console.log('  - skipped: this Node has no node:sqlite (22.13 or newer)'); process.exit(0); }

/** SqlStorage over node:sqlite, with its refusals. */
function memorySql() {
  const db = new DatabaseSync(':memory:'); const log = [];
  return {
    db, log,
    exec(query, ...values) {
      log.push(query);
      if (values.some((v) => v === undefined || typeof v === 'boolean' || (v && typeof v === 'object'))) throw new Error('SqlStorage takes null, numbers, text and bytes only');
      if (/\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b/i.test(query) || /;\s*\S/.test(query)) throw new Error('one statement in one exec(), no transaction statements');
      const list = db.prepare(query).all(...values).map((r) => ({ ...r }));
      return { toArray: () => list, one: () => { if (list.length !== 1) throw new Error(`one(): ${list.length} rows`); return list[0]; }, [Symbol.iterator]: () => list[Symbol.iterator]() };
    },
  };
}
const T0 = Date.parse('2026-12-20T10:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const SERVER = 'curator-abc123';
/** A gate with both apps allowed, unless told otherwise. */
function fresh({ on = true, sql = memorySql(), meta = new Map() } = {}) {
  const g = M.openGate(sql, { getMeta: (k) => (meta.has(k) ? meta.get(k) : null), setMeta: (k, v) => { if (typeof v !== 'string') throw new TypeError('setMeta takes a text'); meta.set(k, v); } });
  if (on) { g.setRecording('claude', true); g.setRecording('chatgpt', true); }
  return { g, sql, meta };
}
let made = 0;
const hex = () => (++made).toString(16).padStart(8, '0');
const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const st = (name, o = {}) => ({ id: hex(), name, slug: slugOf(name), project: slugOf(name), brief: `# ${name}\n\n## Plan`, sha: `sha-${name}`, app: 'claude', ...o });
const page = (domain, o = {}) => ({ app: 'claude', tool: 'compile_to_wiki', domain, ...o });
const note = (domain, project, o = {}) => ({ app: 'claude', tool: 'save_working_state', domain, project, scope: 'claude', ...o });
const man = (domains, cloud) => ({ list_domains: { domains }, ...(cloud ? { cloud: { v: 1, server: SERVER, through: 0, brains: {}, handoffs: [], ...cloud } } : {}) });
const why = (r) => (r.ok ? 'ok' : r.reason);

section('§1 the file');
{
  const code = readFileSync(path.join(ROOT, 'cloud/worker/gate.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/^export\s+default\b/m.test(code) && !/\bimport\s*\(/.test(code) && !/^import\s+(?!\{)/m.test(code), 'named imports and exports only (scripts/build-cloud.mjs)');
  ok(!/Date\.now\s*\(|new\s+Date\s*\(\s*\)|\bconsole\b|\bMath\.random\b|\bcrypto\b|\bprocess\b/.test(code), 'no clock, no chance, nothing printed');
  const { g, sql } = fresh(); const evil = "x'); DROP TABLE brains; --";
  const r = g.start(st('Acme', { name: evil, brief: evil, sha: evil }), T0);
  g.admit(page(evil)); g.admit(note(evil, evil, { scope: evil })); g.learn(man([evil], { brains: { [r.id]: { slug: evil, open: true, at: iso(T0) } } }), SERVER);
  ok(r.ok && g.brains().length === 1 && sql.log.every((q) => !q.includes(evil)), 'text from outside is always a bound value');
}

section('§2 the switch per app');
{
  const { g, sql, meta } = fresh({ on: false });
  ok(JSON.stringify(g.recording()) === '{"claude":false,"chatgpt":false}' && why(g.start(st('Acme'), T0)) === 'recording-off' && g.brains().length === 0, 'off at first: nothing can be started');
  g.setRecording('claude', true); const a = g.start(st('Acme'), T0);
  ok(a.ok && a.slug === 'acme' && why(g.admit(page('acme'))) === 'ok' && why(g.admit(page('acme', { app: 'chatgpt' }))) === 'recording-off', 'on for one app is not on for the other');
  ok(['', 'curl', 'Claude', null, undefined, '__proto__', 'constructor'].every((app) => { g.setRecording(app, true); return why(g.admit(page('acme', { app }))) === 'recording-off' && why(g.start(st('Other', { app }), T0)) === 'recording-off'; }), 'an app that is not known never records');
  ok(['yes', 1, {}, null, undefined].every((v) => { g.setRecording('chatgpt', v); return g.recording().chatgpt === false; }), 'only `true` switches on');
  const again = fresh({ on: false, sql, meta }).g;
  ok(again.recording().claude === true && again.brains().length === 1, 'opened a second time: the switch and the brains are still there');
  again.setRecording('claude', false);
  ok(why(again.admit(page('acme'))) === 'recording-off' && why(again.admit(note('acme', 'acme'))) === 'recording-off', 'switched off: pages and handoffs are refused at once');
}

section('§3 start');
{
  const { g } = fresh();
  const a = g.start(st('Acme', { id: '0a0b0c0d' }), T0);
  ok(a.ok && a.id === '0a0b0c0d' && a.slug === 'acme' && a.project === 'acme' && !a.already, 'a new brain', a);
  const b = g.start(st('ACME', { app: 'chatgpt', brief: 'another plan' }), T0 + 5);
  ok(b.ok && b.already === true && b.id === a.id && b.app === 'claude' && b.at === iso(T0) && g.brains().length === 1 && g.brains()[0].brief.startsWith('# Acme'), 'the same name again: that project, by whom and when; nothing changed', b);
  ok(g.start(st('Acme!', { slug: 'acme', project: 'acme' }), T0).id === a.id, 'another spelling of the same folder name: that project too');
  ok(why(g.start(st('Con', { slug: null }), T0)) === 'name-unusable' && why(g.start(st('Con', { project: null }), T0)) === 'name-unusable', 'a name that makes no folder name');
  g.learn(man(['articles', 'login']), SERVER);
  const l = g.start(st('Login'), T0);
  ok(l.ok && l.slug === 'login-2' && l.project === 'login', 'a brain at home has the name (second in its list): the new one is login-2, its project keeps its name', l);
  ok(g.start(st('login'), T0).id === l.id, 'asked again: the one that became login-2, not a third');
  const { g: h } = fresh(); h.learn(man(['x', 'x-2', 'x-3', 'x-4', 'x-5', 'x-6', 'x-7', 'x-8', 'x-9']), SERVER);
  ok(why(h.start(st('X'), T0)) === 'name-taken' && h.brains().length === 0, 'up to -9 all taken: name-taken');
  const { g: d } = fresh(); const r = ['A', 'B', 'C', 'D', 'E', 'F'].map((n) => why(d.start(st(n), T0)));
  ok(r.slice(0, 5).every((x) => x === 'ok') && r[5] === 'limit-day' && d.start(st('A'), T0).already === true, 'five new ones a day for an app, and one that is there is still found', r);
  ok(why(d.start(st('F', { app: 'chatgpt' }), T0)) === 'ok' && why(d.start(st('G'), T0 + 86400e3)) === 'ok', 'the other app has its own five; the next UTC day too');
  let threw = 0; for (const id of ['0a0b0c0d', 'xyz', 'ABCDEF01', '', null]) { try { g.start(st(`New ${threw}`, { id }), T0 + 86400e3); } catch { threw++; } }
  ok(threw === 5 && g.brains().length === 2, 'an id that is no id, or is there already: it throws and nothing is written', threw);
}

section('§4 admit');
{
  const { g } = fresh(); g.start(st('First'), T0); const a = g.start(st('Acme'), T0);
  g.learn(man(['articles', 'work'], { handoffs: [{ domain: 'work', project: 'site' }, { domain: 'work', project: 'orch', tasks: { claude: ['T-001'], other: ['T-002'] } }] }), SERVER);
  const p = g.admit(page('acme'));
  ok(p.ok && p.brain === a.id && p.slug === 'acme' && Array.isArray(p.notKept) && p.notKept.length === 0, 'pages into a brain started here (the second one)', p);
  ok(why(g.admit(page('articles'))) === 'not-from-here' && why(g.admit(page('work'))) === 'not-from-here' && why(g.admit(page('work', { project: 'site' }))) === 'not-from-here', 'pages into a brain from home: never, also where handoffs are allowed');
  ok(why(g.admit({ app: 'claude', tool: 'save_project_brief', domain: 'work', project: 'site', base: null })) === 'not-from-here', 'a brief into a project from home: never');
  const h = g.admit(note('work', 'site', { tasks: [{ id: 'T-9', state: 'done' }] }));
  ok(h.ok && h.brain === 'home:work' && h.project === 'site' && h.notKept.length === 0, 'a handoff into a listed project from home; its key is never the id of a brain started here', h);
  ok(why(g.admit(note('work', 'secret'))) === 'not-from-here' && why(g.admit(note('articles', 'site'))) === 'not-from-here' && why(g.admit(note('articles', 'articles'))) === 'not-from-here', 'a project that is not listed: refused; the pair counts, not the project alone');
  const o = g.admit(note('work', 'orch', { tasks: [{ id: 'T-001', state: 'done' }, { id: 'T-002', state: 'done' }] }));
  ok(o.ok && JSON.stringify(o.notKept) === '["T-002"]', 'in a project with a plan only the tasks given to this scope count', o);
  ok(['stranger', 'constructor', '__proto__'].every((scope) => JSON.stringify(g.admit(note('work', 'orch', { scope, tasks: [{ id: 'T-001' }] })).notKept) === '["T-001"]'), 'a scope the plan does not know has none');
  ok(why(g.admit(note('acme', 'acme'))) === 'ok' && why(g.admit(note('acme', 'second'))) === 'not-from-here' && why(g.admit(note('acme', 'first'))) === 'not-from-here', 'in a brain started here only its own project');
  ok(['delete_brain', 'save_foundation', 'start_project', '', null].every((tool) => why(g.admit({ ...page('acme'), tool })) === 'not-from-here'), 'a tool that is none of the three: refused');
  ok([null, undefined, '', 7, {}, ['acme'], 'ACME', ' acme', 'acme/'].every((d) => why(g.admit(page(d))) === 'not-from-here'), 'no brain named, or not exactly: refused, never guessed');
  const e = fresh().g; const id = 'deadbeef'; e.start(st('Mine', { id }), T0); e.learn(man(['deadbeef'], { handoffs: [{ domain: 'deadbeef', project: 'p' }] }), SERVER);
  ok(e.admit(note('deadbeef', 'p')).brain === 'home:deadbeef' && why(e.admit(page('deadbeef'))) === 'not-from-here', 'a home brain named like an id is still the home brain');
}
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  g.learn(man(['work', 'acme']), SERVER);
  const r = g.admit(page('acme')); const row = g.brains()[0];
  ok(why(r) === 'not-from-here' && r.now === 'acme-2' && row.slug === 'acme-2' && row.was === 'acme', 'a home brain of that name appears: the name means the home one, and the writer is told the new name', [r, row]);
  ok(g.admit(page('acme-2')).brain === a.id && why(g.admit(note('acme-2', 'acme'))) === 'ok', 'under the new name it goes on');
  g.learn(man(['work', 'acme']), SERVER);
  ok(g.brains()[0].slug === 'acme-2', 'the same manifest again changes nothing');
  g.learn(man(['work', 'acme'], { handoffs: [{ domain: 'acme', project: 'acme' }] }), SERVER);
  ok(g.admit(note('acme', 'acme')).brain === 'home:acme' && g.admit(note('acme-2', 'acme')).brain === a.id, 'a handoff to the home brain of that name goes there, to the other one here');
}

section('§5 learn');
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  const c = (o = {}, b = {}) => man(['acme', 'work'], { through: 7, brains: { [a.id]: { slug: 'acme', open: true, at: iso(T0 + 1000), ...b } }, handoffs: [{ domain: 'work', project: 'site' }], ...o });
  ok(g.learn(null, SERVER) === 0 && g.learn(c(), SERVER) === 7, 'the number is handed on');
  ok(g.brains()[0].slug === 'acme' && why(g.admit(page('acme'))) === 'ok', 'made into pages at home: published under its name it is still the brain started here');
  ok(g.learn(c({ through: 3, handoffs: [] }, { open: false, at: iso(T0 + 9e6) }), SERVER) === 7 && why(g.admit(page('acme'))) === 'ok' && why(g.admit(note('work', 'site'))) === 'ok', 'a lower number: nothing is learned');
  ok(g.learn(man(['acme', 'work']), SERVER) === 7 && why(g.admit(page('acme'))) === 'ok' && why(g.admit(note('work', 'site'))) === 'ok', 'an older app published without this part: what was learned stays');
  ok(g.learn(c({ server: 'curator-other', through: 90, handoffs: [] }), SERVER) === 7 && why(g.admit(note('work', 'site'))) === 'ok', 'the part of another server is not for this one');
  ok([-1, 7.5, '9', NaN, Infinity, null, 2 ** 60].every((through) => g.learn(c({ through, handoffs: [] }), SERVER) === 7) && g.learn(c({ v: 2, through: 9 }), SERVER) === 7 && why(g.admit(note('work', 'site'))) === 'ok', 'a number that is none, or a form that is not known: nothing is learned');
  g.learn(c({ handoffs: [] }), SERVER);
  ok(why(g.admit(note('work', 'site'))) === 'not-from-here', 'the same number with a shorter list counts: a project turned Team takes no more handoffs');
  g.learn(c({}, { open: false, at: iso(T0 + 2000) }), SERVER);
  ok(!g.admit(page('acme')).ok && g.brains()[0].open === false, 'closed at home');
  g.learn(man(['work'], { through: 8, brains: { [a.id]: { slug: 'acme', open: false, at: iso(T0 + 2000) } } }), SERVER);
  ok(why(g.admit(page('acme'))) === 'brain-gone' && why(g.admit(note('acme', 'acme'))) === 'brain-gone', 'deleted at home: brain-gone');
  g.learn(c({ through: 9 }), SERVER); g.learn(c({ through: 9 }, { at: undefined }), SERVER); g.learn(man(['work'], { through: 9 }), SERVER);
  ok(g.brains()[0].open === false, 'a computer that has not heard of it says open with an older time, or none: it stays closed');
  g.learn(c({ through: 9 }, { at: iso(T0 + 3000) }), SERVER);
  ok(why(g.admit(page('acme'))) === 'ok', 'opened again at home, later than it was closed: open');
  g.learn(c({ through: 10 }, { slug: 'beta' }), SERVER);
  g.learn({ ...c({ through: 10 }, { slug: 'beta' }), list_domains: { domains: ['beta', 'work'] } }, SERVER);
  ok(g.admit(page('beta')).brain === a.id && why(g.admit(page('acme'))) === 'not-from-here' && g.admit(page('acme')).now === 'beta', 'renamed at home: the new name works, the old one is told the new one');
}

section('§6 the brief');
{
  const { g } = fresh(); const other = g.start(st('First'), T0); const a = g.start(st('Acme'), T0);
  const brief = (base) => g.admit({ app: 'claude', tool: 'save_project_brief', domain: 'acme', base });
  const row = () => g.brains().find((b) => b.id === a.id);
  const moved = brief('2026-01-01T00:00:00.000Z');
  ok(why(moved) === 'brief-moved' && moved.brief.startsWith('# Acme') && moved.at === iso(T0) && why(brief(undefined)) === 'brief-moved', 'written over another version, or without saying over which: refused, with the text that counts now', moved);
  ok(why(brief(iso(T0))) === 'ok', 'written over the newest: allowed');
  g.setBrief(a.id, { text: 'second plan', sha: 'sha-2' }, T0 + 60e3);
  ok(why(brief(iso(T0))) === 'brief-moved' && why(brief(iso(T0 + 60e3))) === 'ok' && row().brief === 'second plan' && g.brains().find((b) => b.id === other.id).brief.startsWith('# First'), 'after a new one the old base no longer counts; the other brain keeps its own');
  const c = (b) => man(['acme'], { through: 2, brains: { [a.id]: { slug: 'acme', open: true, at: iso(T0), brief: b } } });
  for (const m of [c({ sha: 'sha-2', done: false, at: iso(T0 + 60e3) }), c(undefined), c({ sha: 'sha-Acme', done: true, at: iso(T0) }), man(['acme'])]) g.learn(m, SERVER);
  ok(row().unread === true && row().brief === 'second plan', 'not read yet, an earlier plan read, or an older app: the newest plan stays in sight');
  g.learn(c({ sha: 'sha-2', done: true, at: iso(T0 + 120e3) }), SERVER);
  ok(row().unread === false && !row().brief && row().briefAt === iso(T0 + 120e3), 'read or replaced at home: the server lets go of its text, and the time of the one at home counts', row());
  const m2 = brief(iso(T0 + 60e3));
  ok(why(m2) === 'brief-moved' && m2.brief === null && m2.at === iso(T0 + 120e3) && why(brief(iso(T0 + 120e3))) === 'ok', 'a writer who had not seen it: brief-moved without a text (the caller reads the published one)', m2);
  g.setBrief(a.id, { text: 'third', sha: 'sha-3' }, T0 + 180e3); g.learn(c({ sha: 'sha-2', done: true, at: iso(T0 + 120e3) }), SERVER);
  ok(row().unread === true && row().brief === 'third', 'a newer plan than the one read at home is unread again, and stays');
}

section('§7 no door by accident');
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  g.learn(man(['work'], { handoffs: [] }), SERVER);
  ok(why(g.admit({ ...page('work'), open: true, recording: true, home: false, brain: a.id, id: a.id, ok: true })) === 'not-from-here', 'what a request says about itself counts for nothing');
  let calm = true; const bad = [undefined, 5, 'x', [], {}, { cloud: 5 }, { list_domains: 7 }, { list_domains: { domains: [null, 3, {}] } },
    man(['work'], { brains: 7 }), man(['work'], { brains: { [a.id]: null }, handoffs: 'all' }), man(['work'], { brains: { [a.id]: { open: 'yes', slug: 4, brief: 3 } }, handoffs: [null, 1, { domain: 'work' }, { project: 'x' }] })];
  for (const m of bad) { try { g.learn(m, SERVER); } catch { calm = false; } }
  ok(calm && g.admit(page('acme')).brain === a.id && why(g.admit(note('work', undefined))) === 'not-from-here' && why(g.admit(note(undefined, 'x'))) === 'not-from-here', 'a damaged manifest neither throws nor opens anything');
  g.learn(man(['work', 'zed'], { through: 1, brains: { ffffffff: { slug: 'zed', open: true, at: iso(T0) } } }), SERVER);
  ok(why(g.admit(page('zed'))) === 'not-from-here', 'a manifest that names a brain this server never started opens none');
}

section('§8 a list counts whole, or it may only add names from home');
const pub = (domains, cloud) => ({ ...man([], cloud), list_domains: { domains } });
const said = (id, slug, open, ms, more) => ({ [id]: { slug, open, at: iso(T0 + ms), ...more } });
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  g.learn(man(['work', 'secret'], { through: 10, brains: said(a.id, 'acme', false, 2000) }), SERVER);
  const all = [man(['work'], { through: 5 }), man([], { through: 99, server: 'curator-other' }), man([]), pub(['work', null], { through: 10 }), pub(undefined, { through: 10 }), man(['work', 'secret'], { through: 10, brains: said(a.id, 'secret', true, 1000) }), man(['work', 'secret'], { through: 10, brains: said(a.id, 'secret', false, 3000) })];
  const wrong = all.filter((m, i) => { g.learn(m, SERVER); return g.start(st('Secret', { name: `Secret ${i}`, slug: 'secret' }), T0 + i * 86400e3).slug === 'secret' || why(g.admit(page('secret'))) === 'ok'; });
  ok(wrong.length === 0, 'an old, a foreign and a damaged list, and a closed brain, take no name from home', wrong.length);
  g.learn(man(['work'], { through: 11 }), SERVER);
  const { g: h } = fresh(); h.learn(man(['work', 'secret'], { through: 1 }), SERVER); h.learn(man(['work'], { through: 1 }), SERVER);
  ok(h.start(st('Secret'), T0).slug === 'secret', 'a list that counts does let a name go');
}
{
  const { g } = fresh(); g.learn(man(['acme']), SERVER); const a = g.start(st('Acme'), T0);
  g.learn(pub(undefined, { brains: said(a.id, 'acme', true, 0) }), SERVER);
  const one = g.brains()[0].slug;
  const { g: h } = fresh(); const b = h.start(st('Acme'), T0); h.learn(man(['ACME'], { brains: said(b.id, 'acme', true, 0) }), SERVER);
  const { g: k } = fresh(); const c = k.start(st('Caj'), T0); k.learn(man(['c\u030caj', '\u010daj'], { brains: said(c.id, 'caj', true, 0) }), SERVER);
  ok(one === 'acme-2' && h.brains()[0].slug === 'acme-2' && why(h.admit(page('acme'))) === 'not-from-here' && why(h.admit(page('ACME'))) === 'not-from-here' && why(h.admit(page('acme-2'))) === 'ok' && k.brains()[0].slug === 'caj', 'a list gives a cloud brain a name from home, or home has it in capitals: it gets a free one at once', [one, h.brains()[0].slug]);
}
{
  const long = 'x'.repeat(200); const { g } = fresh(); g.learn(man([long]), SERVER); const a = g.start(st('Long', { slug: long, project: 'x' }), T0);
  for (let i = 1; i < 4; i++) g.learn(man([long, a.slug], { through: i, brains: said(a.id, a.slug, true, 0) }), SERVER);
  ok(a.slug.length <= 200 && a.slug.endsWith('-2') && g.brains()[0].slug === a.slug && why(g.admit(page(a.slug))) === 'ok', 'a free name is never longer than a name may be', [a.slug.length, g.brains()[0].slug.length]);
}
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  const kept = ['shared-team', 'SHARED-team', 'con', 'nul', 'a.b', '../x'].filter((slug) => { g.learn(man([slug], { brains: said(a.id, slug, true, 0) }), SERVER); return g.brains()[0].slug !== 'acme'; });
  const pairs = [['shared-team', 'x'], ['work', '../y'], ['work', 'a/b'], ['work', ''], ['a b', 'x']];
  g.learn(man(['work', 'shared-team', 'a b'], { handoffs: [...pairs, ['work', 'site']].map(([domain, project]) => ({ domain, project })) }), SERVER);
  ok(kept.length === 0 && pairs.every(([d, p]) => why(g.admit(note(d, p))) === 'not-from-here') && why(g.admit(note('work', 'site'))) === 'ok', 'names that cannot be one, and copies of Shared Brains, are left out of a list', kept);
}
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0); const m = (through, open) => man(['acme'], { through, brains: said(a.id, 'acme', open, Math.min(through, 9)) });
  const got = [g.learn(m(3, true), SERVER, 7), g.learn(m(8, false), SERVER, 7), g.learn(m(2 ** 53 - 1, false), SERVER, 7), g.learn(m(5, false), SERVER, null)];
  ok(got.every((n) => n === 3) && g.brains()[0].open && g.learn(m(7, false), SERVER, 7) === 7 && !g.brains()[0].open, 'a number this server never gave is ignored, and the next honest list still counts', got);
}
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0); const l = (slug, open, ms) => g.learn(man([slug], { brains: said(a.id, slug, open, ms) }), SERVER);
  l('acme', false, 1000); l('acme', true, 5000); l('acme', false, 1000);
  const still = g.brains()[0].open && why(g.admit(page('acme'))) === 'ok'; l('acme', false, 6000);
  ok(still && !g.brains()[0].open, 'a closing older than the last opening is stale; a later one closes', still);
}
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  for (const slug of ['acme-corp', 'acme-inc']) g.learn(man([slug], { brains: said(a.id, slug, true, 0) }), SERVER);
  const b = g.start(st('Second', { slug: 'acme' }), T0);
  ok(b.slug === 'acme-2' && why(g.admit(page('acme'))) === 'not-from-here' && g.admit(page('acme')).now === 'acme-inc' && g.brains()[0].was === 'acme-corp', 'after two renames the first name still belongs to that brain', b);
}
{
  const { g } = fresh(); g.start(st('Acme'), T0);
  ok(['', '  '].every((name) => why(g.start(st('x', { name, slug: 'alpha', project: 'alpha' }), T0)) === 'name-unusable') && g.brains().length === 1, 'an empty name is none');
  g.learn(man(['work'], { handoffs: [{ domain: 'work', project: 'p', tasks: { claude: ['T-001'] } }, { domain: 'gone', project: 'p' }] }), SERVER);
  ok(JSON.stringify(g.admit(note('work', 'p', { tasks: [{ id: 'T-001' }, { id: 'T-002' }, {}, null, { id: { a: 1 } }, { id: 7 }] })).notKept) === '["T-002"]', 'notKept holds texts only');
  ok(why(g.admit(note('gone', 'p'))) === 'not-from-here', 'a pair on the list whose brain is not published: refused');
}
{
  const { g } = fresh(); const a = g.start(st('Acme'), T0);
  const n = [undefined, null, '', 5].map((server) => g.learn({ ...man(['acme'], { server, through: 4, brains: said(a.id, 'acme', false, 0) }) }, server));
  ok(n.every((x) => x === 0) && g.brains()[0].open, 'a server without a name believes no list, also one without a name', n);
  g.learn(man(['x'], { through: 1, brains: said(a.id, 'acme', false, 0) }), SERVER);
  let threw = false; try { g.setBrief(a.id, { text: 'new', sha: 'new' }, T0); } catch { threw = true; }
  ok(threw && g.brains()[0].brief.startsWith('# Acme'), 'a closed brain takes no brief');
}
{
  // Every step a start or a list, honest, old, foreign or damaged; after each of them no open brain has a home brain's name.
  let seed = 5; const pick = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const NAMES = ['acme', 'ACME', 'acme-2', 'beta', 'Beta', 'work', 'c\u030caj', '\u010daj', 'shared-x', 'con']; const name = () => NAMES[pick(NAMES.length)];
  const same = (s) => s.normalize('NFC').toLowerCase(); let wrong = null, steps = 0, counted = 0;
  for (let run = 0; run < 25 && !wrong; run++) {
    const { g } = fresh(); let last = 0, home = new Set();
    for (let i = 0; i < 60 && !wrong; i++, steps++) {
      if (pick(3) === 0) { const s = name(); g.start(st(s, { name: `${s} ${pick(6)}`, slug: s, project: s }), T0 + i * 86400e3); }
      else {
        const rows = g.brains(); const domains = [name(), name(), name()].slice(pick(4)); const brains = {};
        for (const r of rows) if (pick(3)) { brains[r.id] = { slug: pick(3) ? r.slug : name(), open: [true, true, false, 'yes'][pick(4)], at: pick(6) ? iso(T0 + pick(9) * 1000) : null }; if (pick(2)) domains.push(brains[r.id].slug); }
        const kind = pick(5); const through = kind === 1 ? last - 1 : last + pick(2);
        const m = kind === 4 ? man(domains) : man(kind === 3 ? [...domains, null] : domains, { through, server: kind === 2 ? 'curator-other' : SERVER, brains });
        const counts = kind === 0 || kind === 3 || (kind === 1 && through >= last); const n = g.learn(m, SERVER, 1000);
        if (counts) { last = through; counted++; }
        // What must be from home whatever the rest says: published, and no open brain's name in the list. Nothing is let go but by a whole list.
        const claimed = new Set(Object.values(brains).map((b) => b.slug)); const sure = domains.filter((d) => !claimed.has(d) && !rows.some((r) => r.slug === d));
        home = kind === 0 ? new Set(sure) : new Set([...home, ...sure]);
        if (n !== last) wrong = ['number', n, last];
      }
      const open = g.brains().filter((r) => r.open).map((r) => same(r.slug)); const homes = new Set([...home].map(same));
      if (open.some((s) => homes.has(s)) || new Set(open).size !== open.length) wrong = ['name', open, [...home]];
      for (const d of [...home, ...NAMES]) if (homes.has(same(d)) && (g.admit(page(d)).ok || g.admit(note(d, d)).ok)) wrong = ['door', d];
      for (const r of g.brains()) if (r.open && !(g.admit(page(r.slug)).brain === r.id)) wrong = ['lost', r.slug];
    }
  }
  ok(!wrong && counted > 100, `random: ${steps} steps, ${counted} lists that count; no open brain ever has a home brain's name, and each is reached by its own`, wrong);
}
done();
