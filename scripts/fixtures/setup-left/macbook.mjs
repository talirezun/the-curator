// scripts/fixtures/setup-left/macbook.mjs — an invented computer laid out as the approved v4.17.1
// pictures draw it (A31; no personal data: project names as in the pictures, no paths).
export const W = (s) => ({ simple: s, pro: s });
export const proj = (name, o = {}) => ({ id: 'project:projects/' + name, kind: 'project', state: o.state || 'ready', title: W(name), summary: W(''), needs: o.needs === undefined ? [] : o.needs, folderSet: o.folderSet === undefined ? true : o.folderSet, knowledgeOnly: false, group: 'in-use' });
export const harness = (id, label, o = {}) => ({ id: 'harness:' + id, kind: 'harness', state: o.state || 'ready', title: W(label), summary: W(''), failed: !!o.failed, skills: o.skills || 'current', manual: !!o.manual });
export function macOverview() {
  return {
    ok: true, v: 2, counted: 4, ready: 4, sections: [
      { id: 'get-started', title: 'Get started', place: 'main', counted: true, state: 'ready', summary: W('Ready'), items: [] },
      { id: 'your-brain', title: 'Your brain', place: 'main', counted: true, state: 'ready', summary: W('2 domains'), items: [] },
      { id: 'connect', title: 'Connect your AI agent', place: 'main', counted: true, state: 'ready', summary: W(''), items: [
        harness('claude-desktop', 'Claude app'), harness('claude-code', 'Claude Code'), harness('codex', 'Codex', { skills: 'older' }),
        harness('antigravity', 'Antigravity'), harness('opencode', 'OpenCode', { state: 'needs-you', failed: true }),
      ] },
      { id: 'agents-brain', title: 'Agents’ brain', place: 'main', counted: true, state: 'needs-you', summary: W(''), items: [
        proj('kite-relay', { needs: [{ cls: 'instructions-old', tool: 'codex' }, { cls: 'instructions-old', tool: 'antigravity' }, { cls: 'instructions-old', tool: 'opencode' }] }),
        proj('silver-harbor', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }] }),
        proj('cedar-notes', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }] }),
        proj('lantern', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }, { cls: 'instructions-old', tool: 'antigravity' }, { cls: 'instructions-old', tool: 'opencode' }] }),
        proj('river-gate', { needs: [{ cls: 'instructions-old', tool: 'claude-code' }] }),
        proj('curator', { needs: [{ cls: 'connect', tool: 'opencode' }] }),   // C4: a harness's own need is the agent's row
        proj('home-page'), proj('harbor-travel'), proj('orbit', { needs: [] }),
        proj('projects', { folderSet: false, needs: [{ cls: 'folder' }] }), proj('posts', { folderSet: false, needs: [{ cls: 'folder' }] }),
      ] },
      { id: 'backup', title: 'Backup', place: 'more', counted: false, state: 'ready', summary: W(''), items: [] },
    ],
  };
}
export const file = (name, state, o = {}) => ({ name, state, ...o });
export function macPlan() {
  const p = (project, files, ownership = 'own') => ({ domain: 'projects', project, folder: project, ownership, files });
  return { ok: true, projects: [
    p('kite-relay', [file('AGENTS.md', 'older', { left: 'team_tracked', choice: 'keep', default: 'keep' })], 'team'),
    p('silver-harbor', [file('CLAUDE.md', 'older', { left: 'team_tracked', choice: 'keep', default: 'keep' })], 'team'),
    p('cedar-notes', [file('CLAUDE.md', 'older', { writes: true, diff: { after: '## Working state\nCall get_project_context.' } })]),
    p('lantern', [file('CLAUDE.md', 'older', { writes: true }), file('AGENTS.md', 'link', { linkTo: 'CLAUDE.md' })]),
    p('river-gate', [file('CLAUDE.md', 'older', { writes: true, git: { ignored: true } })]),
    p('curator', [file('CLAUDE.md', 'current')]), p('home-page', [file('CLAUDE.md', 'current')]),
  ] };
}

