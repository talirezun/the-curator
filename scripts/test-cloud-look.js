#!/usr/bin/env node
/**
 * test-cloud-look.js: Look, what came from Claude and ChatGPT and what became of it; and what the person can do about it.
 *
 *   §1  the list: every save once, where it lies now, what was left out
 *   §2  one save: the texts that are not in the pages
 *   §3  Undo: with the Undo the app has; not made again, no text lost
 *   §4  “I have read it”: the plan becomes the brief
 *   §5  a page he deleted before it was sent: Bring it back
 *   §6  a damaged record: put aside, and the server is asked again
 *   §7  the routes
 *   §8  what cannot be read, and what changes in the moment of a press
 *   §9  a sync copy beside a record, a brain that cannot be read, Undo while Back up runs
 *   §10 how often the list reads a file, and that a press reads it again
 *
 * The app's real files in a temporary folder: the record of the saves, the maker, the page writer, the ledger, Undo. A press
 * is makeAll() of cloud-fold.js. Offline, invented data.
 */
import { cpSync, appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
console.error = console.warn = () => {};
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-look-'))); mkdirSync(path.join(T, 'user')); mkdirSync(path.join(T, 'logs'));
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(T, 'user'), CURATOR_TEST_LOG_FALLBACK_DIR: path.join(T, 'logs'), CURATOR_NO_OPEN: '1' });
let router = null;
try { router = (await import('../src/routes/cloud-saves.js')).default; } catch (err) { ok(false, 'src/routes/cloud-saves.js can be loaded', err.message.split('\n')[0]); done(); }
const C = await import('../src/brain/config.js'); const CC = await import('../src/brain/cloud-config.js'); const P = await import('../src/brain/paths.js'); const W = await import('../src/brain/working-state.js');
const L = await import('../src/brain/cloud-ledger.js'); const { openUnsent } = await import('../src/brain/cloud-unsent.js'); const { makeAll } = await import('../src/brain/cloud-fold.js');
const { compileForApp } = await import('../mcp/tools/compile.js'); const { createStorageAdapter } = await import('../mcp/storage/local.js');

const SERVER = 'curator-abc123', ME = W.installId(), ID = 'deadbeef', T0 = Date.parse('2026-12-20T10:00:00Z'), NOW = Date.parse('2026-12-24T10:00:00Z');
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const express = (await import('express')).default; const app = express(); app.use(express.json()); app.use('/api/cloud-saves', router); app.use('/api/health', (await import('../src/routes/health.js')).default);
const http = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); const at = `http://127.0.0.1:${http.address().port}`;
const call = async (method, p, body, headers = { Origin: at }) => { const r = await fetch(`${at}/api${p}`, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* none */ } return { status: r.status, ...j, text: t }; };
const look = () => call('GET', '/cloud-saves'), one = (n) => call('GET', `/cloud-saves/one?server=${SERVER}&n=${n}`);

let worlds = 0;
async function world(saves) {
  const base = path.join(T, `w${++worlds}`); mkdirSync(base); C.__setDomainsDirOverride(base); process.env.CURATOR_TEST_DOMAINS_DIR = base; C.setKeepHandoffs(true);
  rmSync(P.getCloudUnsentDir(), { recursive: true, force: true });
  CC.writeCloudSettings({ on: true, worker: SERVER, subdomain: 'x', accountId: 'a'.repeat(32), domains: [] }, { domainsDir: base });
  const w = {
    base, n: 0, at: (p) => path.join(base, p), read(p) { return existsSync(this.at(p)) ? readFileSync(this.at(p), 'utf8') : null; }, write(p, t) { mkdirSync(path.dirname(this.at(p)), { recursive: true }); writeFileSync(this.at(p), t); },
    unsent: () => openUnsent({ dir: P.getCloudUnsentDir(), base, installId: ME }),
    async add(tool, args, o = {}) { const n = ++w.n; const body = JSON.stringify(args); const brain = o.brain || ID; await w.unsent().keep(SERVER, [{ n, at: new Date(T0 + n * 60000).toISOString(), app: 'claude', tool, project: 'acme', scope: null, sha: sha256(`${tool}\n${brain}\n${body}`), body, ...o, brain }]); return n; },
    press: () => makeAll({ server: SERVER, by: ME, unsent: w.unsent(), writePages: (a, o) => compileForApp(a, createStorageAdapter({ domainsPath: base }), o), now: () => NOW }),
    ledger: () => L.readLedger(w.read(`.curator/cloud-saves/${ME}.jsonl`) || '').lines, pages: () => readdirSync(w.at('acme/wiki/concepts')).filter((f) => f.endsWith('.md')).sort(),
    async proven() { const all = readdirSync(base, { recursive: true }).map((f) => String(f).split(path.sep).join('/')); return L.throughOf({ ledgers: [w.read(`.curator/cloud-saves/${ME}.jsonl`)], kept: all.filter((f) => f.startsWith('.curator/cloud-saves/kept/')).map((f) => w.read(f)), onGitHub: all, notSent: [] }, SERVER); },
  };
  for (const s of saves) await w.add(...s);
  return w;
}
const START = ['start_project', { project: 'Acme', brief: '# Acme\n\nThe plan.\n\n## Plan\n- T-001 | Login | claude | needs:\n' }];
const pages = (title, list, text = `About ${title}.`) => ['compile_to_wiki', { domain: 'acme', title, summary_content: text, additional_pages: list.map(([p, content]) => ({ path: `concepts/${p}.md`, content })) }];

