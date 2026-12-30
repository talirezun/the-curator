/**
 * views/start/client.js: the routes of a start list (/api/start, contract section 5), as this window asks them. No drawing, no timer.
 * Every answer is { status, ok, …the server's }; status 0: no answer at all. Never throws.
 * A press is two requests: a ticket bound to what the page showed (`basis`), and the press that carries nothing but the ticket.
 */
const e = encodeURIComponent;
async function ask(url, method = 'GET', body) {
  try {
    const r = await fetch('/api/start' + url, body === undefined ? { headers: { Accept: 'application/json' } } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    return { ...(j && typeof j === 'object' ? j : {}), ok: r.ok && !!j && j.ok === true, status: r.status };
  } catch { return { ok: false, status: 0 }; }
}
export const readPage = (id) => ask('/' + e(id));
/** what: 'start' | 'finish' | 'undo' */
export const ticketFor = (id, body) => ask('/' + e(id) + '/ticket', 'POST', body);
export const pressTicket = (id, ticket) => ask('/' + e(id) + '/press', 'POST', { ticket });
export const putAway = (id) => ask('/' + e(id) + '/put-away', 'POST', {});
export const keepParent = (path) => ask('/parent', 'PUT', { path });
export const markSeen = (x) => ask('/seen', 'POST', { brain: x.brain, project: x.project, version: x.version });
/** The computer's own folder picker, through the route Setup uses. */
export async function pickFolder() {
  try {
    const r = await (await fetch('/api/config/pick-path', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: 'project' }) })).json();
    if (r && r.ok === true && typeof r.path === 'string' && r.path.trim()) return { ok: true, path: r.path.trim() };
    return { ok: false, cancelled: !!r && r.reason === 'cancelled' };
  } catch { return { ok: false, cancelled: false }; }
}

const NONE = Object.freeze({ lists: [], halfway: [], elsewhere: [] });
const rows = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
let kept = NONE; let flying = null; let without = false;
/** The lists that wait, as last read. */
export const keptStarts = () => kept;
/** Reads them again. → { changed, ok }. A server without the route is asked once per page load; a failed read keeps what was known. */
export function readStarts() {
  if (without) return Promise.resolve({ changed: false, ok: true });
  if (flying) return flying;
  flying = ask('').then((r) => {
    if (r.status === 404) { without = true; return { changed: false, ok: true }; }
    if (!r.ok) return { changed: false, ok: false };
    const next = { lists: rows(r.lists), halfway: rows(r.halfway), elsewhere: rows(r.elsewhere) };
    const changed = JSON.stringify(next) !== JSON.stringify(kept);
    if (changed) kept = next;
    return { changed, ok: true };
  }).finally(() => { flying = null; });
  return flying;
}
