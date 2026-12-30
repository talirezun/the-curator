// views/projects/all/facts.js — ALL PROJECTS (v4.26.0): the SAME facts and words as Home, from Home's own functions.
// PURE, no DOM. Calls whoModel / plansModel on narrowed payloads so Home's caps never hide a task's agent or worker.

import { whoModel, PRESENCE_WORDS } from '../../home/pictures/who-model.js';
import { plansModel, batteryHtml } from '../../home/pictures/plans.js';
import { namesOf } from '../../../shared/agent-rows.js';
import { IN_USE_NOW, PHONE_AND_WEB } from '../../../shared/words.js';

export { PRESENCE_WORDS };

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const parseMs = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'string' && v.trim()) { const t = Date.parse(v); return Number.isFinite(t) ? t : NaN; }
  return NaN;
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const newestIso = (...vals) => {
  let best = ''; let bestMs = -Infinity;
  for (const v of vals) {
    const s = str(v); const t = parseMs(s);
    if (Number.isFinite(t) && t > bestMs) { bestMs = t; best = s; }
  }
  return best;
};

const isOpenWorker = (w) => {
  const st = str(w && w.state);
  return !!w && !w.ended && st !== 'finished' && st !== 'failed' && st !== 'stopped' && st !== 'task-merged';
};

const newestSignMs = (w) => {
  const times = [parseMs(w.heard), parseMs(w.at), parseMs(w.ended && w.ended.at), parseMs(w.started)].filter(Number.isFinite);
  return times.length ? Math.max(...times) : -Infinity;
};

function appFamily(harness, label) {
  const h = str(harness).toLowerCase();
  if (h === 'claude-code' || h === 'claude-desktop' || h === 'claude') return 'claude';
  if (h === 'antigravity' || h === 'codex') return h;
  if (h) return h;
  const l = str(label).toLowerCase();
  if (l.startsWith('claude')) return 'claude';
  if (l.startsWith('antigravity')) return 'antigravity';
  if (l.startsWith('codex')) return 'codex';
  return l;
}

export function harnessMatches(a, b) {
  const fa = appFamily(a, ''); const fb = appFamily(b, '');
  return !!(fa && fb && fa === fb);
}

function workerPlace(w, who) {
  if (!w || w.placeUnknown === true) return { place: '', cloud: false };
  const wh = str(w.where);
  const pl = str(w.place);
  if (wh === 'cloud' || pl === 'cloud') return { place: 'in the cloud', cloud: true };
  if (pl) return { place: pl, cloud: false };
  if (wh === 'here') {
    const name = (w.lead && str(w.lead.computerName)) || (who && who.thisComputer && str(who.thisComputer.name)) || '';
    return { place: name, cloud: false };
  }
  return { place: wh, cloud: false };
}

/**
 * Reported worker holding a task, evaluated through Home's whoModel (narrowed to this one worker).
 * Open workers first, newest sign first; finished ones only when `openOnly` is false.
 */
export function workerForTask(who, domain, project, taskId, { now = Date.now(), openOnly = false, harness = '' } = {}) {
  const items = who && who.workers && Array.isArray(who.workers.items) ? who.workers.items : [];
  if (!items.length || !taskId) return null;
  const matched = items.filter((w) => {
    if (!w || typeof w !== 'object' || !str(w.id)) return false;
    if (w.domain !== domain || w.project !== project || w.task !== taskId) return false;
    if (openOnly && !isOpenWorker(w)) return false;
    if (harness && !harnessMatches(w.harness, harness)) return false;
    return true;
  });
  if (!matched.length) return null;
  matched.sort((a, b) => {
    const ao = isOpenWorker(a); const bo = isOpenWorker(b);
    if (ao !== bo) return ao ? -1 : 1;
    return newestSignMs(b) - newestSignMs(a);
  });
  const w = matched[0];
  const wm = whoModel({
    ok: true,
    now: who.now,
    thisComputer: who.thisComputer,
    here: [],
    hereIdle: [],
    others: [],
    workers: { items: [{ ...w, where: 'cloud', place: 'cloud' }] },
  }, { now });
  const cw = wm && wm.crew && wm.crew.cloud && wm.crew.cloud.workers && wm.crew.cloud.workers[0];
  if (!cw) return null;
  const { place, cloud } = workerPlace(w, who);
  const startedMs = parseMs(w.started);
  const heard = newestIso(w.heard, w.at);
  const laterHeard = cw.open === true && heard && (!Number.isFinite(startedMs) || parseMs(heard) > startedMs) ? heard : '';
  const sign = str(w.state) === 'works' && !cw.quiet;
  const signKey = sign ? 'w:' + str(w.id) + ':' + (str(w.heard) || str(w.at) || '') : '';
  return {
    id: str(w.id),
    harness: str(w.harness),
    label: cw.label,
    mono: cw.mono,
    place,
    cloud,
    state: str(w.state),
    open: cw.open === true,
    word: cw.word,
    titleExtra: cw.titleExtra || '',
    quiet: cw.quiet || null,
    laterHeard,
    sign,
    signKey,
    started: str(w.started),
    heard: str(w.heard),
    endedAt: str(w.ended && w.ended.at),
    at: str(w.at),
  };
}

