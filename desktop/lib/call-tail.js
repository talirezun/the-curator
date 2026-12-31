/**
 * call-tail.js — tail the end of `.mcp-usage.jsonl` for the newest local agent call.
 *
 * No Electron import, no timer, no file watch. Pure parsing (`newestCallAt`) plus
 * a small reader (`createCallTail`) that reads at most the last TAIL_BYTES of the
 * usage log on demand, one read at a time.
 */

import { open as fsOpen } from 'node:fs/promises';

/** Maximum bytes read from the end of the usage log on each check. */
export const TAIL_BYTES = 16 * 1024;

/**
 * Walk lines from the end and return the ms epoch of the first (newest) line
 * that is an agent's MCP call, or null.
 *
 * A call is a JSON object with: `typeof tool === 'string'`, no `ev`, `ok === true`,
 * `refused !== true`, `via !== 'self-test'`, and a parseable `ts`.
 * Unparseable lines (a half-written last line, or the cut first line when `cut`
 * is true) are skipped. Position decides, not the largest timestamp.
 */
export function newestCallAt(text, { cut = false } = {}) {
  if (typeof text !== 'string' || !text) return null;
  const lines = text.split('\n');
  const first = cut ? 1 : 0;
  for (let i = lines.length - 1; i >= first; i--) {
    const raw = lines[i].trim();
    if (!raw) continue;
    let rec;
    try { rec = JSON.parse(raw); } catch { continue; }
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
    if (typeof rec.tool !== 'string' || !rec.tool) continue;
    if (rec.ev !== undefined) continue;
    if (rec.ok !== true || rec.refused === true || rec.via === 'self-test') continue;
    if (typeof rec.ts !== 'string') continue;
    const at = Date.parse(rec.ts);
    if (Number.isFinite(at)) return at;
  }
  return null;
}

/**
 * Tail reader for the usage log.
 * `check()` reads at most the last TAIL_BYTES of `file` and calls `onCall(at)`
 * when a call is found. One read at a time; a `check()` during a read triggers
 * at most one more read afterwards. Any error is ignored (never throws, never logs).
 */
export function createCallTail({ file, onCall, open = fsOpen }) {
  let stopped = false;
  let inflight = null;
  let again = false;

  async function readOnce() {
    if (stopped || !file) return;
    let fh = null;
    try {
      fh = await open(file, 'r');
      const st = await fh.stat();
      const size = st && typeof st.size === 'number' ? st.size : 0;
      if (size <= 0) return;
      const len = Math.min(size, TAIL_BYTES);
      const pos = size - len;
      const buf = Buffer.allocUnsafe(len);
      let offset = 0;
      while (offset < len) {
        const res = await fh.read(buf, offset, len - offset, pos + offset);
        const bytesRead = res && typeof res.bytesRead === 'number' ? res.bytesRead : 0;
        if (bytesRead <= 0) break;
        offset += bytesRead;
      }
      if (stopped || offset === 0) return;
      const at = newestCallAt(buf.subarray(0, offset).toString('utf8'), { cut: pos > 0 });
      if (!stopped && at !== null && typeof onCall === 'function') {
        try { onCall(at); } catch { /* a painter's fault never escapes */ }
      }
    } catch {
      // missing, just rotated, unreadable: nothing, never throws, never logs
    } finally {
      if (fh) { try { await fh.close(); } catch { /* already closed */ } }
    }
  }

  return {
    check() {
      if (stopped) return Promise.resolve();
      if (inflight) { again = true; return inflight; }
      inflight = (async () => {
        try {
          do {
            again = false;
            await readOnce();
          } while (again && !stopped);
        } finally {
          inflight = null;
        }
      })();
      return inflight;
    },
    stop() {
      stopped = true;
      again = false;
    },
  };
}
