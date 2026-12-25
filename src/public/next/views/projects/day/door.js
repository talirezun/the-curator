// views/projects/day/door.js — THE ONE WAY INTO THE DAY VIEW (v4.24.1). A press anywhere in the app that carries
// `data-day-open="<domain>/<project>"` opens it over the page one stands on; beside it, when known:
//   data-day (YYYY-MM-DD) · data-day-at · data-day-stream · data-day-machine (the handoff to stand on)
// The view itself (wire.js) is loaded at the first press.
//
// THE PROJECT'S OWN PAGE adds what only it can do (its tasks at a time, deleting a handoff, earlier work): `setDayPage`.

var bound;   // `var`: the pages import each other in a circle (door-wire.js)
var pageHooks;
var goProject;
/** hooks() → { domain, project, tasksAt?(at), remove?(stream), removeLabel, older?: how many, openOlder?(back) } or null; `open(domain, project)` goes to a project. */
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
/** Bind once: every press that names a project's handoffs. */
export function wireDayDoor() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true;
  document.addEventListener('click', (e) => {
    const b = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-day-open]') : null;
    const m = b && /^([^/]+)\/([^/]+)$/.exec(b.getAttribute('data-day-open') || '');
    if (!m) return;
    e.preventDefault();
    if (!b.id) b.id = 'hd-from-' + Math.random().toString(36).slice(2, 8);
    const a = (n) => b.getAttribute('data-day' + n) || undefined;
    openDayView(m[1], m[2], { day: a(''), at: a('-at'), stream: a('-stream'), machine: a('-machine'), back: b.id });
  });
}