section('§1 the list');
let w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']]), ['save_working_state', { domain: 'work', project: 'site', headline: 'x' }, { brain: 'home:work', project: 'site', scope: 'claude', app: 'chatgpt' }]]);
{
  ok((await look()).saves.length === 0, 'nothing is made yet: an empty list, no error');
  await w.press(); const l = await look(); const by = (n) => l.saves.find((s) => s.n === n);
  ok(l.ok && l.saves.map((s) => s.n).join() === '3,2,1' && l.more === 0 && !l.damaged.length && l.trouble === null, 'each save once, the newest first', l);
  ok(by(2).state === 'made' && by(2).domain === 'acme' && by(2).app === 'Claude' && by(2).at === '2026-12-20T10:02:00.000Z' && by(2).files.includes('acme/wiki/concepts/login.md') && by(1).why === 'plan', 'when, which app, which brain, the files it became', [by(1), by(2)]);
  ok(by(3).state === 'left' && by(3).app === 'ChatGPT' && by(3).why && by(3).leftOut === 1 && by(3).undo === null, 'one that could not be made: said, with the reason', by(3));
  const { renameDomain } = await import('../src/brain/files.js'); await renameDomain('acme', 'acme-two', 'Acme two'); ok((await look()).saves.find((s) => s.n === 2).domain === 'acme-two', 'found by its number after the brain was renamed'); await renameDomain('acme-two', 'acme', 'Acme');
  // Another computer's ledger, a save with two lines, a file nobody can read.
  const more = (o) => L.ledgerLine({ server: SERVER, sha: 'a'.repeat(64), at: '2026-12-21T10:00:00.000Z', made: '2026-12-22T08:00:00.000Z', app: 'claude', brain: ID, state: 'made', files: ['acme/wiki/a.md'], kept: 0, ...o });
  w.write('.curator/cloud-saves/ffffffff.jsonl', more({ n: 9 }) + more({ n: 9, state: 'deleted' }) + more({ n: 9, made: '2026-12-23T08:00:00.000Z', state: 'by-setting', why: 'latest-only' }) + more({ n: 10, app: '__proto__' }) + more({ n: 11 }) + more({ n: 11, state: 'deleted' }));
  w.write('.curator/cloud-saves/eeeeeeee.jsonl', '{"cut'); const m = await look();
  ok(m.saves.filter((s) => s.n === 9).length === 1 && m.saves.find((s) => s.n === 9).state === 'by-setting' && m.saves.find((s) => s.n === 9).why === 'latest-only' && m.saves.find((s) => s.n === 11).state === 'deleted' && m.saves.find((s) => s.n === 10).app === 'an app', 'made on another computer: there too; of several lines the one that counts now', m.saves.slice(0, 3));
  ok(m.damaged.join() === 'eeeeeeee.jsonl' && m.saves.length === 6, 'a ledger that cannot be read is named, and hides nothing', m.damaged);
  const many = Array.from({ length: 250 }, (_, i) => more({ n: 100 + i })).join(''); w.write('.curator/cloud-saves/ffffffff.jsonl', many); const b = await look(); ok(b.saves.length === 200 && b.more === 53, 'very many: the newest 200, and how many more', [b.saves.length, b.more]);
}

section('§2 one save');
{
  w = await world([START, pages('Long', [['long', '# Long\n\nA line.\n\n## Key Facts\n- One fact.\n- One fact.\n']]), ['save_working_state', { domain: 'work', project: 'site', headline: 'Only here' }, { brain: 'home:work', project: 'site', scope: 'claude' }]]); await w.press();
  const f = await one(3); ok(f.ok && f.whole?.headline === 'Only here' && !('s' in f), 'one that became nothing: its whole text, field by field', f.text);
  const line = w.ledger().find((l) => l.n === 2); const g = await one(2); ok(g.ok && g.lines.length === line.kept && g.whole === null, 'one that was made: exactly the lines that were left out', [line.kept, g.lines]);
  const kept = `.curator/cloud-saves/kept/b-${ID}.${ME}.jsonl`; w.write(kept, (w.read(kept) || '') + L.keptLines({ server: SERVER, n: 2, made: 'another try' }, [{ field: 'x', line: 1, text: 'OF ANOTHER TRY' }]) + L.keptLines({ server: 'curator-ffffff', n: 2, made: line.made }, [{ field: 'x', line: 1, text: 'OF ANOTHER SERVER' }]));
  ok(!/OF ANOTHER/.test((await one(2)).text), 'nothing of another try or another server');
  ok((await one(77)).status === 404 && (await call('GET', '/cloud-saves/one?server=../x&n=1')).status === 400 && (await call('GET', `/cloud-saves/one?server=${SERVER}&n=1.5`)).status === 400, 'none of that number: 404; no number, no name: 400');
}

