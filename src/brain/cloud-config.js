/**
 * src/brain/cloud-config.js — v4.21.0 (Phone & web): what this person's
 * Cloudflare server is, and the one secret the app keeps for it.
 *
 * FOUR RECORDS, four places, one writer each:
 *
 *   1. The SETTINGS (no secret): set up or not, the worker's name, its
 *      address, the Cloudflare account and storage ids, the ticked domains,
 *      the last deploy and the deployed version. SYNCED with Backup, as
 *      `<domains>/.curator/cloud/<install-id>.json`: one file per computer
 *      (one writer per FILE, like `.curator/computers`). The NEWEST file (by
 *      `at`) answers for the facts about the server. Why synced: the index is
 *      rebuilt after each Backup by ANY computer on v4.21 (cloud-publish.js),
 *      and every computer's Home shows the server, so each must know whether
 *      Phone & web is on and which domains it may publish. Why one file per
 *      computer: two computers never write the same file, so Backup's merge
 *      never meets a conflict in it. A removal is a newer file that says
 *      `on: false`.
 *
 *      THE TICKS ARE KEPT AND COMPARED PER BRAIN (v4.25.0), never as a list.
 *      Up to v4.24 the newest file won with all its ticks, so whatever the
 *      app wrote (the tick of one new brain, a new server version) also said
 *      "and all others are as I know them", and undid a press on another
 *      computer that this one had not heard of. No choice of the file's time
 *      mends that. So `brains` holds of each brain what this computer knows:
 *        `his`  his last press on it, open or closed, and when;
 *        `app`  what the app last did by itself: opened it when it made it
 *               from a save, closed it when it went back or was deleted;
 *        `list`  the latest list of an older app that named it; `gone`:
 *               since when the app has closed it once, so no such list opens
 *               it any more;
 *        `name`, `named`  what it is called, and since when that is known;
 *        `was`  its last names before that, each with when it ended;
 *        `since`  when it was noted first.
 *      Reading takes of each brain the latest of ALL files (decides()); a
 *      write says something only about the brains it changes. The two are
 *      apart because the app closes and opens its OWN brain again around a
 *      merge, and must still never open what he closed.
 *      A brain of the server has its id as key. One from home has none, so it
 *      gets `=name` at its first tick, for good; a rename in the app changes
 *      only its `name`, and only while it is ticked (takesName()). The keys stay in here: readCloudSettings() hands out
 *      folder names, and ids of brains of the server.
 *      `domains` in the file is worked out from that, for an app of v4.24.
 *      Such an app writes only the list: it is ONE press of his on every
 *      brain, at the time of that file, where it says something new; one
 *      that the app has closed (deleted) it never opens, only a later tick
 *      in this app does. Only of a brain noted later than that
 *      it could not know, so it does not close it. A name in it means the
 *      brain that was called so THEN; when nobody can say which, none
 *      (keyInList()). `taken` says which of these files
 *      went into `brains` already: read again after a rename, the same list
 *      would close the brain, whose old name is all it knows.
 *      `recording` has its own time (`recordingAt`) for the same reason.
 *   2. The ADMIN SECRET: `getCloudAdminSecretPath()` (user data, 0600, atomic,
 *      in the startup sweep). THIS COMPUTER ONLY, never synced: the server
 *      trusts it for pairing codes, sign-out and a new GitHub token. The
 *      settings name the computer that holds it (`adminOn`).
 *   3. The CLOUDFLARE TOKEN (v4.24.0), only when the person lets this computer
 *      keep it: `getCloudTokenPath()` (user data, 0600, atomic, in the startup
 *      sweep), THIS COMPUTER ONLY. With it an update of the server is one
 *      press. It is in no settings file, answer, log or address; the settings
 *      name only the computer that keeps it (`updatesOn`), so another one can
 *      say where the one press is.
 *   4. What this computer last PUBLISHED (`getCloudPublishedPath()`, no
 *      secret, this computer only): written by cloud-publish.js through
 *      recordPublished(); Home's map reads it through cloudNodeState().
 *
 * The GitHub read token of Phone & web is NOT kept here. It is a row of
 * Setup › GitHub access, saved in `.curator-config.json` under
 * PHONE_TOKEN_FIELD (written by config.js through github-access.js, WP5);
 * this module only READS it, for the deploy, and never returns it to a route.
 *
 * A file of ours that exists but cannot be read is never overwritten: every
 * write refuses with code `config_unreadable` (the rule of config.js).
 * No stdout (the MCP imports brain modules).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { writeFileAtomicSync } from './atomic-write.js';
import { getDomainsDir } from './config.js';
import { getCloudAdminSecretPath, getCloudTokenPath, getCloudPublishedPath, getCloudRemoveLeftPath, getCuratorConfigFile, cloudSettingsDir } from './paths.js';
import { installId } from './working-state.js';
import { cloudMark } from './cloud-brain.js';

/** The key of `.curator-config.json` that holds the Phone & web GitHub read token (the GitHub access row "Phone & web"). */
export const PHONE_TOKEN_FIELD = 'cloudReadToken';

const FORMAT = 1;
const WORKER_RE = /^curator-[a-f0-9]{6}$/;
const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ID_RE = /^[a-f0-9]{32}$/;
const DOMAIN_RE = /^[a-z0-9][a-z0-9_-]{0,99}$/i;
const INSTALL_RE = /^[0-9a-f]{4,16}$/;

/** A write refused because one of the files it would replace cannot be read. */
export class CloudConfigUnreadableError extends Error {
  constructor(what) {
    super(`${what} could not be read, so nothing was saved: saving now would have erased what is in it. Fix the file, or move it out of the way, and try again.`);
    this.name = 'CloudConfigUnreadableError';
    this.code = 'config_unreadable';
  }
}

// ── Reading ─────────────────────────────────────────────────────────────

