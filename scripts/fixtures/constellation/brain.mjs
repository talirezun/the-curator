/**
 * A SYNTHETIC brain for the Constellation suites (2026-12-05): invented
 * syllable names, no person, no machine, no path. Deterministic for a seed.
 *
 *   syntheticGraph(n, { seed, hubs, perPage })  → { nodes:[{path,title,kind}], edges:[[i,j]] }
 *       clusters, preferential links to a few hubs and a long tail — the shape of
 *       the spike's 5k / 10k brains (median degree ~5, a few hubs far above)
 *   writeSyntheticDomain(domainsDir, name, n, { seed, shared }) → writes a domain
 *       folder the app reads (CLAUDE.md, wiki/{entities,concepts,summaries}),
 *       wikilinked with the app's link forms; `shared` names concept slugs that
 *       also exist in another domain (same-name bridges).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function rand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SYL = ['ka', 'lo', 'mi', 'ne', 'ru', 'ta', 'vo', 'zi', 'pe', 'sa', 'do', 'fu', 'gi', 'ho', 'ju', 'be'];
export function word(r, k = 3) { let s = ''; for (let i = 0; i < k; i++) s += SYL[Math.floor(r() * SYL.length)]; return s; }

export function syntheticGraph(n, { seed = 7, hubs = 6, perPage = [1, 3] } = {}) {
  const r = rand(seed);
  const kinds = ['entity', 'concept', 'summary'];
  const folders = { entity: 'entities', concept: 'concepts', summary: 'summaries' };
  const nodes = [];
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const kind = kinds[i % 3];
    let slug;
    do { slug = word(r, 3) + '-' + i.toString(36); } while (seen.has(slug));
    seen.add(slug);
    nodes.push({ path: `${folders[kind]}/${slug}.md`, title: slug.replace(/-/g, ' '), kind });
  }
  const set = new Set();
  const edges = [];
  const add = (a, b) => {
    if (a === b) return;
    const i = Math.min(a, b), j = Math.max(a, b);
    const k = i * n + j;
    if (set.has(k)) return;
    set.add(k); edges.push([i, j]);
  };
  const clusters = Math.max(1, Math.round(n / 60));
  for (let i = 1; i < n; i++) {
    const c = i % clusters;
    const m = perPage[0] + Math.floor(r() * (perPage[1] - perPage[0] + 1));
    for (let k = 0; k < m; k++) {
      let j;
      if (r() < 0.7) { j = c + clusters * Math.floor(r() * Math.floor(i / clusters + 1)); if (j >= i) j = Math.floor(r() * i); }
      else j = Math.floor(r() * i);
      add(i, j);
    }
    if (i > hubs && r() < 0.35) add(i, Math.floor(r() * hubs));
  }
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { nodes, edges };
}

export function writeSyntheticDomain(domainsDir, name, n, { seed = 11, shared = [], perPage } = {}) {
  const g = syntheticGraph(n, { seed, ...(perPage ? { perPage } : {}) });
  const w = path.join(domainsDir, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(w, f), { recursive: true });
  writeFileSync(path.join(domainsDir, name, 'CLAUDE.md'), `# Domain: ${name}\n`);
  writeFileSync(path.join(w, 'index.md'), '# Index\n');
  writeFileSync(path.join(w, 'log.md'), '# Log\n');
  const base = g.nodes.length;
  for (const s of shared) g.nodes.push({ path: `concepts/${s}.md`, title: s, kind: 'concept' });
  const out = new Map(g.nodes.map((nd) => [nd.path, []]));
  for (const [i, j] of g.edges) out.get(g.nodes[i].path).push(g.nodes[j]);
  // each shared concept is linked from one ordinary page, so it is on the graph
  shared.forEach((_, k) => { if (base > 0) out.get(g.nodes[k % base].path).push(g.nodes[base + k]); });
  const link = (nd) => {
    const slug = nd.path.split('/')[1].slice(0, -3);
    return nd.kind === 'summary' ? `[[summaries/${slug}]]` : `[[${slug}]]`;
  };
  for (const nd of g.nodes) {
    const body = `---\ntype: ${nd.kind}\n---\n\n# ${nd.title}\n\n## Related\n${out.get(nd.path).map((t) => '- ' + link(t)).join('\n')}\n`;
    writeFileSync(path.join(w, nd.path), body);
  }
  return g;
}
