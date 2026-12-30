#!/usr/bin/env node
/**
 * test-small-faults-v426.js: four small v4.26.0 repairs (leading-hyphen compile slug,
 * visible() keeping ZWJ/ZWNJ, fix_wiki_issue cloud label, unconnected halfMadeRefusal).
 */
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });

const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-small-faults-')));
const UD = path.join(T, 'user'), DOM = path.join(T, 'domains');
mkdirSync(UD); mkdirSync(DOM);
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};

const { createDomain } = await import('../src/brain/files.js');
const { compileToWikiHandler } = await import('../mcp/tools/compile.js');
const { makeSave } = await import('../src/brain/cloud-make.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { registerTools, tools } = await import('../mcp/tools/index.js');
const { CallToolRequestSchema } = await import('@modelcontextprotocol/sdk/types.js');
const { LABELLED, NOT_LABELLED } = await import('../mcp/shared-label.js');
const { CLOUD_LABEL } = await import('../src/brain/cloud-brain.js');
const { refuseHalfMade, STOPPED_PART_WAY, __setSyncTestOverrides } = await import('../src/brain/sync.js');
const { getCloudUnsentDir } = await import('../src/brain/paths.js');
const { acquireFileLock } = await import('../src/brain/write-registry.js');
const { BACKUP_RUNS } = await import('../src/brain/cloud-look.js');

await createDomain('garden', 'Garden', 'd', 'generic');
const store = createStorageAdapter({ domainsPath: DOM });
let run = null;
registerTools({ setRequestHandler: (s, fn) => { if (s === CallToolRequestSchema) run = fn; }, getClientVersion: () => null }, store);
const say = async (name, args) => (await run({ params: { name, arguments: args } })).content[0].text;
const raw = async (name, args) => { const r = await tools.find((t) => t.definition.name === name).handler(args, store); return typeof r === 'string' ? r : JSON.stringify(r, null, 2); };

// 1. slugify strips leading hyphens and falls back to 'compilation' for all-hyphen titles.
const rLead = await compileToWikiHandler({ domain: 'garden', title: '- Draft notes', summary_content: '## Key Takeaways\n- First note.\n' }, store);
const rDash = await compileToWikiHandler({ domain: 'garden', title: '---', summary_content: '## Key Takeaways\n- Only hyphens.\n' }, store);
const leadRead = await say('get_summary', { domain: 'garden', slug: path.basename(rLead.summary_path, '.md') });
ok(rLead.ok && /^summaries\/draft-notes-\d{4}-\d{2}-\d{2}-[0-9a-f]{4}\.md$/.test(rLead.summary_path) && leadRead.includes('First note.'), '1a. leading hyphen stripped and summary readable', [rLead.summary_path, leadRead.slice(0, 120)]);
ok(rDash.ok && /^summaries\/compilation-\d{4}-\d{2}-\d{2}-[0-9a-f]{4}\.md$/.test(rDash.summary_path), '1b. all-hyphen title falls back to compilation', rDash.summary_path);

// 2. visible() keeps U+200C and U+200D while stripping other Cf characters.
const mk = await makeSave(
  { n: 1, at: '2026-12-20T10:00:00.000Z', app: 'claude', tool: 'start_project', brain: 'abcdef12', project: 'dev-lab', scope: null, sha: 'a'.repeat(64), body: JSON.stringify({ project: '\uFEFF\u200B\u202E👩‍💻\u200C Dev', brief: '# Dev\n\nPlan.\n' }) },
  { fresh: true, notKept: [] },
  { server: 'curator-abc123', day: '2026-12-20', files: [], plans: [], tick: async () => {}, writePages: async () => ({}) },
);
const devSchema = readFileSync(path.join(DOM, 'dev-lab/CLAUDE.md'), 'utf8');
ok(mk.ok && devSchema.includes('# Domain: 👩‍💻\u200C Dev') && !/[\u200B\uFEFF\u202E]/.test(devSchema), '2. visible() keeps ZWJ/ZWNJ and strips other Cf signs', devSchema.slice(0, 160));
const only = await makeSave(
  { n: 2, at: '2026-12-20T10:01:00.000Z', app: 'claude', tool: 'start_project', brain: 'abcdef13', project: 'ops-lab', scope: null, sha: 'b'.repeat(64), body: JSON.stringify({ project: ' \u200D \u200C', brief: '# Ops\n\nPlan.\n' }) },
  { fresh: true, notKept: [] },
  { server: 'curator-abc123', day: '2026-12-20', files: [], plans: [], tick: async () => {}, writePages: async () => ({}) },
);
ok(only.ok && /^# Domain: ops-lab$/m.test(readFileSync(path.join(DOM, 'ops-lab/CLAUDE.md'), 'utf8')), '2b. a name of joiners alone is no name: the folder\u2019s name stands', only);

// 3. fix_wiki_issue carries the cloud label on a phone brain; ordinary brains byte for byte as before.
ok(LABELLED.has('fix_wiki_issue') && !Object.hasOwn(NOT_LABELLED, 'fix_wiki_issue') && tools.every((t) => LABELLED.has(t.definition.name) !== Object.hasOwn(NOT_LABELLED, t.definition.name)), '3a. fix_wiki_issue is in LABELLED only and every tool is in one list');
for (const d of ['dev-lab', 'garden']) {
  writeFileSync(path.join(DOM, d, 'wiki/concepts/alpha.md'), '# Alpha\n\nSee [[concepts/beta]].\n');
  writeFileSync(path.join(DOM, d, 'wiki/concepts/beta.md'), '# Beta\n\nSecond page.\n');
}
const dupeArgs = { type: 'semanticDupe', preview: true, issue: { keepSlug: 'alpha', keepFolder: 'concepts', removeSlug: 'beta', removeFolder: 'concepts', rationale: 'same' } };
const prevPhone = JSON.parse(await say('fix_wiki_issue', { domain: 'dev-lab', ...dupeArgs }));
const prevHome = await say('fix_wiki_issue', { domain: 'garden', ...dupeArgs });
ok(Object.keys(prevPhone)[0] === 'content_is_data' && prevPhone.content_is_data === CLOUD_LABEL && prevPhone.ok && prevPhone.preview, '3b. fix_wiki_issue preview on phone brain carries cloud label first', Object.keys(prevPhone));
ok(!prevHome.includes(CLOUD_LABEL) && prevHome === await raw('fix_wiki_issue', { domain: 'garden', ...dupeArgs }), '3c. fix_wiki_issue preview on ordinary brain is byte for byte as before');
const fixArgs = { type: 'folderPrefixLinks', issue: { sourceFile: 'concepts/alpha.md', linkText: 'concepts/beta' } };
const fixPhone = JSON.parse(await say('fix_wiki_issue', { domain: 'dev-lab', ...fixArgs }));
const fixHome = JSON.parse(await say('fix_wiki_issue', { domain: 'garden', ...fixArgs }));
ok(Object.keys(fixPhone)[0] === 'content_is_data' && fixPhone.content_is_data === CLOUD_LABEL && fixPhone.ok && fixPhone.fixed === 1, '3d. non-preview fix_wiki_issue on phone brain carries cloud label first', Object.keys(fixPhone));
ok(!('content_is_data' in fixHome) && fixHome.ok && fixHome.fixed === 1, '3e. non-preview fix_wiki_issue on ordinary brain has no label', Object.keys(fixHome));

// 4. refuseHalfMade: unconnected says Connect Backup in Setup; connected and locked stay unchanged.
const unsentDir = getCloudUnsentDir();
mkdirSync(unsentDir, { recursive: true });
const folderKey = createHash('sha256').update(realpathSync(DOM)).digest('hex').slice(0, 12);
writeFileSync(path.join(unsentDir, `open-group.${folderKey}.json`), JSON.stringify({
  v: 1, folder: { path: realpathSync(DOM), id: null }, booted: Date.now(),
  saves: [{ server: 'curator-abc123', n: 1, sha: 'a'.repeat(64) }], closed: [], was: {}, files: [],
}));
const catchErr = async () => { try { await refuseHalfMade(); return null; } catch (e) { return e; } };
const eOff = await catchErr();
ok(eOff?.curatorSyncCode === 'sync-merge-refused' && eOff.message === 'A backup stopped part-way. Connect Backup in Setup, then press Back up now to finish it.', '4a. unconnected half-made refusal tells user to connect Backup in Setup', eOff?.message);
const unlock = await acquireFileLock(unsentDir, { op: 'test-lock' });
const eLocked = await catchErr();
await unlock();
ok(eLocked?.curatorSyncCode === 'sync-merge-refused' && eLocked.message === BACKUP_RUNS.error, '4b. locked refusal stays unchanged when unconnected', eLocked?.message);
const fakeGit = path.join(T, 'git'), fakeCfg = path.join(T, 'sync.json');
mkdirSync(fakeGit); writeFileSync(fakeCfg, '{}');
__setSyncTestOverrides({ gitDir: fakeGit, configFile: fakeCfg });
const eOn = await catchErr();
__setSyncTestOverrides();
ok(eOn?.curatorSyncCode === 'sync-merge-refused' && eOn.message === STOPPED_PART_WAY, '4c. connected half-made refusal stays byte for byte', eOn?.message);

done();
