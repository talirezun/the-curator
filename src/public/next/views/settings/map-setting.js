// views/settings/map-setting.js — Settings › General › "Map beside Ask"
// (Constellation, package C; owner decisions CN-1, CN-10, CN-15).
//
// One section, this computer only: Auto · Full · Light · Off (a kit
// segmented control), ONE line saying what the map is doing here, and one
// line per choice saying what it looks like and what it costs the computer
// (mockup c7). No second control lives on the stage; the stage's ⓘ opens
// this section (SECTION_ALIASES.map).
//
// `mapSettingBodyHtml` is DOM-free (scripts/test-constellation-ask.js renders
// it in plain Node, both modes); `wireMapSetting` is the one DOM part: it
// reads GET /api/config/constellation, writes a press with POST, and patches
// the section in place.

import { segmented, wireSegmented } from '../../shared/tabs.js';
import { markerShape } from '../../shared/status.js';
import { row } from '../../shared/row.js';
import { explainerMark } from '../../shared/explainer.js';
import { normalizeMapSetting, MAP_MODES } from '../chat/map-model.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** The section's title and lede (settingsBlock's). */
export const MAP_SETTING_TITLE = 'Map beside Ask';
export const MAP_SETTING_LEDE = 'A map of your pages beside Ask, lighting the pages each answer reads and quotes. This computer only.';

/** The four choices, in order, with one line each (CN-10, c7). */
export const MAP_CHOICES = Object.freeze([
  Object.freeze({ id: 'auto', label: 'Auto', line: 'Full when this computer keeps up; steps down by itself when it stays slow, first a little less sharp, then Light, and tries again after an hour.' }),
  Object.freeze({ id: 'full', label: 'Full', line: 'Moving 3D map with glow · uses the graphics card while it moves, nothing when still.' }),
  Object.freeze({ id: 'light', label: 'Light', line: 'A simpler map without glow, or a still drawing when even that is slow; same pages and numbers · uses little of the computer.' }),
  Object.freeze({ id: 'off', label: 'Off', line: 'No map; Ask works as before.' }),
]);

const LEVEL_WORDS = Object.freeze({ full: 'Full', soft: 'Full · a little less sharp', light: 'Light', still: 'Light · still drawing' });

/**
 * The ONE state line: what the map is doing on this computer.
 *   → { kind: 'ready' | 'off', words }
 */
export function mapSettingStateLine(raw) {
  const s = normalizeMapSetting(raw);
  if (s.mode === 'off') return { kind: 'off', words: 'Off on this computer · Ask has no Map button' };
  if (s.mode === 'auto') {
    return s.tier
      ? { kind: 'ready', words: 'Auto is drawing it ' + LEVEL_WORDS[s.tier] + ' on this computer' }
      : { kind: 'off', words: 'Auto draws the full map while this computer keeps up' };
  }
  const chosen = LEVEL_WORDS[s.mode];
  if (s.tier && s.tier !== s.mode) {
    return { kind: 'off', words: chosen + ' chosen · drawing it ' + LEVEL_WORDS[s.tier] + ' on this computer' };
  }
  return { kind: 'ready', words: chosen + ' on this computer' };
}

/**
 * The section's body. `loaded === false` draws the control with Auto and a
 * plain "Reading this computer’s setting…" line until the read answers.
 */
export function mapSettingBodyHtml(raw, o) {
  const x = o || {};
  const s = normalizeMapSetting(raw);
  const line = x.loaded === false ? { kind: 'working', words: 'Reading this computer’s setting…' } : mapSettingStateLine(s);
  const saveErr = x.saveError ? '<p class="stg-map-err" role="status">' + esc(x.saveError) + '</p>' : '';
  // v4.21.0 (owner-approved redesign): ONE kit row — the live line as its meta,
  // the four choices as its control; the four-row table is the row's ⓘ.
  // v4.21.0: the four-row table is the row's ⓘ; what the CHOSEN choice looks
  // like and costs the computer stays on screen, under the live line.
  const info = explainerMark('stg-map-info', 'settings.map');
  const chosen = MAP_CHOICES.find((c) => c.id === s.mode) || MAP_CHOICES[0];
  return '<div class="stg-map" data-stg-map>' +
      row({
        title: MAP_SETTING_TITLE,
        info: info.btn,
        wrapMeta: true,
        // ONE span: the meta line is a flex row, so two spans would sit as two columns.
        metaHtml: '<span class="stg-map-state" data-stg-map-state>' + markerShape(line.kind, 14) + '<span>' + esc(line.words)
          + '<span class="stg-map-line" data-stg-map-line> · ' + esc(chosen.line) + '</span></span></span>',
        control: segmented({ id: 'stg-map-mode', label: MAP_SETTING_TITLE, active: s.mode, items: MAP_CHOICES.map((c) => ({ id: c.id, label: c.label })) }),
      }) +
      info.panel +
      saveErr +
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
