// scripts/fixtures/setup-left/stubs.mjs — the READS the approved pictures draw
// (A31: 03a, 03b, 06a, 07a, 07b, 08, 09), answered in the browser by CDP
// Fetch interception for scripts/e2e-setup-left.mjs §5–§8. Synthetic: project
// names as in the pictures, no path of a real person, no key. The WRITES a
// press makes (apply, undo) are answered here too, so a real pointer press runs
// the card's whole flow — plan → apply → outcome line → next card — and NOTHING
// is written on this computer.
//
// A frozen fixture never carries the app's version (<app-version>).
import { W, proj, harness, macOverview, macPlan, file } from './macbook.mjs';

const SECTION = ['## Working state', 'This project’s working state lives in The Curator (project "‹project›").',
  'At the start of every session, call get_project_context for project "‹project›" and follow what it returns.',
  'If the my-curator tools are missing: The Curator › Setup › Connect your AI agent.'].join('\n');

const FACTS = {
  'claude-desktop': { settingsFile: '~/Library/Application Support/Claude/claude_desktop_config.json', reads: null, skills: 'not-checked', use: W('40 min ago') },
  'claude-code': { settingsFile: '~/.claude.json', reads: 'CLAUDE.md', skills: 'current', use: W('in use now') },
  codex: { settingsFile: '~/.codex/config.toml', reads: 'AGENTS.md', skills: 'older', use: W('2 days ago') },
  antigravity: { settingsFile: '~/.gemini/antigravity/mcp_config.json', reads: 'AGENTS.md', skills: 'current', use: W('5 days ago') },
  opencode: { settingsFile: '~/.config/opencode/opencode.jsonc', reads: 'AGENTS.md', skills: 'current', use: null },
};
const withFacts = (h) => Object.assign(h, FACTS[h.id.slice(8)] || {});