/** { state: 'absent' | 'ok' | 'damaged', value } — never throws. */
function readJsonFile(file) {
  if (!file || !existsSync(file)) return { state: 'absent', value: null };
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return { state: 'damaged', value: null }; }
  if (!text.trim()) return { state: 'absent', value: null };
  try {
    const v = JSON.parse(text.replace(/^\uFEFF/, ''));
    return v && typeof v === 'object' && !Array.isArray(v) ? { state: 'ok', value: v } : { state: 'damaged', value: null };
  } catch { return { state: 'damaged', value: null }; }
}

/** The address of a worker on a workers.dev subdomain. Pure. */
export function addressOf(worker, subdomain) {
  return WORKER_RE.test(String(worker)) && SUBDOMAIN_RE.test(String(subdomain)) ? `https://${worker}.${subdomain}.workers.dev/mcp` : null;
}

/** May a brain with this name be one of Claude and ChatGPT at all? */
export const isCloudDomain = (d) => typeof d === 'string' && DOMAIN_RE.test(d) && !/^shared-/i.test(d);
const cleanRecording = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? { claude: v.claude === true, chatgpt: v.chatgpt === true } : null);

const BRAIN_ID_RE = /^[0-9a-f]{8}$/;
/** An instant exactly as toISOString() writes it: the server takes no other, and closes a brain for good on a time it cannot read. */
const isInstant = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const iso = (v) => new Date(v).toISOString();
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** When a first name was noted: before every rename. With a real time, a tick set where nobody has heard of the rename would bring the old name back. */
const FIRST = iso(0);
const MAX_WAS = 5;
const KEY_RE = /^(?:[0-9a-f]{8}|=[a-z0-9][a-z0-9_-]{0,99}(?:~\d+)?)$/i;
const cleanPress = (p) => (isObject(p) && typeof p.open === 'boolean' && isInstant(p.at) ? { open: p.open, at: p.at } : null);
/** The earlier names of a brain, each with when it ended, the oldest first. */
const cleanWas = (v) => (Array.isArray(v) ? v.filter((n) => isObject(n) && DOMAIN_RE.test(String(n.name)) && isInstant(n.at)).map(({ name, at }) => ({ name, at })) : [])
  .sort((a, b) => (a.at < b.at || (a.at === b.at && a.name < b.name) ? -1 : 1)).filter((n, i, all) => !i || n.at !== all[i - 1].at || n.name !== all[i - 1].name).slice(-MAX_WAS);
/**
 * What one file says of each brain; what is damaged counts as none. A bare { open, at } (the form before each brain had its name
 * here) is his press on a brain of the server; it has no name yet, and is found by its id.
 */
const isNamed = (key, b) => DOMAIN_RE.test(String(b.name)) || (key[0] !== '=' && (b.name === '' || !!cleanPress(b)));
const goneSince = (gone, app) => (isInstant(gone) ? gone : gone === true ? FIRST : app?.open === false ? app.at : null);
const cleanBrains = (v) => Object.fromEntries(Object.entries(v).filter(([key, b]) => KEY_RE.test(key) && isObject(b) && isNamed(key, b)).map(([key, b]) => {
  const his = cleanPress(b.his || b), app = cleanPress(b.app), list = cleanPress(b.list), gone = goneSince(b.gone, app);
  return [key, { name: b.name || '', named: isInstant(b.named) ? b.named : FIRST, since: isInstant(b.since) ? b.since : FIRST, was: cleanWas(b.was), ...(his ? { his } : {}), ...(app ? { app } : {}), ...(list?.open ? { list } : {}), ...(gone ? { gone } : {}) }];
}));

/** One settings record as kept, field by field; anything else is dropped. Pure. → record | null */
export function cleanSettings(v) {
  if (!v || typeof v !== 'object' || v.v !== FORMAT || typeof v.at !== 'string' || !Number.isFinite(Date.parse(v.at))) return null;
  const by = INSTALL_RE.test(String(v.by)) ? v.by : null;
  // A removal names the server it removed (v4.21.0, AUDIT421 I3), so a change made on another
  // computer before the removal reached it (a later `at`) can never bring that server back.
  if (v.on !== true) return { v: FORMAT, at: v.at, by, on: false, ...(WORKER_RE.test(String(v.worker)) ? { worker: v.worker } : {}) };
  if (!WORKER_RE.test(String(v.worker)) || !SUBDOMAIN_RE.test(String(v.subdomain)) || !ID_RE.test(String(v.accountId))) return null;
  const recording = v.recording === undefined || v.recording === null ? null : cleanRecording(v.recording) || { claude: false, chatgpt: false };
  // Without `brains` (v4.24), or with bare presses only, the list of names is what this file says about all other brains.
  const brains = isObject(v.brains) ? cleanBrains(v.brains) : {};
  const lists = !isObject(v.brains) || Object.values(v.brains).some(cleanPress);
  const domains = Array.isArray(v.domains) ? [...new Set(v.domains.filter(isCloudDomain))].sort() : [];
  return {
    v: FORMAT, at: v.at, by, on: true,
    worker: v.worker, subdomain: v.subdomain, address: addressOf(v.worker, v.subdomain), accountId: v.accountId,
    kvId: ID_RE.test(String(v.kvId)) ? v.kvId : null,
    domains,
    deployedAt: typeof v.deployedAt === 'string' && Number.isFinite(Date.parse(v.deployedAt)) ? v.deployedAt : null,
    deployedVersion: typeof v.deployedVersion === 'string' && v.deployedVersion.length <= 40 ? v.deployedVersion : null,
    migrationTag: typeof v.migrationTag === 'string' && v.migrationTag.length <= 40 ? v.migrationTag : null,
    adminOn: INSTALL_RE.test(String(v.adminOn)) ? v.adminOn : null,
    updatesOn: INSTALL_RE.test(String(v.updatesOn)) ? v.updatesOn : null,   // which computer keeps the Cloudflare token, never the token
    ...(recording ? { recording, recordingAt: isInstant(v.recordingAt) ? v.recordingAt : iso(Date.parse(v.at)) } : {}),
    ...(lists ? { lists } : {}), brains, taken: Object.fromEntries(Object.entries(isObject(v.taken) ? v.taken : {}).filter(([who, at]) => INSTALL_RE.test(who) && isInstant(at))),
  };
}

