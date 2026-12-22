// scripts/fixtures/setup-layers/worlds.mjs — the three invented people of the approved pictures (v4.22.0,
// setup-design/01–10): a first day, one computer, and 20 projects with six agents and a team. The answers of
// GET /api/setup/connect/overview, /item and /runs, in the shapes routes/setup-overview.js gives them.
// No personal data. Read by test-setup-layers.js and e2e-setup-wide.mjs.
const W = (simple, pro) => ({ simple, pro: pro || simple });
const MIN = 60e3; const HR = 60 * MIN; const DAY = 24 * HR;
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const sec = (id, title, o) => ({ id, title, place: 'main', counted: true, state: 'ready', summary: W(''), items: [], actions: [], ...o });
const more = (id, title, o) => sec(id, title, { place: 'more', counted: false, ...o });
const LABEL = { 'claude-code': 'Claude Code (terminal)', 'claude-desktop': 'Claude app', codex: 'Codex', antigravity: 'Antigravity', opencode: 'OpenCode', cursor: 'Cursor (custom)' };
const harness = (id, o = {}) => ({ id: 'harness:' + id, kind: 'harness', state: 'ready', title: W(LABEL[id]), summary: W(''), failed: false, skills: 'current', manual: false, removable: id !== 'cursor', use: W('2 hr ago'), ...o });
const project = (domain, name, o = {}) => ({ id: 'project:' + domain + '/' + name, kind: 'project', state: 'ready', title: W(name), summary: W(''), needs: [], folderSet: true, knowledgeOnly: false, group: 'in-use', ...o });
const domain = (d, n) => ({ id: 'domain:' + d, kind: 'domain', state: n ? 'ready' : 'needs-you', title: W(d), summary: W(n ? n + ' pages' : 'No pages yet · add a source') });
const ghRow = (id, kind, name, o) => ({ id, kind, name, owner: null, can: 'rw', state: 'works', level: null, stopped: false, repos: [], saved: true, removable: false, endsAt: null, noEnd: false, checkedAt: ago(20 * MIN), refusedAt: null, account: 'ana', tokenKind: 'fine-grained', ...o });
const repo = (r) => ({ repo: r, name: r.split('/')[1], opens: true });
const start = (key, folder = true) => sec('get-started', 'Get started', { state: key ? 'ready' : 'needs-you', items: [
  { id: 'api-key', kind: 'api-key', state: key ? 'ready' : 'needs-you', title: W('API key'), summary: W(key ? 'API key set' : 'Add an API key'), names: key ? ['Gemini'] : [] },
  { id: 'knowledge-folder', kind: 'knowledge-folder', state: folder ? 'ready' : 'needs-you', title: W('Knowledge folder'), summary: W('Chosen'), place: '~/Documents/Curator' }] });
const backup = (facts, o = {}) => more('backup', 'Backup', { state: facts ? 'ready' : 'off', ...o, items: [{ id: 'backup', kind: 'backup', state: facts ? 'ready' : 'off', title: W('Backup'), summary: W(''), facts: facts || { repo: '', lastBackupAt: null, auto: false, computers: [] } }] });
const wrap = (computer, sections) => ({ ok: true, v: 2, computer: { name: computer || 'This computer', named: !!computer, platform: 'darwin' }, counted: 4, ready: 4, next: null, agentsOnly: false, sections });

export const NAMES = Object.freeze(['atlas-web', 'billing-api', 'canal-survey', 'engine-sim', 'exhibit-site', 'field-guide', 'harbour-map', 'lab-notes', 'museum-app', 'search-tool', 'ticket-form']);
export const AWAY = Object.freeze(['choir-site', 'dune-model', 'lecture-series', 'night-sky', 'observing-log', 'old-mill', 'recipe-box', 'star-atlas', 'tram-times']);

