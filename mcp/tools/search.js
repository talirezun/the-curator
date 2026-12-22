import { buildGraph } from '../graph.js';
import { isValidDomain } from '../util.js';
import { rankNodes, displayScore } from '../search-score.js';
import { excerptFor, exactLines } from '../../src/brain/detail-lookup.js';

/** How long a result's excerpt is, at most; the phone's reader (cloud-index-read.js) uses the same. */
const EXCERPT_MAX = 280;

export const searchWikiDefinition = {
  name: 'search_wiki',
  description:
    'Full-text search across a domain\'s wiki. Returns ranked results enriched with ' +
    'each page\'s tags, outgoing link count, and backlink count — so you can ' +
    'prioritise hub nodes (highly connected pages) over isolated ones. A query word ' +
    'matches whole words, and (4+ letters) the start of a word at lower weight, so ' +
    '"encrypt" finds "encryption"; a version such as 0.4.11 or gpt-5.6 is one term; ' +
    'a rare word counts for more than a common one, ' +
    'repeats count less each time, and a page whose slug or title is the query ' +
    'ranks first. Each result\'s excerpt is the page\'s own line that best answers the ' +
    'query (1,000 finds 1.000, 12% finds 12 percent, 2026-11-08 finds 8 November 2026).',
  inputSchema: {
    type: 'object',
    properties: {
      query:       { type: 'string', description: 'Search query (keywords)' },
      domain:      { type: 'string', description: 'Domain slug' },
      max_results: { type: 'number', description: 'Max results (default 10)' },
    },
    required: ['query', 'domain'],
  },
};

export async function searchWikiHandler({ query, domain, max_results = 10 }, storage) {
  if (!isValidDomain(domain)) return `Invalid domain name "${domain}". Use list_domains.`;
  const graph = await buildGraph(domain, storage);
  if (graph.nodes.size === 0) return `No wiki pages found in domain "${domain}".`;

  if (!query.trim()) return 'Empty query.';

  // rankNodes returns the hits already ordered (exact name, then the unrounded
  // score, then page order); they are not re-sorted on the rounded score.
  const hits = rankNodes(graph.nodes.values(), query);
  const top = hits.slice(0, max_results).map(({ node, score }) => ({
    slug: node.slug,
    path: node.path,
    type: node.type,
    tags: node.tags,
    score: displayScore(score),
    outgoing_count: node.outgoing.length,
    backlink_count: node.backlinks.length,
    excerpt: excerptFor(node.body, query, EXCERPT_MAX),
  }));
  // A query that asks for a detail also gets the lines that hold it, from every
  // page and the sources' kept texts, in the order Ask reads them (absent when none). The phone's search has the excerpts only:
  // this reads every page, which a free Worker cannot, so the shared description does not promise it.
  const exact = await exactLines(domain, query, graph.nodes.values());

  return {
    query,
    domain,
    total_matches: hits.length,
    returned: top.length,
    results: top,
    ...(exact.lines.length ? { exact_lines: exact.lines, ...(exact.more ? { more_exact_lines: exact.more } : {}) } : {}),
    // the query's figures, dates, identifiers and quoted phrases that certainly stand on no page and in no kept text
    ...(exact.absent.length ? { on_no_page: exact.absent } : {}),
  };
}

