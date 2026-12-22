#!/usr/bin/env node
/**
 * test-source-texts.js — v4.22.0, the kept text of a source (src/brain/source-text.js).
 * Offline, isolated, scripted model, real git for one merge.
 *
 *   §1 an added file keeps its WHOLE text; added again, one file; changed, the new one alone
 *   §2 an agent's source_text is kept the same way; a dry run keeps nothing
 *   §3 nothing else sees it: Health, lists, counts, the phone index, Shared Brain
 *   §4 a deleted summary, a deleted, restored and renamed domain, a linked folder
 *   §5 two computers, the app's own Get updates and Back up: one text, and the same one on both
 *   §6 sources added before: preview, the press, leave out, undo, stale, not here
 *   §7 the drawer and the row say the number, the size and where it goes before the press
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, symlinkSync, cpSync, utimesSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { tinyPdf, t } from './test-helpers/tiny-pdf.mjs';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0;
const ok = (c, label, d) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${d === undefined ? '' : `\n      ${JSON.stringify(d)}`}`); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, { got: a, want: b });
const section = (s) => console.log(`\n${s}`);

const ROOT = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-kept-')));
const DOMAINS = path.join(ROOT, 'domains'); mkdirSync(path.join(ROOT, 'ud'), { recursive: true }); mkdirSync(DOMAINS);
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(ROOT, 'ud'), CURATOR_TEST_DOMAINS_DIR: DOMAINS, CURATOR_TEST_INSTANCE_DIR: path.join(ROOT, 'inst'), CURATOR_NO_OPEN: '1', GEMINI_API_KEY: 'placeholder-not-a-real-key' });
for (const k of ['LLM_MODEL', 'LLM_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY']) delete process.env[k];
const { __setDomainsDirOverride } = await import('../src/brain/config.js'); __setDomainsDirOverride(DOMAINS);
const { ingestFile } = await import('../src/brain/ingest.js');
const files = await import('../src/brain/files.js');
const kept = await import('../src/brain/source-text.js');
const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
const { undoHealthChange, listHealthChanges } = await import('../src/brain/health-undo.js');

let n = 0;
function world(name = `d${++n}`) {
  for (const f of ['raw', 'conversations', 'wiki/entities', 'wiki/concepts', 'wiki/summaries']) mkdirSync(path.join(DOMAINS, name, f), { recursive: true });
  writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), `# Domain: ${name}\n`); writeFileSync(path.join(DOMAINS, name, 'wiki/index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n'); writeFileSync(path.join(DOMAINS, name, 'wiki/log.md'), '# Log\n');
  return name;
}
const at = (d, ...p) => path.join(DOMAINS, d, ...p);
const texts = (d) => { try { return readdirSync(at(d, 'sources')).sort(); } catch { return []; } };
const quiet = async (fn) => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.error = e; console.warn = w; } };
const add = (d, name, bytes, overwrite = false) => { const dir = path.join(ROOT, 'src', String(++n)); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, name), bytes);
  const slug = name.replace(/\.[^.]+$/, '').toLowerCase();
  return quiet(() => ingestFile(d, path.join(dir, name), name, overwrite, null, { buildModel: 'fake-1', llm: async (s, p, m, f, o, opts) => { opts?.onUsage?.({ inputTokens: 1, outputTokens: 1, provider: 'gemini', model: 'fake-1' });
    return JSON.stringify({ title: 'T', pages: /EXACTLY these wiki pages/.test(p) || !/Create.*outline|outline/i.test(p.slice(0, 4000)) ? [{ path: `summaries/${slug}.md`, content: `# T\n\nSource: ${name}\n\n## Key Takeaways\n- one\n` }] : [{ path: `summaries/${slug}.md`, summary: 's' }] }); } })); };
const stampOf = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const LONG = `${'The harbour office counts boats every single day of the year. '.repeat(1600)}\nThe last line says CANARY-77,413 crates.\n`;

section('§1 A file that is added');
const D = world();
{
  await add(D, 'harbour.md', LONG);
  const [k] = await kept.listKeptTexts(D);
  ok(k && k.summaryPath === 'summaries/harbour.md' && /^harbour\.[0-9a-f]{8}\.txt$/.test(k.name) && k.truncated === false, 'its text is kept under its summary’s name', k);
  ok(LONG.length > 80_000 && await kept.readKeptText(D, k.name) === LONG, `all ${LONG.length} characters, past the 80,000 the AI reads`);
  await add(D, 'harbour.md', LONG, true);
  eq(texts(D).length, 1, 'added again unchanged: still one file');
  rmSync(at(D, 'sources'), { recursive: true }); const again = await add(D, 'harbour.md', LONG, true);
  ok(again.nothingToChange && texts(D).length === 1, 'a press that makes no AI call still keeps the text');
  const SECOND = LONG.replace('77,413', '88,524'); await add(D, 'harbour.md', SECOND, true);
  eq(texts(D).length, 1, 'a changed file: its text takes the place of the old one');
  ok((await kept.readKeptText(D, texts(D)[0])).includes('CANARY-88,524'), 'with the new figure');
  await add(D, 'harbour.md', LONG, true); ok((await kept.readKeptText(D, texts(D)[0])).includes('CANARY-77,413') && texts(D).length === 1, 'the old file added again: the last press counts');
  await add(D, 'harbour.md', SECOND, true);
  await add(D, 'prices.pdf', tinyPdf([Array.from({ length: 14 }, (_, i) => t(50, 700 - i * 15, 10, `Harbour team number ${i}`) + t(250, 700 - i * 15, 10, `${12 + i}`) + t(300, 700 - i * 15, 10, '500')).join('')]));
  const pdf = (await kept.listKeptTexts(D)).find((x) => x.summaryPath === 'summaries/prices.md');
  ok((await kept.readKeptText(D, pdf.name)).includes('Harbour team number 3 | 15 | 500'), 'a PDF: the corrected reader’s text, cells apart');
  for (const bad of ['../CLAUDE.md', '../../x.12345678.txt', 'harbour.txt', '', null, 'a/b.12345678.txt']) eq(await kept.readKeptText(D, bad), null, `${JSON.stringify(bad)} reads nothing`);
}

section('§2 An agent’s source_text');
const storage = { getDomainsDir: () => DOMAINS, appendToWriteAudit: async () => {}, listDomains: async () => readdirSync(DOMAINS) };
{
  const d = world(); const args = { domain: d, title: 'Notes', summary_content: '# Notes\n\n## Key Takeaways\n- one\n', source_text: 'The crate weighs 41.7 kg.\n' };
  await quiet(() => compileToWikiHandler({ ...args, dry_run: true }, storage)); eq(texts(d), [], 'a dry run keeps nothing');
  const r = await quiet(() => compileToWikiHandler(args, storage)); const [k] = await kept.listKeptTexts(d);
  ok(k.summaryPath === r.summary_path && await kept.readKeptText(d, k.name) === args.source_text, 'a save keeps it word for word beside its summary');
  await quiet(() => compileToWikiHandler({ ...args, title: 'Other', source_text: undefined }, storage)); eq(texts(d).length, 1, 'without the field nothing is kept');
}

section('§3 Nothing else sees it');
{
  const { scanWiki } = await import('../src/brain/health.js'); const { buildCloudIndex } = await import('../src/brain/cloud-index.js');
  const { listDomainFiles } = await import('../src/brain/domain-files.js'); const { isCredentialPath } = await import('../src/brain/sync-safety.js');
  const without = world(); cpSync(at(D), at(without), { recursive: true }); rmSync(at(without, 'sources'), { recursive: true });
  const shape = (o) => JSON.stringify(o).replaceAll(without, 'X').replaceAll(D, 'X').replace(/"(scannedAt|changedAt|lastActivity|mtime)[^,}]*[,}]/g, '');
  eq(shape((await scanWiki(D)).counts), shape((await scanWiki(without)).counts), 'Health counts the same with and without it');
  eq((await files.readWikiPages(D)).length, (await files.readWikiPages(without)).length, 'so does the page list');
  eq(shape(await files.getDomainStats(D)), shape(await files.getDomainStats(without)), 'and the domain’s figures');
  ok(!JSON.stringify(await listDomainFiles(D)).includes('sources'), 'the Files tab does not list it');
  const idx = await quiet(() => buildCloudIndex({ domains: [D] })); ok(idx.files.size > 0 && ![...idx.files.values()].some((v) => String(v).includes('CANARY')), 'the phone index does not hold it');
  const shared = ['sharedbrain.js', 'sharedbrain-delta.js', 'sharedbrain-team.js', 'team-record.js'].filter((f) => existsSync(new URL(`../src/brain/${f}`, import.meta.url)) && /source-text|keptText|SOURCES_DIR/i.test(readFileSync(new URL(`../src/brain/${f}`, import.meta.url), 'utf8')));
  eq(shared, [], 'Shared Brain and Team projects never read it');
  ok(!texts(D).some((x) => isCredentialPath(`${D}/sources/${x}`)) && !isCredentialPath('d/sources/credentials.12345678.txt'), 'Backup takes it like a page: no name of it reads as a key file');
}

section('§4 Deleted, restored, renamed');
{
  const d = world(); await add(d, 'boats.md', LONG); const before = texts(d);
  rmSync(at(d, 'wiki/summaries/boats.md')); eq(await kept.listKeptTexts(d), [], 'a deleted summary: its text is not read any more'); eq(texts(d), before, 'and is not deleted by itself');
  eq(await kept.countKeepable(d), { keep: 0, remove: 1 }, 'Wiki health offers to remove it');
  await add(d, 'boats.md', LONG, true); eq((await kept.listKeptTexts(d)).length, 1, 'added again: it is read again, still one file'); eq(texts(d), before, 'the same file');
  await quiet(() => files.renameDomain(d, `${d}-new`, 'New')); eq((await kept.listKeptTexts(`${d}-new`)).length, 1, 'a renamed domain takes it along');
  await quiet(() => files.deleteDomain(`${d}-new`, { confirm: `${d}-new` })); ok(!existsSync(at(`${d}-new`)), 'a deleted domain takes it away');
  const { listTrash, restoreFromTrash } = await import('../src/brain/trash-items.js');
  const all = await listTrash(); const hit = (Array.isArray(all) ? all : all.items || all.entries || []).find((x) => JSON.stringify(x).includes(`${d}-new`));
  const back = await quiet(() => restoreFromTrash(hit.kind, hit.id)); eq(readdirSync(at(`${d}-new`, 'sources')).sort(), before, 'and Trash brings it back', back);
  const l = world(); const out = path.join(ROOT, 'outside'); mkdirSync(out); symlinkSync(out, at(l, 'sources'));
  const r = await add(l, 'boats.md', LONG); ok(readdirSync(out).length === 0 && r.warnings.some((w) => /full text of "boats\.md" was not kept/.test(w)) && existsSync(at(l, 'wiki/summaries/boats.md')), 'a linked folder is never written through: said, and the pages stand');
}

section('§5 Two computers');
{
  const sync = await import('../src/brain/sync.js');
  const { getRawSourceHandler } = await import('../mcp/tools/raw-source.js');
  const { exactLines } = await import('../src/brain/detail-lookup.js');
  const remote = path.join(ROOT, 'remote.git'); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const computer = (name) => { const dir = path.join(ROOT, `pc-${name}`); const c = { domains: path.join(dir, 'folder'), use() { __setDomainsDirOverride(c.domains); sync.__setSyncTestOverrides({ gitDir: path.join(dir, 'git'), configFile: path.join(dir, 'config.json') }); } }; mkdirSync(c.domains, { recursive: true }); return c; };
  const on = async (c, fn) => { c.use(); return quiet(fn); };
  const names = (c) => readdirSync(path.join(c.domains, 'd', 'sources')).sort();
  const answer = (c) => on(c, async () => ({ raw: await getRawSourceHandler({ domain: 'd', slug: 'boats' }, storageOf(c)), look: (await exactLines('d', 'CANARY-77,413 or CANARY-99,001 or CANARY-55,002 crates', [])).lines.map((l) => l.line).join(' '), list: await kept.listKeptTexts('d') }));
  const storageOf = (c) => ({ getDomainsDir: () => c.domains, listDomains: async () => ['d'] });
  const V = (x) => LONG.replace('77,413', x).slice(-9000);
  const A = computer('a'); const B = computer('b');
  A.use(); cpSync(at(world()), path.join(A.domains, 'd'), { recursive: true });
  await on(A, async () => { await add('d', 'boats.md', V('77,413')); await sync.setup(`file://${remote}`, 't', 'push'); });
  await on(B, async () => { await sync.setup(`file://${remote}`, 't', 'pull'); });
  await on(B, () => add('d', 'boats.md', V('77,413'), true)); eq(names(B), names(A), 'the same source gives the same file on both');
  await on(B, async () => { await add('d', 'boats.md', V('99,001'), true); await sync.push(); }); await on(A, () => sync.pull());
  eq([names(A), names(A).length], [names(B), 1], 'changed on one computer: after Get updates the other has the new text only');
  const a1 = await answer(A);
  ok(existsSync(path.join(A.domains, 'd/raw/boats.md')) && readFileSync(path.join(A.domains, 'd/raw/boats.md'), 'utf8').includes('77,413'), 'CONTROL: the old original still lies in raw/ there');
  ok(a1.raw.text.includes('CANARY-99,001') && !a1.raw.text.includes('77,413') && /older version/.test(a1.raw.message), 'get_raw_source gives the new text, never the old file', a1.raw.message);
  ok(a1.look.includes('99,001') && !a1.look.includes('77,413'), 'and so does the look-up', a1.look);

  // Both replace the same text: git sees one file renamed two ways, and stops.
  for (const first of [A, B]) {
    const second = first === A ? B : A; const [older, newer] = first === A ? ['55,002', '66,003'] : ['11,004', '22,005'];
    for (const loser of [first, second]) {
      const winner = loser === first ? second : first; const tag = loser === first ? '1' : '2';
      await on(loser, () => add('d', 'boats.md', V(`${older}${tag}`), true)); await new Promise((r) => setTimeout(r, 15)); await on(winner, () => add('d', 'boats.md', V(`${newer}${tag}`), true));
      await on(first, () => sync.sync()); const met = await on(second, () => sync.sync()); await on(first, () => sync.sync());
      const label = `${first === A ? 'A' : 'B'} backs up first, ${loser === first ? 'and replaced it first' : 'and replaced it last'}`;
      eq([names(A).length, names(A)], [1, names(B)], `${label}: one and the same text on both`);
      ok(/^Both computers added a new version of the source “boats”: the full text of the one added last is kept\. The other stays in your backup’s history on GitHub\./.test(met.pullResult.settled || '') && !/renamed on both/.test(met.pullResult.settled), '  the press that met both says so', met.pullResult.settled);
      const lost = execFileSync('git', ['--git-dir', remote, 'log', '-p', '--all', '-S', `CANARY-${older}${tag}`, '--format=%h', '--', 'd/sources']).toString(); ok(lost.includes(`CANARY-${older}${tag}`), '  and the other text is in GitHub’s history');
      for (const c of [A, B]) { const x = await answer(c); ok(x.raw.text.includes(`CANARY-${newer}${tag}`) && !JSON.stringify(x.raw).includes(`${older}${tag}`) && createHash('sha256').update(await on(c, () => kept.readKeptText('d', x.list[0].name))).digest('hex').startsWith(x.list[0].stamp), `  ${c === A ? 'A' : 'B'} reads the one added last, word for word`, x.raw.message); }
    }
  }
  const manifest = path.join(A.domains, 'd/wiki/.raw-manifest.jsonl'); const lines = readFileSync(manifest, 'utf8');
  writeFileSync(path.join(A.domains, 'd/sources', `boats.${stampOf('CANARY-55,002 crates')}.txt`), 'CANARY-55,002 crates'); writeFileSync(manifest, lines.split('\n').filter((l) => !l.includes('keptText')).join('\n'));
  const z = await answer(A); eq(await on(A, () => kept.dropReplacedTexts('d')), [], 'where nothing says which is newer, Backup removes neither'); ok(z.list.length === 0 && z.look === '' && names(A).length === 2, 'where nothing says which is newer, neither is given as the original and neither is removed', z);
  writeFileSync(manifest, lines); await on(A, () => add('d', 'boats.md', V('77,413'), true)); eq(names(A).length, 1, 'the next press leaves one file');
  ok(lines.includes('keptText'), 'the order travels with the records');

  // F2 finding 2: a brain built elsewhere has a `sources` folder of its own. A date is eight hex digits.
  const F = 'd/sources/meeting.20261217.txt'; const kin = (c) => names(c).filter((x) => x.startsWith('meeting.')); const read = (c, x) => readFileSync(path.join(c.domains, 'd/sources', x), 'utf8');
  for (const [first, second, who] of [[A, B, 'A'], [B, A, 'B']]) {
    await on(first, () => sync.sync()); await on(second, () => sync.sync());
    writeFileSync(path.join(first.domains, F), `decided 100 EUR (${who})\n`); await on(first, () => sync.sync()); await on(second, () => sync.sync());
    writeFileSync(path.join(first.domains, F), `ALPHA decided 500 EUR (${who})\n`); writeFileSync(path.join(second.domains, F), `BRAVO decided 900 EUR (${who})\n`);
    await on(first, () => sync.sync()); const r = await on(second, () => sync.sync()); await on(first, () => sync.sync());
    for (const c of [first, second]) { const all = kin(c).map((x) => read(c, x)); ok(['ALPHA decided 500', 'BRAVO decided 900'].every((t) => all.some((x) => x.includes(`${t} EUR (${who})`))), `★ ${who} backs up first: ${c === A ? 'A' : 'B'} has both texts of the person’s own file`, kin(c)); }
    ok(/meeting\.20261217\.txt” was changed on both computers/.test(r.pullResult.settled || ''), '  and the backup says so', r.pullResult.settled);
  }
  // The person gives it another date on each computer: git stops at that, both names stay, and it is said.
  const plan = 'The plan for the week.\n'.repeat(9); writeFileSync(path.join(A.domains, 'd/sources/plan.20261217.txt'), plan); await on(A, () => sync.sync()); await on(B, () => sync.sync());
  for (const [c, day] of [[A, '18'], [B, '19']]) { rmSync(path.join(c.domains, 'd/sources/plan.20261217.txt')); writeFileSync(path.join(c.domains, `d/sources/plan.202612${day}.txt`), plan); }
  await on(A, () => sync.sync()); const twice = await on(B, () => sync.sync()); await on(A, () => sync.sync());
  for (const c of [A, B]) eq(names(c).filter((x) => x.startsWith('plan.')), ['plan.20261218.txt', 'plan.20261219.txt'], `${c === A ? 'A' : 'B'} has both names`);
  ok(/“plan\.20261217\.txt” was renamed on both computers/.test(twice.pullResult.settled || ''), 'and the backup says so', twice.pullResult.settled);
  eq(await on(A, () => kept.countKeepable('d')), { keep: 0, remove: 0 }, '★ Wiki health does not offer to remove it');
  // A source whose summary has the same name: its own text comes and goes beside the person's file.
  const own = read(A, 'meeting.20261217.txt'); const M = (people) => `At the meeting there were ${people} people, and nobody left early.\n`.repeat(6);
  await on(A, () => add('d', 'meeting.md', M(41))); await on(A, () => add('d', 'meeting.md', M(42), true));
  ok(kin(A).includes('meeting.20261217.txt') && read(A, 'meeting.20261217.txt') === own, '★ a source of that name, added and changed, does not remove it', kin(A));
  eq((await on(A, () => kept.listKeptTexts('d'))).filter((k) => k.summaryPath === 'summaries/meeting.md').map((k) => k.stamp), [stampOf(M(42))], 'and it is never read as that source’s original');
  // Windows, a repository from before v4.1.2: git writes other line endings than the name was made from.
  writeFileSync(path.join(A.domains, 'd/sources', kin(A).find((x) => x.includes(stampOf(M(42))))), M(42).replace(/\n/g, '\r\n'));
  eq((await on(A, () => kept.listKeptTexts('d'))).filter((k) => k.summaryPath === 'summaries/meeting.md').length, 1, 'other line endings: still the kept text');

  __setDomainsDirOverride(DOMAINS); sync.__setSyncTestOverrides({});
}

section('§6 Sources that were added before');
const express = (await import('express')).default; const app = express(); app.use(express.json());
app.use('/api/source-texts', (await import('../src/routes/source-texts.js')).default);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const call = (method, url, body) => new Promise((resolve, reject) => { const data = body ? JSON.stringify(body) : null;
  const rq = http.request({ host: '127.0.0.1', port: server.address().port, method, path: url, headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} }, (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(b) })); });
  rq.on('error', reject); if (data) rq.write(data); rq.end(); });
{
  const d = world(); const sum = (s, src) => writeFileSync(at(d, 'wiki/summaries', `${s}.md`), `---\ntype: summary\n${src ? `source: ${src}\n` : ''}tags: [type/summary]\n---\n# ${s}\n`);
  sum('one', 'one.md'); writeFileSync(at(d, 'raw/one.md'), 'Text one holds 11,111.\n'); sum('two', 'two.txt'); writeFileSync(at(d, 'raw/two.txt'), 'Text two holds 22,222.\n');
  sum('away', 'away.pdf'); sum('chat', ''); sum('web', 'https://example.com/a'); sum('scan', 'scan.pdf'); writeFileSync(at(d, 'raw/scan.pdf'), tinyPdf([null]));
  mkdirSync(at(d, 'sources')); writeFileSync(at(d, 'sources/lost.88f6811a.txt'), 'orphan');
  eq(await kept.countKeepable(d), { keep: 3, remove: 1 }, 'the row counts originals that are here, and a text without a summary');
  const pre = await call('GET', `/api/source-texts/preview?domain=${d}`);
  eq(pre.body.items, [{ path: 'summaries/one.md', source: 'one.md', bytes: 23 }, { path: 'summaries/two.md', source: 'two.txt', bytes: 23 }], 'the preview names each source and its size');
  eq([pre.body.bytes, pre.body.gone.length], [46, 1], 'and the whole'); eq(pre.body.skipped.map((s) => [s.source, s.reason]).sort(), [['away.pdf', 'not-on-this-computer'], ['scan.pdf', 'no-text']], 'an original that is elsewhere, or a scan, is named with its reason');
  ok(!JSON.stringify(pre.body).includes(ROOT), 'no path of this computer in the answer'); eq(texts(d), ['lost.88f6811a.txt'], 'nothing was written');
  eq((await kept.countKeepable(d)).keep, 2, 'the row does not offer the scan again');
  eq((await call('POST', '/api/source-texts/keep', { domain: d, basis: 'kt-' + '0'.repeat(40) })).body.code, 'basis-stale', 'another basis is refused');
  eq((await call('POST', '/api/source-texts/keep', { domain: d })).status, 400, 'and none at all');
  const one = await quiet(() => call('POST', '/api/source-texts/keep', { domain: d, basis: pre.body.basis, skip: ['summaries/two.md', 'lost.88f6811a.txt'] }));
  eq([one.body.kept, one.body.removed], [1, 0], 'what the person left out is left out');
  const p2 = await call('GET', `/api/source-texts/preview?domain=${d}`); const all = await quiet(() => call('POST', '/api/source-texts/keep', { domain: d, basis: p2.body.basis }));
  eq([all.body.kept, all.body.removed, texts(d).length], [1, 1, 2], 'the rest: one kept, one removed');
  ok(/Kept the full text of 1 source, removed 1 text/.test((await listHealthChanges(d))[0].title), 'Recent changes names it', await listHealthChanges(d));
  await quiet(() => undoHealthChange(d, all.body.undo.id)); ok(texts(d).includes('lost.88f6811a.txt') && texts(d).length === 2 && readFileSync(at(d, 'sources/lost.88f6811a.txt'), 'utf8') === 'orphan', 'and undoes it: the removed text is back, the added one gone', texts(d));
  const p3 = await call('GET', `/api/source-texts/preview?domain=${d}`); writeFileSync(at(d, 'raw/two.txt'), 'Text two now holds 33,333.\n');
  const stale = await quiet(() => call('POST', '/api/source-texts/keep', { domain: d, basis: p3.body.basis })); ok(stale.status === 409 && !texts(d).some((x) => x.startsWith('two')), 'an original that changed since the preview: nothing is written');
  world('shared-circle'); eq((await call('GET', '/api/source-texts/preview?domain=shared-circle')).body.code, 'read-only', 'a Shared Brain’s copy is refused'); eq(await kept.countKeepable('shared-circle'), null, 'and has no row');
  eq((await call('GET', '/api/source-texts/preview?domain=nope')).status, 404, 'an unknown domain is 404');
}
server.close();

section('§7 What the person reads before the press');
{
  const ui = await import('../src/public/next/views/domain/source-texts.js'); const { sourceTextsRow } = await import('../src/public/next/views/domain/health-page.js');
  const m = ui.sourceTextsModel({ ok: true, items: [{ path: 'summaries/a.md', source: '<b>a.pdf', bytes: 3 * 1024 * 1024 }, { path: 'summaries/b.md', source: 'b.md', bytes: 1024 * 1024 }], skipped: [{ path: 'summaries/c.md', source: 'c.pdf', reason: 'not-on-this-computer' }], gone: [], basis: 'kt-' + 'a'.repeat(40) });
  const html = ui.sourceTextsSectionHtml({ phase: 'preview', preview: m, skip: new Set() });
  ok(/2 sources · 4(\.0)? MB · goes to your GitHub with Backup/.test(html), 'the number, the size and where it goes', html.slice(0, 500));
  ok(html.indexOf('goes to your GitHub') < html.indexOf('data-st-act="keep"'), 'before the press'); ok(html.includes('Keep the full text of 2 sources') && html.includes('the computer that added it can keep the text'), 'the press says what it does; a source kept elsewhere says who can');
  ok(!html.includes('<b>a.pdf'), 'names are escaped'); ok(/1 source · 1(\.0)? MB/.test(ui.sourceTextsSectionHtml({ phase: 'preview', preview: m, skip: new Set(['summaries/a.md']) })), 'leaving one out changes both figures');
  ok(/data-never-pro/.test(ui.sourceTextsSectionHtml({ phase: 'done', outcome: ui.outcomeWords({ ok: true, kept: 2, removed: 0 }) })), 'the outcome is never Pro-only');
  ok(sourceTextsRow({ keep: 134, remove: 0 }).includes('134 sources have no full text kept') && sourceTextsRow(null) === '' && sourceTextsRow({ keep: 0, remove: 0 }) === '' && /undo in Recent changes/.test(sourceTextsRow({ keep: 0, remove: 0 }, { kept: 3, removed: 0 })), 'the row: an offer, nothing, or the outcome');
  const view = readFileSync(new URL('../src/public/next/views/ingest.js', import.meta.url), 'utf8'); ok(/The full text is kept beside the pages and goes to your GitHub with Backup\./.test(view), 'the Add screen says it for every new source');
}
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
