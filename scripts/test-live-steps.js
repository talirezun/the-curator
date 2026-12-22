#!/usr/bin/env node
/**
 * test-live-steps.js — OFFLINE. v4.22.0: shared/live-steps.js, work the person
 * watches as one picture. What is shown is never ahead of what was reported,
 * nothing reported is skipped, and at rest there is nothing in the page that moves.
 */
import { readFileSync } from 'node:fs';
const L = await import('../src/public/next/shared/live-steps.js');
let passed = 0; let failed = 0;
const ok = (c, m, x) => { if (c) { passed++; console.log(`  ✓ ${m}`); } else { failed++; console.log(`  ✗ ${m}${x !== undefined ? ' — ' + JSON.stringify(x).slice(0, 500) : ''}`); } };
const RANK = { waiting: 0, doing: 1, done: 2, failed: 2 };
const W = (states, extra = {}) => states.split('').map((c, i) => ({ id: 's' + i, state: { w: 'waiting', o: 'doing', d: 'done', f: 'failed' }[c], ...(extra[i] || {}) }));
const said = (f) => f.map((s) => ({ waiting: 'w', doing: 'o', done: 'd', failed: 'f' }[s.state])).join('') + (f.some((s) => s.answered) ? '<' : f.some((s) => s.asking) ? '>' : '');

console.log('\nthe pictures between two readings\n');
ok(L.framesBetween([], W('www')).length === 0, 'nothing reported: nothing shown');
ok(L.framesBetween(W('oww'), W('oww')).length === 0, 'the same reading again: nothing');
ok(L.framesBetween([], W('ddow')).map(said).join() === 'owww,doww,ddow', 'three steps at once: one picture each', L.framesBetween([], W('ddow')).map(said));
ok(L.framesBetween(W('oww'), W('dfw')).map(said).join() === 'dow,dfw', 'a failure: up to it, and it stands', L.framesBetween(W('oww'), W('dfw')).map(said));
ok(L.framesBetween(W('dow', { 1: { tries: 1, asking: true } }), W('ddo')).map(said).join() !== '' , 'a question answered moves on');
{
  const f = L.framesBetween(W('dow', { 1: { tries: 1, asking: true } }), W('ddo', { 1: { tries: 1, asking: false } })).map(said);
  ok(f.join() === 'dow<,ddo', 'a step that asked shows its answer coming back before it is done', f);
  const g = L.framesBetween(W('do', { 1: { tries: 1, asking: true } }), W('do', { 1: { tries: 1, asking: false } })).map(said);
  ok(g.join() === 'do', 'the silence between two askings is a picture without a journey', g);
}
{
  // Any two reports in order: never ahead, never back, ends exactly at the report.
  const all = ['wwww', 'owww', 'doww', 'ddow', 'dddo', 'dddd', 'dfww', 'ddfw'];
  let bad = 0;
  for (const a of all) for (const b of all) {
    const A = W(a); const B = W(b);
    if (B.some((s, i) => RANK[s.state] < RANK[A[i].state]) || /f/.test(a)) continue;
    const fr = L.framesBetween(A, B); let prev = A;
    for (const f of fr) { if (f.some((s, i) => RANK[s.state] > RANK[B[i].state] || RANK[s.state] < RANK[prev[i].state])) bad++; prev = f; }
    if (said(prev) !== said(B)) bad++;
  }
  ok(bad === 0, 'over every pair of reports: never ahead of the report, never backwards, and it ends at the report', bad);
}

console.log('\npace\n');
{
  const shown = []; const waits = [];
  const p = L.pace({ show: (f) => shown.push(said(f)), wait: async (ms) => { waits.push(ms); } });
  p.push(W('dow')); p.push(W('ddd')); await p.done();
  ok(shown.join() === 'oww,dow,ddo,ddd' && waits.every((x) => x === L.GAP_MS) && L.GAP_MS <= 300, 'two readings, one queue, about a quarter of a second a step', { shown, waits });
  const q = L.pace({ show: () => shown.push('late'), wait: async () => {} });
  q.stop(); q.push(W('ddd')); await q.done();
  ok(!shown.includes('late'), 'stopped: nothing more is shown');
}

console.log('\nthe parts\n');
{
  const r = L.route({ id: 'a', dir: 'h', state: 'lit' });
  ok(!/kl-run/.test(r), 'a route at rest has no runner in the page');
  const g = L.route({ id: 'a', dir: 'h', run: { icon: 'key', how: 'there', n: 2 } });
  ok(/id="a-there-key-2"/.test(g), 'a new number is a new node, so its journey starts again');
  const s = L.liveSteps({ label: 'X & Y', stage: '<i></i>', line: { id: 'l', state: 'doing', words: '<b>' }, steps: W('do').map((x) => ({ words: x.id, state: x.state })) });
  ok(/class="kl-stage" aria-hidden="true"/.test(s) && /role="status"/.test(s) && s.includes('&lt;b&gt;') && s.includes('X &amp; Y') && /<li>s0: done<\/li><li>s1: now<\/li>/.test(s), 'the picture is hidden from screen readers, which get one line and the list of steps');
  ok(/role="alert"/.test(L.line({ id: 'l', state: 'failed', words: 'x' })) && !/is-running/.test(L.line({ id: 'l', state: 'done', words: 'x' })), 'a failure is an alert; a line at rest does not turn');
  const css = readFileSync(new URL('../src/public/next/shared/live-steps.css', import.meta.url), 'utf8');
  const anims = css.match(/animation: [^;]+;/g).filter((a) => !/none/.test(a));
  ok(anims.length >= 4 && anims.every((a) => (/infinite/.test(a) ? /infinite var\(--loop\)/.test(a) : /both/.test(a))), 'every loop ends in var(--loop), every other movement ends by itself', anims);
  const frames = css.match(/@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})+/g).join(' ').match(/([a-z-]+):/g);
  ok(frames.every((x) => ['transform:', 'opacity:'].includes(x)), 'movement is transform and opacity only', [...new Set(frames)]);
  ok(/prefers-reduced-motion: reduce/.test(css), 'and there is a still version');
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