section('§3 Undo');
{
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); await w.add(...pages('Price', [['login', '# Login\n\nNow the price is 15 crowns and paid yearly.'], ['price', '# Price\n\nFifteen.']])); await w.press();
  const before = w.read('acme/wiki/concepts/login.md'); let l = await look(); const by = (n) => l.saves.find((s) => s.n === n);
  ok(by(3).undo?.domain === 'acme' && by(3).undo.id && by(2).undo === null && by(1).undo === null, 'offered only on the newest save of a brain that made pages', l.saves.map((s) => [s.n, s.undo]));
  ok(by(3).undoNo === null && /newer save/.test(by(2).undoNo) && /Only pages/.test(by(1).undoNo) && l.saves.every((s) => s.backNo === null), 'and where it is not, the list says why, in words', l.saves.map((s) => [s.n, s.undoNo, s.backNo]));
  const undo = (u) => call('POST', `/health/${u.domain}/changes/${u.id}/undo`, {});
  const u = await undo(by(3).undo); l = await look();
  ok(u.ok === true && w.pages().join() === 'login.md' && !w.read('acme/wiki/concepts/login.md').includes('15 crowns') && w.read('acme/wiki/concepts/login.md').includes('14 euro') && before.includes('15 crowns'), 'with the Undo of the app: the new page is gone, the other is as it was before that save', [u, w.pages()]);
  ok(by(3).undone === true && by(3).undo === null && /You took it back/.test(by(3).undoNo) && by(2).undo !== null, 'and it is said; now the one before can be undone', l.saves.map((s) => [s.n, s.undone, s.undo]));
  const r = await w.press(); ok(!w.pages().includes('price.md') && !w.read('acme/wiki/concepts/login.md').includes('15 crowns') && r.stopped === null, 'NOT MADE AGAIN with the next backup', [w.pages(), r]);
  const text = await one(3); l = await look(); ok(text.whole?.additional_pages[1].content.includes('Fifteen.') && by(3).state === 'left' && by(3).why === 'undone' && by(3).back === false && /copied/.test(by(3).backNo), 'ITS WHOLE TEXT IS KEPT', [by(3), text.text.slice(0, 200)]);
  ok((await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 3 })).why === 'not-possible' && !w.pages().includes('price.md'), 'what he took back himself is not brought back by a press: its text can be copied');
  ok(await w.proven() === 3, 'and the server may let it go: an undone save does not hold back all later ones', await w.proven());
  const x = w.unsent(); await x.sent(SERVER, new Set()); const pb = await x.putBack(); ok(pb.his.some((h) => h.n === 3), 'nor made again after it had to give way to something new on GitHub', pb);
}
{
  w = await world([START, ...Array.from({ length: 5 }, (_, i) => pages(`Many ${i}`, [[`p${i}`, `# P\n\nText ${i}.`]]))]); await w.press(); const h = await call('GET', '/health/acme/changes'); const l = await look();
  ok(h.changes.length === 1 && l.saves.filter((s) => s.undo).map((s) => s.n).join() === '6', 'ONE COPY A PRESS AND BRAIN, for the newest save: a copy for each made a press of 200 saves three times as long', [h.changes, l.saves.map((s) => s.undo)]);
  await call('POST', `/health/acme/changes/${h.changes[0].id}/undo`, {}); const o = (await look()).saves; ok(o.every((s) => s.undo === null) && /no copy/.test(o.find((s) => s.n === 5).undoNo), 'and the one before it is then not offered: there is no copy of it', o.map((s) => s.undoNo));
}
{
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); appendFileSync(w.at('acme/wiki/concepts/login.md'), '\nMy own line.\n');
  const l = await look(); const s = l.saves.find((x) => x.n === 2); const r = await call('POST', `/health/acme/changes/${s.undo.id}/undo`, {});
  ok(r.status === 409 && w.read('acme/wiki/concepts/login.md').includes('My own line.') && w.read('acme/wiki/concepts/login.md').includes('14 euro') && (await w.unsent().list()).every((e) => !e.undone), 'HE WROTE IN THE PAGE: nothing is undone, nothing is marked', r.text);
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); const sent = w.unsent(); await sent.sent(SERVER, new Set([1, 2])); const u2 = (await look()).saves.find((x) => x.n === 2).undo; const r2 = await call('POST', `/health/acme/changes/${u2.id}/undo`, {}); ok(r2.ok && w.pages().length === 0 && (await look()).saves.find((x) => x.n === 2).undone, 'also when GitHub has it already and the record here is gone', r2.text);
}
{
  // Row 16: Undo records follow a brain across renameDomain (undone stays undone; not-undone can still be undone).
  const { renameDomain } = await import('../src/brain/files.js');
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press();
  const u1 = (await look()).saves.find((x) => x.n === 2).undo;
  ok((await call('POST', `/health/${u1.domain}/changes/${u1.id}/undo`, {})).ok, 'undo before rename succeeds');
  await w.unsent().sent(SERVER, new Set([1, 2]));   // GitHub has it: only the copy for Undo still says undone
  await renameDomain('acme', 'acme-renamed', 'Acme renamed');
  const afterUndone = (await look()).saves.find((x) => x.n === 2);
  ok(afterUndone.domain === 'acme-renamed' && afterUndone.undone === true, 'after rename, Look still says the undone save is undone', afterUndone);

  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press();
  await renameDomain('acme', 'acme-renamed', 'Acme renamed');
  const beforeUndo = (await look()).saves.find((x) => x.n === 2);
  ok(beforeUndo.domain === 'acme-renamed' && beforeUndo.undo?.domain === 'acme-renamed', 'a save not undone keeps its Undo after rename', beforeUndo);
  const ur = await call('POST', `/health/${beforeUndo.undo.domain}/changes/${beforeUndo.undo.id}/undo`, {});
  ok(ur.ok && !existsSync(w.at('acme-renamed/wiki/concepts/login.md')) && (await look()).saves.find((x) => x.n === 2).undone === true,
    'and can still be undone after the rename', ur.text);
}

