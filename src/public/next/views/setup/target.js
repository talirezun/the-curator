/**
 * views/setup/target.js — WHERE A DOOR OPENS SETUP (v4.17.0, package F;
 * contract §3.8). PURE: no DOM, no fetch, never throws.
 *
 * `setupTarget(raw)` normalises where a door wants Setup to open — from a
 * page's `openSetupAt({...})`, the tray's deep link, the `curator:open-setup`
 * event or an item's own `act.target` in the overview — into ONE shape,
 * validated against the allow-lists below. The frontend never builds a path
 * from it: every arg is a slug or an id from a fixed grammar, or it is dropped.
 *
 * Flow ids (allow-list): connect {harness?, role?, domain?, project?} · harness {harness} · custom ·
 * extension · skills {harness} · folder {domain, project} · instructions {domain, project} · add-computer · another-computer ·
 * backup-connect · first-source {domain} · chat-app, and Tier 2: api-key · knowledge-folder · new-domain ·
 * new-project {domain?} · sb-join · sb-start · sb-invite {id} · sb-token {id} · sb-rotate {id} · sb-leave {id} ·
 * backup-disconnect · github-token {row, repo?} (v4.20.0; backup-token, sb-token {id} and read-token lead there) · orchestrate {domain, project} (v4.18.0) ·
 * team {domain, project} or {connection, key} · team-join {connection?, key?} · team-leave {domain, project} (v4.19.0).
 * Unknown flow → the section (`fallback: 'section'`); an item that is gone → the section and "That project
 * is no longer listed" (`fallback: 'gone'`, decided by the wire against the overview, see `itemGone`).
 *
 * @typedef {Object} SetupTarget
 * @property {string} section             'get-started'|'your-brain'|'team'|'connect'|'agents-brain'|'backup'|'github'|'messaging'|'orchestrate'
 * @property {(string|null)} item         an item id (grammar in contract §3.1)
 * @property {(string|null)} flow
 * @property {number} step                1..3
 * @property {Object} args
 * @property {boolean} valid
 * @property {('section'|'gone')} [fallback]
 * @property {(string|null)} from         the id of the element to hand focus back to on close
 */

/** The sections, in the overview's fixed order (contract §3.1). */
export const SECTION_IDS = Object.freeze(['get-started', 'your-brain', 'team', 'connect', 'agents-brain', 'backup', 'messaging', 'orchestrate', 'github']);

/** A slug / domain / project / harness id (contract §3.1 grammar). */
export const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
/** A custom harness id: `custom:<name>` (contract §3.1). */
const CUSTOM_RE = /^custom:[a-z0-9][a-z0-9._ -]{0,59}$/i;
const ROLE_IDS = Object.freeze(['knowledge', 'build', 'team']);

/** flow id → the args it takes ({name: kind}); `req` lists the required ones. */
export const FLOW_ARGS = Object.freeze({
  connect: { args: { harness: 'harness', role: 'role', domain: 'slug', project: 'slug' }, req: [] },
  harness: { args: { harness: 'harness', role: 'role', domain: 'slug', project: 'slug' }, req: ['harness'] },
  // `door`: 'app' when the flow was entered from Your brain (its words are "app", v4.21.1).
  custom: { args: { name: 'name', door: 'door' }, req: [] },
  extension: { args: { door: 'door' }, req: [] },
  skills: { args: { harness: 'harness', domain: 'slug', project: 'slug' }, req: ['harness'] },
  folder: { args: { domain: 'slug', project: 'slug' }, req: ['domain', 'project'] },
  instructions: { args: { domain: 'slug', project: 'slug' }, req: ['domain', 'project'] },
  'add-computer': { args: {}, req: [] },
  // v4.22.0: what to do on the other computer; add-computer leads here once this one has its backup.
  'another-computer': { args: {}, req: [] },
  'backup-connect': { args: {}, req: [] },
  'first-source': { args: { domain: 'slug' }, req: ['domain'] },
  'chat-app': { args: {}, req: [] },
  // Tier 2 (contract §1.1 S21–S24): until the orchestrator moves each one in,
  // the door opens the page's own control (no half-moved flow, no dead door).
  'api-key': { args: {}, req: [] },
  'knowledge-folder': { args: {}, req: [] },
  'new-domain': { args: {}, req: [] },
  'new-project': { args: { domain: 'slug' }, req: [] },
  'sb-join': { args: {}, req: [] },
  'sb-start': { args: {}, req: [] },
  'sb-invite': { args: { id: 'slug' }, req: ['id'] },
  'sb-rotate': { args: { id: 'slug' }, req: ['id'] },
  'sb-leave': { args: { id: 'slug' }, req: ['id'] },
  'backup-disconnect': { args: {}, req: [] },
  // v4.20.0 (F66): every GitHub token is entered in Setup › GitHub access, one row each.
  'github-token': { args: { row: 'ghrow', repo: 'ghrepo' }, req: ['row'] },
  // v4.17.0 review M4: put back one of Setup's runs (the harness item's runs row).
  undo: { args: { runId: 'run', harness: 'harness' }, req: ['runId'] },
  // v4.18.0 (contract §7): "Orchestrate this project" — who plans, who builds.
  prepare: { args: { domain: 'slug', project: 'slug' }, req: ['domain', 'project'] },
  orchestrate: { args: { domain: 'slug', project: 'slug' }, req: ['domain', 'project'] },
  // v4.18.0 (P8b): Remove from this computer — opened only by the agent's own Setup item.
  remove: { args: { harness: 'harness' }, req: ['harness'] },
  // v4.18.0: the fast lane turned on again — opened only by Backup's "Keep your computers in step · Off".
  lane: { args: {}, req: [] },
  // v4.19.0: "Work with other people" — start a Team project, or the one that is on (people, what the team sees, leave, stop);
  // and taking part in one somebody else started (an invite code, or the project found in a Shared Brain).
  team: { args: { domain: 'slug', project: 'slug' }, req: ['domain', 'project'] },
  'team-join': { args: { connection: 'slug', key: 'teamkey' }, req: [] },
  // Leave or Stop, by the person's role: the door before a project or its domain is deleted.
  'team-leave': { args: { domain: 'slug', project: 'slug' }, req: ['domain', 'project'] },
  // v4.21.0 (WP5): Phone & web, Claude and ChatGPT on a phone and the web (the agents' row `phone`).
  phone: { args: {}, req: [] },
});
export const FLOW_IDS = Object.freeze(Object.keys(FLOW_ARGS));
/** Tier-2 flows: the door is the page's own control until they move in. */
export const PAGE_FLOWS = Object.freeze(['api-key', 'knowledge-folder', 'new-domain', 'new-project', 'sb-join', 'sb-start',
  'sb-invite', 'sb-rotate', 'sb-leave', 'backup-disconnect']);

