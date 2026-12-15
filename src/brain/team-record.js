/**
 * src/brain/team-record.js — v4.19.0: EVERY PRESS OF A PERSON in a Team project.
 *
 * Start, join, accept or decline a task, give it back, choose or take over who
 * plans, what is shared, leave, remove, stop, undo (CONTRACT-v4190 §2, §3, §6;
 * S-API.md §3). The app's routes call these after a press. No agent can:
 *
 * ── THIS MODULE IS NOT REACHABLE FROM mcp/ OR THE CLI ────────────────────
 * "An agent cannot accept for its person" is a property of the import graph,
 * not of a missing tool. scripts/test-team-accept.js walks every static and
 * dynamic import from mcp/server.js and bin/curator.js and fails if this file
 * is found. So neither the store (working-state.js) nor anything the MCP loads
 * (lane.js, the team transport) may ever import it.
 *
 * Two files are written, both in this person's own project folder:
 *   project.json `team`             compare-and-swap on `team.version`, under the
 *                                   domain lock, every other field kept; a file
 *                                   that exists and cannot be read is never
 *                                   overwritten, one by a newer version neither
 *   team-answers.<machine>.jsonl    append-only, this computer's own
 *
 * UNDO IS A NEW VERSION (restoreTeam), never the old bytes: the others take the
 * highest number, so a number that went back would lose to what they have read.
 */
import { mkdir } from 'fs/promises';
import { writeFileAtomic } from './atomic-write.js';
import { scrubPaths } from './scrub-paths.js';
import {
  __teamStore as store, listProjectAgents, listTeamProjects, readTeamCopies, normaliseOrchestration, machineId,
  PROJECT_META_FILENAME, PROJECT_META_VERSION, ORCHESTRATION_FORMAT,
} from './working-state.js';
import {
  TEAM_FORMAT, TEAM_LIMITS, ANSWERS, ANSWER_KINDS, normaliseTeam, isPersonId, isTeamRepo, isProjectKey, isLogin, isComputerId, ownerOfKey,
  newProjectKey, cleanPersonName, publicAgent,
} from './team-view.js';
import { isAgent } from './spec.js';

const refuse = (reason, message, extra = {}) => ({ ok: false, reason, message, ...extra });
const NOT_READ = `${PROJECT_META_FILENAME} cannot be read. It is never overwritten: repair it or set it aside, then try again.`;
const NEWER = 'This Team project was set up by a newer version of The Curator. Update The Curator on this computer first. Nothing was changed.';
// No name a person typed stands in a sentence of ours: `person` says who.
const ownerOf = (t) => (t.view ? { person: t.view.owner.id } : {});

/** Why a press cannot work on a project in this state, or null. */
function stateRefusal(t) {
  switch (t.state) {
    case 'active': case 'waiting': return null;
    case 'newer': return refuse('team-newer', t.notice || NEWER, ownerOf(t));
    case 'unreadable': return refuse('config_unreadable', NOT_READ, { status: 409 });
    case 'removed': return refuse('removed', t.notice, ownerOf(t));
    case 'stopped': return refuse('stopped', t.notice);
    default: return refuse('team-off', 'This is not a Team project. Nothing was changed.');
  }
}

/**
 * The one read-modify-write of `project.json`'s `team`. `decide(ctx)` gets
 * { t, cur (rec|null), raw, version (the new one), now, target } and answers a
 * refusal or { team, orchestration?, extra? }. `orchestration: null` removes it.
 */
