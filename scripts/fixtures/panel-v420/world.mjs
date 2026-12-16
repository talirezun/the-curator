// The control panel's invented world (v4.20.0, F55): the numbers of the approved pictures
// 14-live-view-e-* and -f-*, as the real routes answer them (GET …/tasks, /saves, /plan-at).
// Invented people, computers and tasks. Used by test-panel.js and by the photographs of the built page.
// test-team-pages.js holds the Team fields of scripts/fixtures/team-v419/tasks.mjs against the real
// route; this file builds on that one's shape (base()).

const RV = 'in-review', G = 'in-progress', B_ = 'blocked', O = 'todo', X = 'merged';
const T = (n, who, state, title, mono, o = {}) => ({ n, who, state, title, mono, ...o });
const TASKS = [
  T(1, 'ana', X, 'Search index migration', 'CX', { pr: 49, at: '' }), T(2, 'ana', X, 'Query parser for quoted words', 'CC', { pr: 51, at: '' }), T(3, 'ben', X, 'Result list with paging', 'CX', { pr: 52, at: '' }), T(4, 'cara', X, 'Filter by date', 'AG', { pr: 54, at: 'Mon 15:20' }),
  T(5, 'dev', X, 'Import of old tickets', 'OC', { pr: 55, at: 'Tue 10:05' }), T(6, 'ben', X, 'Keyboard keys for the result list', 'CX', { pr: 58, at: 'Tue 11:48' }), T(7, 'eva', X, 'Empty state with examples', 'CC', { pr: 57, at: 'Tue 16:30' }), T(8, 'dev', X, 'Nightly check of the index', 'OC', { pr: 60, at: 'Wed 09:15' }),
  T(9, 'cara', X, 'Filter by customer', 'CX', { pr: 62, at: 'Wed 11:02' }), T(10, 'finn', X, 'Spelling mistakes in search words', 'CX', { pr: 61, at: 'Mon 17:44' }), T(11, 'ana', X, 'Saved searches move to the new names', 'CX', { pr: 64, at: 'Wed 13:30' }), T(12, 'ana', X, 'Search index survives a restart', 'AG', { pr: 66, at: 'Wed 16:40' }), T(14, 'ben', X, 'Copy a link to one result', 'CX', { pr: 68, at: 'Thu 09:55' }), T(16, 'eva', X, 'Dark theme of the filter bar', 'CC', { pr: 70, at: 'Thu 11:20' }),
  T(13, 'ana', RV, 'Signed links for shared searches', 'AG', { pr: 71, merge: true, ok: 'Claude Code', age: '4 hr', say: 'Links are signed and end after 30 days' }), T(21, 'ana', RV, 'Search words keep their case', 'CX', { pr: 74, ask: 'Cara Lund', age: '4 hr', say: 'Tests green on both computers' }), T(15, 'ben', RV, 'Sort by last answer', 'CX', { pr: 69, ask: 'Claude Code', age: '2 hr', say: 'Sorting works, waits for the check' }), T(18, 'cara', RV, 'Filter by product and version', 'AG', { pr: 72, ask: 'Dev Rao', age: '1 hr', say: 'Both filters combine' }), T(22, 'dev', RV, 'Import report for support staff', 'OC', { pr: 73, ok: 'Ben Ito', age: '1 hr', say: 'Report lists what was left out' }), T(19, 'eva', RV, 'Help text under the search field', 'CC', { pr: 75, ask: 'Ben Ito', age: '48 min', say: 'Three short sentences' }),
  T(20, 'ana', G, 'Print and PDF output for every result page', 'AG', { age: '3 min', live: 1, say: 'Print styles written, checking the dark theme' }), T(23, 'ana', G, 'Search answers in under 200 ms', 'CX', { age: '1 hr', say: 'Now at 240 ms on the large index' }),
  T(17, 'ben', B_, 'Filter chips remember the last search', 'CX', { mine: 1, wait: 'Waits for your answer', age: '14 min' }), T(24, 'ben', G, 'Highlight the matching words', 'CX', { age: '50 min', say: 'Works in titles, long texts next' }), T(25, 'cara', G, 'Filter by the person who answered', 'AG', { age: '6 min', say: 'List of people loads' }), T(26, 'cara', G, 'Reset all filters at once', 'CX', { age: '26 min', say: 'Button in place, tests next' }), T(27, 'dev', G, 'Tickets with attachments', 'OC', { age: '41 min', say: 'PDF text is read, pictures are not' }), T(28, 'eva', B_, 'Search inside attachments', 'CC', { wait: 'Waits for T-027, Dev Rao', age: '9 min' }), T(29, 'finn', G, 'Suggest words while typing', 'CX', { age: '3 days', say: 'First version answers' }),
  T(30, 'ana', O, 'Help page for search and printing', 'AG', { after: 'T-020' }), T(31, 'ana', O, 'Remove the old search', 'CX', { after: 'T-023' }), T(32, 'ben', O, 'Chips on small screens', 'CX', { after: 'T-017' }), T(33, 'ben', O, 'Share a search with a colleague', 'CX', { after: 'T-013' }), T(34, 'cara', O, 'Remember filters per person', 'AG', { after: 'T-026' }), T(35, 'dev', O, 'Pictures in attachments', 'OC', { after: 'T-027' }), T(36, 'dev', O, 'Delete tickets from the index', 'OC'), T(37, 'eva', O, 'Examples in the help text', 'CC', { after: 'T-019' }), T(38, 'finn', O, 'Suggest customers while typing', 'CX', { asked: 1 }), T(39, 'finn', O, 'Suggestions with the keyboard', 'CX', { after: 'T-029' }), T(40, 'none', O, 'Count searches without a result', ''), T(41, 'none', O, 'Export a result list', '')];
