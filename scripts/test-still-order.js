#!/usr/bin/env node
/**
 * test-still-order.js — OFFLINE. A drawn list keeps its order while a press may land on it.
 *
 * Drives shared/still-order.js with a fake document, clock and timers:
 *   §1 first take, same sig, held()
 *   §2 two changes within 250 ms after opening keep the first order; after 2 s newest is delivered once
 *   §3 hover holds with no timer pending; pointerleave releases only after HAND_MS
 *   §4 focus-visible holds with no timer pending; focusout releases (and after HAND_MS if hand moved)
 *   §5 pointermove elsewhere and pointerdown hold HAND_MS
 *   §6 newer callback replaces older; end() leaves no listener and no timer; begin() twice listens once
 *   §7 no document, throwing matches(':hover'), and gone area element
 */

import { JUST_CAME_MS, HAND_MS, createStillOrder } from '../src/public/next/shared/still-order.js';

let pass = 0;
let fail = 0;
const ok = (c, name, d) => {
  if (c) {
    pass++;
    console.log('  ✓ ' + name);
  } else {
    fail++;
    console.log('  ✗ ' + name + (d === undefined ? '' : ' :: ' + JSON.stringify(d)));
  }
};
const section = (title) => console.log('\n' + title);

function makeHarness(selector = '#list') {
  let t = 0;
  let seq = 0;
  const timers = new Map();
  const docListeners = [];
  const elListeners = [];

  const areaEl = {
    hovered: false,
    focused: false,
    throwHover: false,
    matches(sel) {
      if (sel === ':hover') {
        if (this.throwHover) throw new Error('bad selector');
        return this.hovered;
      }
      return false;
    },
    querySelector(sel) {
      if (sel === ':focus-visible') return this.focused ? {} : null;
      return null;
    },
    addEventListener(type, fn, opts) {
      elListeners.push({ type, fn, once: Boolean(opts && opts.once) });
    },
    removeEventListener(type, fn) {
      for (let i = elListeners.length - 1; i >= 0; i--) {
        if (elListeners[i].type === type && elListeners[i].fn === fn) {
          elListeners.splice(i, 1);
        }
      }
    },
    emit(type) {
      const matching = elListeners.filter((l) => l.type === type);
      for (const l of matching) {
        if (l.once) areaEl.removeEventListener(l.type, l.fn);
        l.fn();
      }
    },
  };

  let areaPresent = true;
  const doc = {
    addEventListener(type, fn, opts) {
      docListeners.push({ type, fn, opts });
    },
    removeEventListener(type, fn) {
      for (let i = docListeners.length - 1; i >= 0; i--) {
        if (docListeners[i].type === type && docListeners[i].fn === fn) {
          docListeners.splice(i, 1);
        }
      }
    },
    emit(type) {
      for (const l of [...docListeners]) {
        if (l.type === type) l.fn();
      }
    },
    querySelector(sel) {
      return areaPresent && sel === selector ? areaEl : null;
    },
  };

  const now = () => t;
  const later = (fn, ms) => {
    const id = ++seq;
    timers.set(id, { at: t + ms, fn });
    return id;
  };
  const cancel = (id) => {
    timers.delete(id);
  };
  const advance = (ms) => {
    const end = t + ms;
    for (;;) {
      const next = [...timers]
        .filter(([, entry]) => entry.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, entry] = next;
      t = entry.at;
      timers.delete(id);
      entry.fn();
    }
    t = end;
  };

  const still = createStillOrder({ area: selector, doc, now, later, cancel });
  return {
    still,
    doc,
    areaEl,
    timers,
    docListeners,
    elListeners,
    advance,
    setAreaPresent: (v) => { areaPresent = v; },
    now,
  };
}

