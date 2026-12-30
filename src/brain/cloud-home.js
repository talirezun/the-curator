/**
 * src/brain/cloud-home.js: what of Claude & ChatGPT needs the person. Home's rows (GET /api/needs), and what he has seen of them.
 *
 * Claude and ChatGPT save on the person's own server, and only Back up now brings that home. TWO MISTAKES ARE EXPENSIVE:
 *   - A NUMBER NOBODY SAID. "0 wait" is believed, and he closes the lid. So a number comes only from the server's own answer
 *     (savesCountKept); its silence is `unknown`. And no longer once a ledger was written after that answer: a press has
 *     fetched since, and the row would ask him for what he has just done.
 *   - A PAGE THAT GOT HEAVIER FOR WHO DOES NOT USE THIS. Not switched on: one look at the settings, and nothing else. Switched on:
 *     each ledger and each brain's CLAUDE.md once, never per row or per save. Only askWaiting() asks a server, when Back up now would.
 * EACH PART STANDS ALONE (`part`): a ledger, a brief or a CLAUDE.md nobody can open now takes away its own row, not the others.
 * TEXTS OF AGENTS ARE DATA: titles and questions are escaped where they are drawn, and no path is made of one.
 * WHAT HE HAS SEEN is of this computer alone (cloud-seen.json, never synced), as is `came`: it tells of THIS computer's presses.
 * Lost, the rows show once more. AN IDEA is not done by being seen: its row stands until he copies its words or deletes it. Checked by scripts/test-cloud-home-rows.js.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { getDomainsDir } from './config.js';
import { cloudSavesDir, getCloudSeenPath } from './paths.js';
import { readAdminSecret, readCloudSettings, savesCountKept } from './cloud-config.js';
import { readLedger } from './cloud-ledger.js';
import { cloudMark, isCloudPlace } from './cloud-brain.js';
import { listDomains, parseReadonlyFlag, readSchema } from './files.js';
import { writeFileAtomic } from './atomic-write.js';
import { collectTaskReports, installId, isIdeaScope, listIdeas, readProjectBrief, stateRoot, PLAN_FILE } from './working-state.js';
import { PHONE_AND_WEB } from '../public/next/shared/words.js';

/** As in cloud-fold.js, which alone would load ten files at every Home (test-light-start.js holds the two equal). */
const APPS = new Map([['claude', 'Claude'], ['chatgpt', 'ChatGPT']]);
export const appName = (app) => APPS.get(app) ?? 'an app';

const SHA_RE = /^[0-9a-f]{64}$/;
const part = async (read, none = []) => { try { return await read(); } catch { return none; } };
const savesDir = () => cloudSavesDir(getDomainsDir()), planFile = (domain) => path.join(stateRoot(domain), PLAN_FILE);
const isPage = (f) => /^[^/]+\/wiki\/(?!(?:index|log)\.md$)/.test(f);   // the index and the log are in every save of pages
/** The pages of a save as Look names them (look-page.js): its summary only when it is alone. */
const named = (pages) => { const own = pages.filter((f) => !f.includes('/wiki/summaries/')); return own.length ? own : pages.slice(0, 1); };
/** A note's own folder: 1 the project (none: the brain's own), 2 the scope, 3 the place. */
const NOTE_RE = /^[^/]+\/state\/(?:([^/]+)\/)?([^/]+)\/(cloud-[^/]+)\/[^/]+$/;
/** The tasks of a plan as an agent wrote it: `- T-001 | Prices | claude | needs:`. */
const tasksOf = (text) => [...String(text || '').matchAll(/^- (?:\[[ x]\] )?(T-\d{3,}) \|([^|\n]*)\|([^|\n]*)/gm)].map(([, id, title, app]) => ({ id, title: title.trim(), app: app.trim().toLowerCase() }));

