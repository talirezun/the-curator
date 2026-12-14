// scripts/fixtures/write-counter.mjs — preloaded into the server
// (`node --import …/write-counter.mjs src/server.js`) to measure what the
// server WRITES to disk (the 2026-12-14 macOS "disk writes" report: 293 KB/s
// while the app sat idle). Counts the bytes of every fs write by the file it
// lands in and by the app's own call site (src/…:line), and keeps a JSON
// snapshot in the file named by CURATOR_WRITE_COUNTER_OUT, rewritten every
// CURATOR_WRITE_COUNTER_MS (default 2 s) and at exit with the UNWRAPPED
// writer, so the counter never counts itself.
//
// Seen: writeFile, appendFile, copyFile (the source's size), cp, write /
// writev on an fd or a FileHandle (the path the fd was opened on),
// FileHandle.writeFile / appendFile, createWriteStream (through fs.write), in fs (sync and callback) and fs/promises. Pushed to ESM importers
// with syncBuiltinESMExports(). Content-free: sizes and paths only.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const OUT = process.env.CURATOR_WRITE_COUNTER_OUT;
if (OUT) {
  const writeOut = fs.writeFileSync;
  const startedAt = Date.now();
  const totals = new Map(); // key → { path, site, bytes, calls }
  const fdPath = new Map();
  const site = () => {
    const lines = String(new Error().stack || '').split('\n');
    const own = [];
    for (const l of lines) {
      const m = /\/(src|mcp)\/([^:)]+):(\d+)/.exec(l);
      if (m) own.push(`${m[1]}/${m[2]}:${m[3]}`);
      if (own.length >= 3) break;
    }
    return own.join(' < ') || '(no app frame)';
  };
  const norm = (p) => String(p)
    .replace(/[0-9a-f]{8,}/gi, '#')
    .replace(/(curator-[a-z-]+-)[A-Za-z0-9]{6}/g, '$1#')
    .replace(/\.tmp[-.][^/]*$/, '.tmp*')
    .replace(/\d{5,}/g, '#');
  let depth = 0; // a sync writer that calls another wrapped writer (writeFileSync → writeSync) counts once
  const note = (p, bytes) => {
    if (depth > 0 || !Number.isFinite(bytes) || bytes <= 0) return;
    const target = typeof p === 'number' ? (fdPath.get(p) || `fd:${p}`) : (p && p.href ? p.pathname : String(p));
    if (target === OUT) return;
    const s = site();
    const key = norm(target) + '\u0000' + s;
    const e = totals.get(key) || { path: norm(target), site: s, bytes: 0, calls: 0 };
    e.bytes += bytes; e.calls += 1;
    totals.set(key, e);
  };
  const sizeOf = (data, enc) => {
    if (data == null) return 0;
    if (typeof data === 'string') return Buffer.byteLength(data, typeof enc === 'string' ? enc : (enc && enc.encoding) || 'utf8');
    if (ArrayBuffer.isView(data)) return data.byteLength;
    if (Array.isArray(data)) return data.reduce((n, b) => n + sizeOf(b), 0);
    return 0;
  };
  const statSize = (p) => { try { return fs.statSync(p).size; } catch { return 0; } };
  const flush = () => {
    try {
      const rows = [...totals.values()].sort((a, b) => b.bytes - a.bytes);
      writeOut(OUT, JSON.stringify({ startedAt, at: Date.now(), rows }));
    } catch { /* never break the app */ }
  };

  // In-process readers (scripts/test-idle-writes.js) ask without waiting for a flush.
  globalThis.__curatorWriteCounter = {
    rows: () => [...totals.values()].map((r) => ({ ...r })),
    total: (filter = () => true) => [...totals.values()].filter(filter).reduce((n, r) => n + r.bytes, 0),
  };
  const P = fs.promises;
  const wrap = (obj, name, fn) => { const orig = obj[name]; if (typeof orig === 'function') obj[name] = fn(orig); };
  const inner = (o, self, args) => { depth++; try { return o.apply(self, args); } finally { depth--; } };

  for (const n of ['writeFile', 'appendFile', 'writeFileSync', 'appendFileSync']) {
    wrap(fs, n, (o) => function (file, data, opts) { note(file, sizeOf(data, opts)); return inner(o, this, arguments); });
  }
  for (const n of ['writeFile', 'appendFile']) {
    wrap(P, n, (o) => function (file, data, opts) {
      if (file && typeof file === 'object' && typeof file.fd === 'number') note(file.fd, sizeOf(data, opts)); else note(file, sizeOf(data, opts));
      return inner(o, this, arguments);
    });
  }
  for (const [obj, n] of [[fs, 'copyFile'], [fs, 'copyFileSync'], [P, 'copyFile']]) {
    wrap(obj, n, (o) => function (src, dest) { note(dest, statSize(src)); return inner(o, this, arguments); });
  }
  for (const [obj, n] of [[fs, 'cp'], [fs, 'cpSync'], [P, 'cp']]) {
    wrap(obj, n, (o) => function (src, dest) { note(dest, statSize(src)); return inner(o, this, arguments); });
  }
  // fds: remember what each was opened on.
  wrap(fs, 'openSync', (o) => function (p) { const fd = o.apply(this, arguments); fdPath.set(fd, String(p)); return fd; });
  wrap(fs, 'open', (o) => function (p, ...rest) {
    const cb = rest[rest.length - 1];
    if (typeof cb === 'function') rest[rest.length - 1] = (err, fd) => { if (!err) fdPath.set(fd, String(p)); cb(err, fd); };
    return o.call(this, p, ...rest);
  });
  for (const n of ['write', 'writeSync']) {
    wrap(fs, n, (o) => function (fd, data, a, b) {
      note(fd, typeof data === 'string' ? sizeOf(data, typeof b === 'string' ? b : 'utf8') : (Number.isInteger(b) ? b : sizeOf(data)));
      return inner(o, this, arguments);
    });
  }
  for (const n of ['writev', 'writevSync']) wrap(fs, n, (o) => function (fd, bufs) { note(fd, sizeOf(bufs)); return inner(o, this, arguments); });
  // FileHandle: its prototype, from a handle opened once on this file itself.
  try {
    const fh = await P.open(new URL(import.meta.url), 'r');
    const FH = Object.getPrototypeOf(fh);
    await fh.close();
    wrap(P, 'open', (o) => async function (p) { const h = await o.apply(this, arguments); try { fdPath.set(h.fd, p && p.href ? p.pathname : String(p)); } catch { /* */ } return h; });
    for (const n of ['writeFile', 'appendFile']) wrap(FH, n, (o) => function (data, opts) { note(this.fd, sizeOf(data, opts)); return inner(o, this, arguments); });
    wrap(FH, 'write', (o) => function (data, a, b) {
      note(this.fd, typeof data === 'string' ? sizeOf(data, typeof b === 'string' ? b : 'utf8') : (Number.isInteger(b) ? b : sizeOf(data)));
      return inner(o, this, arguments);
    });
    wrap(FH, 'writev', (o) => function (bufs) { note(this.fd, sizeOf(bufs)); return inner(o, this, arguments); });
  } catch { /* FileHandle not reachable: the rest still counts */ }
  // createWriteStream writes through fs.open / fs.write (patched above), so it is counted there.
  syncBuiltinESMExports();

  const every = Number(process.env.CURATOR_WRITE_COUNTER_MS) || 2000;
  const t = setInterval(flush, every);
  if (t.unref) t.unref();
  process.on('exit', flush);
  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => { flush(); process.exit(0); });
}
