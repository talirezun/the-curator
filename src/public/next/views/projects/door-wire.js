// views/projects/door-wire.js — v4.17.0 (package P1): the ONE listener that
// hands a door's press (views/projects/doors.js `data-setup-door`) to Setup.
//
// Contract §3.8: every page calls ONLY `openSetupAt({section, item?, flow?,
// step?, args?, from?})` (views/setup/wire.js, package F). The press's own
// element id is passed as `from`, so closing Setup returns focus to the door.
//
// ┌ STUB (P1, until package F lands on this branch) ───────────────────────┐
// │ When views/setup/wire.js does not export `openSetupAt` yet, the press  │
// │ opens today's panel at the door's section (`openSetup`). Delete the    │
// │ fallback branch once F is merged: the namespace read then always finds │
// │ the real door.                                                         │
// └────────────────────────────────────────────────────────────────────────┘

import * as SetupWire from '../setup/wire.js';

/** Is package F's real door on this build? (STUB helper: delete with the fallback.) */
export function hasSetupDoor() { return typeof SetupWire.openSetupAt === 'function'; }

/** Open Setup at a target (the §3.8 door). Never throws. */
export function openSetupAt(target) {
  const t = target && typeof target === 'object' ? target : { section: 'agents-brain' };
  try {
    if (typeof SetupWire.openSetupAt === 'function') { SetupWire.openSetupAt(t); return; }
    // STUB: today's panel, at the section (F replaces this whole branch).
    if (typeof SetupWire.openSetup === 'function') SetupWire.openSetup({ focus: true, from: t.from, section: t.section });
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
  // The tray's deep link (desktop/main.js openSetupInApp) fires `curator:open-setup`.
  // STUB: package F's wire.js listens for it itself; until it is on this build, this does.
  document.addEventListener('curator:open-setup', (e) => {
    if (hasSetupDoor()) return;
    openSetupAt(e && e.detail && typeof e.detail === 'object' ? e.detail : { section: 'agents-brain' });
  });
}
