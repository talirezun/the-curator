/**
 * src/brain/agent-proof.js: THE PROOF AFTER CONNECTING (v4.24.0, the owner's decision 20). "Did this agent just read my
 * brain?", answered from the usage log the MCP server already writes (mcp-usage.js: which tool, when, which domain; never
 * a word that was asked or answered). Nothing new is written, and nothing runs while nobody waits for the answer.
 *
 *   { state: 'nothing' }                         no call of this agent since `since`
 *   { state: 'called', at }                      it is connected (it asked which domains there are), and read nothing yet
 *   { state: 'refused', at }                     it asked, and The Curator could not answer
 *   { state: 'read', at, tool, domain, project } it read
 *   someoneElse: true                            a call came that cannot be credited to an agent (said, never guessed)
 */
import { readUsageLinesUnion, VIA_SELF_TEST } from './mcp-usage.js';
import { CLAUDE_APP_ROW, harnessOfSession, isChatAppClient, sessionsFromUsage } from './in-use.js';
import { connectedClaudeRows } from './save-names.js';

/** Calls that read pages, a project or a source. `list_domains` and `get_tags` only say that it is connected. */
export const READS = new Set(['get_index', 'search_wiki', 'search_cross_domain', 'get_node', 'get_connected_nodes', 'get_backlinks', 'get_graph_overview',
  'get_summary', 'get_raw_source', 'get_project_context', 'get_working_state', 'list_projects']);

/** PURE over the log's records. */
export function proofFrom(records, { harness, since, connected = [] }) {
  const list = (records || []).filter((r) => r && r.via !== VIA_SELF_TEST);
  const sessions = new Map(sessionsFromUsage(list.map((r) => (r && typeof r.tool === 'string' ? { ...r, ok: true } : r))).map((s) => [s.sid, s]));
  const whose = (sid) => { const s = sessions.get(sid); if (!s) return null; return isChatAppClient(s.client) ? CLAUDE_APP_ROW : harnessOfSession(s, [], connected); };
  let best = null; let rank = 0; let someoneElse = false;
  for (const r of list) {
    if (typeof r.tool !== 'string') continue;
    const at = Date.parse(r.ts); if (!Number.isFinite(at) || at <= since) continue;
    const who = whose(r.sid);
    if (who !== harness) { if (who === null) someoneElse = true; continue; }
    const good = r.ok !== false && !r.refused;
    const n = good && READS.has(r.tool) ? 3 : good ? 2 : 1;
    if (n > rank || (n === rank && at > best.at)) { rank = n; best = { at, r }; }
  }
  if (!best) return { state: 'nothing', ...(someoneElse ? { someoneElse } : {}) };
  const at = new Date(best.at).toISOString();
  const word = (v) => (typeof v === 'string' && v ? v : null);
  return rank === 3 ? { state: 'read', at, tool: best.r.tool, domain: word(best.r.domain), project: word(best.r.project) } : { state: rank === 2 ? 'called' : 'refused', at };
}

export async function agentProof(harness, since) {
  const u = await readUsageLinesUnion();
  return proofFrom(u.records, { harness, since, connected: await connectedClaudeRows().catch(() => []) });
}
