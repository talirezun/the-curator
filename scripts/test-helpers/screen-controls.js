// scripts/test-helpers/screen-controls.js — G1 of the v4.17.0 consistency audit
// (CONSISTENCY-AUDIT-FABLE.md §7, owner A25): ONE CONTROL PER ACTION PER SCREEN,
// ONE DOOR PER DRAWER. Reads RENDERED markup (what a view's real render
// function returned), never source.
//
// A control is what a person can press: <button>, <a href>, <select>, an
// <input> button/checkbox/radio, or anything with role button / switch /
// combobox / link / menuitem / checkbox / radio. NOT counted:
//   - the tab strip (role="tab": each tab is its own place, its label unique by
//     construction of shared/tabs.js);
//   - the ⓘ explainer mark (class tx-vh-info) and its "More ›" — an explanation
//     beside a section is not an action, and the same explainer may sit beside
//     two sections;
//   - a listbox's own options (inside role="listbox"): choices, not doors;
//   - anything under [hidden] or aria-hidden="true", and in a SIMPLE screen
//     anything under data-detail="pro" (CSS hides it; pro-guard.js reads the
//     screen the same way).
//
// Two faults:
//   same-action  two controls carry the SAME action: the same non-presentational
//                data-* attributes (data-setup-act="check", data-kit-row-open=
//                "harness:x", …) or the same href. This is "Check again ×2" and
//                "two doors to one drawer" (a harness name in the grid AND in
//                the table, both opening harness:x).
//   same-label   two controls read the SAME label (visible text, else
//                aria-label) and are not a list. This is "Connect an agent
//                harness" as a header button AND as a Pro-only listbox
//                trigger, and "Back up now" in Home's header chip AND on its
//                Backup row. A LIST is one label over the same action
//                attributes with different targets (a "Review" per domain,
//                an "Open" per card) and is not a fault.
//
// Each fault has a stable `key` ("same-action:data-setup-act=check",
// "same-label:connect an agent harness") so a suite can hold an explicit,
// shrinking allow-list of the violations the audit already knows.

import { parseHtml, textOf } from './pro-guard.js';

const CONTROL_ROLES = new Set(['button', 'switch', 'combobox', 'link', 'menuitem', 'checkbox', 'radio', 'menuitemradio', 'menuitemcheckbox']);
const INPUT_CONTROL = new Set(['button', 'submit', 'checkbox', 'radio', 'reset']);
/** data-* attributes that say how a control LOOKS or what state it is in — never what it DOES. */
const PRESENTATIONAL = /^data-(kit-btn|kit-size|kit-link|kit-tab|kit-seg|state|tone|detail|word|never-pro|size|icon|count|vocab-fault|status|prj-mode|lb-trigger|busy|pressed|primary|tip|tx-info|kit-tip-more|label|title|i|index|order|w|h|setup-need)$/;

export function isControl(n) {
  if (!n || !n.tag || n.tag === '#text' || n.tag === '#root') return false;
  const a = n.attrs || {};
  const role = String(a.role || '').toLowerCase();
  if (role === 'tab' || role === 'option' || role === 'presentation' || role === 'none') return false;
  if (String(a.class || '').split(/\s+/).includes('tx-vh-info') || 'data-kit-tip-more' in a) return false;
  if (CONTROL_ROLES.has(role)) return true;
  if (n.tag === 'button' || n.tag === 'select') return true;
  if (n.tag === 'a' && 'href' in a) return true;
  if (n.tag === 'input' && INPUT_CONTROL.has(String(a.type || '').toLowerCase())) return true;
  return false;
}

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/\s*(›|…|\.\.\.)\s*$/u, '').trim().toLowerCase();

/** Label: what a person reads on the control (visible text), else its aria-label. */
export function labelOf(n) {
  const seen = (x) => (x.tag === 'svg' ? '' : x.tag === '#text' ? textOf(x) : (x.children || []).map(seen).join(' '));
  const t = norm(seen(n));
  return t || norm((n.attrs || {})['aria-label'] || (n.attrs || {}).title || '');
}

/** Kind: tag + role + the sorted class list (a different face is a different kind). */
export function kindOf(n) {
  const a = n.attrs || {};
  const cls = String(a.class || '').split(/\s+/).filter(Boolean).filter((c) => !/^is-/.test(c)).sort().join('.');
  return n.tag + (a.role ? '[' + a.role + ']' : '') + (cls ? '.' + cls : '');
}

