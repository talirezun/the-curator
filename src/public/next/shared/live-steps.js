/**
 * shared/live-steps.js — WORK THE PERSON WATCHES, AS ONE PICTURE (v4.22.0, owner 2026-12-22: "the tests could be more
 * animating, meaning that we can see what is going on").
 *
 * Places (this computer, your Cloudflare, GitHub, an app), routes between them, and what is built in a place, layer by
 * layer. The caller says each part's state from REAL steps; this file never invents one:
 *   · a route moves only while its own step runs (`run`), a layer breathes only while it is being made;
 *   · at rest there is no runner in the page at all, so nothing is drawn;
 *   · pace() shows steps that finished between two readings one after the other, never ahead of what was reported.
 * Every part is a string (the kit's rule); the page patches it in place (shared/morph.js), so a node keeps its movement
 * across a paint. Movement is transform and opacity only, and every loop ends in var(--loop) (tokens/motion.css).
 *
 * The picture is hidden from screen readers. They get the one line (polite; a failure is an alert) and the list of the steps.
 */
import { icon } from './icons.js';
import { markerShape } from './status.js';

/** waiting · doing · done · failed: the only states of a step. */
export const STATES = Object.freeze(['waiting', 'doing', 'done', 'failed']);
// A mark is a step's state, or a standing one: ask (◆ a person decides) · still (● there, nothing wrong) · unknown · off.
const KIND = Object.freeze({ doing: 'working', done: 'ready', failed: 'error', waiting: 'off', ask: 'needs-you', still: 'waiting', unknown: 'unknown', off: 'off' });
const WORDS = Object.freeze({ waiting: 'not yet', doing: 'now', done: 'done', failed: 'failed' });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cls = (...c) => c.filter(Boolean).join(' ');

/**
 * A place. o: { icon, name, sub?, mark? (a KIND), at? (its grid place), state? ('dim'|'on'|'bad'|'busy'), tag?, sub2?, html? }
 * busy = breathes while work goes on inside it. tag = a small line under the name; sub2 = one more under sub; html = the page's own (trusted) control.
 */
export function place(o) {
  return '<div class="' + cls('kl-place', o.at && 'kl-' + o.at, o.state && 'is-' + o.state) + '">' + icon(o.icon, { size: 26 }) + '<b>' + esc(o.name) + '</b>' + (o.tag ? '<small>' + esc(o.tag) + '</small>' : '') +
    (o.sub ? subLine(o) : '') + (o.sub2 ? '<small>' + esc(o.sub2) + '</small>' : '') + (o.html || '') + '</div>';
}
const subLine = (o) => '<small>' + (o.mark ? markerShape(KIND[o.mark], 12) : '') + esc(o.sub) + '</small>';

/** A place that is also a choice: a radio, so the keyboard and a screen reader know it as one. o: place() + { id, group, on, attrs } */
export function placeChoice(o) {
  return '<label class="' + cls('kl-place kl-app', o.on && 'is-pick') + '"><input type="radio" class="visually-hidden" id="' + esc(o.id) + '" name="' + esc(o.group) + '"' + (o.on ? ' checked' : '') +
    Object.keys(o.attrs || {}).map((k) => ' ' + k + '="' + esc(o.attrs[k]) + '"').join('') + '>' + icon(o.icon, { size: 26 }) + '<b>' + esc(o.name) + '</b>' + subLine(o) + '</label>';
}

/**
 * A route. o: { id, dir: 'h'|'v'|'hv' (down when narrow, across when wide), at?, state? ('dim'|'lit'|'wait'|'need'|'bad'),
 *   mark? (a KIND: a still mark in its middle), run?: { icon?, label?, how: 'going'|'coming'|'there'|'back', n? } }
 * going / coming = again and again while the step runs; there / back = once. `label`: a number the runner carries.
 * `n`: a new number is a new journey.
 */
export function route(o) {
  const r = o.run;
  return '<div class="' + cls('kl-r', 'is-' + o.dir, o.at && 'kl-' + o.at, o.state && 'is-' + o.state) + '">' +
    (o.mark ? '<i class="kl-stop">' + markerShape(KIND[o.mark], 20) + '</i>' : '') +
    (r ? '<div class="kl-run is-' + r.how + '" id="' + esc(o.id + '-' + r.how + '-' + (r.icon || 'label') + '-' + (r.n || 0)) + '"><span>' + (r.icon ? icon(r.icon, { size: 16 }) : '') + (r.label ? esc(r.label) : '') + '</span></div>' : '') + '</div>';
}

/** What is built in a place, from the bottom up. o: { icon, name, at?, state?, layers: [{ icon, name, state }] } */
export function stack(o) {
  return '<div class="' + cls('kl-cf', o.at && 'kl-' + o.at, o.state && 'is-' + o.state, o.open && 'is-open') + '"><div class="kl-cf-h">' + icon(o.icon, { size: 18 }) + '<span>' + esc(o.name) + '</span></div><div class="kl-stack">' +
    o.layers.map((l) => '<div class="kl-layer is-' + l.state + '"><div>' + icon(l.icon, { size: 15 }) + '<span>' + esc(l.name) + '</span>' +
      '<i>' + (l.state === 'done' || l.state === 'failed' ? markerShape(KIND[l.state], 14) : '') + '</i></div></div>').join('') + '</div></div>';
}

