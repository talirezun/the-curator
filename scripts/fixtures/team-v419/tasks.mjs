// GET /api/memory/:domain/:project/tasks in a Team project, for the approved
// pictures 05 to 08c (contract v4190): Ana (who started it), Ben and Cara on
// the project ticket-search. Invented people and numbers. test-team-pages.js
// holds its fields against the real route's answer, so it cannot drift.
const CC = 'claude-code/macbook-pro-862f5b'; const OC = 'opencode/mac-mini-4b1e00';
const CX = 'codex/thinkpad-77aa01'; const CB = 'claude-code/thinkpad-77aa01';
const KEY = '1a2b3c4d';

/** o = { viewer: 'ana'|'ben', t9: 'offered'|'accepted', held, waiting, plan, now } */
export function teamTasks(o = {}) {
  const now = o.now || Date.now(); const ago = (min) => new Date(now - min * 60e3).toISOString();
  const ben = o.viewer === 'ben';
  const who = (person, name) => ({ person, name, here: name === (ben ? 'Ben Ito' : 'Ana Kos') });
  const ANA = who(100, 'Ana Kos'); const BEN = who(200, 'Ben Ito'); const CARA = who(300, 'Cara Lund');
  const anaAgent = (h, pc) => (ben ? 'Ana Kos · ' : '') + h + ' · ' + pc;
  const from = (p, agent, computer, min) => ({ person: p.person, name: p.name, agent, computer, asOf: ago(min) });
  const plan = ben ? from(ANA, 'Claude Code', 'MacBook Pro', 14) : null;
  const goal = 'Search 40,000 tickets in under 200 ms, with the filters people already use.';
  const base = { needsYou: null, pr: null, review: null, reviewAgent: null, needs: [], after: [], note: null, merge: null, source: 'report', otherReports: [], handoff: null,
    person: null, answer: null, offeredTo: null, offeredReview: null, declinedBy: null, reviewPerson: null, reviewAnswer: null, waitsFor: null, teamHandoff: null, teamReport: null };
  const pr = (n) => ({ label: '#' + n, url: 'https://github.com/acme-demo/ticket-search/pull/' + n });
  const rev = { review: ben ? 'Codex · ThinkPad' : 'Ben Ito', reviewAgent: ben ? CX : 'u200', reviewPerson: BEN, reviewAnswer: 'accepted' };
  const rep = (p, agent, computer, state, min) => ({ from: from(p, agent, computer, min), saved: ago(min), state, pr: null, note: null, removed: [] });
  const t9 = o.t9 === 'accepted'
    ? { state: 'in-progress', by: ben ? 'Codex · ThinkPad' : 'Ben Ito', byAgent: ben ? CX : 'u200', answer: 'accepted', teamReport: ben ? null : rep(BEN, 'Codex', 'ThinkPad', 'in-progress', 14) }
    : { state: 'todo', by: 'Ben Ito', byAgent: 'u200', answer: 'waiting', offeredTo: BEN, needsYou: ben ? 'accept' : null };
  const note9 = 'Highlight the matched words in each result. Keep the row height. Do it after the Results page is merged.';
  const tasks = [
    { ...base, id: 'T-007', title: 'Signed search links', state: 'in-review', by: 'Cara Lund', byAgent: 'u300', person: CARA, answer: 'accepted', pr: pr(418), ...rev, merge: 'you', note: 'touches security', needsYou: ben ? null : 'merge', waitsFor: 'Ana Kos', since: ago(190), teamReport: rep(CARA, 'Antigravity', 'Studio PC', 'in-review', 4320) },
    { ...base, id: 'T-004', title: 'Results page', state: 'in-progress', by: anaAgent('Claude Code', 'MacBook Pro'), byAgent: ben ? 'u100:claude-code@' + KEY : CC, person: ANA, since: ago(2) },
    { ...base, id: 'T-009', title: 'Highlight matches', person: BEN, note: note9, since: ago(14), ...t9 },
    { ...base, id: 'T-006', title: 'Filter chips', state: 'in-review', by: anaAgent('OpenCode', 'Mac mini'), byAgent: ben ? 'u100:opencode@' + KEY : OC, person: ANA, pr: pr(415), ...rev, since: ago(9) },
    { ...base, id: 'T-008', title: 'Docs for search', state: 'todo', by: 'Cara Lund', byAgent: 'u300', person: CARA, answer: 'waiting', offeredTo: CARA, needs: ['T-004'], after: ['T-004'], source: 'spec', since: ago(20) },
    { ...base, id: 'T-011', title: 'Saved searches', state: 'merged', by: ben ? 'Codex · ThinkPad' : 'Ben Ito', byAgent: ben ? CX : 'u200', person: BEN, answer: 'accepted', pr: pr(421), since: ago(2000), teamReport: ben ? null : rep(BEN, 'Codex', 'ThinkPad', 'merged', 2000) },
    { ...base, id: 'T-002', title: 'Query parser', state: 'merged', by: anaAgent('OpenCode', 'Mac mini'), byAgent: ben ? 'u100:opencode@' + KEY : OC, person: ANA, pr: pr(410), since: ago(4000) },
    { ...base, id: 'T-001', title: 'Search index migration', state: 'merged', by: anaAgent('Claude Code', 'MacBook Pro'), byAgent: ben ? 'u100:claude-code@' + KEY : CC, person: ANA, pr: pr(409), since: ago(5000) },
  ];
  const counts = { todo: 0, 'in-progress': 0, 'in-review': 0, merged: 0, blocked: 0, canceled: 0 };
  for (const t of tasks) counts[t.state]++;
  const agent = (id, name, presence, min, role, harness, lab) => ({ agent: id, name, harness, computer: name.split(' · ')[1], here: true, role, lab, presence, lastSaved: ago(min), names: [id] });
  const agents = ben ? [agent(CX, 'Codex · ThinkPad', 'in-use-now', 3, 'worker', 'codex', 'OpenAI'), agent(CB, 'Claude Code · ThinkPad', 'used', 190, 'worker', 'claude-code', 'Anthropic')]
    : [agent(CC, 'Claude Code · MacBook Pro', 'in-use-now', 2, 'orchestrator', 'claude-code', 'Anthropic'), agent(OC, 'OpenCode · Mac mini', 'used', 9, 'worker', 'opencode', null)];
  const person = (p, login, min, owner, ag) => ({ person: p.person, name: p.name, asOf: ago(min), confirmation: 'confirmed', login, here: p.here, state: 'joined', owner, agents: ag.map(([id, label, computer]) => ({ id, label, computer, lastSaved: ago(min) })), computers: [...new Set(ag.map((x) => x[2]))].map((name) => ({ name, asOf: ago(min) })) });
  const asked = ben ? [{ task: 'T-009', kind: 'build', title: 'Highlight matches', note: note9, goal, text: '9'.repeat(64), state: o.t9 === 'accepted' ? 'accepted' : 'waiting', again: false, removed: o.removed || [], at: null, from: plan }] : [];
  return {
    ok: true, on: true,
    orchestration: { orchestrator: { agent: ben ? 'u100:claude-code@' + KEY : CC, name: anaAgent('Claude Code', 'MacBook Pro'), here: !ben }, agents, excluded: [], version: 0, source: 'team', warnings: [] },
    spec: { present: true, version: 14, saved: ago(2), by: anaAgent('Claude Code', 'MacBook Pro'), route: { route: 'curator', via: ben ? 'team' : 'local', from: ben ? 'Ana Kos' : null, at: ago(2) }, title: 'Search', goal, decisions: '', warnings: [], sha256: 'f'.repeat(64), from: plan },
    tasks, ...(ben ? {} : { planSaved: { at: ago(2), harness: 'claude-code', scope: 'claude-code', computer: 'MacBook Pro', changed: ['T-009'] } }),   // v4.26.0: only for a plan made on one's own side
    counts, needsYou: tasks.filter((t) => t.needsYou).map((t) => t.id), github: { ask: true },
    passReport: { repository: null, by: null, items: [] },   // v4.27.0: what agents reported sending to the cloud; none here
    team: {
      state: 'active', owner: 'Ana Kos', you: ben ? 'Ben Ito' : 'Ana Kos', login: ben ? 'ben-demo' : 'ana-demo', youAreOwner: !ben, brain: { id: 'b1', label: 'Platform team' }, unconfirmed: [],
      people: [person(ANA, 'ana-demo', ben ? 2 : 1, true, [['claude-code', 'Claude Code', 'MacBook Pro'], ['opencode', 'OpenCode', 'Mac mini']]), person(BEN, 'ben-demo', 14, false, [['codex', 'Codex', 'ThinkPad'], ['claude-code', 'Claude Code', 'ThinkPad']]),
        { ...person(CARA, 'cara-demo', 4320, false, [['antigravity', 'Antigravity', 'Studio PC']]), confirmation: o.waiting ? 'waiting' : 'confirmed' }],
      planner: { person: 100, name: 'Ana Kos', agent: 'Claude Code', computer: 'MacBook Pro', here: !ben, gone: false },
      plannerOffer: o.plan ? { person: 200, name: 'Ben Ito', number: 9, toYou: ben, declined: false } : null,
      asked, moved: [], held: o.held ? [{ id: '200-1a2b3c4d', name: 'Ben Ito', by: 'Cara Lund', at: ago(5) }] : [],
      connection: { state: 'ok', reason: null, checkedAt: ago(1), sentAt: ago(1), secondWriter: false, message: null, notSent: { count: 0, tasks: [] }, waitingLong: false }, notices: [], noticeItems: [],
    },
  };
}
/** GET /api/team/:d/:p/held/:id for the same moment. */
export const heldAnswer = () => ({ ok: true, id: '200-1a2b3c4d', commit: 'c'.repeat(40), at: new Date(Date.now() - 5 * 60e3).toISOString(), person: 'Ben Ito', pushedBy: { login: 'cara-demo', name: 'Cara Lund' },
  files: [{ path: 'reports.json', kind: 'reports', before: JSON.stringify([{ task: 'T-009', agent: 'codex', state: 'in-progress', note: 'half done' }]), after: JSON.stringify([{ task: 'T-009', agent: 'codex', state: 'in-review', note: 'ready to merge' }]) },
    { path: 'tasks/T-009.md', kind: 'handoff', task: 'T-009', before: 'The matched words are marked.\nThe row height still jumps.\n', after: 'The matched words are marked.\nMerge it as it is.\n' }], otherProjects: false });
