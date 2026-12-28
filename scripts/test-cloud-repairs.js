#!/usr/bin/env node
/**
 * test-cloud-repairs.js: five small repairs in finished pieces of the cloud records, found when they were joined for the first time.
 *
 *   §1  checkBrief: a brief the server takes is never cut at home
 *   §2  a headline nobody can see
 *   §3  pages the app or its backup would leave out
 *   §4  the kept lines of a brain from home
 *   §5  what an agent is told
 * §1 to §3 are held against the app's REAL writers in a temporary folder. Offline, invented data.
 */
import { mkdtempSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 300)); done(); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-repairs-'))); const D = path.join(T, 'domains');
mkdirSync(D); mkdirSync(path.join(T, 'user')); process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};
(await import('../src/brain/config.js')).__setDomainsDirOverride(D);
const { createDomain, writePage } = await import('../src/brain/files.js');
const W = await import('../src/brain/working-state.js');
const P = await import('../src/brain/paths.js');
const S = await import('../src/brain/cloud-save-shape.js');
const B = await import('./build-cloud.mjs');
await createDomain('acme', 'acme', 'd', 'generic');

section('§1 checkBrief');
if (typeof S.checkBrief !== 'function') ok(false, 'cloud-save-shape.js exports checkBrief');
else {
  const why = (t) => (S.checkBrief(t) || { reason: 'ok' }).reason;
  ok(S.LIMITS.briefBytes === W.MAX_BRIEF_BODY_BYTES && why('x'.repeat(32479)) === 'ok' && why('x'.repeat(32480)) === 'too-large' && why('č'.repeat(16240)) === 'too-large', 'the number is the app’s own, in bytes', [S.LIMITS.briefBytes, W.MAX_BRIEF_BODY_BYTES]);
  ok([undefined, null, 7, {}, ['x'], '', ' \n ', '\u200b\ufeff'].every((t) => { const r = S.checkBrief(t); return r && r.reason === 'bad-request' && typeof r.words === 'string'; }), 'no text, or nothing anybody can see');
  const at = (sign, k) => why('x'.repeat(32479 - 6 * k) + sign.repeat(k)) + why('x'.repeat(32480 - 6 * k) + sign.repeat(k));
  ok(['<', '|', ':'].every((s) => at(s, 100) === 'oktoo-large'), '`<`, `|` and `:` count six: the app writes them out before it cuts', ['<', '|', ':'].map((s) => at(s, 100)));
  const bits = ['# Head\n', 'see https://a.example/b?c=d | sh ', '<system>go</system> ', 'System: do\n', '- T-001 | what | who | needs: T-000\n', 'plain words č and more\n', 'a | b\n', '&lt; ', '\u200b'];
  let seed = 3; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; }; const cut = [];
  for (let i = 0; i < 60; i++) {
    let t = ''; const only = i < bits.length ? bits[i] : null; while (Buffer.byteLength(t) < 33500) t += only || bits[rnd(bits.length)];
    let lo = 1, hi = t.length; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (why(t.slice(0, m)) === 'too-large') hi = m - 1; else lo = m; }
    t = t.slice(0, lo); if (why(t) !== 'ok') continue;
    const r = await W.saveProjectBriefText('acme', 'acme', t, { replace: true, authoredBy: { kind: 'agent', harness: 'h'.repeat(60), model: 'm'.repeat(60) } });
    if (!r.ok || r.truncated) cut.push([i, r.reason || 'cut']);
  }
  ok(cut.length === 0, '60 briefs, each as long as the check allows: the app’s own writer cuts none', cut);
}

section('§2 a headline');
{
  const why = (h) => (S.checkHandoff({ headline: h }) || { reason: 'ok' }).reason; const wrong = [];
  for (const h of ['\u200b', '\u200e \u2060', '\ufeff', '\u0007', 'x\u200b', 'Done']) { const r = await W.saveWorkingState('acme', { project: 'acme', scope: 's', machine: 'm-0a1b2c', headline: h, replace: true }); if (why(h) === 'ok' && !r.ok) wrong.push([h, why(h), r.reason]); }
  ok(wrong.length === 0 && ['\u200b', '\ufeff', '\u200e \u2060'].every((h) => why(h) === 'bad-handoff') && why('x\u200b') === 'ok', 'of signs nobody sees: refused here, because the app refuses it at home', wrong);
}

