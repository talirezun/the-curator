#!/usr/bin/env node
/**
 * test-cloud-saved-at.js: a handoff that was saved elsewhere, at an earlier time, and may be handed in twice (saveWorkingState's third argument).
 *
 *   §1  the time of the save, everywhere
 *   §2  the same save again: nothing twice, nothing older over something newer
 *   §3  stopped in the middle
 *   §4  who can say so, and what is refused
 *   §5  without it: as before
 *   §6  twelve small wrong versions an audit found, which §1 to §5 let pass
 * The app's real store in a temporary folder. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync, renameSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 600)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 300)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-saved-at-'))); const D = path.join(T, 'domains');
mkdirSync(D); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
(await import('../src/brain/config.js')).__setDomainsDirOverride(D);
const { createDomain } = await import('../src/brain/files.js');
const { withCloudMark } = await import('../src/brain/cloud-brain.js');
const W = await import('../src/brain/working-state.js');
const { savesOfDay, dayName } = await import('../src/brain/handoff-format.js');
let k = 0;
/** A brain of its own for each story, started on the phone: there every save from it is a handoff. `isHis`: one of his own, where such a save is an idea. */
async function fresh({ isHis = false } = {}) {
  const d = `acme${++k}`; await createDomain(d, d, 'd', 'generic'); const file = path.join(D, d, 'CLAUDE.md'); if (!isHis) writeFileSync(file, withCloudMark(readFileSync(file, 'utf8'), 'a1b2c3d4'));
  const dir = path.join(D, d, 'state'); const pair = path.join(dir, 'claude', 'cloud-abc123-web');
  const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
  return {
    d, pair,
    save: (headline, origin, more = {}) => W.saveWorkingState(d, { project: d, scope: 'claude', machine: 'cloud-abc123-web', harness: 'Claude', headline, nowState: `text of ${headline}`, replace: true, ...more }, origin),
    current: () => read(path.join(pair, 'current.md')), previous: () => read(path.join(pair, 'previous.md')),
    journal: () => read(path.join(pair, 'journal.jsonl')).split('\n').filter(Boolean).map((l) => JSON.parse(l)),
    kept: () => (existsSync(path.join(dir, 'handoffs')) ? readdirSync(path.join(dir, 'handoffs')).sort().flatMap((n) => savesOfDay(read(path.join(dir, 'handoffs', n))).map((s) => [n, new Date(s.at).toISOString(), (/^> (.*)$/m.exec(s.text) || [])[1]])) : []),
  };
}
const at = (day, h = 10) => `2026-11-${String(day).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`;
const from = (n, savedAt) => ({ server: 'curator-abc123', n, savedAt });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

section('§1 the time of the save');
{
  const s = await fresh(); const r = await s.save('one', from(7, at(3)));
  ok(r.ok && r.savedAt === at(3) && s.current().includes(`Saved: ${at(3)}`), 'in the answer and in the file', r);
  ok(s.journal().length === 1 && s.journal()[0].at === at(3) && eq(s.journal()[0].cloud, { server: 'curator-abc123', n: 7 }), 'in the journal, with the save it came from', s.journal());
  ok(eq(s.kept(), [[dayName(at(3), s.kept()[0][0].split('_')[1], 'cloud-abc123-web'), at(3), 'one']]), 'in the day file of THAT day', s.kept());
  ok(Math.abs(statSync(path.join(s.pair, 'current.md')).mtimeMs - Date.parse(at(3))) < 2000, 'and as the time of the file, by which the lists are sorted');
  await W.saveWorkingState(s.d, { project: s.d, scope: 'local', machine: 'macbook-0a1b2c', harness: 'claude-code', headline: 'here', nowState: 'later' });
  await s.save('two', from(8, at(4)));
  const l = await W.listWorkingScopes(s.d, { project: s.d });
  ok(l.scopes[0].scope === 'local' && l.scopes.length === 2, 'an old note that arrives today is not the newest', l.scopes.map((x) => x.scope));
  const his = await fresh({ isHis: true }); await W.saveWorkingState(his.d, { project: his.d, scope: 'local', machine: 'macbook-0a1b2c', harness: 'claude-code', headline: 'here', nowState: 'later' }); await his.save('two', from(8, at(4)));
  const own = await W.listWorkingScopes(his.d, { project: his.d }), ideas = await W.listIdeas(his.d, his.d);
  ok(eq(own.scopes.map((x) => x.scope), ['local']) && eq(ideas.map((x) => [x.headline, x.at]), [['two', at(4)]]), 'in a brain of his own it is an idea: no list of the work has it, and it stands apart with the time it was SAVED', [own.scopes.map((x) => x.scope), ideas]);
  const g = await W.saveWorkingState(s.d, { project: s.d, scope: 'obs', machine: 'cloud-abc123-web', headline: 'x', observations: ['seen'] }, from(9, at(5)));
  ok(g.ok && readFileSync(path.join(D, s.d, 'state/obs/cloud-abc123-web/current.md'), 'utf8').includes(`seen — observed ${at(5)}`), 'an observation without a time gets the time of the save');
}

