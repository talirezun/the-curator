#!/usr/bin/env node
/**
 * test-published-date.js — F4 (2026-12-07): a source's OWN publication date.
 *
 *   §1 Extraction (published-date.js), positives and negatives: a source's
 *      frontmatter, labelled lines, bylines; the ingest day, a date in a quote
 *      or a code fence, a future date, numeric day/month forms, a year alone,
 *      two labels that disagree, a date inside a sentence.
 *   §2 Ingest (the real ingestFile, the documented `opts.llm` seam, offline):
 *      `published:` is written on a CREATED summary only when the source states
 *      it; never when it does not; a re-ingest of the same bytes leaves every
 *      page byte-identical; a different source onto the existing summary never
 *      adds or changes `published:`. The prompts carry no new text (the batch
 *      prefix is identical across batches and has no publication-date rule).
 *   §3 The fill (published-fill.js) over a real Express dispatch of
 *      /api/published-dates: the preview names page, date and exact text; Fix
 *      writes exactly the previewed lines and nothing else; a stale basis is
 *      409 and writes nothing; a mirror is refused; a supplement's date goes to
 *      its parent; an ambiguous page and a saved chat are not proposed; undo
 *      restores every byte; pageDate then reads `published:`.
 *
 * Isolated: CURATOR_TEST_USER_DATA_DIR + CURATOR_TEST_DOMAINS_DIR + a domains
 * override in a tmp dir; no network, no model; synthetic fixtures only.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, symlinkSync, rmSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'published-date-')));
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_INSTANCE_DIR = path.join(TMP, 'instances');
process.env.CURATOR_NO_OPEN = '1';
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });

const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);
const { __setDomainsDirOverride } = await imp('src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const PD = await imp('src/brain/published-date.js');
const PF = await imp('src/brain/published-fill.js');
const REC = await imp('src/brain/chat-recency.js');
const undo = await imp('src/brain/health-undo.js');
const ingest = await imp('src/brain/ingest.js');
const { localDateStamp } = await imp('src/brain/local-date.js');
const express = (await import('express')).default;
const router = (await imp('src/routes/published-dates.js')).default;

let pass = 0, fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; return; }
  fail++;
  console.log(`  FAIL ${name}${detail !== undefined ? '\n       ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const realWarn = console.warn, realErr = console.error;
const quiet = () => { console.warn = () => {}; console.error = () => {}; };
const loud = () => { console.warn = realWarn; console.error = realErr; };

const TODAY = '2026-12-07';
const src = (t) => PD.statedDateInSource(t, { today: TODAY });
const sum = (t) => PD.statedDateInSummary(t, { today: TODAY });
const dateOf = (r) => (r && r.date) || null;

// ── §1 ──────────────────────────────────────────────────────────────────────
section('§1 extraction');
{
  const P = [
    ['---\ntitle: A\ndate: 2026-05-14\n---\n# A\n', '2026-05-14', 'an .md source\'s frontmatter `date:`'],
    ['---\npublished: "2025-03-02T10:00:00Z"\n---\n# A\n', '2025-03-02', 'frontmatter `published:` with a time, quoted'],
    ['---\npubDate: May 3, 2024\n---\n# A\n', '2024-05-03', 'frontmatter `pubDate:` in words'],
    ['# Title\nPublished: April 23, 2026, by A. Writer\n\nBody.', '2026-04-23', '"Published: Month D, YYYY, by …"'],
    ['# Title\n**Published:** 23 April 2026\n', '2026-04-23', 'bold label, D Month YYYY'],
    ['# Title\n- Published on 3rd Feb. 2025\n', '2025-02-03', 'bullet, "on", ordinal day, abbreviated month'],
    ['# Title\nWritten on the fourth of May, 2026.\n', '2026-05-04', 'an ordinal word: "the fourth of May, 2026"'],
    ['# Title\nDate: 2026-11-15\n', '2026-11-15', 'a "Date:" line'],
    ['# Title\nPublished: November 2026\n', '2026-11', 'a month alone is recorded at its own precision'],
    ['# Title\nPublished: May 2026\nWritten on 3 May 2026\n', '2026-05-03', 'a month and a day of that month agree; the day is kept'],
    ['# T\nA. Writer · May 14, 2026 · 5 min read\n\nText.', '2026-05-14', 'a byline with a read time'],
    ['# T\nMay 14, 2026\n\nText.', '2026-05-14', 'a line that is only a full date, at the top'],
  ];
  for (const [t, want, name] of P) ok(dateOf(src(t)) === want, '★ source: ' + name, JSON.stringify(src(t)));

  const N = [
    ['---\ndate: ' + TODAY + '\n---\n# A\n', 'frontmatter `date:` equal to today (an export stamp, not a publication)'],
    ['# T\nDate: ' + TODAY + '\n', '"Date:" equal to today'],
    ['# T\nDate Ingested: 2026-10-01\n', '"Date Ingested:" is not a publication label'],
    ['# T\nPublished: 2027-01-01\n', 'a future date'],
    ['# T\nPublished: December 2027\n', 'a future month'],
    ['# T\nPublished: 1850-01-01\n', 'before 1900'],
    ['# T\nDate: 03/04/2026\n', 'a numeric day/month date (ambiguous)'],
    ['# T\nPublished: 4.5.2026\n', 'a dotted numeric date (ambiguous)'],
    ['# T\nPublished: 2026-02-30\n', 'a day that does not exist'],
    ['# T\nPublished: 2019\n', 'a year alone'],
    ['# T\n> Published: 2026-01-01\n', 'a date in a block quote'],
    ['# T\n```\nPublished: 2026-01-01\n```\n', 'a date in a code fence'],
    ['# T\n"Published: 2026-01-01" was the old header\n', 'a label inside quotation marks'],
    ['# T\nPublished: May 2026\nWritten on 3 June 2026\n', 'two labels that disagree'],
    ['# T\nThe report, published on 12 March 2019, said …\n', 'a date inside a sentence'],
    ['# T\nPublished in Nature, 2019\n', 'a venue, not a date'],
    ['# T\nThe meeting on May 14, 2026 · and then more\n', 'a date inside a line without a read time'],
    ['# T\n' + 'Some line.\n'.repeat(60) + 'Published: 2026-01-01\n', 'a label far below the top of the source'],
    ['', 'empty text'],
  ];
  for (const [t, name] of N) ok(src(t) === null, '★ source refuses: ' + name, JSON.stringify(src(t)));

  ok(dateOf(sum('# X\n\n## Key Facts\n- Published: April 23, 2026, by A. Writer; Article 2.\n')) === '2026-04-23', '★ summary: a labelled Key Facts bullet');
  ok(dateOf(sum('# X\n- Published November 2026; thesis built …\n')) === '2026-11', 'summary: "Published Month YYYY; …"');
  ok(dateOf(sum('# X\n- Dated February 2026; authors …\n')) === '2026-02', 'summary: "Dated …"');
  ok(sum('# X\n- 12 September 2026: a person published a letter\n') === null, '★ summary refuses: a dated event line (the label is not first)');
  ok(sum('# X\n- Date: 2026-03-01 (the conference)\n') === null, 'summary refuses: "Date:" (as often an event\'s)');
  ok(sum('# X\n- Dated 2024; the author …\n') === null, 'summary refuses: a year alone');
  ok(sum('# X\n- Published on ResearchGate, publication 415\n') === null, 'summary refuses: a venue');
  const amb = sum('# X\n- Published: 2026-04-02\n- Written on 9 June 2026\n');
  ok(amb && amb.ambiguous === true, '★ summary: two labels that disagree are ambiguous', JSON.stringify(amb));
  const ambNum = sum('# X\n- Published: 02/04/2026\n');
  ok(ambNum && ambNum.ambiguous === true, 'summary: a numeric day/month date is ambiguous, not read', JSON.stringify(ambNum));
  ok(PD.validStatedDate('2026-12', TODAY) && !PD.validStatedDate('2027-01', TODAY), 'a month is compared with today at its own precision');
}

// ── helpers for §2, §3 ──────────────────────────────────────────────────────
function mkDomain(name, files, schema = '# Domain: Test\n') {
  const dd = path.join(DOMAINS, name);
  for (const d of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw']) mkdirSync(path.join(dd, d), { recursive: true });
  writeFileSync(path.join(dd, 'CLAUDE.md'), schema, 'utf8');
  if (!files['log.md']) writeFileSync(path.join(dd, 'wiki', 'log.md'), '# Log\n\n', 'utf8');
  for (const [rel, body] of Object.entries(files)) writeFileSync(path.join(dd, 'wiki', rel), body, 'utf8');
  return {
    read: (rel) => readFileSync(path.join(dd, 'wiki', rel), 'utf8'),
    write: (rel, body) => writeFileSync(path.join(dd, 'wiki', rel), body, 'utf8'),
    wiki: path.join(dd, 'wiki'),
  };
}
function tree(dir) {
  const out = {};
  const walk = (d, pre) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const rel = pre ? pre + '/' + n.name : n.name;
      if (n.isDirectory()) walk(path.join(d, n.name), rel);
      else out[rel] = sha(readFileSync(path.join(d, n.name)));
    }
  };
  walk(dir, '');
  return out;
}
const fmOf = (text) => (text.match(/^---\n([\s\S]*?)\n---/) || [, ''])[1];

// ── §2 ──────────────────────────────────────────────────────────────────────
section('§2 ingest');
{
  const llmFor = (summaryPath, extra = '') => async (schema, prompt, maxTokens, format, onWait, opts) => {
    if (opts && typeof opts.onUsage === 'function') opts.onUsage({ inputTokens: 10, outputTokens: 5, provider: 'fake', model: 'fake-1' });
    return JSON.stringify({
      title: 'Note',
      pages: [
        // The model writes its own "Published:" bullet: never read by ingest.
        { path: summaryPath, content: '# A Note\n\nSource: x\nDate Ingested: 2026-12-07\nTags: test\n\n## Key Takeaways\n- Published: 1 January 2001 (the model says)\n' + extra, summary: 'A note' },
        { path: 'concepts/some-idea.md', content: '# Some Idea\n\nTags: test\n\n## Key Facts\n- an idea\n', summary: 'An idea' },
      ],
    });
  };
  const run = async (D, file, name, body, overwrite = false, extra = '') => {
    const p = path.join(TMP, file);
    writeFileSync(p, body, 'utf8');
    quiet();
    try { return await ingest.ingestFile(D, p, name, overwrite, null, { llm: llmFor('summaries/' + name.replace(/\.[^.]+$/, '') + '.md', extra) }); }
    finally { loud(); }
  };
  const filler = '\n\nThe body discusses an idea at some length. '.repeat(20);

  const d = mkDomain('ing', {});
  const r1 = await run('ing', 'dated.md', 'dated.md', '# A Dated Article\nPublished: 14 May 2026\n' + filler);
  ok(r1 && r1.changes, 'PRECONDITION the ingest ran under the fake provider');
  const s1 = d.read('summaries/dated.md');
  ok(/^published: 2026-05-14$/m.test(fmOf(s1)), '★ a source that states its date: `published:` on the created summary', fmOf(s1));
  ok(!/2001-01-01/.test(fmOf(s1)), '★ the model\'s own "Published:" bullet is never read as the date');
  ok(/^date: 2026-12-07$/m.test(fmOf(s1)) && /^created: /m.test(fmOf(s1)), 'the ingest date stays `date:`/`created:`, beside it');

  await run('ing', 'undated.md', 'undated.md', '# An Undated Note\n' + filler);
  ok(!/^published:/m.test(fmOf(d.read('summaries/undated.md'))), '★ a source that states no date: no `published:`');

  await run('ing', 'today.md', 'today.md', '# Exported\nDate: ' + localDateStamp() + '\n' + filler);
  ok(!/^published:/m.test(fmOf(d.read('summaries/today.md'))), '★ a "Date:" equal to the ingest day is not a publication date');

  const before = tree(d.wiki);
  await run('ing', 'dated.md', 'dated.md', '# A Dated Article\nPublished: 14 May 2026\n' + filler, true);
  const after = tree(d.wiki);
  const moved = Object.keys(after).filter((k) => k.endsWith('.md') && k !== 'log.md' && after[k] !== before[k]);
  ok(after['summaries/dated.md'] === before['summaries/dated.md'] && moved.length === 0,
    '★ a re-ingest of the same bytes leaves every page byte-identical', JSON.stringify(moved));

  const sBefore = d.read('summaries/undated.md');
  await run('ing', 'undated2.md', 'undated.md', '# An Undated Note, version 2\nPublished: 2 June 2026\n' + filler, true, '- a new takeaway from version 2\n');
  const sAfter = d.read('summaries/undated.md');
  ok(fmOf(sAfter) === fmOf(sBefore), '★ a source written onto an EXISTING summary never adds or changes its frontmatter', fmOf(sAfter));

  const { buildBatchPromptParts } = ingest.__testing;
  const pages = [{ path: 'summaries/s.md', summary: 'S' }, { path: 'concepts/a.md', summary: 'A' }, { path: 'concepts/b.md', summary: 'B' }];
  const T = 'Published: 14 May 2026\nSOURCE TEXT';
  const p1 = buildBatchPromptParts('2026-12-07', 's.md', T, pages.slice(0, 2), { entities: [], concepts: [] }, pages);
  const p2 = buildBatchPromptParts('2026-12-07', 's.md', T, pages.slice(2), { entities: [], concepts: [] }, pages);
  ok(p1.prefix === p2.prefix, 'the batch prefix is byte-identical across batches');
  ok(!/publication date|published:/i.test(p1.prefix.replace(T, '')), '★ the prompt carries no publication-date rule (prefix unchanged by F4)');
}

// ── §3 ──────────────────────────────────────────────────────────────────────
section('§3 the fill: preview, fix, undo');
const app = express();
app.use(express.json());
app.use('/api/published-dates', router);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const port = server.address().port;
const call = (method, url, body) => new Promise((resolve, reject) => {
  const data = body ? JSON.stringify(body) : null;
  const rq = http.request({ host: '127.0.0.1', port, method, path: url, headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} }, (res) => {
    let b = '';
    res.on('data', (c) => { b += c; });
    res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch { /* */ } resolve({ status: res.statusCode, body: j }); });
  });
  rq.on('error', reject);
  if (data) rq.write(data);
  rq.end();
});
try {
  const FM = (extra = '') => `---\ntype: summary\nsource: a.pdf\ndate: 2026-10-01\n${extra}tags: [type/summary]\ncreated: 2026-10-01\n---\n`;
  const files = {
    'summaries/alpha.md': FM() + '# Alpha\n\n## Key Facts\n- Published: April 23, 2026, by A. Writer.\n- 12 September 2026: something else happened\n',
    'summaries/beta.md': FM() + '# Beta\n\n## Key Takeaways\n- No stated date here.\n',
    'summaries/beta-key-facts.md': '---\ntype: summary\ntags: [type/summary]\ncreated: 2026-12-04\n---\n## Key Takeaways\n- Fact supplement to [[summaries/beta]]: figures.\n\n## Key Facts\n- Published November 2026; checked twice.\n',
    'summaries/gamma.md': FM() + '# Gamma\n\n- Published: 2026-04-02\n- Written on 9 June 2026\n',
    'summaries/delta.md': FM('published: 2025-01-01\n') + '# Delta\n\n- Published: 2026-03-03\n',
    'summaries/saved-chat.md': '---\ntype: summary\ntags: [type/summary]\ncreated: 2026-11-08\n---\n# A saved answer\n\n- Published: 2026-03-03 (one of your articles)\n',
    'summaries/crlf.md': FM().replace(/\n/g, '\r\n') + '# Crlf\r\n\r\n- Written on 2 March 2026\r\n',
    'summaries/nofm.md': '# No frontmatter\n\n- Published: 2026-01-05\n',
    'log.md': '# Log\n\n## [2026-11-08] compile | A saved answer\n- summaries/saved-chat.md\n',
  };
  const d = mkDomain('fill', files);
  mkDomain('shared-team', { 'summaries/m.md': FM() + '# M\n\n- Published: 2026-04-01\n' });

  const prev = await call('GET', '/api/published-dates/preview?domain=fill');
  ok(prev.status === 200 && prev.body.ok, 'preview answers', JSON.stringify(prev.body));
  const items = prev.body.items;
  const by = Object.fromEntries(items.map((i) => [i.path, i]));
  ok(by['summaries/alpha.md'] && by['summaries/alpha.md'].date === '2026-04-23'
    && by['summaries/alpha.md'].text === 'Published: April 23, 2026, by A. Writer.', '★ the preview names the page, the date and the exact text', JSON.stringify(by['summaries/alpha.md']));
  ok(by['summaries/beta.md'] && by['summaries/beta.md'].date === '2026-11' && by['summaries/beta.md'].from === 'summaries/beta-key-facts.md',
    '★ a supplement\'s stated date goes to its parent, quoting the supplement', JSON.stringify(by['summaries/beta.md']));
  ok(!by['summaries/beta-key-facts.md'], '…and the supplement itself is never dated');
  ok(!by['summaries/gamma.md'] && prev.body.skipped.some((s) => s.path === 'summaries/gamma.md' && s.reason === 'ambiguous'), '★ an ambiguous page is skipped and said', JSON.stringify(prev.body.skipped));
  ok(!by['summaries/delta.md'], 'a page that already records `published:` is left alone');
  ok(!by['summaries/saved-chat.md'], '★ a saved chat answer is not a source: never dated');
  ok(by['summaries/crlf.md'] && by['summaries/crlf.md'].date === '2026-03-02', 'a CRLF page is proposed');
  ok(!by['summaries/nofm.md'] && prev.body.skipped.some((s) => s.path === 'summaries/nofm.md' && s.reason === 'no-frontmatter'), 'a page with no frontmatter is skipped, said');
  ok(prev.body.fixable === items.length && items.length === 3, 'fixable counts the items', JSON.stringify(items.map((i) => i.path)));
  ok(await PF.countUndatedStated('fill') === 3, 'the Health count equals the preview\'s');

  const mir = await call('GET', '/api/published-dates/preview?domain=shared-team');
  ok(mir.status === 409 && mir.body.code === 'read-only', '★ a shared-* mirror is refused', JSON.stringify(mir.body));
  const mirTree = tree(path.join(DOMAINS, 'shared-team'));
  const mirFix = await call('POST', '/api/published-dates/fix', { domain: 'shared-team', basis: 'pd-' + '0'.repeat(40) });
  ok(mirFix.status === 409 && JSON.stringify(tree(path.join(DOMAINS, 'shared-team'))) === JSON.stringify(mirTree), '…its fix is refused and writes nothing');
  ok(await PF.countUndatedStated('shared-team') === 0, 'a mirror counts 0 on the Health tab');
  mkDomain('ro', { 'summaries/r.md': FM() + '# R\n\n- Published: 2026-04-01\n' }, '---\nreadonly: true\n---\n# RO\n');
  ok((await call('GET', '/api/published-dates/preview?domain=ro')).status === 409, 'a `readonly: true` domain is refused');

  const pre = tree(d.wiki);
  const preText = Object.fromEntries(Object.keys(files).map((k) => [k, d.read(k)]));
  const bad = await call('POST', '/api/published-dates/fix', { domain: 'fill', basis: 'pd-' + 'a'.repeat(40) });
  ok(bad.status === 409 && bad.body.code === 'basis-stale' && JSON.stringify(tree(d.wiki)) === JSON.stringify(pre), '★ a stale basis is 409 and writes nothing');
  ok((await call('POST', '/api/published-dates/fix', { domain: 'fill' })).status === 400, 'no basis: 400');

  const fix = await call('POST', '/api/published-dates/fix', { domain: 'fill', basis: prev.body.basis });
  ok(fix.status === 200 && fix.body.ok && fix.body.added === 3 && fix.body.undo && fix.body.undo.id, 'Fix writes the previewed items, with an undo record', JSON.stringify(fix.body));
  const postTree = tree(d.wiki);
  const changed = Object.keys(postTree).filter((k) => postTree[k] !== pre[k]).sort();
  ok(JSON.stringify(changed) === JSON.stringify(items.map((i) => i.path).sort()), '★ preview == what it writes: exactly the previewed pages changed', JSON.stringify(changed));
  for (const it of items) {
    const a = preText[it.path].split('\n');
    const b = d.read(it.path).split('\n');
    const extra = b.length - a.length;
    const lines = b.filter((l) => /^published: /.test(l.replace(/\r$/, '')));
    const without = b.filter((l) => !/^published: /.test(l.replace(/\r$/, ''))).join('\n');
    ok(extra === 1 && lines.length === 1 && lines[0].replace(/\r$/, '') === 'published: ' + it.date && without === preText[it.path],
      '★ ' + it.path + ': ONE frontmatter line added, every other byte identical', JSON.stringify({ extra, lines }));
  }
  ok(/\ndate: 2026-10-01\npublished: 2026-04-23\n/.test(d.read('summaries/alpha.md')), 'the line sits after `date:`');
  ok(/\r\npublished: 2026-03-02\r\n/.test(d.read('summaries/crlf.md')), 'a CRLF page keeps CRLF');

  // pageDate now reads `published:`, and a supplement inherits it.
  const pages = Object.keys(files).map((p) => ({ path: p, content: d.read(p) }));
  ok(JSON.stringify(REC.pageDate({ path: 'summaries/alpha.md', content: d.read('summaries/alpha.md') }, {})) === JSON.stringify({ date: '2026-04-23', kind: 'published' }),
    '★ pageDate then picks `published:`');
  ok(JSON.stringify(REC.pageDate({ path: 'summaries/beta.md', content: d.read('summaries/beta.md') }, {})) === JSON.stringify({ date: '2026-11', kind: 'published' }),
    '★ pageDate reads a month-precision `published:`');
  const rows = REC.datedSummaries(pages);
  const kf = rows.find((r) => r.path === 'summaries/beta-key-facts.md');
  ok(kf && kf.role === 'supplement' && kf.date === '2026-11' && kf.kind === 'published', 'the supplement inherits its parent\'s publication date', JSON.stringify(kf && { d: kf.date, k: kf.kind }));

  const again = await call('GET', '/api/published-dates/preview?domain=fill');
  ok(again.body.fixable === 0, 'after the fill nothing is proposed again (idempotent)');

  // Undo: every byte back.
  const u = await undo.undoHealthChange('fill', fix.body.undo.id);
  ok(u && u.status === 'undone', 'undo answers', JSON.stringify(u).slice(0, 200));
  ok(JSON.stringify(tree(d.wiki)) === JSON.stringify(pre), '★ undo restores every file byte-for-byte');

  // A page changed between plan and write: refused, nothing written.
  const plan = await PF.planPublishedDates('fill', { ignoreBusy: true });
  d.write('summaries/alpha.md', d.read('summaries/alpha.md') + '\n- an edit made meanwhile\n');
  const mid = tree(d.wiki);
  let threw = null;
  quiet();
  try { await PF.applyPublishedDates('fill', plan); } catch (e) { threw = e; } finally { loud(); }
  ok(threw && threw.code === 'changed' && JSON.stringify(tree(d.wiki)) === JSON.stringify(mid), '★ a page changed since the preview: the whole fill is put back, nothing written', threw && threw.message);

  ok(PF.insertPublishedLine('---\ntype: summary\npublished: 2020-01-01\n---\n# X\n', '2026-01-01') === null, 'insertPublishedLine refuses a page that already records it');
  ok(PF.insertPublishedLine('# X\n', '2026-01-01') === null, 'insertPublishedLine refuses a page with no frontmatter');

  // ── §4 the audit-2 fixes (N2, N3, N5, N6, N10) ────────────────────────────
  section('§4 containment, YAML shape, ambiguity, BOM/case, un-tick, money');
  const FM2 = (extra = '') => `---\ntype: summary\nsource: a.pdf\ndate: 2026-10-01\n${extra}tags: [type/summary]\n---\n`;

  // N2: a linked summaries/ folder — never read, never written.
  {
    const outside = path.join(TMP, 'outside');
    mkdirSync(outside, { recursive: true });
    const victim = FM2() + '# Victim\n\n- Published: 2026-03-03\n';
    writeFileSync(path.join(outside, 'victim.md'), victim, 'utf8');
    const l = mkDomain('linked', {});
    rmSync(path.join(l.wiki, 'summaries'), { recursive: true });
    symlinkSync(outside, path.join(l.wiki, 'summaries'));
    const pv = await call('GET', '/api/published-dates/preview?domain=linked');
    ok(pv.status === 200 && pv.body.items.length === 0 && pv.body.skipped.some((x) => x.path === 'summaries/victim.md' && x.reason === 'outside-wiki'),
      '★ N2: a page behind a linked summaries/ folder is never proposed; it is left out with its reason', JSON.stringify(pv.body));
    const fx = await call('POST', '/api/published-dates/fix', { domain: 'linked', basis: pv.body.basis });
    ok(fx.status === 200 && fx.body.added === 0 && readFileSync(path.join(outside, 'victim.md'), 'utf8') === victim,
      '★ N2: Fix writes nothing outside the knowledge folder', JSON.stringify(fx.body));

    // …and the write itself refuses a path that became a link after the preview.
    const sw = mkDomain('swap', { 'summaries/s.md': FM2() + '# S\n\n- Published: 2026-03-04\n' });
    const plan2 = await PF.planPublishedDates('swap', { ignoreBusy: true });
    const copy = path.join(TMP, 'outside2');
    cpSync(path.join(sw.wiki, 'summaries'), copy, { recursive: true });
    rmSync(path.join(sw.wiki, 'summaries'), { recursive: true });
    symlinkSync(copy, path.join(sw.wiki, 'summaries'));
    const before = readFileSync(path.join(copy, 's.md'), 'utf8');
    let t2 = null;
    quiet();
    try { await PF.applyPublishedDates('swap', plan2); } catch (e) { t2 = e; } finally { loud(); }
    ok(t2 && readFileSync(path.join(copy, 's.md'), 'utf8') === before, '★ N2: the write refuses a page whose folder became a link after the preview', t2 && t2.message);
  }

  // N3: the line goes after the WHOLE entry.
  {
    const ins = (fm, extra = '# X\n') => PF.insertPublishedLine('---\n' + fm + '---\n' + extra, '2026-02-02');
    const cases = [
      ['source:\n  - a.pdf\n  - b.pdf\ntype: summary\n', 'source:\n  - a.pdf\n  - b.pdf\npublished: 2026-02-02\ntype: summary\n', 'a multi-line indented list'],
      ['source:\n- a.pdf\n- b.pdf\ntype: summary\n', 'source:\n- a.pdf\n- b.pdf\npublished: 2026-02-02\ntype: summary\n', 'an unindented list'],
      ['type: summary\ndate: >\n  2026-10-01\n', 'type: summary\ndate: >\n  2026-10-01\npublished: 2026-02-02\n', 'a block scalar at the end'],
      ['date: |\n  2026-10-01\n\n  more\nsource: a.pdf\n', 'date: |\n  2026-10-01\n\n  more\npublished: 2026-02-02\nsource: a.pdf\n', 'a block scalar with a blank line'],
      ['date: "2026-10-01\n  (draft)"\ntags: [a]\n', 'date: "2026-10-01\n  (draft)"\npublished: 2026-02-02\ntags: [a]\n', 'a multi-line quoted value'],
      ['source: a.pdf\n# a comment\ntype: x\n', 'source: a.pdf\npublished: 2026-02-02\n# a comment\ntype: x\n', 'a one-line value (unchanged shape)'],
    ];
    for (const [fm, want, name] of cases) {
      const out = ins(fm);
      ok(out === '---\n' + want + '---\n# X\n', '★ N3: ' + name, JSON.stringify(out));
      if (out) ok(out.replace('published: 2026-02-02\n', '') === '---\n' + fm + '---\n# X\n', 'N3: ' + name + ': every other byte unchanged');
    }
  }

  // N5: a line about another work or edition is ambiguous, not a date.
  {
    for (const [t, name] of [
      ['- Originally published March 1962; this review is from 2026.', 'originally published … review'],
      ['- First published 12 May 1998; this reprint 2026-03-01', 'first published, reprint'],
      ['- Published: 2026-03-01 (second edition)', 'an edition'],
      ['- Published: 12 May 2026, a translation of the 2019 text', 'another year'],
    ]) {
      const r = sum('# X\n' + t + '\n');
      ok(r && r.ambiguous === true, '★ N5: ' + name + ' is skipped as ambiguous', JSON.stringify(r));
    }
    ok(dateOf(sum('# X\n- Published: April 23, 2026, by A. Writer; Article 2.\n')) === '2026-04-23', 'N5: a plain labelled line still dates');
  }

  // N6: a BOM or another case never reads as "no front matter".
  {
    mkDomain('bomcase', {
      'summaries/bom.md': '﻿' + FM2() + '# Bom\n\n- Published: 2026-03-05\n',
      'summaries/capkey.md': FM2('Published: 2025-01-01\n') + '# Cap\n\n- Published: 2026-03-06\n',
    });
    const pv = await call('GET', '/api/published-dates/preview?domain=bomcase');
    ok(pv.body.items.length === 1 && pv.body.items[0].path === 'summaries/bom.md' && !pv.body.skipped.some((x) => x.reason === 'no-frontmatter'),
      '★ N6: a BOM page is proposed; a `Published:` key (any case) means already dated, not "no front matter"', JSON.stringify(pv.body));
    const out = PF.insertPublishedLine('﻿' + FM2() + '# Bom\n', '2026-03-05');
    ok(out && out.startsWith('﻿---\n') && out.replace('published: 2026-03-05\n', '') === '﻿' + FM2() + '# Bom\n', 'N6: the BOM is kept, one line added');
    ok(PF.insertPublishedLine(FM2('PUBLISHED: 2020-01-01\n') + '# X\n', '2026-01-01') === null, 'N6: any-case key refused by insertPublishedLine');
  }

  // N5 (drawer): un-ticked rows are not written; the write is previewed minus those.
  {
    const un = mkDomain('untick', {
      'summaries/u1.md': FM2() + '# U1\n\n- Published: 2026-03-07\n',
      'summaries/u2.md': FM2() + '# U2\n\n- Published: 2026-03-08\n',
      'summaries/u3.md': FM2() + '# U3\n\n- Published: 2026-03-09\n',
    });
    const pv = await call('GET', '/api/published-dates/preview?domain=untick');
    const t0 = tree(un.wiki);
    const bad = await call('POST', '/api/published-dates/fix', { domain: 'untick', basis: pv.body.basis, skip: ['summaries/nope.md'] });
    ok(bad.status === 409 && JSON.stringify(tree(un.wiki)) === JSON.stringify(t0), 'un-tick: a skipped page that is not in the previewed list is refused, nothing written', JSON.stringify(bad.body));
    ok((await call('POST', '/api/published-dates/fix', { domain: 'untick', basis: pv.body.basis, skip: 'u1' })).status === 400, 'un-tick: a malformed skip is 400');
    const fx = await call('POST', '/api/published-dates/fix', { domain: 'untick', basis: pv.body.basis, skip: ['summaries/u2.md'] });
    const t1 = tree(un.wiki);
    const ch = Object.keys(t1).filter((k) => t1[k] !== t0[k]).sort();
    ok(fx.status === 200 && fx.body.added === 2 && JSON.stringify(ch) === JSON.stringify(['summaries/u1.md', 'summaries/u3.md']),
      '★ un-tick: the write is the previewed list minus the left-out page', JSON.stringify({ b: fx.body, ch }));
    ok(!/published:/.test(un.read('summaries/u2.md')), 'un-tick: the left-out page is byte-identical');
    const html = (await import(pathToFileURL(path.join(REPO, 'src/public/next/views/domain/published-dates.js')).href));
    const model = html.publishedPreviewModel(pv.body);
    const flow = html.createPublishedFlow({ domain: 'untick', onChange: () => {}, fetchImpl: async () => ({ ok: true, json: async () => pv.body }) });
    await flow.act('preview');
    flow.toggle('summaries/u2.md');
    const sec = html.publishedSectionHtml(flow.state);
    ok(/Add 2 dates/.test(sec) && /Left out by you · 1/.test(sec) && /Put back/.test(sec) && /Leave out/.test(sec), '★ un-tick: the drawer says Add 2 dates, lists the left-out row with Put back', model && sec.slice(0, 200));
    flow.toggle('summaries/u2.md');
    ok(/Add 3 dates/.test(html.publishedSectionHtml(flow.state)), 'un-tick: Put back restores the count');
  }

  // N10: one price, said once.
  {
    const BT = await import(pathToFileURL(path.join(REPO, 'src/public/next/shared/button.js')).href);
    ok(BT.costText({ low: 0.011, high: 0.014, exact: true }) === '≈ $0.01', '★ N10: equal ends collapse (exact)', BT.costText({ low: 0.011, high: 0.014, exact: true }));
    ok(BT.costText({ low: 0.00091, high: 0.00094 }) === '≈ $0.0009', 'N10: equal ends collapse (typical)', BT.costText({ low: 0.00091, high: 0.00094 }));
    ok(BT.costText({ low: 0.0012, high: 0.0087 }) === '≈ $0.001–$0.009', 'N10: a real range stays a range');
  }
} finally {
  server.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
