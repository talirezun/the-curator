// views/projects/all/wire.js — ALL PROJECTS on screen (v4.26.0). The host (views/memory.js) mounts it, only in Pro:
//
//   const page = mountAllProjects({ token, open(domain, project, o) });   // o: { task } | { needs: true, task }
//   page.look(force?)   the host's own poll, focus and CHANGED call this; between them the change marks do (shared/live-marks.js)
//   page.stop()         on teardown, or when a project is opened
//
// THE GLIDE (the owner's yes, 2026-12-23): on opening, every sign stands where this person last saw it and moves to where
// it is now, one after the other, once. What was seen is kept on this computer only (localStorage), when a reading was on screen.

import { patchMain, setMain, isCurrentMount, openReader, reportAsyncMountFailure } from '../../../app.js';
import { copyPress } from '../../../shared/copy.js';
import { putOffUntil, readPutAway } from '../../../shared/put-away.js';
import { tellChanged } from '../../../shared/changed.js';
import { isHidden } from '../../../shared/while-visible.js';
import { followLive } from '../../../shared/live-marks.js';
import { TRIP_ONCE_MS, BREATH_MS, MOST as FLOW_MOST } from '../../../shared/live-flow.js';
import { drawerContent } from '../../../shared/drawer.js';
import { renderMarkdown } from '../../../shared/markdown.js';
import { tasksModel, taskDrawerParts } from '../tasks.js';
import { openTaskPr, reducedMotion, tasksPath, pullCheckPath, readTasksAnswer } from '../tasks-wire.js';
import { pageModel, lookOf } from './model.js';
import { allProjectsHtml, orchestrateBody, idOf } from './page.js';

export const SEEN_KEY = 'curator-all-projects-seen-v1';
/** The host may call look() as often as it likes: a reading younger than this is kept (Home's minute, less one poll). */
export const FRESH_MS = 55000;
/** A step's journey is all.css's 0.8 s; the next one starts a little before it has ended, never more than MOST of them. */
const STEP_MS = 480;
const GLIDE_CHIP_MS = 1100;
const MOST = 8;
const EVENT_WINDOW_MS = 2 * 60 * 1000;
const MAX_PLAYED = 200;

export function readSeen(store) {
  try { const s = JSON.parse(store.getItem(SEEN_KEY) || 'null'); return s && Number.isFinite(s.at) && s.pos && typeof s.pos === 'object' ? s : null; } catch { return null; }
}
export function keepSeen(store, m) { try { store.setItem(SEEN_KEY, JSON.stringify(lookOf(m))); } catch { /* a full or closed store: the next opening does not glide */ } }

/** One breath (1500 ms, same curve) on a line's ring when a new real sign arrives. */
function breathe(el) {
  if (!el || typeof el.animate !== 'function' || reducedMotion() || isHidden()) return;
  try { el.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: BREATH_MS, iterations: 1, easing: 'cubic-bezier(0.45, 0, 0.15, 1)', pseudoElement: '::after' }); } catch { /* a still ring says it too */ }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const local = () => { try { return window.localStorage; } catch { return { getItem: () => null, setItem() {} }; } };

/** The last reading of this page load: coming back paints it at once, and the new reading (with its glide) follows. */
let lastRead = null;
/** Worker order/result events played in this app session, keyed by worker id + state + time. */
const playedWorkerEvents = new Set();

function recordPlayed(key) {
  if (playedWorkerEvents.has(key)) return false;
  if (playedWorkerEvents.size >= MAX_PLAYED) playedWorkerEvents.delete(playedWorkerEvents.values().next().value);
  playedWorkerEvents.add(key);
  return true;
}

/** Small task-number chip riding on `.ap-car` only while a task glides to a new stop. */
function showMoveChip(el, taskId) {
  if (!el || !taskId || reducedMotion() || isHidden()) return;
  const car = el.querySelector('.ap-car');
  if (!car) return;
  const chip = document.createElement('span');
  if (typeof chip.animate !== 'function') return;
  chip.className = 'ap-mover';
  chip.setAttribute('aria-hidden', 'true');
  chip.textContent = taskId;
  car.appendChild(chip);
  const anim = chip.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: GLIDE_CHIP_MS });
  anim.finished.catch(() => {}).finally(() => chip.remove());
}

