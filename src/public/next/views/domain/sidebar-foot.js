// views/domain/sidebar-foot.js — THE FOOT OF YOUR BRAIN'S SIDEBAR: "Use your
// brain in AI apps" (v4.21.1, owner finding P11; the "Chat apps" box until
// then, owner decision B-10, 2026-12-02).
//
// ── THE HOOK (the contract another build fills) ─────────────────────────────
// The Your-brain sidebar (views/domains.js renderSidebar) draws its foot
// through this module and nothing else. The chat-app drawer is built
// elsewhere; when it lands, that build calls ONCE, at import time:
//
//   setYourBrainSidebarFoot({
//     render(ctx) → string   TRUSTED HTML for the foot's inside, composed from
//                            kit parts (escape every value you did not write).
//                            Called on EVERY sidebar paint; keep it pure and
//                            cheap — no fetch here (draw a cached reading, or
//                            nothing, and refresh it from bind()).
//     bind(el, ctx)          called after each paint with the foot's element
//                            (<div class="dmp-sb-foot" data-yb-foot>); wire
//                            the press (open the drawer). A standing sidebar
//                            is patched (v4.26.2), so the element may be the
//                            one of the last paint: bind() must be safe twice.
//   })
//
//   ctx = {}                        — v4.17.0: the door is Setup's
//                                     (`data-setup-door`); no fallback.
//
// `setYourBrainSidebarFoot(null)` restores the default. The previous foot is
// returned (a test can put it back). A foot whose render() throws is not
// allowed to take the sidebar down: the default is drawn instead.
//
// ── WHAT IT DRAWS ───────────────────────────────────────────────────────────
// Two kit rows, each ONE press into Setup (`data-setup-door`, heard by the one
// document listener, views/projects/door-wire.js):
//   On this computer            the connected apps by name → the connect flow
//   On your phone and the web   Claude & ChatGPT and its state → its own flow
// The facts are the lines of Setup's tree (views/setup/left.js leftModel), so
// the two never disagree. Nothing here is a need: an app that is not connected
// is a quiet ring, never amber, never counted. Before the first reading the
// rows say what they open and no state (a state it cannot know is never drawn).
// The default foot is that form; views/domains.js installs the live one.
//
// DOM-free at import: scripts/test-your-brain-domain.js renders it in Node.

import { row } from '../../shared/row.js';
import { markerShape, actionMarkKind } from '../../shared/status.js';
import { AI_APPS } from '../../shared/words.js';
import { connectedNames, namesOf, PHONE_WORDS } from '../setup/left.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Where the two rows lead (contract §3.8). The first flow keeps its id, `chat-app`: "Connect an AI app". */
export const CHAT_APP_TARGET = Object.freeze({ section: 'connect', flow: 'chat-app' });
export const PHONE_TARGET = Object.freeze({ section: 'connect', item: 'phone', flow: 'phone' });
export const CHAT_APP_DOOR_ID = 'dm-chat-app-door';
export const PHONE_DOOR_ID = 'dm-phone-door';

/**
 * The two rows' facts from Setup's own model (`m` = leftModel(…)). Pure.
 *   → [{ id, door, icon, title, line, kind }]; `kind` null = not known yet, no mark.
 */
export function footRows(m) {
  const names = connectedNames(m);
  const ph = m && m.known ? m.agents.find((l) => l.key === 'phone') : null;
  return [
    { id: CHAT_APP_DOOR_ID, door: CHAT_APP_TARGET, icon: 'computer', title: AI_APPS.here,
      line: !names ? AI_APPS.connect : names.length ? namesOf(names) : AI_APPS.none, kind: !names ? null : names.length ? 'ready' : 'off' },
    // Drawn as in Setup's tree: its word, and its mark by the same rule.
    { id: PHONE_DOOR_ID, door: PHONE_TARGET, icon: 'phone', title: AI_APPS.away,
      line: PHONE_WORDS.title + (ph ? ' · ' + ph.word : ''), kind: ph ? actionMarkKind(ph.markKind, ph.word) : null },
  ];
}

export function sidebarFootRowsHtml(m) {
  return '<p class="dmp-sb-foot-title" id="dm-apps-h">' + esc(AI_APPS.title) + '</p>' +
    footRows(m).map((r) => row({
      id: r.id, targetId: r.id, icon: r.icon, title: r.title, quiet: true, opens: true, wrapMeta: true,
      metaHtml: (r.kind ? markerShape(r.kind, 12) : '') + '<span>' + esc(r.line) + '</span>',
      openAttrs: { 'data-setup-door': JSON.stringify(r.door), 'aria-label': r.title + ': ' + r.line },
    })).join('');
}

const DEFAULT_FOOT = Object.freeze({
  render() { return sidebarFootRowsHtml(null); },
  // The doors' press is the document listener's (data-setup-door).
  bind() {},
});

let current = DEFAULT_FOOT;

/** Install the foot (see the contract above); null restores the default.
 *  Returns the foot that was installed before. */
export function setYourBrainSidebarFoot(foot) {
  const before = current;
  if (foot === null || foot === undefined) { current = DEFAULT_FOOT; return before; }
  if (typeof foot !== 'object' || typeof foot.render !== 'function' || typeof foot.bind !== 'function') {
    throw new Error('setYourBrainSidebarFoot: a foot is { render(ctx) → html, bind(el, ctx) }');
  }
  current = foot;
  return before;
}

/** Whether the default foot is the one drawn. */
export function isDefaultSidebarFoot() {
  return current === DEFAULT_FOOT;
}

/** The foot's markup (its own wrapper; the sidebar appends it last). */
export function yourBrainSidebarFootHtml(ctx) {
  let inner;
  try { inner = String(current.render(ctx || {}) || ''); } catch { inner = DEFAULT_FOOT.render(); }
  return '<div class="dmp-sb-foot" data-yb-foot role="group" aria-labelledby="dm-apps-h">' + inner + '</div>';
}

/** Wire the foot after a paint. `root` holds the sidebar. */
export function bindYourBrainSidebarFoot(root, ctx) {
  const el = root && root.querySelector ? root.querySelector('[data-yb-foot]') : null;
  if (!el) return;
  try { current.bind(el, ctx || {}); } catch { DEFAULT_FOOT.bind(el, ctx || {}); }
}
