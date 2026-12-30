/**
 * start-stand-in.mjs: the answers of /api/start (contract section 5) without its routes, for test-start-page.js and e2e-start-list.mjs.
 *
 * page(scene): the answer of GET /api/start/:id for each state, invented data (yoga-studio, yoga-booking).
 * Loaded with `node --import` before src/server.js (START_STAND_IN=1) it answers /api/start itself, keeps the tickets, runs the steps and counts
 * the starts. POST /api/start-scene sets what stands there: { lists: [{ id, scene, … }], stepMs, changeAtPress, stopAt }.
 */
import { createHash } from 'node:crypto';
import http from 'node:http';

const H = { cl: { id: 'claude-code', name: 'Claude Code' }, cx: { id: 'codex', name: 'Codex' }, ag: { id: 'antigravity', name: 'Antigravity' } };
export const HARNESSES = H;
const at = (hm) => { const d = new Date(); const [h, m] = hm.split(':'); d.setHours(+h, +m, 0, 0); return d.toISOString(); };
const TASKS = ['Show the classes', 'Book a place', 'Send an e-mail after booking'];
export const STEPS = ['folder', 'brain', 'project', 'folder-record', 'connect', 'instructions', 'record'];
export const INSTRUCTIONS = '# yoga-booking\n\n## Working state\n\nThis project’s working state lives in The Curator (project yoga-studio/yoga-booking).\nMake your first action a call to get_project_context.\n';

const base = (id) => ({ ok: true, id, state: 'ready', sentAs: H.cl, savedAt: at('00:01'), problems: [],
  makes: { brain: { name: 'yoga-studio', isNew: true, onPhone: false }, project: 'yoga-booking', folder: { name: 'yoga-booking', in: '/Users/ana/Projects', display: '/Users/ana/Projects/yoga-booking' }, repository: true },
  connect: [H.cx], instructions: { file: 'AGENTS.md', text: INSTRUCTIONS, marker: 'yoga-studio/yoga-booking' }, goal: 'A page where people book a yoga class.', plans: H.cl, builds: [H.cx], checks: [H.ag], computer: 'Studio Mac', atOnce: 2, plannerMayStart: [H.ag],
  tasks: TASKS.map((title) => ({ title, by: H.cx })), leftForYou: [{ kind: 'sign-in', harness: 'codex', name: 'Codex' }], note: 'E-mail password', changes: [], run: null, record: null });
const ran = (state, done, o = {}) => ({ runId: 'r1', state, at: at('00:02'), computer: 'Studio Mac', steps: STEPS.slice(0, done).map((name) => ({ name, state: 'done' })), canUndo: true, canFinish: state === 'halfway', place: { brain: 'yoga-studio', project: 'yoga-booking' }, connect: [{ ...H.cx, seen: false }], ...o });
const add = (p, title) => ({ ...p, savedAt: at('00:03'), tasks: p.tasks.concat({ title, by: H.cx }) });
/** What the server reads in the project after the press: no plan yet, so the list's tasks, none of them done. */
export const WORK = { source: 'list', done: 0, total: 3, tasks: [], agents: ['claude-code', 'codex', 'antigravity'].map((id) => ({ id, saved: null })) };
const RECORD = { state: 'on', version: 1, by: 'studio-mac-1', at: at('00:02') };

