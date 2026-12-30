// scripts/fixtures/resource-probe.mjs — preloaded into the server by
// scripts/test-helpers/idle-server.mjs, AFTER write-counter.mjs. Answers
// `{ sample: n }` over the child's IPC channel with what this process has used
// since it started: CPU seconds, resident memory, the bytes it wrote (by call
// site), and the child processes it started. Content-free: sizes, program
// names, git subcommands, the app's own file:line. Never keeps the process alive.
// v4.20.0: `{ sample: n, gc: true }` forces a full garbage collection first, so
// `heapUsed` is what the process really keeps (resource-gate.mjs --state long;
// also preloaded into the MCP server there). `external` and `resources` (active
// handles and requests, timers left out) come with every sample.
import cp from 'node:child_process';
import fs from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import { syncBuiltinESMExports } from 'node:module';
import wt from 'node:worker_threads';
import path from 'node:path';

const children = new Map();   // 'git status' → n
const where = new Map();      // 'git status ← src/brain/x.js:1 < …' → n
const note = (file, args) => {
  const base = path.basename(String(file || '')).replace(/\.exe$/i, '');
  const list = Array.isArray(args) ? args.map(String) : [];
  let sub = '';
  for (let i = 0; base === 'git' && i < list.length; i++) {
    if (/^(-C|-c|--git-dir|--work-tree)$/.test(list[i])) { i++; continue; }
    if (list[i].startsWith('-')) continue;
    sub = list[i];
    break;
  }
  const key = (base + ' ' + sub).trim();
  children.set(key, (children.get(key) || 0) + 1);
  const frames = String(new Error().stack || '').split('\n').map((l) => (/[\\/](src[\\/][^:)]+:\d+)/.exec(l) || [])[1]).filter(Boolean)
    .filter((f) => !/git-limit\.js/.test(f)).slice(0, 4).join(' < ');
  const w = key + ' <- ' + frames;
  where.set(w, (where.get(w) || 0) + 1);
};
const proto = cp.ChildProcess.prototype;
const origSpawn = proto.spawn;
proto.spawn = function (o) { if (o) note(o.file, (o.args || []).slice(1)); return origSpawn.apply(this, arguments); };
// v4.24.0: bytes read, by the calls the app makes (whole files, and pieces through a descriptor). A copy or a stream is not seen.
let read = 0;
const sized = (v) => { read += v ? (typeof v === 'string' ? Buffer.byteLength(v) : v.length || 0) : 0; return v; };
for (const [o, name] of [[fs, 'readFileSync'], [fs, 'readSync'], [fs.promises, 'readFile']]) {
  const orig = o[name];
  o[name] = name === 'readSync' ? function () { const n = orig.apply(this, arguments); read += n; return n; }
    : name === 'readFile' ? function () { return orig.apply(this, arguments).then(sized); } : function () { return sized(orig.apply(this, arguments)); };
}
for (const name of ['spawnSync', 'execFileSync']) {
  const orig = cp[name];
  cp[name] = function (file, args) { note(file, args); return orig.apply(this, arguments); };
}
// v4.26.0: the worker threads started, by file: their CPU is in this process's figure.
const workers = new Map();
if (wt.isMainThread) {
  const W = wt.Worker;
  wt.Worker = class Worker extends W { constructor(file, o) { super(file, o); const k = path.basename(String(file)); workers.set(k, (workers.get(k) || 0) + 1); } };
}
syncBuiltinESMExports();

let gcFn = null;
function forceGc() {
  if (!gcFn) { v8.setFlagsFromString('--expose-gc'); gcFn = vm.runInNewContext('gc'); }
  gcFn(); gcFn();
}

if (process.send) {
  process.on('message', (m) => {
    if (!m || m.sample === undefined) return;
    if (m.gc) forceGc();
    const cpu = process.cpuUsage();
    const mem = process.memoryUsage();
    const W = globalThis.__curatorWriteCounter;
    process.send({
      sample: m.sample, at: Date.now(), cpuMs: (cpu.user + cpu.system) / 1000, rss: mem.rss, heapUsed: mem.heapUsed, external: mem.external,
      resources: process.getActiveResourcesInfo().filter((r) => r !== 'Timeout' && r !== 'Immediate').length,
      read, writes: W ? W.rows() : null, children: [...children], where: [...where], workers: [...workers].filter(([k]) => k === 'constellation-worker.js'),
      // v4.22.0: readings of the computer's process list (on Windows each one is a PowerShell start).
      // Counted by mcp-bridge-status.js itself, so a test world's stand-in listing counts too.
      listings: globalThis.__curatorProcessListings || 0,
    });
  });
  if (process.channel && process.channel.unref) process.channel.unref();
}