section('§1 first take and same sig');
{
  const h = makeHarness();
  ok(JUST_CAME_MS === 2000 && HAND_MS === 800, 'exports JUST_CAME_MS = 2000 and HAND_MS = 800', [JUST_CAME_MS, HAND_MS]);
  h.still.begin();
  ok(h.still.held() === null, 'held() is null before first take', h.still.held());

  let cbCalls = 0;
  const v1 = ['a', 'b'];
  const r1 = h.still.take('a,b', v1, () => { cbCalls++; });
  ok(r1 === v1, 'first take returns value immediately', r1);
  ok(h.still.held() === v1, 'held() returns first value', h.still.held());
  ok(cbCalls === 0 && h.timers.size === 0, 'first take schedules no timer and does not call cb', [cbCalls, h.timers.size]);

  const v2 = ['b', 'a'];
  let droppedCb = 0;
  const rBlocked = h.still.take('b,a', v2, () => { droppedCb++; });
  ok(rBlocked === v1 && h.timers.size === 1, 'different sig within JUST_CAME_MS keeps held value', [rBlocked, h.timers.size]);

  const v1Updated = ['a*', 'b*'];
  const rSame = h.still.take('a,b', v1Updated);
  ok(rSame === v1Updated && h.still.held() === v1Updated, 'same sig holds and returns the new value', rSame);
  ok(h.timers.size === 0, 'same sig forgets the waiting callback and cancels its timer', h.timers.size);
  h.advance(JUST_CAME_MS + 100);
  ok(droppedCb === 0, 'forgotten callback is never called', droppedCb);
  h.still.end();
}

section('§2 two changes within 250 ms after opening');
{
  const h = makeHarness();
  h.still.begin();
  const first = ['row1', 'row2'];
  const second = ['row2', 'row1'];
  const third = ['row3', 'row1'];
  let firstCb = 0;
  let newestCb = 0;
  let delivered = null;

  ok(h.still.take('1,2', first) === first, 't=0: first order drawn');
  h.advance(100);
  ok(h.still.take('2,1', second, () => { firstCb++; }) === first, 't=100: first change keeps first order');
  h.advance(150);
  ok(
    h.still.take('3,1', third, () => {
      newestCb++;
      delivered = h.still.take('3,1', third);
    }) === first,
    't=250: second change still keeps first order'
  );

  h.advance(1749); // t = 1999
  ok(firstCb === 0 && newestCb === 0 && h.still.held() === first, 'just before 2 s: nothing delivered yet', [firstCb, newestCb]);

  h.advance(11); // t = 2010
  ok(firstCb === 0, 'older change callback never fires', firstCb);
  ok(newestCb === 1, 'after 2 s: newest callback fires once', newestCb);
  ok(delivered === third && h.still.held() === third, 'newest order is now held and delivered', delivered);
  ok(h.timers.size === 0, 'no timer left after delivery', h.timers.size);

  h.advance(5000);
  ok(newestCb === 1, 'callback is only called once', newestCb);
  h.still.end();
}

section('§3 hover holds with no timer; pointerleave releases only after HAND_MS');
{
  const h = makeHarness();
  h.still.begin();
  const v1 = ['a'];
  const v2 = ['b'];
  h.still.take('a', v1);
  h.advance(JUST_CAME_MS + 100);

  h.areaEl.hovered = true;
  h.doc.emit('pointermove');

  let called = 0;
  const r = h.still.take('b', v2, () => { called++; });
  ok(r === v1, 'hovered list holds previous order', r);
  ok(h.timers.size === 0, 'while hovered, no timer runs', h.timers.size);
  ok(h.elListeners.some((l) => l.type === 'pointerleave'), 'waits for pointerleave on area element', h.elListeners.length);

  h.advance(5000);
  ok(called === 0 && h.timers.size === 0, 'still hovered after 5 s: still held, still no timer', [called, h.timers.size]);

  // Pointer moves off the list
  h.doc.emit('pointermove');
  h.areaEl.hovered = false;
  h.areaEl.emit('pointerleave');
  h.advance(0);
  ok(called === 0, 'immediately on pointerleave: not released yet (HAND_MS)', called);
  ok(h.timers.size === 1, 'after pointerleave, one timer runs for HAND_MS + 10', h.timers.size);

  h.advance(HAND_MS - 1);
  ok(called === 0, 'just before HAND_MS: still not released', called);

  h.advance(11);
  ok(called === 1 && h.timers.size === 0, 'after HAND_MS + 10: released once and no timer left', [called, h.timers.size]);
  h.still.end();
}

