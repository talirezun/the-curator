// brain/cloud-connector-state.js — v4.21.0: what the owner's Home says about the
// cloud connector ("Claude & ChatGPT"), read from THIS computer only: never the
// network, never a token. Read only by the owner's Home (through GET /api/presence);
// no agent (never MCP or CLI) reads this. The cloud connector's own record answers
// through `cloudNodeState()` in brain/cloud-config.js ({ setUp, address, asOfBackup });
// until that module exists the answer is { setUp: false }.

import { existsSync } from 'node:fs';

/** @returns {Promise<{ setUp: boolean, asOfBackup?: string, ideas?: Array<{ domain: string, project: string, at: string, harness: string, label: string }> }>} Never throws. */
export async function cloudConnectorState() {
  try {
    const m = await import('./cloud-config.js');
    if (m && typeof m.cloudNodeState === 'function') {
      const s = await m.cloudNodeState();
      if (s && s.setUp === true) return { setUp: true, ...(typeof s.asOfBackup === 'string' ? { asOfBackup: s.asOfBackup } : {}), ...await ideasHere() };
    }
  } catch { /* not there yet, or unreadable: not set up */ }
  // An idea that came home stays on this computer after the connection is removed, and Home still shows it.
  return { setUp: false, ...await ideasHere() };
}

async function ideasHere() {
  try {
    // No save ever came home: the modules that read them are not loaded (the never-switched-on start stays as it was).
    const { getDomainsDir } = await import('./config.js'), { cloudSavesDir } = await import('./paths.js');
    if (!existsSync(cloudSavesDir(getDomainsDir()))) return {};
    const { phoneIdeas } = await import('./cloud-home.js');
    const ideas = await phoneIdeas();
    return Array.isArray(ideas) && ideas.length ? { ideas } : {};
  } catch { return {}; /* phone ideas are optional */ }
}