section('§2 the same save again');
{
  const s = await fresh(); await s.save('one', from(1, at(3))); await s.save('two', from(2, at(4)));
  const before = [s.current(), s.previous(), s.journal(), s.kept()];
  const r = await s.save('two', from(2, at(4))), q = await s.save('one', from(1, at(3)));
  ok(r.ok && r.already === true && q.ok && q.already === true && eq([s.current(), s.previous(), s.journal(), s.kept()], before), 'the newest and an older one: said, and not a byte changed', [r, q]);
  ok(s.current().includes('> two') && s.previous().includes('> one'), 'the later one stays the latest');
  const o = await s.save('two', { ...from(2, at(4)), server: 'curator-ffffff' });
  ok(o.ok && !o.already && s.journal().length === 3, 'the same number of another server is another save');
  const t = await fresh(); await t.save('same', from(1, at(3))); await t.save('same', from(2, at(3)));
  ok(t.journal().length === 2, 'two saves with the same words at the same moment are two');
}

section('§3 stopped in the middle');
{
  const s = await fresh(); await s.save('zero', from(1, at(2))); await s.save('one', from(2, at(3)));
  const j = path.join(s.pair, 'journal.jsonl'); const lines = readFileSync(j, 'utf8').split('\n').filter(Boolean);
  writeFileSync(j, lines[0] + '\n');   // killed after the text, before its journal line
  const r = await s.save('one', from(2, at(3)));
  ok(r.ok && s.journal().length === 2 && s.kept().length === 2 && s.current().includes('> one'), 'handed in again: the missing line comes, the text is not there twice', [s.journal().length, s.kept()]);
  ok(s.previous().includes('> zero'), 'and the handoff before it is not pushed out by its own copy');
  await s.save('two', from(3, at(4))); writeFileSync(j, [lines[0], readFileSync(j, 'utf8').split('\n').filter(Boolean)[2]].join('\n') + '\n');
  const q = await s.save('one', from(2, at(3)));
  ok(q.ok && s.current().includes('> two') && s.journal().length === 3 && s.kept().length === 3, 'a line lost earlier, a later save there: the older text never becomes the latest again', [s.current().slice(0, 60), s.journal().length, s.kept()]);
  const u = await fresh(); await u.save('one', from(1, at(3))); const day = path.join(D, u.d, 'state/handoffs', u.kept()[0][0]);
  writeFileSync(day, readFileSync(day, 'utf8').replace(/\n/g, '\r\n')); writeFileSync(path.join(u.pair, 'journal.jsonl'), '{ broken\n');
  await u.save('one', from(1, at(3)));
  ok(u.kept().length === 1 && readFileSync(path.join(u.pair, 'journal.jsonl'), 'utf8').includes('"n":1'), 'a day file with Windows line ends and a damaged journal line');
}

