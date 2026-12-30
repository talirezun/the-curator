// views/home/pictures/pictures.js — v4.24.0: the two pictures of PRO'S HOME for its page (views/home/work/page.js):
// "Who is working where" above the week of saves, "How your knowledge moves" below it.
//
// They read NOTHING of their own: all of it is Home's reading (views/home.js homeCache), which Default makes too. No
// timer: a real event in that reading (a task handed over, a backup that just ran) plays once, and a backup that goes is
// followed as on the Backup page (live.js).

import { aliveSentence } from '../model.js';
import { homeBackupState } from '../backup-state.js';
import { lastSyncOutcome } from '../../../shared/sync-run.js';
import { whoModel, whereSentence, backupLinkModel, presenceEvents, motionPlan } from './who-model.js';
import { whoHtml, whoWait } from './who.js';
import { plansHtml as renderPlansHtml } from './plans.js';
import { homeMap, mapEvents, RUN_EDGE } from './map-model.js';
import { mapHtml } from './map.js';
import { bindMap } from './map-wire.js';
import { placeRun, arrive, breathe } from './live.js';
import { createNews } from '../../../shared/live-flow.js';
import { wireWho, whoFacts, planWho, playWho, followRun } from './who-flow.js';

/** What the map says it knows: with one of these never read, a "Not set up" could be wrong, so it is not drawn. */
const MAP_READS = ['you', 'team', 'agents', 'backup', 'presence'];

/** home = views/home.js's reading (null while it is made); o.harnessItems = Setup's agents when read; o.live = live.js liveView(). → { who, map }: markup, and `said`: who works, in one sentence. PURE. */
export function picturesHtml(home, o = {}) {
  if (!home) return { who: whoWait(), map: '', said: '' };
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const looked = typeof o.looked === 'string' ? o.looked : '';
  const thisName = home.computers && home.computers.thisComputer ? home.computers.thisComputer.name : '';
  const known = Array.isArray(home.known) ? home.known : [];
  const m = whoModel(home.presence, { now, looked });
  const link = backupLinkModel(home.sync, now);
  const missing = Array.isArray(home.missing) && home.missing.includes('backup');
  const outcome = o.outcome !== undefined ? o.outcome : lastSyncOutcome();
  const backup = m
    ? homeBackupState({ sync: home.sync, missing, who: m, cloud: home.presence && home.presence.cloud, live: o.live, outcome, putAway: o.putAway, now })
    : null;
  const plansHtml = m && m.crew && m.crew.plans ? renderPlansHtml(m.crew.plans) : '';
  return {
    said: m ? (aliveSentence(m) || whereSentence(m)) + '.' : '',
    who: whoHtml(m, { link, backup, live: o.live, backUp: o.backUp !== false, plansHtml }),
    map: MAP_READS.every((part) => known.includes(part)) ? mapHtml(homeMap(home, { harnessItems: o.harnessItems, thisName, live: o.live })) : '',
  };
}

const whoMap = (root) => root && root.querySelector('.hm-presence .hm-pc-map:not(.hm-pc-wait)');