/** Small task-number chip gliding once between Planned (stop 0) and Built (stop 1) on a worker order or result. */
function flyWorkerChip(el, taskId, fromStop, toStop) {
  if (!el || !taskId || reducedMotion() || isHidden()) return;
  const line = el.querySelector('.ap-line');
  const stops = line ? line.querySelectorAll('.ap-stop') : null;
  if (!line || !stops || stops.length < 2) return;
  const lr = line.getBoundingClientRect();
  if (!(lr.width > 0)) return;
  const a = stops[fromStop].getBoundingClientRect();
  const b = stops[toStop].getBoundingClientRect();
  const x0 = Math.round((a.left + a.right) / 2 - lr.left);
  const x1 = Math.round((b.left + b.right) / 2 - lr.left);
  const chip = document.createElement('span');
  if (typeof chip.animate !== 'function') return;
  chip.className = 'ap-mover-fly';
  chip.setAttribute('aria-hidden', 'true');
  chip.textContent = taskId;
  line.appendChild(chip);
  try {
    const anim = chip.animate([
      { transform: 'translate(' + x0 + 'px, -18px) translateX(-50%)', opacity: 0 },
      { transform: 'translate(' + x0 + 'px, -18px) translateX(-50%)', opacity: 1, offset: 0.15 },
      { transform: 'translate(' + x1 + 'px, -18px) translateX(-50%)', opacity: 1, offset: 0.85 },
      { transform: 'translate(' + x1 + 'px, -18px) translateX(-50%)', opacity: 0 },
    ], { duration: TRIP_ONCE_MS, easing: 'cubic-bezier(0.45, 0, 0.15, 1)', fill: 'both' });
    const done = anim && anim.finished ? anim.finished.catch(() => {}) : Promise.resolve();
    done.finally(() => chip.remove());
  } catch { chip.remove(); }
}

