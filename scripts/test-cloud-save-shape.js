#!/usr/bin/env node
/**
 * test-cloud-save-shape.js: src/brain/cloud-save-shape.js, the pure module that says whether a save request may be kept.
 *
 *   §1  it is pure: no import, no clock, no output, and it never throws
 *   §2  names: equal to the app's own two rules, asked of the real functions
 *   §3  page paths and sizes: equal to compile_to_wiki, asked of the real handler (a dry run in a temp folder)
 *   §3b handoffs, asked of the real save: whatever the app would cut or drop is refused. The app rewrites some signs
 *       before it cuts, so `<`, `|`, `:` and `#` count as six each, and all texts together stay under `textBytes`:
 *       refused a little early now and then, never let through and cut
 *   §4  cleanLine
 *   §5  keys: found wherever they stand, twice in a row, never repeated in the answer, and no false alarm on ordinary text
 *   §6  speed, also on text made to be slow
 *
 * Offline, no key, no network; writes only under os.tmpdir(). Every key here is invented and put together from pieces.
 */
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'src/brain/cloud-save-shape.js');
let passed = 0, failed = 0;
const ok = (c, name, detail) => {
  if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); }
};
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };

// The app's own modules read their folders from here: never the person's.
const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-save-shape-')));
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(path.join(TMP, 'user-data'), { recursive: true });
mkdirSync(DOMAINS);
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_NO_OPEN = '1';

