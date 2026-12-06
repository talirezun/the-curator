/**
 * scripts/fixtures/constellation/write-world.mjs — THE SCALED DEMO WORKSPACE ON
 * DISK, for the Map's browser suites and the acceptance screens (integration,
 * 2026-12-05).
 *
 * world.mjs builds the map's synthetic brain as ROUTE ANSWERS (layouts, paths)
 * for the rendering suite's fixed picture. This writes the SAME brain as real
 * wiki pages — frontmatter, a "# Title", body lines with `[[links]]`, an
 * index.md and a log.md per domain — so the app's OWN routes (package A's
 * graph, layout job, Connect and landmarks) read it like any brain. Every
 * edge of the world becomes one link, written so the reader's ONE link rule
 * resolves it: a bare `[[slug]]` for an entity or a concept, `[[summaries/slug]]`
 * for a summary.
 *
 * The demo's two domains are written first by scripts/demo-domain.mjs (the
 * caller does that, with its workspace); this adds the world's extra pages to
 * them (an existing page is never overwritten) and writes the four invented
 * domains whole. Invented words only; nothing personal.
 *
 *   writeConstellationDomains(domainsDir, { scale, today, mirror })
 *       → { domains: [{slug, pages, written}], total, world, selfLink, mirror }
 *
 * THE ONE WORLD of Select and ask / Layers / Keep (CN-24…26, 2026-12-06) adds:
 *   · `created:` front matter SPREAD over this week / this month / older /
 *     missing / malformed (createdFor: a fixed bucket per page path, the dates
 *     counted back from `today` — default the real current day, so "Added
 *     recently" in a browser run reads this week as this week);
 *   · pages nothing links to (Health's orphans), and ONE page whose only link in
 *     is its own self-link (`selfLink`): Health counts that as a link in, the map's
 *     graph does not, so the two rules are told apart on the same page;
 *   · `mirror: true` writes a small read-only Shared Brain mirror
 *     (`shared-cellar-circle`, CLAUDE.md `readonly: true`). OPT-IN: it adds a
 *     domain to the ring (every landmark moves), so a suite that pins ring
 *     positions or "All 6 domains" keeps the six unless it asks for the mirror.
 */
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildConstellationWorld } from './world.mjs';
import { writeSyntheticDomain } from './brain.mjs';

const slugOf = (p) => p.split('/').pop().replace(/\.md$/, '');
const linkTo = (p) => (p.startsWith('summaries/') ? '[[summaries/' + slugOf(p) + ']]' : '[[' + slugOf(p) + ']]');
const KIND_FOLDER = { entity: 'entities', concept: 'concepts', summary: 'summaries' };
const MUCH_LINKED = { 'ocean-science': [['Marine Food Web', 135], ['Climate Signal', 131], ['Ocean Circulation', 130]] };

