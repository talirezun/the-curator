/**
 * shared/while-visible.js — a window nobody can see does no work (v4.19.0).
 *
 * The app runs all day, mostly hidden: on the Mac closing the window only
 * hides it. Every repeating timer of a page therefore goes through one of
 * these two, or is named with its reason in scripts/test-hidden-window.js.
 *
 *   setInterval(whileVisible(fn), ms)      a tick that does nothing while hidden
 *   visibleTimeout(fn, ms) → cancel()      a one-shot that waits for a visible window:
 *                                          due while hidden, it looks again every `ms`
 *
 * What a page shows is brought up to date by its own wake handler
 * (`visibilitychange`), never by the skipped ticks.
 */
export const isHidden = () => typeof document !== 'undefined' && document.hidden === true;

export function whileVisible(fn) {
  return () => { if (!isHidden()) fn(); };
}

export function visibleTimeout(fn, ms) {
  let timer = null;
  const arm = () => { timer = setTimeout(() => { timer = null; if (isHidden()) arm(); else fn(); }, ms); };
  arm();
  return () => { if (timer !== null) clearTimeout(timer); timer = null; };
}

/**
 * Is the window in front? `data-away` on <html> while it is hidden or another window has the focus:
 * every endless animation then stands still (tokens/motion.css --loop). Short movements finish, so
 * nothing that arrives meanwhile is left half drawn.
 */
export function watchFront(win = window, doc = document) {
  const set = (away) => { if (doc.documentElement.hasAttribute('data-away') !== away) doc.documentElement.toggleAttribute('data-away', away); };
  const look = () => set(doc.hidden === true || !doc.hasFocus());
  win.addEventListener('blur', () => set(true));
  win.addEventListener('focus', look);
  doc.addEventListener('visibilitychange', look);
  look();
}