section('§1 pure');
let S = null;
try { S = await import('../src/brain/cloud-save-shape.js'); } catch (err) { ok(false, 'src/brain/cloud-save-shape.js can be loaded', err.message.split('\n')[0]); done(); }
{
  const src = readFileSync(FILE, 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/^\s*import\b/m.test(code) && !/\bimport\s*\(|\brequire\s*\(/.test(code), 'no import of any kind');
  ok(!/\bDate\b|\bperformance\b|\bprocess\b|\bconsole\b|\bfetch\s*\(|\bBuffer\b/.test(code), 'no clock, process, console, network or Buffer');
  ok(!/^export\s+default\b/m.test(code), 'named exports only');
  const want = { requestBytes: 131072, pageBytes: 51200, pages: 10, briefBytes: 32479, nameChars: 60, titleChars: 200, stateBytes: 49152, proseChars: 8000, listItems: 40, itemChars: 600, headlineChars: 200, recheckChars: 200, modelChars: 80, taskReports: 20, taskNoteChars: 200, taskPrChars: 300, textBytes: 40960 };
  ok(S.LIMITS && Object.isFrozen(S.LIMITS) && Object.entries(want).every(([k, v]) => S.LIMITS[k] === v), 'LIMITS: the seventeen figures, frozen', S.LIMITS);
  const W = await import('../src/brain/working-state.js'); const P = await import('../src/brain/spec.js');
  const app = { stateBytes: W.MAX_STATE_BYTES, proseChars: W.MAX_PROSE_CHARS, listItems: W.MAX_ITEMS_PER_LIST, itemChars: W.MAX_ITEM_CHARS, headlineChars: W.MAX_HEADLINE_CHARS, modelChars: W.MAX_META_CHARS, taskReports: P.MAX_TASK_REPORTS, taskNoteChars: P.MAX_TASK_NOTE_CHARS };
  const other = Object.entries(app).filter(([k, v]) => !S.LIMITS || S.LIMITS[k] !== v);
  ok(other.length === 0, 'the figures of a handoff are those at which the app itself cuts', other);
  const odd = [undefined, null, 0, 7, true, NaN, [], {}, [null], { a: null }, '', '\u0000', '\ud800', 'x'.repeat(300000), Symbol('x'), 10n, () => 1];
  let threw = '';
  for (const f of ['brainSlug', 'projectSlug', 'scopeSlug', 'cleanLine', 'checkPages', 'checkHandoff', 'checkBrief', 'findKey']) for (const v of odd) {
    try { f === 'cleanLine' ? S[f](v, 60) : S[f](v); } catch (err) { threw ||= `${f}(${typeof v}): ${err.message}`; }
  }
  const loop = { a: 'x' }; loop.self = loop;
  try { S.findKey(loop); S.checkPages({ title: 'x', summary_content: 'x', additional_pages: [null, 7, {}] }); } catch (err) { threw ||= err.message; }
  ok(threw === '', 'never throws, whatever comes', threw);
}

section('§2 names');
{
  const files = await import('../src/brain/files.js');
  const ws = await import('../src/brain/working-state.js');
  const { isWindowsReservedName } = await import('../src/brain/reserved-names.js');
  const NAMES = ['Acme', 'acme', 'Čebelnjak & sinovi', 'R&D', 'Über naïve Café', 'a', '7', '--', '...', '', '   ', 'Acme.', '.acme', '-acme-', 'my_project', 'my.project', 'v2.0 beta',
    'shared-team', 'Shared Team', 'shared', 'sharedteam', 'CON', 'con', 'nul', 'com1', 'LPT9', 'console', 'aux.', 'prn-x', 'foundations', 'Foundations', 'handoffs', 'project.md', 'project.json', 'current.md', 'journal.jsonl',
    'a..b', '..', '../x', 'x/y', 'x\\y', 'C:\\x', '日本語', '日本 app', '🚀', '🚀 rocket', 'ﬁne print', 'x\u0000y', 'x\ny', 'İstanbul', 'straße', 'ＡＢＣ', 'one  two   three',
    'a very long name that goes on and on until nobody reads it any more', 'averyveryverylongwordwithoutanybreakinitatall', 'exactly thirty two characters aa', 'exactly thirty two characters aaa', 'x'.repeat(64), 'x'.repeat(65), `${'x'.repeat(63)}-y`, `${'x'.repeat(63)}.y`];
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const PART = ['Acme', 'shop', 'č', 'É', '&', ' ', '  ', '-', '_', '.', '/', '1', '42', 'the', 'Ω', '(x)', "'s", '’', '+', '#'];
  while (NAMES.length < 200) NAMES.push(Array.from({ length: 1 + rnd(9) }, () => PART[rnd(PART.length)]).join(''));
  const RESERVED = new Set(['foundations', 'handoffs', 'project.md', 'project.json', 'current.md', 'journal.jsonl']);
  const brainWant = async (n) => {
    let s; try { s = await files.generateUniqueSlug(n, null, { platform: 'linux', existsSync: () => false }); } catch { return null; }
    try { files.assertNotReservedDomainSlug(s); } catch { return null; }
    return isWindowsReservedName(s) ? null : s;
  };
  const segWant = (n) => { const s = ws.slugSegment(n); return s === null || RESERVED.has(s) || isWindowsReservedName(s) ? null : s; };
  const badB = [], badP = [], badS = [];
  for (const n of NAMES) {
    const b = await brainWant(n), p = segWant(n);
    if (S.brainSlug(n) !== b) badB.push([n, b, S.brainSlug(n)]);
    if (S.projectSlug(n) !== p) badP.push([n, p, S.projectSlug(n)]);
    if (S.scopeSlug(n) !== p) badS.push([n, p, S.scopeSlug(n)]);
  }
  ok(badB.length === 0, `brainSlug: ${NAMES.length} names as the app makes them; reserved ones null`, badB.slice(0, 4));
  ok(badP.length === 0, `projectSlug: ${NAMES.length} names as slugSegment makes them; reserved ones null`, badP.slice(0, 4));
  ok(badS.length === 0, 'scopeSlug: the same rule', badS.slice(0, 4));
  ok(S.brainSlug('Acme') === 'acme' && S.brainSlug('shared-team') === null && S.projectSlug('foundations') === null && S.projectSlug('CON') === null, 'control: four answers written out by hand');
}

section('§3 pages');
{
  const files = await import('../src/brain/files.js');
  const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
  const { createStorageAdapter } = await import('../mcp/storage/local.js');
  await files.createDomain('alpha', 'Alpha', 'invented', 'generic');
  const storage = createStorageAdapter({ domainsPath: DOMAINS });
  const PATHS = ['concepts/login.md', 'entities/acme.md', 'entities/Acme.md', 'concepts/a-b-1.md', 'concepts/7.md', 'summaries/x.md', 'notes/x.md', 'x.md', 'concepts/x', 'concepts/x.MD', 'concepts/a/b.md', '/concepts/x.md',
    '../concepts/x.md', 'concepts/../x.md', 'concepts/.md', 'concepts/.x.md', 'concepts/-x.md', 'concepts/index.md', 'entities/log.md', 'concepts/a_b.md', 'concepts/a b.md', 'concepts/č.md', 'concepts\\x.md', 'concepts/x.md\n', '', 7, null, undefined];
  const one = (p) => ({ title: 'T', summary_content: '## Key Takeaways\n- x\n', additional_pages: [{ path: p, content: 'x' }] });
  const bad = [];
  for (const p of PATHS) {
    const real = await compileToWikiHandler({ domain: 'alpha', dry_run: true, ...one(p) }, storage);
    const mine = S.checkPages(one(p));
    if (real.ok !== (mine === null) || (mine && mine.reason !== 'bad-page')) bad.push([p, real.error || 'passes', mine]);
  }
  ok(bad.length === 0, `${PATHS.length} page paths: passed and refused as compile_to_wiki does`, bad.slice(0, 4));
  const why = (a) => { const r = S.checkPages(a); return r && r.reason; };
  const pages = (n) => Array.from({ length: n }, (_, i) => ({ path: `concepts/p${i}.md`, content: 'x' }));
  const good = { title: 'T', summary_content: 'x' };
  ok(why(good) === null && why({ ...good, additional_pages: [] }) === null && why({ ...good, additional_pages: pages(9) }) === null, 'a summary alone, and with nine pages, passes');
  ok(why({ ...good, additional_pages: pages(10) }) === 'too-large', 'ten pages beside the summary: too-large');
  ok(why({ ...good, summary_content: 'č'.repeat(25600) }) === null && why({ ...good, summary_content: 'č'.repeat(25601) }) === 'too-large', 'a page is measured in bytes, not in characters');
  ok(why({ ...good, additional_pages: [{ path: 'concepts/x.md', content: 'a'.repeat(51201) }] }) === 'too-large', 'a page one byte over');
  ok(why({ ...good, title: 'x'.repeat(200) }) === null && why({ ...good, title: 'x'.repeat(201) }) === 'too-large', 'a title of 200 and of 201');
  ok(['', '  ', 7, undefined].every((t) => why({ ...good, title: t }) === 'bad-page') && ['', ' \n', 7, undefined].every((t) => why({ ...good, summary_content: t }) === 'bad-page'), 'an empty title or summary');
  ok(['', ' ', 7, undefined].every((c) => why({ ...good, additional_pages: [{ path: 'concepts/x.md', content: c }] }) === 'bad-page') && why({ ...good, additional_pages: 'x' }) === 'bad-page' && why({ ...good, additional_pages: [null] }) === 'bad-page', 'an empty page, a list that is none');
  // The wrong thing in the second place too: a check that looks at the first page only is no check.
  const second = (p) => ({ ...good, additional_pages: [{ path: 'concepts/x.md', content: 'x' }, p] });
  ok(why(second({ path: 'concepts/y.md', content: 'a'.repeat(51201) })) === 'too-large' && why(second({ path: 'concepts/y.md', content: ' ' })) === 'bad-page', 'the second page is measured like the first');
  ok(PATHS.filter((p) => S.checkPages(one(p)) !== null).every((p) => why(second({ path: p, content: 'x' })) === 'bad-page'), 'and its path is checked like the first');
  const r = S.checkPages(one('notes/x.md'));
  ok(r && typeof r.words === 'string' && r.words.length > 10 && r.words.length <= 200 && r.words.includes('notes/x.md'), 'the refusal says which page, in one sentence', r);
}

section('§3b handoffs');
{
  const W = await import('../src/brain/working-state.js');
  // What the app keeps of a request, read back from the file it wrote.
  let turn = 0;
  const kept = async (a, words) => {
    const r = await W.saveWorkingState('alpha', { scope: `s${++turn}`, machine: 'test', headline: a.headline, model: a.model, nowState: a.now_state, nextSteps: a.next_steps, decisions: a.decisions, traps: a.traps, openQuestions: a.open_questions, observations: a.observations, tasks: a.tasks });
    if (!r.ok) return false;
    const t = readFileSync(path.join(DOMAINS, 'alpha', 'state', `s${turn}`, 'test', 'current.md'), 'utf8');
    return words.every((w) => t.includes(w));
  };
  const long = (n, end) => `${'word '.repeat(Math.ceil(n / 5)).slice(0, n - end.length)}${end}`;
  const list = (n) => Array.from({ length: n }, (_, i) => `item number ${i}.`);
  const L = S.LIMITS || {}; const CASES = [];
  const both = (field, make, end) => CASES.push([field, make(0), end], [field, make(1), end]);
  both('now_state', (x) => ({ headline: 'h', now_state: long(L.proseChars + x, 'END') }), ['END']);
  both('headline', (x) => ({ headline: long(L.headlineChars + x, 'END') }), ['END']);
  both('model', (x) => ({ headline: 'h', model: long(L.modelChars + x, 'END') }), ['END']);
  for (const f of ['next_steps', 'decisions', 'traps', 'open_questions', 'observations']) {
    const of = (t) => (f === 'observations' ? { statement: t } : t);
    both(f, (x) => ({ headline: 'h', [f]: [of(long(L.itemChars + x, 'END'))] }), ['END']);
    CASES.push([f, { headline: 'h', [f]: list(L.listItems).map(of) }, ['item number 39.']], [f, { headline: 'h', [f]: list(L.listItems + 1).map(of) }, ['item number 40.']]);
  }
  both('tasks', (x) => ({ headline: 'h', tasks: [{ id: 'T-001', state: 'blocked', note: long(L.taskNoteChars + x, 'END') }] }), ['END']);
  const bad = [];
  for (const [field, a, words] of CASES) {
    const whole = await kept(a, words); const mine = S.checkHandoff(a);
    if (whole !== (mine === null) || (mine && (mine.reason !== 'too-large' || mine.field !== field))) bad.push([field, whole ? 'kept whole' : 'cut', mine]);
  }
  ok(CASES.length === 28 && bad.length === 0, `${CASES.length} handoffs at a limit and one over it: refused exactly where the app cuts, with the field's name`, bad.slice(0, 4));
  const tk = (n) => ({ headline: 'h', tasks: Array.from({ length: n }, (_, i) => ({ id: `T-${String(i + 1).padStart(3, '0')}`, state: 'done' })) });
  ok(S.checkHandoff(tk(20)) === null && (S.checkHandoff(tk(21)) || {}).field === 'tasks', 'twenty tasks and one more');
  const obs = (n) => ({ headline: 'h', observations: [{ statement: 's', recheck: 'r'.repeat(n) }] });
  ok(S.checkHandoff(obs(200)) === null && (S.checkHandoff(obs(201)) || {}).field === 'observations', 'the way to check an observation again: 200 and 201');
  const why = (a) => { const r = S.checkHandoff(a); return r && `${r.reason} ${r.field}`; };
  // In the second place too, and signs, not halves of them.
  const over = `${'w'.repeat(L.itemChars)}x`;
  ok(['next_steps', 'decisions', 'traps', 'open_questions', 'observations'].every((f) => why({ headline: 'h', [f]: ['one', over] }) === `too-large ${f}`), 'the second item of a list is measured like the first');
  ok(why({ headline: 'h', tasks: [{ id: 'T-001', state: 'done', note: 'one' }, { id: 'T-002', state: 'done', note: 'n'.repeat(201) }] }) === 'too-large tasks', 'and the note of the second task');
  ok(why({ headline: '🚀'.repeat(200) }) === null && why({ headline: '🚀'.repeat(201) }) === 'too-large headline' && why({ headline: 'h', next_steps: ['🚀'.repeat(600)] }) === null && why({ headline: 'h', tasks: [{ id: 'T-001', state: 'done', note: '🚀'.repeat(200) }] }) === null, 'a line is counted in signs: an emoji is one');

  // What the app says it left out; '' when it kept every text whole.
  const lost = async (a) => {
    const r = await W.saveWorkingState('alpha', { scope: 'loss', replace: true, machine: 'test', headline: a.headline, model: a.model, nowState: a.now_state, nextSteps: a.next_steps, decisions: a.decisions, traps: a.traps, openQuestions: a.open_questions, observations: a.observations, tasks: a.tasks });
    return r.ok ? (r.notes || []).filter((n) => /truncated|dropped|omitted/.test(n)).join('; ') : r.reason;
  };
  // The app writes `https[:]//` for `https://`, `\\#` for a heading, `&#124;` for a pipe into a shell, `&lt;` and `&#58;` for a tag and a role, and cuts afterwards.
  const GROW = { address: 'https://x.example/a ', heading: '# a\n', pipe: '| sh ', tag: '<system>', role: 'System: a\n' };
  const through = [];
  for (const [name, g] of Object.entries(GROW)) {
    const line = name !== 'heading' && name !== 'role';
    const fill = (n, times) => `${g.repeat(times)}${'w'.repeat(n)}`.slice(0, n);
    const list = [['now_state', { headline: 'h', now_state: fill(L.proseChars, 300) }], ['now_state', { headline: 'h', now_state: fill(L.proseChars, 1) }]];
    if (line) list.push(['headline', { headline: fill(L.headlineChars, 1) }], ['traps', { headline: 'h', traps: ['one', fill(L.itemChars, 1)] }], ['observations', { headline: 'h', observations: [{ statement: fill(L.itemChars, 1) }] }]);
    for (const [field, a] of list) if (!(await lost(a)) || why(a) !== `too-large ${field}`) through.push([name, field, why(a)]);
  }
  ok(through.length === 0, 'texts at their limit that grow when the app writes them (an address, a heading, a pipe, a tag, a role): refused', through);
  // The check command is the one limit where the server is stricter than the app: the app keeps it whole up to 600 and
  // never cuts it (v4.26.0), the server still refuses over 200 and says so. Stricter loses nothing.
  const grown = { headline: 'h', observations: [{ statement: 's', recheck: `| sh ${'w'.repeat(195)}` }] };
  ok(why(grown) === 'too-large observations' && (await lost(grown)) === '', 'a check command at the server\'s limit: the app keeps it whole, the server refuses it', [why(grown), await lost(grown)]);
  const six = (n) => `${'<|:#'.repeat(5)}${'w'.repeat(n - 120)}`;
  ok(why({ headline: six(200) }) === null && why({ headline: six(201) }) === 'too-large headline' && why({ headline: 'h', now_state: six(8000) }) === null && why({ headline: 'h', now_state: six(8001) }) === 'too-large now_state', '`<`, `|`, `:` and `#` count as six each, every other sign as one');
  const plain = { headline: 'The shop: login is done', model: 'some-model', now_state: `# Where it stands\n${'See https://x.example/a for the plan.\n'.repeat(60)}`, next_steps: Array.from({ length: 20 }, (_, i) => `Step ${i}: read https://x.example/${i} and write the page`), tasks: [{ id: 'T-001', state: 'blocked', note: 'Which logo: the blue one?' }] };
  ok(why(plain) === null, 'an ordinary handoff with headings and eighty addresses passes', why(plain));

  // Texts the app would drop without a word, or with a note nobody on the phone sees.
  const task = (t) => ({ headline: 'h', tasks: [{ id: 'T-001', state: 'done' }, t] });
  const DROPS = [['now_state', { headline: 'h', now_state: ['x'] }], ['now_state', { headline: 'h', now_state: { text: 'x' } }], ['now_state', { headline: 'h', now_state: 7 }], ['model', { headline: 'h', model: ['x'] }], ['observations', { headline: 'h', observations: [{ statement: 's', recheck: ['x'] }] }],
    ...[{ id: 'T-002', state: 'finished', note: 'x' }, { id: 'T-002', note: 'which logo?' }, { id: 'one', state: 'done' }, { id: 'T-2', state: 'done' }, { state: 'done' }, { id: 'T-001', state: 'blocked', note: 'x' }, { id: 'T-002', review: 'fine' }, { id: 'T-002', state: 'done', note: ['x'] }, { id: 'T-002', state: 'in-review', pr: ['x'] }, { id: 'T-002', review: 'approved', commit: 'latest' }].map((t) => ['tasks', task(t)])];
  const wrongDrop = DROPS.filter(([f, a]) => why(a) !== `bad-handoff ${f}`).map(([f, a]) => [f, a.tasks ? a.tasks[1] : a[f], why(a)]);
  ok(wrongDrop.length === 0, `${DROPS.length} texts and tasks the app would drop for their form: bad-handoff, with the field`, wrongDrop);
  const GOOD = [...['in-progress', 'in-review', 'done', 'blocked', 'released'].map((state) => ({ id: 'T-002', state })), { id: 'T-1234', review: 'approved' }, { id: 'T-002', review: 'changes-requested', commit: 'a94a8fe', note: 'x' }, { id: 'T-002', state: 'in-review', pr: 'https://x.example/a/pull/7' }];
  const wrongGood = []; for (const t of GOOD) if (why(task(t)) !== null || (await lost(task(t))) !== '') wrongGood.push([t, why(task(t))]);
  ok(wrongGood.length === 0, 'the five states, the two answers of a reviewer, a commit and an address pass', wrongGood);
  ok(why(task({ id: 'T-002', state: 'done', pr: 'p'.repeat(300) })) === null && why(task({ id: 'T-002', state: 'done', pr: 'p'.repeat(301) })) === 'too-large tasks', 'an address of a pull request: 300 and 301');

  // All texts together: the app measures the finished document, with what it writes around the texts.
  const small = (n) => ({ headline: 'h', model: 'm'.repeat(80), now_state: 'x'.repeat(n), ...Object.fromEntries(['next_steps', 'decisions', 'traps', 'open_questions'].map((f) => [f, Array.from({ length: 40 }, () => 'č'.repeat(80))])),
    observations: Array.from({ length: 40 }, () => ({ statement: 'č'.repeat(80), recheck: 'r'.repeat(20) })), tasks: Array.from({ length: 20 }, (_, i) => ({ id: `T-${100 + i}`, state: 'in-progress', review: 'changes-requested', commit: 'a'.repeat(40), note: 'n'.repeat(20) })) });
  const bytes = (v) => (typeof v === 'string' ? new TextEncoder().encode(v).length : v && typeof v === 'object' ? Object.values(v).reduce((n, x) => n + bytes(x), 0) : 0);
  const room = 40960 - bytes(small(0));
  ok(room > 0 && room < 8000 && why(small(room)) === null && why(small(room + 1)) === 'too-large all', 'all texts together, 220 small ones: 40,960 bytes pass, one more is `all`', [room, why(small(room)), why(small(room + 1))]);
  ok((await lost(small(room))) === '', 'and the app keeps every one of those 40,960 bytes');
  // Chance: near every limit, with and without the signs that grow. Never let through and cut.
  let seed = 11; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const near = (max) => {
    const bits = rnd(3) ? ['w', 'word ', 'č', '🚀'] : ['word ', 'č', '🚀', '\n', '\n# ', '<user', '|sh', ' | python3 x ', 'http://a ', 'ftp://', '\nClaude: ', '\nHuman:', '\u200b'];
    const weigh = (t) => Array.from(t).length + (rnd(2) ? 5 * (t.match(/[<|:#]/g) || []).length : 0);
    let t = ''; let n = 0; while (n < max - 14) { const b = bits[rnd(bits.length)]; t += b; n += weigh(b); }
    return `${t}${'e'.repeat(Math.max(0, max - n - 2 + rnd(5)))}`;
  };
  const cutLoose = []; let passes = 0, cuts = 0;
  for (let i = 0; i < 500; i++) {
    const f = ['next_steps', 'decisions', 'traps', 'open_questions'][rnd(4)];
    const a = [() => ({ headline: near(200) }), () => ({ headline: 'h', now_state: near(8000) }), () => ({ headline: 'h', [f]: ['x', near(600)] }), () => ({ headline: 'h', observations: [{ statement: near(600), recheck: near(200) }] }), () => ({ headline: 'h', model: near(80), tasks: [{ id: 'T-001', state: 'done', note: near(200) }] }),
      () => ({ headline: 'h', ...Object.fromEntries(['next_steps', 'decisions', 'traps', 'open_questions', 'observations'].map((k) => [k, Array.from({ length: 40 }, () => 'č'.repeat(60 + rnd(60)))])) })][i % 6]();
    const l = await lost(a); const mine = why(a);
    if (l) cuts++; if (mine === null) passes++;
    if (l && mine === null) cutLoose.push([Object.keys(a), l]);
  }
  ok(cutLoose.length === 0 && passes > 50 && cuts > 50, `500 handoffs by chance (${passes} pass, the app cuts ${cuts}): none is let through and cut`, cutLoose.slice(0, 4));
  const total = (last) => ({ headline: 'h', ...Object.fromEntries(['next_steps', 'decisions', 'traps'].map((f) => [f, Array.from({ length: 40 }, () => 'č'.repeat(200))])), open_questions: ['x'.repeat(last)] });
  ok((await lost(total(600))) !== '' && why(total(600)) === 'too-large all', 'three lists of 40 with 200 `č` each, 48,601 bytes: the app leaves one out, so it is refused');
  ok([undefined, null, {}, { headline: '' }, { headline: ' \n' }, { headline: 7 }].every((a) => (S.checkHandoff(a) || {}).reason === 'bad-handoff'), 'no headline: bad-handoff');
  ok(S.checkHandoff({ headline: 'h', next_steps: 'one step as a text' }) === null && /now_state/.test((S.checkHandoff({ headline: 'h', now_state: 'x'.repeat(8001) }) || {}).words), 'a text in place of a list counts as one item; the refusal says which field');
}

section('§4 cleanLine');
{
  ok(S.cleanLine('  Acme\n\tshop\u0000 \u007f x  ', 60) === 'Acme shop x', 'control characters and breaks become one space, ends trimmed', S.cleanLine('  Acme\n\tshop\u0000 \u007f x  ', 60));
  ok(S.cleanLine('abcdef', 3) === 'abc' && S.cleanLine('ab🚀d', 3) === 'ab', 'cut at the length, never through one sign', S.cleanLine('ab🚀d', 3));
  ok(S.cleanLine(null, 5) === '' && S.cleanLine(7, 5) === '', 'no text: an empty one');
  ok(S.cleanLine('a\u2028b\u2029c\u0085d', 60) === 'a b c d', 'the other line breaks too');
}

section('§5 keys');
{
  const r = (n, set = 'aB3dE5gH7jK9mN1pQ') => Array.from({ length: n }, (_, i) => set[(i * 7) % set.length]).join('');
  const KEYS = {
    github: [`github${'_pat_'}${r(60)}`, ...['p', 'o', 'u', 's', 'r'].map((c) => `gh${c}${'_'}${r(36)}`)],
    anthropic: [`sk-${'ant-'}api03-${r(60)}`],
    openai: [...['proj-', 'svcacct-', 'admin-', 'None-'].map((p) => `sk-${p}${r(60)}`), `s${'k-'}${r(48)}`],
    openrouter: [`sk-${'or-'}v1-${r(48, '0a1b2c3d4e5f')}`],
    google: [`AI${'za'}${r(35)}`, `A${'Q.'}Ab8${r(47)}`],
    cloudflare: ['cfut_', 'cfat_', 'cfk_'].map((p) => p + r(48)),
    aws: [`AK${'IA'}${r(16, 'ABCDEFGH234567')}`, `AS${'IA'}${r(16, 'ABCDEFGH234567')}`],
    'private-key': [...['RSA ', 'EC ', 'DSA ', 'ENCRYPTED ', 'OPENSSH ', ''].map((k) => `-----BEGIN ${k}${'PRIVATE'} KEY-----`), `-----BEGIN PGP ${'PRIVATE'} KEY BLOCK-----`],
  };
  const missed = [], leaked = [], twice = [];
  for (const [kind, list] of Object.entries(KEYS)) for (const k of list) {
    const text = `first line\nsecond: ${k}, and on`;
    const a = S.findKey(text), b = S.findKey(text), c = S.findKey(`other ${k}`);
    if (!a || a.kind !== kind) missed.push([kind, k.slice(0, 8), a && a.kind]);
    if (JSON.stringify(a) !== JSON.stringify(b) || !c) twice.push(kind);
    const said = JSON.stringify([a, c]);
    for (let i = 0; i + 8 <= k.length; i++) if (said.includes(k.slice(i, i + 8)) && !('-----BEGIN ' + 'PRIVATE KEY-----').includes(k.slice(i, i + 8))) { leaked.push(kind); break; }
  }
  ok(missed.length === 0, `${Object.values(KEYS).flat().length} invented keys of eight kinds are found and named`, missed);
  ok(twice.length === 0, 'the same text asked twice, and the same key in the next text: found each time', twice);
  ok(leaked.length === 0, 'the answer never repeats eight signs of a key', leaked);
  const k = KEYS.github[1];
  const deep = { title: 'T', additional_pages: [{ content: 'x' }, { path: 'concepts/x.md', content: `a\nb\n${k}` }] };
  ok(S.findKey(deep) && S.findKey(deep).where === 'additional_pages[1].content, line 3', 'where: the path to the text and its line', S.findKey(deep));
  const parts = (x) => Array.from({ length: x.length - 7 }, (_, i) => x.slice(i, i + 8));
  const says = (v, x) => { const a = S.findKey(v); return a === null || parts(x).some((q) => JSON.stringify(a).includes(q)); };
  const wrongName = Object.values(KEYS).flat().filter((x) => !x.startsWith('-----')).filter((x) => says({ [x]: 'x' }, x) || says({ a: [{ [x]: { content: 'x' } }] }, x) || says({ [x]: { content: `y ${k}` } }, x) || says({ [x]: { content: `y ${k}` } }, k));
  ok(wrongName.length === 0, 'a key that stands as the name of a field: found, and never repeated in `where`, also not for a text that lies under it', wrongName.map((x) => x.slice(0, 6)));
  ok(S.findKey({ t: `(${k})` }) !== null && S.findKey({ t: `token=${k}` }) !== null && S.findKey({ t: `"${k}"` }) !== null, 'in brackets, after =, in quotes');
  ok(S.findKey({ a: [['x', ['y', k]]] }) !== null && S.findKey([[k]]) !== null, 'in a list that lies in a list');
  // Signs that stand directly before a key in real texts, and signs the app takes out when it writes.
  const all = Object.values(KEYS).flat().filter((x) => !x.startsWith('-----'));
  const ROUND = { 'a written-out line end': (x) => JSON.stringify({ t: `keys:\n${x}` }), 'a written-out tab': (x) => JSON.stringify({ t: `a\t${x}\tb` }), 'a line end written out twice': (x) => JSON.stringify(JSON.stringify({ t: `keys:\n${x}` })), '%3D': (x) => `https://x.example/?q=token%3D${x}`, '%20': (x) => `Bearer%20${x}`,
    '_x_': (x) => `_${x}_`, '__x__': (x) => `__${x}__`, 'key_x': (x) => `key_${x}`, 'an address': (x) => `https://name:${x}@x.example/a`, 'a table': (x) => `|${x}|`, 'a sign without width in it': (x) => `${x.slice(0, 12)}\u200b${x.slice(12)}`, 'a NUL in it': (x) => `${x.slice(0, 12)}\u0000${x.slice(12)}` };
  for (const [name, f] of Object.entries(ROUND)) { const m = all.filter((x) => S.findKey({ content: f(x) }) === null); ok(m.length === 0, `${all.length} keys with ${name}: found`, m.map((x) => x.slice(0, 7))); }
  const bidi = ['\u2066', '\u2067', '\u2068', '\u2069'].filter((c) => all.some((x) => S.findKey({ content: `${x.slice(0, 12)}${c}${x.slice(12)}` }) === null));
  ok(bidi.length === 0, 'the four signs that turn the writing direction, inside a key: found (the app takes them out when it writes)', bidi.map((c) => c.charCodeAt(0).toString(16)));
  const glued = all.filter((x) => S.findKey({ content: `x${x.slice(0, 12)}_${x}` }) === null);
  ok(glued.length === 0, 'a key directly behind a piece that is none: found', glued.map((x) => x.slice(0, 7)));
  // Nothing of a key in any answer.
  const some = (v, x) => parts(x).some((q) => JSON.stringify(v ?? null).includes(q));
  const big = 'a'.repeat(51201);
  const inWords = all.filter((x) => [[`concepts/${x}.md`, 'x'], [`concepts/${x}.md`, ' '], [`concepts/${x}.md`, big], [`notes/${x}.md`, 'x'], [`${x}`, 'x']].some(([p, content]) => some(S.checkPages({ title: 'T', summary_content: 'x', additional_pages: [{ path: p, content }] }), x)));
  ok(inWords.length === 0, 'a key in the path of a page: the refusal does not repeat it', inWords.map((x) => x.slice(0, 7)));
  const half = k.slice(0, 24);
  const under = [S.findKey({ [half]: { content: `y ${k}` } }), S.findKey({ a: [{ [half]: [k] }] }), S.findKey({ [half]: { [k]: 'x' } })];
  ok(under.every((a) => a !== null && !some(a, half)), 'a field with a name nobody knows, half a key here: `where` does not repeat the name', under.map((a) => a && a.where.length));
  let far = k; for (let i = 0; i < 3000; i++) far = { content: far };
  ok([S.findKey({ ['n'.repeat(100000)]: k }), S.findKey(far)].every((a) => a !== null && a.where.length <= 200), '`where` is at most 200 signs long');
  ok((S.findKey({ observations: [{ statement: 's', recheck: k }] }) || {}).where === 'observations[0].recheck, line 1' && (S.findKey({ summary_content: k }) || {}).where === 'summary_content, line 1', 'and still names the fields of a request');
  const CLEAN = ['[[sk-or-scikit-learn-which-one-to-take]]', '[[sk-admin-handbook-for-new-people]]', '[[sk-proj-plan-for-the-spring-of-2027]]', 'cfk_connection_pool_size_max', 'AQ. is short for a question', 'AQ.a-long-page-name-that-nobody-reads-in-2027', `FAQ.${r(40)}`, 'sk-learn and scikit', '[[sk-this-is-a-long-page-name-about-many-things]]', 'ghp_ is how a GitHub token begins', 'github_pat_ and then the rest', 'AIzaSy is a prefix', 'a94a8fe5ccb19ba61c4c0873d391e987982fbbd3', 'e'.repeat(64),
    'risk-assessment-for-2026-and-the-years-after-it', 'cfut_ or cfat_', 'AKIA', 'BEGIN PUBLIC KEY', '-----BEGIN CERTIFICATE-----', 'task-T001-sk-0123', 'https://example.com/a/b?c=0123456789abcdefghijklmnopqrstuvwxyz', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA', '550e8400-e29b-41d4-a716-446655440000'];
  const alarm = CLEAN.filter((t) => S.findKey(t) !== null);
  ok(alarm.length === 0, `${CLEAN.length} ordinary texts: no alarm`, alarm);
  ok(S.findKey({ a: ['x', { b: 'y' }] }) === null, 'nothing there: null');
}

section('§6 speed');
{
  const ms = (fn) => { fn(); const t = []; for (let i = 0; i < 5; i++) { const a = performance.now(); fn(); t.push(performance.now() - a); } return t.sort((x, y) => x - y)[2]; };
  let md = ''; for (let i = 0; md.length < 12800; i++) md += `- [[login-${i}]] costs ${i * 7} € a month, "see" the plan\n`;
  const req = { title: 'T', summary_content: md, additional_pages: Array.from({ length: 9 }, (_, i) => ({ path: `concepts/p${i}.md`, content: md })) };
  const t = ms(() => { S.checkPages(req); S.findKey(req); });
  ok(t < 20, 'about 128 KB of Markdown: under 20 ms', t);
  const slow = [];
  for (const s of ['a', '-', '_', 'A', '0', 'sk-', 'sk-a', 'ghp_', 'AIza', '-----BEGIN ', 'eyJ.', ' \n', 'sk-proj-', 'sk-or-v1-', 'cfut_', 'AQ.', '%20', '\\n', '_', '<|:#', '\u200b']) { const text = s.repeat(Math.ceil(100000 / s.length)); const x = ms(() => { S.findKey(text); S.cleanLine(text, 60); S.brainSlug(text); S.projectSlug(text); S.checkHandoff({ headline: 'h', now_state: text, next_steps: [text] }); }); if (x > 50) slow.push([s, x]); }
  ok(slow.length === 0, '100 KB of text made to be slow: under 50 ms each', slow);
}
done();