async function change(domain, project, input, op, decide, { live = true } = {}) {
  const target = await store.checkProjectTarget(domain, project);
  if (!target.ok) return target;
  const i = input && typeof input === 'object' ? input : {};
  const noExpect = op === 'team-settle';
  if (!noExpect && (!Number.isInteger(i.expect) || i.expect < 0)) return refuse('invalid-expect', '`expect` must be the version you last read (0 when it was never set).');
  const abs = store.projectMetaPath(domain, target.project);
  if (!abs) return refuse('unsafe-path', 'That project resolves outside the state folder.');
  return store.withLock(domain, op, async () => {
    const meta = await store.readMetaExact(domain, target.project);
    if (meta.state === 'unreadable' || meta.state === 'unsafe') return refuse('config_unreadable', NOT_READ, { status: 409 });
    const raw = meta.state === 'ok' ? meta.obj : {};
    const tm = normaliseTeam(raw.team);
    if (tm.state === 'newer') return refuse('team-newer', NEWER);
    if (tm.state === 'unreadable') return refuse('config_unreadable', NOT_READ, { status: 409 });
    const curVersion = tm.rec ? tm.rec.version : 0;
    if (!noExpect && i.expect !== curVersion) return refuse('moved', 'This changed since you read it. Nothing was changed; look again.', { current: { version: curVersion } });
    const t = await store.teamStateOf(domain, target.project, target.prefix, meta);
    if (live) { const r = stateRefusal(t); if (r) return r; }
    const version = curVersion + 1;
    const d = await decide({ t, cur: tm.rec, raw, version, now: new Date().toISOString(), target });
    if (!d || d.ok === false) return d || { ok: true, changed: false, version: curVersion };
    // What Backup settled between two computers is said until the next press; the app's own settling is none.
    const { combined, ...team } = d.team;
    if (op === 'team-settle' && combined && combined.version === curVersion) team.combined = { ...combined, version };
    const next = { ...raw, version: PROJECT_META_VERSION, team: { ...team, v: TEAM_FORMAT, version } };
    // Never write what this very module could not read back.
    if (normaliseTeam(next.team).state !== 'ok') return refuse('invalid-record', 'That would not be a valid team record. Nothing was changed.');
    if (d.orchestration === null) delete next.orchestration;
    else if (d.orchestration) next.orchestration = d.orchestration;
    const bytes = Buffer.from(`${JSON.stringify(next, null, 2)}\n`, 'utf8');
    if (typeof i.beforeWrite === 'function') {
      try { await i.beforeWrite({ file: abs, before: meta.state === 'ok' ? meta.bytes : null }); } catch {
        return refuse('backup_failed', 'A copy of project.json could not be kept first, so nothing was changed.');
      }
    }
    try {
      const dir = store.prefixDirOf(domain, target.prefix);
      if (dir) await mkdir(dir, { recursive: true });
      await writeFileAtomic(abs, bytes);
    } catch (err) { return refuse('io', `Could not write ${PROJECT_META_FILENAME}: ${scrubPaths(String(err?.message ?? err))}`); }
    return {
      ok: true, domain, project: target.project, version, ...(noExpect ? { changed: true } : {}), ...(d.extra || {}),
      file: abs, created: meta.state === 'absent', shaBefore: meta.state === 'ok' ? store.sha256Hex(meta.bytes) : null, shaAfter: store.sha256Hex(bytes),
    };
  });
}

/** My agent row for `<scope>/<machine>`, or null: only an agent that has saved in this project. */
async function ownAgent(domain, project, agent) {
  if (!isAgent(agent)) return null;
  return (await listProjectAgents(domain, project)).find((a) => a.agent === agent) || null;
}
const unknownAgent = (a) => refuse('unknown-agent', 'That is not one of your agents in this project.', { agent: String(a ?? '').slice(0, 140) });

/** The single-person record that says which of MY agents plans. */
function planningRecord(raw, agent, now) {
  const cur = normaliseOrchestration(raw.orchestration);
  return {
    v: ORCHESTRATION_FORMAT, on: true, orchestrator: store.agentPair(agent),
    excluded: (cur ? cur.excluded : []).filter((a) => a !== agent).map(store.agentPair),
    since: cur && cur.on && cur.orchestrator === agent && cur.since ? cur.since : now, by: machineId() || null, version: (cur ? cur.version : 0) + 1,
  };
}
function person(p) {
  const name = cleanPersonName(p && p.name);
  return p && isPersonId(p.id) && name ? { id: p.id, login: isLogin(p.login) ? p.login : null, name } : null;
}
const projectName = (v) => (typeof v === 'string' ? [...v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, TEAM_LIMITS.projectNameChars).join('') : '');
const isLive = (rec) => !!rec && !rec.leftAt && !rec.stopped;