/** Every computer's readable record. */
function allSettings(domainsDir) {
  const dir = cloudSettingsDir(domainsDir);
  let names = [];
  try { names = dir && existsSync(dir) ? readdirSync(dir).filter((n) => /^[0-9a-f]{4,16}\.json$/.test(n)) : []; } catch { names = []; }
  const read = names.sort().map((n) => { const r = readJsonFile(path.join(dir, n)); return r.state === 'ok' ? cleanSettings(r.value) : null; });
  return Object.assign(read.filter(Boolean), { damaged: read.includes(null) });
}
/** A server named by any removal is gone, whatever a record written later says of it. */
const removedServers = (all) => new Set(all.filter((c) => !c.on && c.worker).map((c) => c.worker));

/**
 * This file (this computer's own, or another's) holds something this version cannot take in: broken text, or a record that is not
 * complete or of a later format. An empty file holds nothing, so it counts as none (the rule of readJsonFile).
 */
function ownFileUnusable(file) { const r = readJsonFile(file); return r.state === 'damaged' || (r.state === 'ok' && !cleanSettings(r.value)); }

function settingsFileOf(dir, id) { return dir && INSTALL_RE.test(String(id)) ? path.join(dir, `${id}.json`) : null; }

/** What the CLAUDE.md in this folder says: `id` of a brain of the server; `known`: it is there and says who it is. */
function markIn(domainsDir, domain) {
  try {
    const { marked, id } = cloudMark(readFileSync(path.join(domainsDir, domain, 'CLAUDE.md'), 'utf8'));
    return { id, known: !marked || !!id };
  } catch (err) { return { id: null, known: false, gone: !!err && err.code === 'ENOENT' }; }
}
/** The one folder with this id. null: none, two, or one that cannot be read and may be the second; then nobody can say which. */
function folderOf(domainsDir, id) {
  let names;
  try { names = readdirSync(domainsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name); } catch { return null; }
  const all = names.map((name) => ({ name, ...markIn(domainsDir, name) }));
  const mine = all.filter((b) => b.id === id);
  return mine.length === 1 && all.every((b) => b.known || b.gone) && isCloudDomain(mine[0].name) ? mine[0].name : null;
}

/** Of two presses the later one; of two at one time the closing. */
const later = (a, b) => (!a || !b ? a || b : a.at > b.at || (a.at === b.at && !a.open) ? a : b);
/** Of two notes of one brain's name the later one; at one time any, but on every computer the same. */
const newerName = (a, b) => (a.named > b.named || (a.named === b.named && a.name >= b.name) ? a : b);
const joined = (a, b) => {
  const { name, named } = newerName(a, b), his = later(a.his, b.his), app = later(a.app, b.app), list = later(a.list, b.list), gone = !a.gone || (b.gone && b.gone < a.gone) ? b.gone : a.gone;
  return { name, named, since: a.since < b.since ? a.since : b.since, was: cleanWas([...a.was, ...b.was]), ...(his ? { his } : {}), ...(app ? { app } : {}), ...(list ? { list } : {}), ...(gone ? { gone } : {}) };
};

/**
 * THE PRESS THAT DECIDES whether this brain is open. He never pressed: what the app did last. He pressed: his press; only a
 * CLOSING of the app after his opening counts too (it was deleted, or went back with its save, and was not made again). So
 * the app never opens what he closed, whatever the times say. The yes in a list of an older app is his too, but not for a brain
 * that the app has closed once: that computer may not have heard of it, and nobody can see whether it had.
 */
const pressOf = (b) => (b.gone ? b.his : later(b.his, b.list));
const decides = (b) => { const his = pressOf(b), { app } = b; return !his || (his.open && app && !app.open && app.at >= his.at) ? app : his; };
const isOpen = (b) => !!b && decides(b)?.open === true;

/**
 * The time the server is told for a brain that was gone once. It may have heard the yes of a list of an older app, with the
 * list's time. So the first closing has at least that time. Whatever anybody did after it, a tick or an untick, is told AHEAD_MS
 * later than it was; one from before the list gets a place in the second after the list, in the order it was done.
 * BOTH TIMES ONLY RISE, with the act and with the list, and that is all there is to it: the server keeps the latest time it was
 * told, and that list is forgotten here with the older app's next one. So a later act never has an earlier time. The place hangs
 * on the act alone, by the logarithm of the time since the first closing (28 × log2 of a year in milliseconds is 976).
 */
export const AHEAD_MS = 1000;
function pastList(b) {
  const [gone, at] = [b.gone, later(b.his, b.app).at].map((t) => Date.parse(t)), list = b.list ? Date.parse(b.list.at) : 0;
  if (at <= gone) return iso(Math.max(list, at));
  return iso(Math.max(at + AHEAD_MS, list + 1 + Math.min(998, Math.floor(28 * Math.log2(1 + at - gone)))));
}

/** The brain from home that is called `name` now. Of two (one is gone, its tick was left behind) the one that got the name last. */
function fromHome(brains, name) {
  return Object.keys(brains).filter((k) => k[0] === '=' && brains[k].name === name)
    .sort((a, b) => (brains[a].named < brains[b].named || (brains[a].named === brains[b].named && a < b) ? 1 : -1))[0] || null;
}
/** Ticks under the name a brain gets now, left there by one from home that is gone: they were not given to this one. */
const leftBehind = (brains, key, name) => Object.keys(brains).filter((k) => k !== key && k[0] === '=' && brains[k].name === name && isOpen(brains[k]));
/**
 * Is a new name noted for this brain? One from home has no id: on two computers that have not heard of each other two of them can
 * have one name, so a name noted without a tick could give this one the yes for the other. Only a ticked one is followed.
 */
