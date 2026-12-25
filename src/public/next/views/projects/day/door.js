// views/projects/day/door.js — THE ONE WAY INTO THE DAY VIEW (v4.24.1): `openDayView` opens it over the page one stands on.
// The view itself (wire.js) is loaded at the first press.
//
// THE PROJECT'S OWN PAGE adds what only it can do (its tasks at a time, deleting a handoff, earlier work): `setDayPage`.

var pageHooks;   // `var`: the pages import each other in a circle
var goProject;
/** hooks() → { domain, project, tasksAt?(at), remove?(stream, all: pressed under an older one), removeLabel (the latest one's), older?: how many, openOlder?(back) } or null; `open(domain, project)` goes to a project. */
export function setDayPage(hooks, open) { pageHooks = hooks; if (open) goProject = open; }
export function pageOf(domain, project) {
  let p = null;
  try { p = typeof pageHooks === 'function' ? pageHooks() : null; } catch { p = null; }
  return p && p.domain === domain && p.project === project ? p : null;
}
export function openProjectAt(domain, project) { if (typeof goProject === 'function') goProject(domain, project); }

export async function openDayView(domain, project, o = {}) {
  try { const m = await import('./wire.js'); return await m.openDays(domain, project, o); } catch (err) { console.error('[next] the handoffs could not be opened', err); return undefined; }
}