async function readSeen() {
  const d = await part(async () => JSON.parse(await readFile(getCloudSeenPath(), 'utf8')), null);
  return { at: typeof d?.at === 'string' ? d.at : '', plans: Array.isArray(d?.plans) ? d.plans.filter((x) => SHA_RE.test(x)) : [], ideas: d?.ideas && typeof d.ideas === 'object' && !Array.isArray(d.ideas) ? d.ideas : {} };
}
/** One idea as it stood. Its place is that of its text (ideaScope): saved once more it is the one he has seen. Under a name of v4.25.0 a newer one is another idea, so there its time counts. */
export const ideaKey = (domain, project, x) => [domain, project, x.scope, x.machine, isIdeaScope(x.scope) ? 'text' : x.at].join('/');
const IDEA_KEY_RE = /^(?:[^/]{1,200}\/){4}(?:text|\d{4}-\d\d-\d\dT[\d:.]+Z)$/, IDEAS_MAX = 200;
/** key → { copied }: when he copied its words. (An `opened` of an earlier build says nothing any more.) */
export const ideasSeen = async () => (await readSeen()).ideas;
let turn = Promise.resolve();   // one after the other: of two presses at once the later one would drop the first one's mark
/** He copied the words of this one. A mark only; the idea stays where it is. */
function noteCopied(key) {
  if (typeof key !== 'string' || !IDEA_KEY_RE.test(key)) return Promise.resolve(false);
  return (turn = turn.catch(() => {}).then(async () => {
    const seen = await readSeen(), had = new Map(Object.entries(seen.ideas));
    had.delete(key);
    had.set(key, { copied: new Date().toISOString() });
    seen.ideas = Object.fromEntries([...had].slice(-IDEAS_MAX));
    await writeFileAtomic(getCloudSeenPath(), `${JSON.stringify(seen)}\n`, 'utf8');
  }).then(() => true));
}
/** He deleted this idea: its mark goes too, so the same words sent again are a new idea to look at. */
export function forgetIdea(domain, project, x) {
  const key = ideaKey(domain, project, x);
  return (turn = turn.catch(() => {}).then(async () => {
    const seen = await readSeen();
    if (!Object.hasOwn(seen.ideas, key)) return;
    delete seen.ideas[key];
    await writeFileAtomic(getCloudSeenPath(), `${JSON.stringify(seen)}\n`, 'utf8');
  }));
}
/** `{ at }`: Look was open, with everything up to that press. `{ plan }`: he opened this plan's project. `{ copied: key }`: an idea's words. → was it one of these? */
export function noteSeen({ at, plan, copied } = {}) {
  if (copied !== undefined) return noteCopied(copied);
  const iso = typeof at === 'string' && Number.isFinite(Date.parse(at)) ? new Date(at).toISOString() : null;
  if (!iso === !(typeof plan === 'string' && SHA_RE.test(plan))) return Promise.resolve(false);
  return (turn = turn.catch(() => {}).then(async () => {
    const seen = await readSeen();
    // Never later than now, or another computer's clock would hide what comes next. Our own lines only rise, so they may be.
    const top = [new Date().toISOString(), (await readLines()).filter((l) => l.mine).at(-1)?.made ?? ''].sort()[1];
    // Only forward: a window left open since yesterday would bring back what he has looked at since.
    const upTo = iso < top ? iso : top;
    if (iso) { if (upTo > seen.at) seen.at = upTo; } else seen.plans = [...seen.plans.filter((x) => x !== plan), plan].slice(-50);
    await writeFileAtomic(getCloudSeenPath(), `${JSON.stringify(seen)}\n`, 'utf8');
  }).then(() => true));
}

/** A press has fetched since the answer: a ledger was written or pulled after it. By the file's time: a line's may be another computer's clock. */
async function isStale(kept) {
  for (const f of await part(() => readdir(savesDir()))) if (f.endsWith('.jsonl') && (await part(() => stat(path.join(savesDir(), f)), null))?.mtimeMs > Date.parse(kept.askedAt)) return true;
  return false;
}

/** Asks the server how many wait, when Back up now would. → null (known now, or not to be asked) | 'unknown'. A computer without the pairing codes, or whose
 *  codes the server refuses because another one has them now, cannot know: nothing is said there, and no number from before stands. */
export async function askWaiting(settings) {
  const s = settings ?? await part(readCloudSettings, null);
  if (!s?.on || !(s.recording || existsSync(savesDir()))) return null;
  if (!readAdminSecret(s.worker)) return null;
  const kept = savesCountKept(s.worker), fresh = !!kept && await isStale(kept);
  const r = await part(async () => (await import('./cloud-deploy.js')).savesState({ fresh }), {});
  return r.ok || r.code === 'saves-no-key' ? null : 'unknown';
}

/** What asking can change, for Home, which has all other rows already: → { same: true } (the kept number is still good, or nobody is to be asked) |
 *  { waiting: 'unknown' } | { row: the row `cloud:waits`, or null }. Reads no ledger line: it asks the files' time. */
export async function readWaiting() {
  const settings = await part(readCloudSettings, null), kept = () => settings?.on && savesCountKept(settings.worker);
  if (!settings?.on || !readAdminSecret(settings.worker) || (kept() && !await isStale(kept()))) return { same: true };
  const had = kept(), waiting = await askWaiting(settings);
  return waiting ? { waiting } : !had && !kept() ? { same: true } : { row: (await waitsRow({ settings }))[0] || null };
}