/** The MacBook world, as a state machine the presses move forward. */
export function macWorld() {
  const st = { opencodeFixed: false, updated: new Set(), settled: new Set(), lastWrites: [] };
  const overview = () => {
    const ov = macOverview();
    ov.computer = { name: 'MacBook Pro', named: true, platform: 'darwin' };
    const conn = ov.sections.find((s) => s.id === 'connect');
    conn.items = conn.items.map((h) => withFacts(h));
    const oc = conn.items.find((h) => h.id === 'harness:opencode');
    if (st.opencodeFixed) Object.assign(oc, { state: 'ready', failed: false, failure: undefined });
    else oc.failure = { how: 'entry', undone: false, report: '' };
    const ab = ov.sections.find((s) => s.id === 'agents-brain');
    ab.items = ab.items.map((p) => (st.updated.has(p.id.slice(17)) ? { ...p, needs: [] } : p));
    // The isolated world's own two projects (its sidebar lists them): quiet lines, never counted.
    ab.items.push({ ...proj('exhibit-site'), id: 'project:early-computing/exhibit-site' }, { ...proj('lecture-series', { folderSet: false, needs: [{ cls: 'folder' }] }), id: 'project:early-computing/lecture-series' });
    return ov;
  };
  const plan = () => {
    const p = macPlan();
    p.token = 'tok-plan';
    for (const pr of p.projects) {
      for (const f of pr.files) {
        if (st.updated.has(pr.project) && f.state === 'older') { f.state = 'current'; f.writes = false; }
        if (f.writes) f.diff = { after: SECTION.replace(/‹project›/g, pr.project) };
      }
    }
    return p;
  };
  return {
    st,
    answer(method, url, body) {
      const u = new URL(url);
      const p = u.pathname;
      if (p === '/api/setup/connect/overview') return overview();
      if (p === '/api/setup/connect/harnesses') {
        return { ok: true, platform: 'darwin', harnesses: [['claude-desktop', 'Claude app'], ['claude-code', 'Claude Code'], ['codex', 'Codex'], ['antigravity', 'Antigravity'], ['opencode', 'OpenCode']]
          .map(([id, label]) => ({ id, label, automatic: true, group: 'automatic', detected: 'installed', canConnect: { mcp: true, skills: true, instructions: true } })) };
      }
      if (p === '/api/setup/connect/plan' && method === 'POST') {
        return { ok: true, token: 'tok-connect', platform: 'darwin', words: { simple: 'The Curator changes 1 thing on this computer.', pro: '1 item' },
          backupWords: 'A copy of each file is kept first. Undo puts them back, for 30 days.', restart: [{ words: 'Restart OpenCode.' }],
          otherWays: { prompt: 'Connect The Curator to OpenCode (prompt for the agent).', command: 'my-curator setup --harness opencode' },
          items: [{ id: 'mcp:opencode', harness: 'opencode', part: 'mcp', action: 'update', display: '~/.config/opencode/opencode.jsonc',
            words: { simple: 'OpenCode\'s settings — update My Curator, The Curator\'s MCP server', pro: '~/.config/opencode/opencode.jsonc — update the my-curator entry' } }] };
      }
      if (p === '/api/setup/connect/apply' && method === 'POST') {
        st.opencodeFixed = true;
        return { ok: true, runId: 'run-oc', writtenAt: '2026-12-13T10:00:00.000Z', connected: { opencode: true },
          results: [{ id: 'mcp:opencode', part: 'mcp', harness: 'opencode', outcome: 'written', seen: true, seenBy: 'harness' }] };
      }
      if (p === '/api/setup/instructions-all/plan' && method === 'POST') {
        const pl = plan();
        const ch = body && body.choices ? body.choices : {};
        // A project the person chose "update" for writes too.
        for (const pr of pl.projects) for (const f of pr.files) if (f.left && ch[pr.domain + '/' + pr.project + '/' + f.name] === 'update') { f.writes = true; f.diff = { after: SECTION.replace(/‹project›/g, pr.project) }; }
        // A card scoped to one project keeps every other project's files ("keep").
        for (const pr of pl.projects) for (const f of pr.files) if (f.writes && ch[pr.domain + '/' + pr.project + '/' + f.name] === 'keep') f.writes = false;
        st.lastWrites = pl.projects.filter((x) => x.files.some((f) => f.writes)).map((x) => x.project);
        return pl;
      }
      if (p === '/api/setup/instructions-all/apply' && method === 'POST') {
        for (const n of st.lastWrites || []) st.updated.add(n);
        return { ok: true, runId: 'run-ia-' + st.updated.size, commit: null };
      }
      if (p === '/api/setup/connect/undo-plan') return { ok: true, token: 'tok-undo', items: [{ id: 'x' }], words: { simple: 'Undo puts back 1 thing on this computer, exactly as they were.' } };
      if (p === '/api/setup/connect/undo') return { ok: true, complete: true, runId: 'run-undo', results: [] };
      if (p === '/api/setup/connect/runs') return { ok: true, runs: [] };
      return null;
    },
  };
}

/** The Windows PC (pictures 08, 09): OpenCode didn't confirm, Antigravity can't be connected automatically. */
export function winWorld() {
  return {
    answer(method, url) {
      const u = new URL(url);
      if (u.pathname !== '/api/setup/connect/overview') return null;
      return {
        ok: true, v: 2, computer: { name: 'Windows PC', named: true, platform: 'win32' }, sections: [
          { id: 'get-started', title: 'Get started', place: 'main', counted: true, state: 'ready', summary: W('Ready'), items: [] },
          { id: 'connect', title: 'Connect your AI agent', place: 'main', counted: true, state: 'needs-you', summary: W(''), items: [
            withFacts(harness('claude-desktop', 'Claude app')),
            withFacts(harness('claude-code', 'Claude Code', { state: 'off' })),
            Object.assign(withFacts(harness('codex', 'Codex')), { skills: 'current' }),
            withFacts(harness('antigravity', 'Antigravity', { state: 'off', manual: true })),
            Object.assign(withFacts(harness('opencode', 'OpenCode', { state: 'needs-you', failed: true })), {
              failure: { how: 'unconfirmed', undone: true, report: 'The Curator <app-version> · win32\nAgent: OpenCode (opencode)\nWhat it saw: the entry was not in them (not_seen)\nChange put back: yes, nothing was left behind' } }),
          ] },
          { id: 'agents-brain', title: 'Agents’ brain', place: 'main', counted: true, state: 'ready', summary: W(''), items: [proj('windows', { folderSet: false, needs: [{ cls: 'folder' }] })] },
        ],
      };
    },
  };
}
export { file };