section('§4 who can say so');
{
  const s = await fresh();
  const bad = [{}, { savedAt: at(3) }, { ...from(1, 'yesterday') }, { ...from(1, '2026-11-03') }, { ...from(1, at(3)), n: 0 }, { ...from(1, at(3)), n: '1' }, { ...from(1, at(3)), server: '' }, 'x', 5];
  const r = []; for (const o of bad) r.push(await s.save('one', o));
  ok(r.every((x) => x.ok === false && x.reason === 'invalid-origin') && !existsSync(s.pair), 'an origin that is not complete: refused, nothing written', r.map((x) => x.reason || 'ok'));
  const now = Date.now();
  const l = await W.saveWorkingState(s.d, { project: s.d, scope: 'agent', machine: 'macbook-0a1b2c', headline: 'h', nowState: 'n', savedAt: at(3), cloud: { server: 'x', n: 1 }, origin: from(1, at(3)) });
  ok(l.ok && Date.parse(l.savedAt) >= now - 1000 && !readFileSync(path.join(D, s.d, 'state/agent/macbook-0a1b2c/journal.jsonl'), 'utf8').includes('"cloud"'), 'an agent that writes it among its fields changes nothing: only the app’s own code can hand it in', l.savedAt);
}

section('§5 without it');
{
  const s = await fresh(); const a = await s.save('one'); const b = await s.save('one');
  ok(a.ok && b.ok && !('already' in b) && s.journal().length === 2 && s.kept().length === 2 && s.journal().every((l) => !('cloud' in l)), 'the same handoff twice is two saves, as before', s.journal().map((l) => Object.keys(l)));
  const { keepHandoff } = await import('../src/brain/handoff-files.js'); const dir = path.join(T, 'one-day'); mkdirSync(dir);
  const twice = (once) => keepHandoff({ resolve: (rel) => path.join(dir, rel), prefix: '', name: `${once}.md`, title: { label: 'A', machine: 'm' }, savedAt: at(3), doc: '# x\n\n> h\n', ...(once ? { once } : {}) });
  for (const o of [false, false, true, true]) await twice(o);
  const n = (f) => savesOfDay(readFileSync(path.join(dir, 'handoffs', f), 'utf8')).length;
  ok(n('false.md') === 2 && n('true.md') === 1, 'an ordinary save is always added, without reading the day first; only one from elsewhere is looked for', [n('false.md'), n('true.md')]);
}