/** The lines of every computer, oldest press first; `mine`: written by this one. */
async function readLines() {
  const out = [];
  for (const name of (await part(() => readdir(savesDir()))).filter((f) => f.endsWith('.jsonl'))) {
    const { lines } = await part(async () => readLedger(await readFile(path.join(savesDir(), name), 'utf8')), { lines: [] });
    out.push(...lines.map((l) => ({ ...l, files: l.files.map((f) => f.replace(/\\/g, '/')), mine: name === `${installId()}.jsonl` })));
  }
  return out.sort((a, b) => (a.made < b.made ? -1 : a.made > b.made ? 1 : 0));
}
async function waitsRow({ settings, keepLast = false }) {
  const kept = savesCountKept(settings.worker, Date.now(), { anyAge: keepLast });
  if (!(kept?.waiting > 0) || await isStale(kept)) return [];
  const files = kept.heldBy ? await part(async () => (await import('./computers.js')).knownComputerFiles(getDomainsDir(), [kept.heldBy])) : [];
  return [{ kind: 'cloud', key: 'cloud:waits', waiting: kept.waiting, heldByName: kept.heldBy ? files.find((f) => f.id === kept.heldBy)?.name || 'Another computer' : null }];
}
/** The last known number that waits, by the rule of the menu bar and Home, for Backup's page; 0 when another computer holds them. */
export async function lastWaiting() {
  const settings = await part(readCloudSettings, null), row = settings?.on ? (await waitsRow({ settings, keepLast: true }))[0] : null;
  return row && !row.heldByName ? row.waiting : 0;
}
/** The folder of a note into a brain of his own: [, project, name, place], or null. */
const noteOf = (l) => (l.state === 'made' && l.brain.startsWith('home:') ? l.files.map((f) => NOTE_RE.exec(f)).find((m) => m && isCloudPlace(m[3])) || null : null);
/** Projects where a note from the phone ever landed, from ledger lines. */
function ideaPlaces(lines) {
  const places = new Map();
  for (const l of lines) {
    const [, inner, , machine] = noteOf(l) || [];
    if (!machine) continue;
    const domain = l.brain.slice(5), project = inner || domain;
    places.set(`${domain}/${project}`, { domain, project });
  }
  return [...places.values()];
}
/**
 * The ideas he has neither given (copied) nor deleted, one row per project. Not what is new: an idea stays until he has
 * dealt with it, whoever's press brought it, also after Look and also one from before this version. The ledgers only say
 * in which projects a note from the phone ever landed; which ideas are there, the project says itself.
 */
async function ideaRows({ lines, seen, ideasIn }) {
  const out = [];
  for (const { domain, project } of ideaPlaces(lines)) {
    const open = (await ideasIn(domain, project)).filter((x) => !seen.ideas[ideaKey(domain, project, x)]?.copied);
    if (open.length) out.push({ kind: 'cloud', key: `cloud:idea:${domain}/${project}`, domain, project, ideas: open.length, headline: open[0].headline || '' });
  }
  return out;
}
/** Has this save its own row as an idea, or did he delete it? A note that is there and no idea (a report on a task) came like any save. */
async function isIdeaLine(l, ideasIn) {
  const [file, inner, scope, machine] = noteOf(l) || [], domain = l.brain.slice(5);
  return !!machine && (!existsSync(path.join(getDomainsDir(), path.dirname(file))) || (await ideasIn(domain, inner || domain)).some((x) => x.scope === scope && x.machine === machine));
}
async function cameRow({ lines, seen, folderOf, ideasIn }) {
  // A line that says what became of an EARLIER save (a page deleted, a note a newer one pushed out) is nothing that came.
  const isFirst = (l) => l.state !== 'deleted' && lines.find((o) => o.server === l.server && o.n === l.n) === l;
  const came = [], domains = [];
  for (const l of lines) if (l.mine && l.made > seen.at && (l.state === 'made' || isFirst(l)) && !await isIdeaLine(l, ideasIn)) came.push(l);
  const made = came.filter((l) => l.state === 'made');
  let brains = 0;
  for (const brain of new Set(made.map((l) => l.brain))) {
    const folder = folderOf(brain);
    if (folder) domains.push(folder);
    if (folder && !brain.startsWith('home:') && lines.find((l) => l.brain === brain).made > seen.at) brains++;
  }
  return came.length ? [{ kind: 'cloud', key: 'cloud:came', saves: new Set(came.map((l) => `${l.server} ${l.n}`)).size, pages: new Set(made.flatMap((l) => named(l.files.filter(isPage)))).size, brains, domains, at: came.at(-1).made }] : [];
}
const planApps = (tasks, appName) => [...new Set(tasks.map((t) => t.app).filter((a) => a === 'claude' || a === 'chatgpt').map(appName))];
async function planRows({ lines, seen, folderOf, own, isOn, appName, checkPlan }) {
  const out = [], newest = new Map(lines.filter((l) => /^plan [0-9a-f]{64}$/.test(l.why ?? '')).map((l) => [l.brain, l.why.slice(5)]));
  for (const domain of own) if (existsSync(planFile(domain))) out.push({ kind: 'cloud', key: `cloud:unread:${domain}`, domain });
  for (const [brain, sha] of newest) {
    const domain = folderOf(brain), opened = !domain || seen.plans.includes(sha) || isOn(domain, domain) || existsSync(planFile(domain));
    const tasks = opened ? [] : tasksOf((await part(() => readProjectBrief(domain, domain), {})).text);
    if (tasks.length) {
      const canOrchestrate = await part(async () => (checkPlan || (await import('./orchestration-view.js')).canOrchestrateProject)(domain, domain), true);
      out.push({ kind: 'cloud', key: `cloud:plan:${domain}`, domain, project: domain, sha, tasks: tasks.length, apps: planApps(tasks, appName), canOrchestrate });
    }
  }
  return out;
}

