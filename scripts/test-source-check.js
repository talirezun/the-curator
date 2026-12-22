#!/usr/bin/env node
/**
 * test-source-check.js — v4.22.0. Offline, isolated, no model.
 *
 * An agent that saves pages through the MCP can pass the text they were made from
 * (`source_text`). The reply then names what stands in that text and on none of the
 * pages. Through the real compile_to_wiki handler.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0;
const ok = (c, label, d) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${d === undefined ? '' : `\n      ${JSON.stringify(d)}`}`); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, { got: a, want: b });

const ROOT = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-sourcecheck-')));
const DOMAINS = path.join(ROOT, 'domains'); mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(ROOT, 'ud'), CURATOR_TEST_DOMAINS_DIR: DOMAINS, CURATOR_TEST_INSTANCE_DIR: path.join(ROOT, 'inst') });
const { __setDomainsDirOverride } = await import('../src/brain/config.js'); __setDomainsDirOverride(DOMAINS);
const { compileToWikiHandler, compileToWikiDefinition } = await import('../mcp/tools/compile.js');
const { checkAgainstSource, SOURCE_CHECK_MAX_CHARS } = await import('../src/brain/source-check.js');

let n = 0;
const world = () => { const d = `d${++n}`; for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(DOMAINS, d, 'wiki', f), { recursive: true });
  writeFileSync(path.join(DOMAINS, d, 'CLAUDE.md'), '# S\n'); writeFileSync(path.join(DOMAINS, d, 'wiki/index.md'), '# Index\n'); writeFileSync(path.join(DOMAINS, d, 'wiki/log.md'), '# Log\n'); return d; };
const storage = { getDomainsDir: () => DOMAINS, appendToWriteAudit: async () => {}, listDomains: async () => readdirSync(DOMAINS) };
const quiet = async (fn) => { const e = console.error, w = console.warn; console.error = () => {}; console.warn = () => {}; try { return await fn(); } finally { console.error = e; console.warn = w; } };
const save = (domain, args) => quiet(() => compileToWikiHandler({ domain, title: 'Tiers', ...args }, storage));

const SOURCE = `Price list

1. Fleet tier costs €13,800 a month from 8 November 2026.
2. Lite tier costs €2,490 a month.
The service listens on port 9310 and runs \`search-api-v2\`.
Discount: 12 percent above 50 units.
Page 3 of 9
`;
const SUM = '# Tiers\n\n## Key Takeaways\n- Fleet costs 13 800 euro\n\n## Key Facts\n- From 2026-11-08: Fleet €13.800\n- 12% off above 50 units\n';

console.log('\n§1 The dry run and the save name what is missing');
{
  const d = world();
  const dry = await save(d, { summary_content: SUM, dry_run: true, source_text: SOURCE });
  const lines = dry.source_check.missing_lines;
  ok(lines.some((l) => l.line.includes('Lite tier') && l.details.some((x) => x.includes('2,490'))), 'a figure on no page is named with its line', dry.source_check);
  ok(lines.some((l) => l.details.some((x) => x.includes('9310'))) && lines.some((l) => l.details.join().includes('search-api-v2')), 'so are a port and an identifier');
  ok(!lines.some((l) => /13,800|November|12 percent/.test(l.details.join())), 'the same figure or day in another written form is not missing', lines);
  ok(!lines.some((l) => /Page 3/.test(l.line)) && !lines.some((l) => l.details.includes('2')), 'page and list numbers are left out', lines);
  eq(dry.source_check.on_pages + dry.source_check.missing, dry.source_check.details, 'the counts add up');
  ok(/are on none of these pages \(see `source_check`\)/.test(dry.report), 'the report says it');
  ok(!existsSync(path.join(DOMAINS, d, 'wiki', dry.summary_path)), 'and nothing was written');
  const wet = await save(d, { summary_content: SUM, source_text: SOURCE });
  ok(wet.ok, 'details missing never refuse a save');
  eq(wet.source_check, dry.source_check, 'the save says the same');
  eq(wet.summary_path, dry.summary_path, 'under the same name: the text is not part of the slug');
  ok(!readFileSync(path.join(DOMAINS, d, 'wiki', wet.summary_path), 'utf8').includes('9310'), 'the page is the agent’s: the text is not put on it');
  const all = await save(d, { title: 'All', summary_content: `${SUM}- Lite €2,490\n- port 9310, \`search-api-v2\`\n`, source_text: SOURCE });
  eq([all.source_check.missing, all.source_check.missing_lines], [0, []], 'with every detail on a page nothing is missing');
  ok(!/source_text/.test(all.report), 'and the report is silent');
}

console.log('\n§2 A page that is there already');
{
  const d = world(); writeFileSync(path.join(DOMAINS, d, 'wiki/entities/lite.md'), '---\ntype: entity\ncreated: 2026-03-04\n---\n# Lite\n\n## Key Facts\n- Lite tier: €2,490\n');
  const args = { summary_content: SUM, additional_pages: [{ path: 'entities/lite.md', content: '# Lite\n\n## Key Facts\n- port 9310\n' }], source_text: `${SOURCE}Signed 4 March 2026.\n` };
  for (const dry_run of [true, false]) {
    const m = JSON.stringify((await save(d, { ...args, dry_run })).source_check.missing_lines.flatMap((l) => l.details));
    ok(!m.includes('2,490') && !m.includes('9310'), `what the existing page says counts (dry_run ${dry_run})`, m);
    ok(m.includes('4 March 2026'), '  but not its created day', m);
  }
}

console.log('\n§3 Without the field, and with a bad one');
{
  const a = await save(world(), { summary_content: SUM, dry_run: true }); const b = await save(world(), { summary_content: SUM, dry_run: true, source_text: 42 }); const c = await save(world(), { summary_content: SUM, dry_run: true, source_text: '  ' });
  const same = (x) => JSON.stringify({ ...x, domain: '', report: x.report.replace(/'d\d+'/, '') });
  ok(!('source_check' in a) && same(a) === same(b) && same(a) === same(c), 'the reply is the one it always was');
  eq(Object.keys(a), ['ok', 'dry_run', 'domain', 'title', 'summary_path', 'planned_pages', 'links', 'report'], 'dry run: the same fields');
  eq(Object.keys(await save(world(), { summary_content: SUM })), ['ok', 'domain', 'title', 'summary_path', 'pages_written', 'changes', 'links', 'report', 'next'], 'save: the same fields');
  ok(!compileToWikiDefinition.inputSchema.required.includes('source_text'), 'the field is optional');
}

console.log('\n§3b A figure written with spaces is one figure');
{
  const miss = (src, ...pages) => checkAgainstSource(src, pages).missing_lines.flatMap((l) => l.details);
  eq(miss('The town has 1 234 567 people.\n', '# T\n\n- Step 1\n'), ['1 234 567'], 'a page that says "Step 1" does not hold 1 234 567');
  eq(miss('The town has 1 234 people.\n', '- 234 people\n'), ['1 234'], 'nor does "234 people" hold 1 234');
  eq(miss('There were 234 people.\n', '- 1 234 people\n'), ['234'], 'nor the other way round');
  eq(miss('The town has 1\u00a0234 567 people and 12 500,50 € left.\n', '- 1,234,567 people, 12.500,50 €\n'), [], 'every written form of the whole figure still counts');
  const l = checkAgainstSource('Kept as written: 1\u00a0234 boxes.\n', ['']).missing_lines[0];
  eq([l.line, l.details], ['Kept as written: 1\u00a0234 boxes.', ['1\u00a0234']], 'and the line is shown as the source writes it');
  ok(/compares values only: a lost minus sign, a changed unit or currency, or a figure under the wrong period is not seen/.test(compileToWikiDefinition.description), 'the tool says what the check cannot see');
  ok(readFileSync(new URL('../skills/my-curator/SKILL.md', import.meta.url), 'utf8').includes('compares values only: a lost minus sign'), 'and so does the skill');
}

console.log('\n§4 Bounded');
{
  const long = Array.from({ length: 9000 }, (_, i) => `Item ${i} costs €${10000 + i} in the year of the harbour office plan.`).join('\n');
  const t0 = Date.now(); const r = checkAgainstSource(long, [SUM]); const ms = Date.now() - t0;
  ok(r.missing_lines.length === 25 && r.more_lines > 0 && JSON.stringify(r).length < 8000, `a text of ${long.length} characters: 25 lines and a count`, r.more_lines);
  ok(long.length > SOURCE_CHECK_MAX_CHARS && /first 400,000/.test(r.note), 'and it says how far it read');
  ok(ms < 5000, `in ${ms} ms`);
  ok(checkAgainstSource(`${'word '.repeat(200)}€77,001${' word'.repeat(200)}`, ['']).missing_lines[0].line.includes('77,001'), 'a long line is cut around its figure');
}
console.log(`\n${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