/** Make this project a Team project, with one of this person's agents planning. */
export async function startTeam(domain, project, input = {}) {
  return change(domain, project, input, 'team-start', async ({ t, cur, raw, version, now, target }) => {
    if (cur && isLive(cur) && t.on) return refuse('team-exists', 'This already is a Team project.');
    const me = person(input.me);
    if (!isTeamRepo(input.repo)) return refuse('invalid-repo', 'That is not a repository on GitHub (owner/name).');
    if (!me) return refuse('invalid-person', 'Your GitHub account or your name is missing. A name is 1 to 40 characters.');
    const name = projectName(input.name || target.project);
    if (!name) return refuse('invalid-name', 'The project needs a name.');
    const row = await ownAgent(domain, target.project, input.planner);
    if (!row) return unknownAgent(input.planner);
    const key = newProjectKey(me.id);
    return {
      team: {
        repo: input.repo, key, role: 'owner', name, me, share: { handoffs: input.handoffs !== false }, joinedAt: now,
        orchestrator: { person: me.id, agent: publicAgent(row.harness).id, since: version },
        // The Tasks this person already had, from before the team, stay the plan.
        previous: [{ person: me.id, since: 0 }], next: null, removed: [],
      },
      orchestration: planningRecord(raw, row.agent, now),
      extra: { key },
    };
  }, { live: false });
}

/** Join a project somebody else started. Starts no work: every task still waits for an answer. */
export async function joinTeam(domain, project, input = {}) {
  return change(domain, project, input, 'team-join', async ({ t, cur, now, target }) => {
    if (cur && isLive(cur) && t.on) return refuse('team-exists', 'This already is a Team project.');
    const me = person(input.me);
    if (!isTeamRepo(input.repo)) return refuse('invalid-repo', 'That is not a repository on GitHub (owner/name).');
    if (!isProjectKey(input.key)) return refuse('invalid-key', 'That invitation names no project this version can read.');
    if (!me) return refuse('invalid-person', 'Your GitHub account or your name is missing. A name is 1 to 40 characters.');
    if (ownerOfKey(input.key) === me.id) return refuse('own-project', 'You started this project yourself. On your other computers it arrives with Back up now.');
    const twin = (await listTeamProjects()).find((p) => p.key === input.key && p.state === 'active' && !(p.domain === domain && p.project === target.project));
    if (twin) return refuse('key-in-use', `You already joined this with your project “${twin.project}” in the domain “${twin.domain}”.`, { domain: twin.domain, project: twin.project });
    return {
      team: {
        repo: input.repo, key: input.key, role: 'member', name: projectName(input.name), ownerName: cleanPersonName(input.ownerName), me,
        share: { handoffs: input.handoffs !== false }, joinedAt: now,
      },
      extra: { key: input.key },
    };
  }, { live: false });
}

/** Send, or stop sending, the short handoffs. The states of the tasks still go. */
export async function setTeamShare(domain, project, input = {}) {
  return change(domain, project, input, 'team-share', async ({ raw }) => {
    if (typeof input.handoffs !== 'boolean') return refuse('invalid-share', '`handoffs` must be true or false.');
    return { team: { ...raw.team, share: { ...(raw.team.share || {}), handoffs: input.handoffs } } };
  });
}

// ── the owner's decisions ────────────────────────────────────────────────

/**
 * What the others' own answers already decided about who plans. Null when nothing.
 * A no changes nothing about who plans: `keepNo` leaves the declined offer in the
 * record, so that the owner can read it; the owner's next press clears it.
 */
