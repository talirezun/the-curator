// shared/machine-name.js — a computer's NAME as a person reads it (v4.2.0 fix,
// e2e A confusion 7: "Machine names are raw ids (saved on studio-mac-aa11bb)").
//
// A machine folder is `<hostname-slug>-<install-id>` (src/brain/working-state.js,
// D9): the install id is what keeps two Macs with one default hostname apart
// on disk, and it is not the interesting half for a reader. Context shows the
// HOST part — the same display the menu-bar widget has always used
// (desktop/lib/tray-model.js `hostPart` / `shortMachineNames`, which
// scripts/test-machine-name.js cross-checks this copy against) — and adds a
// short tag only when two computers on screen share a host part.
//
// The id is stripped only when its last hyphen-segment LOOKS like one (4+ hex
// characters and nothing else): `build-box` keeps both words. The raw id stays
// in every data attribute, route and file — this is display only.
//
// DOM-free (imported by src/brain/setup-check.js for its sentences, and by the
// views); pure.

import { PHONE_AND_WEB, UNNAMED_COMPUTER } from './words.js';

/** The place under which the saves of Claude & ChatGPT lie: no computer. The same answer as brain/cloud-brain.js isCloudPlace. */
export const isCloudMachine = (machine) => typeof machine === 'string' && /^cloud-[0-9a-f]{6}-web$/.test(machine);

/** The host part of a machine folder name, or the name as it is. */
export function hostPart(machine) {
  if (typeof machine !== 'string' || !machine) return null;
  const i = machine.lastIndexOf('-');
  if (i <= 0) return machine;
  const tail = machine.slice(i + 1);
  return /^[0-9a-f]{4,}$/i.test(tail) ? machine.slice(0, i) : machine;
}

function installTag(machine) {
  if (typeof machine !== 'string') return '';
  const i = machine.lastIndexOf('-');
  if (i <= 0) return '';
  const tail = machine.slice(i + 1);
  return /^[0-9a-f]{4,}$/i.test(tail) ? tail.slice(0, 4) : '';
}

/**
 * Short names for the machines a screen shows, disambiguated only where two
 * DISTINCT machines share a host part (`studio-mac·aa11`). A Map raw → name.
 */
export function shortMachineNames(machines) {
  const list = (Array.isArray(machines) ? machines : []).filter((m) => typeof m === 'string' && m);
  const distinct = new Map();
  for (const m of list) {
    const h = hostPart(m) || m;
    if (!distinct.has(h)) distinct.set(h, new Set());
    distinct.get(h).add(m);
  }
  const out = new Map();
  for (const m of list) {
    const h = hostPart(m) || m;
    const tag = installTag(m);
    out.set(m, isCloudMachine(m) ? PHONE_AND_WEB : distinct.get(h).size > 1 && tag ? h + '·' + tag : h);
  }
  return out;
}

/** One machine's display name among `others` (the machines on the same screen). */
export function machineDisplayName(machine, others = []) {
  if (typeof machine !== 'string' || !machine) return machine;
  return shortMachineNames([machine, ...(Array.isArray(others) ? others : [])]).get(machine) || machine;
}

// ─────────────────────────────────────────────────────────────────────────
// v4.12.0 (C-1 · C-2): computers, as a person names them.
//
// A COMPUTER is the closure of install ids over sibling edges (an edge counts
// when EITHER side declares it — the source checkout that never backs up must
// still join), plus every install id found HERE as one group ("this
// computer"). A machine folder `<host>-<id>` maps to its id; a bare hostname is
// its own computer. Names: the newest user-given name in the group's files →
// the newest file name (a default) → the host part tidied → the host part. Two
// different computers with one name: the second gets " · 2". The raw ids stay
// in every route, file and data attribute. Existing exports above unchanged.
// ─────────────────────────────────────────────────────────────────────────

const ID_RE = /^[0-9a-f]{4,16}$/;

/** The install id at the end of a machine folder name, or null (tray-summary's rule). */
export function installIdOfMachine(machine) {
  if (typeof machine !== 'string') return null;
  const i = machine.lastIndexOf('-');
  if (i <= 0) return null;
  const tail = machine.slice(i + 1);
  return ID_RE.test(tail) ? tail : null;
}

const MODELS = [
  ['macbook-pro', 'MacBook Pro'], ['macbook-air', 'MacBook Air'], ['mac-mini', 'Mac mini'],
  ['mac-studio', 'Mac Studio'], ['mac-pro', 'Mac Pro'], ['imac', 'iMac'],
];

/** "sams-mac-mini" → "Mac mini"; an unknown host part stays as it is. */
export function tidyHostPart(host) {
  if (typeof host !== 'string' || !host) return host;
  let h = host.toLowerCase();
  const m = h.match(/^[a-z0-9]+s-(.+)$/);       // a leading "<word>s-" possessive
  if (m && MODELS.some(([k]) => m[1] === k || m[1].startsWith(k + '-'))) h = m[1];
  for (const [k, label] of MODELS) {
    if (h === k) return label;
    if (h.startsWith(k + '-') && /^[0-9]+$/.test(h.slice(k.length + 1))) return label + ' ' + h.slice(k.length + 1);
  }
  return host;
}

/**
 * @param {{ files?: Array<{id,name,nameSource,siblings,updatedAt}>, installIdsHere?: string[], machinesSeen?: string[] }} p
 * @returns {Array<{ key, installIds: string[], machineIds: string[], here: boolean, files: object[] }>}
 *   this computer first, then in first-seen order.
 */
