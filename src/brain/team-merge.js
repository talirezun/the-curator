/**
 * src/brain/team-merge.js — v4.19.0: one person's `project.json` after they
 * pressed on two of their own computers before Backup brought those together.
 * Pure; no I/O, no clock. Called by sync-records.js, after git's merge.
 *
 * git merges project.json as lines with `-X theirs`, and `removed`, `next` and
 * `version` are neighbours: one side won whole, so removing a person on one
 * computer was undone by any press on the other, with nothing said (audit S1).
 *
 * ONLY `team` is decided here; every other field stays as git merged it.
 *   one side changed `team`    that side's, also where git's lines lost it
 *   both changed it            field by field against the version both had; a
 *                              field both changed is settled towards LESS:
 *                              removed stays removed, stopped stays stopped,
 *                              left stays left, an open request to plan goes,
 *                              and the planning comes home to the owner
 *   one side cannot be read    the side that can
 *
 * Because the version both had is compared, a person removed EARLIER and let
 * back in on purpose stays in: that is a change of one side, not a conflict.
 *
 * BOTH COMPUTERS GET THE SAME. Nothing asks which side is "ours"; a choice
 * between two values is by version, time or text, and no clock is read.
 * The result is a new version, so the others follow it (highest number wins).
 * `combined` says what was settled, for the owner's own screen; it is never
 * sent, and the next press removes it (team-record.js).
 */
import { normaliseTeam, publicAgent } from './team-view.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** One text per value, whatever the order of its keys. */
function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return v === undefined ? 'undefined' : JSON.stringify(v);
}
const eq = (a, b) => canon(a) === canon(b);
function parse(buf) {
  try { const o = JSON.parse(Buffer.isBuffer(buf) ? buf.toString('utf8') : String(buf)); return isObj(o) ? o : null; } catch { return null; }
}
/** Three-way for one value; `both(x, y)` only when each side changed it, and differently. */
const three = (b, x, y, both) => (eq(x, y) || eq(y, b) ? x : eq(x, b) ? y : both(x, y));
const earlier = (x, y, at = (v) => v) => ((at(x) || '') < (at(y) || '') || (at(x) === at(y) && canon(x) < canon(y)) ? x : y);
/** The one that is there; of two, the earlier. */
const kept = (at) => (x, y) => (!x ? y : !y ? x : earlier(x, y, at));

/** The two records of two different Team projects (one was started again): one is used whole. */
function otherProject(b, x, y, version) {
  const bk = b && b.key;
  const pick = x.rec.key === bk ? y : y.rec.key === bk ? x : (() => {
    const over = (r) => !!(r.rec.stopped || r.rec.leftAt);
    if (over(x) !== over(y)) return over(x) ? y : x;
    return earlier(x, y, (r) => r.rec.joinedAt);
  })();
  return { ...pick.raw, version, combined: { version, restarted: true } };
}

/**
 * Two records both changed since `baseRaw`. `planner` is the owner's own agent
 * that plans, for the label when the planning comes back.
 */
