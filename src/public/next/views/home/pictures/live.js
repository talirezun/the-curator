// views/home/pictures/live.js — v4.24.0: WHAT MOVES IN PRO'S PICTURES (owner: ONE MOTION, the Backup page's). A backup
// that goes, and what came or went by itself, shown with the Backup page's own parts and timing: its steps
// (views/sync/live.js), one after the other (shared/live-steps.js pace), the runner on its route (live-steps.css).
//
// The steps are shared/sync-run.js's (read only while a run goes and a page listens, as on Backup). That something
// happened at all is shared/live-marks.js's look every 5 s: a backup is taken up here, an agent or a task is told to
// the page, which makes the readings it has anyway. Without news nothing moves and nothing is read.

import { onSyncSteps, syncSteps, currentSyncRun, onSyncRunChange, adoptServerSyncJob } from '../../../shared/sync-run.js';
import { onSyncStatus, readSyncStatus } from '../../../shared/sync-status.js';
import { followLive } from '../../../shared/live-marks.js';
import { pace, route, TRIP_MS } from '../../../shared/live-steps.js';
import { TRIP_ONCE_MS } from '../../../shared/live-flow.js';
import { reducedMotion } from '../../../shared/row-motion.js';
import { fmtCount } from '../../../shared/format.js';
import { viewSteps, runLine, TRIPS } from '../../sync/live.js';

/** One journey (live-steps' 0.8 s), then the runner leaves the page. */
const ONCE_MS = 900;
const NEWS_MS = 2 * 60 * 1000;
/** A step that travels is said as long as its sign is on its way (who-flow.js followRun): the words never run ahead of it. */
const waitForSign = (ms) => new Promise((r) => { setTimeout(r, ms === TRIP_MS && !document.hidden && !reducedMotion() ? TRIP_ONCE_MS + 50 : ms); });
const isNews = (iso, now) => { const t = Date.parse(iso || ''); return Number.isFinite(t) && now - t < NEWS_MS; };

/**
 * What the pictures show of a run: `frame` = the paced steps on screen (null: no run), `phone` = the phone's copy's
 * job, `once` = a journey that was made. → null when nothing goes, else { words, busy, run: route()'s, phone }. PURE.
 */
export function liveView({ frame = null, auto = false, phone = null, once = null, now = Date.now() } = {}) {
  const goes = phone && phone.state === 'doing';
  const sends = goes && (phone.steps || []).some((s) => s && s.id === 'phone-send' && s.state === 'doing');
  if (!frame && !goes && !once) return null;
  const s = (frame || []).find((x) => x.state === 'doing') || null;
  const trip = s && TRIPS.includes(s.id);
  const back = trip && s.id === 'in';
  const words = frame ? runLine(frame, { auto, now }).words : '';
  const stepRaw = frame ? runLine(frame, { auto: false, now }).words : '';
  const step = frame && stepRaw && stepRaw !== 'Backing up…' && stepRaw !== 'Automatic backup…' ? stepRaw : '';
  return {
    going: !!frame, auto: !!auto, words, step, busy: !!(frame && !trip), phone: !!goes,
    run: trip ? { icon: s.id === 'ask' ? 'ask' : 'page', label: Number.isFinite(s.n) ? fmtCount(s.n) : '', how: s.quick ? (back ? 'back' : 'there') : back ? 'coming' : 'going' }
      : frame ? null : sends ? { icon: 'phone', how: 'going' } : once,
  };
}

/** The runs and the news while the pictures are on screen. `repaint()` is called when what liveView() says may differ;
 *  `happened({ asks, writes })` when an agent asked or something was written here (its promise: the page has read it);
 *  `begun`: when the page began to read what it shows (live-marks.js follow). */
