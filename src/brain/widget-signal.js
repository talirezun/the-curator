/**
 * widget-signal.js — v4.19.0: how the menu-bar widget hears that something may need
 * the person, without any work of its own. The desktop app registers the ONE
 * listener (desktop/main.js); with none, a signal is nothing. The callers:
 *   'travel'  the app's own tick ended, with { lane, team, own }  (server.js, lane.js onTravel)
 *   'home'    Home read what needs the person                (routes/needs.js)
 *             …with { press: true }: the person pressed (Not now), so the icon reads at once
 */
let listener = null;
export function onWidgetSignal(fn) { listener = typeof fn === 'function' ? fn : null; }
/** Is the widget on? The tick asks before it looks at anything only the widget needs. */
export function widgetListens() { return listener !== null; }
/** Never throws and never waits: the caller's own work goes on. */
export function widgetSignal(kind, data = null) {
  if (!listener) return;
  try { Promise.resolve(listener(kind, data)).catch(() => {}); } catch { /* the widget's own fault */ }
}
