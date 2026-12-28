// views/home/pictures/map-model.js — v4.21.0, back in v4.24.0 on PRO's Home: "How your knowledge moves", as a
// PURE model (no DOM, no fetch). Design A of the owner's approved drawings
// (handoffs home-flow, round 2): three PLACES (this computer · your GitHub ·
// elsewhere) and the ROUTES between them.
//
// What it never says (each fact once on Home): no harness's live state, task
// or project, no time, no repository, no person — "Who is working where" says
// those. A node carries its name, a count, and ONE kit mark.
//
// Scale (v4.24.0: the map is as high as its fullest column needs):
//   · agent harnesses are ONE node ("N connected", up to 6 badges, then "+N")
//   · other computers: a card each up to 5 (v4.24.0; 2 before); from 6, ONE card, one line each
//   · one card per Shared Brain, at most 2, then "+N more Shared Brains";
//     its people are ONE "Your team · N" card beside it, never one by one
// Growth: a quiet "Not set up" node stands where a thing will be, named by
// what it does; it becomes the real node when the person sets it up.
// Every node IS its one door: a press goes there. v4.24.0: always, also while a
// Needs-you row holds the same fix (it was a dead place then): a place in a
// picture leads to the thing it draws.

import { fmtCount } from '../../../shared/format.js';
import { brainRow } from '../../../shared/words.js';
import { monogram } from '../../projects/model.js';
import { sendState } from '../../team/model.js';

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);

/** The scale caps (one place, the tests read them). */
export const MAP_CAPS = Object.freeze({ badges: 6, computerCards: 5, sharedBrains: 2 });

/** The three places, left to right. */
export const MAP_PLACES = Object.freeze({ here: 'This computer', github: 'Your GitHub', elsewhere: 'Elsewhere' });

/** Where a press goes, said in the line under the map. */
export const MAP_GOES = Object.freeze({
  folder: 'Setup › Start',
  you: 'Your brain',
  agents: 'Agents’ brain',
  connect: 'Setup',
  backup: 'Backup',
  backupSetup: 'Setup › Backup',
  backupFirst: 'Setup › Backup',
  addComputer: 'Setup › Backup › Add this computer',
  computers: 'Backup › Connection',
  team: 'Team’s brain',
  teamSetup: 'Setup › Team',
  people: 'Who is working where',
  phone: 'Setup › Claude & ChatGPT',
});

/** Setup targets (shared with the rest of the app's doors). */
export const MAP_SETUP = Object.freeze({
  connect: Object.freeze({ section: 'connect', item: null, flow: 'connect' }),
  mcp: Object.freeze({ section: 'connect' }),
  backup: Object.freeze({ section: 'backup', item: 'backup', flow: 'backup-connect' }),
  // v4.22.0 (B2 F17): "after Backup": Setup's Backup page, not a second copy of the Back up node's own press.
  backupPage: Object.freeze({ section: 'backup', item: 'backup' }),
  addComputer: Object.freeze({ section: 'backup', item: 'backup', flow: 'add-computer' }),
  team: Object.freeze({ section: 'team', item: null, flow: 'sb-join' }),
  // The cloud connector's own row in Setup (v4.21.0, WP5): the agents' row `phone`, whose flow is flows/phone.js.
  phone: Object.freeze({ section: 'connect', item: 'phone', flow: 'phone' }),
});

/** A harness on this computer that The Curator reaches: from Setup's Connect items when read, else presence. */
export function connectedHarnesses(o = {}) {
  const items = Array.isArray(o.harnessItems) ? o.harnessItems : null;
  const fromPresence = presenceHarnesses(o.presence);
  if (items) {
    // Setup's Connect items, and any harness presence shows reaching The Curator here (one answer: it is connected).
    const out = items.filter((it) => it && /^harness:/.test(String(it.id || '')) && it.removed !== true && it.failed !== true
      && it.entry !== 'not-found' && it.entry !== 'app-only' && it.state !== 'off' && it.state !== 'needs-you'
      && !(it.manual === true && it.state !== 'ready' && it.state !== 'waiting'))
      .map((it) => { const id = String(it.id).slice(8); const label = str(typeof it.title === 'object' && it.title ? it.title.simple : it.title) || id; return { id, label }; });
    for (const h of fromPresence.filter((x) => x.used)) if (!out.some((x) => x.id === h.id)) out.push({ id: h.id, label: h.label });
    return out;
  }
  return fromPresence.map(({ id, label }) => ({ id, label }));
}
function presenceHarnesses(p) {
  if (!p || p.ok !== true) return [];
  const seen = new Map();
  for (const h of [].concat(Array.isArray(p.here) ? p.here : [], Array.isArray(p.hereIdle) ? p.hereIdle : [])) {
    if (!h || !str(h.id) || !str(h.label) || h.kind === 'chat-app' || seen.has(h.id)) continue;
    seen.set(h.id, { id: h.id, label: h.label, used: !!str(h.lastUsedAt) || h.inUseNow === true || h.openNow === true });
  }
  return [...seen.values()];
}

