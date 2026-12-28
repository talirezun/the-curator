/**
 * What two release scripts decide, apart from them: resource-gate.mjs and screenshots.mjs run when they are loaded, so a
 * suite can only test what stands here (scripts/test-small-repairs-v4241.js).
 */

/**
 * The lines right under a check of git processes: none within the limit, else each command with its count and its place in
 * the code, most frequent first. `where`: [[command <- place, count]] of the very measurement that was judged. `remote`: the
 * one GitHub reading that an idle hour counts six times. It is measured once, after the minutes that are waited for, so
 * without its own mark its commands are in the sum and in no list, and one looks for them in the wrong place.
 */
export function gitLines(value, budget, where, remote = []) {
  if (value <= budget) return [];
  const rows = (list, mark) => list.filter(([k]) => k.startsWith('git')).sort((a, b) => b[1] - a[1]).map(([k, n]) => `      ${n} ${k}${mark}`);
  return [...rows(where, ''), ...rows(remote, '   (the GitHub reading: measured once, counted six times an hour)')];
}

/**
 * Runs IN the page: a point where the pointer touches nothing, or null. No fixed corner is free on every page: a map can
 * have a door there, which then stands on the picture as if somebody pointed at it. Only the page knows what lies on top.
 */
export function quietPoint(w, h) {
  const TAGS = ['a', 'button', 'input', 'select', 'textarea', 'summary', 'label', 'option', 'canvas', 'svg'];
  const ROLES = ['button', 'link', 'tab', 'option', 'switch', 'checkbox', 'radio', 'slider', 'menuitem', 'treeitem', 'gridcell', 'combobox', 'textbox'];
  const busy = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const tab = e.getAttribute('tabindex');   // -1 only takes the focus from code: whole columns have it
      if (e.id === 'rail' || TAGS.includes(e.tagName.toLowerCase()) || ROLES.includes(e.getAttribute('role')) || (tab !== null && tab !== '-1')) return true;
    }
    return getComputedStyle(el).cursor === 'pointer';
  };
  const free = (x, y) => { const el = document.elementFromPoint(x, y); return !!el && !busy(el); };
  // While it takes a picture 1.25 times as large, Chromium looks for the pointer at x / 1.25, y / 1.25 (measured): both must be free.
  const s = globalThis.devicePixelRatio || 1;
  for (let y = h - 1; y > 0; y -= 24) {
    for (let x = w - 1; x > 0; x -= 24) if (free(x, y) && free(x / s, y / s)) return { x, y };
  }
  return null;
}
