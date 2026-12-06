#!/usr/bin/env node
/**
 * test-constellation-facts.js — the map's page facts for Layers (CN-25,
 * 2026-12-06): "Added recently" and "Nothing links here".
 *
 *   §1 DATES (T12): `created` comes ONLY from front matter that is a real date —
 *      cross-checked against an independent parse of every page file of the ONE
 *      world (this week / this month / older / missing / malformed); a page with
 *      no date stays undated however new its file is (never a file time).
 *   §2 HEALTH'S ORPHANS (T22): healthOrphans(entries) = health.js scanWiki's
 *      orphans, page for page and in order, on every world domain, on the
 *      world's self-link page, and on a fixture of the rule's corners: a
 *      self-link (counts as a link in), a [[summaries/x]] reaching entities/x by
 *      slug (Health's collision), a summary (never an orphan), a link in code
 *      (does not count), a table alias `[[x\|y]]`, a source under .trash (not
 *      scanned), index.md (not a page).
 *   §3 THE ROUTE: GET /api/constellation/:domain/facts → 200 with an ETag, 304
 *      on If-None-Match, 404 unknown-domain.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, utimesSync } from 'node:fs';
import path from 'node:path';
import { startHarness } from './test-helpers/pinned-harness.mjs';
import { TODAY } from './test-helpers/pinned-world.mjs';

const H = await startHarness({ mirror: true });
const { factsFromEntries, healthOrphans, realDate } = await import('../src/brain/constellation-facts.js');
const { readWikiLinkIndex, __clearWikiReadCache } = await import('../src/brain/wiki-read.js');
const { scanWiki } = await import('../src/brain/health.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 600) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const DOMAINS = readdirSync(H.DOM).filter((d) => !d.startsWith('.')).sort();

section('§1 dates come only from front matter, and only real ones');
{
  for (const [v, want] of [['2026-11-14', '2026-11-14'], ['2026-11-14T10:00:00Z', '2026-11-14'], ['2026-02-30', null], ['2026-13-45', null], ['soon', null], ['12/03/2026', null], ['', null], [undefined, null], ['2024-02-29', '2024-02-29'], ['2025-02-29', null]]) {
    ok(realDate(v) === want, `realDate(${JSON.stringify(v)}) → ${want}`, realDate(v));
  }
  let week = 0, month = 0, older = 0;
  for (const d of DOMAINS) {
    const idx = await readWikiLinkIndex(d);
    const f = factsFromEntries(idx.entries);
    // independent: parse every page file's own front matter
    const want = { created: {}, undated: 0, malformed: 0 };
    for (const folder of ['entities', 'concepts', 'summaries']) {
      let names = [];
      try { names = readdirSync(path.join(H.DOM, d, 'wiki', folder)).filter((n) => n.endsWith('.md')).sort(); } catch { names = []; }
      for (const n of names) {
        const t = readFileSync(path.join(H.DOM, d, 'wiki', folder, n), 'utf8');
        const fm = t.startsWith('---') ? t.slice(3, t.indexOf('\n---', 3)) : '';
        const m = /^created:\s*(.*)$/m.exec(fm);
        const v = m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
        if (!v) { want.undated++; continue; }
        const t0 = new Date(v + 'T00:00:00Z');
        const ok2 = /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(t0.getTime()) && t0.toISOString().slice(0, 10) === v;
        if (ok2) want.created[`${folder}/${n}`] = v; else want.malformed++;
      }
    }
    const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    ok(sorted(f.created) === sorted(want.created) && f.undated === want.undated && f.malformed === want.malformed,
      `★ ${d}: created / undated / malformed = the files' own front matter`, `${JSON.stringify([Object.keys(f.created).length, f.undated, f.malformed])} vs ${JSON.stringify([Object.keys(want.created).length, want.undated, want.malformed])}`);
    for (const v of Object.values(f.created)) {
      const age = (Date.parse(TODAY.toISOString().slice(0, 10)) - Date.parse(v)) / 86_400_000;
      if (age < 7) week++; else if (age < 30) month++; else older++;
    }
  }
  ok(week > 0 && month > 0 && older > 0, 'CONTROL: the world spreads its dates over this week, this month and older', JSON.stringify({ week, month, older }));
  const all = await Promise.all(DOMAINS.map(async (d) => factsFromEntries((await readWikiLinkIndex(d)).entries)));
  ok(all.some((f) => f.undated > 0) && all.some((f) => f.malformed > 0), 'CONTROL: and has undated and malformed pages');
  // a brand-new FILE with no created: stays undated
  const fresh = path.join(H.DOM, 'fermentation', 'wiki', 'entities', 'zz-fresh-no-date.md');
  writeFileSync(fresh, '---\ntype: entity\n---\n# Fresh\n');
  const now = new Date(); utimesSync(fresh, now, now);
  __clearWikiReadCache('fermentation');
  const f2 = factsFromEntries((await readWikiLinkIndex('fermentation')).entries);
  ok(!('entities/zz-fresh-no-date.md' in f2.created), '★ a page with no created: is undated however new its file (never a file time)');
}

section('§2 Health\'s orphans, by Health\'s own scan');
{
  for (const d of DOMAINS) {
    __clearWikiReadCache(d);
    const mine = healthOrphans((await readWikiLinkIndex(d)).entries);
    const theirs = (await scanWiki(d)).orphans.map((o) => o.path);
    ok(JSON.stringify(mine) === JSON.stringify(theirs), `★ ${d}: healthOrphans = scanWiki's orphans (${theirs.length})`, `${mine.length} vs ${theirs.length}: ${JSON.stringify(mine.filter((x) => !theirs.includes(x)).slice(0, 3))} / ${JSON.stringify(theirs.filter((x) => !mine.includes(x)).slice(0, 3))}`);
  }
  const sl = H.world.selfLink;
  const ferm = healthOrphans((await readWikiLinkIndex(sl.domain)).entries);
  ok(sl && !ferm.includes(sl.path), '★ the world\'s self-linked page is NOT an orphan (Health counts its own link)', sl && sl.path);
  const total = (await Promise.all(DOMAINS.map(async (d) => healthOrphans((await readWikiLinkIndex(d)).entries).length))).reduce((a, b) => a + b, 0);
  ok(total > 0, 'CONTROL: the world has orphans', total);

  // the rule's corners
  const Z = 'zzorphans';
  const w = path.join(H.DOM, Z, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries', '.trash', 'notes']) mkdirSync(path.join(w, f), { recursive: true });
  writeFileSync(path.join(H.DOM, Z, 'CLAUDE.md'), '# Domain: Orphan corners\n');
  writeFileSync(path.join(w, 'index.md'), '# Index\n\n- [[from-index-only]]\n');
  writeFileSync(path.join(w, 'log.md'), '# Log\n');
  const page = (p, body) => writeFileSync(path.join(w, p), `---\ntype: x\n---\n# ${p}\n\n${body}\n`);
  page('entities/self-only.md', 'Only myself: [[self-only]].');
  page('entities/collide.md', 'Nobody links me by my folder.');
  page('summaries/collide.md', 'A summary with the same slug.');
  page('summaries/source.md', 'Links [[summaries/collide]] and [[linked]].');
  page('entities/linked.md', 'Linked from the source.');
  page('concepts/in-code-only.md', 'Nothing.');
  page('concepts/from-table.md', 'Nothing.');
  page('entities/from-trash-only.md', 'Nothing.');
  page('entities/from-index-only.md', 'Nothing.');
  page('entities/from-notes.md', 'Nothing.');
  page('summaries/lonely-summary.md', 'Nobody links a summary, and it is never an orphan.');
  page('concepts/carrier.md', 'Code: `[[in-code-only]]`\n\n```\n[[in-code-only]]\n```\n\n| a | b |\n|---|---|\n| [[from-table\\|alias]] | 1 |\n');
  writeFileSync(path.join(w, '.trash', 'old.md'), '[[from-trash-only]]\n');
  writeFileSync(path.join(w, 'notes', 'loose.md'), '[[from-notes]]\n');
  __clearWikiReadCache(Z);
  const mine = healthOrphans((await readWikiLinkIndex(Z)).entries);
  const theirs = (await scanWiki(Z)).orphans.map((o) => o.path);
  ok(JSON.stringify(mine) === JSON.stringify(theirs), '★ the corners: healthOrphans = scanWiki\'s orphans', `${JSON.stringify(mine)} vs ${JSON.stringify(theirs)}`);
  ok(!mine.includes('entities/self-only.md'), 'a self-link counts as a link in');
  ok(!mine.includes('entities/collide.md'), '[[summaries/collide]] reaches entities/collide by slug (Health\'s collision)');
  ok(!mine.some((p) => p.startsWith('summaries/')), 'a summary is never an orphan');
  ok(mine.includes('concepts/in-code-only.md'), 'a link in code does not count');
  ok(!mine.includes('concepts/from-table.md'), 'a table alias [[x\\|y]] counts');
  ok(mine.includes('entities/from-trash-only.md'), 'a source under .trash is not scanned');
  ok(mine.includes('entities/from-index-only.md'), 'index.md is not a page');
  ok(!mine.includes('entities/from-notes.md'), 'a loose note outside the three folders is a source');
  ok(mine.includes('concepts/carrier.md') && mine.includes('concepts/in-code-only.md'), 'CONTROL: the plain orphans are there');
}

section('§3 the route');
{
  const r = await H.get('/constellation/fermentation/facts');
  ok(r.status === 200 && r.json && r.json.domain === 'fermentation' && typeof r.json.key === 'string' && r.etag === `"${r.json.key}"`, '200 with key = ETag', r.text.slice(0, 200));
  ok(JSON.stringify(Object.keys(r.json)) === '["domain","key","created","undated","malformed","orphans"]', 'the body\'s keys', JSON.stringify(Object.keys(r.json || {})));
  const again = await H.get('/constellation/fermentation/facts', { 'If-None-Match': r.etag });
  ok(again.status === 304, '304 on If-None-Match');
  const no = await H.get('/constellation/no-such-domain/facts');
  ok(no.status === 404 && no.json.code === 'unknown-domain', '404 unknown-domain');
}

await H.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