/** What plan 9 said of the tasks that changed since (Wednesday). */
const AT9 = { 12: G, 14: RV, 16: G, 13: G, 21: O, 15: G, 18: G, 22: O, 19: O, 20: O, 23: G, 17: O, 24: O, 25: O, 26: O, 27: O, 28: O, 29: G };
const SAVES6 = [[335, 'ana', 'CC', 'Claude Code', 'Plan 10'], [290, 'ana', 'AG', 'Antigravity', 'T-013'], [240, 'ana', 'CX', 'Codex', 'T-021'], [170, 'ana', 'CC', 'Claude Code', 'Plan 11'], [120, 'ana', 'AG', 'Antigravity', 'T-020'], [62, 'ana', 'CX', 'Codex', 'T-023'], [12, 'ana', 'CC', 'Claude Code', 'Plan 12'], [3, 'ana', 'AG', 'Antigravity', 'T-020'], [270, 'ben', 'CX', 'Codex', 'T-014'], [125, 'ben', 'CX', 'Codex', 'T-015'], [50, 'ben', 'CX', 'Codex', 'T-024'], [14, 'ben', 'CX', 'Codex', 'T-017'], [66, 'cara', 'AG', 'Antigravity', 'T-018'], [26, 'cara', 'CX', 'Codex', 'T-026'], [6, 'cara', 'AG', 'Antigravity', 'T-025'], [95, 'dev', 'OC', 'OpenCode', 'T-022'], [41, 'dev', 'OC', 'OpenCode', 'T-027'], [200, 'eva', 'CC', 'Claude Code', 'T-016'], [48, 'eva', 'CC', 'Claude Code', 'T-019'], [9, 'eva', 'CC', 'Claude Code', 'T-028']];
const SAVES_BEFORE = [[6200, 'ana', 'CC', 'Claude Code', ''], [5900, 'ana', 'AG', 'Antigravity', ''], [4600, 'ana', 'CC', 'Claude Code', 'Plan 3'], [4180, 'ana', 'CX', 'Codex', 'T-012'], [4120, 'ana', 'CX', 'Codex', 'T-011'], [3300, 'ana', 'CC', 'Claude Code', 'Plan 6'], [2700, 'ana', 'AG', 'Antigravity', 'T-012'], [1590, 'ana', 'CC', 'Claude Code', 'Plan 9'], [1505, 'ana', 'AG', 'Antigravity', 'T-012'], [1370, 'ana', 'AG', 'Antigravity', 'T-012'], [1318, 'ana', 'CC', 'Claude Code', 'T-012'], [335, 'ana', 'CC', 'Claude Code', 'Plan 10'], [3, 'ana', 'AG', 'Antigravity', 'T-020'],
    [3030, 'ben', 'CX', 'Codex', 'T-006'], [270, 'ben', 'CX', 'Codex', 'T-014'], [14, 'ben', 'CX', 'Codex', 'T-017'], [4280, 'cara', 'AG', 'Antigravity', 'T-004'], [1660, 'cara', 'CX', 'Codex', 'T-009'], [6, 'cara', 'AG', 'Antigravity', 'T-025'], [3140, 'dev', 'OC', 'OpenCode', 'T-005'], [1760, 'dev', 'OC', 'OpenCode', 'T-008'], [41, 'dev', 'OC', 'OpenCode', 'T-027'], [2760, 'eva', 'CC', 'Claude Code', 'T-007'], [200, 'eva', 'CC', 'Claude Code', 'T-016'], [4180, 'finn', 'CX', 'Codex', 'T-010']];