/** Any harness in use now here (the route lights; WHICH one is Who is working where's to say). */
function anyLive(p) {
  return !!(p && Array.isArray(p.here) && p.here.some((h) => h && (h.inUseNow === true || h.state === 'in-use-now')));
}

/**
 * The map. o = { domains: count, projects: count, harnesses: [{id,label}], live: bool,
 *   backup: { configured, waiting }, computers: [name], shared: [{id, name, sending, people}],
 *   cloud: { setUp }, thisName, folder, live: live.js liveView() while a backup goes }
 */
export function mapModel(o = {}) {
  const nodes = [];
  const edges = [];
  const add = (n) => { nodes.push(n); };
  const mark = (kind, word) => ({ kind, word });
  const OFF = mark('off', 'Not set up');

  const backupOn = !!(o.backup && o.backup.configured === true);
  const H = Array.isArray(o.harnesses) ? o.harnesses : [];
  const nDomains = Number.isInteger(o.domains) ? o.domains : 0;
  const nProjects = Number.isInteger(o.projects) ? o.projects : 0;

  // ── This computer ──
  add({ id: 'folder', slot: 'f', kind: 'folder', title: str(o.folder) || 'your knowledge folder',
    door: { act: 'setup-folder' }, goes: MAP_GOES.folder,
    cap: 'Your knowledge folder: plain markdown, on this computer. Every route starts here.' });
  add({ id: 'you', slot: 'f', brain: 'you', icon: 'you', title: 'Your brain', sub: nDomains ? plural(nDomains, 'domain', 'domains') : 'No domains yet',
    door: { act: 'place', brain: 'you' }, goes: MAP_GOES.you, cap: 'Your brain: what you add. Your agents read it; Backup copies it; only pages you send leave for a team.' });
  if (nProjects) add({ id: 'agents', slot: 'f', brain: 'agents', icon: 'agents', title: 'Agents’ brain', sub: plural(nProjects, 'project', 'projects'),
    door: { act: 'place', brain: 'agents' }, goes: MAP_GOES.agents, cap: 'Agents’ brain: the briefs and handoffs your agents save. Backup copies it with the rest.' });
  if (H.length) {
    add({ id: 'harnesses', slot: 'h', icon: 'harness', title: plural(H.length, 'agent harness', 'agent harnesses'), mark: mark('ready', 'Connected'),
      badges: H.slice(0, MAP_CAPS.badges).map((h) => ({ mono: monogram(h.id, h.label), label: h.label })), more: Math.max(0, H.length - MAP_CAPS.badges),
      door: { setup: MAP_SETUP.mcp }, goes: MAP_GOES.connect,
      cap: plural(H.length, 'agent harness reads', 'agent harnesses read') + ' your pages and save their handoffs through My Curator.' });
    add({ id: 'mcp', slot: 'm', icon: 'curator', title: 'My Curator', sub: 'MCP · this computer', mark: mark('ready', 'Connected'),
      door: { act: 'show-presence' }, goes: MAP_GOES.people,
      cap: 'My Curator on this computer is the connection (MCP) your agent harnesses use. It runs only while one is open; who uses it now is in Who is working where.' });
    edges.push({ id: 'harnesses-mcp', from: 'harnesses', to: 'mcp', both: true, state: o.live === true ? 'live' : 'on' });
    edges.push({ id: 'mcp-folder', from: 'mcp', to: 'folder', both: true, state: 'on' });
  } else {
    add({ id: 'harnesses', slot: 'h', icon: 'harness', off: true, title: 'Connect an agent', sub: 'Claude Code, Codex, the Claude app…', mark: OFF,
      door: { setup: MAP_SETUP.connect }, goes: MAP_GOES.connect,
      cap: 'An agent harness (Claude Code, Codex, the Claude app) reads your brain and saves its handoffs here.' });
    edges.push({ id: 'harnesses-folder', from: 'harnesses', to: 'folder', both: true, state: 'off' });
  }

  // ── Your GitHub ──
  add(backupOn
    ? { id: 'backup', slot: 'b', icon: 'sync', title: 'Backup', sub: 'on your GitHub', mark: o.live && o.live.going ? mark('working', 'Backing up…') : o.backup.needs === true ? mark('needs-you', 'Needs you') : o.backup.waiting === true ? mark('waiting', 'Waiting') : mark('ready', 'Connected'),
      door: { act: 'backup' }, goes: MAP_GOES.backup, cap: 'Backup: your whole folder goes to your private GitHub copy when you back up.' }
    : { id: 'backup', slot: 'b', icon: 'sync', off: true, title: 'Back up', sub: 'a private copy on GitHub', mark: OFF,
      door: { setup: MAP_SETUP.backup }, goes: MAP_GOES.backupSetup, cap: 'Back up: a private copy of your folder on your GitHub. Your other computers and your phone read from it.' });
  edges.push({ id: 'folder-backup', from: 'folder', to: 'backup', state: !backupOn ? 'off' : o.backup.needs === true ? 'need' : o.backup.waiting === true ? 'wait' : 'on', at: 0.25 });

  const shared = Array.isArray(o.shared) ? o.shared.filter((s) => s && str(s.id)) : [];
  const shown = shared.slice(0, MAP_CAPS.sharedBrains);
  if (shown.length) {
    shown.forEach((s) => {
      const id = 'shared:' + s.id;
      add({ id, slot: 's', brain: 'team', icon: 'team', title: brainRow(str(s.name) || ''), sub: '', mark: s.sending ? mark('needs-you', 'Needs you') : mark('ready', 'Connected'),
        door: { act: 'team-brain', target: s.id }, goes: MAP_GOES.team,
        cap: 'Only the pages you send leave; your team’s pages come back read-only.' });
      edges.push({ id: 'folder-' + id, from: 'folder', to: id, state: s.sending ? 'need' : 'on', at: 0.75 });
      if (Number.isInteger(s.people) && s.people > 0) {
        const pid = 'people:' + s.id;
        add({ id: pid, slot: 't', icon: 'person', title: 'Your team · ' + fmtCount(s.people), sub: s.people === 1 ? 'person' : 'people',
          door: { act: 'show-people', target: s.id }, goes: MAP_GOES.people, cap: 'Your team: their changes come back through the Shared Brain.' });
        edges.push({ id: id + '-' + pid, from: id, to: pid, both: true, state: 'on' });
      }
    });
    if (shared.length > shown.length) add({ id: 'shared:more', slot: 's', more_: true, icon: 'team', title: '+' + fmtCount(shared.length - shown.length) + ' more Shared Brains',
      door: { act: 'place', brain: 'team' }, goes: MAP_GOES.team, cap: 'Your other Shared Brains are on Team’s brain.' });
  } else {
    add({ id: 'shared:none', slot: 's', icon: 'team', off: true, title: 'Share pages', sub: 'with a team you trust', mark: OFF,
      door: { setup: MAP_SETUP.team }, goes: MAP_GOES.teamSetup, cap: 'Share chosen pages with people you trust, through a Shared Brain on GitHub.' });
    edges.push({ id: 'folder-shared:none', from: 'folder', to: 'shared:none', state: 'off', at: 0.75 });
  }

  // ── Elsewhere ──
  const pcs = (Array.isArray(o.computers) ? o.computers : []).map(str).filter(Boolean);
  if (!pcs.length) {
    add({ id: 'computers', slot: 'c', icon: 'computer', off: true, title: 'Add another computer', sub: backupOn ? 'it takes your changes from Backup' : 'after Backup', mark: OFF,
      door: { setup: backupOn ? MAP_SETUP.addComputer : MAP_SETUP.backupPage }, goes: backupOn ? MAP_GOES.addComputer : MAP_GOES.backupFirst,
      cap: backupOn ? 'Another computer takes your changes from Backup.' : 'Another computer takes your changes from Backup: set up Backup first.' });
    edges.push({ id: 'backup-computers', from: 'backup', to: 'computers', state: 'off' });
  } else if (pcs.length > MAP_CAPS.computerCards) {
    add({ id: 'computers', slot: 'c', icon: 'computer', title: plural(pcs.length, 'other computer', 'other computers'), list: pcs, mark: mark('ready', 'Connected'),
      door: { act: 'backup-connection' }, goes: MAP_GOES.computers, cap: 'Each of your other computers takes your changes at its next backup.' });
    edges.push({ id: 'backup-computers', from: 'backup', to: 'computers', state: 'on' });
  } else {
    pcs.forEach((name, i) => {
      add({ id: 'computer:' + i, slot: 'c', icon: 'computer', title: name, sub: 'your other computer', mark: mark('ready', 'Connected'),
        door: i === 0 ? { act: 'backup-connection' } : { act: 'backup-connection', target: String(i) }, goes: MAP_GOES.computers,
        cap: 'It takes your changes at its next backup.' });
      edges.push({ id: 'backup-computer:' + i, from: 'backup', to: 'computer:' + i, state: 'on' });
    });
  }
  const cloud = o.cloud && o.cloud.setUp === true;
  add({ id: 'cloud', slot: 'k', icon: 'phone', off: !cloud, title: 'Claude & ChatGPT', sub: 'phone and web',
    mark: cloud ? (o.live && o.live.phone ? mark('working', 'Being refreshed…') : mark('ready', 'Connected')) : OFF,
    // Without Backup the flow says so itself and leads there.
    door: { setup: MAP_SETUP.phone }, goes: MAP_GOES.phone,
    cap: cloud ? 'Claude and ChatGPT on your phone and the web read your brain through My Curator Cloud MCP (your own server on Cloudflare), from the Backup copy, never this computer. What they may save, you say in Setup.'
      : 'Claude and ChatGPT on your phone and the web can read your brain from your own free Cloudflare server, as of your last backup. What they may save, you say in Setup.' + (backupOn ? '' : ' Set up Backup first.') });
  edges.push({ id: 'backup-cloud', from: 'backup', to: 'cloud', state: cloud ? 'on' : 'off', at: 0.85 });

  return { places: MAP_PLACES, thisName: str(o.thisName) || 'This computer', nodes, edges };
}

