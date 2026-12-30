#!/usr/bin/env node
/**
 * test-summary-titles.js: compile_to_wiki adds `# <title>` to summary pages without a `# ` heading
 * (keeping the file name and dry-run byte count), and slug-derived titles drop `-YYYY-MM-DD-<4|12 hex>`.
 */
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });

const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-summary-titles-')));
const UD = path.join(T, 'user'), DOM = path.join(T, 'domains');
mkdirSync(UD); mkdirSync(DOM);
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
process.env.CURATOR_NO_OPEN = '1';
console.error = console.warn = () => {};

const { compileToWikiHandler, compileForApp } = await import('../mcp/tools/compile.js');
const { createDomain } = await import('../src/brain/files.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { deriveTitle, titleFromSlug, getWikiPage, listWikiInventory } = await import('../src/brain/wiki-read.js');
const { slugTitleOf, buildCards } = await import('../src/brain/chat-cards.js');
const { slugTitle, cleanPageTitle } = await import('../src/public/next/shared/cited-path.js');

await createDomain('garden', 'Garden', 'd', 'generic');
const store = createStorageAdapter({ domainsPath: DOM });
const read = (rel) => readFileSync(path.join(DOM, 'garden/wiki', rel), 'utf8');
const today = new Date().toISOString().slice(0, 10);

// 1. Summary without `# ` gets `# <title>` (whitespace collapsed), dry_run counts same bytes, file name unchanged.
const title = 'Three  tomato\tsorts\nfor the balcony';
const body = '## Key Takeaways\n- Cherry tomatoes ripen early.\n';
const expectedHash = createHash('sha256').update(`${title}\n${body}\n`).digest('hex').slice(0, 4);
const expectedPath = `summaries/three-tomato-sorts-for-the-balcony-${today}-${expectedHash}.md`;
const dry = await compileToWikiHandler({ domain: 'garden', title, summary_content: body, dry_run: true }, store);
const res = await compileToWikiHandler({ domain: 'garden', title, summary_content: body }, store);
const expectedComposed = `# Three tomato sorts for the balcony\n\n${body}`;
ok(dry.ok && res.ok && res.summary_path === expectedPath, 'same input gives the same file name as before the change', [res.summary_path, expectedPath]);
ok(dry.planned_pages?.[0]?.bytes === Buffer.byteLength(expectedComposed, 'utf8'), 'dry run counts the composed bytes with the heading', dry.planned_pages?.[0]);
ok(read(res.summary_path).includes('# Three tomato sorts for the balcony\n\n## Key Takeaways'), 'summary without heading gets # <title> and an empty line', read(res.summary_path));
ok((await getWikiPage('garden', res.summary_path)).title === 'Three tomato sorts for the balcony', 'reader shows the saved title');

// 2. Summary with `# ` heading stays byte for byte.
const withH1 = '# Custom Balcony Heading\n\n## Key Takeaways\n- Basil loves sun.\n';
const r2 = await compileToWikiHandler({ domain: 'garden', title: 'Balcony herbs', summary_content: withH1 }, store);
ok(r2.ok && read(r2.summary_path).includes(withH1.trim()) && !read(r2.summary_path).includes('# Balcony herbs'), 'existing # heading stays untouched', read(r2.summary_path));

// 3. Frontmatter stays first; additional pages are untouched.
const withFm = '---\ntags: [garden]\n---\n## Key Takeaways\n- Water at dusk.\n';
const r3 = await compileForApp({ domain: 'garden', title: 'Watering tips', summary_content: withFm, additional_pages: [{ path: 'concepts/compost.md', content: '## Notes\n- Rich soil.\n' }] }, store, { day: '2026-12-20' });
ok(r3.ok && read(r3.summary_path).startsWith('---\n') && (await getWikiPage('garden', r3.summary_path)).title === 'Watering tips', 'frontmatter stays first before the added heading', read(r3.summary_path));
ok(!/^# /m.test(read('concepts/compost.md')), 'additional pages without a heading are untouched', read('concepts/compost.md'));

// 4. Already-saved pages without heading drop -YYYY-MM-DD-<4|12 hex>, keeping date-only slugs and non-empty guard.
const old4 = 'summaries/three-tomato-sorts-for-the-balcony-2026-12-28-d59d.md';
const old12 = 'summaries/balcony-watering-2026-12-28-d59d1234abcd.md';
const dateOnly = 'summaries/report-2026-12-28.md';
for (const p of [old4, old12, dateOnly]) writeFileSync(path.join(DOM, 'garden/wiki', p), '## Key Takeaways\n- Old page.\n');
const inv = Object.fromEntries((await listWikiInventory('garden')).entries.map((e) => [e.path, e.title]));
ok((await getWikiPage('garden', old4)).title === 'Three Tomato Sorts For The Balcony' && inv[old4] === 'Three Tomato Sorts For The Balcony', 'old 4-hex page drops date and code in reader and list', inv[old4]);
ok((await getWikiPage('garden', old12)).title === 'Balcony Watering' && inv[old12] === 'Balcony Watering', 'old 12-hex page drops date and code in reader and list', inv[old12]);
ok((await getWikiPage('garden', dateOnly)).title === 'Report 2026 12 28' && inv[dateOnly] === 'Report 2026 12 28', 'a date without hex code stays', inv[dateOnly]);
ok(deriveTitle({}, 'Body', '-2026-12-28-d59d') === ' 2026 12 28 D59d' && titleFromSlug('-2026-12-28-d59d') === ' 2026 12 28 D59d', 'suffix is dropped only when something is left');
ok(slugTitleOf(old12) === 'Balcony Watering' && slugTitleOf(dateOnly) === 'Report 2026 12 28', 'chat-cards slugTitleOf handles 12-hex and date-only');
const card = buildCards([{ path: old12, content: 'By [[jane-2026-12-28-abcd]] and [[bob-2026-12-28-0123456789ab]].\n' }]).cards.get(old12);
ok(card?.title === 'Balcony Watering' && JSON.stringify(card?.authors) === '["Jane","Bob"]', 'chat-cards entityTitle and card title drop 4- and 12-hex suffixes', card);
ok(slugTitle(old12) === 'Balcony Watering' && slugTitle(dateOnly) === 'Report 2026 12 28' && cleanPageTitle('Balcony Watering 2026 12 28 d59d1234abcd') === 'Balcony Watering', 'cited-path slugTitle and cleanPageTitle handle 12-hex and date-only');

done();