/** FNV-1a over a string: a fixed number per page path (no randomness). */
function fnv(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
const DAY = 86_400_000;
const ymd = (d) => d.toISOString().slice(0, 10);

/**
 * A page's `created:` value, or null for none. Buckets by path: 8% this week
 * (0–6 days before `today`), 12% this month (8–29 days), 65% older (31–900 days),
 * 10% missing, 5% malformed (a non-date or an impossible one). The same path
 * always lands in the same bucket, so counts are stable for a given `today`.
 */
export function createdFor(pagePath, today = new Date()) {
  const h = fnv(pagePath);
  const b = h % 100;
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const r = (h >>> 8) % 1000;
  if (b < 8) return ymd(new Date(t - (r % 7) * DAY));
  if (b < 20) return ymd(new Date(t - (8 + (r % 22)) * DAY));
  if (b < 85) return ymd(new Date(t - (31 + (r % 870)) * DAY));
  if (b < 95) return null;
  return ['2026-13-45', 'soon', '12/03/2026', '2026-02-30'][r % 4];
}

function pageBody(node, links, created) {
  const fm = ['---', 'type: ' + node.kind];
  if (node.kind === 'summary') fm.push('source: ' + slugOf(node.path) + '.md', ...(created ? ['date: ' + created] : []));
  fm.push('tags: [demo, type/' + node.kind + ']', ...(created ? ['created: ' + created] : []), '---', '');
  const lines = ['# ' + node.title, '', '## Key Facts', '- A synthetic page of the scaled demo workspace.'];
  if (links.length) lines.push('', '## Related', ...links.map((l) => '- ' + l));
  return fm.join('\n') + lines.join('\n') + '\n';
}

/**
 * Write the world's domains as wiki pages under `domainsDir`. The demo's two
 * domains must already exist there (demo-domain.mjs); their pages are kept.
 */
export function writeConstellationDomains(domainsDir, { scale = 0.3, seed = 11, now = new Date('2026-12-01T09:00:00Z'), today = new Date(), mirror = false } = {}) {
  const W = buildConstellationWorld({ scale, seed });
  const created = now.toISOString().slice(0, 10);
  const out = [];
  let total = 0;
  let selfLink = null;
  for (const lm of W.landmarks.domains) {
    const L = W.layout(lm.domain);
    const base = path.join(domainsDir, lm.domain);
    const wiki = path.join(base, 'wiki');
    for (const sub of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, sub), { recursive: true });
    mkdirSync(path.join(base, 'raw'), { recursive: true });
    mkdirSync(path.join(base, 'conversations'), { recursive: true });
    const fresh = !existsSync(path.join(base, 'CLAUDE.md'));
    if (fresh) {
      writeFileSync(path.join(base, 'CLAUDE.md'), '# Domain: ' + lm.label + '\n\nA synthetic domain of the scaled demo workspace.\n\n## Scope\nInvented ' +
        lm.label.toLowerCase() + ' notes.\n');
    }
    // links: each edge once, written on its first page
    const out2 = Array.from({ length: L.nodes.length }, () => []);
    for (const [i, j] of L.edges) out2[i].push(linkTo(L.nodes[j].path));
    // the mockups' much-linked pages (c6: "linked from 135 / 131 / 130 pages"):
    // that many other pages of the domain link TO them
    for (const [title, count] of MUCH_LINKED[lm.domain] || []) {
      const t = L.nodes.findIndex((nd) => nd.title === title);
      if (t < 0) continue;
      const link = linkTo(L.nodes[t].path);
      let added = 0;
      for (let i = 20; i < L.nodes.length && added < count; i++) {
        if (i === t || out2[i].includes(link)) continue;
        out2[i].push(link); added++;
      }
    }
    // ONE self-link (fermentation): the first entity past the mockups' fixed
    // pages that nothing else links to links to itself, and to nothing else new.
    if (lm.domain === 'fermentation') {
      const linkedIn = new Set();
      out2.forEach((ls) => ls.forEach((l) => linkedIn.add(l)));
      const k = L.nodes.findIndex((nd, i) => i >= 20 && nd.kind === 'entity' && !linkedIn.has(linkTo(nd.path)));
      if (k >= 0) { out2[k].push(linkTo(L.nodes[k].path)); selfLink = { domain: lm.domain, path: L.nodes[k].path }; }
    }
    const rows = [];
    let written = 0;
    L.nodes.forEach((nd, i) => {
      if (!KIND_FOLDER[nd.kind]) return;
      const file = path.join(wiki, nd.path);
      if (existsSync(file)) return; // a demo page: kept as it is
      writeFileSync(file, pageBody(nd, out2[i], createdFor(lm.domain + ':' + nd.path, today)));
      written++;
      rows.push('| ' + linkTo(nd.path) + ' | ' + nd.kind + ' | ' + nd.title.replace(/\|/g, '/') + '. |');
    });
    if (fresh) {
      writeFileSync(path.join(wiki, 'index.md'), '# ' + lm.label + ' — Index\n\n| Page | Type | Summary |\n|---|---|---|\n' + rows.join('\n') + '\n');
      writeFileSync(path.join(wiki, 'log.md'), '# Log\n\n## [' + created + '] ingest | scaled demo domain generated\n\n- ' + written + ' pages.\n');
    } else if (rows.length) {
      // the demo domain's index gains the added rows
      appendFileSync(path.join(wiki, 'index.md'), rows.join('\n') + '\n');
    }
    total += L.nodes.length;
    out.push({ slug: lm.domain, pages: L.nodes.length, written });
  }
  let mirrorOut = null;
  if (mirror) {
    // A small Shared Brain mirror, read-only by its own CLAUDE.md (the flag
    // files.js isDomainReadonly reads). Its pages carry no `created:`.
    const slug = 'shared-cellar-circle';
    const g = writeSyntheticDomain(domainsDir, slug, 60, { seed: 23, shared: ['koji-culture'] });
    writeFileSync(path.join(domainsDir, slug, 'CLAUDE.md'),
      '---\nreadonly: true\n---\n# Domain: Cellar Circle\n\nA synthetic Shared Brain mirror of the scaled demo workspace.\n');
    mkdirSync(path.join(domainsDir, slug, 'conversations'), { recursive: true });
    total += g.nodes.length;
    mirrorOut = { slug, pages: g.nodes.length };
    out.push({ slug, pages: g.nodes.length, written: g.nodes.length });
  }
  return { domains: out, total, world: W, selfLink, mirror: mirrorOut };
}
