/**
 * src/brain/time-machine.js — v4.12.0 (C-9): one honest line about Time Machine
 * for the original files that stay on this computer. Read-only, macOS only.
 *
 *   'no-disk'  — `tmutil destinationinfo` says no destination is configured
 *   'included' — a disk is set and the folder and its ancestors up to home are
 *                all [Included] (what `isexcluded` proves; system exclusions are
 *                not read)
 *   'excluded' — any of them is [Excluded]
 *   null       — say nothing: not macOS, tmutil missing, a timeout, anything else
 *
 * Absolute binary, argv only, 3 s timeout, result cached 10 minutes; never
 * `latestbackup` (it needs Full Disk Access). Called only by /api/sync/originals.
 */
import path from 'node:path';
import os from 'node:os';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';

export const TMUTIL = '/usr/bin/tmutil';
export const TM_TIMEOUT_MS = 3000;
export const TM_CACHE_MS = 10 * 60 * 1000;

let _cache = { key: null, at: 0, value: undefined };
let _deps = null;
/** TEST-ONLY: { platform, exists(p), execFile(file, args, opts, cb), home } or null. */
export function __setTimeMachineDepsForTest(d) { _deps = d; _cache = { key: null, at: 0, value: undefined }; }

function deps() {
  return {
    platform: process.platform,
    exists: (p) => existsSync(p),
    execFile: (f, a, o, cb) => execFile(f, a, o, cb),
    home: (() => { try { return os.homedir(); } catch { return null; } })(),
    ...(_deps || {}),
  };
}

function run(d, args) {
  return new Promise((resolve) => {
    try {
      d.execFile(TMUTIL, args, { timeout: TM_TIMEOUT_MS }, (err, stdout, stderr) => {
        resolve({ err: err || null, out: `${stdout || ''}\n${stderr || ''}` });
      });
    } catch (err) { resolve({ err, out: '' }); }
  });
}

/** The folder and each ancestor up to (and including) home, when it is under home. */
export function ancestorsUpToHome(dir, home) {
  const out = [path.resolve(dir)];
  if (!home) return out;
  const h = path.resolve(home);
  let cur = path.resolve(dir);
  if (cur !== h && !cur.startsWith(h + path.sep)) return out;
  while (cur !== h) { cur = path.dirname(cur); out.push(cur); if (cur === path.dirname(cur)) break; }
  return out;
}

export async function timeMachineState(domainsDir, now = Date.now()) {
  const d = deps();
  if (d.platform !== 'darwin' || !d.exists(TMUTIL)) return null;
  const key = path.resolve(domainsDir || '');
  if (_cache.key === key && _cache.value !== undefined && now - _cache.at < TM_CACHE_MS) return _cache.value;
  let value = null;
  const info = await run(d, ['destinationinfo']);
  if (/No destinations configured/i.test(info.out)) value = 'no-disk';
  else if (!info.err && /^\s*Name\s*:/m.test(info.out)) {
    const ex = await run(d, ['isexcluded', ...ancestorsUpToHome(key, d.home)]);
    const lines = ex.out.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!ex.err && lines.some((l) => l.startsWith('[Excluded]'))) value = 'excluded';
    else if (!ex.err && lines.length && lines.every((l) => l.startsWith('[Included]'))) value = 'included';
    else value = null;
  }
  _cache = { key, at: now, value };
  return value;
}
