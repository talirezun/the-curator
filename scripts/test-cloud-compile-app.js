#!/usr/bin/env node
/**
 * test-cloud-compile-app.js: compileForApp in mcp/tools/compile.js, the app's own way into the tool that writes pages.
 *
 *   §1  what it answers: which page went where, the kept source, the day of the save
 *   §2  it goes on after a stop, at every write, and doubles nothing
 *   §3  what cannot be written
 *   §4  the tool for agents is as it was, and no argument of an agent reaches the new way
 *
 * A temporary folder and the real writers. Offline, invented data.
 */
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports, createRequire } from 'node:module';
import fs, { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, rmSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

let stopAt = 0, ops = 0, dead = false;
for (const k of ['rename', 'unlink', 'writeFile', 'appendFile', 'link', 'open', 'mkdir', 'rm', 'rmdir']) {
  const real = fsp[k];
  fsp[k] = async (...a) => {
    const reads = k === 'open' && (a[1] === undefined || a[1] === 'r' || a[1] === 0);
    if (!reads && (dead || (stopAt && ++ops === stopAt))) { dead = true; throw Object.assign(new Error('STOP'), { code: 'ESTOP' }); }
    return real(...a);
  };
}
// A folder that does not see capitals, as on a Mac or Windows: a path opens the file that is there under another spelling, and
// readdir gives the name the file has. Only while `blind` is a folder. On such a system it changes nothing.
let blind = null; const list = fs.readdirSync;
const there = (p) => { if (!blind || typeof p !== 'string' || !p.startsWith(blind + path.sep)) return p; let at = blind; for (const part of p.slice(blind.length + 1).split(path.sep)) { let names = []; try { names = list(at); } catch { /* none */ } at = path.join(at, names.includes(part) ? part : names.find((n) => n.toLowerCase() === part.toLowerCase()) ?? part); } return at; };
for (const [o, keys] of [[fsp, ['readFile', 'writeFile', 'appendFile', 'open', 'stat', 'lstat', 'access', 'realpath', 'unlink', 'rename', 'link', 'copyFile', 'readdir', 'mkdir']], [fs, ['existsSync', 'readFileSync', 'writeFileSync', 'statSync', 'lstatSync', 'realpathSync', 'openSync', 'renameSync', 'readdirSync', 'accessSync']]]) for (const k of keys) { const real = o[k]; o[k] = Object.assign((...a) => real(...a.map((x, i) => (i < 2 ? there(x) : x))), real); }
syncBuiltinESMExports();

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-compile-app-'))); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
const M = await import('../mcp/tools/compile.js');
const { compileForApp, compileToWikiHandler, compileToWikiDefinition } = M;
if (typeof compileForApp !== 'function') { ok(false, 'mcp/tools/compile.js exports compileForApp'); done(); }
const C = await import('../src/brain/config.js');
const { createDomain } = await import('../src/brain/files.js');
const { acquireFileLock } = await import('../src/brain/write-registry.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { tools } = await import('../mcp/tools/index.js');

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DAY = '2026-12-20', TODAY = new Date().toISOString().slice(0, 10);
const front = (type) => `---\ntype: ${type}\ncreated: 2026-01-01\nupdated: 2026-01-01\ntags: [type/${type}]\n---\n`;
const seed = path.join(T, 'seed'); mkdirSync(seed); C.__setDomainsDirOverride(seed); await createDomain('acme', 'Acme', 'd', 'generic'); await createDomain('other', 'Other', 'd', 'generic');
for (const d of ['entities', 'concepts']) mkdirSync(path.join(seed, 'acme/wiki', d), { recursive: true });
writeFileSync(path.join(seed, 'acme/wiki/entities/anna.md'), `${front('entity')}# Anna\n\nHis own line.\n\n## Related\n- [[login]]\n`);
writeFileSync(path.join(seed, 'acme/wiki/concepts/login.md'), `${front('concept')}# Login\n\nThe way in.\n`);
let worlds = 0;
function world() {
  const base = path.join(T, `w${++worlds}`); cpSync(seed, base, { recursive: true }); C.__setDomainsDirOverride(base);
  const store = createStorageAdapter({ domainsPath: base });
  const w = {
    base, at: (p) => path.join(base, p), read: (p) => (existsSync(path.join(base, p)) ? readFileSync(path.join(base, p), 'utf8') : null),
    app: (args, o = { day: DAY }) => compileForApp(args, store, o), tool: (args, ...more) => compileToWikiHandler(args, store, ...more),
    /** All that Backup would send. */
    all: () => Object.fromEntries(readdirSync(base, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => statSync(path.join(base, f)).isFile() && !/\.write-lock|\.mcp-|\.tmp-|raw-manifest/.test(f)).sort().map((f) => [f, readFileSync(path.join(base, f), 'utf8').trimEnd()])),
  };
  return w;
}
const pages = () => [
  { path: 'concepts/price.md', content: '# Price\n\nFourteen euro a month.\n\n## Key Facts\n- 14 EUR since `v2`\n- 90 days, see [[the-login]]\n\n## Related\n- [[anna]]' },
  { path: 'concepts/anna.md', content: '# Anna\n\nShe runs the shop in Bled.\n\n## Notes\nA line of hers.' },
  { path: 'entities/bruno.md', content: '# Bruno\n\nBrews.' },
];
const save = (o = {}) => ({ domain: 'acme', title: 'The price', summary_content: '## Key Takeaways\n- It costs 14 euro, see [[concepts/price]].\n\n## Entities Mentioned\n- [[entities/anna]] decides\n- [[dr-bruno]]\n\n## Concepts Introduced or Referenced\n- [[price]]\n\nA closing word about [[nothing-here]].', additional_pages: pages(), source_text: 'It costs 14 euro.\nAnna decides on 3 May.', broken_link_policy: 'keep', ...o });

section('§1 what it answers');
const whole = world();
{
  const r = await whole.app(save()); const s = r.written?.[0];
  ok(r.ok === true && eq(r.written.map((w) => w.sent), [null, 'concepts/price.md', 'concepts/anna.md', 'entities/bruno.md']), 'the summary is `sent: null`, then the pages in their order, by the path as SENT; the index is no page of the save', r.written);
  ok(/^acme\/wiki\/summaries\/the-price-2026-12-20-[0-9a-f]{4}\.md$/.test(s?.written) && eq(r.written.slice(1).map((w) => w.written), ['acme/wiki/concepts/price.md', 'acme/wiki/entities/anna.md', 'acme/wiki/entities/bruno.md']), 'WHERE EACH WENT, from the knowledge folder on: a page that was in the other folder already went there; the summary carries the day of the save', r.written);
  ok(r.written.every((w) => existsSync(whole.at(w.written))) && whole.read('acme/wiki/entities/anna.md').includes('She runs the shop in Bled.') && whole.read('acme/wiki/entities/anna.md').includes('His own line.'), 'each named file is there, his own line too');
  ok(/^acme\/sources\/the-price-[^/]+\.txt$/.test(r.source) && whole.read(r.source) === save().source_text, '`source`: the file that holds the source text, whole', r.source);
  ok(whole.read('acme/wiki/log.md').includes('## [2026-12-20] mcp:compile_to_wiki | The price\n') && !whole.read('acme/wiki/log.md').includes(TODAY), 'the log has the day of the save', whole.read('acme/wiki/log.md'));
  ok(r.summary_path === s.written.slice('acme/wiki/'.length) && r.pages_written.length === 4 && r.changes.length >= 4 && r.links.broken_count === 1, 'and beside it all that the tool answers');
  const w = world(); const q = await w.app(save({ source_text: undefined, additional_pages: undefined })); ok(eq(q.written.map((x) => x.sent), [null]) && q.source === null, 'without a source text and without pages: `source: null`, one entry', [q.written, q.source]);
  const v = world(); const t = await v.app(save({ additional_pages: [pages()[0], { path: 'concepts/con.md', content: '# Con\n\nA device.' }, pages()[2]] })); ok(t.ok && eq(t.written.map((x) => x.sent), [null, 'concepts/price.md', 'entities/bruno.md']), 'A PAGE THE WRITER GAVE UP ON (a name Windows keeps) IS NOT IN THE LIST: its lines are then found missing, and kept', t.written);
  const x = world(); rmSync(x.at('acme/sources'), { recursive: true, force: true }); writeFileSync(x.at('acme/sources'), 'a file'); const u = await x.app(save()); ok(u.ok && u.source === null && u.written.length === 4, 'the source text could not be kept: `source: null`, never a file that is not there', [u.ok, u.source, u.warnings]);
  const y = world(); const z = await y.app(save({ additional_pages: [pages()[0], { path: 'entities/price.md', content: '# Price\n\nAnother word on it.' }] })); ok(z.ok && eq(z.written.slice(1), [{ sent: 'concepts/price.md', written: 'acme/wiki/concepts/price.md' }, { sent: 'entities/price.md', written: 'acme/wiki/concepts/price.md' }]) && y.read('acme/wiki/concepts/price.md').includes('Another word on it.'), 'two pages that became one: both are named', z.written);
}

{
  // The folder has `Refund.md`, the save says `refund.md`, and the other way round: one file, and git knows it by its own name.
  const w = world(); for (const [f, t] of [['Refund', 'Fourteen days.'], ['price-list', 'It costs 9.']]) writeFileSync(w.at(`acme/wiki/concepts/${f}.md`), `${front('concept')}# ${f}\n\n${t}\n`);
  const args = { domain: 'acme', title: 'Capitals', summary_content: 'About [[refund]].', source_text: 'the source', additional_pages: [{ path: 'concepts/refund.md', content: '# Refund\n\nBy card only.' }, { path: 'concepts/Price-List.md', content: '# Price list\n\nFrom May it is 11.' }, { path: 'entities/new.md', content: '# New\n\nA new one.' }] };
  blind = w.base; const r = await w.app(args), again = await w.app(args), agent = await w.tool({ ...args, title: 'By an agent' }); blind = null; const files = Object.keys(w.all());
  ok(r.ok && eq(r.written.slice(1).map((x) => [x.sent, x.written]), [['concepts/refund.md', 'acme/wiki/concepts/Refund.md'], ['concepts/Price-List.md', 'acme/wiki/concepts/price-list.md'], ['entities/new.md', 'acme/wiki/entities/new.md']]) && files.filter((f) => /refund|price-list/i.test(f)).length === 2 && w.read('acme/wiki/concepts/Refund.md').includes('By card only.'), 'A FOLDER THAT DOES NOT SEE CAPITALS: `written` names each page as the FILE is called, for GitHub is asked for that name', [r.written, files.filter((f) => /refund|price/i.test(f))]);
  ok([...r.written, ...again.written].every((x) => files.includes(x.written)) && files.includes(r.source) && eq(again.written, r.written), 'every name in the answer is one the folder has, also the summary, the source text and the second time', [r.written, r.source]);
  ok(agent.ok && !('written' in agent) && agent.pages_written.includes('concepts/refund.md'), 'the agents’ answer is as it was', agent.pages_written);
  // Where capitals are seen both can be there, and each is itself. (On a Mac the second one is the first.)
  const l = world(); for (const f of ['Refund', 'refund']) writeFileSync(l.at(`acme/wiki/concepts/${f}.md`), `${front('concept')}# ${f}\n\nold\n`); const both = readdirSync(l.at('acme/wiki/concepts')).filter((f) => /^refund/i.test(f)); const q = await l.app({ ...args, additional_pages: [args.additional_pages[0]] });
  ok(q.written[1].written === `acme/wiki/concepts/${both.length === 2 ? 'refund' : 'Refund'}.md`, 'both spellings are there: the one that was meant', [both, q.written]);
}

section('§2 it goes on');
{
  const w = world(); const a = await w.app(save()); const was = w.all(); const b = await w.app(save());
  ok(b.ok === true && eq(a.written, b.written) && a.source === b.source, 'asked again: never "Already saved", the same answer', b.error || [a.written, b.written]);
  ok(eq(w.all(), was), 'and not one line stands twice: summary, pages, index, log, source', Object.keys(was).filter((f) => w.all()[f] !== was[f]));
  const wrong = []; let k = 1;
  for (; k < 300; k++) {
    const v = world(); stopAt = k; ops = 0; dead = false; try { await v.app(save()); } catch { /* the program is gone */ } const was_ = dead; stopAt = 0; dead = false; if (!was_) break;
    rmSync(v.at('acme/.write-lock'), { force: true, recursive: true });
    const r = await v.app(save()); const now = v.all(), must = whole.all(); const bad = Object.keys({ ...now, ...must }).filter((f) => now[f] !== must[f]);
    if (!r.ok || r.written.length !== 4 || !r.source || bad.length) wrong.push([k, r.error, bad]);
  }
  ok(k > 20 && k < 300 && !wrong.length, `stopped at each of its ${k - 1} writes and asked again: the folder is the same as without a stop`, wrong.slice(0, 4));
  const v = world(); const c = await v.app(save()); const page = c.written[0].written; writeFileSync(v.at(page), v.read(page).replace('A closing word', 'His own word.\n\nA closing word')); const d = await v.app(save());
  ok(d.ok && v.read(page).includes('His own word.') && v.read(page).split('It costs 14 euro').length === 2, 'he wrote in the summary in between: his line stays, nothing is doubled', v.read(page));
  const x = world(); await x.app(save()); writeFileSync(x.at('acme/wiki/log.md'), x.read('acme/wiki/log.md').replace(/\n/g, '\r\n')); await x.app(save()); ok(x.read('acme/wiki/log.md').split('| The price').length === 2, 'a log with Windows line ends: the entry is found', x.read('acme/wiki/log.md'));
  await x.app(save({ summary_content: 'Another text under the same title.' })); ok(x.read('acme/wiki/log.md').split('| The price').length === 3, 'ANOTHER SAVE OF THE SAME TITLE AND DAY HAS AN ENTRY OF ITS OWN: the entry is known by its summary, not by its title');
  const y = world(); const e = await y.app(save()); const f = await y.app(save(), { day: '2026-12-21' }); ok(e.written[0].written !== f.written[0].written, 'another day is another summary: that is why the caller fixes the day at the first try');
}

{
  // Only one source text is kept for a summary: two saves under one name, and the second takes the first one's away.
  const w = world(); const one = save({ source_text: 'FIRST source, 3 May' }), two = save({ source_text: 'SECOND source, 4 June' }); const a = await w.app(one), b = await w.app(two); const was = w.all(); const c = await w.app(one), d = await w.app(two);
  ok(a.ok && b.ok && w.read(a.source) === one.source_text && w.read(b.source) === two.source_text && a.written[0].written !== b.written[0].written && c.source === a.source && d.source === b.source && eq(w.all(), was), 'THE SAME WORDS WITH ANOTHER SOURCE TEXT: both sources stay, and each save asked again finds its own', [a.source, b.source, c.source, d.source]);
  // Two saves whose names would be the same: found with the sum the name is made of. Is it made otherwise one day, the check goes red.
  const seen = new Map(); let pair = null; const v = world(); const small = (i) => ({ domain: 'acme', title: 'Price', summary_content: 'Same words.', source_text: `source number ${i}` });
  const hash = (i) => createHash('sha256').update(`Price\nSame words.\n\nsource_text\nsource number ${i}`).digest('hex').slice(0, 4);
  for (let i = 0; !pair && i < 5000; i++) { const h = hash(i); if (seen.has(h)) pair = [seen.get(h), i]; seen.set(h, i); }
  const e = await v.app(small(pair[0])); const f = await v.app(small(pair[1])); const old = v.all(); const g = await v.app(small(pair[0])), h = await v.app(small(pair[1]));
  ok(e.written[0].written.endsWith(`-${hash(pair[0])}.md`) && f.written[0].written !== e.written[0].written && v.read(e.source) === small(pair[0]).source_text && v.read(f.source) === small(pair[1]).source_text && g.source === e.source && h.source === f.source && eq(v.all(), old), 'TWO SAVES WITH ONE SHORT NAME: the second gets a longer one, both sources stay, also asked again', [e.written[0], f.written[0], g.source, h.source]);
  const x = world(); const m = save({ source_text: 'line one\nline two' }); const n = await x.app(m); writeFileSync(x.at(n.source), `HIS NOTE\n${x.read(n.source)}`); const o = await x.app(m);
  ok(o.ok && o.source === null && x.read(n.source) === 'HIS NOTE\nline one\nline two' && (o.warnings || []).some((t) => /source text was not kept/.test(t)), 'HE WROTE IN THE KEPT SOURCE TEXT: his words stay, `source: null` and a warning, so its lines are found missing and kept', [o.source, o.warnings, x.read(n.source)]);
  writeFileSync(x.at(n.source), 'line one\r\nline two'); const q = await x.app(m); ok(q.source === n.source, 'only other line ends (git on Windows): no edit of his', q.source);
}

section('§3 what cannot be written');
{
  const w = world(); const was = w.all(); const free = await acquireFileLock(w.at('acme'), { op: 'test' }); const r = await w.app(save()); await free();
  ok(r.ok === false && r.conflict === 'file_lock' && eq(w.all(), was), 'the domain is locked: refused with `conflict`, nothing written', r);
  const a = await w.app(save()); const free2 = await acquireFileLock(w.at('acme'), { op: 'test' }); const b = await w.app(save()); await free2(); ok(a.ok && b.ok === false && b.conflict === 'file_lock', 'also when the summary is there: later, never "done"', b);
  ok(!existsSync(w.at('acme/.write-lock')), 'the lock is given back');
  const d = await w.app(save({ title: '' })); ok(d.ok === false && !d.conflict && !('written' in d), 'a refusal of the tool stays one', d);
  const x = world(); const y = await x.app(save({ dry_run: true })); ok(y.ok && !y.dry_run && y.written?.length === 4 && existsSync(x.at(y.written[0].written)), 'a saved text that says `dry_run: true` is written: the server has told the person that it is saved', y);
  C.setDefaultDomain?.('other'); const z = world(); const before = z.all(); let said = null; try { said = (await z.app(save({ domain: undefined }))).ok; } catch (err) { said = err.name; } ok(said !== true && eq(z.all(), before), 'WITHOUT A DOMAIN NOTHING IS WRITTEN: the tool would take the default one, a brain of his own', said); C.setDefaultDomain?.(null);
  const bad = []; for (const day of [undefined, null, '', '2026-12-2', '20-12-2026', '2026-12-20T10:00', '../../x', 5]) { const q = world(); const old = q.all(); try { await q.app(save(), { day }); bad.push(day); } catch { if (!eq(q.all(), old)) bad.push(day); } } ok(!bad.length, 'no day, or no whole one: it throws before anything is written. With today instead, a stop at midnight made two summaries', bad);
}

section('§4 the tool for agents');
{
  const w = world(); const r = await w.tool(save({ day: DAY, app: { day: DAY } }));
  ok(r.ok && r.summary_path.includes(TODAY) && !r.summary_path.includes(DAY) && !('written' in r) && !('source' in r), 'an agent that sends a day gets today, and its answer has nothing new', [r.summary_path, Object.keys(r)]);
  ok(eq(Object.keys(r), ['ok', 'domain', 'title', 'summary_path', 'pages_written', 'changes', 'links', 'source_check', 'warnings', 'report', 'next']) || eq(Object.keys(r), ['ok', 'domain', 'title', 'summary_path', 'pages_written', 'changes', 'links', 'source_check', 'report', 'next']), 'the fields of its answer are those of before, in their order', Object.keys(r));
  const was = w.all(); const again = await w.tool(save({ day: DAY })); ok(again.ok === false && /^Already saved to summaries\//.test(again.error) && eq(w.all(), was), 'the same once more: "Already saved", as before', again);
  const free = await acquireFileLock(w.at('acme'), { op: 'test' }); const locked = await w.tool(save()); await free(); ok(/^Already saved/.test(locked.error), 'also while another program writes: the order of its answers is as before', locked.error);
  const v = world(); const extra = await v.tool(save(), { day: DAY }, { day: DAY }); ok(extra.ok && !('written' in extra) && extra.summary_path.includes(TODAY), 'more things handed to the tool change nothing: the way for the app is a function of its own', extra.summary_path);
  const dry = world(); const old = dry.all(); const d = await dry.tool(save({ dry_run: true })); ok(d.ok && d.dry_run === true && eq(dry.all(), old), 'a preview still writes nothing');
  ok(!tools.some((t) => t.handler === compileForApp) && tools.find((t) => t.definition.name === 'compile_to_wiki').handler === compileToWikiHandler && !('day' in compileToWikiDefinition.inputSchema.properties), 'the new way is in no list of tools, and the tool has no new argument');
}
done();