const takesName = (brains, key) => key[0] !== '=' || isOpen(brains[key]);
/** The key of the brain a WRITE means by `name`: whoever is in that folder now, or a new key. A key is never given twice. */
function keyOf(domainsDir, brains, name) {
  const known = markIn(domainsDir, name).id || fromHome(brains, name);
  if (known) return known;
  let key = `=${name}`;
  for (let n = 2; brains[key]; n++) key = `=${name}~${n}`;
  return key;
}
/** What this brain was called at that time, as far as its renames were noted. */
const nameAt = (b, at) => (b.was.find((n) => n.at > at) || b).name;
/** Another name from now on. The earlier ones stay beside it, for a list that has not heard of the rename; the last five are enough. */
const renamed = (b, name, at) => (b.name === name ? b : { ...b, name, named: at, was: [...b.was, ...(b.name ? [{ name: b.name, at }] : [])].slice(-MAX_WAS) });
/**
 * The key an older app's LIST means by `name`, or null: nobody can say, so it is a yes for no brain. It was written some time
 * ago, so what counts is who had the name THEN, not who sits there now. `mark`: what the folder of that name says.
 */
function keyInList(domainsDir, brains, f, name, mark) {
  const keys = Object.keys(brains), here = mark(name), home = fromHome(brains, name);
  const since = keys.find((key) => brains[key].name !== name && nameAt(brains[key], f.at) === name);
  // Another brain had the name before this list. Nobody can say whether the list had heard of that, so it is no yes for the one
  // that got the name then. Where nobody has it, the one that had it is meant.
  const past = keys.filter((key) => ![here.id, home, since].includes(key) && brains[key].was.some((n) => n.name === name));
  if (past.length) return here.gone && !home && !since && past.length === 1 ? past[0] : null;
  if (since) return since;
  const then = (key) => !!key && brains[key]?.name === name && nameAt(brains[key], f.at) === name;
  if (then(here.id)) return here.id;
  // A brain from home that was ticked under this name is meant, not a brain of the server that sits there now.
  if (then(home) && (!here.id || isOpen(brains[home]))) return home;
  const noted = keys.find(then);
  if (noted && !here.id) return noted;
  // Gone, and brains got other names since: it may be one of them. (Else its folder is only away, and the tick waits for it.)
  if ((here.gone || brains[here.id || home]) && keys.some((key) => renamedSince(brains[key], f.at))) return null;
  return here.id || keyOf(domainsDir, brains, name);
}
const renamedSince = (b, at) => b.was.some((n) => n.at > at);

/** The settings files that speak of this server. The ticks of another one, removed or not, are no yes for it. */
const filesOf = (all, worker) => all.filter((c) => c.on && c.worker === worker);

/**
 * What all files together say: { brains, taken, recording, recordingAt }. `moved`: a brain whose folder has just got another name
 * or is gone, by its key; a list is read as if it were still there.
 */
function ticksOf(domainsDir, files, moved = null) {
  const brains = {}, taken = {};
  const add = (key, b) => { brains[key] = brains[key] ? joined(brains[key], b) : b; };
  for (const f of files) {
    for (const [key, b] of Object.entries(f.brains)) add(key, b);
    for (const [who, at] of Object.entries(f.taken)) if (!(taken[who] >= at)) taken[who] = at;
  }
  const lists = files.filter((f) => f.lists).map((f) => ({ ...f, at: iso(Date.parse(f.at)) })).filter((f) => !(taken[f.by] >= f.at)).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const mark = (name) => (moved?.from === name ? { id: moved.key[0] === '=' ? null : moved.key, known: true } : markIn(domainsDir, name));
  // All names first, then the presses: a brain that only ONE list names is closed by the others.
  const meant = lists.map((f) => f.domains.map((name) => [name, keyInList(domainsDir, brains, f, name, mark)]));
  for (const [name, key] of meant.flat()) if (key && !brains[key]) brains[key] = { name, named: FIRST, since: FIRST, was: [] };
  for (const [i, f] of lists.entries()) {
    const open = new Set(meant[i].map(([, key]) => key));
    // It closes no brain that it could not know, and none that one of its names may mean: with a name nobody can place, none that
    // was renamed since. Where its own file has the press, it says nothing.
    // One that is open and named again has no later yes than before. So a closing here that comes after this list was read stands,
    // also when he ticked it on the older app meanwhile: the closed side.
    for (const [key, b] of Object.entries(brains)) {
      if (open.has(key) && isOpen(b) && !b.gone) continue;
      if (!f.brains[key] && (open.has(key) || (f.at >= b.since && !f.domains.includes(nameAt(b, f.at)) && !(open.has(null) && renamedSince(b, f.at))))) add(key, { ...b, [open.has(key) ? 'list' : 'his']: { open: open.has(key), at: f.at } });
    }
    if (f.by) taken[f.by] = f.at;
  }
  // The switch, like a press: the latest; of two at one time what both allow.
  let s = {};
  for (const { recording: r, recordingAt: at } of files) {
    if (!r || at < s.recordingAt) continue;
    s = { recording: at === s.recordingAt ? { claude: r.claude && s.recording.claude, chatgpt: r.chatgpt && s.recording.chatgpt } : r, recordingAt: at };
  }
  return { brains, taken, ...s };
}

/**
 * WHICH BRAINS ARE TICKED NOW, the one place that answers it: Map of folder name → key, only the open ones. A brain of the
 * server is followed by its id; when its folder is away its old name stays, as for any brain that is gone, but where another
 * brain has that name, or nobody can read who is there, it is not shown. A name of a brain from home is no yes for a brain of
 * the server that sits on it now. A folder is looked for only when it is not in its place.
 */
function shownOf(domainsDir, brains) {
  const shown = new Map();
  for (const key of Object.keys(brains).filter((k) => k[0] !== '=' && isOpen(brains[k])).sort()) {
    const { name } = brains[key], here = markIn(domainsDir, name);
    const now = here.id === key ? name : folderOf(domainsDir, key) || (here.gone ? name : null);
    if (isCloudDomain(now)) shown.set(now, key);
  }
  for (const key of Object.keys(brains).filter((k) => k[0] === '=' && isOpen(brains[k]))) {
    const { name } = brains[key];
    if (isCloudDomain(name) && !shown.has(name) && fromHome(brains, name) === key && !markIn(domainsDir, name).id) shown.set(name, key);
  }
  return shown;
}

