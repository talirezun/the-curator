// views/home/pictures/pictures.js — v4.24.0: the two pictures of PRO'S HOME for its page (views/home/work/page.js):
// "Who is working where" above the week of saves, "How your knowledge moves" below it.
//
// They read NOTHING of their own: all of it is Home's reading (views/home.js homeCache), which Default makes too. No
// timer: a real event in that reading (a task handed over, a backup that just ran) plays once, and a backup that goes is
// followed as on the Backup page (live.js).

import { aliveSentence } from '../model.js';
import { whoModel, whereSentence, backupLinkModel, presenceEvents, motionPlan } from './who-model.js';
import { whoHtml, whoWait } from './who.js';
import { homeMap, mapEvents, RUN_EDGE } from './map-model.js';
import { mapHtml } from './map.js';
import { bindMap } from './map-wire.js';
import { placeRun, arrive, breathe } from './live.js';
import { drawWires, playMotion, motionBusy, prefersReducedMotion } from './motion.js';

export { motionBusy };

/** What the map says it knows: with one of these never read, a "Not set up" could be wrong, so it is not drawn. */
const MAP_READS = ['you', 'team', 'agents', 'backup', 'presence'];

/** home = views/home.js's reading (null while it is made); o.harnessItems = Setup's agents when read; o.live = live.js liveView(). → { who, map }: markup, and `said`: who works, in one sentence. PURE. */
export function picturesHtml(home, o = {}) {
  if (!home) return { who: whoWait(), map: '', said: '' };
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const thisName = home.computers && home.computers.thisComputer ? home.computers.thisComputer.name : '';
  const known = Array.isArray(home.known) ? home.known : [];
  const m = whoModel(home.presence, { now });
  return {
    said: m ? (aliveSentence(m) || whereSentence(m)) + '.' : '',
    who: whoHtml(m, { link: backupLinkModel(home.sync, now), live: o.live, backUp: o.backUp !== false }),
    map: MAP_READS.every((part) => known.includes(part)) ? mapHtml(homeMap(home, { harnessItems: o.harnessItems, thisName, live: o.live })) : '',
  };
}

const whoMap = (root) => root.querySelector('.hm-presence .hm-pc-map:not(.hm-pc-wait)');

/** After every paint: a repaint clears the wires, so they are laid again from the real boxes; then what travels on one. */
export function wirePictures(root, live) {
  try { drawWires(whoMap(root)); } catch { /* the picture stands without its wires */ }
  try { bindMap(root); } catch { /* the map stands without its wires */ }
  const map = root.querySelector('.hm-map');
  placeRun(map, map && map.querySelector('.hm-map-wire[data-edge="' + RUN_EDGE + '"]'), live && live.run);
  if (root.__hmPictureKeys) return;
  root.__hmPictureKeys = true;
  root.addEventListener('keydown', (e) => {
    const el = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute('role') === 'link' && el.closest('.hm-presence, .hm-map-sec')) { e.preventDefault(); el.click(); }
  });
}

const AGAIN_MS = 55 * 1000;
const seen = new Set();   // each event plays once while the app is open
let using = null;         // who was in use at the last reading
const breathed = new Map();   // agent → { used, at } when its sign last breathed: at each new question of it, else once a minute
/** A new reading of who is at work. `live` = live.js watchLive(); `done` runs when the last token has landed (a repaint waits for it: motionBusy). */
export function playPictures(root, home, live, done) {
  if (!home || !home.presence) return;
  for (const ev of mapEvents(presenceEvents(home.presence))) if (!seen.has(ev.key)) { seen.add(ev.key); live.backedUp(ev.at); }
  const now = new Set();
  root.querySelectorAll('.hm-presence .hm-pc-agent.is-live').forEach((el) => {
    now.add(el.getAttribute('data-presence'));
    if (using && !using.has(el.getAttribute('data-presence'))) arrive(el.querySelector('.hm-pc-state'));
    const id = el.getAttribute('data-presence'); const used = ((home.presence.here || []).find((h) => h.id === id) || {}).lastUsedAt || ''; const was = breathed.get(id);
    if (was && was.used === used && Date.now() - was.at < AGAIN_MS) return;
    breathed.set(id, { used, at: Date.now() });
    breathe(el.querySelector('.hm-pc-mono'));
  });
  using = now;
  const plan = motionPlan(whoModel(home.presence), { seen, reduced: prefersReducedMotion() });
  for (const step of plan) seen.add(step.key);
  if (plan.length) playMotion(whoMap(root), plan).catch(() => {}).finally(done);
}