const PEOPLE = { ana: [100, 'Ana Kos'], ben: [200, 'Ben Ito'], cara: [300, 'Cara Lund'], dev: [400, 'Dev Rao'], eva: [500, 'Eva Blom'], finn: [600, 'Finn Moe'] };
const H = { CC: ['claude-code', 'Claude Code'], CX: ['codex', 'Codex'], AG: ['antigravity', 'Antigravity'], OC: ['opencode', 'OpenCode'] };
const THEIR_PC = { ben: 'ThinkPad', cara: 'Studio PC', dev: 'Desk PC', eva: 'Eva’s MacBook', finn: 'Finn’s laptop' };
const ASOF = { ben: 14, cara: 6, dev: 41, eva: 9, finn: 4400 };
const M = 60e3;
/** Thursday 14 January 2027, 14:10, the pictures' own now (local time). */
export const NOW = new Date(2027, 0, 14, 14, 10).getTime();
const MAC = 'macbook-pro-862f5b'; const MINI = 'mac-mini-4b1e00';
const MINE = { CC: `claude-code/${MAC}`, CX: `codex/${MAC}`, AG: `antigravity/${MINI}` };
const id = (n) => 'T-' + String(n).padStart(3, '0');
const minutes = (s) => { const m = /^(\d+) (min|hr|days?)$/.exec(s || ''); return m ? Number(m[1]) * ({ min: 1, hr: 60 }[m[2]] || 1440) : null; };
const DAYS = { Mon: 11, Tue: 12, Wed: 13, Thu: 14 };
const clock = (s) => { const m = /^(\w{3}) (\d\d):(\d\d)$/.exec(s || ''); return m ? new Date(2027, 0, DAYS[m[1]], Number(m[2]), Number(m[3])).getTime() : null; };