/** The newest record of every computer's file, without those of a server that was removed. */
function newestOf(all) {
  let best = null;
  const removed = removedServers(all);
  for (const c of all) {
    if (c.on && removed.has(c.worker)) continue;
    if (!best || Date.parse(c.at) > Date.parse(best.at) || (Date.parse(c.at) === Date.parse(best.at) && String(c.by) > String(best.by))) best = c;
  }
  return best;
}

/**
 * The Phone & web settings, or null when none exist: the facts from the newest file, the ticks and the switch from all files.
 * `domains`: the ticked brains as their folders are called now. `names`: id → name, those of the server among them.
 * `former`: an earlier name of a brain from home → its name now.
 * `brains`: id → { open, at }, for every brain of the server somebody pressed on: open or closed as decided here, with the time
 * of the LATER of the two, his press and the app's last act. The server goes by the time alone, and both were told to it: with
 * the time of the older one it would keep what the newer one said. Of a closed one also the time of a list that does not count
 * here: a computer that had not heard may have told the server its yes. Of one that was gone once: pastList().
 * A damaged file of another computer is skipped (read only); see unreadableSettings().
 */
export function readCloudSettings({ domainsDir = getDomainsDir() } = {}) {
  const all = allSettings(domainsDir), best = newestOf(all);
  if (!best || !best.on) return best;
  const { brains, recording } = ticksOf(domainsDir, filesOf(all, best.worker));
  const shown = [...shownOf(domainsDir, brains)];
  const ids = Object.entries(brains).filter(([key, b]) => BRAIN_ID_RE.test(key) && decides(b)).map(([key, b]) => {
    const open = isOpen(b);
    return [key, { open, at: b.gone ? pastList(b) : later(open ? pressOf(b) : later(b.his, b.list), b.app).at }];
  });
  const names = shown.filter(([, key]) => BRAIN_ID_RE.test(key)).map(([name, key]) => [key, name]);
  const former = Object.entries(brains).filter(([key]) => key[0] === '=').flatMap(([, b]) => b.was.map((w) => [w.name, b.name]));
  const { brains: b, taken, lists, recording: r, recordingAt, ...facts } = best;
  return {
    ...facts, domains: shown.map(([name]) => name).sort(),
    ...(recording ? { recording } : {}), ...(ids.length ? { brains: Object.fromEntries(ids) } : {}), ...(names.length ? { names: Object.fromEntries(names) } : {}),
    ...(former.length ? { former: Object.fromEntries(former) } : {}),
  };
}

/**
 * The first settings file, of any computer, that is there and cannot be read, or null. It may be the one in which he took a
 * tick away or turned all of it off. So whoever lets something through on these settings asks here first (cloud-fold.js for a
 * save, cloud-publish.js for the list the server gets). For a screen, the newest one that can be read is enough.
 */
export function unreadableSettings({ domainsDir = getDomainsDir() } = {}) {
  const dir = cloudSettingsDir(domainsDir);
  let names;
  try { names = dir ? readdirSync(dir) : []; } catch (err) { return err.code === 'ENOENT' ? null : dir; }
  const bad = names.filter((n) => /^[0-9a-f]{4,16}\.json$/.test(n)).sort().find((n) => ownFileUnusable(path.join(dir, n)));
  return bad ? path.join(dir, bad) : null;
}

/** True when a file this module would write cannot be read (so nothing may be saved). */
export function cloudConfigUnreadable({ domainsDir = getDomainsDir() } = {}) {
  if (ownFileUnusable(settingsFileOf(cloudSettingsDir(domainsDir), installId()))) return true;
  if (readJsonFile(getCloudAdminSecretPath()).state === 'damaged') return true;
  return readJsonFile(getCuratorConfigFile()).state === 'damaged';
}

// ── Writing the settings ────────────────────────────────────────────────

/**
 * Write THIS computer's settings file. `fields` = the record without v/at/by.
 *
 * IT SAYS SOMETHING ONLY ABOUT THE BRAINS IT CHANGES: the list in `fields` is compared with what is ticked now, and each
 * difference is one press on one brain, his (`press: true`) or the app's. So a caller that hands back the list it read
 * changes no brain, and what he pressed on a computer this one has not heard of stands. The same for the switch.
 * His press is on the whole list as the page showed it: a brain that is open but could not be shown ticked is closed by it.
 * `moved` = { from, key, to }: a rename (`to`) or a delete (null) in the app, see tickOfRename(); then the list is not asked.
 *
 * Throws CloudConfigUnreadableError when this computer's file is damaged, and
 * an Error when there is no domains folder or no install id.
 */
