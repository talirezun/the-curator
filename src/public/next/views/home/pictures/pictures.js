// views/home/pictures/pictures.js — v4.24.0: the two pictures of PRO'S HOME for its page (views/home/work/page.js):
// "Who is working where" above the week of saves, "How your knowledge moves" below it.
//
// They read NOTHING of their own: all of it is Home's reading (views/home.js homeCache), which Default makes too. No
// timer: a real event in that reading (a task handed over, a backup that just ran) plays once.

import { aliveSentence } from '../model.js';
import { whoModel, whereSentence, backupLinkModel, presenceEvents, motionPlan } from './who-model.js';
import { whoHtml, whoWait } from './who.js';
import { homeMap, mapEvents } from './map-model.js';
import { mapHtml } from './map.js';
import { bindMap, playMapEvent } from './map-wire.js';
import { drawWires, playMotion, motionBusy, prefersReducedMotion } from './motion.js';

export { motionBusy };

/** What the map says it knows: with one of these never read, a "Not set up" could be wrong, so it is not drawn. */
const MAP_READS = ['you', 'team', 'agents', 'backup', 'presence'];

/** home = views/home.js's reading (null while it is made); o.harnessItems = Setup's agents when read. → { who, map }: markup, and `said`: who works, in one sentence. PURE. */
export function picturesHtml(home, o = {}) {
  if (!home) return { who: whoWait(), map: '', said: '' };
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const thisName = home.computers && home.computers.thisComputer ? home.computers.thisComputer.name : '';
  const known = Array.isArray(home.known) ? home.known : [];
  const m = whoModel(home.presence, { now });
  return {
    said: m ? (aliveSentence(m) || whereSentence(m)) + '.' : '',
    who: whoHtml(m, { link: backupLinkModel(home.sync, now) }),
    map: MAP_READS.every((part) => known.includes(part)) ? mapHtml(homeMap(home, { harnessItems: o.harnessItems, thisName })) : '',
  };
}

const whoMap = (root) => root.querySelector('.hm-presence .hm-pc-map:not(.hm-pc-wait)');

/** After every paint: a repaint clears the wires, so they are laid again from the real boxes. */
export function wirePictures(root) {
  try { drawWires(whoMap(root)); } catch { /* the picture stands without its wires */ }
  try { bindMap(root); } catch { /* the map stands without its wires */ }
  if (root.__hmPictureKeys) return;
  root.__hmPictureKeys = true;
  root.addEventListener('keydown', (e) => {
    const el = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute('role') === 'link' && el.closest('.hm-presence, .hm-map-sec')) { e.preventDefault(); el.click(); }
  });
}

const seen = new Set();   // each event plays once while the app is open
/** What just happened, drawn once. `done` runs when the last token has landed (a repaint waits for it: motionBusy). */
export function playPictures(root, home, done) {
  if (!home || !home.presence) return;
  const reduced = prefersReducedMotion();
  for (const ev of mapEvents(presenceEvents(home.presence))) {
    if (!seen.has(ev.key)) { seen.add(ev.key); playMapEvent(root, ev.edge, reduced); }
  }
  const plan = motionPlan(whoModel(home.presence), { seen, reduced });
  for (const step of plan) seen.add(step.key);
  if (plan.length) playMotion(whoMap(root), plan).catch(() => {}).finally(done);
}
