// views/home/pictures/who-flow.js — "Who is working where" in the browser: lines, pointing, and real-event motion
// over shared/live-flow.js. No requests, no timers; repaints patch boxes while data-morph-owned keeps the flow layer.

import { layLines, journey, glow, slideIn, MOST } from '../../../shared/live-flow.js';
import { whoLines, agentPlace } from './who-model.js';

const FRESH_MS = 2 * 60 * 1000;
const AHEAD_MS = 60 * 1000;
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

function isFresh(iso, now) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) && now - t <= FRESH_MS && t - now <= AHEAD_MS;
}

function newestAt(list) {
  let best = '';
  let bestT = -Infinity;
  for (const s of Array.isArray(list) ? list : []) {
    const at = s && str(s.at);
    const t = Date.parse(at);
    if (at && Number.isFinite(t) && t > bestT) { best = at; bestT = t; }
  }
  return best;
}

function placesMap(map) {
  const by = new Map();
  for (const el of map.querySelectorAll('[data-hw]')) {
    const id = el.getAttribute('data-hw');
    if (id) by.set(id, el);
  }
  return by;
}

function findPlace(map, id) {
  for (const el of map.querySelectorAll('[data-hw]')) {
    if (el.getAttribute('data-hw') === id) return el;
  }
  return null;
}

function isNarrow(map, places) {
  const here = places.get('here') || places.get('cur');
  let other = places.get('backup') || (map.classList && map.classList.contains('is-pair') ? places.get('pc:cloud') : null) || null;
  if (!other) {
    for (const [k, el] of places) if (k.startsWith('team:')) { other = el; break; }
  }
  if (here && other && typeof here.getBoundingClientRect === 'function' && typeof other.getBoundingClientRect === 'function') {
    const hr = here.getBoundingClientRect();
    const or = other.getBoundingClientRect();
    if (hr.width > 0 && or.width > 0) return or.top >= hr.bottom - 1;
  }
  try {
    const cols = typeof getComputedStyle === 'function' ? getComputedStyle(map).gridTemplateColumns : '';
    if (cols && cols !== 'none') return cols.trim().split(/\s+/).length <= 1;
  } catch { /* fall through */ }
  return false;
}

function pointedLines(id, lines) {
  const lit = new Set();
  if (!id || !Array.isArray(lines)) return lit;
  const ids = new Set(lines.map((l) => l.id));
  if (id === 'here') {
    for (const l of lines) if (l.from === 'cur' || l.to === 'cur') lit.add(l.id);
    return lit;
  }
  for (const l of lines) {
    if (l.from === id || l.to === id) {
      lit.add(l.id);
      if (id.startsWith('person:') && l.to === id && ids.has(l.from)) lit.add(l.from);
    }
  }
  if (id.startsWith('w:')) {
    if (ids.has('pc:cloud')) lit.add('pc:cloud');
    if (ids.has('out')) lit.add('out');
    return lit;
  }
  if (id.startsWith('pc:') && ids.has('out')) lit.add('out');
  return lit;
}

function applyPointing(map) {
  if (!map || typeof map.querySelector !== 'function') return;
  const id = map.__hwPoint || '';
  const say = map.querySelector('.hw-say');
  const paths = map.querySelectorAll('.kl-lines path.kl-line');
  const el = id ? findPlace(map, id) : null;
  if (!el) {
    map.__hwPoint = '';
    map.classList.remove('is-pointing');
    for (const p of paths) p.classList.remove('is-pointed');
    if (say) say.textContent = '';
    return;
  }
  map.classList.add('is-pointing');
  const lit = pointedLines(id, map.__hwLines || []);
  for (const p of paths) p.classList.toggle('is-pointed', lit.has(p.getAttribute('data-line')));
  if (say) say.textContent = el.getAttribute('data-hw-say') || '';
}