export function writeCloudSettings(fields, { domainsDir = getDomainsDir(), now = Date.now(), press = false, moved = null } = {}) {
  const id = installId();
  const file = settingsFileOf(cloudSettingsDir(domainsDir), id);
  if (!file) throw new Error('Claude & ChatGPT settings need a knowledge folder and this computer’s id.');
  if (ownFileUnusable(file)) throw new CloudConfigUnreadableError('The Claude & ChatGPT settings');
  // Never older than the newest record: a computer whose clock runs behind must still win with its own change.
  const all = allSettings(domainsDir), newest = newestOf(all);
  const at = iso(Math.max(now, newest ? Date.parse(newest.at) + 1 : 0));
  const rec = cleanSettings({ ...fields, v: FORMAT, at, by: id });
  if (!rec) throw new Error('Claude & ChatGPT settings were not complete, so nothing was saved.');
  if (rec.on) {
    // From the files, not from `fields`: a caller knows neither the keys nor who pressed.
    const { brains, taken, recording, recordingAt } = ticksOf(domainsDir, filesOf(all, rec.worker), moved);
    const say = (key, name, who, open) => { brains[key] = { ...(brains[key] || { name, named: FIRST, since: at, was: [] }), [who]: { open, at } }; };
    if (moved && moved.to) {
      if (takesName(brains, moved.key)) brains[moved.key] = renamed(brains[moved.key] || { name: moved.from, named: FIRST, since: at, was: [] }, moved.to, at);
      for (const key of leftBehind(brains, moved.key, moved.to)) say(key, moved.to, 'app', false);
    } else if (moved) say(moved.key, moved.from, 'app', false);
    else {
      const was = shownOf(domainsDir, brains), hidden = Object.keys(brains).filter((key) => isOpen(brains[key]) && ![...was.values()].includes(key));
      const who = press ? 'his' : 'app', opened = rec.domains.filter((name) => !was.has(name)).map((name) => [name, keyOf(domainsDir, brains, name)]);
      for (const [name, key] of was) if (!rec.domains.includes(name)) say(key, name, who, false);
      if (press) for (const key of hidden) say(key, null, 'his', false);
      for (const [name, key] of opened) { say(key, name, who, true); brains[key] = renamed(brains[key], name, at); }
    }
    const shown = shownOf(domainsDir, brains);
    // Found by its id under another name: noted, so it need not be looked for at every read.
    for (const [name, key] of shown) brains[key] = renamed(brains[key], name, at);
    const same = recording && (!rec.recording || (rec.recording.claude === recording.claude && rec.recording.chatgpt === recording.chatgpt));
    delete rec.lists;
    Object.assign(rec, { domains: [...shown.keys()].sort(), brains, taken }, same ? { recording, recordingAt } : rec.recording ? { recordingAt: at } : {});
  }
  const { address, ...kept } = rec;   // the address is derived on read, never stored twice
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify(kept, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  return readCloudSettings({ domainsDir });
}

/** Change the ticked domains of a server that is set up: his press, unless the caller says `press: false`. → the settings */
export function setCloudDomains(domains, o = {}) {
  const s = readCloudSettings(o);
  if (!s || !s.on) throw Object.assign(new Error('Claude & ChatGPT is not set up.'), { code: 'not-set-up' });
  return writeCloudSettings({ ...s, domains }, { press: true, ...o });
}

/** For a brain the app made from a save, so its own act and no press of his: tick one domain. Ticked already, or noted already on one that he closed: write nothing. → the settings, where it is not ticked when he closed that brain. */
export function tickCloudDomain(domain, o = {}) {
  if (!isCloudDomain(domain)) throw Object.assign(new Error('Not a valid domain name.'), { code: 'bad-domain' });
  const opts = o && typeof o === 'object' ? o : {};
  const s = readCloudSettings(opts);
  if (!s || !s.on) throw Object.assign(new Error('Claude & ChatGPT is not set up.'), { code: 'not-set-up' });
  if (s.domains.includes(domain)) return s;
  const domainsDir = opts.domainsDir || getDomainsDir(), { brains } = ticksOf(domainsDir, filesOf(allSettings(domainsDir), s.worker));
  const b = brains[keyOf(domainsDir, brains, domain)];
  if (b?.app?.open && !isOpen(b)) return s;
  return writeCloudSettings({ ...s, domains: [...s.domains, domain] }, opts);
}

/**
 * A rename in the app takes the tick along, a delete takes it away: left behind, a new brain of that name would have it.
 * A brain from home that is not ticked HERE is not followed (takesName): ticked meanwhile on a computer this one has not heard of,
 * the tick stays on the old name, and he ticks once more. Every delete is noted, also of one not ticked here (but not of a brain of the server that no file ever spoke of): a new brain of that name, or the same one restored, would have such a tick.
 * Call it BEFORE, and what it returns after it, with the new name, or null for a brain that was deleted.
 * → true: the ticks are right; false: they could not be moved, which the answer says. Never throws: the rename has worked.
 */
export function tickOfRename(from, o = {}) {
  const domainsDir = o.domainsDir || getDomainsDir();
  const look = (moved) => {
    if (ownFileUnusable(settingsFileOf(cloudSettingsDir(domainsDir), installId()))) throw new CloudConfigUnreadableError('The Claude & ChatGPT settings');
    const all = allSettings(domainsDir), best = newestOf(all);
    if (!best || !best.on) return null;
    return ticksOf(domainsDir, filesOf(all, best.worker), moved);
  };
  let key;
  try { const was = look(null); key = was && keyOf(domainsDir, was.brains, from); } catch { return () => false; }   // before: the folder still says who it is
  return (to) => {
    try {
      const is = key && look({ from, key });
      if (!is) return true;
      const left = !!to && leftBehind(is.brains, key, to).length > 0;
      if (left || (to ? takesName(is.brains, key) : key[0] === '=' || is.brains[key])) writeCloudSettings(readCloudSettings(o), { ...o, moved: { from, key, to } });
      return true;
    } catch { return false; }
  };
}

/** Record which apps may record on the server (`{ claude, chatgpt }`). Unchanged: write nothing. → the settings */
export function noteCloudRecording(recording, o = {}) {
  const opts = o && typeof o === 'object' ? o : {};
  const s = readCloudSettings(opts);
  if (!s || !s.on) throw Object.assign(new Error('Claude & ChatGPT is not set up.'), { code: 'not-set-up' });
  const next = cleanRecording(recording) || { claude: false, chatgpt: false };
  // Never set and still off: nothing to write, nothing to back up. Unless saves wait (`waits`): Back up now asks the server only where a switch stands.
  const was = s.recording || (opts.waits ? {} : { claude: false, chatgpt: false });
  if (was.claude === next.claude && was.chatgpt === next.chatgpt) return s;
  return writeCloudSettings({ ...s, recording: next }, opts);   // no press on the ticks
}

/** Record that Phone & web is off (a newer file wins over every computer's older one). `worker`: the server removed. */
export function writeCloudRemoved(o = {}) {
  const s = readCloudSettings(o);
  const out = writeCloudSettings({ on: false, ...(s && s.on ? { worker: s.worker } : {}) }, o);
  keptSavesCount = lastSavesCount = null;
  return out;
}

// ── A removal not finished (this computer only) ─────────────────────────
//
// v4.21.0 (AUDIT421 I2): when Remove deleted the server and its storage but
// not the hidden index branch (offline, a Backup running), Phone & web is off
// everywhere, and THIS computer keeps a note of what is left, so Remove can be
// pressed again and finish it (no Cloudflare token needed: the server is gone).

/** Note what Remove left: ['branch']. */
export function markRemoveLeft(parts) {
  const left = (Array.isArray(parts) ? parts : []).filter((p) => p === 'branch');
  if (!left.length) { clearRemoveLeft(); return; }
  mkdirSync(path.dirname(getCloudRemoveLeftPath()), { recursive: true });
  writeFileAtomicSync(getCloudRemoveLeftPath(), JSON.stringify({ v: FORMAT, left, at: new Date().toISOString() }) + '\n', { encoding: 'utf8', mode: 0o600 });
}
/** → ['branch'] | null */
export function readRemoveLeft() {
  const r = readJsonFile(getCloudRemoveLeftPath());
  if (r.state !== 'ok' || r.value.v !== FORMAT || !Array.isArray(r.value.left)) return null;
  const left = r.value.left.filter((p) => p === 'branch');
  return left.length ? left : null;
}
export function clearRemoveLeft() {
  try { rmSync(getCloudRemoveLeftPath(), { force: true }); } catch { /* nothing to do */ }
}

// ── The admin secret (this computer only) ───────────────────────────────

/** → { worker, secret } | null. INTERNAL to the app's server side: never sent to a page. */
export function readAdminSecret(worker) {
  const r = readJsonFile(getCloudAdminSecretPath());
  const v = r.value;
  if (r.state !== 'ok' || v.v !== FORMAT || !WORKER_RE.test(String(v.worker)) || typeof v.secret !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(v.secret)) return null;
  if (worker && v.worker !== worker) return null;
  return { worker: v.worker, secret: v.secret, ...(v.fresh === true ? { fresh: true } : {}) };
}

/**
 * A new admin secret for `worker`, kept 0600 atomically. → the secret (for the deploy that sends it to Cloudflare).
 * `fresh`: the server has not accepted it yet (v4.23.0: Cloudflare may still be switching over), until settleAdminSecret().
 */
export function makeAdminSecret(worker, { fresh = false } = {}) {
  if (!WORKER_RE.test(String(worker))) throw new Error('Not a Claude & ChatGPT server name.');
  const file = getCloudAdminSecretPath();
  if (readJsonFile(file).state === 'damaged') throw new CloudConfigUnreadableError('The Claude & ChatGPT admin file');
  const secret = randomBytes(32).toString('base64url');
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify({ v: FORMAT, worker, secret, ...(fresh ? { fresh: true } : {}) }) + '\n', { encoding: 'utf8', mode: 0o600 });
  return secret;
}

