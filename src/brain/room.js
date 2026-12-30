/**
 * src/brain/room.js — this computer's load and available memory reading
 * (v4.26.0, docs/architecture-workers.md).
 *
 * Sync, <0.1 ms, zero subprocesses, no timers, no network, no file writes,
 * no stdout/console output.
 *
 * Rules (§4):
 *   - Uses `os.loadavg()[0]`, `os.cpus()`, `os.totalmem()`, and
 *     `process.availableMemory()` (never the raw free-memory counter).
 *   - Windows: `os.loadavg()` is always 0. Instead, computes CPU load from
 *     two `os.cpus()` readings at least `WIN_CPU_MIN_MS` (5 s) apart taken at
 *     successive calls; before two such readings exist, returns memory only.
 *     Never says "Room for more" from a 0 loadavg.
 *   - Without `process.availableMemory`: load only.
 *   - Words and ageing come from the single pure source in `src/brain/workers.js`
 *     (`ageRoom` / `roomWords` / `ROOM_THRESHOLDS`).
 */

import os from 'node:os';
import { ageRoom, ROOM_FRESH_MS } from './workers.js';

export const WIN_CPU_MIN_MS = 5000;
export const WIN_CPU_MAX_MS = 2 * 60 * 1000;

let _testProbes = null;
let _prevWinCpu = null;   // { atMs, idle, total }
let _lastWinLoad = null;  // { atMs, load }

/** TEST-ONLY: override OS probes (`{ platform, loadavg, cpus, totalmem, availableMemory }`); null restores. */
export function __setRoomProbesForTest(probes) {
  _testProbes = probes || null;
}

/** TEST-ONLY: clear remembered Windows `os.cpus()` baseline. */
export function __resetRoomStateForTest() {
  _prevWinCpu = null;
  _lastWinLoad = null;
}

function sumCpuTimes(cpus) {
  let idle = 0;
  let total = 0;
  for (const c of cpus) {
    const t = c && c.times;
    if (!t || typeof t !== 'object') return null;
    const u = Number(t.user) || 0;
    const n = Number(t.nice) || 0;
    const s = Number(t.sys) || 0;
    const i = Number(t.idle) || 0;
    const q = Number(t.irq) || 0;
    if (!Number.isFinite(u) || !Number.isFinite(n) || !Number.isFinite(s) || !Number.isFinite(i) || !Number.isFinite(q)) {
      return null;
    }
    idle += i;
    total += u + n + s + i + q;
  }
  return { idle, total };
}

function resolveProbes(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const p = _testProbes || {};
  return {
    nowMs: typeof o.nowMs === 'number' && Number.isFinite(o.nowMs) ? o.nowMs : Date.now(),
    platform: o.platform ?? p.platform ?? process.platform,
    loadavg: o.loadavg ?? p.loadavg ?? os.loadavg,
    cpus: o.cpus ?? p.cpus ?? os.cpus,
    totalmem: o.totalmem ?? p.totalmem ?? os.totalmem,
    availableMemory: 'availableMemory' in o
      ? o.availableMemory
      : ('availableMemory' in p ? p.availableMemory : process.availableMemory),
  };
}

/**
 * Sample this computer's raw room snapshot:
 *   `{ cores, memGB, at, platform?, load?, loadSource?, memFreeGB? }`
 * Returns `null` if core count or total memory cannot be read. Never throws.
 */
export function sampleRoom(opts = {}) {
  try {
    const probes = resolveProbes(opts);
    const cpuList = typeof probes.cpus === 'function' ? probes.cpus() : probes.cpus;
    const cores = Array.isArray(cpuList) ? cpuList.length : 0;
    const totalBytes = typeof probes.totalmem === 'function' ? probes.totalmem() : probes.totalmem;
    if (!Number.isInteger(cores) || cores < 1 || !Number.isFinite(totalBytes) || totalBytes <= 0) {
      return null;
    }
    const memGB = Math.round((totalBytes / (1024 ** 3)) * 10) / 10;
    if (!(memGB > 0)) return null;

    const snap = {
      cores,
      memGB,
      at: new Date(probes.nowMs).toISOString(),
    };
    const plat = probes.platform;
    if (plat === 'darwin' || plat === 'win32' || plat === 'linux') {
      snap.platform = plat;
    }

    if (plat === 'win32') {
      const sums = sumCpuTimes(cpuList);
      if (sums) {
        if (!_prevWinCpu || probes.nowMs < _prevWinCpu.atMs || probes.nowMs - _prevWinCpu.atMs > WIN_CPU_MAX_MS) {
          _prevWinCpu = { atMs: probes.nowMs, idle: sums.idle, total: sums.total };
          _lastWinLoad = null;
        } else if (probes.nowMs - _prevWinCpu.atMs >= WIN_CPU_MIN_MS) {
          const dTotal = sums.total - _prevWinCpu.total;
          const dIdle = sums.idle - _prevWinCpu.idle;
          _prevWinCpu = { atMs: probes.nowMs, idle: sums.idle, total: sums.total };
          if (dTotal > 0 && dIdle >= 0 && dIdle <= dTotal) {
            const busy = (dTotal - dIdle) / dTotal;
            const load = Math.round(busy * cores * 100) / 100;
            _lastWinLoad = { atMs: probes.nowMs, load };
            snap.load = load;
            snap.loadSource = 'cpus';
          } else {
            _lastWinLoad = null;
          }
        } else if (_lastWinLoad && probes.nowMs >= _lastWinLoad.atMs && probes.nowMs - _lastWinLoad.atMs <= ROOM_FRESH_MS) {
          snap.load = _lastWinLoad.load;
          snap.loadSource = 'cpus';
        }
      }
    } else {
      const la = typeof probes.loadavg === 'function' ? probes.loadavg() : probes.loadavg;
      const load1 = Array.isArray(la) ? la[0] : NaN;
      if (Number.isFinite(load1) && load1 >= 0) {
        snap.load = Math.round(load1 * 100) / 100;
        snap.loadSource = 'loadavg';
      }
    }

    if (typeof probes.availableMemory === 'function') {
      const availBytes = probes.availableMemory();
      if (Number.isFinite(availBytes) && availBytes >= 0) {
        snap.memFreeGB = Math.min(memGB, Math.round((availBytes / (1024 ** 3)) * 10) / 10);
      }
    }

    return snap;
  } catch {
    return null;
  }
}

/**
 * Read this computer's room and evaluate its word and freshness via `ageRoom`
 * from `src/brain/workers.js`. Called at send time, outside the 60 s presence
 * cache. Never throws.
 */
export function readThisComputerRoom(opts = {}) {
  const nowMs = opts && typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const snap = sampleRoom({ ...opts, nowMs });
  return ageRoom(snap, nowMs);
}
