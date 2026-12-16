/**
 * tray-popover-model.js — the widget's rows (tray-glance.js) as the Windows
 * popover's payload, and the gate every press goes through (v4.19.0). Pure.
 *
 * The page gets labels, details, marks and row ids. Where a press leads stays
 * here, in the action map: no place, path or address is ever sent to the page.
 *
 * THE GENERATION IS LOAD-BEARING. Row ids are a per-build sequence, and an open
 * popover is refreshed in place, so an id pressed on an old paint can name a
 * different row now. The gate stamps each payload and refuses any press that does
 * not carry the current generation.
 */
import { menuMark } from './menu-marks.js';

/** The payload's shape version. */
export const POPOVER_PAYLOAD_VERSION = 1;
/** Windows' display scales up to 300 %; those between take the next one up. */
export const POPOVER_IMAGE_SCALES = Object.freeze([1, 1.5, 2, 3]);
/** The longest action id a press may carry (the preload refuses longer). */
export const MAX_ACTION_ID_CHARS = 200;
/** The action-map value for Quit. */
export const QUIT_ACTION = 'quit';

const KIND = { header: 'header', statement: 'statement', separator: 'separator', row: 'action', quit: 'action' };

function markImage(mark, dark) {
  const m = menuMark(mark, dark);
  return m ? { kind: 'dot', w: m.points, h: m.points,
    sources: POPOVER_IMAGE_SCALES.map((density) => ({ density, url: 'data:image/png;base64,' + m.at(density).toString('base64') })) } : null;
}

/**
 * @param {object[]} rows  glanceRows().rows
 * @param {{theme: 'dark'|'light', press: (target: object|null) => void}} o
 * @returns {{payload: object, actions: Map<string, Function|'quit'>}}  `payload.gen` is 0 until a gate publishes it
 */
export function widgetPopover(rows, { theme, press }) {
  const dark = theme !== 'light';
  const actions = new Map();
  const painted = rows.map((r, i) => {
    const key = 'k' + i, kind = KIND[r.kind];
    if (kind === 'separator') return { kind, key };
    const row = { kind, key, label: r.label, sublabel: r.detail || null, img: r.mark ? markImage(r.mark, dark) : null };
    if (kind !== 'action') return row;
    actions.set(r.id, r.kind === 'quit' ? QUIT_ACTION : () => press(r.target));
    return { ...row, id: r.id };
  });
  return { payload: { v: POPOVER_PAYLOAD_VERSION, gen: 0, theme: dark ? 'dark' : 'light', root: 'root', pages: { root: { id: 'root', rows: painted } } }, actions };
}

/**
 * The action map of the generation last SENT, and the only way a press
 * reaches a handler. One per popover controller.
 *
 *   publish(built)        → the payload, stamped gen = previous + 1; the
 *                           previous generation's ids die with it — UNLESS
 *                           the payload is the last one apart from `gen`
 *                           (an idle refresh): then the SAME payload object
 *                           comes back with its gen, only the action map is
 *                           replaced (same ids, same rows, fresh handlers),
 *                           and the controller does not repaint. A repaint
 *                           replaces every node, so a press straddling it
 *                           would be lost; an unchanged one need not be.
 *   current()             → the last published payload, or null
 *   resolve(gen, id)      → null (refused) | 'quit' | the item's own click
 *   act(gen, id, {quit})  → boolean; runs what resolve returned ('quit' →
 *                           the injected quit, main's `() => app.quit()`);
 *                           never throws
 *
 * Refused, with no side effect: a gen that is not the current one (STALE), a
 * gen that is not a positive safe integer, nothing published yet, an id that
 * is not a 1..200-character string, or one not in the current map.
 */
export function createPopoverActionGate() {
  let gen = 0;
  let payload = null;
  let signature = null;       // the last payload as JSON, without its gen
  let actions = new Map();
  function resolve(g, id) {
    if (!payload || !Number.isSafeInteger(g) || g < 1 || g !== gen) return null;
    if (typeof id !== 'string' || id.length < 1 || id.length > MAX_ACTION_ID_CHARS) return null;
    if (!actions.has(id)) return null;
    const a = actions.get(id);
    return a === QUIT_ACTION || typeof a === 'function' ? a : null;
  }
  return {
    publish(built) {
      if (!built || typeof built !== 'object' || !built.payload || !(built.actions instanceof Map)) {
        throw new Error('createPopoverActionGate.publish: expected a widgetPopover() result');
      }
      // Stable: widgetPopover builds every object in one fixed key order, and the payload
      // is plain JSON by contract (§1), so equal payloads stringify equal.
      const sig = JSON.stringify({ ...built.payload, gen: 0 });
      if (payload && sig === signature) {
        actions = new Map(built.actions);
        return payload;
      }
      gen += 1;
      signature = sig;
      payload = { ...built.payload, gen };
      actions = new Map(built.actions);
      return payload;
    },
    current() { return payload; },
    get gen() { return gen; },
    resolve,
    act(g, id, o = {}) {
      const a = resolve(g, id);
      if (!a) return false;
      const run = a === QUIT_ACTION ? (o && o.quit) : a;
      if (typeof run !== 'function') return false;
      try { run(); return true; } catch { return false; }
    },
  };
}
