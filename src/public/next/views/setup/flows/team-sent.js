// views/setup/flows/team-sent.js — WHAT THE TEAM SEES, READ BY A PERSON
// (v4.19.0). PURE: the files of GET /api/team/:d/:p/sent, exactly as they
// went, turned into plain lines.
//
// NOTHING IS LEFT OUT. Every value of every file is TAKEN by the line that
// says it; whatever no line took (a field a later version adds, a section
// nobody expected) is listed under "Also sent", by its own name, and is in
// `missing`, so test-setup-team.js goes red until it has a sentence. Texts
// written by an agent are shown word for word. The files themselves are Pro's.

import { fmtAge } from '../../../shared/format.js';
import { monogram } from '../../projects/model.js';
import { TASK_STATES, TEAM_SETUP, TEAM_SENT as S, cleanName, joinList } from '../../../shared/words.js';

const STATE = { todo: 'To do', 'in-progress': 'In progress', 'in-review': 'In review', merged: 'Merged', blocked: 'Blocked', canceled: 'Canceled', done: 'Done' };
const stateWord = (s) => (TASK_STATES.indexOf(STATE[s]) !== -1 ? STATE[s] : String(s));
const parse = (t) => { try { return JSON.parse(t); } catch { return undefined; } };
/** Every single value of a JSON document by its address ("computer.name"); an empty list or object is one value. */
export function leavesOf(v, at = '', out = new Map()) {
  const kids = v && typeof v === 'object' ? Object.entries(v) : null;
  if (kids && kids.length) for (const [k, x] of kids) leavesOf(x, at ? at + '.' + k : k, out); else out.set(at, v);
  return out;
}
/** A document whose values are handed out once each; `rest()` is what nobody asked for. */
function taker(doc) {
  const left = leavesOf(doc);
  return {
    take(at) { const v = left.has(at) ? left.get(at) : undefined; left.delete(at); return v === null || (Array.isArray(v) && !v.length) || (v && typeof v === 'object') ? undefined : v; },
    count(at) { let n = 0; while ([...left.keys()].some((k) => k === at + '.' + n || k.startsWith(at + '.' + n + '.'))) n++; return n; },
    keys(at) { return [...new Set([...left.keys()].filter((k) => k.startsWith(at + '.')).map((k) => k.slice(at.length + 1).split('.')[0]))]; },
    rest() { return [...left]; },
  };
}
function frontOf(text) {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(String(text).replace(/\r\n/g, '\n'));
  const front = {};
  if (m) for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) front[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  return { front, body: m ? m[2] : String(text) };
}

/**
 * @param files  [{ kind, path, task?, text }]
 * @param team   the project's team facts (names for GitHub's numbers)
 * @returns { you: { title, rest, rows }, project: { name, rows }, numbers: [{ k, v }], missing: [{ where, field, value }] }
 *   rows are shared/drawer.js drawerCard's. `numbers` are codes and counters: one sentence in Simple, the table in Pro.
 */
