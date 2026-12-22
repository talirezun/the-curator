/** A project's page for a suite (v4.23.0: one page): the REAL views/projects/page.js projectPage over a calm default, with what the suite asks about. */
export const LAST = Object.freeze({ by: 'Codex · this Mac · 11:51', text: '## Where things stand\n\nThe offline queue is merged.\n\n## Next steps\n\n- the field app\n', headline: 'Offline queue merged' });
export const pageOf = (P, o = {}) => P.projectPage({ title: 'p', domain: 'work', project: 'p', sentence: 's', menuHtml: '', red: [], needs: [], last: LAST,
  foot: { canContinue: 'Which agent can continue here: 1 of 2', howMuch: 'How much they read: 2% of their memory' }, ...o });
/** The panel "Which agent can continue here" over a real setup payload, as views/memory.js prjAgentsModel builds it. */
export function agentsPanelOf(P, M, d, o = {}) {
  const rest = [];
  M.needsItems(d, { pro: true, machineWord: 'Mac', rest });
  return P.agentsPanel({ machineWord: 'Mac', state: 'ok', grid: M.harnessGrid(d, { machineWord: 'Mac', pro: true }),
    files: M.instructionFiles(d).map((f) => ({ name: f.name, kind: f.kind, word: f.word, readers: f.readers })), skills: M.skillsFolders(d),
    notices: rest.map((n) => ({ ...n, tone: 'info' })), checkedWords: 'checked just now', ...o });
}