function settled({ t, cur, raw, version }, { keepNo = false } = {}) {
  const v = t.view;
  let { orchestrator, previous, next } = cur;
  let touched = false;
  if (next && v.acceptedOffer(next.person) === next.offer) {
    previous = [{ person: orchestrator.person, since: orchestrator.since }, ...previous];
    orchestrator = { person: next.person, agent: (v.orchestrator && v.orchestrator.person === next.person && /^u\d+:([^@]+)@/.exec(v.orchestrator.agent || '') || [])[1] || 'agent', since: next.offer };
    next = null; touched = true;
  } else if (next && v.orchestratorOffer && v.orchestratorOffer.declined && !keepNo) { next = null; touched = true; }
  // The person who planned LEFT (they said so; a copy that is merely missing is
  // not that): the role comes back to the owner, whose agent builds on the plan.
  const p = v.people.find((x) => x.id === orchestrator.person);
  if (orchestrator.person !== cur.me.id && p && p.state === 'left') {
    previous = [{ person: orchestrator.person, since: orchestrator.since }, ...previous];
    orchestrator = { person: cur.me.id, agent: ownPlanner(raw), since: version }; touched = true;
  }
  return { orchestrator, previous: previous.slice(0, 8), next, touched };
}
const ownPlanner = (raw) => { const o = normaliseOrchestration(raw.orchestration); return o && o.orchestrator ? publicAgent(o.orchestrator.split('/')[0]).id : 'agent'; };
const notOwner = (t) => refuse('not-owner', 'Only the person who started this project can change that.', ownerOf(t));

/** After a check that brought something: put an accepted, declined or orphaned role into the owner's record. App only. */
export async function settleTeam(domain, project) {
  return change(domain, project, {}, 'team-settle', async (c) => {
    if (c.cur.role !== 'owner') return null;
    const s = settled(c, { keepNo: true });
    if (!s.touched) return null;
    return { team: { ...c.raw.team, orchestrator: s.orchestrator, previous: s.previous, next: s.next } };
  }, { live: true }).then((r) => (r.ok || !['team-off', 'stopped', 'removed'].includes(r.reason) ? r : { ok: true, changed: false, version: 0 }));
}

/**
 * Who plans. Yourself (with one of your agents): at once. Another person: an
 * OFFER; the present one stays until that person accepts this very offer.
 * `person: null` takes an open offer back.
 */
export async function offerOrchestrator(domain, project, input = {}) {
  return change(domain, project, input, 'team-orchestrator', async (c) => {
    const { t, cur, raw, version, now, target } = c;
    if (cur.role !== 'owner') return notOwner(t);
    const s = settled(c);
    const base = { ...raw.team, orchestrator: s.orchestrator, previous: s.previous, next: s.next };
    if (input.person === null) return s.next || s.touched ? { team: { ...base, next: null } } : refuse('no-change', 'There is no open offer to take back.');
    if (!isPersonId(input.person)) return refuse('unknown-person', 'That is not a person in this project.');
    if (input.person === cur.me.id) {
      const row = await ownAgent(domain, target.project, input.agent);
      if (!row) return unknownAgent(input.agent);
      const o = normaliseOrchestration(raw.orchestration);
      if (s.orchestrator.person === cur.me.id && o && o.on && o.orchestrator === row.agent && !s.next && !s.touched) return refuse('no-change', 'That agent already plans the tasks.');
      return {
        team: { ...base, orchestrator: { person: cur.me.id, agent: publicAgent(row.harness).id, since: version }, previous: [{ person: s.orchestrator.person, since: s.orchestrator.since }, ...s.previous].slice(0, 8), next: null },
        orchestration: planningRecord(raw, row.agent, now),
      };
    }
    const p = t.view.people.find((x) => x.id === input.person);
    if (!p || !t.view.present(p.id)) return refuse('unknown-person', 'That is not a person in this project.');
    if (s.orchestrator.person === p.id && !s.next) return refuse('no-change', 'That person already plans the tasks.', { person: p.id });
    return { team: { ...base, next: { person: p.id, offer: version } }, extra: { offer: version } };
  });
}