/** After every paint: lay the flow lines from the real boxes, re-apply pointing, and follow any live backup run. */
export function wirePictures(root, live, home) {
  const wm = whoMap(root);
  const m = home ? whoModel(home.presence) : null;
  const disconnected = !!(home && home.sync && home.sync.configured === false);
  try { wireWho(wm, m, { backup: !disconnected && !!(m && (m.backupConnected || backupLinkModel(home.sync))) }); } catch { /* the picture stands without its wires */ }
  try { followRun(wm, live && live.run); } catch { /* the picture stands without its runner */ }
  try { bindMap(root); } catch { /* the map stands without its wires */ }
  const map = root.querySelector('.hm-map');
  placeRun(map, map && map.querySelector('.hm-map-wire[data-edge="' + RUN_EDGE + '"]'), live && live.run);
  if (root.__hmPictureKeys) return;
  root.__hmPictureKeys = true;
  root.addEventListener('keydown', (e) => {
    const el = e.target;
    if (e.key === 'Escape') {
      const card = root.querySelector('.hwb-card');
      if (card && (card.contains(el) || (typeof card.matches === 'function' && card.matches(':hover')))) {
        card.classList.add('is-tip-off');
      }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute('role') === 'link' && el.closest('.hm-presence, .hm-map-sec')) { e.preventDefault(); el.click(); }
  });
  root.addEventListener('focusout', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.hwb-card') : null;
    if (card && card.classList.contains('is-tip-off') && (!e.relatedTarget || !card.contains(e.relatedTarget))) {
      if (!(typeof card.matches === 'function' && card.matches(':hover'))) card.classList.remove('is-tip-off');
    }
  });
  root.addEventListener('pointerout', (e) => {
    const card = e.target && e.target.closest ? e.target.closest('.hwb-card') : null;
    if (card && card.classList.contains('is-tip-off') && (!e.relatedTarget || !card.contains(e.relatedTarget))) {
      const hasFocus = typeof document !== 'undefined' && document.activeElement && card.contains(document.activeElement);
      if (!hasFocus) card.classList.remove('is-tip-off');
    }
  });
}

const AGAIN_MS = 55 * 1000;
const SEEN_STORAGE_KEY = 'curator:moves-played';
const SEEN_MAX = 100;
function loadSeen() {
  const out = new Set();
  if (typeof sessionStorage === 'undefined' || !sessionStorage) return out;
  try {
    const raw = sessionStorage.getItem(SEEN_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) {
      for (const k of list.slice(-SEEN_MAX)) if (typeof k === 'string') out.add(k);
    }
  } catch { /* storage unavailable or corrupt */ }
  return out;
}
function saveSeen() {
  while (seen.size > SEEN_MAX) seen.delete(seen.values().next().value);
  if (typeof sessionStorage === 'undefined' || !sessionStorage) return;
  try {
    sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...seen].slice(-SEEN_MAX)));
  } catch { /* quota or storage unavailable */ }
}
const seen = loadSeen();   // survives reload within the tab so the 2-minute window does not replay
const news = createNews();
let using = null;         // who was in use at the last reading
const breathed = new Map();   // agent → { used, at } when its sign last breathed: at each new question of it, else once a minute

/** Reset per-visit state when Pro's Home leaves so the next visit learns silently first. */
export function resetPictures() {
  news.reset();
  using = null;
}

/** A new reading of who is at work. `live` = live.js watchLive(). */
export function playPictures(root, home, live) {
  if (!home || !home.presence) return;
  let added = false;
  for (const ev of mapEvents(presenceEvents(home.presence))) if (!seen.has(ev.key)) { seen.add(ev.key); added = true; if (live && typeof live.backedUp === 'function') live.backedUp(ev.at); }
  const now = new Set();
  root.querySelectorAll('.hm-presence .hm-pc-agent.is-live').forEach((el) => {
    const id = el.getAttribute('data-presence');
    now.add(id);
    if (using && !using.has(id)) arrive(el.querySelector('.hm-pc-state'));
    const used = ((home.presence.here || []).find((h) => h.id === id) || {}).lastUsedAt || '';
    const was = breathed.get(id);
    if (was && was.used === used && Date.now() - was.at < AGAIN_MS) return;
    breathed.set(id, { used, at: Date.now() });
    breathe(el.querySelector('.hm-pc-mono'));
  });
  using = now;
  const m = whoModel(home.presence);
  const fresh = news.see('home', whoFacts(home));
  const events = motionPlan(m, { seen });
  for (const step of events) { seen.add(step.key); added = true; }
  if (added) saveSeen();
  const disconnected = !!(home && home.sync && home.sync.configured === false);
  const backup = !disconnected && !!(m && (m.backupConnected || backupLinkModel(home.sync)));
  const stories = planWho(fresh, events, m, { backup });
  if (stories.length) playWho(whoMap(root), stories);
}
