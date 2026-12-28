/**
 * Which app may write where. One question, one answer: yes, or no with a reason.
 *
 *   pages and briefs   only into an OPEN CLOUD BRAIN: one that was started here
 *   a handoff          also there, into the brain's own project; and into a
 *                      project from home when the PAIR brain and project is on
 *                      the list the owner's computer published
 *   nothing at all     from an app whose recording is off (off at first)
 *
 * A NAME THAT A HOME BRAIN HAS ALWAYS MEANS THE HOME BRAIN. No open cloud brain
 * ever has one, nor one that differs only in capitals or in how a caron is
 * written (folders at home would be the same): start() and learn() give it another.
 * A yes needs the exact name; a near miss is refused, never guessed.
 *
 * A LIST COUNTS WHOLE, OR IT MAY ONLY ADD HOME NAMES. Whole: its `cloud` part is
 * for this server, its number is not higher than any this server gave, it is not an earlier one than the last
 * (`isLater`), `brains` is there (it must always be), and the published names are all texts. Old, foreign and damaged lists take no name from home.
 *
 * WHY IT ASKS NOBODY ELSE. A request is written by a model that has read texts of
 * strangers, so what it says about itself is only a claim. Certain are `app`,
 * which the caller has from the sign-in, what this gate wrote down itself, and
 * the manifest that the owner's computer published for this very server.
 *
 *   brains   one row per cloud brain, never deleted. `closed`: since when, null
 *            while it is open, '' when closed at a time nobody could read (then
 *            nothing opens it until a computer says when it was closed).
 *            `opened`: the last opening a list told of; an older closing is stale.
 *            `former`: every name it had, as JSON; start() gives none to another
 *   meta     'gate:recording:<app>'  'on' or 'off'
 *            'gate:home'             the names of the brains from home
 *            'gate:cloud'            the last valid `cloud` of a manifest:
 *                                    { through, time, slugs: { <id>: slug }, handoffs, over? }
 *                                    slugs: the names of open cloud brains at home
 *                                    over: { through, time } of what was passed by a list of an earlier time
 *
 * THE CALLER runs every function inside one transaction; hands in the time, and to
 * learn() the highest number its store gave (without it a far too high one is believed);
 * keeps a save under `brain` as returned, never under the name; keeps of a handoff
 * only tasks whose id is a text and not in `notKept`; calls setBrief() only after
 * admit() said yes. THE COMPUTER writes as `at` of a brain when it was opened or
 * closed there, never when the manifest was made: a computer that was away would
 * open a closed brain with it.
 */

import { isValidDomain, isValidSlug } from '../../mcp/util.js';

const APPS = ['claude', 'chatgpt'];
const TOOLS = ['compile_to_wiki', 'save_project_brief', 'save_working_state'];
const MAX_NEW_A_DAY = 5;                // per app and UTC day
const MAX_NAME = 200;                   // isValidDomain's own limit
const LAST_NUMBER = 9;                  // start() tries <slug>-2 to <slug>-9
const LAST_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);
const ID_RE = /^[0-9a-f]{8}$/;
const TIME_RE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/;
/** Windows keeps these names for devices, also with something after a dot. */
const DEVICE_RE = /^(?:con|prn|aux|nul|(?:com|lpt)\d)(?:\.|$)/i;
/** `shared-…` are the read-only copies of Shared Brains: nothing is written there. */
const takesWrites = (domain) => isValidDomain(domain) && !/^shared-/i.test(domain);
const canBeBrain = (slug) => takesWrites(slug) && !DEVICE_RE.test(slug);
const canBeProject = (project) => isValidSlug(project) && !DEVICE_RE.test(project);

const TABLE = `CREATE TABLE IF NOT EXISTS brains (id TEXT PRIMARY KEY, slug TEXT, was TEXT, project TEXT, name TEXT, at TEXT,
  app TEXT, closed TEXT, opened TEXT, former TEXT, brief TEXT, brief_sha TEXT, brief_at TEXT, brief_done INTEGER)`;

const isText = (v) => typeof v === 'string';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const fold = (s) => s.normalize('NFC').toLowerCase();
const no = (reason, more) => ({ ok: false, reason, ...more });

function isoOf(now) {
  if (!Number.isFinite(now) || now < 0 || now > LAST_MS) throw new RangeError('gate: now must be milliseconds of the years 1970 to 9999');
  return new Date(now).toISOString();
}
/** The moment of a time in UTC as a manifest holds it, or NaN: nothing is later or earlier than that. */
const momentOf = (v) => (isText(v) && TIME_RE.test(v) ? Date.parse(v) : NaN);

