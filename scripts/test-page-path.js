#!/usr/bin/env node
/**
 * ONE SPELLING OF A PAGE'S PATH, ON EVERY SYSTEM (v4.19.0, src/brain/page-path.js).
 *
 * WHY. On Windows 11 (v4.18.1) the owner asked a question in a domain of about
 * 30 pages. The answer cited pages that exist and had been read, and the app said
 * "Cited pages · no wiki page", "11 of the 11 pages read, not quoted" and "14
 * unverified mentions". `readWikiPages` had named every page `entities\x.md`, and
 * the model writes `entities/x.md`. The same string was in the link index, so no
 * page on Windows had a backlink. Every suite was green, on every system: the
 * Windows CI job runs installer, path and app suites, and none that reads a page.
 *
 *   §1  the two pure functions
 *   §2  THE REAL CODE WITH WINDOWS PATHS, in a child process started with
 *       test-helpers/win-path-sim.mjs (Node's own path.win32 under every module of
 *       the app, the real files under it): Ask through the real router with a fake
 *       model, an answer SAVED by v4.18.1 on Windows, the map, backlinks, the pages'
 *       numbers, Wiki health and its dismissals, a Shared Brain in a folder, the MCP,
 *       the project folders Setup offers, and the folder guards
 *   §3  THE GUARD: no new path.relative whose answer is used as a name. It may be
 *       judged (`..`, absolute, empty) or split; anything else is refused by file
 *       and line. With controls that must be caught.
 *
 * On Windows the simulation changes nothing and §2 runs on the real thing.
 * Offline, no key, no network; writes only under os.tmpdir(). Invented names only.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, symlinkSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.join(path.dirname(SELF), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => {
  if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${JSON.stringify(detail)?.slice(0, 600)}`}`); }
};
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
const J = (x) => JSON.stringify(x);

if (process.argv.includes('--windows-paths')) { await windowsPaths(); done(); }

section('§1 the two pure functions');
{
  const { relPathOf, readSavedPagePath, readSavedAnswer } = await import('../src/brain/page-path.js');
  ok(relPathOf(path.join(ROOT, 'a'), path.join(ROOT, 'a', 'entities', 'x.md')) === 'entities/x.md', 'a file inside a folder: entities/x.md');
  for (const [given, want] of [
    ['entities\\the-page.md', 'entities/the-page.md'], ['notes\\a\\b.md', 'notes/a/b.md'], ['entities/the-page.md', 'entities/the-page.md'], ['index.md', 'index.md'],
    // never made into something else: these stay names no page has
    ['..\\..\\secret.md', '..\\..\\secret.md'], ['entities\\..\\..\\x.md', 'entities\\..\\..\\x.md'], ['C:\\Users\\ana\\x.md', 'C:\\Users\\ana\\x.md'],
    ['\\\\host\\share\\x.md', '\\\\host\\share\\x.md'], ['\\etc\\x.md', '\\etc\\x.md'], ['entities/a\\b.md', 'entities/a\\b.md'],
  ]) ok(readSavedPagePath(given) === want, `a saved ${given} is read as ${want}`, readSavedPagePath(given));
  ok(readSavedPagePath(null) === null && readSavedPagePath(undefined) === undefined && readSavedPagePath(7) === 7, 'what is no string comes back as it was');
  const good = { role: 'assistant', content: 'x', citations: [], citedPages: [], readPaths: ['entities/x.md'] };
  ok(readSavedAnswer(good) === good, '★ an answer with right paths is the same object, its "nothing cited" kept');
}

section('§2 the real code with Windows paths');
{
  const sim = pathToFileURL(path.join(ROOT, 'scripts', 'test-helpers', 'win-path-sim.mjs')).href;
  const r = spawnSync(process.execPath, ['--import', sim, SELF, '--windows-paths'], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, maxBuffer: 1 << 26 });
  process.stdout.write(r.stdout || '');
  const m = /Passed: (\d+)   Failed: (\d+)\s*$/.exec(r.stdout || '');
  if (m) { passed += Number(m[1]); failed += Number(m[2]); }
  ok(r.status === 0 && m && Number(m[1]) >= 40, 'the whole section ran', (r.stderr || '').slice(-1200));
}

section('§3 the guard: no path.relative whose answer is used as a name');
{
  const files = [];
  const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'public' && e.name !== 'node_modules') walk(f); } else if (/\.m?js$/.test(e.name)) files.push(f); } };
  for (const d of ['src', 'mcp', 'bin']) walk(path.join(ROOT, d));
  const name = (f) => path.relative(ROOT, f).split(path.sep).join('/');
  // Read one by one: a name for the person or a file of the project, never a page.
  const READ_AND_ALLOWED = {
    'src/cli/install-hooks.js': 1,       // printed for the person, and split before it is written into git's exclude file
    'mcp/storage/local.js': 2,           // handed straight to resolveInsideBase, which joins it to the folder again
  };
  const found = {};
  let seen = 0;
  for (const f of files) {
    if (name(f) === 'src/brain/page-path.js') continue;
    const text = readFileSync(f, 'utf8');
    const hits = namesFromRelative(text);
    seen += (codeOf(text).match(/\.relative\(/g) || []).length;
    if (hits.length > (READ_AND_ALLOWED[name(f)] || 0)) found[name(f)] = hits;
  }
  ok(files.length > 150 && seen >= 15, `${files.length} files read, ${seen} path.relative seen (not an empty search)`);
  ok(Object.keys(found).length === 0, '★ every path.relative is judged or split; a page path comes from relPathOf', found);
  // The controls: the shapes this fault had, and the shapes that are right.
  for (const [bad, code] of [
    ['kept as a page', 'function f() {\n  const rel = path.relative(a, b);\n  pages.push({ path: rel, content });\n}'],
    ['compared with a name', 'function f() {\n  const rel = path.relative(a, b);\n  if (known.has(rel)) return 1;\n}'],
    ['split by / only', 'function f() {\n  const rel = path.relative(a, b);\n  return rel.split(\'/\')[0];\n}'],
    ['answered at once', 'function f() {\n  return path.relative(a, b);\n}'],
    ['in an object', 'const o = {\n  keepPath: path.relative(wikiDir, keepPath),\n};'],
    ['judged first, used after', 'function f() {\n  const rel = path.relative(a, b);\n  if (!rel || rel.startsWith(\'..\') || path.isAbsolute(rel)) return null;\n  return rel;\n}'],
  ]) ok(namesFromRelative(code).length > 0, `caught: ${bad}`);
  for (const [good, code] of [
    ['a folder check', 'function f() {\n  const rel = path.relative(a, b);\n  return rel === \'\' || (!rel.startsWith(\'..\') && !path.isAbsolute(rel));\n}'],
    ['split and joined', 'function f() {\n  const rel = path.relative(a, b);\n  if (!rel) return null;\n  return rel.split(path.sep).join(\'/\');\n}'],
    ['in a comment only', '// path.relative(a, b) is not a name\nconst x = 1;'],
  ]) ok(namesFromRelative(code).length === 0, `left alone: ${good}`, namesFromRelative(code));
  // A page path put together with path.join has the same fault.
  const joined = files.filter((f) => /\?\s*path\.join\((?:prefix|rel|relPrefix|childRel),/.test(codeOf(readFileSync(f, 'utf8')))).map(name);
  // sync.js findGitLocks: a lock file's place inside .git, named to the person in their own system's form.
  ok(J(joined) === J(['src/brain/sync.js']), 'no relative path is grown with path.join while a folder is walked', joined);
}
done();

/** The code without its comments (line numbers kept). */
function codeOf(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|[\s;{}(,])\/\/[^\n]*/g, '$1');
}
/** Every path.relative whose answer is used for more than a judgement: [line numbers]. */
function namesFromRelative(text) {
  const lines = codeOf(text).split('\n');
  const out = [];
  lines.forEach((line, i) => {
    const at = line.search(/\b\w+\.relative\(/);
    if (at === -1 || /\bposix\.relative\(/.test(line)) return;
    const v = /\b(?:const|let)\s+(\w+)\s*=\s*\w+\.relative\(/.exec(line);
    if (/\.relative\(.*\)\.split\((?:\w+\.sep|\/\[\\\\\/\]\+?\/)\)/.test(line)) return;   // split on the spot
    if (!v) { out.push(i + 1); return; }
    const indent = line.search(/\S/);
    const n = v[1];
    const body = [line.slice(line.indexOf('=') + 1).replace(/^.*?\.relative\([^;]*\)(?=;|\.)/, n)];
    for (let k = i + 1; k < lines.length; k++) {
      if (lines[k].trim() && lines[k].search(/\S/) < indent) break;
      body.push(lines[k]);
    }
    const left = body.join('\n')
      .replace(new RegExp(`^\\s*${n};`), '')
      .replace(new RegExp(`!${n}\\b(?!\\s*[.(\\[])`, 'g'), '')
      .replace(new RegExp(`\\b${n}\\s*[!=]==\\s*'(?:|\\.\\.)'`, 'g'), '')
      .replace(new RegExp(`\\b${n}\\.startsWith\\(\\s*(?:'\\.\\.[^']*'|\`\\.\\.[^\`]*\`)`, 'g'), '')
      .replace(new RegExp(`isAbsolute\\(${n}\\)`, 'g'), '')
      .replace(new RegExp(`\\b${n}\\.split\\((?:\\w+\\.sep|/\\[\\\\\\\\/\\]\\+?/)\\)`, 'g'), '')
      .replace(new RegExp(`\\b${n}(?=\\s*(?:&&|\\?))`, 'g'), '');
    if (new RegExp(`(?<![.\\w])${n}\\b(?!\\s*:)`).test(left)) out.push(i + 1);
  });
  return out;
}

// ═════════════════════════════ §2, in the child ═════════════════════════════
async function windowsPaths() {
  const sim = globalThis.__winPathSim;
  const { startHarness, parsePrompt } = await import('./test-helpers/pinned-harness.mjs');
  const H = await startHarness();
  const F = await import('../src/brain/files.js');
  ok(F.wikiPath('x').includes('\\') && (process.platform === 'win32' || sim.served.has('path')), 'CONTROL: the app really has Windows paths here', F.wikiPath('x'));

  // A domain like the owner's: about 30 pages, so everything is read in one go.
  const D = 'glass';
  const wiki = path.join(H.DOM, D, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  mkdirSync(path.join(H.DOM, D, 'conversations'), { recursive: true });
  writeFileSync(path.join(H.DOM, D, 'CLAUDE.md'), '# Domain: Glass\n\nInvented notes about glass.\n');
  const page = (rel, title, text) => writeFileSync(path.join(wiki, ...rel.split('/')), `---\ntitle: "${title}"\n---\n\n# ${title}\n\n${text}\n`);
  page('entities/the-furnace.md', 'The Furnace', 'The furnace melts the batch. See [[slow-cooling]] and [[no-such-page]].');
  page('concepts/slow-cooling.md', 'Slow Cooling', 'Slow cooling keeps glass whole. Used by [[the-furnace]].');
  page('summaries/kiln-week.md', 'A Week at the Kiln', 'A week of slow cooling at [[the-furnace]].');
  for (let i = 0; i < 27; i++) page(`concepts/note-${i}.md`, `Note ${i}`, `Note ${i} on glass, see [[slow-cooling]].`);
  writeFileSync(path.join(wiki, 'index.md'), '# Glass\n\n- [[the-furnace]]\n'); writeFileSync(path.join(wiki, 'log.md'), '# Log\n');
  const CITED = ['entities/the-furnace.md', 'concepts/slow-cooling.md', 'summaries/kiln-week.md'];
  const SLASH = (list) => Array.isArray(list) && list.length > 0 && list.every((p) => typeof p === 'string' && !p.includes('\\'));

  console.log('  — Ask');
  const { A: { renderAnswer, quotedPathsOf } } = await (await import('./test-helpers/answer-modules.js')).loadAnswerModules();
  const drawn = (m) => renderAnswer(m.content, { titles: m.citationTitles || null, citations: m.citations, pages: Array.isArray(m.citedPages) ? m.citedPages : m.citedPagesNow, read: m.readPaths, via: m.citedVia });
  const pages = await F.readWikiPages(D);
  ok(pages.length === 32 && SLASH(pages.map((p) => p.path)) && pages.some((p) => p.path === 'entities/the-furnace.md'), '★ every page is named with /', pages.slice(0, 3).map((p) => p.path));
  H.answer = `The furnace melts it [source: ${CITED[0]}]. Slow cooling keeps it whole [source: ${CITED[1]}, ${CITED[2]}].`;
  const s = await H.sse(D, { message: 'How does the furnace use slow cooling?' });
  const read = s.frames.find((f) => f.type === 'read'); const end = s.frames.find((f) => f.type === 'done');
  ok(read && SLASH(read.pages), 'the pages sent to the map while the person waits', read?.pages?.slice(0, 2));
  const asked = parsePrompt(H.calls[H.calls.length - 1].prompt);
  ok(SLASH(asked.files) && SLASH(asked.catPaths) && !asked.files.includes('index.md') && !H.calls[H.calls.length - 1].prompt.includes('entities\\'), 'the model is shown its pages with /', asked.files.slice(0, 2));
  ok(end && J(end.citedPages) === J(CITED), '★ the cited pages are found', end?.citedPages);
  ok(end.citationTitles?.[CITED[0]] === 'The Furnace', 'with their titles', end.citationTitles);
  const live = drawn({ content: end.answer || H.answer, ...end });
  ok(live.mentions.length === 0 && J(live.sources.map((x) => x.path)) === J(CITED) && live.html.includes('data-cite-n="3"'), '★ numbered 1 to 3, no "unverified mention"', { m: live.mentions, s: live.sources.map((x) => x.path) });
  const openFile = path.join(H.DOM, D, 'conversations', `${end.conversationId}.json`);
  const onDisk = JSON.parse(readFileSync(openFile, 'utf8'));
  ok(quotedPathsOf(live.sources).every((p) => end.readPaths.includes(p)), 'the quoted pages are among the pages read, so they are not counted as "not quoted"');
  ok(SLASH(onDisk.messages[1].readPaths) && !readFileSync(openFile, 'utf8').includes('entities\\\\'), 'and saved with /');

  console.log('  — an answer saved on Windows by v4.18.1');
  const back = (p) => p.split('/').join('\\');
  const m = onDisk.messages[1];
  const old = { ...m, citedPages: [], readPaths: m.readPaths.map(back), readTitles: Object.fromEntries(Object.entries(m.readTitles).map(([k, v]) => [back(k), v])) };
  delete old.citationTitles;
  const mixed = { ...old, content: 'Model wrote it so [source: entities\\the-furnace.md].', citations: ['entities\\the-furnace.md'], citedPages: ['entities\\the-furnace.md'] };
  writeFileSync(openFile, JSON.stringify({ ...onDisk, messages: [onDisk.messages[0], old, onDisk.messages[0], mixed] }, null, 2));
  const before = readFileSync(openFile, 'utf8');
  const got = (await H.get(`/chat/${D}/${end.conversationId}`)).json;
  const o = got.messages[1];
  ok(SLASH(o.readPaths) && J(o.citedPagesNow) === J(CITED) && o.citedPages === undefined, '★ its pages are found when it is opened again', { n: o.citedPagesNow, c: o.citedPages });
  const oldDrawn = drawn(o);
  ok(oldDrawn.mentions.length === 0 && oldDrawn.sources.length === 3 && oldDrawn.sources[0].title === 'The Furnace', '★ numbered, with titles', oldDrawn);
  const x = drawn(got.messages[3]);
  ok(x.mentions.length === 0 && x.sources.length === 1 && x.sources[0].path === CITED[0], 'a citation the model wrote with \\ opens its page', x.sources);
  ok(readFileSync(openFile, 'utf8') === before, 'opening it changes nothing on disk');
  H.answer = `Again [source: ${CITED[0]}].`;
  const next = await H.sse(D, { message: 'And again?', conversationId: end.conversationId });
  ok(next.frames.find((f) => f.type === 'done')?.citedPages?.[0] === CITED[0] && !JSON.parse(readFileSync(openFile, 'utf8')).messages.slice(0, 2).some((q) => (q.readPaths || []).some((p) => p.includes('\\'))), 'the conversation goes on, and is saved right');
  const { resolveCitedPath } = await import('../src/public/next/shared/cited-path.js');
  ok(resolveCitedPath('..\\..\\secret.md', () => true) === '..\\..\\secret.md' && resolveCitedPath('..\\..\\secret.md', (p) => p.includes('/')) === null, 'a \\ never turns into a way up');

  console.log('  — the map, backlinks, the pages’ numbers');
  const R = await import('../src/brain/wiki-read.js');
  const idx = await R.readWikiLinkIndex(D);
  const entries = Array.isArray(idx) ? idx : idx.entries;
  ok(entries.length === 30 && SLASH(entries.map((e) => e.relPath)) && entries.every((e) => e.folder && e.readable && !e.slug.includes('\\')), '★ the link index: /, a folder and a slug for every page; index.md and log.md are no pages', entries.slice(0, 2));
  const g = await R.getWikiPage(D, CITED[1]);
  ok(g.backlinks.length === 28 && g.backlinks.every((b) => b.readable !== false && !b.path.includes('\\')), '★ a page has its backlinks, and each can be opened', g.backlinks.slice(0, 2));
  const stats = await R.wikiPageStats(D);
  ok(stats.get(CITED[1])?.linksIn === 28 && stats.get(CITED[0])?.linksIn === 2 && SLASH([...stats.keys()]), 'the Pages list: linked from 28 pages', stats.get(CITED[1]));
  const list = await R.listWikiInventory(D);
  ok(list.entries.every((e) => stats.has(e.path)), 'every listed page has its numbers');
  const { graphFromEntries } = await import('../src/brain/constellation-graph.js');
  const graph = graphFromEntries(entries);
  const keys = new Set(graph.nodes.map((n) => n.path));
  ok(end.readPaths.filter((p) => p !== 'index.md' && p !== 'log.md').every((p) => keys.has(p)) && keys.has(CITED[2]), '★ every page read or cited is a page of the map');

  console.log('  — Wiki health');
  const Hl = await import('../src/brain/health.js');
  const Dis = await import('../src/brain/health-dismissed.js');
  const scan = await Hl.scanWiki(D, { noCache: true });
  const broken = scan.brokenLinks.find((b) => b.linkText === 'no-such-page');
  ok(broken && broken.sourceFile === CITED[0], '★ a broken link names its page with /', scan.brokenLinks);
  ok(Hl && scan.orphans.every((q) => q.slug !== 'slow-cooling'), 'a linked page is no orphan');
  const put = await Dis.addDismissal(D, 'brokenLinks', broken);
  const kept = await Dis.loadDismissed(D);
  ok(put.ok && kept.records.length === 1 && (await Hl.scanWiki(D, { noCache: true })).brokenLinks.length === 0, '★ a dismissed broken link stays dismissed', kept.records);
  const disFile = path.join(wiki, '.health-dismissed.jsonl');
  writeFileSync(disFile, JSON.stringify({ type: 'brokenLinks', sourceFile: 'entities\\the-furnace.md', linkText: 'no-such-page', dismissedAt: '2026-11-30T10:00:00.000Z' }) + '\n');
  const oldDis = await Dis.loadDismissed(D);
  ok(oldDis.records.length === 1 && (await Hl.scanWiki(D, { noCache: true })).brokenLinks.length === 0 && readFileSync(disFile, 'utf8').includes('2026-11-30'), '★ one saved by v4.18.1 still counts, and is not thrown away', oldDis.records);
  page('entities/the-furnace-2.md', 'The Furnace 2', 'The same furnace, [[slow-cooling]].');
  const pair = { keepSlug: 'the-furnace', keepFolder: 'entities', removeSlug: 'the-furnace-2', removeFolder: 'entities' };
  const pv = await Hl.previewSemanticDuplicateMerge(D, pair).catch((e) => ({ error: e.message }));
  ok(SLASH([pv.keepPath, pv.removePath]), 'a merge preview names both pages with /', pv.error || [pv.keepPath, pv.removePath]);

  console.log('  — a Shared Brain in a folder, the MCP, Setup');
  const { LocalFolderStorageAdapter } = await import('../src/brain/sharedbrain-local-adapter.js');
  const store = new LocalFolderStorageAdapter({ storage_root: sim.toWin(path.join(H.TMP, 'shared')) });
  await store.writePage('team', 'entities/the-furnace.md', '# The Furnace\n');
  ok(J(await store.listPages('team')) === J(['entities/the-furnace.md']) && J(await store.listPages('team', 'entities')) === J(['entities/the-furnace.md']), '★ its pages are listed with / (a page listed with \\ was skipped by Get)', await store.listPages('team'));
  ok(await store.readPage('team', '..\\..\\..\\x.md') === null && await store.readPage('team', '../../../x.md') === null, 'and no path leads out of it');
  const { createStorageAdapter } = await import('../mcp/storage/local.js');
  const mcp = createStorageAdapter({ domainsPath: sim.toWin(H.DOM) });
  const mf = await mcp.listWikiFiles(D);
  ok(mf.length === 33 && SLASH(mf.map((q) => q.path)), 'the MCP’s pages', mf.slice(0, 2).map((q) => q.path));
  const S = await import('../src/brain/setup-check.js');
  const home = path.join(H.TMP, 'home'); const repo = path.join(home, 'code', 'kiln'); const out = path.join(H.TMP, 'elsewhere');
  for (const d of [repo, out]) { mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, '.curator-project'), `${D}/kiln\n`); }
  const offered = S.findRepoCandidates({ home: sim.toWin(home), domain: D, project: 'kiln', sources: [repo, out, home].map((p) => ({ path: sim.toWin(p), why: 'claude-code' })) });
  ok(offered.length === 1 && sim.toReal(offered[0].path) === sim.toReal(repo), '★ Setup offers the project’s folder; one outside the home folder is never offered', offered);

  console.log('  — the folder guards are as strict as before');
  const root = F.wikiPath(D);
  for (const p of ['..\\..\\x.md', '../../x.md', 'entities\\..\\..\\..\\x.md', 'entities/../../../x.md', '\\etc\\hosts', 'C:\\x.md', '\\\\host\\share\\x.md']) {
    ok(R.resolveInsideWiki(root, p) === null && R.normaliseRequestedPath(p) === null && await mcp.readFile(`${D}\\wiki\\..\\..\\..\\ud\\.curator-config.json`) === null, `refused: ${p}`);
  }
  ok(R.resolveInsideWiki(root, 'entities/the-furnace.md') !== null && R.normaliseRequestedPath('entities\\the-furnace.md') === null, 'a page inside is allowed; a request with \\ is still refused');
  const tricks = ['..\\x.md', '../x.md', 'entities\\x.md'];
  for (const p of tricks) ok(!(await F.writePage(D, p, '# X\n\nText.\n').catch(() => null))?.canonPath, `writePage refuses ${p}`);
  let linked = false;
  try { symlinkSync(path.join(H.TMP, 'ud', '.curator-config.json'), path.join(wiki, 'entities', 'leak.md')); linked = true; } catch { /* Windows without the right to make links */ }
  if (linked) {
    ok(statSync(path.join(wiki, 'entities', 'leak.md')).isFile() && R.resolveInsideWiki(root, 'entities/leak.md') === null, 'a link out of the wiki is still refused');
  }
  await H.close();
}