/** The day The Curator was installed. */
export const firstDay = () => wrap('', [start(false), sec('your-brain', 'Your brain', { state: 'needs-you' }),
  sec('connect', 'Connect your AI agent', { state: 'needs-you', items: [harness('claude-desktop', { state: 'off', use: null, skills: null }), harness('claude-code', { state: 'off', use: null, skills: null })], hidden: [], phone: { setUp: false } }),
  sec('agents-brain', 'Agents’ brain', { state: 'needs-you' }), more('team', 'Team’s brain', { state: 'off', teams: [] }), backup(null), more('github', 'GitHub access', { state: 'off', rows: [] }), more('messaging', 'Messaging', { state: 'off' })]);

/** One computer with its backup. */
export const oneComputer = () => wrap('MacBook Air', [start(true), sec('your-brain', 'Your brain', { items: [domain('garden', 41), domain('thesis', 120)] }),
  sec('connect', 'Connect your AI agent', { items: [harness('claude-desktop'), harness('claude-code')], hidden: [], phone: { setUp: false } }),
  sec('agents-brain', 'Agents’ brain', { items: [project('thesis', 'thesis'), project('garden', 'garden-plan')] }), more('team', 'Team’s brain', { state: 'off', teams: [] }),
  backup({ repo: 'nora/brain', lastBackupAt: ago(3 * HR), auto: true, computers: [{ name: 'MacBook Air', here: true, lastBackupAt: ago(3 * HR) }] }),
  more('github', 'GitHub access', { rows: [ghRow('backup', 'backup', 'Backup', { owner: 'nora', repos: [repo('nora/brain')], endsAt: ago(-335 * DAY) })] }), more('messaging', 'Messaging', { state: 'off' })]);

/** 20 projects, six agents, a team; one token stopped, one project's instructions missing, one update. */
export const teamPerson = () => wrap('Studio Mac', [start(true), sec('your-brain', 'Your brain', { items: ['work', 'field', 'museum', 'papers', 'people', 'places', 'tools'].map((d) => domain(d, 90)) }),
  // The server lists by last use: what the person sees never follows it.
  sec('connect', 'Connect your AI agent', { items: ['codex', 'cursor', 'claude-desktop', 'opencode', 'claude-code', 'antigravity'].map((id) => harness(id)), hidden: [], phone: { setUp: true, asOfBackup: ago(8 * MIN), updateAvailable: false } }),
  sec('agents-brain', 'Agents’ brain', { items: NAMES.slice().reverse().map((n) => project('work', n, n === 'engine-sim' ? { needs: [{ cls: 'instructions', tool: 'claude-code' }] } : {})), fold: { count: AWAY.length, words: W(''), items: AWAY.map((n) => project('work', n, { folderSet: false, needs: [{ cls: 'folder' }], group: 'idle', state: 'off' })) } }),
  more('team', 'Team’s brain', { state: 'off', tokenRefused: true, items: [{ id: 'sharedbrain:platform', kind: 'sharedbrain', state: 'needs-you', title: W('Platform team'), summary: W('GitHub token refused · Fix in Setup') }],
    teams: [{ domain: 'work', project: 'search-tool', people: ['Ben', 'Cara'] }, { domain: 'work', project: 'ticket-form', people: ['Ben'] }] }),
  sec('backup', 'Backup', backup({ repo: 'ana/brain', lastBackupAt: ago(8 * MIN), auto: true, computers: [{ name: 'Studio Mac', here: true, lastBackupAt: ago(8 * MIN) }, { name: 'Travel MacBook', here: false, lastBackupAt: ago(40 * MIN) }, { name: 'Mac mini', here: false, lastBackupAt: ago(26 * HR) }] })),
  more('github', 'GitHub access', { rows: [ghRow('backup', 'backup', 'Backup', { owner: 'ana', repos: [repo('ana/brain')], endsAt: ago(-243 * DAY) }),
    ghRow('sb:platform', 'sharedbrain', 'Platform team', { owner: 'acme-demo', repos: [repo('acme-demo/platform-brain')], state: 'refused', level: 'amber', stopped: true, refusedAt: ago(2 * HR), teams: 2 }),
    ghRow('code:acme-demo', 'code', 'Your code', { owner: 'acme-demo', can: 'r', repos: [repo('acme-demo/billing-api'), repo('acme-demo/ticket-form')], endsAt: ago(-152 * DAY) }),
    ghRow('phone', 'phone', 'Claude & ChatGPT', { owner: 'ana', can: 'r', repos: [repo('ana/brain')], endsAt: ago(-335 * DAY) })] }), more('messaging', 'Messaging', { state: 'off' })]);