/** From now on nothing new from this person is read, here and, once they read the record, on everyone's computers. */
export async function removePerson(domain, project, input = {}) {
  return change(domain, project, input, 'team-remove', async (c) => {
    const { t, cur, raw, version, now } = c;
    if (cur.role !== 'owner') return notOwner(t);
    if (input.person === cur.me.id) return refuse('cannot-remove-yourself', 'You started this project. You can stop it, not leave it.');
    const p = isPersonId(input.person) ? t.view.people.find((x) => x.id === input.person) : null;
    if (!p) return refuse('unknown-person', 'That is not a person in this project.');
    const s = settled(c);
    const until = {};
    for (const k of (await readTeamCopies(cur.repo)).copies) if (k.person === p.id && isComputerId(k.computer) && /^[0-9a-f]{40,64}$/.test(k.commit || '')) until[k.computer] = k.commit;
    let { orchestrator, previous } = s;
    if (orchestrator.person === p.id) {
      previous = [{ person: p.id, since: orchestrator.since }, ...previous].slice(0, 8);
      orchestrator = { person: cur.me.id, agent: ownPlanner(raw), since: version };
    }
    const already = cur.removed.find((r) => r.person === p.id);
    if (already) return refuse('no-change', 'That person is already removed.', { person: p.id });
    return { team: { ...raw.team, orchestrator, previous, next: s.next && s.next.person === p.id ? null : s.next, removed: [...cur.removed, { person: p.id, until, at: now }] } };
  });
}

/** Let a removed person take part again (they join as before). */
export async function readmitPerson(domain, project, input = {}) {
  return change(domain, project, input, 'team-readmit', async ({ t, cur, raw }) => {
    if (cur.role !== 'owner') return notOwner(t);
    if (!cur.removed.some((r) => r.person === input.person)) return refuse('unknown-person', 'That person was not removed.');
    return { team: { ...raw.team, removed: cur.removed.filter((r) => r.person !== input.person) } };
  });
}

/** The owner ends the Team project. Everyone keeps their own copy. */
export async function stopTeam(domain, project, input = {}) {
  return change(domain, project, input, 'team-stop', async ({ t, cur, raw, now }) => {
    if (cur.role !== 'owner') return notOwner(t);
    return { team: { ...raw.team, next: null, stopped: now } };
  });
}

// ── a member's own decisions ─────────────────────────────────────────────

/** The offer to plan: accepted or declined by the person it was made to, for that very offer. */
export async function answerOrchestrator(domain, project, input = {}) {
  return change(domain, project, input, 'team-orchestrator-answer', async ({ t, cur, raw, now, target }) => {
    const o = t.view.orchestratorOffer;
    // One answer to one request: a no stays in the owner's record to be read, and nobody may turn it into a yes behind it.
    if (cur.orchestrates && cur.orchestrates.offer === input.offer) return refuse('already-answered', 'You already answered this request to plan the tasks.');
    if (!o || o.person.id !== cur.me.id || o.number !== input.offer) return refuse('not-offered', 'Nobody is asking you to plan the tasks now. It may have changed; look again.');
    if (input.answer !== 'accepted' && input.answer !== 'declined') return refuse('invalid-answer', 'Accept or decline.');
    if (input.answer === 'declined') return { team: { ...raw.team, orchestrates: { offer: o.number, answer: 'declined' } } };
    const row = await ownAgent(domain, target.project, input.agent);
    if (!row) return unknownAgent(input.agent);
    return { team: { ...raw.team, orchestrates: { offer: o.number, answer: 'accepted' } }, orchestration: planningRecord(raw, row.agent, now) };
  });
}

/** Leave: every task goes back (leaving beats any answer); the project stays as one's own. */
export async function leaveTeam(domain, project, input = {}) {
  return change(domain, project, input, 'team-leave', async ({ t, cur, raw, now }) => {
    if (cur.role === 'owner') return refuse('owner-cannot-leave', 'You started this project. You can stop it, not leave it.');
    // The others' copies go after this press, so who planned last is known only now.
    const orchestration = t.stalePlan ? { ...raw.orchestration, on: false, version: t.orch.version + 1 } : undefined;
    return { team: { ...raw.team, leftAt: now, deleteSent: input.deleteSent === true }, orchestration };
  });
}

