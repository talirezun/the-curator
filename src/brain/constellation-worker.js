/**
 * src/brain/constellation-worker.js — the map beside Ask (Constellation,
 * 2026-12-05): the worker_threads entry that computes one domain's layout off
 * the main thread, so the app (and every request) keeps answering while a
 * 10,000-page layout takes seconds.
 *
 * Input (workerData): { mode: 'full'|'place', graph: {nodes:[{path}], edges},
 *                       prev?: {nodes:[{path,x,y,z}]}, seed? }
 * Output: one message { ok: true, positions, placed?, kept?, ms } or
 *         { ok: false, error }.
 * Pure CPU: it reads and writes no file (the job writes the cache), and never
 * writes to stdout.
 */
import { parentPort, workerData } from 'worker_threads';
import { computeLayout, placeNew } from './constellation-layout.js';

const started = Date.now();
try {
  const { mode, graph, prev, seed } = workerData || {};
  if (mode === 'place') {
    const r = placeNew(prev, graph, { seed });
    parentPort.postMessage({ ok: true, positions: r.positions, placed: r.placed, kept: r.kept, ms: Date.now() - started });
  } else {
    const positions = computeLayout(graph, { seed });
    parentPort.postMessage({ ok: true, positions, ms: Date.now() - started });
  }
} catch (err) {
  parentPort.postMessage({ ok: false, error: String((err && err.message) || err) });
}
