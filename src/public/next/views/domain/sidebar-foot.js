// views/domain/sidebar-foot.js — THE FOOT OF YOUR BRAIN'S SIDEBAR (owner
// decision B-10, 2026-12-02): the "Connect a chat app" door.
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
//                            the press (open the drawer). The element is new
//                            on every paint, so binding twice is impossible.
//   })
//
//   ctx = { openSettingsAgents() }  — today's door (Settings › Agents, where
//                                     the Claude app install lives:
//                                     views/mcp-install.js), so a foot can
//                                     keep "Settings › Agents" as its fallback.
//
// `setYourBrainSidebarFoot(null)` restores the default. The previous foot is
// returned (a test can put it back). A foot whose render() throws is not
// allowed to take the sidebar down: the default is drawn instead.
//
// ── THE DEFAULT ─────────────────────────────────────────────────────────────
// One row: "Connect a chat app" and a plain line saying what it is for. The
// default says NO status: a status it cannot know is never drawn (P11). Since
// v4.11.2 (E11) the installed foot (views/domains.js) draws the state from
// the install-status reading once it exists (sidebarFootRowHtml(line)). The
// default press opens Settings › Agents.
//
// DOM-free at import: scripts/test-your-brain-domain.js renders it in Node.

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const DEFAULT_FOOT_LABEL = 'Connect a chat app';
export const DEFAULT_FOOT_LINE = 'Use this brain from the Claude app';

const CHAT_GLYPH = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 5.5h16v10.5H9.5L4 20z"/></svg>';

/**
 * The row with a line (v4.11.2, screen compare E11): the line is the state
 * when it is KNOWN ("None yet on this Mac" / "Claude app connected"), from
 * the same catalogue reading the chat door's state line draws; before that
 * reading exists, the default line — never a guessed state (P11).
 */
export function sidebarFootRowHtml(line) {
  const l = typeof line === 'string' && line.trim() ? line : DEFAULT_FOOT_LINE;
  return '<button type="button" class="dmp-sb-foot-btn" id="dm-chat-app-door" data-yb-foot-open>'
    + '<span class="dmp-sb-foot-ic">' + CHAT_GLYPH + '</span>'
    + '<span class="dmp-sb-foot-text"><span class="dmp-sb-foot-title">' + esc(DEFAULT_FOOT_LABEL) + '</span>'
    + '<span class="dmp-sb-foot-line" data-yb-foot-line>' + esc(l) + '</span></span>'
    + '<span class="dmp-sb-foot-chev" aria-hidden="true">›</span></button>';
}

const DEFAULT_FOOT = Object.freeze({
  render() { return sidebarFootRowHtml(null); },
  bind(el, ctx) {
    const b = el && el.querySelector ? el.querySelector('[data-yb-foot-open]') : null;
    if (!b) return;
    b.addEventListener('click', () => { if (ctx && typeof ctx.openSettingsAgents === 'function') ctx.openSettingsAgents(); });
  },
});

let current = DEFAULT_FOOT;

/** The default row's markup (a foot that only changes the press reuses it). */
export function defaultSidebarFootHtml() {
  return DEFAULT_FOOT.render();
}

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
  return '<div class="dmp-sb-foot" data-yb-foot>' + inner + '</div>';
}

/** Wire the foot after a paint. `root` holds the sidebar. */
export function bindYourBrainSidebarFoot(root, ctx) {
  const el = root && root.querySelector ? root.querySelector('[data-yb-foot]') : null;
  if (!el) return;
  try { current.bind(el, ctx || {}); } catch { DEFAULT_FOOT.bind(el, ctx || {}); }
}