/** The server accepted this key. Only while the file still holds it: a Remove may have forgotten it meanwhile. */
export function settleAdminSecret({ worker, secret }) {
  const now = readAdminSecret(worker);
  if (!now || !now.fresh || now.secret !== secret) return;
  writeFileAtomicSync(getCloudAdminSecretPath(), JSON.stringify({ v: FORMAT, worker, secret }) + '\n', { encoding: 'utf8', mode: 0o600 });
}

/** Forget the admin secret (Remove). Never throws. */
export function clearAdminSecret() {
  try { rmSync(getCloudAdminSecretPath(), { force: true }); } catch { /* nothing to do */ }
}

// ── The Cloudflare token (this computer only, only with the person's yes) ──

/** What one looks like: 40 characters, newer ones carry a prefix. The ONE rule of its shape on this side. Pure. */
export function cfTokenShape(v) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{30,200}$/.test(v.trim());
}

/** Keep it for the updates of `worker`. The one before it is replaced; a file nobody can read holds nothing worth keeping. */
export function keepCfToken({ worker, accountId, token, now = Date.now() }) {
  if (!WORKER_RE.test(String(worker)) || !ID_RE.test(String(accountId)) || !cfTokenShape(token)) throw new Error('Not a Cloudflare token for a Claude & ChatGPT server.');
  const file = getCloudTokenPath();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify({ v: FORMAT, worker, accountId, token: token.trim(), since: new Date(now).toISOString() }) + '\n', { encoding: 'utf8', mode: 0o600 });
}
function keptToken() {
  const r = readJsonFile(getCloudTokenPath());
  const v = r.value;
  return r.state === 'ok' && v.v === FORMAT && WORKER_RE.test(String(v.worker)) && ID_RE.test(String(v.accountId)) && cfTokenShape(v.token) ? v : null;
}
/** → { token, accountId } | null; `accountId`: the account it was kept for, never the synced record's word. INTERNAL to the deploy: never sent to a page. */
export function readCfToken(worker) { const v = keptToken(); return v && v.worker === worker ? { token: v.token, accountId: v.accountId } : null; }
/** What a page may know: { since } | null. */
export function cfTokenKept(worker) {
  const v = keptToken();
  return v && v.worker === worker ? { since: typeof v.since === 'string' && Number.isFinite(Date.parse(v.since)) ? v.since : null } : null;
}
/** Delete it here. → true when no such file is left (a caller never says "deleted" on a false). Never throws. */
export function clearCfToken() {
  try { rmSync(getCloudTokenPath(), { force: true }); } catch { /* said by the answer */ }
  return !existsSync(getCloudTokenPath());
}
/**
 * A token whose server is gone, or is not the one the settings name (removed, or set up again elsewhere), is shown on no
 * page and has no use left: it does not stay behind. Only when every settings record could be read: a damaged one may be the newest.
 */
export function dropStaleCfToken({ domainsDir = getDomainsDir() } = {}) {
  const v = keptToken();
  if (!v) return;
  const all = allSettings(domainsDir);
  const s = all.damaged ? null : readCloudSettings({ domainsDir });
  if (s && !(s.on && s.worker === v.worker)) clearCfToken();
}

