/**
 * scripts/test-helpers/pinned-world.mjs — the ONE world on disk for the server
 * suites of Select and ask (CN-24): the scaled demo workspace
 * (fixtures/constellation/write-world.mjs, a fixed `today`) plus `zzbig`, a
 * synthetic domain of long pages so the budget loop and the digest pass run.
 * Deterministic; invented words only; nothing personal.
 *
 *   const W = await buildPinnedWorld(domainsDir)
 *   pagesOf(readWikiPages, domain)  → pages sorted by path (readdir order differs by file system)
 *   unpinnedDigests(chat, readWikiPages) → { five: [sha…], seeded: sha, n, digests }
 *       the pre-change pins of the unpinned prompt (test-chat-pinned.js §1)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { writeDemoDomains } from '../demo-domain.mjs';
import { writeConstellationDomains } from '../fixtures/constellation/write-world.mjs';

export const TODAY = new Date('2026-12-06T10:00:00Z');

export function rand(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SYL = ['ka', 'lo', 'mi', 'ne', 'ru', 'ta', 'vo', 'zi', 'pe', 'sa', 'do', 'fu', 'gi', 'ho', 'ju', 'be'];
const word = (r, k = 3) => { let s = ''; for (let i = 0; i < k; i++) s += SYL[Math.floor(r() * SYL.length)]; return s; };

/** zzbig: 60 pages, 2–40 KB each, sectioned (Key Takeaways, Key Facts, tables), linked. */
export function writeBigDomain(domainsDir, name = 'zzbig') {
  const r = rand(4242);
  const w = path.join(domainsDir, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(w, f), { recursive: true });
  mkdirSync(path.join(domainsDir, name, 'conversations'), { recursive: true });
  writeFileSync(path.join(domainsDir, name, 'CLAUDE.md'), '# Domain: Big Pages\n\nSynthetic long pages.\n');
  writeFileSync(path.join(w, 'log.md'), '# Log\n');
  const topics = ['koji', 'cellar', 'brine', 'miso', 'starter', 'barrel', 'culture', 'mash'];
  const pages = [];
  for (let i = 0; i < 60; i++) {
    const folder = ['entities', 'concepts', 'summaries'][i % 3];
    const t1 = topics[i % topics.length], t2 = topics[(i * 3 + 1) % topics.length];
    const slug = `${word(r, 2)}-${t1}-${t2}-${i}`;
    pages.push({ folder, slug, title: `${word(r, 2)[0].toUpperCase()}${word(r, 2)} ${t1} and ${t2} ${i}`, t1, t2 });
  }
  const rows = [];
  pages.forEach((p, i) => {
    const size = 2000 + Math.floor(Math.pow(r(), 2) * 38000);
    const lines = [`---\ntype: ${p.folder.slice(0, -1)}\ncreated: 2026-11-${String(1 + (i % 28)).padStart(2, '0')}\n---\n# ${p.title}\n`];
    lines.push(`The ${p.t1} page ${i} opens with what it is about: ${p.t1}, ${p.t2} and their ${word(r)} uses.\n`);
    let n = 0;
    while (lines.join('\n').length < size) {
      const h = ['## Key Takeaways', '## Key Facts', `## ${word(r)} ${p.t1}`, `## On ${p.t2}`, '## Notes'][n % 5];
      lines.push(h);
      const k = 3 + Math.floor(r() * 8);
      for (let q = 0; q < k; q++) {
        const kind = r();
        if (kind < 0.5) lines.push(`- ${word(r)} ${p.t1} ${word(r)} fact ${q}: ${Math.floor(r() * 1000)} units of ${word(r)} in ${1990 + Math.floor(r() * 35)}.`);
        else if (kind < 0.8) lines.push(`${word(r)} ${word(r)} ${p.t2} ${word(r)} ${word(r)} ${p.t1} ${word(r)} ${word(r)} ${word(r)} ${word(r)} ${word(r)}.`);
        else lines.push(`| ${word(r)} | ${Math.floor(r() * 99)} | ${p.t2} |`);
      }
      const j = Math.floor(r() * pages.length);
      if (j !== i) lines.push(`- See [[${pages[j].folder === 'summaries' ? 'summaries/' : ''}${pages[j].slug}]]`);
      lines.push('');
      n++;
    }
    writeFileSync(path.join(w, p.folder, p.slug + '.md'), lines.join('\n') + '\n');
    rows.push(`| [[${p.folder === 'summaries' ? 'summaries/' : ''}${p.slug}]] | ${p.folder} | ${p.title}. |`);
  });
  writeFileSync(path.join(w, 'index.md'), '# Big Pages — Index\n\n| Page | Type | Summary |\n|---|---|---|\n' + rows.join('\n') + '\n');
  return pages.map((p) => `${p.folder}/${p.slug}.md`);
}