const file = (name, state) => ({ name, state });
/** POST /api/setup/instructions-all/plan for the team's person: engine-sim lacks a section, exhibit-site has an earlier one. */
export const teamPlan = () => ({ ok: true, token: 't', projects: NAMES.map((project) => ({ domain: 'work', project, folder: project, ownership: 'own', files: [file('CLAUDE.md', project === 'engine-sim' ? 'no-section' : project === 'exhibit-site' ? 'older' : 'current')] })) });
const row = (id, simple, o) => ({ id, state: 'ready', words: W(simple), route: null, act: null, ...o });
const lane = (on) => row('lane', on ? 'Kept in step, 1 min ago' : 'Handoffs and Tasks travel with Back up now', { state: on ? 'ready' : 'off', act: on ? { words: W('Turn off'), lane: 'off' } : { words: W('Turn on…'), target: { section: 'backup', item: 'backup', flow: 'lane', args: {} } } });
/** GET /item for any of them. */
export function itemOf(id, o = {}) {
  if (id === 'backup') return { ok: true, id, kind: 'backup', title: W('Backup'), rows: [lane(o.lane === true)], actions: [] };
  if (/^harness:/.test(id)) return { ok: true, id, kind: 'harness', title: W(id.slice(8)), rows: [row('mcp', 'Connected · settings entry'), row('skills', 'Up to date'), row('last-call', '2 hr ago')], actions: [] };
  const name = id.split('/')[1];
  return { ok: true, id, kind: 'project', title: W(name), actions: [], rows: [row('folder', 'Project folder set', { facts: { display: '~/code/' + name } }), row('file:CLAUDE.md', 'Curator section up to date'), row('harness:claude-code', 'Claude Code (terminal) · Can continue'), row('harness:codex', 'Codex · Can continue')] };
}
const at = (days, h, m) => { const d = new Date(Date.now() - days * DAY); d.setHours(h, m, 0, 0); return d.toISOString(); };
export const teamRuns = () => ({ ok: true, runs: [{ runId: '20270114T134000Z-aaaaaa', kind: 'connect', at: ago(5 * MIN), items: [{ outcome: 'written', words: W('Codex connected') }] },
  { runId: '20270113T091200Z-bbbbbb', kind: 'instructions', at: at(1, 9, 12), items: [{ outcome: 'written', words: W('field-guide · agent instructions updated') }] }] });

export const WORLDS = Object.freeze({
  first: { overview: firstDay, plan: () => ({ ok: true, projects: [] }), runs: () => ({ ok: true, runs: [] }), lane: false },
  one: { overview: oneComputer, plan: () => ({ ok: true, projects: [] }), runs: () => ({ ok: true, runs: [] }), lane: false },
  team: { overview: teamPerson, plan: teamPlan, runs: teamRuns, lane: true },
});
/** The answer to one of Setup's reads in a world, or null (the real server answers). */
export function answerOf(world, method, url) {
  const w = WORLDS[world];
  const u = new URL(url, 'http://localhost');
  if (u.pathname === '/api/setup/connect/overview') return w.overview();
  if (u.pathname === '/api/setup/connect/runs') return w.runs();
  if (u.pathname === '/api/setup/instructions-all/plan') return w.plan();
  if (u.pathname === '/api/setup/instructions-all/team-left') return { ok: true, left: [] };
  if (u.pathname === '/api/setup/connect/item') return itemOf(u.searchParams.get('id'), { lane: w.lane });
  if (u.pathname === '/api/github-access/refresh') return { ok: false };
  return null;
}