// ── The GitHub read token (read only; the row lives in GitHub access) ──

/** → { ok: true, token } | { ok: false, reason: 'no-token' | 'unreadable' }. The token never leaves the server side. */
export function readPhoneToken() {
  const r = readJsonFile(getCuratorConfigFile());
  if (r.state === 'damaged') return { ok: false, reason: 'unreadable' };
  const v = r.value && typeof r.value[PHONE_TOKEN_FIELD] === 'string' ? r.value[PHONE_TOKEN_FIELD].trim() : '';
  return v.length >= 20 ? { ok: true, token: v } : { ok: false, reason: 'no-token' };
}

// ── What was published ──────────────────────────────────────────────────

/** cloud-publish.js, after it pushed `curator-cloud`: `asOf` = the backup's time, `commit` = the index commit. */
export function recordPublished({ asOf, commit = null, computer = null, domains = null, source = null, own = false } = {}) {
  if (typeof asOf !== 'string' || !Number.isFinite(Date.parse(asOf))) throw new Error('recordPublished needs the backup time.');
  const rec = { v: FORMAT, asOf: new Date(Date.parse(asOf)).toISOString(),
    commit: typeof commit === 'string' && /^[0-9a-f]{40}$/.test(commit) ? commit : null,
    computer: typeof computer === 'string' ? computer.slice(0, 80) : null,
    // v4.21.0: which domains the index holds, so a press can tell an index that is missing or holds
    // other domains than the ticked ones (cloud-publish.js publishIfBehind). null: not known.
    domains: Array.isArray(domains) ? domains.filter((d) => typeof d === 'string').slice(0, 500).sort() : null,
    // v4.22.0: the backup commit the index was built from: a press sends it again only when GitHub's notes are newer.
    source: typeof source === 'string' && /^[0-9a-f]{40,64}$/.test(source) ? source : null,
    ...(own === true ? { own: true } : {}) };
  mkdirSync(path.dirname(getCloudPublishedPath()), { recursive: true });
  writeFileAtomicSync(getCloudPublishedPath(), JSON.stringify(rec) + '\n', { encoding: 'utf8', mode: 0o600 });
  keptSavesCount = lastSavesCount = null;   // the server lets saves go when it hears this list: without this line "14 saves wait" is said of pages that are here
  return rec;
}

/** → { asOf, commit, computer, domains, source } | null */
export function readPublished() {
  const r = readJsonFile(getCloudPublishedPath());
  if (r.state !== 'ok' || r.value.v !== FORMAT || !Number.isFinite(Date.parse(r.value.asOf))) return null;
  return { asOf: r.value.asOf, commit: r.value.commit || null, computer: r.value.computer || null,
    domains: Array.isArray(r.value.domains) ? r.value.domains.filter((d) => typeof d === 'string') : null,
    source: typeof r.value.source === 'string' ? r.value.source : null,
    ...(r.value.own === true ? { own: true } : {}) };
}

/** Forget what was published (Remove). Never throws. */
export function clearPublished() {
  try { rmSync(getCloudPublishedPath(), { force: true }); } catch { /* nothing to do */ }
}

// ── How many saves wait (in memory only, ten minutes) ───────────────────

export const COUNT_KEPT_MS = 10 * 60 * 1000;
let keptSavesCount = null;
let lastSavesCount = null;

function cloneCount(v) {
  try { return structuredClone(v); } catch { return { ...v }; }
}

/** Remember the server's waiting-saves count in memory for COUNT_KEPT_MS. `keepSavesCount(null)` forgets both the fresh and the last known count (unless `{ keepLast: true }`). */
export function keepSavesCount(worker, count, now = Date.now()) {
  if (worker === null) { keptSavesCount = null; if (!count?.keepLast) lastSavesCount = null; return; }
  if (typeof worker !== 'string' || !worker || !count || typeof count !== 'object' || Array.isArray(count)) {
    keptSavesCount = null;
    return;
  }
  if (typeof now !== 'number' || !Number.isFinite(now)) {
    keptSavesCount = null;
    return;
  }
  const d = new Date(now);
  if (!Number.isFinite(d.getTime())) {
    keptSavesCount = null;
    return;
  }
  keptSavesCount = lastSavesCount = { worker, count: cloneCount(count), at: now, askedAt: d.toISOString() };
}

/** → copy of the kept count with `askedAt`, or `null` when absent, expired, for another worker, or clock went back. */
export function savesCountKept(worker, now = Date.now(), { anyAge = false } = {}) {
  const k = anyAge ? lastSavesCount : keptSavesCount;
  if (!k || typeof worker !== 'string' || !worker || k.worker !== worker) return null;
  if (typeof now !== 'number' || !Number.isFinite(now)) return null;
  const age = now - k.at;
  if (!anyAge && (age < 0 || age >= COUNT_KEPT_MS)) return null;
  return { ...cloneCount(k.count), askedAt: k.askedAt };
}

// ── The two answers the rest of the app reads ───────────────────────────

/**
 * Should a Backup on this computer publish the index? Files only, never a request. Also with no brain ticked: the empty list
 * takes the last one's text from the server. Without it Claude and ChatGPT go on reading what he closed or deleted.
 * But not while a ticked brain only cannot be read here: that would take away what he still wants them to read.
 */
export function cloudPublishEnabled(o = {}) {
  const s = readCloudSettings(o);
  return !!(s && s.on && (s.domains.length || !Object.values(s.brains || {}).some((b) => b.open)));
}

/** Home's map: { setUp, address, asOfBackup }. Files only, never a request, never a secret. */
export function cloudNodeState(o = {}) {
  const s = readCloudSettings(o);
  if (!s || !s.on) return { setUp: false, address: null, asOfBackup: null };
  const p = readPublished();
  return { setUp: true, address: s.address, asOfBackup: p ? p.asOf : null };
}