/** The parts of a share, n of `of` done, the next one being made. Said in words beside it, so it is not read out. */
export function share(o) {
  return '<i class="kl-share" aria-hidden="true">' + Array.from({ length: o.of }, (_, i) => '<s' + (i < o.n ? ' class="is-done"' : i === o.n && o.doing ? ' class="is-doing"' : '') + '></s>').join('') + '</i>';
}

/** The one line under the picture: what happens now, in words. o: { id, state (a KIND), words, more?, html? (trusted: buttons, and what need not be spoken) } */
export function line(o) {
  return '<div class="kl-line" id="' + esc(o.id) + '" tabindex="-1"><span class="' + cls('kit-mk', o.state === 'doing' && 'is-running') + '">' + markerShape(KIND[o.state], 16) + '</span>' +
    '<p class="kl-words" role="' + (o.state === 'failed' || o.state === 'ask' ? 'alert' : 'status') + '" data-never-pro><b>' + esc(o.words) + '</b>' + (o.more ? '<span>' + esc(o.more) + '</span>' : '') + '</p>' + (o.html ? '<div class="kl-under">' + o.html + '</div>' : '') + '</div>';
}

/** The whole. o: { label, stage (html), hub?, cls? (the page's own stage: its places hold text and controls, so it is read), id?, line: line()'s (or a list of them), steps?: [{ words, state }], attrs? } */
export function liveSteps(o) {
  return '<section class="kl-live"' + (o.id ? ' id="' + esc(o.id) + '"' : '') + ' aria-label="' + esc(o.label) + '"' + (o.attrs || '') + '><div class="' + (o.cls ? esc(o.cls) : o.hub ? 'kl-hub' : 'kl-stage') + '"' + (o.hub || o.cls ? '' : ' aria-hidden="true"') + '>' + o.stage + '</div>' + [].concat(o.line).map(line).join('') +
    (o.steps ? '<ol class="visually-hidden">' + o.steps.map((s) => '<li>' + esc(s.words) + ': ' + WORDS[s.state] + '</li>').join('') + '</ol>' : '') + '</section>';
}

/**
 * The pictures between what is shown and what is reported: one per step that finished meanwhile. Pure.
 * A step that asks (`tries`) and is done shows its answer coming back first (`answered`).
 * steps: [{ id, state, tries?, asking? }] in order.
 */
export function framesBetween(shown, now) {
  const cur = now.map((s, i) => ({ ...s, state: (shown[i] && shown[i].state) || 'waiting', tries: shown[i] && shown[i].tries, asking: shown[i] && shown[i].asking }));
  const out = [];
  const keep = () => out.push(cur.map((s) => ({ ...s })));
  let moved = false;   // the step before was just finished: this one starts in the same picture
  now.forEach((s, i) => {
    const was = cur[i];
    const set = (o) => { Object.assign(was, { answered: undefined }, o); };
    if (s.state === 'waiting' || (s.state === was.state && (s.tries || 0) === (was.tries || 0) && !!s.asking === !!was.asking)) { moved = false; return; }
    if (was.state === 'waiting') {
      set({ state: 'doing', tries: s.tries, asking: s.asking });
      if (moved) out.pop();
      keep();
    } else if (s.state === 'doing') { set({ tries: s.tries, asking: s.asking }); keep(); }
    moved = false;
    if (s.state === 'doing') return;
    if (s.state === 'done' && s.tries) { set({ asking: false, answered: true, tries: s.tries }); keep(); }
    set({ state: s.state, asking: false, tries: s.tries });
    keep();
    moved = s.state === 'done';
  });
  return out;
}

/** A quarter of a second per finished step; a question on its way and its answer take as long as their movement. */
export const GAP_MS = 260;
export const TRIP_MS = 850;

/**
 * Shows what push() is given, picture by picture. done(): when all of it was shown. `wait` for a test.
 * `start`: the steps already past when the page opened (they are not played again). `trips`: ids of steps that travel;
 * one that began and ended between two readings is shown for as long as its one journey.
 */
export function pace({ show, start = [], trips = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  let seen = start;
  let last = Promise.resolve();
  let off = false;
  return {
    push(steps) {
      last = last.then(async () => {
        for (const f of framesBetween(seen, steps)) {
          if (off) return;
          seen = f;
          show(f);
          await wait(f.some((s) => s.answered || s.asking || (s.state === 'doing' && trips.includes(s.id))) ? TRIP_MS : GAP_MS);
        }
      });
    },
    done: () => last,
    stop() { off = true; },
  };
}

/** The tones of a line: idle (dashed, nothing yet) · on · live (works now) · need · bad · done. */
export const LINE_TONES = Object.freeze(['idle', 'on', 'live', 'need', 'bad', 'done']);
/** The layer over a picture in which its lines and signs are drawn (live-flow.js). `attrs`: trusted. */
export function flowLayer(attrs = '') {
  return '<span class="kl-flow" data-morph-owned aria-hidden="true"' + attrs + '><svg class="kl-lines" focusable="false"></svg><span class="kl-signs"></span></span>';
}
