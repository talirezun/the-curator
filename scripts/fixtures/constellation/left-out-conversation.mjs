// scripts/fixtures/constellation/left-out-conversation.mjs — ONE saved Ask
// conversation whose answer's read record names a page LEFT OUT for space
// (ASK-16; the acceptance pictures' data: 50 read, 8 quoted, 42 not quoted,
// 1 that matched was left out). Retrieval over the synthetic world never
// leaves out a page that outranks one it read, so the browser suites and the
// screen capture seed this answer instead of asking for it (fix round 1, D4).
// Paths and titles come from the world's own layout, so the answer's pages
// are on the map. Nothing here is a provider call or a price measurement.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const LEFT_OUT_CONVERSATION_ID = '7a0c1e52-4b6d-4f3a-9e21-5c8d0b7f1a01';
export const LEFT_OUT_TITLE = 'Which batches stalled in the cold cellar?';

/**
 * Write the conversation into `<domainsDir>/<domain>/conversations/`.
 * `world` is writeConstellationDomains(...).world. Returns { id, title,
 * quoted: [{path,title}], leftOut: {path,title} }.
 */
export function writeLeftOutConversation(domainsDir, world, { domain = 'fermentation', now = new Date() } = {}) {
  const nodes = world.layout(domain).nodes.filter((n) => n && typeof n.path === 'string' && n.title);
  if (nodes.length < 52) throw new Error('left-out conversation: the domain has too few pages');
  const quoted = nodes.slice(0, 8);
  const others = nodes.slice(8, 50);
  const left = nodes[50];
  const read = [...quoted, ...others];
  const content = 'The batches that stalled all sat in the cold cellar. ' +
    quoted.map((n, k) => (k % 3 === 0 ? '\n\n' : ' ') + n.title + ' says so [source: ' + n.path + '].').join('');
  const at = new Date(now.getTime() - 5 * 60_000).toISOString();
  const msg = {
    role: 'assistant', content,
    citations: quoted.map((n) => n.path),
    citationTitles: Object.fromEntries(quoted.map((n) => [n.path, n.title])),
    citedPages: quoted.map((n) => n.path),
    provider: 'gemini', model: 'gemini-3.5-flash-lite',
    usage: { inputTokens: 12343, outputTokens: 426, cachedReadTokens: 0, cacheWriteTokens: 0 },
    priced: { free: false, inPerM: 0.1, outPerM: 0.4, costUsd: 0.0014, at },
    elapsedMs: 1900,
    project: null,
    read: {
      intent: 'decision', pages: 50, pageChars: 18405, pageBudget: 60000, maxPages: 50, digests: 0, budgetLimited: true,
      cataloguePages: 169, catalogueChars: 12000, catalogueBudget: 12000, catalogueCut: true,
      budgetNotable: true, budgetNotableReason: 'outranked', historyMessages: 0, historyChars: 0, projectChars: 0,
      leftOut: [{ path: left.path }], leftOutCount: 1, historyMax: 20,
    },
    readPaths: read.map((n) => n.path),
    readTitles: Object.fromEntries([...read, left].map((n) => [n.path, n.title])),
  };
  const conv = {
    domain, id: LEFT_OUT_CONVERSATION_ID, title: LEFT_OUT_TITLE,
    createdAt: new Date(now.getTime() - 6 * 60_000).toISOString(), updatedAt: at,
    messages: [{ role: 'user', content: LEFT_OUT_TITLE }, msg],
  };
  const dir = path.join(domainsDir, domain, 'conversations');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, LEFT_OUT_CONVERSATION_ID + '.json'), JSON.stringify(conv, null, 2));
  return { id: LEFT_OUT_CONVERSATION_ID, title: LEFT_OUT_TITLE, quoted: quoted.map((n) => ({ path: n.path, title: n.title })), leftOut: { path: left.path, title: left.title } };
}
