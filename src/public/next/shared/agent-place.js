// shared/agent-place.js — WHERE AN AGENT LIVES (v4.24.0, owner's yes): three signs,
// one answer for every page. A window: its app on this computer. A terminal: in the
// terminal. A phone: on your phone and the web. The words are for the pointer and a
// screen reader; the sign never stands for a computer (that icon is one of yours).
//
// Which one, in this order: Claude & ChatGPT: the phone. Claude Code: the terminal
// (the Claude app has a row of its own). What this computer found (the overview's
// `places`, brain/harness-detect.js placesHere). Nothing found, Windows, another
// computer: the fixed list below.

import { icon } from './icons.js';
import { CLAUDE, CLAUDE_APP, CLAUDE_TERMINAL } from './agent-name.js';

export const PLACE_WORDS = Object.freeze({ window: 'App on this computer', terminal: 'In the terminal', phone: 'On your phone and the web' });
/** Agent harnesses that are an app first. Every other one is a terminal. */
const APPS = Object.freeze(['claude-desktop', 'antigravity', 'cursor', 'zed', 'windsurf']);

let found = Object.freeze({});
/** What this computer found ({ codex: 'window', … }), from the Setup overview. */
export function setPlaces(p) { found = p && typeof p === 'object' ? p : Object.freeze({}); }

/** 'window' | 'terminal' | 'phone' for the agent harness `id` ('phone' = Claude & ChatGPT). `here` = false: another computer. */
export function placeOf(id, here = true) {
  if (id === 'phone') return 'phone';
  if (id === 'claude-code') return 'terminal';
  if (id === 'claude-desktop') return 'window';
  const f = here && Object.prototype.hasOwnProperty.call(found, id) ? found[id] : null;
  return f === 'window' || f === 'terminal' ? f : APPS.includes(id) ? 'window' : 'terminal';
}

/** The sign as markup; `id` as in placeOf. `size` 16 in a column, 14 after a name. */
export function placeSign(id, o) {
  const x = o || {};
  const p = placeOf(id, x.here !== false);
  return '<span class="kit-place" title="' + PLACE_WORDS[p] + '">' + icon(p === 'terminal' ? 'harness' : p, { size: x.size || 14 }) +
    '<span class="visually-hidden"> (' + PLACE_WORDS[p].charAt(0).toLowerCase() + PLACE_WORDS[p].slice(1) + ') </span></span>';
}

/** A name beside its sign says "Claude Code", not "Claude Code (terminal)" nor "Cursor (custom)". */
export const nameBeside = (title) => String(title || '').replace(/ \((?:terminal|custom)\)(?=$| · )/, '');

/**
 * The sign of an agent of a project, from its row (shared/agent-rows.js: { harness, name: 'Claude app · Studio Mac', here }).
 * '' for a "Claude" nobody can tell from the other one, and for one with no harness: a guess is no sign.
 */
export function agentSign(a, o) {
  const label = String((a && (a.harnessLabel || a.name)) || '').split(' · ')[0];
  const id = label === CLAUDE_APP ? 'claude-desktop' : label === CLAUDE_TERMINAL ? 'claude-code' : a && a.harness;
  return !id || label === CLAUDE ? '' : placeSign(id, { ...(o || {}), here: a.here !== false });
}
