#!/usr/bin/env node
/**
 * scripts/test-home-pull-asker.js — OFFLINE (v4.26.0): createPullAsker() in
 * views/home/pull-asker.js:
 *   §1 20 projects → 5 per look, least-recently-asked first, all 20 after 4 looks
 *   §2 dirty flag survives window hide mid-round and flushes on next look even with changed: false or no PRs
 *   §3 ten quick again()+look() during one round → at most one further round, never two concurrent
 *   §4 canAsk false, no PRs, ask rejects, readRows null/rejects → no throw, dirty stays
 */
import { createPullAsker, mergeProjectsOf } from '../src/public/next/views/home/pull-asker.js';

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 800) : '')); }
}
const section = (t) => console.log('\n' + t);

const mkRow = (domain, project, pr = true) => ({
  kind: 'tasks',
  domain,
  project,
  tasks: [{ id: 'T-001', why: 'merge', pr }],
});

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

// ═══════════════════════════════════════════════════════════════════════════
section('§1 20 projects → 5 per look, all 20 after four looks, then wraps');
{
  const rows = Array.from({ length: 20 }, (_, i) => mkRow('work', 'p' + String(i + 1).padStart(2, '0')));
  const rounds = [];
  let cur = [];
  const asker = createPullAsker({
    ask: async (d, p) => { cur.push(d + '/' + p); return { ok: true, changed: false }; },
    readRows: async () => rows,
    rowsNow: () => rows,
    canAsk: () => true,
    onRows: () => {},
  });

  // look() before again() asks nothing.
  await asker.look();
  ok(cur.length === 0, 'look() without again() asks nothing', cur);

  for (let i = 0; i < 4; i++) {
    cur = [];
    asker.again();
    await asker.look();
    rounds.push(cur);
  }
  const allSeen = new Set(rounds.flat());
  ok(rounds.every((r) => r.length === 5), 'each of four looks asks exactly 5 projects', rounds.map((r) => r.length));
  ok(allSeen.size === 20, '★ all 20 projects are asked after four looks', allSeen.size);
  ok(rounds[0].join(',') === 'work/p01,work/p02,work/p03,work/p04,work/p05'
    && rounds[1].join(',') === 'work/p06,work/p07,work/p08,work/p09,work/p10'
    && rounds[3].join(',') === 'work/p16,work/p17,work/p18,work/p19,work/p20',
    'never-asked projects follow row order', rounds);

  // Fifth look rotates back to the five asked longest ago (p01..p05).
  cur = [];
  asker.again();
  await asker.look();
  ok(cur.join(',') === 'work/p01,work/p02,work/p03,work/p04,work/p05', 'fifth look wraps back to the five asked longest ago', cur);

  // A second look() without again() asks nothing.
  cur = [];
  await asker.look();
  ok(cur.length === 0, 'second look() without again() asks nothing', cur);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 dirty flag survives window hide mid-round');
{
  let visible = true;
  let rows = [mkRow('work', 'p1'), mkRow('work', 'p2')];
  let reads = 0;
  const painted = [];
  const asked = [];
  const gate = deferred();

  const asker = createPullAsker({
    ask: async (d, p) => {
      asked.push(d + '/' + p);
      if (asked.length === 1) {
        // Window hides while p1 is in flight, and p1 answers changed: true.
        visible = false;
        return gate.promise;
      }
      return { ok: true, changed: false };
    },
    readRows: async () => { reads++; return [{ kind: 'tasks', domain: 'work', project: 'p1', tasks: [] }]; },
    rowsNow: () => rows,
    canAsk: () => visible,
    onRows: (r) => { painted.push(r); },
  });

  asker.again();
  const p = asker.look();
  gate.resolve({ ok: true, changed: true });
  await p;
  ok(asked.length === 1 && reads === 0 && painted.length === 0,
    '★ hidden mid-round: stops asking p2 and does not read/paint while hidden', { asked, reads, painted: painted.length });

  // Window comes back; p2 answers changed: false, yet dirty forces readRows + onRows.
  visible = true;
  asker.again();
  await asker.look();
  ok(reads === 1 && painted.length === 1, '★ next visible look flushes dirty even when all new answers say changed: false', { reads, painted: painted.length });

  // Now dirty is cleared; another look with changed: false does not readRows.
  asker.again();
  await asker.look();
  ok(reads === 1 && painted.length === 1, 'once flushed, dirty is cleared', { reads, painted: painted.length });

  // Dirty is honoured even when no PR projects remain on the next look.
  let reads2 = 0;
  const painted2 = [];
  let vis2 = true;
  let rows2 = [mkRow('work', 'p1')];
  const g2 = deferred();
  const asker2 = createPullAsker({
    ask: async () => { vis2 = false; return g2.promise; },
    readRows: async () => { reads2++; return []; },
    rowsNow: () => rows2,
    canAsk: () => vis2,
    onRows: (r) => painted2.push(r),
  });
  asker2.again();
  const p2 = asker2.look();
  g2.resolve({ ok: true, changed: true });
  await p2;
  vis2 = true;
  rows2 = [{ kind: 'tasks', domain: 'work', project: 'p1', tasks: [{ id: 'T-1', why: 'merge', pr: false }] }];
  asker2.again();
  await asker2.look();
  ok(reads2 === 1 && painted2.length === 1, '★ dirty still flushes even when no project has a merge PR left', { reads2, painted2: painted2.length });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 ten quick again()+look() during one round → at most one further round');
{
  const rows = [mkRow('work', 'p1')];
  let inFlight = 0;
  let maxInFlight = 0;
  let calls = 0;
  const firstGate = deferred();

  const asker = createPullAsker({
    ask: async () => {
      calls++;
      inFlight++;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      try {
        if (calls === 1) await firstGate.promise;
        return { ok: true, changed: false };
      } finally {
        inFlight--;
      }
    },
    readRows: async () => rows,
    rowsNow: () => rows,
    canAsk: () => true,
    onRows: () => {},
  });

  asker.again();
  const p = asker.look();
  for (let i = 0; i < 10; i++) {
    asker.again();
    asker.look();
  }
  firstGate.resolve();
  await p;
  ok(maxInFlight === 1, '★ never runs two rounds concurrently', { maxInFlight });
  ok(calls === 2, '★ ten quick again()+look() during round 1 produce exactly one further round', { calls });
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 canAsk false, no PRs, ask rejects, readRows null/rejects');
{
  // canAsk false → nothing asked.
  let askedCount = 0;
  const aOff = createPullAsker({
    ask: async () => { askedCount++; return { ok: true, changed: true }; },
    readRows: async () => [],
    rowsNow: () => [mkRow('work', 'p1')],
    canAsk: () => false,
    onRows: () => {},
  });
  aOff.again();
  await aOff.look();
  ok(askedCount === 0, 'canAsk false → nothing asked', askedCount);

  // No project with merge + pr: true → nothing asked.
  const noPrRows = [
    { kind: 'tasks', domain: 'work', project: 'p1', tasks: [{ id: 'T-1', why: 'merge', pr: false }, { id: 'T-2', why: 'blocked', pr: true }] },
    { kind: 'other', domain: 'work', project: 'p2', tasks: [{ id: 'T-3', why: 'merge', pr: true }] },
  ];
  ok(mergeProjectsOf(noPrRows).length === 0, 'mergeProjectsOf skips non-merge and non-pr tasks');
  let noPrCalls = 0;
  const aNoPr = createPullAsker({
    ask: async () => { noPrCalls++; return { ok: true, changed: false }; },
    readRows: async () => [],
    rowsNow: () => noPrRows,
    canAsk: () => true,
    onRows: () => {},
  });
  aNoPr.again();
  await aNoPr.look();
  ok(noPrCalls === 0, 'no merge PR → nothing asked', noPrCalls);

  // ask rejects and readRows returns null / rejects → no throw, nothing painted, dirty stays.
  let step = 0;
  let readTries = 0;
  const got = [];
  const rows = [mkRow('work', 'p1'), mkRow('work', 'p2')];
  const aErr = createPullAsker({
    ask: async (_d, p) => {
      step++;
      if (p === 'p1') throw new Error('network down');
      return step === 2 ? { ok: true, changed: true } : { ok: true, changed: false };
    },
    readRows: async () => {
      readTries++;
      if (readTries === 1) return null;
      if (readTries === 2) throw new Error('read failed');
      return rows;
    },
    rowsNow: () => rows,
    canAsk: () => true,
    onRows: (r) => got.push(r),
  });

  let threw = false;
  try {
    aErr.again();
    await aErr.look(); // p1 rejects, p2 changed: true, readRows #1 → null
    ok(readTries === 1 && got.length === 0, '★ ask reject + readRows null: no throw, nothing painted', { readTries, got: got.length });

    aErr.again();
    await aErr.look(); // readRows #2 → rejects; dirty still stays
    ok(readTries === 2 && got.length === 0, '★ readRows rejects: no throw, nothing painted, dirty stays', { readTries, got: got.length });

    aErr.again();
    await aErr.look(); // readRows #3 → rows; dirty finally flushes
    ok(readTries === 3 && got.length === 1, '★ dirty stays until readRows succeeds and hands rows to onRows', { readTries, got: got.length });
  } catch {
    threw = true;
  }
  ok(!threw, 'failed ask or readRows never throws');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