section('§4 “I have read it”');
{
  w = await world([START]); await w.press(); let l = await look(); const p = l.plans[0];
  ok(l.plans.length === 1 && p.domain === 'acme' && p.text.includes('T-001 | Login') && p.app === 'Claude' && p.brief === null && p.sha === sha256(readFileSync(w.at('acme/state/project.md.from-cloud'))), 'the plan with its app; his brief is the empty form: nothing to compare', l.plans);
  const read = (o) => call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: p.sha, briefSha: p.briefSha, ...o });
  ok((await read({ sha: 'a'.repeat(64) })).status === 409 && (await read({ briefSha: null })).status === 409 && existsSync(w.at('acme/state/project.md.from-cloud')), 'NOT WHAT HE SAW: a newer plan, or his brief was changed meanwhile: nothing is done');
  const r = await read(); const b = await W.readProjectBrief('acme', 'acme');
  ok(r.ok && b.text.includes('T-001 | Login') && !existsSync(w.at('acme/state/project.md.from-cloud')) && !(await look()).plans.length, 'it becomes the brief, and is no longer unread', r.text);
  ok(b.authoredBy?.kind === 'agent' && b.authoredBy.harness === 'Claude', 'with the stamp of an agent: never “the owner’s own words, typed by hand”', b.authoredBy);
  ok(readdirSync(w.at('acme/state')).filter((f) => f.includes('.kept-')).length === 0, 'the empty form is not worth a copy');
  await w.press(); ok(await w.proven() === 1, 'the plan is gone from its place and the server may still let it go', await w.proven());

  w = await world([START]); await w.press(); await W.saveProjectBriefText('acme', 'acme', '# Mine\n\nMy very own words.\n', { replace: true }); l = await look(); const q = l.plans[0];
  ok(q.brief?.includes('My very own words.'), 'he wrote a brief himself: both are shown', q);
  const no2 = await call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: q.sha, briefSha: 'b'.repeat(64) }); ok(no2.status === 409 && !readdirSync(w.at('acme/state')).some((f) => f.includes('.kept-')), 'he changed it since he looked: nothing is done, and no copy is left');
  const r2 = await call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: q.sha, briefSha: q.briefSha }); const copy = readdirSync(w.at('acme/state')).filter((f) => f.startsWith('project.md.kept-'));
  ok(r2.ok && copy.length === 1 && w.read(`acme/state/${copy[0]}`).includes('My very own words.') && (await W.readProjectBrief('acme', 'acme')).text.includes('T-001'), 'HIS OWN WORDS LIE BESIDE IT, whole', copy);
  ok((await call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: q.sha, briefSha: q.briefSha })).status === 404 && (await call('POST', '/cloud-saves/plan-read', { domain: 'nobody', sha: q.sha, briefSha: null })).status === 404, 'a second press, or no such brain: there is no plan');
  const side = '../side/state/project.md.from-cloud'; w.write(side, 'x'); ok((await call('POST', '/cloud-saves/plan-read', { domain: '../side', sha: sha256('x'), briefSha: null })).status === 404 && w.read(side) === 'x', 'nor for a folder that is no brain of his');
}

section('§5 Bring it back');
{
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.'], ['other', '# Other\n\nText.']])]); await w.press();
  rmSync(w.at('acme/wiki/concepts/login.md')); let s = (await look()).saves.find((x) => x.n === 2); ok(s.back === false, 'deleted just now: not yet, its text is not kept');
  await w.press(); s = (await look()).saves.find((x) => x.n === 2); ok(s.state === 'left' && s.why === 'page-gone' && s.back === true && !w.pages().includes('login.md'), 'after the next backup: “you deleted it”, and it can be brought back', s);
  appendFileSync(w.at('acme/wiki/concepts/other.md'), '\nMy own line.\n');
  const r = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); ok(r.ok && r.domain === 'acme' && w.read('acme/wiki/concepts/login.md').includes('14 euro') && w.read('acme/wiki/concepts/other.md').includes('My own line.'), 'the page is there again; what he wrote in the other one stays', r.text);
  s = (await look()).saves.find((x) => x.n === 2); ok(s.back === false && /are there/.test(s.backNo) && (await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 })).why === 'there-already' && await w.proven() === 2, 'once is enough');
  ok((await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 1 })).status === 409, 'not for a plan');
  rmSync(w.at('acme/wiki/concepts/login.md')); w.write('copy/CLAUDE.md', readFileSync(w.at('acme/CLAUDE.md'), 'utf8')); mkdirSync(w.at('copy/wiki'), { recursive: true }); const two = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); s = (await look()).saves.find((x) => x.n === 2); ok(two.status === 409 && two.why === 'brain-gone' && !w.pages().includes('login.md') && s.back === false && /twice/.test(s.backNo) && s.domain === null && s.twice === true && (await look()).saves.filter((x) => x.twice).every((x) => x.brain === s.brain), 'two folders carry the number of that brain: written into neither', two.text);
}

section('§6 a damaged record');
{
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); const dir = path.join(P.getCloudUnsentDir(), SERVER, '0000000002'); writeFileSync(path.join(dir, 'save.json'), '{"cut');
  const stopped = await w.press(); const l = await look(); ok(stopped.stopped?.why === 'unsent-damaged' && l.ok && l.trouble?.why === 'unsent-damaged' && l.trouble.server === SERVER && l.trouble.n === 2, 'it stops every press: the list says so, and which one', [stopped, l.trouble]);
  ok((await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 1 })).why === 'not-damaged' && (await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 9 })).status === 404, 'one that can be read is never put aside');
  const { acquireFileLock } = await import('../src/brain/write-registry.js'); const free = await acquireFileLock(P.getCloudUnsentDir(), { op: 'cloud-press' }); const busy = await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 2 }); await free(); ok(busy.status === 409 && busy.why === 'locked' && existsSync(dir), 'a backup is using the records: not now', busy.text);
  const r = await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 2 }); const there = readdirSync(path.join(P.getCloudUnsentDir(), SERVER));
  ok(r.ok && !there.concat(readdirSync(P.getCloudUnsentDir())).includes('.write-lock') && (await w.unsent().list()).map((e) => e.n).join() === '1' && there.some((f) => f.startsWith('.damaged-')) && (await look()).trouble === null, 'put aside, not deleted: the others go on, and the server is asked for it again', there);
  ok((await w.press()).made.length === 1, 'the next press works');
}