section('§6 small wrong versions that passed before');
{
  const texts = (s) => s.kept().map((x) => x[2]);
  const journalOf = (s) => path.join(s.pair, 'journal.jsonl');
  const long = { nowState: 'a long text. '.repeat(400), nextSteps: ['one', 'two', 'three'], openQuestions: ['which one?'] };

  // One moment holds two different texts: the time alone does not say that a text is there.
  const a = await fresh(); await a.save('first', from(1, at(3))); await a.save('second', from(2, at(3)));
  ok(eq(texts(a).sort(), ['first', 'second']), 'two different saves of one moment: both texts are kept', texts(a));

  // The higher number is the later one, also when it comes first.
  const b = await fresh(); await b.save('second', from(2, at(3))); await b.save('first', from(1, at(3)));
  ok(b.current().includes('> second') && eq(texts(b).sort(), ['first', 'second']) && b.journal().length === 2, 'of one moment the higher number stays the latest, also when the lower one comes after it', b.current().slice(0, 80));

  // A short earlier note replaces nothing, so nothing is refused.
  const c = await fresh(); await c.save('large', from(2, at(4)), long);
  const c1 = await c.save('small', from(1, at(3)), { nowState: 'x', replace: false });
  ok(c1.ok && c.current().includes('> large') && texts(c).includes('small'), 'a short earlier note after a long later one, without `replace`: taken, not refused', c1);
  const c2 = await c.save('tiny', from(3, at(5)), { nowState: 'x', replace: false });
  ok(c2.ok === false && c2.reason === 'would-replace-larger-state' && c.current().includes('> large'), 'a short LATER one is still refused', c2);

  // The journal is not the only witness: current.md names its own time.
  const d = await fresh(); await d.save('later', from(2, at(4))); writeFileSync(journalOf(d), '');
  await d.save('earlier', from(1, at(3)));
  ok(d.current().includes('> later') && texts(d).length === 2, 'the journal is lost: the later handoff stays all the same', d.current().slice(0, 80));

  // A last line without its end would swallow the next one, and with it the receipt.
  const e = await fresh(); await e.save('one', from(1, at(3))); writeFileSync(journalOf(e), '{"at":"2026-11-0');
  await e.save('two', from(2, at(4)));
  const e2 = await e.save('two', from(2, at(4)));
  ok(e2.ok && e2.already === true && texts(e).length === 2, 'a journal line cut off in the middle does not swallow the line after it', e2);

  // Its text would stand nowhere, and the journal line would say that it was taken.
  const f = await fresh(); await f.save('later', from(2, at(4)));
  const dir = path.join(D, f.d, 'state', 'handoffs'); renameSync(dir, `${dir}-away`); writeFileSync(dir, 'not a folder');
  const f1 = await f.save('earlier', from(1, at(3)));
  ok(f1.ok === false && f1.reason === 'not-kept' && f.journal().length === 1 && f.current().includes('> later'), 'an earlier note whose text cannot be kept: refused, no line says that it was taken', f1);
  rmSync(dir); renameSync(`${dir}-away`, dir);
  const f2 = await f.save('earlier', from(1, at(3)));
  ok(f2.ok && !f2.already && texts(f).includes('earlier') && f.journal().length === 2, 'and handed in again later it is taken', f2);

  // The very first handoff, stopped before its journal line: there was none before it.
  const g = await fresh(); await g.save('one', from(1, at(3))); writeFileSync(journalOf(g), '');
  await g.save('one', from(1, at(3)));
  ok(!existsSync(path.join(g.pair, 'previous.md')) && texts(g).length === 1 && g.journal().length === 1, 'the first one, handed in again: it does not become the handoff before itself', g.previous().slice(0, 80));

  // An update of the app between the two tries.
  const h = await fresh(); await h.save('one', from(1, at(3))); const cur = path.join(h.pair, 'current.md'); const day = path.join(D, h.d, 'state/handoffs', h.kept()[0][0]);
  const old = (x) => x.replace(/ · Curator: [^ ·_\n]+_$/m, ' · Curator: 4.0.0_');
  ok(old(h.current()) !== h.current() && old(readFileSync(day, 'utf8')) !== readFileSync(day, 'utf8'), '(both files name the version of the app)');
  for (const x of [cur, day]) writeFileSync(x, old(readFileSync(x, 'utf8')));
  writeFileSync(journalOf(h), ''); await h.save('one', from(1, at(3)));
  ok(texts(h).length === 1, 'the app was updated between the two tries: the text is not in the day file twice', h.kept());
  ok(!existsSync(path.join(h.pair, 'previous.md')), 'nor in previous.md', h.previous().slice(0, 80));

  // Times that Date would turn into others, and an origin that is there but empty.
  const i = await fresh(); const r = [];
  for (const o of [null, from(1, '2026-02-30T10:00:00.000Z'), from(1, '2026-11-03T24:00:00.000Z'), from(1, '1969-12-31T23:00:00.000Z'), from(1, '2026-11-03T10:00:00+02:00')]) r.push(await i.save('one', o));
  ok(r.every((x) => x.ok === false && x.reason === 'invalid-origin') && !existsSync(i.pair), '`null`, 30 February, 24 o’clock, a time before 1970, another time zone: refused, nothing written', r.map((x) => x.reason || 'ok'));

  // Several at once: each would find no receipt.
  const m = await fresh(); const all = await Promise.all(Array.from({ length: 10 }, () => m.save('one', from(1, at(3)))));
  ok(all.every((x) => x.ok) && all.filter((x) => !x.already).length === 1 && m.journal().length === 1 && texts(m).length === 1, 'the same save ten times at once stands once', [all.map((x) => x.already || x.reason || 'new'), m.journal().length, texts(m).length]);
}
done();