/** JSON with sorted keys and no null/empty members: one spelling per Setup target. */
export function canonJson(o) {
  if (Array.isArray(o)) return '[' + o.map(canonJson).join(',') + ']';
  if (o && typeof o === 'object') return '{' + Object.keys(o).filter((k) => o[k] !== null && o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonJson(o[k])).join(',') + '}';
  return JSON.stringify(o);
}

/** One key per door, the same for a node and any other control that does the same thing. */
export function doorKey(d) {
  if (!d) return '';
  if (d.setup) return 'setup:' + canonJson(d.setup);
  return 'act:' + [d.act, d.brain || '', d.target || ''].join('|');
}

/**
 * The map's input from what Home already reads (no read of its own).
 * data: readHome()'s answer; o.harnessItems: Setup's Connect items when read.
 */
export function homeMap(data = {}, o = {}) {
  const p = data.presence && data.presence.ok === true ? data.presence : null;
  const domains = (Array.isArray(data.domains) ? data.domains : []).filter((d) => d && typeof d.slug === 'string' && d.readonly !== true && !d.slug.startsWith('shared-')).length;
  const s = data.sync;
  const pending = s && Number.isInteger(s.changesCount) ? s.changesCount : 0;
  const conns = data.team && data.team.enabled === true && Array.isArray(data.team.connections) ? data.team.connections : [];
  const peopleOf = (id) => {
    if (!p || !Array.isArray(p.teams) || !Array.isArray(p.people)) return null;
    const brains = p.teams.filter((t) => t && t.brain && t.brain.id === id).map((t) => t.project);
    if (!brains.length) return null;
    return p.people.filter((x) => x && Array.isArray(x.saves) && x.saves.some((sv) => sv && brains.includes(sv.project))).length || null;
  };
  return mapModel({
    domains,
    projects: Number.isInteger(data.projectCount) ? data.projectCount : (Array.isArray(data.projects) ? data.projects.length : 0),
    harnesses: connectedHarnesses({ harnessItems: o.harnessItems, presence: p }),
    live: anyLive(p),
    backup: { configured: !!(s && s.configured === true), waiting: pending > 0, needs: !!s && (Number.isInteger(s.needsCount) ? s.needsCount : Array.isArray(s.needs) ? s.needs.length : 0) > 0 },
    live: o.live || null,
    computers: p && Array.isArray(p.others) ? p.others.filter((c) => c && !c.cloud).map((c) => c.name) : [],   // Claude & ChatGPT has its own place (`cloud`)
    shared: conns.map((c) => ({ id: str(c && c.id), name: str(c && c.label), sending: sendState(c).kind === 'needs-you', people: peopleOf(str(c && c.id)) })),
    cloud: p && p.cloud && typeof p.cloud === 'object' ? p.cloud : { setUp: false },
    thisName: o.thisName, folder: data.folder,
  });
}

/** The real events the map plays (once each): a backup that just ran. PURE. */
export function mapEvents(events) {
  return (Array.isArray(events) ? events : []).filter((e) => e && e.kind === 'backed-up').map((e) => ({ key: e.key || ('backed-up|' + e.at), at: e.at, edge: RUN_EDGE }));
}
/** The wire a backup travels on. */
export const RUN_EDGE = 'folder-backup';
