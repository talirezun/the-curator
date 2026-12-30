/**
 * mcp/shared-label.js — v4.24.0: whose words a wiki answer holds.
 *
 * A copy of a Shared Brain (`shared-<name>`, or a domain whose CLAUDE.md says
 * `readonly: true`) is written by OTHER PEOPLE. The memory layer has always
 * said so of a project in it (context-framing.js, authority `mirror`); a wiki
 * page of it reached an agent as if the owner had written it. Every answer
 * that reads a wiki now says it, before the text and in the same answer:
 *
 *   · a text answer (get_node, get_index, get_summary …) starts with the line;
 *   · an object answer has `written_by` as its FIRST field, before any page text;
 *   · an answer over several domains says it on each hit from such a copy.
 *
 * An answer about the person's own domain is byte-identical to before.
 * Applied at the one dispatch (mcp/tools/index.js), so no tool can forget it.
 * Every tool stands in exactly one of the two lists below
 * (scripts/test-edges-v4240.js §3).
 * Nothing here writes to stdout.
 */
import { isValidDomain } from './util.js';
import { withAppsLabel, withCloudLabel } from '../src/brain/cloud-brain.js';
import { SHARED_LABEL, isSharedCopy, isFromApps as isFromAppsDomain } from '../src/brain/brain-label.js';

export { SHARED_LABEL };

/** Tools whose answer holds a wiki's own words. */
export const LABELLED = new Set([
  'get_index', 'get_graph_overview', 'get_tags', 'search_wiki', 'search_cross_domain', 'get_node', 'get_connected_nodes',
  'get_backlinks', 'get_summary', 'get_raw_source', 'scan_wiki_health', 'fix_wiki_issue', 'scan_semantic_duplicates', 'get_health_dismissed',
]);

/** Tools that need no label here, and why. */
export const NOT_LABELLED = Object.freeze({
  list_domains: 'names and the folder only',
  get_working_state: 'labels its own texts (context-framing.js)',
  list_projects: 'labels its own texts (context-framing.js)',
  get_project_context: 'labels its own texts (context-framing.js)',
  compile_to_wiki: 'refused on such a copy',
  dismiss_wiki_issue: 'refused on such a copy',
  undismiss_wiki_issue: 'refused on such a copy',
  save_working_state: 'refused on such a copy',
  save_project_brief: 'refused on such a copy',
  save_foundation: 'refused on such a copy',
  save_spec: 'refused on such a copy',
  propose_start: 'refused on such a copy',
  get_start: 'the list an agent of this computer sent; no page',
});

const PROJECT_TOOLS = ['get_project_context', 'get_working_state', 'list_projects'];

/** Is this domain other people's text? Ask isValidDomain before looking on disk: an agent can send `../x`. */
export async function isOthersText(domain) {
  return isValidDomain(domain) ? isSharedCopy(domain) : false;
}

/** Did agents write this brain through Claude or ChatGPT? Ask isValidDomain before looking on disk: an agent can send `../x`. */
async function isFromApps(domain) {
  return isValidDomain(domain) ? isFromAppsDomain(domain) : false;
}

/** The answer with its label, or the very same answer. Never changes the object it was given. */
export async function labelOthersText(tool, args, result) {
  // Their `content_is_data` is another warning, about every handoff. This one says whose words these are.
  if (PROJECT_TOOLS.includes(tool)) return withAppsLabel(result);
  if (!LABELLED.has(tool) || result === null || result === undefined) return result;
  if (typeof result === 'string') {
    if (args && await isOthersText(args.domain)) return `${SHARED_LABEL}\n\n${result}`;
    return args && await isFromApps(args.domain) ? withCloudLabel(result) : result;
  }
  if (typeof result !== 'object' || Array.isArray(result)) return result;
  const domain = typeof result.domain === 'string' ? result.domain : args && args.domain;
  if (domain !== undefined && await isOthersText(domain)) return { written_by: SHARED_LABEL, ...result };
  // Not the search over all brains: it says it on each hit, for most are the person's own.
  if (tool !== 'search_cross_domain' && await isFromApps(domain)) return withCloudLabel(result);
  if (!Array.isArray(result.results)) return result;
  const known = new Map();
  let any = false;
  const results = [];
  for (const hit of result.results) {
    const d = hit && typeof hit.domain === 'string' ? hit.domain : null;
    if (d !== null && !known.has(d)) known.set(d, await isOthersText(d) ? (h) => ({ written_by: SHARED_LABEL, ...h }) : await isFromApps(d) ? (h) => withCloudLabel(h) : null);
    const label = d !== null && known.get(d);
    if (label) { any = true; results.push(label(hit)); } else results.push(hit);
  }
  return any ? { ...result, results } : result;
}