function layWho(map) {
  const layer = map.querySelector(':scope > .kl-flow') || map.querySelector('.kl-flow');
  if (!layer) return 0;
  const m = map.__hwModel;
  const lines = m ? whoLines(m, map.__hwOpts || {}) : [];
  map.__hwLines = lines;
  const places = placesMap(map);
  const narrow = isNarrow(map, places);
  const specs = [];
  for (const l of lines) {
    const fromEl = places.get(l.from);
    const to = places.get(l.to);
    if (!fromEl || !to) continue;
    const isRow = l.id.startsWith('a:');
    // One column: a team's line runs beside the boxes, from this computer's own port.
    const usePort = narrow && (l.from === 'backup' || l.from.startsWith('team:') || l.to.startsWith('team:'));
    const holder = l.to.startsWith('team:') ? places.get('here') : fromEl;
    const port = usePort && holder ? holder.querySelector(':scope > .hw-port') : null;
    const from = port || fromEl;
    const isCloud = to.classList.contains('hw-cloud') && !map.classList.contains('is-cloud-right');
    const shape = isRow ? 'curve' : (narrow || isCloud ? 'elbow' : 'curve');
    specs.push({ id: l.id, from, to, tone: l.tone, shape, stacked: !isRow && narrow && !port });
  }
  return layLines(layer, specs);
}

/** Lay lines from real boxes, re-apply pointing across repaints, and bind hover/focus/resize once per map. */
export function wireWho(map, m, { backup } = {}) {
  if (!map || typeof map.querySelector !== 'function') return;
  map.__hwModel = m || null;
  map.__hwOpts = typeof backup === 'boolean' ? { backup } : {};
  layWho(map);
  applyPointing(map);

  if (!map.__hwBound) {
    map.__hwBound = true;
    const placeOf = (e) => {
      const el = e.target && e.target.closest ? e.target.closest('[data-hw]') : null;
      return el && map.contains(el) ? el.getAttribute('data-hw') || '' : '';
    };
    const clear = () => { if (map.__hwPoint) { map.__hwPoint = ''; applyPointing(map); } };
    map.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'touch') return;
      const id = placeOf(e);
      if (id) { map.__hwPoint = id; applyPointing(map); } else clear();
    });
    map.addEventListener('pointerleave', clear);
    map.addEventListener('focusin', (e) => {
      const id = placeOf(e);
      if (id) { map.__hwPoint = id; applyPointing(map); }
    });
    map.addEventListener('focusout', (e) => {
      if (!e.relatedTarget || !map.contains(e.relatedTarget)) clear();
    });
  }

  if (!map.__hwObserved && typeof ResizeObserver === 'function') {
    map.__hwObserved = true;
    new ResizeObserver(() => { layWho(map); applyPointing(map); }).observe(map);
  }
}

/** Extract facts from Home's reading for shared/live-flow.js createNews(). PURE. */
export function whoFacts(home, now = Date.now()) {
  const p = home && home.presence && home.presence.ok !== false ? home.presence : null;
  if (!p) return [];
  const tNow = Number.isFinite(now) ? now : Date.now();
  const facts = [];

  for (const h of Array.isArray(p.here) ? p.here : []) {
    if (!h || !str(h.id)) continue;
    const id = str(h.id);
    const used = str(h.lastUsedAt);
    const saved = str(h.lastSavedAt);
    facts.push({ id: 'ask:' + id, is: used, kind: 'ask', at: id, time: used, fresh: isFresh(used, tNow) });
    facts.push({ id: 'save:' + id, is: saved, kind: 'save', at: id, time: saved, fresh: isFresh(saved, tNow) });
    const tId = h.task && str(h.task.id);
    const tState = h.task && str(h.task.state);
    const tTime = (h.task && (str(h.task.at) || str(h.task.updatedAt))) || saved || used;
    facts.push({ id: 'task:' + id, is: tId || '', kind: 'task', at: id, label: tId, time: tTime, fresh: isFresh(tTime, tNow) });
    facts.push({ id: 'state:' + id, is: tId ? tId + '|' + tState : '', kind: 'state', at: id, label: tId, time: tTime, fresh: isFresh(tTime, tNow) });
  }

  const ideas = p.cloud && Array.isArray(p.cloud.ideas) ? p.cloud.ideas : [];
  let sawCloud = false;
  for (const c of Array.isArray(p.others) ? p.others : []) {
    if (!c || !str(c.key)) continue;
    const key = str(c.key);
    const isCloud = c.cloud === true;
    if (isCloud) sawCloud = true;
    const list = isCloud && ideas.length ? (Array.isArray(c.saves) ? c.saves : []).concat(ideas) : c.saves;
    const at = newestAt(list);
    facts.push({ id: 'pc:' + key, is: at, kind: 'arrive', at: key, cloud: isCloud, time: at, fresh: isFresh(at, tNow) });
  }
  if (!sawCloud && ideas.length) {
    const at = newestAt(ideas);
    facts.push({ id: 'pc:cloud', is: at, kind: 'arrive', at: 'cloud', cloud: true, time: at, fresh: isFresh(at, tNow) });
  }

  for (const x of Array.isArray(p.people) ? p.people : []) {
    if (!x) continue;
    const raw = str(x.person != null ? String(x.person) : x.key);
    if (!raw) continue;
    const key = raw.startsWith('person:') ? raw.slice(7) : raw;
    const at = newestAt(x.saves);
    facts.push({ id: 'person:' + key, is: at, kind: 'arrive', at: 'person:' + key, time: at, fresh: isFresh(at, tNow) });
  }

  const workers = p.workers && Array.isArray(p.workers.items) ? p.workers.items : [];
  for (const w of workers) {
    if (!w || !str(w.id) || (w.where !== 'cloud' && w.place !== 'cloud')) continue;
    const wid = str(w.id);
    const state = str(w.state);
    const time = str(w.ended && w.ended.at) || str(w.at) || str(w.heard) || str(w.started);
    const ended = !!(w.ended || state === 'finished' || state === 'failed' || state === 'stopped');
    const movement = str(w.movement);
    facts.push({
      id: 'worker:' + wid,
      is: wid + '|' + state + '|' + time,
      kind: 'worker',
      workerId: wid,
      state,
      movement,
      ended,
      lead: w.lead && typeof w.lead === 'object' ? w.lead : null,
      label: str(w.task) || str(w.harnessLabel) || wid,
      time,
      fresh: isFresh(time, tNow),
    });
  }

  return facts;
}