section('§7 the routes');
{
  const posts = ['plan-read', 'bring-back', 'set-aside']; const open = [];
  for (const p of posts) for (const h of [{}, { Origin: 'https://evil.test' }]) { const r = await call('POST', `/cloud-saves/${p}`, { server: SERVER, n: 1 }, h); if (r.status !== 403) open.push([p, r.status]); }
  ok(!open.length && (await call('GET', '/cloud-saves', undefined, { 'Sec-Fetch-Site': 'cross-site' })).status === 403, 'only from the app\'s own page', open);
  const wrong = []; for (const [p, b] of [['bring-back', {}], ['bring-back', { server: SERVER, n: '1' }], ['bring-back', { server: '..', n: 1 }], ['set-aside', { server: SERVER, n: 1, x: 1 }], ['set-aside', { server: 'copies/..', n: 1 }], ['plan-read', { domain: 'acme', sha: 'x', briefSha: null }], ['plan-read', { domain: 7, sha: 'a'.repeat(64), briefSha: null }], ['plan-read', { domain: 'acme', sha: 'a'.repeat(64) }]]) { const r = await call('POST', `/cloud-saves/${p}`, b); if (r.status !== 400) wrong.push([p, b, r.status]); }
  ok(!wrong.length, 'a wrong wish is refused', wrong);
  const R = await import('../src/brain/write-registry.js'); const free = R.registerWrite('acme', 'ingest'); const busy = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); free(); ok(busy.status === 409, 'not while something else writes', busy.status);
  ok(/app\.use\('\/api\/cloud-saves'/.test(readFileSync(new URL('../src/server.js', import.meta.url), 'utf8')), 'and the app offers them');
}