section('§4 focus-visible holds with no timer; focusout releases');
{
  const h = makeHarness();
  h.still.begin();
  const v1 = ['a'];
  const v2 = ['b'];
  const v3 = ['c'];
  h.still.take('a', v1);
  h.advance(JUST_CAME_MS + 100);

  h.areaEl.focused = true;
  let called = 0;
  const r = h.still.take('b', v2, () => { called++; });
  ok(r === v1, 'focus-visible inside list holds previous order', r);
  ok(h.timers.size === 0, 'while focus-visible, no timer runs', h.timers.size);
  ok(h.elListeners.some((l) => l.type === 'focusout'), 'waits for focusout on area element', h.elListeners.length);

  h.advance(5000);
  ok(called === 0 && h.timers.size === 0, 'still focused after 5 s: still held, still no timer', [called, h.timers.size]);

  // Keyboard focusout (no recent pointer movement)
  h.areaEl.focused = false;
  h.areaEl.emit('focusout');
  h.areaEl.focused = true;   // Tab to the next row: inside the event no row has the focus, right after it the next one has
  h.advance(0);
  ok(called === 0 && h.timers.size === 0 && h.elListeners.some((l) => l.type === 'focusout'), 'the focus goes to the next row: still held, and waited for again', [called, h.timers.size]);
  h.areaEl.focused = false;
  h.areaEl.emit('focusout');
  h.advance(0);
  ok(called === 1 && h.timers.size === 0, 'focusout with quiet pointer releases immediately', [called, h.timers.size]);

  // Now focus-visible released by clicking outside (pointerdown + focusout) -> waits HAND_MS
  h.still.take('b', v2);
  h.areaEl.focused = true;
  let called2 = 0;
  ok(h.still.take('c', v3, () => { called2++; }) === v2 && h.timers.size === 0, 'second focus-visible holds with no timer');
  h.doc.emit('pointerdown');
  h.areaEl.focused = false;
  h.areaEl.emit('focusout');
  h.advance(0);
  ok(called2 === 0 && h.timers.size === 1, 'focusout right after pointerdown waits HAND_MS', [called2, h.timers.size]);
  h.advance(HAND_MS - 1);
  ok(called2 === 0, 'before HAND_MS after focusout+pointerdown: still waiting', called2);
  h.advance(11);
  ok(called2 === 1 && h.timers.size === 0, 'after HAND_MS + 10: released once', [called2, h.timers.size]);
  h.still.end();
}

section('§5 movement elsewhere and pointerdown hold HAND_MS');
{
  const h = makeHarness();
  h.still.begin();
  const v1 = ['a'];
  const v2 = ['b'];
  const v3 = ['c'];
  h.still.take('a', v1);
  h.advance(JUST_CAME_MS + 100);

  // pointermove elsewhere
  h.doc.emit('pointermove');
  let movedCb = 0;
  ok(h.still.take('b', v2, () => { movedCb++; }) === v1, 'pointermove elsewhere holds order');
  h.advance(400);
  // Another move resets the HAND_MS window when the timer checks again
  h.doc.emit('pointermove');
  h.advance(410); // t = 810 since first move, 410 since second move
  ok(movedCb === 0 && h.timers.size === 1, 'second pointermove extends wait for HAND_MS', [movedCb, h.timers.size]);
  h.advance(390); // 800 since second move
  ok(movedCb === 0, 'still waiting until +10 ms pad', movedCb);
  h.advance(10);
  ok(movedCb === 1 && h.timers.size === 0, 'released once after second move HAND_MS + 10', [movedCb, h.timers.size]);

  // pointerdown counts
  h.still.take('b', v2);
  h.doc.emit('pointerdown');
  let downCb = 0;
  ok(h.still.take('c', v3, () => { downCb++; }) === v2, 'pointerdown holds order');
  h.advance(HAND_MS - 1);
  ok(downCb === 0, 'pointerdown holds for full HAND_MS', downCb);
  h.advance(11);
  ok(downCb === 1 && h.timers.size === 0, 'pointerdown releases after HAND_MS + 10', [downCb, h.timers.size]);
  h.still.end();
}