const agents = (now) => [['CC', 'orchestrator', 12], ['CX', 'worker', 60], ['AG', 'worker', 3]].map(([k, role, min]) => ({ agent: MINE[k], name: `${H[k][1]} · ${k === 'AG' ? 'Mac mini' : 'MacBook Pro'}`, harness: H[k][0], computer: k === 'AG' ? 'Mac mini' : 'MacBook Pro', here: k !== 'AG', role, lab: null, presence: min < 10 ? 'in-use-now' : 'used', lastSaved: new Date(now - min * M).toISOString() }));
const pr = (n) => (n ? { label: '#' + n, url: 'https://github.com/acme-demo/ticket-search/pull/' + n } : null);
const base = { needsYou: null, pr: null, review: null, reviewAgent: null, needs: [], after: [], note: null, merge: null, source: 'report', otherReports: [], handoff: null };
const GOAL = 'Search **40,000 tickets** in under 200 ms with the filters people already use, and print any result page (`/tickets/<id>`) as a clean black-on-white document. Nothing else on the screen changes. Why: support staff export results to PDF every day and the dark theme prints in washed-out grey.';
const GOAL_TEAM = 'Search **40,000 tickets** in under 200 ms with the filters people already use, and print any result page as a clean document.';
const count = (tasks) => { const c = { todo: 0, 'in-progress': 0, 'in-review': 0, merged: 0, blocked: 0, canceled: 0 }; for (const t of tasks) c[t.state]++; return c; };
const answer = (now, tasks, o = {}) => ({ ok: true, on: true,
  orchestration: { orchestrator: { agent: MINE.CC, name: 'Claude Code · MacBook Pro', here: true }, agents: agents(now), version: 3, source: o.team ? 'team' : 'app', warnings: [] },
  spec: { present: o.version !== 0, version: o.version ?? 4, saved: new Date(now - (o.savedMin ?? 12) * M).toISOString(), by: 'Claude Code · MacBook Pro', route: { route: 'curator', via: 'local', from: null, at: new Date(now).toISOString() }, title: 'Search', goal: o.goal ?? GOAL, decisions: '', warnings: [], sha256: 'a'.repeat(64) },
  tasks, counts: count(tasks), needsYou: tasks.filter((t) => t.needsYou).map((t) => t.id), ...(o.team ? { team: o.team } : {}) });

/** GET …/tasks for a Team project. `who`: the people in it (ana first); `only`: the task numbers, all when left out. */
export function teamAnswer({ who = Object.keys(PEOPLE), only = null, now = NOW, version = 12 } = {}) {
  const person = (k) => (k === 'none' ? null : { person: PEOPLE[k][0], name: PEOPLE[k][1], here: k === 'ana' });
  const tasks = TASKS.filter((t) => (!only || only.includes(t.n)) && (t.who === 'none' || who.includes(t.who))).map((t) => {
    const p = person(t.who); const mine = t.who === 'ana'; const h = H[t.mono];
    const age = t.state === X ? null : minutes(t.age);
    const at = t.state === X ? clock(t.at) : age === null ? null : now - age * M;
    const ref = !h ? null : mine ? MINE[t.mono] : `u${PEOPLE[t.who][0]}:${h[0]}@1a2b3c4d`;
    const asker = t.ask || t.ok; const rk = asker && Object.keys(PEOPLE).find((k) => PEOPLE[k][1] === asker && who.includes(k));
    const reviewer = asker ? { review: rk ? asker : 'Claude Code · MacBook Pro', reviewAgent: rk ? 'u' + PEOPLE[rk][0] : MINE.CC, reviewPerson: person(rk || 'ana'), reviewAnswer: 'accepted' } : {};
    const from = !mine && h && at ? { person: PEOPLE[t.who][0], name: PEOPLE[t.who][1], agent: h[1], computer: THEIR_PC[t.who], asOf: new Date(now - ASOF[t.who] * M).toISOString() } : null;
    return { ...base, id: id(t.n), title: t.title, state: t.state, since: at ? new Date(at).toISOString() : null, source: t.state === O || t.state === X ? 'spec' : 'report',
      by: !h ? null : mine ? `${h[1]} · ${t.mono === 'AG' ? 'Mac mini' : 'MacBook Pro'}` : `${PEOPLE[t.who][1]} · ${h[1]} · ${THEIR_PC[t.who]}`, byAgent: t.asked ? null : ref, pr: pr(t.pr), ...reviewer,
      ...(t.ok ? { reviewed: { result: 'approved', agent: reviewer.reviewAgent, at: new Date(now - 12 * M).toISOString(), outdated: false, by: reviewer.review } } : {}),
      merge: t.merge ? 'you' : null, needsYou: t.merge ? 'merge' : t.mine ? 'blocked' : null,
      after: t.after ? [t.after] : [], needs: t.after ? [t.after] : [], reportNote: t.mine ? 'Keep the old filter names in saved searches, or rename them for everyone?' : t.say || null,
      person: p, answer: t.asked ? 'waiting' : p ? 'accepted' : null, offeredTo: t.asked ? p : null, offeredReview: null, declinedBy: null, reviewPerson: reviewer.reviewPerson || null, reviewAnswer: reviewer.reviewAnswer || null,
      waitsFor: t.wait && !t.mine ? t.wait.replace('Waits for ', '') : null, teamHandoff: null,
      teamReport: from ? { from, saved: new Date(at).toISOString(), state: t.state === B_ ? 'blocked' : t.state === X ? RV : t.state, pr: null, note: t.say || null, removed: [] } : null,
      ...(t.state === X && at ? { github: { state: 'merged', seenAt: new Date(at).toISOString(), mergedAt: new Date(at).toISOString() } } : {}) };
  });
  const people = who.map((k) => ({ ...person(k), asOf: new Date(now - (ASOF[k] || 1) * M).toISOString(), confirmation: 'confirmed', login: k + '-demo', state: 'joined', owner: k === 'ana', computers: [],
    agents: (k === 'ana' ? ['CC', 'CX', 'AG'] : [...new Set(TASKS.filter((t) => t.who === k).map((t) => t.mono))]).map((m) => ({ id: H[m][0], label: H[m][1], computer: k === 'ana' ? 'MacBook Pro' : THEIR_PC[k], lastSaved: null })) }));
  return answer(now, tasks, { version, goal: GOAL_TEAM, team: { state: 'active', owner: 'Ana Kos', you: 'Ana Kos', login: 'ana-demo', youAreOwner: true, brain: { id: 'b1', label: 'Platform team' }, unconfirmed: [], people,
    planner: { person: 100, name: 'Ana Kos', agent: 'Claude Code', computer: 'MacBook Pro', here: true, gone: false }, plannerOffer: null, asked: [], moved: [], held: [],
    connection: { state: 'ok', reason: null, checkedAt: new Date(now - M).toISOString(), sentAt: new Date(now - M).toISOString(), secondWriter: false, message: null, notSent: { count: 0, tasks: [] }, waitingLong: false }, notices: [], noticeItems: [] } });
}