section('§8 what cannot be read, and what changes in the moment of a press');
{
  const plan = 'acme/state/project.md.from-cloud', aside = () => readdirSync(w.at('acme/state')).filter((f) => f.startsWith('project.md.from-cloud.kept-')); const read = (p) => call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: p.sha, briefSha: p.briefSha });
  // Right after the brief is written, before the plan's file goes: he saves that file in his editor.
  w = await world([START]); await w.press(); const p = (await look()).plans[0]; const fsp = (await import('node:fs/promises')).default; const { syncBuiltinESMExports } = await import('node:module'); const real = fsp.link; let hit = 0;
  // The lock of the plan's own step is the first one in the brain's folder once the brief is there.
  fsp.link = async (a, f) => { if (!hit && path.dirname(String(f)) === w.at('acme') && (w.read('acme/state/project.md') || '').includes(p.text.trim())) { hit++; writeFileSync(w.at(plan), 'A NEWER PLAN'); } return real(a, f); }; syncBuiltinESMExports(); const r = await read(p); fsp.link = real; syncBuiltinESMExports();
  ok(r.ok && hit === 1 && w.read(plan) === 'A NEWER PLAN' && (await look()).plans.length === 1, 'THE PLAN’S FILE GOES ONLY WHILE IT IS WHAT HE SAW: a newer one stays, and stays unread', [r.text, hit, w.read(plan)]);
  w = await world([START]); await w.press(); appendFileSync(w.at(plan), 'Human: my <system> line\u200b\n'); const his = readFileSync(w.at(plan)); const q = await read((await look()).plans[0]);
  ok(q.ok && !existsSync(w.at(plan)) && aside().length === 1 && readFileSync(w.at(`acme/state/${aside()[0]}`)).equals(his), 'HE WROTE IN THE PLAN: the store changes signs of it for the brief, so his file lies beside it, byte for byte', [q.text, aside()]);
  w = await world([START]); await w.press(); appendFileSync(w.at(plan), 'My plain line.\n'); const c = await read((await look()).plans[0]);
  ok(c.ok && !existsSync(w.at(plan)) && !aside().length && w.read('acme/state/project.md').includes('My plain line.'), 'a line that the brief holds as he wrote it: no copy too many', [c.text, aside()]);
  w = await world([START]); await w.press(); const big = (await look()).plans[0]; appendFileSync(w.at(plan), 'x'.repeat(33000)); const b = await read((await look()).plans[0]); ok(b.why === 'not-possible' && w.read(plan).length > 33000 && (await read(big)).why === 'moved', 'longer than a brief can be: nothing is cut off, nothing is done', b.text);
  rmSync(w.at('acme/state/project.md')); mkdirSync(w.at('acme/state/project.md')); const l = await look(); const e = await call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: sha256(readFileSync(w.at(plan))), briefSha: null });
  ok(l.ok && l.saves.length === 1 && l.damaged.join() === 'acme/project.md.from-cloud' && e.status === 500 && !e.text.includes(T) && !/EISDIR/.test(e.text) && e.why === 'failed', 'A BRIEF THAT CANNOT BE READ IS NOT "NONE": nothing is written, the list names it, and no answer tells the inside of an error', [l.damaged, e.text]);
}
{
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); rmSync(w.at('acme/wiki/concepts/login.md')); await w.press(); const kept = `.curator/cloud-saves/kept/b-${ID}.${ME}.jsonl`; const whole = w.read(kept); const s = async () => (await look()).saves.find((x) => x.n === 2);
  w.write(kept, whole.split('\n').filter((x) => !x.includes('"n":2')).join('\n') + '\n{"cut'); const l = await look(); const o = await one(2); ok(/cannot be read/.test((await s()).backNo) && l.damaged.join() === `kept/b-${ID}.${ME}.jsonl` && o.ok && o.unread === true && o.whole === null, 'A KEPT FILE THAT CANNOT BE READ: said so, never "not here any more"', [(await s()).backNo, l.damaged, o.text]);
  w.write(kept, whole.split('\n').filter((x) => !x.includes('"n":2')).join('\n')); ok(/not here any more/.test((await s()).backNo) && (await one(2)).unread === false && !(await look()).damaged.length, 'and "not here any more" only when all could be read');
  w.write(kept, whole); const { acquireFileLock } = await import('../src/brain/write-registry.js'); const J = await import('../src/brain/sync-job.js'); const back = () => call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); const p = (await look()).plans[0]; const plan = () => call('POST', '/cloud-saves/plan-read', { domain: 'acme', sha: p.sha, briefSha: p.briefSha });
  const free = await acquireFileLock(P.getCloudUnsentDir(), { op: 'cloud-press' }); const held = [await back(), await plan()]; await free(); let during; await J.runSyncJob('sync', async () => { during = [await back(), await plan()]; });
  ok([...held, ...during].every((r) => r.status === 409 && r.why === 'locked' && /Back up is running/.test(r.error)) && !w.pages().includes('login.md') && existsSync(w.at('acme/state/project.md.from-cloud')), 'WHILE A BACKUP RUNS nothing is made and nothing read, and the answer says why', [...held, ...during].map((r) => r.text));
  rmSync(P.getCloudUnsentDir(), { recursive: true }); ok((await back()).ok && !existsSync(P.getCloudUnsentDir()), 'without a folder of records none stays behind');
}
{
  w = await world([START, pages('A', [['a', '# A\n\nOne.']]), pages('B', [['b', '# B\n\nTwo.']])]); await w.unsent().undone(SERVER, 2); const r = await w.press(); const text = await one(2);
  ok(r.stopped === null && w.pages().join() === 'b.md' && text.whole?.additional_pages[0].content.includes('One.') && (await w.proven()) === 3, 'TAKEN BACK BEFORE IT HAD ANY LINE: not made, its text kept, and it holds nothing up', [r, w.pages(), await w.proven()]); const n = w.ledger().length; await w.press(); ok(w.ledger().length === n, 'and it is written down once');
}
for (const [what, harm] of [['a cut line in what it changed', (d) => { const f = readdirSync(d).find((x) => x.endsWith('.files.jsonl')); writeFileSync(path.join(d, f), `{"cut\n${readFileSync(path.join(d, f), 'utf8')}`); }], ['its text is missing', (d) => rmSync(path.join(d, 'save.json'))], ['what was fixed at the first try', (d) => writeFileSync(path.join(d, 'first.json'), '{"cut')]]) {
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); harm(path.join(P.getCloudUnsentDir(), SERVER, '0000000002')); const l = await look(); const r = await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 2 });
  ok(l.trouble?.why === 'unsent-damaged' && l.trouble.server === SERVER && l.trouble.n === 2 && r.ok && (await look()).trouble === null && readdirSync(path.join(P.getCloudUnsentDir(), SERVER)).some((f) => f.startsWith('.damaged-2-')) && (await w.press()).stopped === null, `a damaged record, ${what}: named, and it can be put aside`, [l.trouble, r.text]);
}
{
  ok((await call('GET', `/cloud-saves/one?server=${SERVER}&n=1`, undefined, { 'Sec-Fetch-Site': 'cross-site' })).status === 403, 'the text of one save: not for another page either');
  const R = await import('../src/brain/write-registry.js'); R.beginUpdate(); const u = await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 2 }); R.endUpdate(); ok(u.status === 409 && u.why === 'busy', 'not while the app is updated', u.text);
  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); rmSync(w.at('acme/wiki/concepts/login.md')); await w.press(); let seen = false; const t = setInterval(() => { seen ||= R.hasActiveWrites(); }, 1); const r = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); clearInterval(t); ok(r.ok && seen && !R.hasActiveWrites(), 'while it runs it counts as a write, and not after it', [r.text, seen]);
}
section('§9 a sync copy beside a record, a brain that cannot be read, Undo while Back up runs');
const login = () => pages('Login', [['login', '# Login\n\nIt costs 14 euro.']]); const aside = (b) => call('POST', '/cloud-saves/set-aside', { server: SERVER, ...b }); const K = await import('../src/brain/cloud-look.js'); const H = await import('../src/brain/health-undo.js');
{
  w = await world([START, login()]); await w.press(); await w.unsent().undone(SERVER, 1); const box = path.join(P.getCloudUnsentDir(), SERVER), copy = '0000000001 (copy)'; cpSync(path.join(box, '0000000001'), path.join(box, copy), { recursive: true });
  const held = await w.press(); const l = await look(); ok(held.stopped?.why === 'unsent-damaged' && l.trouble?.why === 'unsent-damaged' && l.trouble.server === SERVER && l.trouble.n === null && l.trouble.name === copy && l.saves.find((s) => s.n === 1).undone === true && l.saves.find((s) => s.n === 2).undone === false, 'A SYNC COPY OF A RECORD: it is named itself, by its own name, and what he took back is still said', [l.trouble, l.saves.map((s) => [s.n, s.undone])]);
  const no = [await aside({ n: 1 }), await aside({ n: 2 }), await aside({ name: '0000000001' }), await aside({ name: '../x' }), await aside({ name: '.' })];
  ok(no[0].why === 'not-damaged' && no[1].why === 'not-damaged' && no.slice(2).every((r) => r.status === 404) && existsSync(path.join(box, '0000000001', 'undone')) && existsSync(path.join(box, '0000000002')), 'A HEALTHY RECORD IS NEVER PUT ASIDE, whatever lies beside it, nor anything by a name that is none of these', no.map((r) => r.text));
  writeFileSync(path.join(box, '0000000002', 'first.json'), '{"cut'); const both = await aside({ n: 2 }); const r = await aside({ name: copy }); ok(both.ok && r.ok && (await look()).trouble === null && readdirSync(box).filter((f) => !f.startsWith('.')).join() === '0000000001' && readdirSync(box).filter((f) => f.startsWith('.damaged-')).length === 2 && (await w.press()).stopped === null, 'a damaged one beside it can be put aside, and so can the copy; the healthy one stays and the next press works', [both.text, r.text, readdirSync(box)]);
}
{
  const dark = (p, on) => { if (on) { rmSync(w.at(p), { recursive: true, force: true }); mkdirSync(w.at(p), { recursive: true }); } else rmSync(w.at(p), { recursive: true }); };   // a folder in its place cannot be read, also not by root
  w = await world([START, login()]); await w.press(); const u = (await look()).saves.find((s) => s.n === 2).undo; await H.undoHealthChange(u.domain, u.id); dark('other/CLAUDE.md', true);
  const l = await look(); const s = l.saves.find((x) => x.n === 2); const back = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 });
  ok(l.damaged.includes('other/CLAUDE.md') && s.undone === null && /cannot be read/.test(s.undoNo) && s.undo === null && !/gone|no copy/.test(`${s.undoNo}${s.backNo}`), 'A BRAIN THAT CANNOT BE READ: it is named, and of the others the list says so too, never "no copy" or "not undone"', [l.damaged, s, back.text]);
  const threw = await K.markMissed().then(() => false, () => true); ok(threw && (await w.unsent().list()).every((e) => !e.undone), 'AND THE LOOK BEFORE A RECORD MAY GO says that it could not look', threw);
  dark('other', false); await K.markMissed(); ok((await w.unsent().list()).find((e) => e.n === 2).undone, 'once it can be read, the mark is there');
  const fsp = (await import('node:fs/promises')).default, { syncBuiltinESMExports } = await import('node:module'), realRead = fsp.readFile; const readsOf = async (k) => { w = await world([START, ...Array.from({ length: k }, (_, i) => pages(`P${i}`, [[`p${i}`, `# P${i}\n\nx`]]))]); await w.press(); let n = 0; fsp.readFile = (...a) => { if (String(a[0]).endsWith('CLAUDE.md')) n++; return realRead(...a); }; syncBuiltinESMExports(); await K.markMissed(); fsp.readFile = realRead; syncBuiltinESMExports(); return n; };
  const few = await readsOf(2), lots = await readsOf(12); ok(few > 0 && lots === few, 'the look before a record may go reads the brains once, not for every record', [few, lots]);
  w = await world([START, login()]); await w.press(); rmSync(w.at('acme/wiki/concepts/login.md')); rmSync(w.at('acme/wiki/summaries'), { recursive: true }); await w.press(); dark('other/CLAUDE.md', true); const g = (await look()).saves.find((x) => x.n === 2); const b = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 });
  ok(g.state === 'left' && g.back === false && /cannot be read/.test(g.backNo) && b.status === 409 && b.why === 'brain-unreadable', 'the same for "Bring it back": not "its brain is gone"', [g, b.text]); dark('other', false); ok((await look()).saves.find((x) => x.n === 2).back === true, 'and it is offered again after that');
  // He took it back, the mark is missing, and the fold found the pages gone. Without its copy nobody knows that he did.
  await H.undoHealthChange('acme', (await H.listHealthChanges('acme'))[0].id).catch(() => {}); const box = H.domainUndoDir('acme'); renameSync(box, `${box}.x`); writeFileSync(box, ''); const n = (await look()).saves.find((x) => x.n === 2); const m = await call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); rmSync(box); renameSync(`${box}.x`, box); ok(n.undone === null && n.back === false && m.why === 'brain-unreadable', 'nor is a save brought back that he may have taken back himself', [n, m.text]);
  // The copies for Undo of this brain themselves.
  w = await world([START, login()]); await w.press(); const c = (await look()).saves.find((x) => x.n === 2).undo; await H.undoHealthChange(c.domain, c.id); const rec = path.join(H.domainUndoDir('acme'), c.id, 'record.json'); const text = readFileSync(rec); rmSync(rec); mkdirSync(rec);
  const q = await look(); const t = await K.markMissed().then(() => false, () => true); ok(t && q.saves.find((x) => x.n === 2).undone === null && /cannot be read/.test(q.saves.find((x) => x.n === 2).undoNo) && q.damaged.length === 1, 'a copy for Undo that cannot be read: the same', [q.damaged, q.saves.map((x) => x.undoNo)]);
  rmSync(rec, { recursive: true }); writeFileSync(rec, text); await K.markMissed(); ok((await w.unsent().list()).find((e) => e.n === 2).undone, 'and the mark comes once it can');
}
{
  const { acquireFileLock } = await import('../src/brain/write-registry.js'); const J = await import('../src/brain/sync-job.js'); w = await world([START, login()]); await w.press(); const u = (await look()).saves.find((s) => s.n === 2).undo; const undo = (x) => call('POST', `/health/${x.domain}/changes/${x.id}/undo`, {});
  await H.withHealthUndo('acme', { kind: 'fix', title: 'A fix' }, async () => (await import('../src/brain/atomic-write.js')).writeFileAtomic(w.at('acme/wiki/concepts/own.md'), '# Own\n')); const plain = { domain: 'acme', id: (await H.listHealthChanges('acme')).find((c) => c.kind === 'fix').id };
  const free = await acquireFileLock(P.getCloudUnsentDir(), { op: 'cloud-press' }); const held = await undo(u); await free(); let during; await J.runSyncJob('sync', async () => { during = await undo(u); });
  ok([held, during].every((r) => r.status === 409 && r.why === 'locked' && /Back up is running/.test(r.error)) && w.pages().includes('login.md'), 'THE UNDO OF A SAVE WHILE BACK UP RUNS: nothing is undone, and it says why', [held.text, during.text]);
  let ordinary; await J.runSyncJob('sync', async () => { ordinary = await undo(plain); }); ok(ordinary.ok && !w.pages().includes('own.md'), 'the Undo of an ordinary change of Wiki health goes on as before', ordinary.text);
  const r = await undo(u); const lock = await acquireFileLock(P.getCloudUnsentDir(), { op: 'cloud-press' }); await lock?.(); ok(r.ok && lock && !w.pages().includes('login.md'), 'after it, it works, and leaves no lock behind', [r.text, !!lock]);
  // The same with a slow disk: giving a lock back takes 150 ms. The answer must come after it, or "Back up now" pressed right then is refused.
  w = await world([START, login()]); await w.press(); const u2 = (await look()).saves.find((s) => s.n === 2).undo; const { promises } = await import('node:fs'), { syncBuiltinESMExports } = await import('node:module'), realUnlink = promises.unlink; let slow = 0;
  promises.unlink = async function (f, ...a) { if (path.basename(String(f)) === '.write-lock') { slow++; await new Promise((r) => setTimeout(r, 150)); } return realUnlink.call(this, f, ...a); }; syncBuiltinESMExports();
  let r2, held2; try { r2 = await undo(u2); held2 = [P.getCloudUnsentDir(), w.at('acme')].filter((d) => existsSync(path.join(d, '.write-lock'))).map((d) => path.basename(d)); } finally { promises.unlink = realUnlink; syncBuiltinESMExports(); }
  ok(r2.ok && slow === 2 && held2.length === 0, 'THE ANSWER COMES AFTER BOTH LOCKS ARE GIVEN BACK, also on a slow disk', [r2.text, slow, held2]);
}
section('§10 light: the list reads each file once, a press reads it again');
{
  const { promises } = await import('node:fs'); const { syncBuiltinESMExports } = await import('node:module');
  // Every read of a file through fs/promises, by name, while `fn` runs.
  const readsOf = async (fn) => {
    const real = promises.readFile, seen = new Map(); promises.readFile = function (f, ...a) { const k = String(f); seen.set(k, (seen.get(k) || 0) + 1); return real.call(this, f, ...a); }; syncBuiltinESMExports();
    try { await fn(); } finally { promises.readFile = real; syncBuiltinESMExports(); }
    return (name) => [...seen].filter(([f]) => path.basename(f) === name).map(([, n]) => n);
  };
  const brains = async (many) => { w = await world([]); for (let i = 0; i < many; i++) await w.add('start_project', { project: `Many ${i}`, brief: '# Many\n\nText.\n' }, { brain: `dead000${i}`, project: `many-${i}` }); await w.press(); let l; const of = await readsOf(async () => { l = await look(); }); return { l, of }; };
  const two = await brains(2), six = await brains(6), most = (r) => Math.max(...r.of('CLAUDE.md'));
  ok(two.l.saves.length === 2 && six.l.saves.length === 6 && six.l.saves.every((s) => s.domain) && six.of('CLAUDE.md').length === 6 && most(six) === most(two), 'A BRAIN IS NOT READ AGAIN FOR EACH OTHER BRAIN: six are read as often each as two', [two.of('CLAUDE.md'), six.of('CLAUDE.md')]);
  ok(six.of('save.json').join() === '1,1,1,1,1,1', 'and the record of a save once', six.of('save.json'));

  w = await world([START, pages('Login', [['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); rmSync(w.at('acme/wiki/concepts/login.md')); await w.press();
  const l = await look(), press = () => call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 }); ok(l.saves.find((s) => s.n === 2).back === true && l.trouble === null, 'the list: it can be brought back, and no record is damaged', l);
  w.write('copy/CLAUDE.md', w.read('acme/CLAUDE.md')); const r = await press();
  ok(r.status === 409 && r.why === 'brain-gone' && !w.pages().includes('login.md'), 'A SECOND BRAIN WITH THE SAME NUMBER SINCE THE LIST: the press sees it and writes nothing', r.text);
  rmSync(w.at('copy'), { recursive: true }); ok((await press()).ok && w.pages().includes('login.md'), 'gone again: the press sees that too');
  // Damaged right after the first look at it: a press looks twice, the list once. With the list's way it would say "not-damaged".
  const record = path.join(P.getCloudUnsentDir(), SERVER, '0000000002', 'save.json'), real = promises.readFile; let cut = false;
  promises.readFile = async function (f, ...a) { const out = await real.call(this, f, ...a); if (String(f) === record && !cut) { cut = true; writeFileSync(record, '{"cut'); } return out; }; syncBuiltinESMExports();
  let aside; try { aside = await call('POST', '/cloud-saves/set-aside', { server: SERVER, n: 2 }); } finally { promises.readFile = real; syncBuiltinESMExports(); }
  ok(cut && aside.ok && !existsSync(record), 'A RECORD DAMAGED WHILE THE PRESS LOOKS: seen, for a press checks afresh', aside.text);
  {
  // The other page of that save is there and cannot be read now: no copy is taken here, so his words would be gone for good.
  const his = '# Other\n\n## Definition\nMy own line.\n', real = promises.readFile; let hits = 0;
  w = await world([START, pages('Login', [['other', '# Other\n\nMore words.'], ['login', '# Login\n\nIt costs 14 euro.']])]); await w.press(); rmSync(w.at('acme/wiki/concepts/login.md')); await w.press(); w.write('acme/wiki/concepts/other.md', his);
  const target = path.join(w.base, 'acme', 'wiki', 'concepts', 'other.md'), press = () => call('POST', '/cloud-saves/bring-back', { server: SERVER, n: 2 });
  promises.readFile = async function (f, ...a) { if (path.resolve(String(f)) === target) { hits++; throw Object.assign(new Error('EIO: simulated, read'), { code: 'EIO' }); } return real.call(this, f, ...a); }; syncBuiltinESMExports();
  let r; try { r = await press(); } finally { promises.readFile = real; syncBuiltinESMExports(); }
  ok(hits > 0 && w.read('acme/wiki/concepts/other.md') === his, 'A PAGE THAT CANNOT BE READ is not written over by it', [hits, w.read('acme/wiki/concepts/other.md')]);
  ok(!r.ok && r.status === 500 && (await look()).saves.find((s) => s.n === 2).back === true, 'the press does not say that it is back, and it is offered again', r.text);
  const q = await press(), text = w.read('acme/wiki/concepts/other.md'); ok(q.ok && w.read('acme/wiki/concepts/login.md').includes('14 euro') && text.includes('My own line.') && text.split('More words.').length === 2, 'and with the page readable the next press brings all of it, once', [q.text, text]);
  }
}
http.close();
done();
