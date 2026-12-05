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
 *   writeConstellationDomains(domainsDir, { scale })  → { domains: [{slug, pages}], total }
 */
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildConstellationWorld } from './world.mjs';

const slugOf = (p) => p.split('/').pop().replace(/\.md$/, '');
const linkTo = (p) => (p.startsWith('summaries/') ? '[[summaries/' + slugOf(p) + ']]' : '[[' + slugOf(p) + ']]');
const KIND_FOLDER = { entity: 'entities', concept: 'concepts', summary: 'summaries' };
const MUCH_LINKED = { 'ocean-science': [['Marine Food Web', 135], ['Climate Signal', 131], ['Ocean Circulation', 130]] };

function pageBody(node, links, created) {
  const fm = ['---', 'type: ' + node.kind];
  if (node.kind === 'summary') fm.push('source: ' + slugOf(node.path) + '.md', 'date: ' + created);
  fm.push('tags: [demo, type/' + node.kind + ']', 'created: ' + created, '---', '');
  const lines = ['# ' + node.title, '', '## Key Facts', '- A synthetic page of the scaled demo workspace.'];
  if (links.length) lines.push('', '## Related', ...links.map((l) => '- ' + l));
  return fm.join('\n') + lines.join('\n') + '\n';
}

/**
 * Write the world's domains as wiki pages under `domainsDir`. The demo's two
 * domains must already exist there (demo-domain.mjs); their pages are kept.
 */
export function writeConstellationDomains(domainsDir, { scale = 0.3, seed = 11, now = new Date('2026-12-01T09:00:00Z') } = {}) {
  const W = buildConstellationWorld({ scale, seed });
  const created = now.toISOString().slice(0, 10);
  const out = [];
  let total = 0;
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
    const rows = [];
    let written = 0;
    L.nodes.forEach((nd, i) => {
      if (!KIND_FOLDER[nd.kind]) return;
      const file = path.join(wiki, nd.path);
      if (existsSync(file)) return; // a demo page: kept as it is
      writeFileSync(file, pageBody(nd, out2[i], created));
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
  return { domains: out, total, world: W };
}