export function watchLive(repaint, happened = null, begun = undefined) {
  let frame = null; let pacer = null; let once = null; let heard = null; let auto = false; let seenRun = 0;
  let off = false;
  let last = 'null';
  /** Only what is new to see is drawn: a look that found the same moves nothing. */
  const paint = () => { if (off) return; const now = JSON.stringify(view()); if (now === last) return; last = now; repaint(); };
  const onSteps = () => {
    const s = syncSteps();
    if (currentSyncRun()) {
      auto = auto || s.auto;
      const steps = viewSteps(s.ended ? s.ended.steps : s.steps);
      if (steps.some((x) => x.state !== 'waiting')) {
        if (!pacer) {
          const mine = pace({ trips: TRIPS, wait: waitForSign, show: (f) => { if (pacer === mine) { frame = f; paint(); } } });
          pacer = mine; seenRun = Date.now();
        }
        pacer.push(steps);
      }
    }
    paint();
  };
  const onRun = () => {
    if (currentSyncRun()) { if (!pacer) { auto = false; frame = viewSteps([]); paint(); } return; }
    const mine = pacer;
    // The last step is shown before the end is.
    (mine ? mine.done() : Promise.resolve()).then(() => { if (pacer === mine && !currentSyncRun()) { pacer = null; frame = null; seenRun = Date.now(); paint(); } });
  };
  const journey = (icon, how, at) => {
    const x = once = { icon, how, n: Date.parse(at) || 1 };
    paint();
    setTimeout(() => { if (once === x) { once = null; paint(); } }, ONCE_MS);
  };
  /** The minute's status reading: a backup somebody else started, the last automatic one, a handoff that came or went. */
  const onStatus = (r) => {
    const d = r && r.ok && r.data ? r.data : null;
    if (!d) return;
    const was = heard; const now = Date.now();
    heard = { auto: (d.auto && d.auto.lastAt) || null, handoff: (d.lastHandoff && d.lastHandoff.at) || null };
    if (d.job && !currentSyncRun()) { adoptServerSyncJob({ running: d.job }); return; }
    if (!was || currentSyncRun() || frame) return;
    if (heard.handoff !== was.handoff && isNews(heard.handoff, now)) journey('handoff', d.lastHandoff.direction === 'out' ? 'there' : 'back', heard.handoff);
    else if (heard.auto !== was.auto && d.auto.lastOutcome === 'sent' && isNews(heard.auto, now) && Date.parse(heard.auto) > seenRun) journey('page', 'there', heard.auto);
  };
  const view = () => liveView({ frame, auto, phone: currentSyncRun() ? null : syncSteps().phone, once });
  /** A backup begins: followed from its first steps. One that came and went between two looks makes its one journey; what it left is read once. */
  const onMark = async (c) => {
    if (off) return;
    const jobs = [];
    if (c.job) { if (c.running) { if (!currentSyncRun()) adoptServerSyncJob({ running: c.running }); } else if (!currentSyncRun()) { if (!frame && isNews(c.sentAt, Date.now()) && Date.parse(c.sentAt) > seenRun) { seenRun = Date.now(); journey('page', 'there', c.sentAt); } jobs.push(readSyncStatus({ origin: 'live' })); } }
    if ((c.asks || c.writes) && happened) jobs.push(happened(c));
    const waited = await Promise.all(jobs);
    return Math.max(0, ...waited.filter((x) => typeof x === 'number'));   // ms somebody waited before reading
  };
  const offs = [onSyncSteps(onSteps), onSyncRunChange(onRun), onSyncStatus(onStatus), followLive(onMark, begun)];
  if (currentSyncRun()) onSteps();
  return {
    view,
    /** A backup that ran (presence's event), unless it was seen running. */
    backedUp: (at) => { if (!frame && !(Date.parse(at) <= seenRun + 5000)) journey('page', 'there', at); },
    stop() { off = true; if (pacer) pacer.stop(); for (const f of offs) if (typeof f === 'function') f(); },
  };
}

/** Put the runner on a wire of a map (its own box over the wire, so its movement goes on through a repaint). `run` null: none. */
export function placeRun(map, wire, run) {
  const host = map && map.querySelector(':scope > .hm-run-host');
  if (!host) return;
  const m = run && wire ? /^M(\S+) (\S+)(?: H(\S+)| V(\S+))$/.exec(wire.getAttribute('d')) : null;
  if (!m) { if (host.firstElementChild) host.replaceChildren(); host.__run = ''; return; }
  const [x, y, x2, y2] = m.slice(1).map((v) => (v === undefined ? null : Number(v)));
  const dir = x2 !== null ? 'h' : 'v';
  const key = JSON.stringify([dir, run]);
  if (host.__run !== key) { host.innerHTML = route({ id: 'hm-run', dir, run }); host.__run = key; }
  Object.assign(host.style, dir === 'h' ? { left: Math.min(x, x2) + 'px', top: y - 13 + 'px', width: Math.abs(x2 - x) + 'px', height: '26px' }
    : { left: x - 13 + 'px', top: Math.min(y, y2) + 'px', width: '26px', height: Math.abs(y2 - y) + 'px' });
}

const token = (name, back) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || back; };
const ms = (v) => (/ms$/.test(v) ? parseFloat(v) : parseFloat(v) * 1000) || 0;
/** Something new comes in as a finished layer does on Backup: once, softly; with reduced motion it is simply there. */
export function arrive(el, { slide = true } = {}) {
  const d = ms(token('--dur-slower', '400ms'));
  if (!el || !d || typeof el.animate !== 'function' || document.hidden) return;
  el.animate([{ opacity: 0, ...(slide ? { transform: 'translateX(-14px)' } : {}) }, { opacity: 1, ...(slide ? { transform: 'none' } : {}) }], { duration: d, easing: token('--ease-out', 'ease-out') });
}
/**
 * The sign of an agent in use breathes (live-steps' kl-breathe: 1.5 s, its curve), four breaths when it
 * asked again, else once a minute (pictures.js). Not without end: a page where nothing changes draws nothing (tokens/motion.css).
 */
export const BREATHS = 4;
export function breathe(el) {
  if (!el || !ms(token('--dur-slower', '400ms')) || typeof el.animate !== 'function' || document.hidden) return;
  el.animate([{ opacity: 0.55 }, { opacity: 0.15 }, { opacity: 0.55 }], { pseudoElement: '::after', duration: 1500, iterations: BREATHS, easing: token('--ease-in-out', 'ease-in-out') });
}