const SOLO = [['T-001', 'Search index migration', 'CX', 49], ['T-002', 'Signed links for shared searches', 'AG', 52], ['T-003', 'Filter chips that remember the last search', 'CX', 53], ['T-004', 'Clean print and PDF output for every ticket and result page', 'AG', 0], ['T-005', 'Highlight the matching words in long tickets', 'CX', 0], ['T-006', 'Help page for search, filters and printing', 'AG', 0]];
/**
 * GET …/tasks for one person, by the picture's name:
 *   'start' (just on) · 'day' (e-one-person) · 'approved' (f-1) · 'merged' (f-2) · 'unseen' (f-3) · 'done' (f-4) · 'many' (more than 12)
 */
export function soloAnswer(kind = 'day', { now = NOW } = {}) {
  if (kind === 'start') return { ...answer(now, [], { version: 0, goal: '' }), spec: { present: false } };
  if (kind === 'many') {
    const tasks = TASKS.filter((t) => t.who !== 'none' && t.n < 33).map((t, i) => { const k = t.mono === 'OC' ? 'CX' : t.mono; const min = minutes(t.age);
      return { ...base, id: id(t.n), title: t.title, state: t.state, since: min ? new Date(now - min * M).toISOString() : null, source: t.state === O || t.state === X ? 'spec' : 'report', by: `${H[k][1]} · ${k === 'AG' ? 'Mac mini' : 'MacBook Pro'}`, byAgent: MINE[k], pr: pr(t.pr),
        ...(t.state === RV ? { review: 'Claude Code · MacBook Pro', reviewAgent: MINE.CC } : {}), merge: t.merge ? 'you' : null, needsYou: t.state === B_ ? 'blocked' : t.merge ? 'merge' : null, reportNote: t.state === B_ ? 'Keep the old filter names?' : t.say || null, after: t.after ? [t.after] : [], i }; });
    return answer(now, tasks.map(({ i, ...t }) => t), { version: 7, goal: GOAL_TEAM });
  }
  const st = { day: [X, RV, B_, G, O, O], approved: [X, RV, RV, O, O, O], merged: [X, X, RV, O, O, O], unseen: [X, RV, RV, O, O, O], done: [X, X, X, X, X, X] }[kind];
  const since = { day: [2000, 240, 6, 3], approved: [2000, 60, 30], merged: [2000, 2, 30], unseen: [2000, 60, 30], done: [290, 64, 120, 60, 50, 2] }[kind];
  const ask = { review: 'Claude Code · MacBook Pro', reviewAgent: MINE.CC };
  const tasks = SOLO.map(([tid, title, k, n], i) => {
    const t = { ...base, id: tid, title, state: st[i], by: `${H[k][1]} · ${k === 'AG' ? 'Mac mini' : 'MacBook Pro'}`, byAgent: MINE[k], pr: st[i] === O ? null : pr(kind === 'done' ? 49 + i * 3 : n), since: since[i] ? new Date(now - since[i] * M).toISOString() : null, source: st[i] === O || st[i] === X ? 'spec' : 'report' };
    if (st[i] === O) t.after = kind === 'day' ? [['T-003'], ['T-004']][i - 4] : [];
    if (st[i] === B_) { t.needsYou = 'blocked'; t.reportNote = 'Keep the old filter names in saved searches, or rename them for everyone?'; t.pr = null; }
    if (st[i] === G) t.reportNote = 'Print styles written, now checking the dark theme against `/tickets/1042`';
    if (st[i] === RV) { Object.assign(t, ask); if (i === 1) Object.assign(t, { merge: 'you', needsYou: 'merge', note: kind === 'approved' ? 'touches security' : null, reviewed: { result: 'approved', agent: MINE.CC, at: new Date(now - 12 * M).toISOString(), outdated: false, by: 'Claude Code · MacBook Pro' } }); }
    if (kind === 'unseen' && i === 1) t.github = { state: 'no-access', seenAt: new Date(now).toISOString() };
    if ((kind === 'merged' && i === 1) || kind === 'done') { t.github = { state: 'merged', seenAt: new Date(now).toISOString(), mergedAt: new Date(now - since[i] * M).toISOString() }; if (kind === 'merged') Object.assign(t, { source: 'github', ...ask }); }
    return t;
  });
  const a = answer(now, tasks, { version: { day: 4, approved: 2, merged: 2, unseen: 2, done: 3 }[kind], savedMin: { day: 12, done: 60 }[kind] || 180 });
  a.orchestration.agents[1].lastSaved = new Date(now - (kind === 'day' ? 6 : 30) * M).toISOString();
  if (kind !== 'day') { a.orchestration.agents[2].lastSaved = new Date(now - 60 * M).toISOString(); a.orchestration.agents[2].presence = 'used'; }
  return a;
}

