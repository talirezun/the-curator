// views/projects/door-wire.js — v4.17.0 (package P1, integration): the ONE
// listener that hands a door's press (views/projects/doors.js
// `data-setup-door`) to Setup.
//
// Contract §3.8: every page calls ONLY `openSetupAt({section, item?, flow?,
// step?, args?, from?})` (views/setup/wire.js, package F). The press's own
// element id is passed as `from`, so closing Setup returns focus to the door.
// The tray's deep link (`curator:open-setup`) is heard by views/setup/wire.js
// itself (bound at boot by initSetup), never here.

import { openSetupAt as setupOpenAt } from '../setup/wire.js';

/** Open Setup at a target (the §3.8 door). Never throws. */
export function openSetupAt(target) {
  const t = target && typeof target === 'object' ? target : { section: 'agents-brain' };
  try {
    Promise.resolve(setupOpenAt(t)).catch((err) => { try { console.error('[setup door] could not open Setup', err); } catch { /* no console */ } });
  } catch (err) {
    try { console.error('[setup door] could not open Setup', err); } catch { /* no console */ }
  }
}

let bound = false;
/** Bind once, at the document: any `[data-setup-door]` press opens Setup there. */
export function wireSetupDoors() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true;
  document.addEventListener('click', (e) => {
    const el = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-setup-door]') : null;
    if (!el) return;
    let t = null;
    try { t = JSON.parse(el.getAttribute('data-setup-door') || 'null'); } catch { t = null; }
    if (!t || typeof t !== 'object') return;
    e.preventDefault();
    if (!el.id) el.id = 'setup-door-' + Math.random().toString(36).slice(2, 8);
    openSetupAt({ ...t, from: el.id });
  });
}
