// views/projects/pictures/news.js — WHAT IS NEW ON PRO'S PROJECT PAGE COMES IN SOFTLY (v4.24.0, owner: one motion).
// After a paint it looks at the few things that speak of an event: a sign of the time line and its number, the headline
// of the last handoff, a task's state, a tab's state. What differs from the paint before comes in as a finished layer
// does on Backup (home/pictures/live.js arrive), once; an agent that is in use since then breathes. Another project,
// another tab or another range is no news. No timer, nothing asked; with reduced motion the new state is simply there.

import { arrive, breathe } from '../../home/pictures/live.js';

/** [what is watched, its name, its state]. A minute that passed ("3 min ago") is no news, so ages are left out. */
const age = (s) => s.replace(/\d+ (?:sec|min|hr|days?|weeks?|months?) ago|just now/g, '');
const WATCHED = [
  ['.pp-dot', (el) => el.id, (el) => el.parentElement.textContent, (el) => el.parentElement],
  ['.kit-ho-note .kit-ho-title', () => 'headline', (el) => el.textContent, (el) => el],
  ['.lv-strip [data-task]', (el) => 'task ' + el.dataset.task, (el) => el.dataset.taskState],
  ['.lv-b', (el) => 'builder ' + el.dataset.k, (el) => age(el.textContent)],
  ['[data-kit-tabs="prj"] .kit-tab-state', (el) => 'tab ' + el.closest('[data-kit-tab]').dataset.kitTab, (el) => age(el.textContent)],
];
/** The states on `page`: name → { state, el }. */
function read(page) {
  const out = new Map();
  for (const [sel, name, state, at] of WATCHED) for (const el of page.querySelectorAll(sel)) out.set(name(el), { state: state(el), el: at ? at(el) : el });
  return out;
}

export function createNews({ show = (el) => arrive(el, { slide: false }), alive = breathe } = {}) {
  let was = null; let live = new Set(); let where = '';
  return {
    /** After a paint. `key`: the project, its tab and its range. → how many came in. */
    after(page, key) {
      const now = read(page); let n = 0;
      const using = new Set([...page.querySelectorAll('.pp-sign.is-live')].map((el) => el.closest('[data-kit-tab]')?.dataset.kitTab + el.textContent));
      if (was && where === key) {
        // A part that was not there at all has just been read: only what stood there, or has company that did, is news.
        for (const [k, x] of now) {
          const o = was.get(k); const kin = k.startsWith('prj-save') ? [...was.keys()].some((y) => y.startsWith('prj-save')) : !!o;
          if (kin && (!o || (o.state !== x.state && !/checking…|measuring…|Reading the/.test(o.state)))) { show(x.el); n++; }
        }
        for (const el of page.querySelectorAll('.pp-sign.is-live')) if (!live.has(el.closest('[data-kit-tab]')?.dataset.kitTab + el.textContent)) alive(el);
      }
      was = new Map([...now].map(([k, x]) => [k, { state: x.state }])); live = using; where = key;
      return n;
    },
    reset() { was = null; },
  };
}