/**
 * Presence facts for one plan agent (no worker report), via narrowed whoModel.
 * Falls back to `fallbackLive` only when `who` is null.
 */
export function agentFact(who, row, { task = null, domain = '', project = '', person = null, agentId = '', now = Date.now(), fallbackLive = false } = {}) {
  if (!who) {
    const live = fallbackLive === true;
    const lastAt = row ? str(row.lastSaved) : '';
    const id = (row && (row.agent || row.harness)) || agentId || '';
    return { live, quiet: null, word: live ? IN_USE_NOW : '', asOf: '', sign: live, signKey: live ? 'a:' + id + ':' + lastAt : '' };
  }
  const ids = new Set(row ? namesOf(row) : []);
  if (agentId) ids.add(agentId);
  const taskObj = task && str(task.id) ? { id: str(task.id), title: str(task.title), state: str(task.state) || 'in-progress', project: str(project) } : null;

  if (row && row.here === true) {
    const pool = arr(who.here).concat(arr(who.hereIdle));
    const h = pool.find((x) => x && x.agent && ids.has(x.agent))
      || (row.harness ? pool.find((x) => x && x.id === row.harness) : null);
    if (!h) return { live: false, quiet: null, word: '', asOf: '', sign: false, signKey: '' };
    const wm = whoModel({
      ok: true,
      now: who.now,
      thisComputer: who.thisComputer,
      here: [{ ...h, task: taskObj }],
      hereIdle: [],
      others: [],
      lane: who.lane,
    }, { now });
    const chip = wm && wm.chips && wm.chips[0];
    // Home's row says on which project it is in use. On none or another one, only what was heard on THIS project counts.
    const onThis = !!(h.project && h.project.project === project && (!h.project.domain || h.project.domain === domain));
    const live = !!(chip && chip.live) && (onThis || fallbackLive === true);
    const quiet = (chip && chip.quiet) || null;
    const word = live ? IN_USE_NOW : quiet ? quiet.word : '';
    const lastAt = newestIso(h.lastUsedAt, h.lastReadAt, h.lastSavedAt, row.lastSaved);
    const sign = live;
    const signKey = sign ? 'a:' + (row.agent || h.id) + ':' + lastAt : '';
    return { live, quiet, word, asOf: '', sign, signKey };
  }

  if (person && person.here === false) {
    const px = arr(who.people).find((x) => x && (x.name === person.name || arr(x.saves).some((s) => s && s.agent && ids.has(s.agent))));
    if (!px) return { live: false, quiet: null, word: '', asOf: '', sign: false, signKey: '' };
    const sv = arr(px.saves).find((s) => s && s.agent && ids.has(s.agent))
      || (row && row.harness ? arr(px.saves).find((s) => s && s.domain === domain && s.project === project && s.harnessId === row.harness) : null)
      || null;
    const wm = whoModel({
      ok: true,
      now: who.now,
      thisComputer: who.thisComputer,
      here: [],
      hereIdle: [],
      others: [],
      people: [{ ...px, saves: sv ? [{ ...sv, task: taskObj }] : [] }],
      lane: who.lane,
    }, { now });
    const pRow = wm && wm.people && wm.people[0];
    const sRow = pRow && pRow.saves && pRow.saves[0];
    const quiet = (sRow && sRow.quiet) || null;
    return { live: false, quiet, word: quiet ? quiet.word : '', asOf: '', sign: false, signKey: '' };
  }

  const pcName = row ? str(row.computer) : '';
  if (!pcName) return { live: false, quiet: null, word: '', asOf: '', sign: false, signKey: '' };
  const c = arr(who.others).find((x) => x && !x.cloud && x.name === pcName);
  if (!c) return { live: false, quiet: null, word: '', asOf: '', sign: false, signKey: '' };
  const sv = arr(c.saves).find((s) => s && s.agent && ids.has(s.agent)) || null;
  const wm = whoModel({
    ok: true,
    now: who.now,
    thisComputer: who.thisComputer,
    here: [],
    hereIdle: [],
    others: [{ ...c, open: [], saves: sv ? [{ ...sv, task: taskObj }] : [] }],
    lane: who.lane,
  }, { now });
  const oRow = wm && wm.others && wm.others[0];
  const sRow = oRow && oRow.saves && oRow.saves[0];
  const quiet = (sRow && sRow.quiet) || null;
  const asOf = (sv && oRow && str(oRow.asOf)) || '';
  return { live: false, quiet, word: quiet ? quiet.word : '', asOf, sign: false, signKey: '' };
}