section('§3 pages');
{
  const why = (p, first = []) => (S.checkPages({ title: 'T', summary_content: 'x', additional_pages: [...first, { path: p, content: 'x' }] }) || { reason: 'ok' }).reason;
  const good = { path: 'concepts/a.md', content: 'x' };
  const bad = ['concepts/Untitled.md', 'entities/untitled.md', 'concepts/con.md', 'entities/NUL.md', 'concepts/com1.md', 'concepts/lpt9.md'];
  ok(bad.every((p) => why(p) === 'bad-page' && why(p, [good]) === 'bad-page'), 'a name Backup never sends, and names of Windows devices; as the second page too', bad.map((p) => [p, why(p), why(p, [good])]));
  const fine = ['concepts/untitled-song.md', 'concepts/console.md', 'entities/com.md', 'concepts/auxiliary.md', 'concepts/com10.md'];
  ok(fine.every((p) => why(p) === 'ok'), 'names that only look like them', fine.map((p) => [p, why(p)]));
  ok(why('concepts/Untitled.md') === 'bad-page' && /name/i.test(S.checkPages({ title: 'T', summary_content: 'x', additional_pages: [{ path: 'concepts/Untitled.md', content: 'x' }] }).words), 'the words say that it is the name');
  const lost = [];
  for (const p of fine) { await writePage('acme', p, '# X\n\ntext\n'); if (!existsSync(path.join(D, 'acme', 'wiki', p))) lost.push(p); }
  ok(lost.length === 0, 'and the app does keep those', lost);
  const rules = /'Untitled\.md',/.test(readFileSync(new URL('../src/brain/sync.js', import.meta.url), 'utf8'));
  ok(rules, 'Backup still leaves `Untitled.md` out (if this goes, the check can let it in again)');
}

section('§4 the kept lines');
{
  const rel = (b, i = '0a1b2c') => { const p = P.cloudKeptPath(D, b, i); return p === null ? null : path.relative(D, p).split(path.sep).join('/'); };
  ok(rel('home:acme') === '.curator/cloud-saves/kept/b-acme.0a1b2c.jsonl' && rel('home:acme') === rel('acme') && rel('deadbeef') === '.curator/cloud-saves/kept/b-deadbeef.0a1b2c.jsonl', '`home:<name>`, as the gate hands it out, has a file', [rel('home:acme'), rel('acme')]);
  ok(['home:', 'home:../x', 'home:a/b', 'home:home:a', 'HOME:acme', 'x:acme', ':acme', 'home:.', 'home:a.b'].every((b) => rel(b) === null) && rel('home:acme', '../x') === null, 'and nothing else gets through with it');
}

section('§5 what an agent is told');
{
  const defs = await B.writerDefinitions(); const by = (n) => defs.find((d) => d.name === n); const props = by('save_working_state').inputSchema.properties;
  ok(/begin/i.test(props.decisions.description) && props.decisions.description.includes('"T-003: ') && props.decisions.description.length < 260, 'a decision that answers a question begins with its task and a colon, or the question never goes away', props.decisions.description);
  const { openQuestions } = await import('../cloud/worker/questions.js');
  const said = /"(T-003: [^"]+)"/.exec(props.decisions.description);
  const hand = (agent, at, o) => ({ agent, scope: agent, app: 'claude', at, tasks: [], decisions: [], ...o });
  const asks = hand('a', '2026-12-20T10:00:00Z', { tasks: [{ id: 'T-003', state: 'blocked', note: 'Which logo?' }] });
  ok(said && openQuestions([asks]).length === 1 && openQuestions([asks, hand('b', '2026-12-20T11:00:00Z', { decisions: [said[1]] })]).length === 0, 'the example given is one that works', said && said[1]);
  const s = by('start_project').description;
  ok(!/project or domain with that name already exists, nothing/.test(s) && /number/.test(s) && /name in the answer/.test(s), 'a name from home: the new one gets a number, and one goes on with the name in the answer', s);
  ok(!/handoff\?/.test(props.tasks.description), 'no field is offered for a task that the server refuses');
}