export const SCENES = {
  ready: (p) => p,
  changed: (p) => ({ ...add(p, 'Cancel a booking'), state: 'changed', changes: [{ where: 'tasks[3]', what: 'new', now: { title: 'Cancel a booking', by: 'codex' } }] }),
  many: (p) => ({ ...add(p, 'Cancel a booking'), goal: 'A page where people book and cancel.', state: 'changed', changes: [{ where: 'goal', what: 'changed', old: p.goal, now: 'A page where people book and cancel.' }, { where: 'tasks[3]', what: 'new', now: { title: 'Cancel a booking', by: 'codex' } }, { where: 'tasks[4]', what: 'gone', old: { title: 'Take the money', by: 'codex' } }] }),
  draft: (p) => ({ ...p, state: 'draft' }),
  'two-lists': (p) => ({ ...p, state: 'two-lists' }),
  unreadable: (p) => ({ ok: true, id: p.id, state: 'unreadable', sentAs: H.cl, savedAt: p.savedAt, project: null, problems: [], line: 'tasks[2].title', error: 'tasks[2].title has a character that cannot be seen or is not plain text on one line.', basis: '', run: null, record: null }),
  ended: (p) => ({ ...p, state: 'ended' }),
  refused: (p) => ({ ...p, state: 'refused' }),
  taken: (p) => ({ ...p, problems: [{ reason: 'project-exists', error: 'You already have a project called yoga-booking.' }] }),
  'no-parent': (p) => ({ ...p, makes: { ...p.makes, folder: { ...p.makes.folder, in: null, display: null } }, problems: [{ reason: 'no-parent', error: 'Choose the folder for your projects first.' }] }),
  'own-brain': (p) => ({ ...p, makes: { ...p.makes, brain: { name: 'balcony-garden', isNew: false, onPhone: true }, repository: false } }),
  alone: (p) => ({ ...p, builds: [H.cl], checks: [], plannerMayStart: [], connect: [], leftForYou: [], note: null, tasks: p.tasks.map((t) => ({ ...t, by: H.cl })) }),
  running: (p) => ({ ...p, state: 'started', run: ran('running', 3, { canUndo: false }) }),
  halfway: (p) => ({ ...p, state: 'started', run: ran('halfway', 4) }),
  started: (p) => ({ ...p, state: 'started', run: ran('done', 7), work: WORK, record: RECORD }),
  planned: (p) => ({ ...p, state: 'started', run: ran('done', 7), record: RECORD, work: { source: 'plan', done: 1, total: 4, agents: [{ id: 'codex', saved: at('00:09') }, { id: 'claude-code', saved: at('00:08') }, { id: 'antigravity', saved: null }],
    tasks: [{ title: 'Show the classes', by: 'codex', state: 'merged' }, { title: 'Book a place', by: 'codex', state: 'in-progress' }, { title: 'Send an e-mail', by: 'codex', state: 'todo' }, { title: 'Pictures', by: 'opencode', state: 'todo' }] } }),
  partly: (p) => ({ ...p, state: 'started', run: ran('done', 7, { steps: STEPS.map((name) => ({ name, state: name === 'connect' ? 'partly' : 'done' })) }), record: RECORD }),
  undone: (p) => ({ ...p, state: 'refused', run: ran('undone', 7, { canUndo: false, undone: { what: 'brain', goes: 'stays', why: 'sent', brain: 'yoga-studio', project: 'yoga-booking' } }), record: { ...RECORD, state: 'off', version: 2 } }),
  conflict: (p) => ({ ...p, state: 'started', run: ran('done', 7), record: { state: 'conflict', version: 1, by: null, at: null } }),
};
export function page(scene, id = 'aaaaaaaaaaaa', over = {}) {
  const p = { ...SCENES[scene](base(id)), ...over };
  if (p.basis === undefined) p.basis = createHash('sha256').update(JSON.stringify([p.goal, p.tasks, p.makes, p.connect, p.sentAs])).digest('hex');
  return p;
}