/** Same small dial markup as views/home/pictures/who.js dialHtml (classes hc-dial / hc-needle / hc-arc). */
export function roomDialHtml(room) {
  if (!room || room.kind !== 'free') return '';
  return '<span class="hc-dial is-free" data-hc-dial="free" role="img" aria-label="' + esc(room.label) + '" title="' + esc(room.title) + '">'
    + '<svg class="hc-dial-svg" width="20" height="12" viewBox="0 0 20 12" aria-hidden="true" focusable="false">'
    + '<path class="hc-arc" d="M 2 11 A 8 8 0 0 1 18 11"></path>'
    + '<line class="hc-needle" x1="10" y1="11" x2="10" y2="4.5"></line></svg></span>';
}

/**
 * "has room" for a not-started task: fresh plan >= 15% for a cloud builder, or fresh 'free' room dial for a computer builder.
 * Returns { kind: 'battery'|'dial', html, title } or null.
 */
export function roomForBuilder(who, builder, row, { now = Date.now() } = {}) {
  if (!who || !builder) return null;
  const isCloud = builder.cloud === true || builder.place === PHONE_AND_WEB || builder.place === 'in the cloud';
  if (isCloud) {
    if (!Array.isArray(who.plans) || !who.plans.length) return null;
    const family = appFamily(row && row.harness, builder.name);
    if (!family) return null;
    const narrowed = who.plans.filter((p) => p && typeof p === 'object' && appFamily(p.harness, p.harnessLabel) === family);
    if (!narrowed.length) return null;
    const pm = plansModel(narrowed, { now });
    const e = pm && pm.entries && pm.entries.find((x) => x.family === family);
    if (!e || e.grey || e.unknown) return null;
    const figs = [e.fiveHour, e.week].filter((f) => f && f.kind === 'value' && !f.grey);
    if (!figs.length || !figs.every((f) => f.left >= 15)) return null;
    const smallest = figs.reduce((a, b) => (a.left <= b.left ? a : b));
    return { kind: 'battery', html: batteryHtml(smallest), title: e.title || smallest.title };
  }

  if (!who.room || typeof who.room !== 'object') return null;
  // Pass one cloud worker so whoModel always builds crew and computes room dials even when nothing else is reported.
  const dummy = { id: '_room', where: 'cloud', place: 'cloud', state: 'works', started: new Date(now).toISOString() };
  if (row && row.here === true) {
    const wm = whoModel({
      ok: true,
      now: who.now,
      thisComputer: who.thisComputer,
      here: [],
      hereIdle: [],
      others: [],
      workers: { items: [dummy] },
      room: who.room,
    }, { now });
    const room = wm && wm.crew && wm.crew.roomHere;
    if (!room || room.kind !== 'free') return null;
    return { kind: 'dial', html: roomDialHtml(room), title: room.title };
  }

  const pcName = (row && str(row.computer)) || str(builder.place);
  if (!pcName) return null;
  const knownOther = arr(who.others).find((x) => x && !x.cloud && x.name === pcName);
  const roomEntry = arr(who.room.others).find((r) => r && r.name === pcName);
  const stub = knownOther
    ? { ...knownOther, open: [], saves: [] }
    : { key: (roomEntry && roomEntry.key) || pcName, name: pcName, open: [], saves: [] };
  const wm = whoModel({
    ok: true,
    now: who.now,
    thisComputer: who.thisComputer,
    here: [],
    hereIdle: [],
    others: [stub],
    workers: { items: [dummy] },
    room: who.room,
  }, { now });
  const room = wm && wm.others && wm.others[0] && wm.others[0].room;
  if (!room || room.kind !== 'free') return null;
  return { kind: 'dial', html: roomDialHtml(room), title: room.title };
}