section('§6 callback replacement, end(), and begin() twice');
{
  const h = makeHarness();
  h.still.begin();
  h.still.begin();
  ok(h.docListeners.length === 2, 'begin() twice listens once (pointermove + pointerdown)', h.docListeners.length);
  ok(
    h.docListeners.every((l) => l.opts && l.opts.passive === true && l.opts.capture === true),
    'doc listeners use { passive: true, capture: true }',
    h.docListeners.map((l) => l.opts)
  );

  // Newer callback replaces older
  h.still.take('a', ['a']);
  let oldCalls = 0;
  let newCalls = 0;
  ok(h.still.free(() => { oldCalls++; }) === false, 'free(cb1) returns false within JUST_CAME_MS');
  ok(h.still.free(() => { newCalls++; }) === false, 'free(cb2) returns false and replaces cb1');
  h.advance(JUST_CAME_MS + 10);
  ok(oldCalls === 0 && newCalls === 1, 'only the newest callback runs once', [oldCalls, newCalls]);

  // end() leaves no listener and no timer (timer case)
  h.doc.emit('pointermove');
  let afterEnd1 = 0;
  h.still.take('b', ['b'], () => { afterEnd1++; });
  ok(h.timers.size === 1, 'timer pending before end()', h.timers.size);
  h.still.end();
  ok(h.docListeners.length === 0, 'end() removes all doc listeners', h.docListeners.length);
  ok(h.timers.size === 0, 'end() cancels pending timer', h.timers.size);
  h.advance(5000);
  ok(afterEnd1 === 0, 'ended waiting callback never runs', afterEnd1);

  // end() leaves no area listener (hover case)
  h.still.begin();
  h.still.take('a', ['a']);
  h.advance(JUST_CAME_MS + 100);
  h.areaEl.hovered = true;
  let afterEnd2 = 0;
  h.still.take('b', ['b'], () => { afterEnd2++; });
  ok(h.elListeners.length === 1, 'area listener attached while hovered', h.elListeners.length);
  h.still.end();
  ok(h.docListeners.length === 0 && h.elListeners.length === 0 && h.timers.size === 0, 'end() leaves no doc listener, no area listener, and no timer', [h.docListeners.length, h.elListeners.length, h.timers.size]);
  h.areaEl.hovered = false;
  h.areaEl.emit('pointerleave');
  ok(afterEnd2 === 0, 'ended hover callback never runs', afterEnd2);
}

section('§7 no document, throwing matches(:hover), and gone area element');
{
  // No document
  const noDoc = createStillOrder({ area: '#list', doc: undefined });
  noDoc.begin();
  ok(noDoc.held() === null, 'no document: held() starts null');
  let cbCount = 0;
  ok(noDoc.free(() => { cbCount++; }) === true, 'no document: free() is true');
  ok(noDoc.take('a', [1], () => { cbCount++; })[0] === 1, 'no document: first take returns value');
  ok(noDoc.take('b', [2], () => { cbCount++; })[0] === 2, 'no document: second take returns value at once');
  ok(noDoc.held()[0] === 2, 'no document: held() tracks latest value');
  ok(cbCount === 0, 'no document: cb never queued', cbCount);
  noDoc.end();

  // matches(':hover') throws
  const h = makeHarness();
  h.still.begin();
  h.still.take('a', ['a']);
  h.advance(JUST_CAME_MS + 100);
  h.areaEl.throwHover = true;
  let threw = false;
  let res = null;
  try {
    res = h.still.take('b', ['b']);
  } catch {
    threw = true;
  }
  ok(!threw && res[0] === 'b', 'throwing matches(:hover) does not throw and counts as free', [threw, res]);

  // Area element gone when it looks again
  h.areaEl.throwHover = false;
  h.doc.emit('pointermove');
  let goneCb = 0;
  ok(h.still.take('c', ['c'], () => { goneCb++; })[0] === 'b', 'holds while hand moved');
  h.setAreaPresent(false);
  h.advance(HAND_MS + 10);
  ok(goneCb === 1, 'when area element is gone on re-check, counts as free and delivers callback', goneCb);
  h.still.end();
}