/** Action: the control's non-presentational data-* attributes and its href, sorted. '' = unknown. */
export function actionOf(n) {
  const a = n.attrs || {};
  const parts = [];
  for (const [k, v] of Object.entries(a)) {
    if (k === 'href' && v && v !== '#') parts.push('href=' + v);
    else if (k.startsWith('data-') && !PRESENTATIONAL.test(k)) parts.push(k + '=' + v);
  }
  return parts.sort().join(' ');
}

/** A row's own identity, when an element carries one (`data-<x>-id="…"`). */
function rowIdentity(a) {
  for (const [k, v] of Object.entries(a || {})) if (/^data-[a-z-]+-id$/.test(k) && v) return k + '=' + v;
  return '';
}
/**
 * Every visible control on a screen: [{label, kind, action, id}].
 *
 * v4.17.0 (package P2, extending G1 to Settings): a control whose own action
 * attributes carry NO value (`data-trash-restore`, the target read from its
 * row) takes its nearest row's identity (`data-trash-id="…"`) into its
 * action, so a Restore per Trash row is a LIST, not a duplicate. A control
 * that names its own target keeps exactly its own attributes, so two doors to
 * one place in two different rows stay a duplicate (the audit's flagship).
 */
export function controlsOf(html, { pro = true } = {}) {
  const out = [];
  const walk = (n, inListbox, rowId) => {
    if (!n || n.tag === '#text') return;
    const a = n.attrs || {};
    if ('hidden' in a || a['aria-hidden'] === 'true') return;
    if (!pro && a['data-detail'] === 'pro') return;
    if (String(a.role || '') === 'listbox') inListbox = true;
    rowId = rowIdentity(a) || rowId;
    if (!inListbox && isControl(n)) {
      let action = actionOf(n);
      if (action && rowId && action.split(' ').every((p) => /=$/.test(p))) action += ' row:' + rowId;
      // v4.21.0 (the action chip): a state door shows its ACTION ("Update"); the state it stands for is its data-said.
      out.push({ label: labelOf(n), kind: kindOf(n), action, id: a.id || '', ...(a['data-said'] ? { said: norm(String(a['data-said']).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')) } : {}) });
    }
    for (const c of n.children || []) walk(c, inListbox, rowId);
  };
  walk(parseHtml(String(html || '')), false, '');
  return out;
}

const show = (c) => '"' + c.label + '" ' + c.kind + (c.id ? '#' + c.id : '') + (c.action ? ' {' + c.action + '}' : '');

const names = (c) => c.action.split(' ').filter(Boolean).map((p) => p.split('=')[0]).join(' ');
/**
 * A LIST, not a duplicate: one label, the same action attributes, different
 * targets (a "Review" per domain row; the first row's may be the screen's
 * primary, so the emphasis may differ — the mechanism does not).
 */
function isList(a, b) {
  return !!a.action && !!b.action && names(a) === names(b) && a.action !== b.action;
}

/** A state word that is its own door (shared/status.js stateDoor). */
export const isStateDoor = (c) => /\.kit-mk-door(\.|$)/.test(c.kind);

/**
 * v4.20.0 (owner, F62): a project's ONE ··· menu stands at the end of its row in a list and beside its name, in Agents' brain and in
 * Setup's tree. These two places, once each, and nothing else: the same menu twice in a list or twice by a name is a fault.
 */
const MENU_PLACE = /^pm-(list|setup|page|setup-name)--/;
const isRowAndName = (a, b) => {
  const at = [a, b].map((c) => (/^data-prj-menu-domain=/.test(c.action) ? (MENU_PLACE.exec(c.id) || [])[1] : '')).map((p) => (p === 'list' || p === 'setup' ? 'row' : p ? 'name' : ''));
  return at[0] !== at[1] && !!at[0] && !!at[1];
};

/** The G1 faults on one screen: [{key, rule, detail}], one per distinct key. */
export function screenFaults(html, { pro = true } = {}) {
  const cs = controlsOf(html, { pro });
  const faults = new Map();
  const add = (key, rule, a, b) => {
    if (!faults.has(key)) faults.set(key, { key, rule, detail: show(a) + '  AND  ' + show(b) });
  };
  for (let i = 0; i < cs.length; i++) {
    for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i]; const b = cs[j];
      // v4.19.1 (owner rule F47): the same STATE said in two places leads to the same fix from both; only a
      // button for an action another control holds is a duplicate. test-state-doors.js holds one row to one press.
      if (isStateDoor(a) || isStateDoor(b)) continue;
      if (a.action === b.action && isRowAndName(a, b)) continue;
      if (a.action && a.action === b.action) add('same-action:' + a.action, 'same-action', a, b);
      else if (a.label && a.label === b.label && !isList(a, b)) add('same-label:' + a.label, 'same-label', a, b);
    }
  }
  return [...faults.values()];
}