// ── In the server's process ───────────────────────────────────────────────
if (process.env.START_STAND_IN === '1') {
  let W = { lists: [], stepMs: 150, elsewhere: [], early: 0 }; const tickets = new Map(); const log = []; let n = 0; let starts = 0;
  const one = (id) => W.lists.find((l) => l.id === id);
  const show = (l) => {
    const p = page(l.scene, l.id, l.over || {});
    if (p.state === 'two-lists' && W.lists.filter((x) => x.scene === 'two-lists').length < 2) p.state = 'ready';
    if (p.state === 'changed' && l.seen === p.basis) { p.state = 'ready'; p.changes = []; }
    if (l.run) { p.run = { ...l.run, steps: l.run.steps.map((s) => ({ ...s })) }; p.state = l.run.state === 'undone' ? 'refused' : 'started'; p.changes = []; p.record = l.run.state === 'done' ? RECORD : null; if (l.run.state === 'done') p.work = { ...WORK, total: p.tasks.length }; }
    return p;
  };
  const go = (l, from = 0) => { l.run = ran('running', from, { runId: l.run ? l.run.runId : 'run' + (++n), at: at('00:02'), canUndo: true });
    let i = from; const tick = () => { if (!l.run || l.run.state !== 'running') return; const s = l.run.steps; if (s.length) s[s.length - 1].state = 'done'; if (W.stopAt === i) { W.stopAt = null; l.run.state = 'halfway'; l.run.canFinish = true; return; } if (i >= STEPS.length) { l.run.state = 'done'; return; } s.push({ name: STEPS[i++], state: 'started' }); setTimeout(tick, W.stepMs); }; tick(); };
  const answer = async (req, res) => {
    let raw = ''; for await (const c of req) raw += c; const body = raw ? JSON.parse(raw) : {};
    const say = (o, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
    const no = (reason, error, status = 409, more = {}) => say({ ok: false, reason, error, ...more }, status);
    const u = req.url.split('?')[0];
    if (u === '/api/start-scene') { if (req.method === 'POST') { W = { stepMs: 150, elsewhere: [], ...body }; log.length = 0; starts = 0; tickets.clear(); } return say({ ok: true, log, starts }); }
    if (req.method !== 'GET') log.push([req.method, u, body]);
    if (u === '/api/start' || u === '/api/start/') return say({ ok: true, lists: W.lists.map((l) => { const p = show(l); return { id: l.id, state: p.state, project: p.makes ? p.makes.project : null, sentAs: p.sentAs, savedAt: p.savedAt, ...(p.error ? { line: p.line, error: p.error } : {}) }; }),
      halfway: W.lists.filter((l) => show(l).run && show(l).run.state === 'halfway').map((l) => ({ id: l.id, project: 'yoga-booking', at: at('00:02') })), elsewhere: W.elsewhere });
    if (u === '/api/start/seen') { W.elsewhere = []; return say({ ok: true }); }
    if (u === '/api/start/parent') { if (req.method === 'PUT') W.lists.forEach((l) => { if (l.scene === 'no-parent') l.scene = 'ready'; }); return say({ ok: true, path: body.path, display: body.path }); }
    const [, id, what] = /^\/api\/start\/([^/]+)(?:\/(\w[\w-]*))?$/.exec(u) || []; const l = one(id);
    if (!l) return no('list-unknown', 'There is no list with this list_id.', 404);
    const p = show(l);
    if (!what) return say(p);
    if (what === 'ticket') {
      if (body.what === 'start') { if (body.basis !== p.basis) return no('list_changed', 'The list has changed. Look again.', 409, { page: p }); if (p.state === 'changed') { if (!body.seen) return no('not_seen', 'Something is new. Look at it first.'); l.seen = p.basis; } else if (p.state !== 'ready') return no('not_ready', 'This list cannot start.'); }
      const t = 't' + (++n); const now = Date.now(); tickets.set(t, { id, what: body.what, basis: p.basis, ready: now + 2000 });
      return say({ ok: true, ticket: t, readyAt: new Date(now + 2000).toISOString(), expiresAt: new Date(now + 600000).toISOString(), ...(body.what === 'undo' ? { undo: { what: 'brain', goes: 'trash', why: null } } : {}) });
    }
    if (what === 'put-away') { W.lists = W.lists.map((x) => (x.id === id ? { ...x, scene: 'refused' } : x)); return say({ ok: true }); }
    if (what === 'press') {
      const t = tickets.get(body.ticket);
      if (!t || t.id !== id) return no('ticket_unknown', 'This press was already used, or The Curator was started again. Look again.');
      if (Date.now() < t.ready) return no('ticket_early', 'Take a moment to read it first.');
      tickets.delete(body.ticket);
      if (W.changeAtPress) { l.scene = W.changeAtPress; W.changeAtPress = null; return no('list_changed', 'The list has changed. Look again.'); }
      if (t.what === 'start' && show(l).basis !== t.basis) return no('list_changed', 'The list has changed. Look again.');
      if (t.what === 'undo') { l.run.state = 'undoing'; setTimeout(() => { l.run.state = 'undone'; l.run.canUndo = false; l.run.undone = W.undone || { what: 'brain', goes: 'trash', why: null, brain: 'yoga-studio', project: 'yoga-booking' }; }, W.stepMs * 2); } else { starts++; go(l, t.what === 'finish' ? l.run.steps.length : 0); }
      return say({ ok: true, runId: l.run.runId, what: t.what });
    }
    return no('unknown', 'No.', 404);
  };
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (ev, req, res, ...r) { if (ev === 'request' && /^\/api\/start(-scene)?(\/|\?|$)/.test(req.url)) { answer(req, res).catch((e) => { res.writeHead(500); res.end(String(e)); }); return true; } return emit.call(this, ev, req, res, ...r); };
}