function senderSteps(events, taskId, toId, m, lineById) {
  if (!Array.isArray(events) || !taskId || !m) return [];
  const ev = events.find((e) => e && e.id === taskId && (e.event === 'task-moved' || e.kind === 'task-moved'));
  if (!ev || !ev.from) return [];
  const from = typeof ev.from === 'string' ? agentPlace(m, ev.from) : ev.from;
  if (!from || !from.where) return [];
  if (from.where === 'here') {
    const agent = str(from.agent);
    const chip = (m.chips || []).find((c) => (agent && c.agent === agent) || (agent && c.id === agent.split('/')[0]));
    const lid = chip ? 'a:' + chip.id : '';
    if (lid && chip.id !== toId && lineById.has(lid)) return [{ line: lid, label: taskId }];
    return [];
  }
  const pcId = from.where.startsWith('person:') ? from.where : 'pc:' + from.where;
  const line = lineById.get(pcId);
  if (!line) return [];
  if (pcId.startsWith('person:')) {
    if (!lineById.has(line.from)) return [];
    return [{ line: pcId, back: true, label: taskId }, { line: line.from, back: true, label: taskId }];
  }
  if (!lineById.has('out')) return [];
  return [{ line: pcId, back: true, label: taskId }, { line: 'out', back: true, label: taskId }];
}