const DAY_SAVES = [[285, 'CC', 'Plan 1'], [262, 'CX', 'T-001'], [248, 'AG', 'T-002'], [196, 'CX', 'T-001'], [160, 'CC', 'Plan 2'], [136, 'CX', 'T-004'], [104, 'AG', 'T-002'], [78, 'CC', 'Plan 3'], [66, 'CX', 'T-003'], [40, 'AG', 'T-004'], [12, 'CC', 'Plan 4'], [6, 'CX', 'T-003'], [3, 'AG', 'T-004']];
const MERGE_SAVES = [[285, 'CC', 'Plan 1'], [262, 'CX', 'T-001'], [248, 'AG', 'T-002'], [196, 'CX', 'T-001'], [160, 'CC', 'Plan 2'], [128, 'CX', 'T-003'], [70, 'AG', 'T-002'], [30, 'CX', 'T-003'], [12, 'CC', 'T-002']];
/** GET …/saves. kind: 'team' · 'team-all' (with the days before) · 'day' · 'merge' · 'start' */
export function savesAnswer(kind, { now = NOW } = {}) {
  const raw = kind === 'team' || kind === 'team-all' ? SAVES6.filter((s) => s[1] === 'ana').concat(kind === 'team-all' ? SAVES_BEFORE.filter((s) => s[1] === 'ana' && s[0] > 336) : []).map(([m, , k, , cap]) => [m, k, cap])
    : kind === 'start' ? [[5200, 'AG', ''], [3600, 'CC', ''], [1600, 'AG', ''], [1590, 'AG', ''], [3, 'CC', '']] : kind === 'merge' ? MERGE_SAVES : DAY_SAVES;
  // T-012 as picture e-finished-task tells it: each save its own state and sentence; two saves of the plan and what they changed.
  const T12 = { 4180: ['released', 'Cannot repeat the fault on this computer'], 2700: ['in-progress', 'Branch made, the fault can be repeated'], 1505: ['in-progress', 'Restart keeps the index, one test left'], 1370: ['in-review', 'The index is kept on disk and read again in 2 seconds'], 1318: ['', 'All checks green, one name made clearer'] };
  const PLAN12 = { 3: { new: true, state: 'todo', by: MINE.CX }, 6: { by: MINE.AG } };
  const WHAT = { 'T-004': 'Print styles written, now checking the dark theme' };
  const saves = raw.slice().sort((a, b) => a[0] - b[0]).map(([min, k, cap]) => { const [stream, machine] = MINE[k].split('/'); const plan = /^Plan (\d+)$/.exec(cap);
    return { at: new Date(now - min * M).toISOString(), stream, machine, computerKey: machine, harnessId: H[k][0], rowId: H[k][0], label: H[k][1], headline: (cap === 'T-012' && T12[min] ? T12[min][1] : WHAT[cap]) || (plan ? 'The plan, version ' + plan[1] : 'Work on ' + (cap || 'the search')), bytes: 2400, kept: 'headline',
      ...(plan ? { kind: 'spec', version: Number(plan[1]), tasks: PLAN12[plan[1]] ? [{ id: 'T-012', change: PLAN12[plan[1]] }] : [] } : cap ? { tasks: [k === 'CC' ? { id: cap, review: 'approved' } : { id: cap, state: (cap === 'T-012' && T12[min] && T12[min][0]) || 'in-progress' }] } : {}) }; });
  return { ok: true, now: new Date(now).toISOString(), window: { days: kind === 'team-all' ? 'all' : 7, from: null }, saves, perDay: [], streams: [], partial: false, totals: { saves: saves.length, windowSaves: saves.length, kept: 3, latest: 3, older: 0, replaced: saves.length - 3, computers: 2 } };
}