export function mountAllProjects({ token, open }) {
  const seen = readSeen(local());       // what the person saw LAST time: it stays the measure for the whole visit
  const since = seen ? '?since=' + encodeURIComponent(new Date(seen.at).toISOString()) : '';
  const openPlans = new Set();
  const wasRunning = new Set();
  const seenSigns = new Map();          // line.key → last signKey breathed in this mount
  let prevPos = null;                   // line.key → pos from previous reading in this mount
  let prevWorkers = null;               // line.key → { id, state, open } from previous reading in this mount
  let model = null; let error = ''; let first = true; let all = false; let readAt = 0; let reading = null; let stopped = false; let drawn = false; let asked = false; let play = 0;
  const alive = () => !stopped && isCurrentMount(token);
  const root = () => document.querySelector('#view-root .ap-page');

  function syncOpenPlans(m) {
    for (const p of m.plans) {
      if (!p.over) wasRunning.add(p.key);
      else if (wasRunning.has(p.key)) { openPlans.add(p.key); wasRunning.delete(p.key); }
    }
  }

  function paint() {
    if (!alive()) return;
    const html = allProjectsHtml(model, { all, error, open: openPlans });
    if (drawn) patchMain(html, token); else { setMain(html, token); drawn = true; }
    bind();
  }

  function afterReading(m) {
    const nextPos = new Map();
    const nextWorkers = new Map();
    const flights = [];
    const movedNow = [];
    for (const p of m.plans) {
      for (const l of p.lines) {
        nextPos.set(l.key, l.pos);
        if (prevPos && prevPos.has(l.key) && prevPos.get(l.key) !== l.pos) movedNow.push(l);
        if (l.live && l.signKey) {
          if (seenSigns.get(l.key) !== l.signKey) {
            seenSigns.set(l.key, l.signKey);
            const el = document.getElementById(idOf(l.key));
            if (el) breathe(el.querySelector('.ap-tok.is-live'));
          }
        } else {
          seenSigns.delete(l.key);
        }
        if (l.worker) {
          nextWorkers.set(l.key, { id: l.worker.id, state: l.worker.state, open: l.worker.open });
          if (prevWorkers) {
            const prev = prevWorkers.get(l.key);
            const isOrder = l.worker.open && (!prev || prev.id !== l.worker.id);
            const isResult = l.worker.state === 'finished' && (!prev || prev.id !== l.worker.id || prev.state !== 'finished');
            if (isOrder || isResult) {
              const evTime = isResult ? (l.worker.endedAt || l.worker.at) : (l.worker.started || l.worker.at);
              const tMs = Date.parse(evTime || '');
              if (Number.isFinite(tMs) && m.now - tMs <= EVENT_WINDOW_MS && tMs - m.now <= 60 * 1000) {
                const evKey = l.worker.id + '|' + l.worker.state + '|' + evTime;
                if (recordPlayed(evKey)) { const at = l.pos === 2 ? 2 : 1; flights.push({ key: l.key, id: l.id, from: isOrder ? 0 : at, to: isOrder ? at : 0 }); }
              }
            }
          }
        }
      }
    }
    for (const l of movedNow) {
      const el = document.getElementById(idOf(l.key));
      if (el) showMoveChip(el, l.id);
    }
    for (const f of flights.slice(0, FLOW_MOST)) {
      const el = document.getElementById(idOf(f.key));
      if (el) flyWorkerChip(el, f.id, f.from, f.to);
    }
    prevPos = nextPos;
    prevWorkers = nextWorkers;
  }

  async function read() {
    let d = null;
    try { const r = await fetch('/api/all-projects' + since, { headers: { Accept: 'application/json' } }); d = await r.json(); if (!r.ok || !d || d.ok !== true) throw new Error((d && d.error) || ''); } catch (e) { d = null; error = (e && e.message) || 'The Curator did not answer.'; }
    await readPutAway();   // what was put off with Not now is calm here too
    readAt = Date.now();
    if (!alive()) return;
    if (d) { model = pageModel(d, seen, { putOff: putOffUntil }); syncOpenPlans(model); lastRead = d; error = ''; }
    paint();
    if (d && !isHidden()) keepSeen(local(), model);
    if (d) afterReading(model);
    if (d && first) { first = false; await glide(); }
    if (d) askGitHub().catch(() => {});
  }
  function look(force = false) {
    if (!alive() || (isHidden() && !force)) return null;
    if (reading) return force ? reading.then(() => look(true)) : reading;
    if (!force && Date.now() - readAt < FRESH_MS) return null;
    reading = read().catch((err) => reportAsyncMountFailure(token, err)).finally(() => { reading = null; });
    return reading;
  }

  // Was a pull request merged? Asked once per opening and per coming back, by the project page's own route, one after the other.
  async function askGitHub() {
    if (asked || !model) return;
    asked = true;
    let changed = false;
    for (const p of model.ask) {
      if (!alive() || isHidden()) return;
      try { const j = await (await fetch(pullCheckPath(p.domain, p.project), { method: 'POST', headers: { Accept: 'application/json' } })).json(); changed = changed || (!!j && j.ok === true && j.changed === true); } catch { /* the page stays as it is */ }
    }
    if (changed) { tellChanged(); look(true); }
  }

  async function glide() {
    const list = model ? model.moved.slice(0, MOST) : [];
    const page = root();
    if (!list.length || !page || reducedMotion() || isHidden()) return;
    const mine = ++play;
    const steps = list.map((x) => ({ el: document.getElementById(idOf(x.key)), from: x.from, id: x.key.split('/').pop() })).filter((x) => x.el);
    const at = (el, n) => { for (let i = 0; i < 4; i++) el.classList.toggle('is-at-' + i, i === n); };
    const to = steps.map(({ el }) => Number((/\bis-at-(\d)/.exec(el.className) || [])[1]) || 0);
    steps.forEach(({ el, from }) => { el.classList.add('is-set'); at(el, from); });
    void page.offsetWidth;
    steps.forEach(({ el }) => el.classList.remove('is-set'));
    await wait(STEP_MS);
    for (let i = 0; i < steps.length; i++) {
      // Stopped half way: everything stands where it belongs at once.
      if (mine !== play || !alive() || isHidden()) { steps.slice(i).forEach(({ el }, k) => at(el, to[i + k])); return; }
      const { el, id } = steps[i];
      showMoveChip(el, id);
      at(el, to[i]); el.classList.remove('is-fresh'); void el.offsetWidth; el.classList.add('is-fresh');
      await wait(STEP_MS);
    }
  }

  async function openTask(d, p, id, back) {
    let a = null;
    try { const r = await fetch(tasksPath(d, p), { headers: { Accept: 'application/json' } }); a = readTasksAnswer(r.status, await r.json()); } catch { a = null; }
    if (!alive()) return;
    const parts = a && a.kind === 'on' ? taskDrawerParts(tasksModel(a.data, { domain: d, project: p }), id, { resp: a.data, md: renderMarkdown }) : null;
    if (!parts) { open(d, p, { task: id }); return; }
    // The presses that change something or need the project's own page lead there; reading and the pull request stay here.
    const end = parts.footer.end.map((b) => (b.attrs && b.attrs['data-href'] ? b : { ...b, attrs: { ...b.attrs } }));
    openReader(drawerContent({ ...parts, brain: 'agents', kicker: 'Agents’ brain · ' + p + ' · task', footer: { end: end.concat([{ kind: 'secondary', label: 'Open the project', attrs: { 'data-ap-act': 'project', 'data-domain': d, 'data-project': p } }]) }, returnFocusTo: back }), token);
    const at = document.getElementById('reader-root');
    if (at) at.querySelectorAll('[data-prj-act], [data-ap-act]').forEach((b) => b.addEventListener('click', () => {
      const act = b.getAttribute('data-prj-act') || b.getAttribute('data-ap-act');
      if (act === 'project') open(d, p);
      else if (act === 'task-open-pr') openTaskPr(b.getAttribute('data-href') || '', { domain: d, project: p, task: b.getAttribute('data-task') || id }, () => look(true));
      else if (act === 'task-copy-reply') { const n = tasksModel(a.data, { domain: d, project: p }).needs.find((x) => x.id === id && x.fix && x.fix.copy); if (n) copyPress(b, n.fix.copy); } else open(d, p, { needs: true, task: id });
    }));
  }

  /** Which project? Setup's Orchestrate belongs to one, so it is chosen here first. */
  async function choose(back) {
    if (!model) await look(true);
    if (!alive() || !model) return;
    openReader(drawerContent({ brain: 'agents', kicker: 'Agents’ brain', title: 'Orchestrate a project', body: orchestrateBody(model), returnFocusTo: back }), token);
  }

  function press(b) {
    const act = b.getAttribute('data-ap-act'); const d = b.getAttribute('data-domain'); const p = b.getAttribute('data-project'); const id = b.getAttribute('data-ap-task');
    if (act === 'project') open(d, p, id ? { needs: true, task: id } : undefined);
    else if (act === 'task') openTask(d, p, id, b.id).catch((err) => reportAsyncMountFailure(token, err));
    else if (act === 'pr') openTaskPr(b.getAttribute('data-href') || '', d && p && id ? { domain: d, project: p, task: id } : null, () => look(true));
    else if (act === 'replay') glide().catch(() => {});
    else if (act === 'orchestrate') choose(b.id).catch((err) => reportAsyncMountFailure(token, err));
    else if (act === 'again') look(true);
    else if (act === 'team') { const t = model && model.plans.find((x) => x.team); if (t) open(t.domain, t.project); }
    else if (act === 'all') { all = !all; paint(); }
    else if (act === 'fold') {
      const key = b.getAttribute('data-ap-plan');
      if (key) { if (openPlans.has(key)) openPlans.delete(key); else openPlans.add(key); paint(); }
    } else if (act === 'find') {
      const line = document.getElementById(idOf(b.getAttribute('data-ap-find')));
      const to = line && (line.querySelector('.is-need [data-ap-act], .is-need button') || line.querySelector('.kit-link'));
      const plan = !line && model.plans.find((x) => x.all.some((l) => l.key === b.getAttribute('data-ap-find')));
      if (to) { line.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); to.focus({ preventScroll: true }); } else if (plan) open(plan.domain, plan.project, { needs: true });
    }
  }

  // Pointing at an agent, or going to it with the keyboard: its work stays bright.
  function light(who) {
    const page = root();
    if (page) page.querySelectorAll('[data-ap-agents]').forEach((el) => el.classList.toggle('is-dim', !!who && !el.getAttribute('data-ap-agents').split('|').includes(who)));
  }
  const lifeOf = (e) => { const x = e.target && e.target.closest ? e.target.closest('[data-ap-life]') : null; return x ? x.getAttribute('data-ap-life') : ''; };

  function bind() {
    const page = root();
    if (!page || page.__apBound) return;
    page.__apBound = true;
    page.addEventListener('click', (e) => { const b = e.target.closest('[data-ap-act]'); if (b && page.contains(b)) press(b); });
    page.addEventListener('mouseover', (e) => light(lifeOf(e)));
    page.addEventListener('mouseleave', () => light(''));
    page.addEventListener('focusin', (e) => light(e.target.matches(':focus-visible') ? lifeOf(e) : ''));
  }

  if (lastRead) { model = pageModel(lastRead, seen, { putOff: putOffUntil }); syncOpenPlans(model); }
  paint();
  look(true);
  // An agent asked, saved or changed a task on this computer: read at once (shared/live-marks.js, as on Home and a project).
  const unfollow = followLive((c) => (c.asks || c.writes ? look(true) : null));
  return {
    look,
    /** The window came back: GitHub may be asked again, once. */
    back() { asked = false; return look(Date.now() - readAt > 2000); },
    stop() { stopped = true; play++; unfollow(); },
  };
}
