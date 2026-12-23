// views/settings/map-setting.js — Settings › General › "Map beside Ask"
// (Constellation, package C; owner decisions CN-1, CN-10, CN-15).
//
// One section, this computer only: Auto · Full · Light · Off (a kit
// segmented control) and ONE line saying what the choice draws. No second control lives on the stage; the stage's ⓘ opens
// this section (SECTION_ALIASES.map).
//
// `mapSettingBodyHtml` is DOM-free (scripts/test-constellation-ask.js renders
// it in plain Node, both modes); `wireMapSetting` is the one DOM part: it
// reads GET /api/config/constellation, writes a press with POST, and patches
// the section in place.

import { segmented, wireSegmented } from '../../shared/tabs.js';
import { row } from '../../shared/row.js';
import { explainerMark } from '../../shared/explainer.js';
import { normalizeMapSetting, MAP_MODES } from '../chat/map-model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** The row's name. */
export const MAP_SETTING_TITLE = 'Map beside Ask';

/** The four choices, in order, each with its one line (CN-10). */
export const MAP_CHOICES = Object.freeze([
  Object.freeze({ id: 'auto', label: 'Auto', line: 'The full map, a simpler one while this computer is slow' }),
  Object.freeze({ id: 'full', label: 'Full', line: 'Moves in 3D, uses the graphics card' }),
  Object.freeze({ id: 'light', label: 'Light', line: 'Simpler, without glow' }),
  Object.freeze({ id: 'off', label: 'Off', line: 'No map' }),
]);

/** The row's one line: what the choice draws, or that it is drawn simpler now
 *  because this computer was slow. A choice has no mark (v4.24.0). */
export function mapSettingLine(raw) {
  const s = normalizeMapSetting(raw);
  const down = s.mode !== 'off' && s.mode !== 'light' && s.tier && s.tier !== 'full';
  return down || (s.mode === 'light' && s.tier === 'still') ? 'Drawn simpler now: this computer was slow'
    : (MAP_CHOICES.find((c) => c.id === s.mode) || MAP_CHOICES[0]).line;
}

/** The section's body: one kit row; the four choices in full are its ⓘ. */
export function mapSettingBodyHtml(raw, o) {
  const x = o || {};
  const s = normalizeMapSetting(raw);
  const info = explainerMark('stg-map-info', 'settings.map');
  return '<div class="kit-set" data-stg-map>' +
      row({
        title: MAP_SETTING_TITLE,
        info: info.btn,
        wrapMeta: true,
        metaHtml: '<span data-stg-map-line>' + (x.loaded === false ? 'Reading this computer’s setting…' : esc(mapSettingLine(s))) + '</span>',
        control: segmented({ id: 'stg-map-mode', label: MAP_SETTING_TITLE, active: s.mode, items: MAP_CHOICES.map((c) => ({ id: c.id, label: c.label })) }),
      }) +
      info.panel +
      (x.saveError ? '<p class="settings-inline-error" role="alert">' + esc(x.saveError) + '</p>' : '') +
    '</div>';
}

/**
 * Wire the section inside `root` (the General tab's panel): read the setting
 * once, patch it in place, and POST a press. `onChange(setting)` lets the
 * page keep its own copy for the next paint.
 */
export function wireMapSetting(root, cache, onChange) {
  const host = root && root.querySelector ? root.querySelector('#stg-map-host') : null;
  if (!host || host.getAttribute('data-wired') === '1') return;
  host.setAttribute('data-wired', '1');
  // The segmented control's wiring is delegated on `host` (shared/tabs.js), so
  // a repaint of the section needs no re-wiring.
  const paint = (o) => { host.innerHTML = mapSettingBodyHtml(cache.setting, o); };
  const choose = async (mode) => {
    if (MAP_MODES.indexOf(mode) === -1) return;
    const before = cache.setting;
    cache.setting = Object.assign({}, normalizeMapSetting(before), { mode });
    paint({});
    const f = host.querySelector('[data-kit-seg="' + mode + '"]');
    if (f) f.focus({ preventScroll: true });
    let ok = false;
    try {
      const r = await fetch('/api/config/constellation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) });
      ok = r.ok;
      if (ok) { const body = await r.json().catch(() => null); if (body && typeof body === 'object' && body.mode) cache.setting = normalizeMapSetting(body); }
    } catch { ok = false; }
    if (!ok) cache.setting = before;
    paint(ok ? {} : { saveError: 'Could not save the choice on this computer. Nothing changed; try again.' });
    const again = host.querySelector('[data-kit-seg="' + cache.setting.mode + '"]');
    if (again) again.focus({ preventScroll: true });
    try { localStorage.setItem('curator-next-map-setting-v1', JSON.stringify(cache.setting)); } catch { /* this session */ }
    if (typeof onChange === 'function') onChange(cache.setting);
  };
  wireSegmented(host, (choice) => choose(choice));
  if (!cache.loaded) {
    fetch('/api/config/constellation')
      .then((r) => (r.ok ? r.json() : { mode: 'off' }))
      .catch(() => null)
      .then((body) => {
        if (!body) return;
        cache.setting = normalizeMapSetting(body);
        cache.loaded = true;
        if (host.isConnected) paint({});
        if (typeof onChange === 'function') onChange(cache.setting);
      });
  }
}