export function sentModel(files, team, now = Date.now()) {
  const list = Array.isArray(files) ? files : [];
  const missing = [];
  const numbers = [];
  const number = (label, value) => { if (value !== undefined && value !== '') numbers.push({ k: label, v: String(value) }); };
  const left = (where, t) => { for (const [field, value] of t.rest()) missing.push({ where, field, value }); };
  const age = (t) => (t ? fmtAge(t, now) || S.unknownTime : '');
  const people = team && Array.isArray(team.people) ? team.people : [];
  const isMe = (id) => people.some((x) => x.here && x.person === Number(id));
  const person = (id) => { const p = people.find((x) => x.person === Number(id)); return p ? p.name : S.account(id); };
  const login = (l) => { const p = people.find((x) => x.login === l); return p ? p.name : '@' + l; };
  const labels = new Map(); const computers = new Map();
  for (const p of people) for (const a of p.agents || []) if (!labels.has(a.id)) labels.set(a.id, a.label);
  const one = (kind) => list.find((f) => f.kind === kind);
  // Names first: the other files speak of agents and computers by their ids.
  const member = parse((one('member') || {}).text); const me = parse((one('me') || {}).text);
  if (member && member.computer) computers.set(member.computer.id, cleanName(member.computer.name));
  for (const a of me && Array.isArray(me.agents) ? me.agents : []) labels.set(a.id, a.label);
  const agent = (id) => (id === 'agent' ? S.anAgent : cleanName(labels.get(id) || id));
  const ref = (r) => { const v = String(r); if (v[0] === '@') return login(v.slice(1)); const m = /^([^@]+)@(.+)$/.exec(v); return m ? agent(m[1]) + ' · ' + (computers.get(m[2]) || S.otherComputer) : v; };

  const you = []; const project = []; const goals = []; const head = { name: '', computer: '', times: [] }; let projectName = ''; let tasksRow = null; const aides = [];
  const tasks = new Map();
  const task = (id) => { if (!tasks.has(id)) tasks.set(id, { title: '', rows: [], texts: [] }); return tasks.get(id); };

  for (const f of list) {
    const name = f.kind === 'handoff' ? TEAM_SETUP.fileHandoff(f.task) : TEAM_SETUP.files[f.kind] || f.path;
    const doc = f.kind === 'answers' ? String(f.text).split('\n').filter(Boolean).map(parse) : ['spec', 'handoff'].indexOf(f.kind) === -1 ? parse(f.text) : null;
    if (doc === undefined || (Array.isArray(doc) && doc.indexOf(undefined) !== -1) || (doc && !TEAM_SETUP.files[f.kind])) { missing.push({ where: name, field: f.path, value: f.text }); continue; }
    const t = taker(doc);
    if (f.kind === 'format') {
      const app = t.take('app'); number(S.app, app);
      number(S.format + ' · ' + name, t.take('v'));
    } else if (f.kind === 'member') {
      head.name = String(t.take('name') || ''); head.computer = String(t.take('computer.name') || '');
      number(S.computerNumber, t.take('computer.id'));
    } else if (f.kind === 'me') {
      const joined = t.take('joinedAt'); const gone = t.take('leftAt');
      if (joined) head.times.push(S.joined(age(joined))); if (gone) head.times.push(S.left(age(gone)));
      for (let i = 0, n = t.count('agents'); i < n; i++) { const id = t.take('agents.' + i + '.id'); const label = t.take('agents.' + i + '.label'); const at = t.take('agents.' + i + '.lastSaved'); you.push({ mono: monogram(id, label), title: String(label || id), end: at ? S.lastSave(age(at)) : S.noSave }); }
      t.take('agents');
      const share = t.take('share.handoffs'); if (share !== undefined) you.push({ icon: 'handoff', title: share ? S.handoffsOn : S.handoffsOff, sub: '' });
      const yes = t.take('orchestrates'); const who = t.take('orchestratesAgent'); const no = t.take('declined');
      if (yes !== undefined) { you.push({ icon: 'choice', title: S.plansYes, sub: who ? agent(who) : '' }); number(S.request, yes); }
      if (no !== undefined) { you.push({ icon: 'choice', title: S.plansNo, sub: '' }); number(S.request, no); }
    } else if (f.kind === 'team') {
      projectName = String(t.take('name') || '');
      const p = t.take('orchestrator.person'); const a = t.take('orchestrator.agent');
      project.push({ ...(a ? { mono: monogram(a, agent(a)) } : { icon: 'choice' }), title: isMe(p) ? S.plansYours(a ? agent(a) : '') : S.plans(person(p), a ? agent(a) : '') });
      number(S.plansSince, t.take('orchestrator.since'));
      for (let i = 0, n = t.count('previous'); i < n; i++) {
        // Who planned before is a line only when it is somebody else than who plans now; the change it began with is always a number.
        const was = t.take('previous.' + i + '.person'); const title = S.plannedBefore(isMe(was) ? 'You' : person(was));
        if (was !== p && !project.some((x) => x.title === title)) project.push({ icon: 'choice', title });
        number(S.plannedSince(isMe(was) ? S.you2 : person(was)), t.take('previous.' + i + '.since'));
      }
      const next = t.take('next.person'); if (next !== undefined) { project.push({ icon: 'choice', title: S.askedToPlan(person(next)), sub: '' }); number(S.request, t.take('next.offer')); }
      for (let i = 0, n = t.count('removed'); i < n; i++) {
        const who = person(t.take('removed.' + i + '.person')); project.push({ icon: 'x', title: S.removed(who), sub: age(t.take('removed.' + i + '.at')) });
        for (const c of t.keys('removed.' + i + '.until')) number(S.lastOf(who), c + ' · ' + t.take('removed.' + i + '.until.' + c));
        t.take('removed.' + i + '.until');
      }
      const stop = t.take('stopped'); if (stop) project.push({ icon: 'x', title: S.stopped(age(stop)), sub: '' });
      for (const k of ['previous', 'next', 'removed']) t.take(k);
      number(S.projectNumber, t.take('key')); number(S.projectVersion, t.take('version')); number(S.format + ' · ' + name, t.take('v'));
    } else if (f.kind === 'reports') {
      for (let i = 0, n = doc.length; i < n; i++) {
        const g = (k) => t.take(i + '.' + k); const id = g('task'); const x = task(id); const note = g('note'); const pr = g('pr'); const result = g('review');
        if (result !== undefined) {
          const commit = g('commit'); number(S.reviewAbout(id), g('about'));
          x.rows.push({ icon: 'send', title: S.reviewResult(result), sub: [agent(g('agent')), age(g('at')), commit ? S.commit(commit) : ''].filter(Boolean).join(' · ') });
          continue;
        }
        x.rows.push({ icon: 'send', title: S.report(stateWord(g('state'))), sub: [agent(g('agent')), age(g('at')), pr ? S.pr(pr) : ''].filter(Boolean).join(' · ') });
        if (note) x.texts.push({ label: S.reportNote, text: String(note) });
      }
    } else if (f.kind === 'answers') {
      for (let i = 0, n = doc.length; i < n; i++) {
        const g = (k) => t.take(i + '.' + k); const id = g('task'); const kind = g('kind'); const a = g('agent'); const said = g('answer');
        task(id).rows.push({ icon: 'person', title: S.answer(said, kind), sub: [a ? ref(a) : '', age(g('at'))].filter(Boolean).join(' · ') });
        number(S.answerText(id), g('text'));
      }
    } else if (f.kind === 'handoff') {
      const { front, body } = frontOf(f.text); const h = taker(front); const x = task(h.take('task') || f.task);
      x.texts.push({ label: S.handoffHead([agent(h.take('agent')), age(h.take('saved'))].filter(Boolean).join(', ')), text: body.trim() });
      number(S.format + ' · ' + name, h.take('curator-task-handoff')); left(name, h);
    } else if (f.kind === 'spec') {
      const { front, body } = frontOf(f.text); const h = taker(front);
      const by = h.take('orchestrator'); const saved = h.take('saved');
      const written = S.tasksBy(by ? ref(by) : S.anAgent, age(saved));
      const helpers = h.take('agents'); if (helpers) aides.push({ icon: 'harness', title: S.agents, sub: String(helpers).split(', ').map(ref).join(', ') });
      for (const pair of String(h.take('people') || '').split(', ').filter(Boolean)) { const [l, id] = pair.split('='); number(S.account(l) + (person(id) !== S.account(id) ? ' (' + person(id) + ')' : ''), id); }
      for (const pair of String(h.take('offers') || '').split(', ').filter(Boolean)) { const [id, v] = pair.split('='); number(S.givenIn(id), v); }
      for (const pair of String(h.take('earlier') || '').split(', ').filter(Boolean)) { const [id, who] = pair.split('='); task(id).rows.push({ icon: 'undo', title: S.hadBefore(joinList(String(who).split('+').map(person))), sub: '' }); }
      number(S.tasksVersion, h.take('version')); number(S.projectVersion, h.take('team')); number(S.projectNumber, h.take('project')); number(S.format + ' · ' + name, h.take('curator-spec'));
      left(name, h);
      let at = '';
      const text = { title: [], '## Goal': [], '## Decisions': [] };
      for (const l of body.split('\n')) {
        if (/^# /.test(l) && !at) { text.title.push(l.slice(2)); continue; }
        if (/^## (Goal|Decisions|Tasks)$/.test(l)) { at = l; continue; }
        if (at === '## Tasks') {
          const m = /^- \[[ x]\] (T-\d+) (.*)$/.exec(l);
          if (!m) { if (l.trim()) missing.push({ where: name, field: 'Tasks', value: l }); continue; }
          const [title, ...parts] = m[2].split(' | '); const x = task(m[1]); x.title = title;
          const p = taker(Object.fromEntries(parts.map((y) => { const i = y.indexOf(': '); return i === -1 ? [y, y] : [y.slice(0, i), y.slice(i + 2)]; })));
          const owner = p.take('by'); const review = p.take('review'); const needs = p.take('needs'); const pr = p.take('pr'); const note = p.take('note'); const merge = p.take('merge');
          x.rows.unshift({ icon: 'markdown', title: stateWord(p.take('status')), sub: [owner ? ref(owner) : '', review ? S.review(ref(review)) : '', needs ? S.needs(needs) : '', pr ? S.pr(pr) : '', merge ? S.mergeYou : ''].filter(Boolean).join(' · ') });
          if (note) x.texts.unshift({ label: S.taskNote, text: note });
          left(name + ' · ' + m[1], p);
        } else if (text[at]) text[at].push(at === '## Goal' || at === '## Decisions' ? l.replace(/^(\s*)[-*] /, '$1') : l); else if (l.trim()) missing.push({ where: name, field: at || S.body, value: l });
      }
      tasksRow = { icon: 'markdown', title: text.title.join(' ') || S.tasks, sub: written };
      const goal = text['## Goal'].join('\n').trim(); const dec = text['## Decisions'].join('\n').trim();
      if (goal) goals.push({ label: S.goal, text: goal }); if (dec) goals.push({ label: S.decisions, text: dec });
      continue;
    }
    if (f.kind !== 'handoff') left(name, t);
  }
  // Two files may say one number (the project's, the format's): once is enough.
  const seen = new Set();
  const once = numbers.filter((r) => { const k = r.k + '\n' + r.v; return !seen.has(k) && seen.add(k); });
  // Who plans comes first, then the list of tasks and what is in it.
  if (tasksRow) project.push(tasksRow, ...aides);
  for (const g of goals) project.push({ icon: g.label === S.goal ? 'project' : 'choice', title: g.label, texts: [{ text: g.text }] });
  // One line per task: how it stands and who has it, then its notes and short handoffs, whole.
  for (const [id, x] of [...tasks].sort(([a], [b]) => (a < b ? -1 : 1))) project.push({ icon: 'markdown', title: (id + ' ' + x.title).trim(), sub: x.rows.map((r) => [r.title, r.sub].filter(Boolean).join(' · ')), texts: x.texts });
  return { you: { title: head.name ? TEAM_SETUP.you(head.name) : S.you, rest: [head.computer, ...head.times].filter(Boolean).join(' · '), rows: you }, project: { name: projectName || (team && team.name) || '', rows: project }, numbers: once, missing };
}