/** `sql`: Cloudflare's SqlStorage, or the same shape; `getMeta`, `setMeta`: the store's. */
export function openGate(sql, { getMeta, setMeta }) {
  sql.exec(TABLE);

  /** Every row in the order they were started, without the briefs, which can be long. */
  const allRows = () => sql.exec('SELECT id, slug, was, project, name, at, app, closed, opened, former, brief_sha, brief_at FROM brains ORDER BY rowid')
    .toArray().map((r) => ({ ...r, former: JSON.parse(r.former) }));
  const isOpen = (r) => r.closed === null;
  const kept = (k, none) => { const v = getMeta(k); return v === null ? none : JSON.parse(v); };
  const homeNames = () => kept('gate:home', []);
  const lastCloud = () => kept('gate:cloud', { through: 0, slugs: {}, handoffs: [] });

  // ── the switch per app ─────────────────────────────────────────────────────

  function setRecording(app, on) {
    if (APPS.includes(app)) setMeta(`gate:recording:${app}`, on === true ? 'on' : 'off');
  }
  const records = (app) => APPS.includes(app) && getMeta(`gate:recording:${app}`) === 'on';
  const recording = () => Object.fromEntries(APPS.map((app) => [app, records(app)]));

  // ── names ──────────────────────────────────────────────────────────────────

  const isAmong = (names, name) => names.some((n) => fold(n) === fold(name));
  /** Every name a new slug must keep away from: those from home, and what the rows are and were called. */
  const namesTaken = (home, rows) => new Set([...home, ...rows.flatMap((r) => [r.slug, ...r.former])].map(fold));

  function freeName(base, taken, last) {
    for (let i = 2; i <= last; i++) {
      const name = `${base.slice(0, MAX_NAME - `-${i}`.length)}-${i}`;
      if (!taken.has(fold(name))) return name;
    }
    return null;
  }

  // ── a new brain ────────────────────────────────────────────────────────────

  function start({ id, name, slug, project, brief, sha, app }, now) {
    const at = isoOf(now);
    if (!records(app)) return no('recording-off');
    if (!isText(name) || !name.trim() || !canBeBrain(slug) || !canBeProject(project)) return no('name-unusable');

    const rows = allRows();
    const home = homeNames();
    const open = rows.filter(isOpen);
    const same = open.find((r) => fold(r.name) === fold(name))
      || (isAmong(home, slug) ? null : open.find((r) => fold(r.slug) === fold(slug)));
    if (same) return { ok: true, already: true, id: same.id, slug: same.slug, project: same.project, app: same.app, at: same.at };

    const today = rows.filter((r) => r.app === app && r.at.slice(0, 10) === at.slice(0, 10));
    if (today.length >= MAX_NEW_A_DAY) return no('limit-day');

    const taken = namesTaken(home, rows);
    const free = taken.has(fold(slug)) ? freeName(slug, taken, LAST_NUMBER) : slug;
    if (!free) return no('name-taken');

    if (!isText(id) || !ID_RE.test(id) || rows.some((r) => r.id === id)) throw new Error('gate: a new brain needs an id of its own, 8 small hex digits');
    if (!isText(brief) || !isText(sha)) throw new TypeError('gate: brief and sha must be texts');
    sql.exec(
      'INSERT INTO brains (id, slug, was, project, name, at, app, closed, opened, former, brief, brief_sha, brief_at, brief_done) VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, 0)',
      id, free, project, name, at, app, '[]', brief, sha, at,
    );
    return { ok: true, id, slug: free, project };
  }

  // ── may this request write? ────────────────────────────────────────────────

  /**
   * The ids of the request's tasks that its scope was not given, in a project with a plan.
   * `plans`: the `tasks` of every entry of the pair; named twice, a task must stand in each.
   */
  function tasksNotKept(plans, scope, tasks) {
    if (!plans.length || tasks === undefined || tasks === null) return [];
    const given = plans.map((plan) => plan.filter(([s]) => s === scope).flatMap(([, ids]) => ids));
    const ids = (Array.isArray(tasks) ? tasks : [tasks]).map((t) => own(t, 'id'));
    return [...new Set(ids.filter((id) => isText(id) && !given.every((list) => list.includes(id))))];
  }

  function admit(request) {
    const { app, tool, domain, project, scope, tasks, base } = isObject(request) ? request : {};
    if (!records(app)) return no('recording-off');
    if (!TOOLS.includes(tool) || !isText(domain)) return no('not-from-here');

    const rows = allRows();
    const refused = () => {
      const moved = rows.filter((r) => isOpen(r) && r.former.includes(domain));
      return no('not-from-here', moved.length === 1 ? { now: moved[0].slug } : {});
    };

    const home = homeNames();
    if (isAmong(home, domain)) {
      if (tool !== 'save_working_state' || !isText(project) || !home.includes(domain)) return refused();
      const entries = lastCloud().handoffs.filter((h) => h.domain === domain && h.project === project);
      if (!entries.length) return refused();
      const plans = entries.filter((h) => h.tasks !== null).map((h) => h.tasks);
      return { ok: true, brain: `home:${domain}`, slug: domain, project, notKept: tasksNotKept(plans, scope, tasks) };
    }

    const brain = rows.find((r) => isOpen(r) && r.slug === domain);
    if (!brain) return rows.some((r) => r.slug === domain) ? no('brain-gone') : refused();
    if (tool === 'save_working_state' && project !== brain.project) return no('not-from-here');
    if (tool === 'save_project_brief') {
      // Another project named: the text was not meant for this one.
      if (project !== undefined && project !== null && project !== brain.project) return no('not-from-here');
      if (base !== brain.brief_at) return no('brief-moved', { brief: briefOf(brain.id), at: brain.brief_at });
    }
    return { ok: true, brain: brain.id, slug: brain.slug, project: brain.project, notKept: [] };
  }

  // ── the brief ──────────────────────────────────────────────────────────────

  const briefOf = (id) => sql.exec('SELECT brief FROM brains WHERE id = ?', id).one().brief;

  function setBrief(id, { text, sha }, now) {
    const at = isoOf(now);
    if (!isText(text) || !isText(sha)) throw new TypeError('gate: text and sha must be texts');
    if (!allRows().some((r) => r.id === id && isOpen(r))) throw new Error('gate: a brief needs an open brain');
    sql.exec('UPDATE brains SET brief = ?, brief_sha = ?, brief_at = ?, brief_done = 0 WHERE id = ?', text, sha, at, id);
  }

  function brains() {
    return sql.exec('SELECT * FROM brains ORDER BY rowid').toArray().map((r) => ({
      id: r.id, slug: r.slug, was: r.was, project: r.project, name: r.name, app: r.app, at: r.at,
      open: isOpen(r), brief: r.brief, briefAt: r.brief_at, unread: !r.brief_done,
    }));
  }

  // ── what the owner's computer published ────────────────────────────────────

  /** The list of projects from home that take handoffs. What is damaged is left out; a damaged plan gives nobody a task. */
  function handoffsOf(list) {
    if (!Array.isArray(list)) return [];
    return list.filter((h) => takesWrites(own(h, 'domain')) && isValidSlug(own(h, 'project'))).map((h) => ({
      domain: h.domain,
      project: h.project,
      // Pairs, not an object: a scope can be called __proto__.
      tasks: own(h, 'tasks') === undefined ? null
        : Object.entries(isObject(h.tasks) ? h.tasks : {}).map(([scope, ids]) => [scope, Array.isArray(ids) ? ids.filter(isText) : []]),
    }));
  }

  function rename(row, slug) {
    if (row.slug === slug) return;
    row.was = row.slug;
    row.former = [...new Set([...row.former, row.slug])];
    row.slug = slug;
  }

  /** What a list that counts says about one brain that was started here. Changes `row`, which is written later. */
  function hear(row, entry) {
    const at = own(entry, 'at');
    const moment = momentOf(at);
    const readable = !Number.isNaN(moment);
    if (own(entry, 'open') === false && !(moment < momentOf(row.opened))) {
      // The latest closing counts: a computer that was away must not open it with a time in between.
      if (isOpen(row)) row.closed = readable ? at : '';
      else if (readable && !(momentOf(row.closed) >= moment)) row.closed = at;
      if (canBeBrain(own(entry, 'slug'))) rename(row, entry.slug);
    } else if (own(entry, 'open') === true && readable) {
      if (moment > momentOf(row.closed)) row.closed = null;
      if (isOpen(row) && !(momentOf(row.opened) >= moment)) row.opened = at;
    }

    const brief = own(entry, 'brief');
    if (own(brief, 'done') === true && isText(brief.sha) && brief.sha === row.brief_sha && !Number.isNaN(momentOf(own(brief, 'at')))) row.readAt = brief.at;
  }

  /** When the list was made, in ms; 0 when it does not say so, which is earlier than any that does. */
  const timeOf = (cloud) => { const time = own(cloud, 'time'); return Number.isSafeInteger(time) && time > 0 ? time : 0; };

  /**
   * Is it the list before, or a later one? The time decides: a request that was under way longer would bring back a
   * project he took off meanwhile. A higher number counts whatever its time says: a clock that once ran ahead would else
   * shut out every list after it. A LOWER number in a later list says that less can be proven now (a list was lost on
   * GitHub, a page renamed): what it says about brains and projects counts, its number does not (learn).
   */
  const isLater = (cloud, last) => cloud.through > last.through || timeOf(cloud) > timeOf(last)
    || (cloud.through === last.through && timeOf(cloud) === timeOf(last));

  /**
   * After a clock that ran far ahead the times go back, and then a list that was passed looks later than the one that passed
   * it. So how far those lists went is kept (`over`). One within it may be such an old one, or a new one whose number fell:
   * nobody can say, so of the projects it only takes some away, until its number or its time is beyond.
   */
  const mayBeOld = (cloud, last) => !!last.over && cloud.through <= last.over.through && timeOf(cloud) <= last.over.time;
  function overAfter(cloud, last) {
    if (timeOf(cloud) >= timeOf(last)) return last.over;
    return { through: Math.max(last.through, last.over?.through ?? 0), time: Math.max(timeOf(last), last.over?.time ?? 0) };
  }

  /** The `cloud` part of a manifest when it counts, else null. `highest`: the highest number this server ever gave, when the caller knows it. */
  function cloudOf(manifest, server, highest, last) {
    const cloud = own(manifest, 'cloud');
    const through = own(cloud, 'through');
    return own(cloud, 'v') === 1 && isText(server) && server && own(cloud, 'server') === server && isObject(own(cloud, 'brains'))
      && Number.isSafeInteger(through) && through >= 0 && isLater(cloud, last) && (highest === undefined || (Number.isSafeInteger(highest) && through <= highest)) ? cloud : null;
  }

  function learn(manifest, server, highest) {
    const rows = allRows();
    const state = (r) => JSON.stringify([r.slug, r.was, r.closed, r.opened, r.former]);
    const before = new Map(rows.map((r) => [r.id, state(r)]));
    const last = lastCloud();
    const heard = cloudOf(manifest, server, highest, last);
    const cloud = heard && !mayBeOld(heard, last) ? heard : null;
    const through = Math.max(cloud ? cloud.through : 0, last.through);   // it only rises
    if (heard) for (const row of rows) hear(row, own(heard.brains, row.id));   // each by the time of its own press
    const open = rows.filter(isOpen);

    // The names from home. Only a list that counts, with all its names, lets go of those known before.
    const published = own(own(manifest, 'list_domains'), 'domains');
    const names = Array.isArray(published) ? published.filter(isText) : [];
    const whole = cloud && Array.isArray(published) && names.length === published.length;
    const known = whole ? [] : homeNames();

    // An open cloud brain is published too once it has pages: the name it has at home. An entry with a stale closing
    // still says the name; without a `cloud` that counts, the last one does. Not a name that another brain has as well.
    const nameAtHome = (r) => {
      if (!cloud) return last.slugs[r.id] === r.slug ? r.slug : null;
      const entry = own(cloud.brains, r.id);
      const slug = own(entry, 'slug');
      return canBeBrain(slug) && typeof own(entry, 'open') === 'boolean' ? slug : null;
    };
    const claims = open.map((r) => [r, nameAtHome(r)]).filter(([, slug]) => slug);
    const given = new Map(claims.filter(([, slug]) => !isAmong([...known, ...names.filter((d) => d !== slug)], slug)
      && claims.filter(([, other]) => fold(other) === fold(slug)).length === 1));
    const mine = new Set(given.values());
    const home = [...new Set([...known, ...names.filter((d) => !mine.has(d))])];

    // One name, one brain: after every list, whatever it said. Who has the name at home keeps it, another gets a free one.
    for (const [row, slug] of given) rename(row, slug);
    const seen = [...mine];
    for (const row of open.filter((r) => !given.has(r))) {
      if (isAmong([...home, ...seen], row.slug)) {
        const numbered = row.slug.startsWith(`${row.project}-`) && /^[2-9]$/.test(row.slug.slice(row.project.length + 1));
        rename(row, freeName(numbered ? row.project : row.slug, namesTaken(home, rows.filter((r) => r !== row)), Infinity));
      }
      seen.push(row.slug);
    }

    setMeta('gate:home', JSON.stringify(home));
    if (cloud) {
      const slugs = Object.fromEntries([...given].map(([r, slug]) => [r.id, slug]));
      setMeta('gate:cloud', JSON.stringify({ through, time: timeOf(cloud), slugs, handoffs: handoffsOf(own(cloud, 'handoffs')), over: overAfter(cloud, last) }));
    } else if (heard) {
      const same = new Set(handoffsOf(own(heard, 'handoffs')).map((h) => JSON.stringify(h)));
      setMeta('gate:cloud', JSON.stringify({ ...last, handoffs: last.handoffs.filter((h) => same.has(JSON.stringify(h))) }));
    }
    for (const r of rows) {
      if (before.get(r.id) !== state(r)) sql.exec('UPDATE brains SET slug = ?, was = ?, closed = ?, opened = ?, former = ? WHERE id = ?', r.slug, r.was, r.closed, r.opened, JSON.stringify(r.former), r.id);
      if (r.readAt) sql.exec('UPDATE brains SET brief = NULL, brief_at = ?, brief_done = 1 WHERE id = ?', r.readAt, r.id);
    }
    return through;
  }

  return { setRecording, recording, start, admit, setBrief, brains, learn };
}