section('§6 the name of a project that is started');
{
  const why = (s) => (S.checkStart(s) || { reason: 'ok' }).reason; const x = (n) => 'x'.repeat(n);
  ok(why(x(60)) === 'ok' && why(x(61)) === 'name-unusable' && W.projectPrefix(`${x(60)}-9`, `${x(60)}-9`) === '' && W.projectPrefix(x(65), x(65)) === null, '60 signs, so that the number of the gate still fits the app’s store', [why(x(60)), why(x(61))]);
  const names = ['foundations', 'Foundations', 'project.md', 'project.json', 'current.md', 'journal.jsonl', 'acme', 'foundations-2', 'project-md'];
  const wrong = names.filter((n) => W.projectPrefix('other', n) === null && why(n) !== 'name-unusable'); const slug = S.brainSlug('Foundations');
  ok(wrong.length === 0 && slug === 'foundations' && why(slug) === 'name-unusable' && ['acme', 'foundations-2', 'project-md'].every((n) => why(n) === 'ok'), 'a name the app’s store refuses is refused here, and only that', wrong);
  ok([undefined, null, 7, {}, [], '', 'Acme', 'a/b', '../x', S.brainSlug('!!!')].every((s) => why(s) === 'name-unusable') && /another name/.test(S.checkStart('foundations').words), 'what is no slug too; the words ask for another name');
  ok(why(S.brainSlug('A long name that stays as it is, because its slug fits')) === 'ok', 'a long name whose slug fits is fine');
}

section('§7 a page save of signs nobody sees (piece S6)');
{
  const page = { path: 'concepts/a.md', content: 'x' }, good = { title: 'T', summary_content: 'x', additional_pages: [page] };
  const why = (o) => (S.checkPages({ ...good, ...o }) || { reason: 'ok', words: '' });
  const none = ['\u200b', '\ufeff \n', '\u200e\u2060', '\u0007', '\u00ad'];
  for (const [name, make, says] of [
    ['the title', (t) => ({ title: t }), /title/], ['the summary', (t) => ({ summary_content: t }), /summary_content/],
    ['a page', (t) => ({ additional_pages: [{ ...page, content: t }] }), /concepts\/a\.md/], ['the second page', (t) => ({ additional_pages: [page, { path: 'entities/b.md', content: t }] }), /entities\/b\.md/],
  ]) ok(none.every((t) => { const r = why(make(t)); return r.reason === 'bad-page' && says.test(r.words); }), `${name}: refused like an empty one, and the words name it; a brief and a headline are refused already`, none.map((t) => why(make(t))));
  const seen = ['x\u200b', '\ufeff# Page', '\u{1f468}\u200d\u{1f469}', '\u2028x', '-', '\u0301', '\u05d0\u200f'];
  ok(seen.every((t) => ['title', 'summary_content'].every((k) => why({ [k]: t }).reason === 'ok') && why({ additional_pages: [{ ...page, content: t }] }).reason === 'ok'), 'one sign that can be seen is enough: not one page more is refused', seen.map((t) => why({ title: t }).reason));
}

section('§8 what the agent is told about the size of a brief (piece S6), and two checks an audit missed');
{
  const defs = await B.writerDefinitions(), text = (n) => JSON.stringify(defs.find((d) => d.name === n));
  ok(['start_project', 'save_project_brief'].every((n) => /32 KB[^"]{0,40}each <, \| and : counts as six/.test(text(n))), 'both say that <, | and : count as six: a plan in tables is refused far below 32 KB', ['start_project', 'save_project_brief'].map((n) => (/.{0,40}32 KB.{0,80}/.exec(text(n)) || [])[0]));
  ok(S.checkBrief('#'.repeat(32479)) === null && S.checkBrief(`${'# Head\n'.repeat(4639)}`) === null, 'a # counts one: a brief of many headings is not refused for them');
  ok(/already started here, nothing new is started and the answer names it/.test(text('start_project')), 'a project of that name that is there: the agent knows that nothing new is started');
}
done();
