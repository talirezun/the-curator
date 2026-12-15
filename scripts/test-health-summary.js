#!/usr/bin/env node
/**
 * test-health-summary.js — OFFLINE suite for the persisted last Wiki health
 * scan per domain (v3.77, src/brain/health-summary.js).
 *
 * THE DEFECT: scan results lived only in the Domains view's session state, so
 * after a restart every unopened domain showed "Health not checked yet".
 *
 *   §1 the store — record, read, count parity with the view, a newer scan is
 *      never overwritten by an older one, forget on delete, move on rename,
 *      the file lives in the user-data dir and NOT under domains/
 *   §2 stale — a log.md change after the scan serves `stale: true`
 *   §3 RESTART — a separate child process (a fresh module graph, nothing in
 *      memory) reads the entry a scan in this process recorded
 *   §4 the routes over real HTTP — GET /api/health/:d records, GET
 *      /api/domains/stats and /:d/stats serve `health`
 *   §5 the view — domainHealthBadgeHtml's stale wording and
 *      seedHealthSummaries' precedence, lifted from the real source
 *
 * Isolated via CURATOR_TEST_USER_DATA_DIR + CURATOR_TEST_DOMAINS_DIR, set
 * before any app module is imported.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, appendFileSync, readdirSync, rmSync } from 'node:fs';
const rmSyncSafe = (f) => rmSync(f, { force: true });
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const USER_DIR = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-hsum-user-')));
const DOMAINS_DIR = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-hsum-domains-')));
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DIR;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS_DIR;
delete process.env.DOMAINS_PATH;

const { __setDomainsDirOverride } = await import(pathToFileURL(path.join(REPO, 'src/brain/config.js')).href);
__setDomainsDirOverride(DOMAINS_DIR);
const hs = await import(pathToFileURL(path.join(REPO, 'src/brain/health-summary.js')).href);
const { getHealthSummaryPath } = await import(pathToFileURL(path.join(REPO, 'src/brain/paths.js')).href);
const { scanWiki } = await import(pathToFileURL(path.join(REPO, 'src/brain/health.js')).href);
const { formatAge } = await import(pathToFileURL(path.join(REPO, 'src/public/next/shared/age.js')).href);

let passed = 0, failed = 0;
function ok(cond, label, detail = '') {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail ? `\n      ${detail}` : ''}`); }
}
function section(t) { console.log(`\n── ${t}`); }

function makeDomain(slug, pages) {
  const w = path.join(DOMAINS_DIR, slug, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(w, f), { recursive: true });
  writeFileSync(path.join(DOMAINS_DIR, slug, 'CLAUDE.md'), `# ${slug}\n`);
  writeFileSync(path.join(w, 'index.md'), '# Index\n');
  writeFileSync(path.join(w, 'log.md'), '# Log\n\n## [2026-09-20] ingest | first\n');
  for (const [rel, body] of Object.entries(pages)) writeFileSync(path.join(w, rel), body);
}
const logOf = (slug) => path.join(DOMAINS_DIR, slug, 'wiki', 'log.md');

// Two orphans + one broken link in 'alpha'; 'beta' is clean-ish.
makeDomain('alpha', {
  'entities/a.md': '---\ntags: [type/entity]\n---\n# A\n\nLinks to [[missing-page]].\n',
  'entities/b.md': '---\ntags: [type/entity]\n---\n# B\n',
});
makeDomain('beta', { 'entities/c.md': '---\ntags: [type/entity]\n---\n# C\n' });

const SRC = readFileSync(path.join(REPO, 'src/public/next/views/domains.js'), 'utf8');
function lift(name) {
  const m = SRC.match(new RegExp(`\\n((?:async )?function ${name}\\()`));
  if (!m) throw new Error('lift: no function ' + name);
  const start = m.index + 1;
  return SRC.slice(start, SRC.indexOf('\n}', start) + 2);
}
function liftConst(name) {
  const m = SRC.match(new RegExp(`\\nconst ${name} = \\[[\\s\\S]*?\\];\\n`));
  if (!m) throw new Error('liftConst: no const ' + name);
  return m[0];
}

// ═══════════════════════════════════════════════════════════════════════════
section('1. The store');
{
  const report = await scanWiki('alpha');
  // The view's own count, lifted from the real source — a dumb cross-check
  // that the server's HEALTH_ISSUE_KEYS are the view's HEALTH_CATEGORIES.
  const { totalOpenIssues } = new Function(liftConst('HEALTH_CATEGORIES') + lift('totalOpenIssues') + '\nreturn { totalOpenIssues };')();
  ok(hs.countOpenIssues(report) === totalOpenIssues(report) && totalOpenIssues(report) > 0,
    `1.1 the server's count equals the Domains view's own totalOpenIssues on a real scan (${hs.countOpenIssues(report)})`);

  // v3.83.0: the index-drift category counts (0 or 1) — in the server's keys,
  // and counted exactly once by countOpenIssues.
  ok(hs.HEALTH_ISSUE_KEYS.includes('indexDrift'), '1.1b HEALTH_ISSUE_KEYS includes indexDrift (v3.83.0)');
  ok(hs.countOpenIssues({ indexDrift: [{ missing: 2705, stale: 39 }] }) === 1,
    '1.1c …and an indexDrift row counts as ONE open issue, whatever its page count');

  ok(Object.keys(await hs.readHealthSummaries(['alpha', 'beta'])).length === 0, '1.2 nothing recorded yet → no entries (never a guessed "0 issues")');
  await hs.recordHealthSummary('alpha', report);
  const got = (await hs.readHealthSummaries(['alpha', 'beta']));
  ok(got.alpha && got.alpha.count === totalOpenIssues(report) && got.alpha.scannedAt === report.scannedAt && got.alpha.stale === false,
    '1.3 a recorded scan is served with its count, its own scannedAt and stale:false', JSON.stringify(got.alpha));
  ok(!('beta' in got), '1.4 an unscanned domain has no entry');

  const file = getHealthSummaryPath();
  ok(existsSync(file) && file.startsWith(USER_DIR + path.sep), '1.5 the file is in the user-data dir', file);
  ok(!file.startsWith(DOMAINS_DIR) && !readdirSync(DOMAINS_DIR, { recursive: true }).some((f) => String(f).includes('health-summary')),
    '1.6 …and nothing was written under domains/ (Personal Sync\'s work-tree)');

  // An older report never overwrites a newer one (a scan-cache hit carries
  // its original scannedAt).
  await hs.recordHealthSummary('alpha', { ...report, scannedAt: '2020-01-01T00:00:00.000Z', brokenLinks: [] });
  ok((await hs.readHealthSummaries(['alpha'])).alpha.scannedAt === report.scannedAt, '1.7 an older scan does not replace a newer one');

  // Concurrent records do not drop each other.
  const rb = await scanWiki('beta');
  await Promise.all([hs.recordHealthSummary('beta', rb), hs.recordHealthSummary('alpha', report)]);
  const both = await hs.readHealthSummaries(['alpha', 'beta']);
  ok(both.alpha && both.beta, '1.8 two scans recorded together both survive');

  await hs.renameHealthSummary('beta', 'beta2');
  let r = JSON.parse(readFileSync(file, 'utf8'));
  ok(!r.beta && r.beta2 && r.beta2.count === hs.countOpenIssues(rb), '1.9 a rename moves the entry to the new slug');
  await hs.forgetHealthSummary('beta2');
  r = JSON.parse(readFileSync(file, 'utf8'));
  ok(!r.beta2 && r.alpha, '1.10 a delete forgets only that domain');
  await hs.recordHealthSummary('../escape', report);
  ok(!JSON.parse(readFileSync(file, 'utf8'))['../escape'], '1.11 a non-slug key is refused');
  await hs.recordHealthSummary('beta', rb);

  // Fix round A (audit M2): the summary keeps the Health page's own CHOICES
  // and FREE REPAIRS counts (views/domain/health-model.js choiceRows /
  // freeRows — one source), so every ◆ for a domain is the same number.
  const HMOD = await import(pathToFileURL(path.join(REPO, 'src/public/next/views/domain/health-model.js')).href);
  await hs.recordHealthSummary('pin-a', report);
  const a2 = (await hs.readHealthSummaries(['pin-a']))['pin-a'];
  ok(a2 && a2.choices === HMOD.choiceRows(report, {}).length && a2.free === HMOD.freeRows(report).length,
    '1.12 the served summary carries choices and free repairs, by the Health page\'s own rules', JSON.stringify(a2));
  const mixed = { scannedAt: new Date(Date.now() + 2000).toISOString(), brokenLinks: [{ sourceFile: 'entities/a.md', linkText: 'x', suggestedTarget: 'y' }, { sourceFile: 'entities/a.md', linkText: 'z' }],
    orphans: [{ path: 'entities/b.md' }, { path: 'entities/c.md' }], missingBacklinks: [{ summary: 'summaries/s.md', entity: 'entities/a.md' }],
    crossFolderDupes: [], hyphenVariants: [], folderPrefixLinks: [], summaryLinkSections: [], indexDrift: [] };
  ok(JSON.stringify(hs.countChoicesAndFree(mixed)) === '{"choices":2,"free":2}' && hs.countOpenIssues(mixed) === 5,
    '1.13 five issues: 2 choices (pages nothing links to · a link to nowhere), 2 free repairs — never the five', JSON.stringify(hs.countChoicesAndFree(mixed)));
  // An entry kept before choices were recorded is served without them.
  const f = getHealthSummaryPath();
  const all = JSON.parse(readFileSync(f, 'utf8'));
  all.legacy = { count: 6, scannedAt: '2026-09-01T00:00:00.000Z', logMark: null };
  writeFileSync(f, JSON.stringify(all));
  const lg = (await hs.readHealthSummaries(['legacy'])).legacy;
  ok(lg && lg.count === 6 && lg.choices === null && lg.free === null, '1.14 a legacy entry is served with choices and free null (never guessed from its issue total)', JSON.stringify(lg));
  // Reaudit N1: a legacy entry with NO issues is certainly 0 choices, 0 free.
  const all2 = JSON.parse(readFileSync(f, 'utf8'));
  all2.legacy0 = { count: 0, scannedAt: '2026-09-01T00:00:00.000Z', logMark: null };
  // Reaudit m21: a kept choices/free that is negative or not whole is never served as it is.
  all2.badneg = { count: 3, choices: -2, free: 1.5, scannedAt: '2026-09-01T00:00:00.000Z', logMark: null };
  all2.badstr = { count: 3, choices: '2', free: 2.0000001, scannedAt: '2026-09-01T00:00:00.000Z', logMark: null };
  writeFileSync(f, JSON.stringify(all2));
  const r2 = await hs.readHealthSummaries(['legacy0', 'badneg', 'badstr']);
  ok(r2.legacy0 && r2.legacy0.choices === 0 && r2.legacy0.free === 0, '1.15 a legacy entry with 0 issues is served as 0 choices and 0 free repairs (reaudit N1)', JSON.stringify(r2.legacy0));
  ok(r2.badneg && r2.badneg.choices === null && r2.badneg.free === null, '1.16 a negative or fractional kept choices/free is served as null, never as it is (m21)', JSON.stringify(r2.badneg));
  ok(r2.badstr && r2.badstr.choices === null && r2.badstr.free === null, '1.17 a string or near-integer kept choices/free is served as null (m21)', JSON.stringify(r2.badstr));
  for (const k of ['legacy', 'legacy0', 'badneg', 'badstr']) await hs.forgetHealthSummary(k);
  await hs.forgetHealthSummary('pin-a');
}

// ═══════════════════════════════════════════════════════════════════════════
section('2. Stale — the wiki changed after the scan');
{
  ok((await hs.readHealthSummaries(['alpha'])).alpha.stale === false, '2.1 CONTROL — unchanged wiki, not stale');
  appendFileSync(logOf('alpha'), '\n## [2026-09-26] ingest | second\n');
  const a = (await hs.readHealthSummaries(['alpha', 'beta']));
  ok(a.alpha.stale === true, '2.2 an ingest (log.md appended) after the scan → stale:true');
  ok(a.beta.stale === false, '2.3 …and only that domain');
  // Only log.md changed, so scanWiki's cache (log.md is outside its
  // signature) answers with the ORIGINAL scannedAt — equal, not older, so it
  // must still be recorded and clear the stale flag.
  const hit = await scanWiki('alpha');
  await hs.recordHealthSummary('alpha', hit);
  ok((await hs.readHealthSummaries(['alpha'])).alpha.stale === false, '2.4 a rescan clears it, even when the scan cache answered with the original scannedAt');
  // A real ingest also writes pages: a cache miss, a newer scannedAt.
  writeFileSync(path.join(DOMAINS_DIR, 'alpha', 'wiki', 'entities', 'd.md'), '# D\n\n[[a]]\n');
  appendFileSync(logOf('alpha'), '\n## [2026-09-26] ingest | third\n');
  ok((await hs.readHealthSummaries(['alpha'])).alpha.stale === true, '2.5 an ingest that writes pages → stale');
  const miss = await scanWiki('alpha');
  await hs.recordHealthSummary('alpha', miss);
  const after = (await hs.readHealthSummaries(['alpha'])).alpha;
  ok(after.stale === false && after.scannedAt === miss.scannedAt && after.count === hs.countOpenIssues(miss),
    '2.6 …and its rescan records the new count and time', JSON.stringify(after));
}

// ═══════════════════════════════════════════════════════════════════════════
section('3. RESTART — a fresh process reads what this one recorded');
{
  const code = `
    const { __setDomainsDirOverride } = await import(${JSON.stringify(pathToFileURL(path.join(REPO, 'src/brain/config.js')).href)});
    __setDomainsDirOverride(${JSON.stringify(DOMAINS_DIR)});
    const hs = await import(${JSON.stringify(pathToFileURL(path.join(REPO, 'src/brain/health-summary.js')).href)});
    process.stderr.write(JSON.stringify(await hs.readHealthSummaries(['alpha','beta','gamma'])));`;
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env }, encoding: 'utf8' });
  let seen = null;
  try { seen = JSON.parse(res.stderr); } catch { seen = null; }
  ok(seen && seen.alpha && seen.beta && !seen.gamma && seen.alpha.stale === false,
    '3.1 a new process (nothing in memory) serves both domains\' last scans — the restart case', res.stderr.slice(0, 300));
}

// ═══════════════════════════════════════════════════════════════════════════
section('4. The routes, over real HTTP');
{
  const { default: express } = await import('express');
  const { default: healthRouter } = await import(pathToFileURL(path.join(REPO, 'src/routes/health.js')).href);
  const { default: domainsRouter } = await import(pathToFileURL(path.join(REPO, 'src/routes/domains.js')).href);
  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api/domains', domainsRouter);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const port = server.address().port;
  const get = (p) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(b) }));
    }).on('error', reject);
  });
  try {
    makeDomain('gamma', { 'entities/g.md': '# G\n\n[[nowhere]]\n' });
    let st = await get('/api/domains/stats');
    const g0 = st.body.domains.find((d) => d.slug === 'gamma');
    ok(g0 && g0.health === null, '4.1 an unscanned domain\'s row carries health:null');
    const scan = await get('/api/health/gamma');
    ok(scan.status === 200, '4.2 the scan route answers');
    st = await get('/api/domains/stats');
    const g1 = st.body.domains.find((d) => d.slug === 'gamma');
    ok(g1 && g1.health && g1.health.count === hs.countOpenIssues(scan.body) && g1.health.scannedAt === scan.body.scannedAt && g1.health.stale === false,
      '4.3 after GET /api/health/gamma the stats row carries that scan', JSON.stringify(g1 && g1.health));
    appendFileSync(logOf('gamma'), '\n## [2026-09-26] compile | x\n');
    const one = await get('/api/domains/gamma/stats');
    ok(one.body.health && one.body.health.stale === true, '4.4 the one-domain stats route serves it too, stale after a write');
  } finally {
    await new Promise((r) => server.close(r));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('4b. REAUDIT minor 4 (v4.11.1): the kept choices add the remembered OPEN duplicate pairs — one number everywhere');
{
  const DC = await import(pathToFileURL(path.join(REPO, 'src/brain/duplicate-checks.js')).href);
  const HAI = await import(pathToFileURL(path.join(REPO, 'src/brain/health-ai.js')).href);
  const { getProviderInfo } = await import(pathToFileURL(path.join(REPO, 'src/brain/llm.js')).href);
  const HMOD = await import(pathToFileURL(path.join(REPO, 'src/public/next/views/domain/health-model.js')).href);
  const { default: express } = await import('express');
  const { default: healthRouter } = await import(pathToFileURL(path.join(REPO, 'src/routes/health.js')).href);
  const { default: domainsRouter } = await import(pathToFileURL(path.join(REPO, 'src/routes/domains.js')).href);
  const link = '\n\nSee [[analytical-engine]].\n';
  makeDomain('delta', {
    'entities/analytical-engine.md': '# Analytical Engine\n\nBabbage’s general machine. [[neural-network]] [[neural-networks]] [[difference-engine]] [[babbage-engine]]\n',
    'concepts/neural-network.md': '# Neural network\n\nA network of units.' + link,
    'concepts/neural-networks.md': '# Neural networks\n\nNetworks of units.' + link,
    'entities/difference-engine.md': '# Difference Engine\n\nBabbage’s first machine.' + link,
    'entities/babbage-engine.md': '# Babbage engine\n\nThe first machine Babbage built.' + link,
  });
  // A provider is needed only to say which model an answer is bound to; no call is made.
  const hadKey = Object.prototype.hasOwnProperty.call(process.env, 'GEMINI_API_KEY');
  const oldKey = process.env.GEMINI_API_KEY;
  if (!hadKey) process.env.GEMINI_API_KEY = 'offline-test-placeholder';
  const info = getProviderInfo();
  const wiki = path.join(DOMAINS_DIR, 'delta', 'wiki');
  const opening = (f, sl) => DC.pageOpening(readFileSync(path.join(wiki, f, sl + '.md'), 'utf8'));
  const rec = (fa, sa, fb, sb, confidence) => [DC.pairKey(fa, sa, fb, sb), { verdict: 'yes', keep: fa + '/' + sa, remove: fb + '/' + sb, confidence,
    rationale: 'same thing', openings: DC.openingsHash(fa, sa, opening(fa, sa), fb, sb, opening(fb, sb)), provider: info.provider, model: info.model, prompt: HAI.SEMANTIC_PROMPT_ID }];
  await DC.saveDuplicateChecks('delta', new Map([
    rec('concepts', 'neural-network', 'concepts', 'neural-networks', 'high'), // a spelling variant, high: the batch row too
    rec('entities', 'difference-engine', 'entities', 'babbage-engine', 'medium'), // an AI pair
  ]));
  const remembered = (await HAI.semanticRememberedPairs('delta')).pairs;
  ok(remembered.length === 2, '4b.0 the fixture: two remembered open pairs apply (one spelling variant)', JSON.stringify(remembered.map((p) => p.keepSlug + '~' + p.removeSlug)));
  const app = express();
  app.use(express.json());
  app.use('/api/health', healthRouter);
  app.use('/api/domains', domainsRouter);
  const server = await new Promise((r) => { const sv = app.listen(0, '127.0.0.1', () => r(sv)); });
  const port = server.address().port;
  const get = (p) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      let b = ''; res.on('data', (d) => { b += d; }); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(b) }));
    }).on('error', reject);
  });
  try {
    const scan = await get('/api/health/delta');
    const st = await get('/api/domains/stats');
    const h = (st.body.domains.find((d) => d.slug === 'delta') || {}).health || {};
    // What the OPEN domain's page counts (domains.js healthChoiceInputs): every open pair, and the high spelling ones as the batch.
    const page = HMOD.choiceRows(scan.body, { pairs: remembered, batch: remembered.filter((p) => p.confidence === 'high' && p.spellingVariant === true) }).length;
    const reportOnly = HMOD.choiceRows(scan.body, {}).length;
    ok(page > reportOnly, '4b.1 CONTROL: the remembered pairs add rows on the open page (' + reportOnly + ' → ' + page + ')');
    ok(h.choices === page, '4b.2 the kept `choices` (Home, the rail, the sidebar) equals the open page’s count — remembered pairs included', JSON.stringify({ kept: h.choices, page, reportOnly }));
    // A mirror never offers the spelling batch: the same rule as the page.
    const ro = hs.countChoicesAndFree(scan.body, { remembered, readonly: true }).choices;
    ok(ro === HMOD.choiceRows(scan.body, { pairs: remembered, batch: [] }).length && ro < page, '4b.3 on a read-only mirror the spelling batch is not counted (as the page draws none)');
    // A dismissed or merged pair is gone from the remembered list: the count follows it.
    rmSyncSafe(path.join(wiki, 'entities', 'babbage-engine.md'));
    const after = (await HAI.semanticRememberedPairs('delta')).pairs;
    await get('/api/health/delta');
    const h2 = ((await get('/api/domains/stats')).body.domains.find((d) => d.slug === 'delta') || {}).health || {};
    ok(after.length === 1 && h2.choices === hs.countChoicesAndFree((await get('/api/health/delta')).body, { remembered: after }).choices, '4b.4 a pair whose page is gone no longer counts');
  } finally {
    await new Promise((r) => server.close(r));
    if (hadKey) process.env.GEMINI_API_KEY = oldKey; else delete process.env.GEMINI_API_KEY;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('5. The view — the badge and the seed');
{
  const { markerShape } = await import(pathToFileURL(path.join(REPO, 'src/public/next/shared/status.js')).href);
  const { domainHealthBadgeHtml, seedHealthSummaries } = new Function('formatAge', 'markerShape',
    lift('domainHealthBadgeHtml') + '\n' + lift('seedHealthSummaries') + '\nreturn { domainHealthBadgeHtml, seedHealthSummaries };')(formatAge, markerShape);
  const now = Date.parse('2026-09-26T12:00:00Z');
  const twoDays = '2026-09-24T12:00:00Z';
  const fresh = domainHealthBadgeHtml({ count: 9, choices: 4, free: 2, scannedAt: twoDays, stale: false }, now, false);
  ok(/dm-row-health" data-state="needs-you"/.test(fresh) && /4 choices wait, checked 2 days ago/.test(fresh) && !/\b9\b/.test(fresh.replace(/<[^>]*>/g, ' ')), '5.1 a fresh persisted scan shows its CHOICES (4 of 9 issues) and "checked 2 days ago"', fresh);
  const stale = domainHealthBadgeHtml({ count: 4, choices: 4, free: 0, scannedAt: twoDays, stale: true }, now, false);
  ok(/dm-row-unscanned-dot/.test(stale) && !/dm-row-attn/.test(stale) && !/4 open/.test(stale),
    '5.2 a STALE scan never shows its count — the hollow ring', stale);
  ok(/Health checked 2 days ago, before the wiki last changed/.test(stale), '5.3 …and says it was checked before the wiki last changed', stale);
  const none = domainHealthBadgeHtml(undefined, now, false);
  ok(/not checked yet/.test(none), '5.4 CONTROL — no entry still reads "not checked yet"');

  const summary = { a: { count: 1, scannedAt: '2026-09-26T11:00:00Z' } };
  seedHealthSummaries(summary, [
    { slug: 'a', health: { count: 9, scannedAt: '2026-09-26T10:00:00Z', stale: false } },
    { slug: 'b', health: { count: 2, scannedAt: twoDays, stale: true } },
    { slug: 'c', health: null },
  ]);
  ok(summary.a.count === 1, '5.5 a strictly newer session scan is kept over the server\'s older one');
  ok(summary.b && summary.b.count === 2 && summary.b.stale === true, '5.6 an unopened domain is seeded from the server, stale flag and all');
  ok(!('c' in summary), '5.7 health:null seeds nothing (stays "not checked")');
  const s2 = { a: { count: 1, scannedAt: '2026-09-26T10:00:00Z' } };
  seedHealthSummaries(s2, [{ slug: 'a', health: { count: 1, scannedAt: '2026-09-26T10:00:00Z', stale: true } }]);
  ok(s2.a.stale === true, '5.8 the SAME scan, now stale on the server, is marked stale in the session');
  ok(/seedHealthSummaries\(state\.healthSummary, nextRows\)/.test(lift('loadDomainsList')), '5.9 the list load seeds from the rows');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