/** Turn new facts + presence events into at most 3 stories, newest last. PURE. */
export function planWho(news, events, m, o = {}) {
  if (!m || !Array.isArray(news) || !news.length) return [];
  const lines = whoLines(m, o);
  const lineById = new Map(lines.map((l) => [l.id, l]));
  // v4.27.0: without a backup the cloud hangs at The Curator itself: that stretch of the way is not there.
  const throughBackup = (list) => list.filter((x) => x.line !== 'out' || lineById.has('out'));
  const savedAt = new Set(news.filter((f) => f && f.kind === 'save' && f.at).map((f) => f.at));
  const taskedAt = new Set(news.filter((f) => f && f.kind === 'task' && f.at && f.is !== '' && f.is != null).map((f) => f.at));
  const seenKeys = new Set();
  const taskFrom = new Set();
  const stories = [];

  for (let i = 0; i < news.length; i++) {
    const f = news[i];
    if (!f || !f.id || f.is === '' || f.is == null) continue;
    const key = f.id + '|' + f.is;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const t = Date.parse(f.time || '') || 0;
    if (f.kind === 'ask') {
      if (savedAt.has(f.at)) continue;
      const lid = 'a:' + f.at;
      if (!lineById.has(lid)) continue;
      stories.push({
        key,
        breathe: lid,
        steps: [{ line: lid, label: '?' }, { line: lid, back: true, icon: 'page' }],
        _t: t, _i: i,
      });
    } else if (f.kind === 'save') {
      const lid = 'a:' + f.at;
      if (!lineById.has(lid)) continue;
      stories.push({
        key,
        steps: [{ line: lid, icon: 'handoff' }],
        _t: t, _i: i,
      });
    } else if (f.kind === 'task') {
      const lid = 'a:' + f.at;
      const label = str(f.label);
      if (!label || !lineById.has(lid)) continue;
      const pre = senderSteps(events, label, f.at, m, lineById);
      const first = pre[0] && pre[0].line;
      if (first && (first.startsWith('pc:') || first.startsWith('person:'))) taskFrom.add(first);
      stories.push({
        key,
        steps: pre.concat([{ line: lid, back: true, label }]),
        slide: lid,
        _t: t, _i: i,
      });
    } else if (f.kind === 'state') {
      if (taskedAt.has(f.at)) continue;
      const lid = 'a:' + f.at;
      if (!lineById.has(lid)) continue;
      stories.push({
        key,
        steps: [],
        slide: lid,
        _t: t, _i: i,
      });
    } else if (f.kind === 'arrive') {
      const line = lineById.get(f.id);
      if (!line) continue;
      if (f.id.startsWith('person:')) {
        if (!lineById.has(line.from)) continue;
        stories.push({
          key,
          steps: [{ line: f.id, back: true, icon: 'handoff' }, { line: line.from, back: true, icon: 'handoff' }],
          glow: 'here',
          _arrive: f.id,
          _t: t, _i: i,
        });
      } else if (f.id.startsWith('pc:')) {
        const isCloud = f.cloud === true || (m.others || []).some((c) => c && c.cloud && 'pc:' + c.key === f.id);
        const ic = isCloud ? 'phone' : 'handoff';
        stories.push({
          key,
          steps: throughBackup([{ line: f.id, back: true, icon: ic }, { line: 'out', back: true, icon: ic }]),
          glow: 'here',
          _arrive: f.id,
          _t: t, _i: i,
        });
      }
    } else if (f.kind === 'worker') {
      if (f.movement !== 'once' && f.movement !== 'per-sign') continue;
      const rowPlace = 'w:' + f.workerId;
      if (f.movement === 'per-sign' || f.fresh !== true) {
        stories.push({ key, steps: [], glow: rowPlace, _t: t, _i: i });
        continue;
      }
      const hasRoute = lineById.has('pc:cloud');
      if (!hasRoute) {
        stories.push({ key, steps: [], glow: rowPlace, _t: t, _i: i });
        continue;
      }
      const label = str(f.label) || f.workerId;
      let leadLine = '';
      let leadHere = false;
      if (f.lead) {
        if (f.lead.here === true) {
          const leadAgent = str(f.lead.scope) && str(f.lead.machine) ? str(f.lead.scope) + '/' + str(f.lead.machine) : '';
          const chip = (m.chips || []).find((c) => (leadAgent && c.agent === leadAgent) || (str(f.lead.scope) && c.id === str(f.lead.scope)));
          if (chip && lineById.has('a:' + chip.id)) { leadLine = 'a:' + chip.id; leadHere = true; }
        } else if (str(f.lead.computerKey) && lineById.has('pc:' + str(f.lead.computerKey))) {
          leadLine = 'pc:' + str(f.lead.computerKey);
        }
      }
      if (f.ended) {
        const steps = leadHere
          ? [{ line: 'pc:cloud', back: true, label }, { line: 'out', back: true, label }, { line: leadLine, back: true, label }]
          : leadLine
            ? [{ line: 'pc:cloud', back: true, label }, { line: leadLine, label }]
            : [{ line: 'pc:cloud', back: true, label }, { line: 'out', back: true, label }];
        stories.push({ key, steps: throughBackup(steps), glow: rowPlace, _t: t, _i: i });
      } else {
        const steps = leadHere
          ? [{ line: leadLine, label }, { line: 'out', label }, { line: 'pc:cloud', label }]
          : leadLine
            ? [{ line: leadLine, back: true, label }, { line: 'pc:cloud', label }]
            : [{ line: 'out', label }, { line: 'pc:cloud', label }];
        stories.push({ key, steps: throughBackup(steps), glow: rowPlace, _t: t, _i: i });
      }
    }
  }

  // One save, one story: leave out the arrival when a task story already starts from that computer or person.
  const kept = taskFrom.size ? stories.filter((s) => !(s._arrive && taskFrom.has(s._arrive))) : stories;
  kept.sort((a, b) => (a._t - b._t) || (a._i - b._i));
  return kept.slice(-MOST).map(({ _t, _i, _arrive, ...story }) => story);
}