/** The section a flow lives in when the caller names none. */
export const FLOW_SECTION = Object.freeze({
  connect: 'connect', harness: 'connect', custom: 'connect', extension: 'connect', skills: 'connect',
  folder: 'agents-brain', instructions: 'agents-brain', 'add-computer': 'backup', 'another-computer': 'backup', 'backup-connect': 'backup',
  'first-source': 'your-brain', 'chat-app': 'connect', 'api-key': 'get-started', 'knowledge-folder': 'get-started',
  'new-domain': 'your-brain', 'new-project': 'agents-brain', 'sb-join': 'team', 'sb-start': 'team', 'sb-invite': 'team',
  'sb-rotate': 'team', 'sb-leave': 'team', 'backup-disconnect': 'backup', 'github-token': 'github',
  undo: 'connect', orchestrate: 'orchestrate', prepare: 'agents-brain', remove: 'connect', lane: 'backup',
  team: 'agents-brain', 'team-join': 'team', 'team-leave': 'agents-brain', phone: 'connect',
});

/** The section an item id belongs to (contract §3.1 grammar). null when the id is not of the grammar. */
export function sectionOfItem(id) {
  if (typeof id !== 'string') return null;
  const m = /^(domain|sharedbrain|project|harness|orchestrate):(.+)$/.exec(id);
  if (m) {
    const rest = m[2];
    // v4.18.0 (contract §6): `orchestrate:<domain>/<project>`, one per eligible project.
    if (m[1] === 'project' || m[1] === 'orchestrate') {
      const p = rest.split('/');
      return p.length === 2 && SLUG_RE.test(p[0]) && SLUG_RE.test(p[1]) ? (m[1] === 'orchestrate' ? 'orchestrate' : 'agents-brain') : null;
    }
    if (m[1] === 'harness') return SLUG_RE.test(rest) || CUSTOM_RE.test(rest) ? 'connect' : null;
    if (!SLUG_RE.test(rest)) return null;
    return m[1] === 'domain' ? 'your-brain' : 'team';
  }
  const fixed = { backup: 'backup', 'api-key': 'get-started', 'knowledge-folder': 'get-started', 
    'first-source': 'your-brain', ask: 'your-brain', messages: 'messaging', coming: 'orchestrate', phone: 'connect' };
  return Object.prototype.hasOwnProperty.call(fixed, id) ? fixed[id] : null;
}

/** A row of GitHub access (src/brain/github-access.js parseRowId): backup · sb:<connection> · code · code:<owner>. */
export const GH_ROW_RE = /^(?:backup|phone|code|code:[a-z0-9][a-z0-9-]{0,38}|sb:[a-z0-9][a-z0-9-]{0,99})$/;
/** The doors that existed before, each with the place it leads to now. */
function oldDoor(r) {
  const a = r.args && typeof r.args === 'object' ? r.args : {};
  if (r.flow === 'goals') return { section: 'get-started', from: r.from };   // v4.22.0: "What you came for" is gone
  if (r.flow === 'backup-token') return { section: 'github', flow: 'github-token', args: { row: 'backup' }, from: r.from };
  if (r.flow === 'sb-token') return { section: 'github', flow: 'github-token', args: { row: 'sb:' + String(a.id || '').toLowerCase() }, from: r.from };
  return r.flow === 'read-token' ? { section: 'github', from: r.from } : r;
}