/**
 * The cloud plan of a brain's own project, or null. `!unread && !existsSync(savesDir())` exits before any read so users
 * without Claude & ChatGPT pay nothing. `read` requires BOTH an agent-written brief AND a matching newest `plan …` ledger
 * line for this brain's id: without both, a local agent's brief would be called theirs, and a renamed brain would lose it.
 */
export async function planHere(domain, read, schema) {
  const unread = Boolean(read?.plan_from_cloud?.text);
  const by = !unread && read?.brief?.present && read.brief.authoredBy?.kind === 'agent' ? read.brief.authoredBy.harness : null;
  if (!unread && (!by || !existsSync(savesDir()))) return null;
  const id = existsSync(savesDir()) ? cloudMark(schema ?? await part(() => readSchema(domain), '')).id || `home:${domain}` : null;
  const line = id ? (await readLines()).filter((l) => l.brain === id && /^plan [0-9a-f]{64}$/.test(l.why ?? '')).at(-1) : null;
  const app = line && (line.app === 'claude' || line.app === 'chatgpt') ? appName(line.app) : null;
  if (!unread && (!app || by !== app)) return null;
  const tasks = tasksOf(unread ? read.plan_from_cloud.text : read.brief.text);
  return { state: unread ? 'unread' : 'read', app, tasks: tasks.length, apps: planApps(tasks, appName) };
}

/** On a project somebody orchestrates the board has the question; anywhere else nobody would hear of it. */
async function questionRows({ lines, folderOf, isOn, appName }) {
  const places = new Map();   // a project → its agents in the cloud, each with its app
  for (const l of lines) for (const [, inner, scope, place] of l.files.map((f) => NOTE_RE.exec(f) || [])) {
    const domain = isCloudPlace(place) ? folderOf(l.brain) : null, project = inner || domain, key = `${domain}/${project}`;
    if (domain && !isOn(domain, project)) places.set(key, { domain, project, apps: (places.get(key)?.apps || new Map()).set(`${scope}/${place}`, l.app) });
  }
  return (await Promise.all([...places.values()].map(({ domain, project, apps }) => part(async () => {
    const reports = await collectTaskReports(domain, project);
    // Its newest save only, and only while nobody said anything later about the task: an answered question that stays is noise.
    const isOpen = (r, t) => t.state === 'blocked' && !reports.some((o) => o.at > r.at && [...o.tasks, ...(o.reviews || [])].some((x) => x.id === t.id));
    const asks = reports.filter((r) => r.current && apps.has(r.agent)).flatMap((r) => r.tasks.filter((t) => isOpen(r, t)).map((t) => ({ ...t, app: apps.get(r.agent), agent: r.agent, at: r.at })));
    if (!asks.length) return [];
    const plan = tasksOf(`${(await part(() => readProjectBrief(domain, project), {})).text || ''}\n${project === domain ? await part(() => readFile(planFile(domain), 'utf8'), '') : ''}`);
    const tasks = asks.map((t) => ({ id: t.id, why: 'blocked', ...(t.note ? { question: t.note.replace(/\s+/g, ' ').trim() } : {}), asker: { label: appName(t.app), where: PHONE_AND_WEB, id: null, title: plan.find((x) => x.id === t.id)?.title || '' } }));
    const [stream, machine] = asks[0].agent.split('/');
    return [{ kind: 'tasks', open: 'last', level: 'amber', title: project, detail: '', domain, project, ids: tasks.map((t) => t.id), tasks, fix: { kind: 'page', label: 'Review…', target: { view: 'projects', tab: 'now', task: tasks[0].id, domain, project, stream, machine, at: new Date(asks[0].at).toISOString() } } }];
  })))).flat();
}

