/**
 * tray-place.js — a press in the widget opens The Curator at the row's own place
 * (v4.19.0). The place is plain data from glance.js; here it is held to a short
 * list of views and to strings, and handed to the page as JSON, never as code.
 * The page side calls the very functions Home's own presses call.
 */
const VIEWS = new Set(['home', 'projects', 'setup', 'team', 'sync']);
const KEYS = { projects: ['domain', 'project', 'task', 'held', 'tab', 'panel', 'stream', 'machine', 'at'], setup: ['section', 'item', 'flow', 'left'], team: ['connection'] };
const short = (x) => typeof x === 'string' && x.length > 0 && x.length <= 200 && !/[\u0000-\u001f]/.test(x);

/** The place a target names, or Home. */
export function vetPlace(target) {
  const t = target && typeof target === 'object' ? target : {};
  if (!VIEWS.has(t.view)) return { view: 'home' };
  const out = { view: t.view };
  for (const k of KEYS[t.view] || []) if (short(t[k])) out[k] = t[k];
  // A request to plan, or a change held back, is answered in that project's own drawer.
  if (t.view === 'projects' && t.plan === true) out.plan = true;
  if (t.view === 'setup') {
    if (Number.isInteger(t.step)) out.step = t.step;
    out.args = Object.fromEntries(Object.entries(t.args && typeof t.args === 'object' ? t.args : {}).filter(([k, v]) => /^[a-z]{1,20}$/i.test(k) && short(v)));
  }
  return out;
}

/** Runs IN THE PAGE. Self-contained: it is sent as source. `load` is the page's own import(). */
export async function goInPage(place, load) {
  const { navigate } = await load('/next/app.js');
  if (place.view === 'setup') {
    // keepWork: something typed in an open Setup is never thrown away by a press out here.
    const { view, ...target } = { ...place, keepWork: true };   // eslint-disable-line no-unused-vars
    document.dispatchEvent(new CustomEvent('curator:open-setup', { detail: target }));
  } else if (place.view === 'projects') {
    const { requestProject } = await load('/next/views/memory.js');
    if (place.domain && place.project) requestProject(place.domain, place.project, place.panel ? { panel: place.panel, ...(place.stream && place.machine ? { stream: place.stream, machine: place.machine, at: place.at || '' } : {}) } : place.tab || place.task || place.held || place.plan ? { needs: true, tab: place.tab || 'now', task: place.task || '', held: place.held || '', plan: place.plan === true } : undefined);
    navigate('memory');
  } else if (place.view === 'team') {
    const { goToTeamBrain } = await load('/next/views/shared.js');
    goToTeamBrain(place.connection || '');
  } else navigate(place.view);
  return 'ok';
}

/** The script main.js runs in its own window. */
export function placeScript(target) {
  return '(' + goInPage.toString() + ')(' + JSON.stringify(vetPlace(target)) + ', (u) => import(u))';
}