/**
 * Undo, as a NEW version. `before` is the project.json text that `beforeWrite`
 * was given (null when there was no file). Undoing a start or a join ends the
 * Team project instead of erasing it, because others may already have read it.
 */
export async function restoreTeam(domain, project, input = {}) {
  return change(domain, project, input, 'team-undo', async ({ cur, raw, now }) => {
    if (!cur) return refuse('team-off', 'There is nothing to undo here.');
    let old = {};
    if (input.before !== null) {
      try { old = JSON.parse(Buffer.isBuffer(input.before) ? input.before.toString('utf8') : String(input.before)); } catch { old = null; }
      if (!old || typeof old !== 'object' || Array.isArray(old)) return refuse('invalid-backup', 'The kept copy cannot be read. Nothing was changed.');
    }
    const was = normaliseTeam(old.team);
    if (was.state === 'newer' || was.state === 'unreadable') return refuse('invalid-backup', 'The kept copy cannot be read. Nothing was changed.');
    const o = normaliseOrchestration(old.orchestration); const n = normaliseOrchestration(raw.orchestration);
    const orchestration = !o ? null : { ...old.orchestration, version: Math.max(o.version, n ? n.version : 0) + 1 };
    if (was.state === 'ok' && was.rec.key === cur.key) return { team: old.team, orchestration };
    return { team: cur.role === 'owner' ? { ...raw.team, next: null, stopped: now } : { ...raw.team, leftAt: now, deleteSent: true }, orchestration };
  }, { live: false });
}

/**
 * ONE PERSON'S ANSWER TO ONE TASK. `text` is the hash of exactly what the
 * person was shown (`offers[].text`); if the task says anything else now, the
 * answer is refused `changed` and the new text comes back. One line is appended
 * to this computer's own file; a project somebody else started is never touched.
 */
export async function answerTask(domain, project, input = {}) {
  const i = input && typeof input === 'object' ? input : {};
  if (!ANSWER_KINDS.includes(i.kind) || !ANSWERS.includes(i.answer) || typeof i.task !== 'string') return refuse('invalid-answer', 'Accept, decline or give back one task.');
  const target = await store.checkProjectTarget(domain, project);
  if (!target.ok) return target;
  return store.withLock(domain, 'team-answer', async () => {
    const t = await store.teamStateOf(domain, target.project, target.prefix, await store.readMetaExact(domain, target.project));
    const r = stateRefusal(t);
    if (r) return r;
    const a = t.view.asked.find((x) => x.task === i.task && x.kind === i.kind);
    if (!a) return refuse('not-offered', `Nobody asks you to do ${i.task.slice(0, 20)} now. It may have gone to someone else; look again.`);
    if (a.text !== i.text) return refuse('changed', 'The text changed since you read it. Read it again, then decide.', { offer: a });
    if (i.answer === 'given-back' && a.state !== 'accepted') return refuse('not-offered', 'You have not accepted this task, so there is nothing to give back.');
    let agent = null;
    if (i.answer === 'accepted') {
      const row = await ownAgent(domain, target.project, i.agent);
      if (!row) return unknownAgent(i.agent);
      agent = row.agent;
    } else if (isAgent(a.agent)) agent = a.agent;
    if (a.state === i.answer && a.agent === agent) return { ok: true, changed: false, task: i.task, kind: i.kind, answer: i.answer };
    // Later than every answer this person gave before, whichever computer's
    // clock was ahead: the last press wins.
    const at = new Date(Math.max(Date.now(), (Date.parse(a.at || '') || 0) + 1, Date.parse(t.rec.joinedAt || '') || 0)).toISOString();
    const w = await store.appendTeamLine(domain, target.prefix, { task: i.task, kind: i.kind, answer: i.answer, text: a.text, agent, at, key: t.rec.key });
    return w.ok ? { ok: true, changed: true, domain, project: target.project, task: i.task, kind: i.kind, answer: i.answer, agent, at } : w;
  });
}