export function combineTeam(baseRaw, oursRaw, theirsRaw, { planner = null } = {}) {
  const sides = [oursRaw, theirsRaw].map((raw) => ({ raw, ...normaliseTeam(raw) }));
  // A later version's record is never rewritten, and no role is guessed from a broken one.
  for (const state of ['newer', 'ok']) {
    const has = sides.filter((s) => s.state === state);
    if (has.length === 1) return has[0].raw;
    if (has.length === 2 && state === 'newer') return earlier(sides[0].raw, sides[1].raw, (r) => -(Number(r.version) || 0));
  }
  if (sides[0].state !== 'ok') return undefined;
  // The order of the two never depends on which computer this is.
  const [x, y] = sides.sort((p, q) => q.rec.version - p.rec.version || (canon(p.raw) < canon(q.raw) ? -1 : 1));
  const version = x.rec.version + 1;
  const was = normaliseTeam(baseRaw);
  const b = was.state === 'ok' ? was.rec : null;
  if (x.rec.key !== y.rec.key) return otherProject(b, x, y, version);
  const same = b && b.key === x.rec.key ? b : null;
  const baseOf = same ? baseRaw : {};
  const B = same || { removed: [], previous: [], next: null, stopped: null, leftAt: null, orchestrates: null };
  const X = x.rec; const Y = y.rec;

  const out = {};
  for (const k of new Set([...Object.keys(x.raw), ...Object.keys(y.raw)])) {
    const v = three(baseOf[k], x.raw[k], y.raw[k], (m) => m);
    if (v !== undefined) out[k] = v;
  }
  const said = { version };
  out.version = version;
  out.share = { ...(isObj(out.share) ? out.share : {}), handoffs: three(B.share && B.share.handoffs, X.share.handoffs, Y.share.handoffs, () => false) };
  out.joinedAt = three(B.joinedAt, X.joinedAt, Y.joinedAt, (p, q) => ((p || '') > (q || '') ? p : q));

  if (X.role === 'member') {
    const leftAt = three(B.leftAt, X.leftAt, Y.leftAt, kept());
    delete out.leftAt; delete out.deleteSent; delete out.orchestrates;
    if (leftAt) Object.assign(out, { leftAt, deleteSent: X.deleteSent || Y.deleteSent });
    const answer = three(B.orchestrates, X.orchestrates, Y.orchestrates, (p, q) => {
      if (!p || !q) return p || q;
      if (p.offer !== q.offer) return p.offer > q.offer ? p : q;
      return p.answer === 'declined' ? p : q;
    });
    if (answer) out.orchestrates = answer;
    out.combined = said;
    return out;
  }

  // ── the owner's record ──
  const owner = X.owner;
  const entry = (rec, id) => rec.removed.find((r) => r.person === id) || null;
  const ids = [...new Set([...X.removed, ...Y.removed].map((r) => r.person))].sort((p, q) => p - q);
  out.removed = ids.map((id) => three(entry(B, id), entry(X, id), entry(Y, id), kept((r) => r.at))).filter(Boolean);
  const gone = (id) => out.removed.some((r) => r.person === id);
  const stopped = three(B.stopped, X.stopped, Y.stopped, kept());
  delete out.stopped;
  if (stopped) out.stopped = stopped;

  let plans = three(B.orchestrator, X.orchestrator, Y.orchestrator, (p, q) => {
    if (p.person === q.person) return p.since === q.since ? earlier(p, q) : p.since > q.since ? p : q;
    return [p, q].find((o) => o.person === owner) || null;
  });
  // Everyone who planned keeps their turn in the list: the plan they wrote stands until the next one.
  const terms = [...three(B.previous, X.previous, Y.previous, (p, q) => [...p, ...q]), X.orchestrator, Y.orchestrator];
  if (plans && plans.person === owner && [X, Y].some((r) => r.orchestrator.person !== owner && !eq(r.orchestrator, B.orchestrator))) said.plannerBack = true;
  if (!plans || gone(plans.person)) {
    plans = { person: owner, agent: planner ? publicAgent(planner).id : 'agent', since: version };
    said.plannerBack = true;
  }
  out.orchestrator = plans;
  const seen = new Set([`${plans.person}/${plans.since}`]);
  out.previous = terms.map((t) => ({ person: t.person, since: t.since })).sort((p, q) => q.since - p.since || p.person - q.person)
    .filter((t) => { const k = `${t.person}/${t.since}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  const asked = three(B.next, X.next, Y.next, () => null);
  out.next = asked && !stopped && !gone(asked.person) && asked.person !== plans.person ? asked : null;

  const onlyOne = out.removed.filter((r) => !entry(X, r.person) !== !entry(Y, r.person)).map((r) => r.person);
  if (onlyOne.length) said.removed = onlyOne;
  if (stopped && !X.stopped !== !Y.stopped) said.stopped = true;
  // A request that was still open on a side and is not any more, though nobody took it back.
  if (!out.next && !stopped && [X, Y].some((r) => r.next && !eq(r.next, B.next) && r.next.person !== plans.person)) said.requestGone = true;
  out.combined = said;
  return out;
}

/**
 * project.json after a merge. Buffers in, a Buffer out. `committed` is what git
 * made of it; it comes back byte for byte when its `team` is already right.
 */
export function mergeProjectFile(base, ours, theirs, committed) {
  const B = parse(base) || {}; const O = parse(ours); const T = parse(theirs);
  let M = parse(committed);
  let bytes = committed;
  if (!O && !T) return committed;                       // broken on both: the app says so, nothing is guessed
  if (!O || !T) {
    if (!M) return O ? ours : theirs;
    const good = O || T;
    if (eq(M.team, good.team)) return committed;
    return write({ ...M, team: good.team });
  }
  if (!M) {
    // git's lines made no JSON out of two good files: field by field, its own preference (theirs) for a tie.
    M = {};
    for (const k of new Set([...Object.keys(T), ...Object.keys(O)])) { const v = three(B[k], O[k], T[k], (x, y) => y); if (v !== undefined) M[k] = v; }
    bytes = null;
  }
  const o = isObj(M.orchestration) && isObj(M.orchestration.orchestrator) ? M.orchestration.orchestrator.scope : null;
  const want = three(B.team, O.team, T.team, (x, y) => {
    if (x === undefined || y === undefined) return x === undefined ? y : x;
    const c = combineTeam(B.team, x, y, { planner: typeof o === 'string' ? o : null });
    return c === undefined ? M.team : c;
  });
  return bytes && eq(M.team, want) ? bytes : write({ ...M, team: want });
}
function write(obj) { return Buffer.from(`${JSON.stringify(obj, null, 2)}\n`, 'utf8'); }