/** Every brain's CLAUDE.md, read ONCE for all rows: → { folderOf(brain) → its folder of today or null, own: names without the copies of Shared Brains }. */
async function readBrains() {
  const names = await listDomains(), texts = await Promise.all(names.map((d) => part(() => readSchema(d), null))), byId = new Map();
  for (const [i, text] of texts.entries()) { const { id } = cloudMark(text); if (id) byId.set(id, byId.has(id) ? null : names[i]); }
  // Two folders with one id, or one that cannot be read and may be the second: then nobody knows which is meant (cloud-home-gate.js brainFolders).
  const closed = texts.includes(null), folderOf = (brain) => (brain.startsWith('home:') ? names.find((d) => d === brain.slice(5)) : !closed && byId.get(brain)) || null;
  return { folderOf, own: names.filter((d, i) => texts[i] !== null && !parseReadonlyFlag(texts[i])) };
}

/** The rows. `on`: the orchestrated projects, [{ domain, project }]; `asksOnly`: only the questions; `keepLast`: widget keeps last known count beyond 10 min. Never throws, asks no server. */
export async function cloudRows(on = [], { settings: read, asksOnly = false, keepLast = false, checkPlan } = {}) {
  const settings = read ?? await part(readCloudSettings, null), off = !settings?.on;
  // Removed (or its settings cannot be read): an idea lies on this computer all the same, so it alone keeps its row.
  if (off && (asksOnly || !existsSync(savesDir()))) return [];
  const lines = await readLines(), out = asksOnly || off ? [] : await part(() => waitsRow({ settings, keepLast }));
  if ((asksOnly || off) && !lines.length) return out;   // only a question needs a ledger: an unread plan shows by its own file
  const brains = await part(readBrains, { folderOf: () => null, own: [] });
  const kept = new Map();   // each project's ideas once for both rows
  const ideasIn = (domain, project) => { const k = `${domain}/${project}`; if (!kept.has(k)) kept.set(k, part(() => listIdeas(domain, project))); return kept.get(k); };
  const all = { ...brains, ideasIn, lines, seen: await readSeen(), appName, checkPlan, isOn: (domain, project) => on.some((p) => p.domain === domain && p.project === project) };
  for (const rows of asksOnly ? [questionRows] : off ? [ideaRows] : [ideaRows, cameRow, planRows, questionRows]) out.push(...await part(() => rows(all)));
  return out;
}

/** Newest ideas from the phone across projects, one per app and project (copied included; no text or headline). Never throws. */
export async function phoneIdeas(max = 4) {
  try {
    if (!existsSync(savesDir())) return [];
    const lines = await readLines();
    if (!lines.length) return [];
    const { listIdeas: readIdeas } = await import('./working-state.js');
    const byKey = new Map();
    for (const { domain, project } of ideaPlaces(lines)) {
      const items = await part(() => readIdeas(domain, project));
      for (const x of items) {
        if (!x || typeof x.at !== 'string' || !Number.isFinite(Date.parse(x.at))) continue;
        const raw = typeof x.harness === 'string' ? x.harness.trim() : '';
        const low = raw.toLowerCase();
        const fromScope = typeof x.scope === 'string' ? x.scope.split('-')[0].toLowerCase() : '';
        const harness = APPS.has(low) ? low : low || (APPS.has(fromScope) ? fromScope : 'app');
        const label = APPS.has(harness) ? appName(harness) : raw || appName('');
        const k = `${harness}\0${domain}\0${project}`;
        const prev = byKey.get(k);
        if (!prev || Date.parse(x.at) > Date.parse(prev.at)) byKey.set(k, { domain, project, at: x.at, harness, label });
      }
    }
    const cap = Number.isInteger(max) && max > 0 ? max : 4;
    return [...byKey.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, cap);
  } catch { return []; }
}
