// shared/agent-name.js — ONE AGENT, ONE NAME (v4.19.1, owner F38 and F46).
//
// The Claude app's Code tab IS Claude Code and saves as `claude-code`, so one agent
// was called "Claude app" in the widget and "Claude Code" on the Tasks tab. Every
// screen, the widget and Setup take the name of an agent harness from here:
//
//   Claude app               its chat and its Code tab
//   Claude Code (terminal)   only where that is known
//   Claude                   a save that does not say which of the two
//
// A display name only: the `harness` written on disk, the scopes and what an agent
// reads over the MCP keep the store's own words (src/brain/harness-names.js). PURE,
// no import: the server reads this file too.

export const CLAUDE_APP = 'Claude app';
export const CLAUDE_TERMINAL = 'Claude Code (terminal)';
export const CLAUDE = 'Claude';

const NAMES = Object.freeze({
  codex: 'Codex', 'gemini-cli': 'Gemini CLI', cursor: 'Cursor', 'copilot-cli': 'GitHub Copilot', cline: 'Cline', opencode: 'OpenCode',
  goose: 'goose', kilo: 'Kilo', dsh: 'DeepSeek Harness', windsurf: 'Devin Desktop (Windsurf)', zed: 'Zed', aider: 'Aider', antigravity: 'Antigravity',
});

/**
 * The name of the agent harness `id`. `place` (in-use.js claudePlaceOf) is which of
 * the two Claude rows a SAVE came from, `claude-desktop` or `claude-code`, or null
 * when nothing says so. `fallback` names a harness The Curator does not know.
 */
export function agentName(id, place = null, fallback = '') {
  if (id === 'claude-desktop') return CLAUDE_APP;
  if (id === 'claude-code') return place === 'claude-desktop' ? CLAUDE_APP : place === 'claude-code' ? CLAUDE_TERMINAL : CLAUDE;
  if (Object.prototype.hasOwnProperty.call(NAMES, id)) return NAMES[id];
  return (typeof fallback === 'string' && fallback) || (typeof id === 'string' ? id : '');
}

/** The name of a ROW of Setup or of the project page: the row itself says which Claude it is. */
export const rowName = (id, fallback = '') => agentName(id, id, fallback);