section('§8 Home: what the person\'s own press brought is drawn at once, an answer that only landed waits');
{
  const { readFileSync } = await import('node:fs');
  const { functionSource } = await import('./test-helpers/source-scan.js');
  const src = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  const { nearOf } = await import('../src/public/next/views/home/needs-near.js');
  const sub = /^onSetupOverview\((.+)\);$/m.exec(src);
  ok(!!sub, 'home.js listens to Setup\'s readings in one line');
  // The REAL paint(), askCloud() and listener, over the real order with a hand resting on the list.
  const home = () => {
    const h = makeHarness('.hn-card');
    const drawn = [];
    const env = { nearOf, needsOrder: h.still, drawn, nearUi: {}, painted: false, homeCache: { rows: ['a', 'b'] }, myToken: 1, asked: {}, askSeq: 0, syncDone: 0, workPage: null,
      isCurrentMount: () => true, showsWork: () => false, modelOf: (d) => ({ levels: { red: [], amber: d.rows.map((key) => ({ key })), badge: 0 } }), needsOf: () => ({}), leaveWork() {}, syncNearUi() {}, homePageHtml: (m) => m.levels.amber.map((x) => x.key).join(' '),
      setMain: (x) => drawn.push(x), patchMain: (x) => drawn.push(x), bind() {}, setHomeNeedsCount() {}, paintBadge() {}, inCloud: () => true, withAsked: (d) => ({ rows: [env.answer, ...d.rows] }), getJson: async () => ({ ok: true, row: {} }), HM: {}, answer: 'cloud' };
    h.still.begin();
    const api = new Function('env', 'with (env) {\n' + functionSource(src, 'paint') + '\n' + functionSource(src, 'askCloud') + '\nconst heard = ' + sub[1] + ';\nreturn { paint, askCloud, heard };\n}')(env);
    api.paint(1); h.areaEl.hovered = true;
    return { h, env, drawn, api, last: () => drawn[drawn.length - 1] };
  };
  const a = home(); a.env.homeCache = { rows: ['new', 'a', 'b'] };
  a.api.heard({}, {}, {}, false);
  ok(a.last() === 'a b', 'the clock read Setup, the hand is on the list: no row moves', a.drawn);
  a.api.heard({}, {}, {}, true);
  ok(a.last() === 'new a b', '★ the person changed something in Setup: Home says it at once, not two seconds later', a.drawn);
  const b = home(); await b.api.askCloud(1);
  ok(b.last() === 'a b', 'Home asked the person\'s server by itself: no row moves', b.drawn);
  await b.api.askCloud(1, false, true);
  ok(/^cloud /.test(b.last()), '★ Check again was pressed: its answer is drawn at once, though the hand is still on it', b.drawn);
  // A need that is over, under the hand that rests: the last row goes (nothing takes its place), another one waits.
  const c = home(); c.env.homeCache = { rows: ['a'] }; c.api.heard({}, {}, {}, false);
  ok(c.last() === 'a', '★ the last row is over (its folder is gone): it goes, though the hand rests on it', c.drawn);
  const d = home(); d.env.homeCache = { rows: ['b'] }; d.api.heard({}, {}, {}, false);
  ok(d.last() === 'a b', 'the first is over: the one below would come under the hand, so it waits', d.drawn);
  d.env.homeCache = { rows: [] }; d.api.heard({}, {}, {}, false);
  ok(d.last() === '', '★ all are over: nothing is left to press by mistake, they go at once', d.drawn);
  // The place is the one on screen: a question is last of its level and drawn first.
  const e = home(); e.env.modelOf = (x) => ({ levels: { red: [], amber: x.rows.map((key) => ({ key, question: key === 'ask' })), badge: 0 } });
  e.env.homeCache = { rows: ['a', 'b', 'ask'] }; e.api.heard({}, {}, {}, false);
  ok(e.last() === 'a b', '★ a question is drawn above the others: it waits for the hand, wherever it stands in its level', e.drawn);
  for (const x of [a, b, c, d, e]) x.h.still.end();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