export function groupComputers2({ files = [], installIdsHere = [], machinesSeen = [], installIdsSeen = [] } = {}) {
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const add = (x) => { if (!parent.has(x)) parent.set(x, x); };
  const union = (a, b) => { add(a); add(b); const ra = find(a); const rb = find(b); if (ra !== rb) parent.set(rb, ra); };
  const order = [];
  const note = (k) => { if (!order.includes(k)) order.push(k); };
  const here = (installIdsHere || []).filter((x) => typeof x === 'string' && ID_RE.test(x));
  for (const id of here) { add('i:' + id); note('i:' + id); }
  for (let i = 1; i < here.length; i++) union('i:' + here[0], 'i:' + here[i]);
  const validFiles = (files || []).filter((f) => f && typeof f.id === 'string' && ID_RE.test(f.id));
  const hereIds = new Set(here);
  const fileById = new Map(validFiles.map((f) => [f.id, f]));
  const declares = (f, id) => Array.isArray(f.siblings) && f.siblings.includes(id);
  for (const f of validFiles) {
    add('i:' + f.id); note('i:' + f.id);
    for (const s of Array.isArray(f.siblings) ? f.siblings : []) {
      if (typeof s !== 'string' || !ID_RE.test(s)) continue;
      // When BOTH installs have a computer file, the edge counts only if both
      // declare it (audit L2): one file cannot pull another computer — this
      // one included — into its group by naming it.
      const other = fileById.get(s);
      if (other && !declares(other, f.id)) { note('i:' + s); add('i:' + s); continue; }
      // R3 (fix round 2): ANOTHER computer's file never pulls itself into THIS
      // computer's group by naming one of this computer's installs — only a
      // claim both sides make counts, also before this computer has its own
      // file (when `other` is missing). This computer's OWN file naming a
      // sibling (the source checkout that never backs up, C-2) still counts.
      if (!hereIds.has(f.id) && hereIds.has(s) && !(other && declares(other, f.id))) { note('i:' + s); add('i:' + s); continue; }
      union('i:' + f.id, 'i:' + s); note('i:' + s);
    }
  }
  for (const id of installIdsSeen || []) if (typeof id === 'string' && ID_RE.test(id)) { add('i:' + id); note('i:' + id); }
  const seen = (machinesSeen || []).filter((m) => typeof m === 'string' && m);
  // A new server is a new place, and still the same Claude & ChatGPT: all of them are one group, under the first one's key.
  const cloud = seen.find(isCloudMachine);
  for (const m of seen) {
    const id = installIdOfMachine(m);
    if (id) { add('i:' + id); note('i:' + id); } else { const h = 'h:' + (isCloudMachine(m) ? cloud : m); add(h); note(h); }
  }
  const groups = new Map();
  for (const k of order) {
    const r = find(k);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(k);
  }
  const hereSet = new Set(here.map((x) => 'i:' + x));
  const out = [];
  for (const members of groups.values()) {
    const installIds = members.filter((k) => k.startsWith('i:')).map((k) => k.slice(2));
    const machineIds = [...new Set(seen.filter((m) => {
      const id = installIdOfMachine(m);
      return id ? installIds.includes(id) : members.includes('h:' + (isCloudMachine(m) ? cloud : m));
    }))];
    out.push({
      key: installIds[0] ? 'install:' + installIds[0] : 'host:' + members[0].slice(2),
      installIds,
      machineIds,
      here: members.some((k) => hereSet.has(k)),
      ...(cloud && members.includes('h:' + cloud) ? { cloud: true } : {}),
      files: validFiles.filter((f) => installIds.includes(f.id)),
    });
  }
  return out.filter((g) => g.here).concat(out.filter((g) => !g.here));
}

function baseComputerName(group) {
  if (group && group.cloud) return { name: PHONE_AND_WEB, named: true };
  const files = (group && group.files) || [];
  const newest = (list) => list.slice().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
  const user = newest(files.filter((f) => f.nameSource === 'user' && typeof f.name === 'string' && f.name));
  if (user) return { name: user.name, named: true };
  const any = newest(files.filter((f) => typeof f.name === 'string' && f.name));
  if (any) return { name: any.name, named: true };
  // A host part becomes a name ONLY when it tidies to a model ("MacBook
  // Air"); a raw hostname ("demo-studio") is never shown where a friendly
  // name belongs (G3) — that computer reads "Unnamed computer" (v4.19.0, F7) until its
  // own computer file names it.
  for (const m of (group && group.machineIds) || []) {
    const host = hostPart(m);
    const tidy = host ? tidyHostPart(host) : null;
    if (tidy && tidy !== host) return { name: tidy, named: false };
  }
  return { name: UNNAMED_COMPUTER, named: false };
}

/** A group's display name (before " · 2"). */
export function computerName(group) { return baseComputerName(group).name; }

/** key → {name, named} for every group; a second computer of one name gets " · 2". */
export function computerNames(groups, { hereName = null } = {}) {
  const count = new Map();
  const out = new Map();
  for (const g of groups || []) {
    // This computer's own name is its setting (or default), not its files'.
    let { name, named } = g.here && typeof hereName === 'string' && hereName ? { name: hereName, named: true } : baseComputerName(g);
    // This computer is never unnamed (G3's fallback is for others).
    if (g.here && !named && name === UNNAMED_COMPUTER) name = 'This computer';
    const n = (count.get(name) || 0) + 1;
    count.set(name, n);
    out.set(g.key, { name: n > 1 ? `${name} · ${n}` : name, named });
  }
  return out;
}
