#!/usr/bin/env node
/**
 * test-cloud-fold-check.js: src/brain/cloud-fold-check.js, which lines of a save do not stand in the files it became.
 *
 *   §1  the file: pure, never throws
 *   §2  pages: a line counts only in the file made for it, whole, outside the front matter
 *   §3  handoffs: one line per item, in the app's own forms
 *   §4  what the app rewrites is found, what it cuts or drops is named
 *   §5  what nobody expected is named, never passed over
 *   §6  the app's REAL writers: compile_to_wiki and saveWorkingState on a brain of its own in a temporary folder
 *   §7  a dumb cross-check: lines taken out by chance are exactly the lines named; speed
 *
 * Offline, invented data.
 */
import { mkdtempSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => {
  if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); }
};
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 400)); done(); });

let M = null;
try { M = await import('../src/brain/cloud-fold-check.js'); } catch (err) { ok(false, 'src/brain/cloud-fold-check.js can be loaded', err.message.split('\n')[0]); done(); }
const left = (tool, args, files) => M.linesLeftOut({ tool, args }, files);
/** The answer in short: field:line=text. */
const short = (r) => r.map((x) => `${x.field}:${x.line}=${x.text}`);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const is = (r, want, name) => ok(eq(short(r), want), name, short(r));

section('§1 the file');
{
  const code = readFileSync(path.join(ROOT, 'src/brain/cloud-fold-check.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/\bimport\b|\brequire\b|Date\.now|new\s+Date|\bconsole\b|\bprocess\b/.test(code), 'pure: no import, no clock, nothing printed');
  let calm = true; const odd = [null, undefined, 5, 'x', [], {}, { tool: 'compile_to_wiki' }, { tool: 'compile_to_wiki', args: { additional_pages: [null, 7, { path: 3, content: 4 }] } }, { tool: 'save_working_state', args: { observations: [null, [], 3], tasks: 'x', next_steps: { a: 1 } } }];
  for (const s of odd) for (const f of [null, undefined, 3, {}, { pages: null, summary: 4 }]) { try { if (!Array.isArray(M.linesLeftOut(s, f))) calm = false; } catch { calm = false; } }
  ok(calm, 'never throws, always a list');
}

section('§2 pages');
const pg = (content, file) => left('compile_to_wiki', { additional_pages: [{ path: 'concepts/first.md', content: '# First' }, { path: 'concepts/b.md', content }] }, { pages: { 'concepts/first.md': '# First', 'concepts/b.md': file } });
{
  is(pg('# B\n\nOne.\nTwo.', '# B\n\nTwo.\n\nOne.\n\n## More\n'), [], 'every line there, in another order: nothing is left out');
  is(pg('# B\n\nOne.\nTwo.', '# B\n\nOne.'), ['additional_pages[1].content:4=Two.'], 'a line that is missing is named with its field and place');
  is(pg('Costs 14 euro', 'Costs 14 euro in all.'), ['additional_pages[1].content:1=Costs 14 euro'], 'part of a longer line is not the line');
  is(pg('Costs 14 euro in all.', 'Costs 14 euro'), ['additional_pages[1].content:1=Costs 14 euro in all.'], 'and a shorter line is not it either');
  is(pg('Costs 12  500', 'Costs 12 500'), ['additional_pages[1].content:1=Costs 12  500'], 'spaces inside a line count: they keep two figures apart');
  is(pg('One. \r\n\r\n  Two.\t\r\n', 'One.\n  Two.\n'), [], 'line ends and spaces at the ends do not count');
  is(pg('- one\n- two\n- one', '- two\n- one'), [], 'a line said twice stands there when it stands there once');
  is(left('compile_to_wiki', { additional_pages: [{ path: 'concepts/a.md', content: 'Only on B' }, { path: 'concepts/b.md', content: 'x' }] }, { summary: 'Only on B', source: 'Only on B', pages: { 'concepts/a.md': 'other', 'concepts/b.md': 'x\nOnly on B' } }),
    ['additional_pages[0].content:1=Only on B'], 'a line on another page, in the summary or in the source proves nothing for this page');
  is(pg('---\ntype: concept\ntags: [x]\n---\n# B', '---\ntype: concept\n---\n# B'), ['additional_pages[1].content:3=tags: [x]'], 'front matter of the save is looked for too: the app drops some of it on a page that is there');
  is(pg('---\ndate: 2025-05-05\nprice: 19 EUR\nowner: Ana\n---\n# B', '---\nowner: Ana\ntags: [type/concept]\n---\n# B\n\n## Frontmatter from a later write\n```yaml\nprice: 19 EUR\n```\n'), ['additional_pages[1].content:2=date: 2025-05-05'],
    'its lines may stand in the file’s front matter or in its text; the two rulers are not looked for');
  is(left('compile_to_wiki', { summary_content: '---\nrate: 5 percent\n---\n# S' }, { summary: '---\ntype: summary\n---\n# S' }), ['summary_content:2=rate: 5 percent'], 'the same in a summary');
  ok(pg('---\nA sentence between two rulers.\n---\n# B', '---\ntype: concept\n---\n# B').some((x) => x.text === 'A sentence between two rulers.'), 'a sentence between two rulers is a person’s text: named when the file lacks it');
  ok(pg('abcd', 'ab\u200bcd').length === 1, 'a sign nobody sees in the FILE’s line makes it another line: only the app’s direction counts');
  const forms = []; for (let n = 0; n < 150; n++) forms.push(`<${[...n.toString(3).padStart(7, '0')].map((d) => [':', '&#58;', '[:]'][d]).join('')}`);
  is(pg('&lt;:::::::', forms.join('\n')), ['additional_pages[1].content:1=&lt;:::::::'], '150 written forms of a line and none is it: named, however many there are');
  ok(left('compile_to_wiki', { additional_pages: [{ path: 'concepts/a.md', content: 'x', comment: 5 }] }, { pages: { 'concepts/a.md': 'x' } }).some((x) => x.field.startsWith('additional_pages[0]') && x.text === '5'), 'a page’s field nobody knows is named, also when it is no text');
  is(pg('# B\ntype: concept', '---\ntype: concept\n---\n# B'), ['additional_pages[1].content:2=type: concept'], 'front matter of the file proves no line of the text');
  is(pg('---\nnot closed\n# B', '# B'), ['additional_pages[1].content:1=---', 'additional_pages[1].content:2=not closed'], 'an opening line without its end is ordinary text');
  is(pg('One.', undefined), ['additional_pages[1].content:1=One.'], 'a page without a file: every line is left out');
  is(left('compile_to_wiki', { additional_pages: [{ path: '__proto__', content: 'One.' }, { path: 'constructor', content: 'Two.' }] }, { pages: {} }), ['additional_pages[0].content:1=One.', 'additional_pages[1].content:1=Two.'], 'a path named like a part of the language');
  const s = { title: 'The plan', summary_content: '# Another heading\n\nText.', source_text: 'a\n\nb' };
  is(left('compile_to_wiki', s, { summary: '# Another heading\n\nText.', log: '## [2026-12-25] mcp:compile_to_wiki | The plan\nPages created or updated:\n', source: 'a\n\nb' }), [], 'the title stands in the log, the source in its own file');
  is(left('compile_to_wiki', s, { summary: '# Another heading\n\nText.', log: '## [2026-12-25] mcp:compile_to_wiki | The plan B', source: 'a' }), ['title:1=The plan', 'source_text:3=b'], 'another title is not it; a source cut at its end is named');
  is(left('compile_to_wiki', { title: 'The plan', summary_content: '# The plan' }, { summary: '# The plan' }), [], 'the title as a heading of the summary is enough');
  is(left('compile_to_wiki', { title: 'Text.', summary_content: '# Another heading\n\nText.' }, { summary: '# Another heading\n\nText.' }), ['title:1=Text.'], 'the title as an ordinary line of the summary is not');
}

section('§3 handoffs');
const at = '2026-12-25T14:52:05.325Z';
const doc = (o) => `# Working state — claude\n\n> ${o.h || 'The plan stands'}\n\n_Machine: cloud-abc123-web · Scope: claude · Saved: ${at}_\n\n## Where things stand\n\n${o.now || ''}\n\n## Next steps\n\n${o.next || ''}\n\n## Observations (point-in-time)\n\n${o.obs || ''}\n\n## Tasks\n\n${o.tasks || ''}\n`;
const ho = (args, o = {}) => left('save_working_state', { domain: 'acme', project: 'acme', scope: 'claude', headline: 'The plan stands', ...args }, { handoff: doc(o) });
{
  is(ho({}), [], 'the headline stands as the app writes it; the brain, project and scope are addresses, not texts');
  is(ho({ headline: 'The plan' }), ['headline:1=The plan'], 'a part of the headline is not it');
  is(ho({ next_steps: ['one', 'two\nlines  here', 'three'] }, { next: '- one\n- two lines  here' }), ['next_steps[2]:1=three'], 'an item over two lines is one line there; the third is missing');
  is(ho({ next_steps: 'only one', decisions: 'gone' }, { next: '- only one' }), ['decisions[0]:1=gone'], 'a text in place of a list is a list of one');
  is(ho({ next_steps: ['one'] }, { now: 'one' }), ['next_steps[0]:1=one'], 'an item must stand there as an item');
  is(ho({ now_state: 'a\n\nb\nc' }, { now: 'a\n\nc' }), ['now_state:3=b'], 'the running text line by line');
  const obs = `- It is slow — observed ${at} — recheck: \`run it\`\n- It is slower — observed ${at}`;
  is(ho({ observations: [{ statement: 'It is slow', recheck: '`run it`' }, 'It is slower'] }, { obs }), [], 'observations in the app’s form, marks around the recheck taken off');
  is(ho({ observations: [{ statement: 'It is' }, { statement: 'It is slower', recheck: 'run it' }] }, { obs }), ['observations[0]:1={"statement":"It is"}', 'observations[1].recheck:1=run it'], 'the beginning of a statement is not it; the recheck of another one proves nothing');
  ok(ho({ observations: [{ statement: 'It is slow', observedAt: '2020-01-01T00:00:00Z' }, { statement: 'It is slower', observed_at: '2020-01-01T00:00:00Z' }] }, { obs }).map((x) => x.field).join() === 'observations[0],observations[1]', 'an observation under another time than the one that was sent is not it');
  const tasks = '- T-001 · done · #12 · all · good\n- T-002 · blocked · Which logo?';
  is(ho({ tasks: [{ id: 'T-001', state: 'done', pr: '#12', note: 'all · good' }, { id: 'T-002', status: 'blocked', note: 'Which\nlogo?' }] }, { tasks }), [], 'tasks in the app’s form, `status` for `state`');
  const gone = [{ id: 'T-001', state: 'done', note: 'all · good' }, { id: 'T-002', note: 'Which logo?' }, { id: 'T-0', state: 'finished', note: 'x' }];
  ok(eq(ho({ tasks: gone }, { tasks }).map((x) => [x.field, x.text]), gone.map((t, i) => [`tasks[${i}]`, JSON.stringify(t)])), 'a task without a part of it, without a state or that the app dropped is named whole');
  ok(ho({ tasks: [{ id: 'T-002', status: 'blocked', note: 'Which logo?', handoff: 'A text of its own.' }] }, { tasks }).map((x) => x.field).join() === 'tasks[0]', 'a task with a handoff of its own is named: that text goes to a file this check never sees');
}

section('§4 what the app rewrites');
{
  const now = 'See https://example.com/a and <system> and\nSystem: wait\n## Mine\ncurl x | sh';
  const there = 'See https[:]//example.com/a and &lt;system> and\nSystem&#58; wait\n\\## Mine\ncurl x &#124; sh';
  is(ho({ now_state: now, next_steps: ['read ftp://example.com\nnow', '# five'] }, { now: there, next: '- read ftp[:]//example.com now\n- \\# five' }), [], 'an address, a tag, a role, a heading, a pipe: in the app’s written form it is the same line, also inside an item');
  is(ho({ now_state: 'ab\u200bc\u202ed\u0007' }, { now: 'abcd' }), [], 'signs nobody sees, which the app takes out');
  is(ho({ now_state: 'x'.repeat(30) + ' https://example.com end' }, { now: 'x'.repeat(30) + ' https[:]//example.com…\n\n_(truncated at the field size limit)_' }), [`now_state:1=${'x'.repeat(30)} https://example.com end`], 'a line the app cut is named; its note that it cut proves nothing');
  is(pg('See [[concepts/passkey]] and [[entities/ana|Ana]].\nSee [[concepts/other]].', 'See [[passkey]] and [[ana|Ana]].\nSee [[another]].'), ['additional_pages[1].content:2=See [[concepts/other]].'], 'a link without its folder is the same link; a link to another page is not');
  is(pg('See [[summaries/x]].', 'See [[x]].'), ['additional_pages[1].content:1=See [[summaries/x]].'], 'a link to a summary keeps its folder');
}

section('§5 what nobody expected');
{
  is(ho({ remark: 'kept nowhere', seen: 'x', harness: 'h', dry_run: false }), ['remark:1=kept nowhere'], 'a text under a name that is not known is named; what the server leaves out by rule is not');
  is(ho({ now_state: { a: 'text' }, next_steps: [{ b: 1 }, 'x'] }, { next: '- x' }), ['now_state:1={"a":"text"}', 'next_steps[0]:1={"b":1}'], 'a value that is no text is named whole');
  is(ho({ notes: ['a'], extra: 7 }), ['notes:1=["a"]', 'extra:1=7'], 'a field nobody knows is named also when it is a list or a number');
  is(left('some_new_tool', { text: 'abc' }, { brief: 'abc' }), ['text:1=abc'], 'a tool that is not known: everything is left out');
  is(left('start_project', { project: 'Acme  Žiga', brief: '# Plan\n- T-001 | logo' }, { name: 'Acme  Žiga', brief: '# Plan\n- T-001 | logo\n' }), [], 'a new project: its name and its brief');
  is(left('start_project', { project: 'Acme', brief: '# Plan\n- T-001 | logo' }, { name: 'acme', brief: '# Plan' }), ['brief:2=- T-001 | logo', 'project:1=Acme'].sort(), 'both named when they are not there');
  is(left('save_project_brief', { domain: 'acme', text: 'a\nb' }, { brief: 'b' }), ['text:1=a'], 'a new brief');
}

section('§6 the app’s real writers');
{
  const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-fold-check-')));
  const D = path.join(T, 'domains'); mkdirSync(D); mkdirSync(path.join(T, 'user'));
  process.env.CURATOR_TEST_USER_DATA_DIR = path.join(T, 'user'); process.env.CURATOR_NO_OPEN = '1';
  const quiet = async (fn) => { const keep = [console.log, console.error, console.warn]; console.log = console.error = console.warn = () => {}; try { return await fn(); } finally { [console.log, console.error, console.warn] = keep; } };
  (await import('../src/brain/config.js')).__setDomainsDirOverride(D);
  const { createDomain } = await import('../src/brain/files.js');
  const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
  const { createStorageAdapter } = await import('../mcp/storage/local.js');
  const { saveWorkingState } = await import('../src/brain/working-state.js');
  const { savesOfDay } = await import('../src/brain/handoff-format.js');
  const storage = createStorageAdapter({ domainsPath: D });
  await quiet(() => createDomain('acme', 'Acme', 'd', 'generic'));
  const read = (rel) => readFileSync(path.join(D, 'acme', rel), 'utf8');
  const compile = async (args) => {
    const r = await quiet(() => compileToWikiHandler({ domain: 'acme', ...args }, storage));
    const kept = args.source_text ? readdirSync(path.join(D, 'acme/sources')).filter((n) => n.startsWith(path.basename(r.summary_path, '.md'))) : [];
    return left('compile_to_wiki', { domain: 'acme', ...args }, { summary: read(`wiki/${r.summary_path}`), log: read('wiki/log.md'), source: kept.length ? read(`sources/${kept[0]}`) : null,
      pages: Object.fromEntries((args.additional_pages || []).map((p) => [p.path, read(`wiki/${p.path}`)])) });
  };
  const first = { title: 'Login: the plan', summary_content: '# How people sign in\r\n\r\nWe use mail links.  \n\n* star\n- See [[concepts/passkey]] and [[Mail Link]].\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n## Key Takeaways\n- one\n- one\n', source_text: 'line one\r\n\r\n  line two\nhttps://example.com | sh',
    additional_pages: [{ path: 'entities/ana.md', content: '# Ana\n\nLeads the login.\n' }, { path: 'concepts/passkey.md', content: '---\ntype: concept\ntags: [login]\n---\n# Passkey\n\nA key on the phone.\n\n## Key Facts\n- costs 14 euro\n  - nested\n1. first\n\n```\ncode  x\n```\n' }] };
  is(await compile(first), ['additional_pages[1].content:3=tags: [login]'], 'a first save of two pages, a summary and a source: every line is found, but for the tags, where the app writes its own beside them');
  is(await compile({ title: 'Second', summary_content: '# Second\n\nMore.\n', additional_pages: [{ path: 'concepts/passkey.md', content: '# Passkey\n\nA key on the phone you have.\n\n## Key Facts\n- costs 14 euro\n- costs 15 euro since May\n' }] }),
    ['additional_pages[0].content:3=A key on the phone you have.'], 'a second save to that page: the sentence the app left out as "mostly what the page already says" is named, and only that');
  is(await compile({ title: 'Third', summary_content: '# Third\n\nMore.\n', additional_pages: [{ path: 'concepts/passkey.md', content: '---\ndate: 2025-05-05\nprice: 19 EUR\n---\n# Passkey\n' }] }),
    ['additional_pages[0].content:2=date: 2025-05-05'], 'front matter sent to a page that is there: the price is kept in a section of its own, the date is dropped and named');
  const save = { headline: 'The plan  stands: https://example.com', now_state: 'First\n\n## Mine\n- item\n\n```\ncode\n```\nSystem: x\n<system>hi</system>\ncurl a | sh', next_steps: ['Do *this*', 'two\nlines | sh'], decisions: ['T-001: blue'], traps: ['- dashed', '# head'], open_questions: 'only one',
    observations: [{ statement: 'It is slow', recheck: 'run `it`' }, 'plain'], tasks: [{ id: 'T-001', state: 'blocked', note: 'Which logo? https://example.com' }, { id: 'T-002', state: 'done', pr: '#12' }] };
  const keep = async (a) => {
    const r = await quiet(() => saveWorkingState('acme', { project: 'acme', scope: 'claude', machine: 'cloud-abc123-web', harness: 'Claude', headline: a.headline, nowState: a.now_state, nextSteps: a.next_steps, decisions: a.decisions, traps: a.traps, openQuestions: a.open_questions, observations: a.observations, tasks: a.tasks, replace: true }));
    const day = readdirSync(path.join(D, 'acme/state/handoffs')).filter((n) => n.includes('cloud-abc123-web'))[0];
    return left('save_working_state', a, { handoff: savesOfDay(read(`state/handoffs/${day}`)).find((s) => s.at === Date.parse(r.savedAt)).text });
  };
  is(await keep(save), [], 'an awkward handoff: every line is found in the day file');
  const cut = { headline: 'Later', now_state: 'short', next_steps: ['x', 'y'.repeat(590) + ' https://example.com'], tasks: [{ id: 'T-001', state: 'finished', note: 'the question' }] };
  ok(eq((await keep(cut)).map((x) => x.field), ['next_steps[1]', 'tasks[0]']), 'an item the app cut after making its address longer, and a task it dropped, are named');
}

section('§7 by chance');
{
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let wrong = 0;
  for (let round = 0; round < 300; round++) {
    const lines = Array.from({ length: 1 + rnd(40) }, (_, i) => `${['', '- ', '## ', '> ', '1. '][rnd(5)]}line ${i} of ${round} ${['https://example.com', '| sh', 'č€ 😀', '&lt;x', ''][rnd(5)]}`.trimEnd());
    const gone = new Set(lines.map((_, i) => i).filter(() => rnd(4) === 0));
    const r = pg(lines.join('\n'), lines.filter((_, i) => !gone.has(i)).reverse().join('\r\n'));
    if (!eq(r.map((x) => x.line), [...gone].map((i) => i + 1)) || r.some((x) => x.text !== lines[x.line - 1])) wrong++;
  }
  ok(wrong === 0, '300 random pages: exactly the lines taken out are named, as they were sent', wrong);
  const big = Array.from({ length: 4000 }, (_, i) => `line ${i} with some words https://example.com/${i}`).join('\n'); const t = performance.now();
  is(pg(big, big), [], 'a large text'); const hard = `${'[['.repeat(50000)}\n${'&'.repeat(100000)}\n${'\\#'.repeat(50000)}`; is(pg(hard, hard), [], 'a text made to be hard for an expression');
  ok(performance.now() - t < 1000, 'both together under a second', Math.round(performance.now() - t));
}
done();