export function buildPinnedWorld(domainsDir, { mirror = false } = {}) {
  writeDemoDomains(domainsDir, { now: new Date('2026-12-01T09:00:00Z') });
  const w = writeConstellationDomains(domainsDir, { scale: 0.3, today: TODAY, mirror });
  const big = writeBigDomain(domainsDir);
  return { ...w, big };
}

export async function pagesOf(readWikiPages, domain) {
  return (await readWikiPages(domain))
    .map((p) => ({ path: p.path.split(path.sep).join('/'), content: p.content }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export const FIVE = [
  ['fermentation', 'What do my notes say about wild koji and miso?', [], 'balanced'],
  ['fermentation', 'List every brewery in my notes', [], 'concise'],
  ['early-computing', 'Should I read about the Analytical Engine or ENIAC first?', [], 'comprehensive'],
  ['ocean-science', 'tell me more about it', [{ role: 'user', content: 'How does the Marine Food Web relate to the Climate Signal?' }, { role: 'assistant', content: 'They connect through plankton [source: concepts/marine-food-web.md].' }], 'balanced'],
  ['zzbig', 'What do the koji and cellar pages say about brine?', [], 'balanced'],
];
export const SEEDED_DOMAINS = ['early-computing', 'night-sky', 'fermentation', 'ocean-science', 'urban-design', 'sound-studies', 'zzbig'];

const sha = (s) => createHash('sha256').update(s).digest('hex');

/** The unpinned prompt and retrieval, digested (what §1 pins). */
export async function unpinnedDigests(chat, readWikiPages) {
  const five = [];
  for (const [d, q, h, st] of FIVE) five.push(sha(chat.__testing.buildPrompt(d, await pagesOf(readWikiPages, d), h, q, st)));
  const r = rand(20261206);
  const acc = createHash('sha256');
  let n = 0, digests = 0, limited = 0;
  for (const d of SEEDED_DOMAINS) {
    const pages = await pagesOf(readWikiPages, d);
    const words = [...new Set(pages.flatMap((p) => ((p.content.match(/^# (.+)$/m) || ['', ''])[1]).split(/\s+/)).filter((x) => x.length > 3))].sort();
    for (let i = 0; i < (d === 'zzbig' ? 40 : 12); i++) {
      const k = 1 + Math.floor(r() * 4);
      const q = Array.from({ length: k }, () => words[Math.floor(r() * words.length)]).join(' ') + (i % 3 === 0 ? '?' : '');
      const res = chat.selectRelevantPages(pages, q);
      digests += res.selected.filter((e) => e.digest).length;
      if (res.budgetLimited) limited++;
      acc.update(JSON.stringify([q, res.selected.map((e) => [e.page.path, e.page.content.length, !!e.priority, e.score, e.digest ? e.digest.fullChars : 0]),
        res.contentBytes, res.budgetLimited, res.budgetNotable, res.budgetNotableReason, res.scoredCount, res.pivotCount, res.pivotSlugs, res.digestCount ?? null]));
      acc.update(sha(chat.__testing.buildPrompt(d, pages, [], q, 'balanced')));
      n++;
    }
  }
  return { five, seeded: acc.digest('hex'), n, digests, limited };
}