function cleanArg(kind, v) {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  if (!t) return null;
  if (kind === 'slug') return SLUG_RE.test(t) ? t : null;
  if (kind === 'harness') return SLUG_RE.test(t) || CUSTOM_RE.test(t) ? t : null;
  if (kind === 'role') return ROLE_IDS.indexOf(t) !== -1 ? t : null;
  if (kind === 'run') return /^\d{8}T\d{6}Z-[0-9a-f]{6}$/.test(t) ? t : null;
  if (kind === 'ghrow') return GH_ROW_RE.test(t) ? t : null;
  if (kind === 'ghrepo') return /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/.test(t) ? t : null;
  if (kind === 'teamkey') return /^u[0-9]{1,12}-[0-9a-f]{8}$/.test(t) ? t : null;
  if (kind === 'door') return t === 'app' ? t : null;
  if (kind === 'name') return t.length <= 60 && !/[\u0000-\u001f<>]/.test(t) ? t : null;
  return null;
}
/** The need a door stood beside (views/projects/doors.js needSaid): its kind, its title and its line as plain, bounded text. Setup escapes them. */
function needOf(n) {
  if (!n || typeof n !== 'object') return {};
  const say = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
  return { need: { cls: n.cls === 'copy' ? 'copy' : '', title: say(n.title, 200), line: say(n.line, 600) } };
}
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]{0,80}$/;

/**
 * @param {*} raw  anything a caller passed; never throws on bad input
 * @returns {SetupTarget}
 */
export function setupTarget(raw) {
  const r = oldDoor(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
  const from = typeof r.from === 'string' && ID_RE.test(r.from) ? r.from : null;
  const item = typeof r.item === 'string' && sectionOfItem(r.item) ? r.item : null;
  let section = typeof r.section === 'string' && SECTION_IDS.indexOf(r.section) !== -1 ? r.section : null;
  let rawFlow = typeof r.flow === 'string' && r.flow ? r.flow : null;
  // Join… on a Team project found in a Shared Brain: `team` with {key, connection} and no project of one's own.
  if (rawFlow === 'team' && r.args && typeof r.args === 'object' && r.args.key !== undefined && r.args.connection !== undefined && r.args.domain === undefined && r.args.project === undefined) { rawFlow = 'team-join'; section = 'team'; }
  const known = rawFlow && Object.prototype.hasOwnProperty.call(FLOW_ARGS, rawFlow);
  if (!section) section = item ? sectionOfItem(item) : known ? FLOW_SECTION[rawFlow] : null;
  const base = { section: section || null, item, flow: null, step: 1, args: {}, valid: false, from, ...needOf(r.need) };
  if (!section) return base;                         // nothing to open at all
  if (!rawFlow) return Object.assign(base, { valid: true });
  if (!known) return Object.assign(base, { valid: false, fallback: 'section' });
  // The args: only the flow's own, each cleaned; a required one missing or
  // malformed → the section (never a flow with a guessed project).
  const spec = FLOW_ARGS[rawFlow];
  const inArgs = r.args && typeof r.args === 'object' && !Array.isArray(r.args) ? r.args : {};
  const args = {};
  for (const k of Object.keys(spec.args)) {
    const v = cleanArg(spec.args[k], inArgs[k]);
    if (v !== null) args[k] = v;
  }
  // A project found in a Shared Brain is both or neither: half of it, or a malformed one, opens the section.
  const pair = rawFlow === 'team-join' && (inArgs.key !== undefined || inArgs.connection !== undefined) && !(args.key && args.connection);
  if (pair || spec.req.some((k) => !Object.prototype.hasOwnProperty.call(args, k))) return Object.assign(base, { valid: false, fallback: 'section' });
  const n = Number(r.step);
  const step = Number.isInteger(n) && n >= 1 && n <= 3 ? n : 1;
  return Object.assign(base, { flow: rawFlow, step, args, valid: true });
}

/**
 * Is the target's item gone from this overview? (an item the door named that
 * the server no longer lists: "That project is no longer listed").
 */
export function itemGone(target, overview) {
  if (!target || !target.item || !overview || !Array.isArray(overview.sections)) return false;
  for (const s of overview.sections) {
    const all = (Array.isArray(s.items) ? s.items : []).concat(s.fold && Array.isArray(s.fold.items) ? s.fold.items : [], Array.isArray(s.rest) ? s.rest : []);
    if (all.some((i) => i && i.id === target.item)) return false;
  }
  // A fixed id (backup, api-key, …) and a harness (connecting one that is not
  // listed yet is the point) are never gone. A project beyond the in-use cap
  // of 8 is not in the overview but still listed by the server: 'check' —
  // the wire asks GET /item, whose `item_gone` decides.
  if (/^project:/.test(target.item)) return 'check';
  return /^(domain|sharedbrain):/.test(target.item);
}

/** The words for a fallback (both layouts). */
export const FALLBACK_WORDS = Object.freeze({
  gone: 'That project is no longer listed.',
  goneItem: 'That is no longer listed here.',
  section: 'That step is not in Setup; here is its section.',
  done: 'Already done on this computer.',
});
