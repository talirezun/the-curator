#!/usr/bin/env node
/**
 * v4.12.0 (C-7) load measurement — NOT a suite (run by hand; the figure goes in
 * the commit body and docs/dev/decisions-app.md).
 *
 *   node scripts/measure-health-background.mjs [pages=3500]
 *
 * Builds a synthetic domain (entities/concepts/summaries, wikilinked, an index
 * and a log) in a temp folder, then runs the background path (scanAndRecord,
 * cold: the scan cache is empty) while perf_hooks.monitorEventLoopDelay samples
 * the event loop at 5 ms resolution. Prints p50/p99/max of the delay and the
 * scan's wall time. Runs the cold scan three times (fresh process state is not
 * needed: each run uses a new domain so the cache never hits).
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import os from 'node:os';
import path from 'node:path';

const PAGES = Number(process.argv[2]) || 3500;
const TMP = mkdtempSync(path.join(os.tmpdir(), 'bg-measure-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });
const DOMAINS = path.join(TMP, 'domains');
mkdirSync(DOMAINS);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const { scanAndRecord } = await import('../src/brain/health-summary.js');

function seedRand(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function build(name, n) {
  const rand = seedRand(n + name.length);
  const base = path.join(DOMAINS, name);
  const wiki = path.join(base, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  writeFileSync(path.join(base, 'CLAUDE.md'), '# ' + name + '\n');
  const slugs = [];
  for (let i = 0; i < n; i++) {
    const folder = i % 10 < 5 ? 'entities' : (i % 10 < 8 ? 'concepts' : 'summaries');
    slugs.push({ folder, slug: `page-${i}-${folder.slice(0, 3)}` });
  }
  const index = ['# Index', ''];
  for (const { folder, slug } of slugs) {
    const links = [];
    for (let k = 0; k < 8; k++) links.push(`[[${slugs[Math.floor(rand() * slugs.length)].slug}]]`);
    if (rand() < 0.02) links.push('[[missing-page-' + Math.floor(rand() * 100) + ']]');
    const type = folder === 'entities' ? 'entity' : folder === 'concepts' ? 'concept' : 'summary';
    const body = `---\ntype: ${type}\ntags: [type/${type}]\ncreated: 2026-11-01\n---\n\n# ${slug}\n\n` +
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(20) + '\n\n## Related\n\n' + links.map((l) => '- ' + l).join('\n') + '\n';
    writeFileSync(path.join(wiki, folder, slug + '.md'), body);
    index.push(`- [[${slug}]] — ${type}`);
  }
  writeFileSync(path.join(wiki, 'index.md'), index.join('\n') + '\n');
  writeFileSync(path.join(wiki, 'log.md'), '# Log\n\n## [2026-11-01] ingest | seed\n');
}

const pct = (h, p) => h.percentile(p) / 1e6;
const rows = [];
for (let run = 1; run <= 3; run++) {
  const name = `bulk-${run}`;
  build(name, PAGES);
  const h = monitorEventLoopDelay({ resolution: 5 });
  h.enable();
  const t0 = performance.now();
  const r = await scanAndRecord(name, { source: 'background' });
  const ms = performance.now() - t0;
  h.disable();
  rows.push({ run, pages: PAGES, wallMs: Math.round(ms), p50: pct(h, 50).toFixed(1), p99: pct(h, 99).toFixed(1), max: (h.max / 1e6).toFixed(1), recorded: r.recorded });
}
console.table(rows);
rmSync(TMP, { recursive: true, force: true });
