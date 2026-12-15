// views/setup/flows/page-door.js — THE FLOWS THAT STAY ON THEIR PAGE FOR NOW
// (v4.17.0, F; contract §1.1 Tier 2 + A24).
//
// A24: Setup guides and opens the real place; the work happens on the page
// that owns it. Until the orchestrator moves a Tier-2 flow into Setup
// (contract S21–S24, A5), its door opens that page's own control — no
// half-moved flow, no dead door. `first-source` is the A24 rule itself: the
// domain's Add tab (the existing ingest, unchanged).

/** flow id → the page door the wire opens ({page, ...}). Pure. */
export function pageDoorOf(flowId, args) {
  const a = args || {};
  switch (flowId) {
    case 'api-key': return { page: 'settings', section: 'providers' };
    case 'knowledge-folder': return { page: 'settings', section: 'storage' };   // review m3: the Knowledge folder tab's id
    case 'new-domain': return { page: 'domains', create: true };
    case 'first-source': return { page: 'domains', domain: a.domain || null, add: true };
    case 'new-project': return { page: 'new-project', domain: a.domain || null };
    case 'sb-join': case 'sb-start': return { page: 'team', door: flowId === 'sb-join' ? 'join' : 'start' };
    case 'sb-invite': case 'sb-token': case 'sb-rotate': case 'sb-leave': return { page: 'team', id: a.id || null };
    case 'backup-token': case 'backup-disconnect': return { page: 'backup', drawer: 'connection' };
    case 'read-token': return { page: 'project', domain: a.domain, project: a.project };
    // v4.19.0: a joined Team project's own page; `plan`: at the request to plan its tasks.
    case 'project': return { page: 'project', domain: a.domain, project: a.project, ...(a.plan === true ? { plan: true } : {}) };
    default: return null;
  }
}
export const PAGE_DOOR_FLOWS = Object.freeze(['api-key', 'knowledge-folder', 'new-domain', 'first-source', 'new-project', 'sb-join', 'sb-start', 'sb-invite',
  'sb-token', 'sb-rotate', 'sb-leave', 'backup-token', 'backup-disconnect', 'read-token']);