/** GET …/plan-at for the Team project: before Monday 09:30 nothing is known; until Thursday plan 9's tasks, then today's. */
export function planAtAnswer(iso, { now = NOW } = {}) {
  const t = Date.parse(iso); const from = new Date(2027, 0, 11, 9, 30).getTime();
  const head = { ok: true, domain: 'work', project: 'ticket-search', at: new Date(t).toISOString(), from: new Date(from).toISOString() };
  if (t < from) return { ...head, known: false, reason: 'before-history', complete: false, tasks: [], unknown: [], missing: 0 };
  const today = t > new Date(2027, 0, 14).getTime();
  const stops = [[4600, 3], [3300, 6], [1590, 9], [335, 10], [170, 11], [12, 12]].map(([m, v]) => [now - m * M, v]).filter(([a]) => a <= t);
  const [savedAt, version] = stops[stops.length - 1] || [from, 3];
  const tasks = TASKS.filter((x) => today || x.n < 36).map((x) => { const state = today ? x.state : AT9[x.n] || x.state; const at = clock(x.at);
    return { id: id(x.n), title: x.title, state, source: 'spec', planState: state, by: x.who === 'none' ? null : x.who === 'ana' ? MINE[x.mono] : '@' + x.who + '-demo', review: state === RV ? MINE.CC : null, pr: x.pr ? '#' + x.pr : null, since: state === X && at ? new Date(at).toISOString() : null }; });
  return { ...head, known: true, reason: null, complete: true, version, savedAt: new Date(savedAt).toISOString(), orchestrator: MINE.CC, goal: version < 6 ? 'Search 40,000 tickets in under 200 ms.' : GOAL_TEAM.replace(/\*/g, ''), goalCut: false, tasks, unknown: [], missing: 0 };
}