function runState(map) {
  return map.__hwRun || (map.__hwRun = {
    key: '',
    run: null,
    active: false,
    seq: 0,
    waiting: [],
    draining: false,
    storyDone: null,
  });
}

async function playStory(map, layer, s) {
  if (map.isConnected === false) return;
  if (s.breathe) {
    const row = findPlace(map, s.breathe);
    if (row) glow(layer, row, 2).catch(() => {});
  }
  const steps = Array.isArray(s.steps) ? s.steps : [];
  for (let i = 0; i < steps.length; i++) {
    if (map.isConnected === false) return;
    const step = steps[i];
    await journey(layer, {
      line: step.line,
      back: !!step.back,
      icon: step.icon,
      label: step.label,
      key: s.key ? s.key + ':' + i : undefined,
    });
  }
  if (map.isConnected === false) return;
  if (s.slide) {
    const place = findPlace(map, s.slide);
    const taskEl = place && place.querySelector('.hm-pc-task');
    if (taskEl) slideIn(taskEl);
  }
  if (s.glow) {
    const target = findPlace(map, s.glow);
    if (target) await glow(layer, target, 1);
  }
}

async function drainStories(map, st) {
  if (st.draining) return;
  st.draining = true;
  let done;
  st.storyDone = new Promise((res) => { done = res; });
  try {
    while (st.waiting.length) {
      if (map.isConnected === false) { st.waiting.length = 0; break; }
      if (st.run || st.active) break;
      const layer = map.querySelector(':scope > .kl-flow') || map.querySelector('.kl-flow');
      if (!layer) { st.waiting.length = 0; break; }
      const s = st.waiting.shift();
      await playStory(map, layer, s);
    }
  } catch {
    // Never throws into unhandled rejection.
  } finally {
    st.draining = false;
    st.storyDone = null;
    done();
  }
}

/** Play planned stories on the flow layer, waiting while a backup run is on screen. Never throws. */
export async function playWho(map, stories) {
  try {
    if (!map || typeof map.querySelector !== 'function' || !Array.isArray(stories) || !stories.length) return false;
    const st = runState(map);
    if (map.isConnected === false) { st.waiting.length = 0; return false; }
    const layer = map.querySelector(':scope > .kl-flow') || map.querySelector('.kl-flow');
    if (!layer) return false;
    st.waiting.push(...stories);
    if (st.waiting.length > MOST) st.waiting.splice(0, st.waiting.length - MOST);
    if (st.run || st.active) return true;
    await drainStories(map, st);
    return true;
  } catch {
    return false;
  }
}

async function pumpRun(map, st) {
  st.active = true;
  try {
    while (st.run && map.isConnected !== false) {
      // Wait for an already-started story before picking the newest run so stale signs never queue.
      if (st.storyDone) { await st.storyDone; continue; }
      const cur = st.run;
      const mySeq = st.seq;
      const layer = map.querySelector(':scope > .kl-flow') || map.querySelector('.kl-flow');
      if (!layer) { st.run = null; break; }
      const back = cur.how === 'coming' || cur.how === 'back';
      const repeat = cur.how === 'going' || cur.how === 'coming';
      const ok = await journey(layer, { line: 'out', back, icon: cur.icon, label: cur.label });
      if (st.seq !== mySeq) continue;
      if (!ok || !repeat) { st.run = null; break; }
    }
  } catch {
    // Never throws into unhandled rejection.
  } finally {
    st.active = false;
    if (map.isConnected === false) st.waiting.length = 0;
    else if (!st.run && st.waiting.length) drainStories(map, st);
  }
}

/** Follow live.js liveView().run on `out`: repeating for going/coming, once for there/back, stopped on null. */
export function followRun(map, run) {
  if (!map || typeof map.querySelector !== 'function') return;
  const st = runState(map);
  if (!run || !run.how || (run.icon === 'handoff' && run.how === 'back')) {
    st.key = '';
    st.run = null;
    st.seq++;
    if (map.isConnected === false) st.waiting.length = 0;
    else if (!st.active && st.waiting.length) drainStories(map, st);
    return;
  }
  const key = JSON.stringify([run.icon || '', run.label || '', run.how, run.n || 0]);
  const repeat = run.how === 'going' || run.how === 'coming';
  if (key === st.key && (st.active || !repeat)) return;
  st.key = key;
  st.run = run;
  st.seq++;
  if (!st.active) pumpRun(map, st);
}
