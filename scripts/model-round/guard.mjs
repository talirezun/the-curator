// guard.mjs — the hard money limit of the test round.
//
// Before every call the DEAREST it could cost is reserved: every character as half a token at the
// upper price tier with a cache write, and the whole answer room as output. If what was spent, what
// is still reserved and this call together could pass the limit, the call is not made. After the
// reply its real usage replaces the reservation. No usage came back (a broken line, a refused call
// after it was sent) = the reservation stays spent: the ledger may say more than the bill, never less.
//
// A provider that bills more than the whole reservation (thinking outside the answer room) is
// reserved for at that rate from its next call on, and the last twentieth of the limit is never
// planned. So the round ends BEFORE the limit, not at it.
//
// THE LEDGER IS A FILE. A line stands in it, on the disk, BEFORE a call is sent, and a second one
// after it. A round that starts again (a crash, a restart, a power cut) begins with what the file
// says: a call without its second line counts at its dearest. A ledger that cannot be read or
// written means no call. One round at a time: a lock beside it, taken over only from a process
// that is gone.

import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import path from 'node:path';

export const ROUND_MAX_USD = 10; // the owner's yes, 2026-12-23. No flag raises it.

export class RoundLimit extends Error {
  constructor(message, scope) { super(message); this.name = 'RoundLimit'; this.code = 'ROUND_LIMIT'; this.scope = scope; this.curatorDeterministic = true; }
}

const amount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const empty = () => ({ spent: 0, byModel: new Map(), over: new Map(), calls: 0, notes: [], torn: false });

/** What a ledger already holds. Throws when it cannot be read whole: then nobody knows what was spent. */
export function readLedger(file) {
  const out = empty();
  if (!existsSync(file)) return out;
  const lines = readFileSync(file, 'utf8').split('\n');
  const open = new Map();
  const damaged = (i) => new Error(`The ledger of this round is damaged (line ${i + 1} of ${file}). What was spent is not known, so nothing is sent.`);
  const add = (name, usd) => { out.spent += usd; out.byModel.set(name, (out.byModel.get(name) || 0) + usd); };
  lines.forEach((l, i) => {
    if (!l) return;
    let x = null;
    try { x = JSON.parse(l); } catch {
      // Half a line: the power went while it was written. Half an "open" = the call was not sent yet; half a
      // "close" = its "open" still counts at its dearest. Only as the last line, or marked by the next start.
      const next = lines[i + 1];
      if (i === lines.length - 1) { out.torn = true; return; }
      if (next === '{"k":"torn"}') return;
      throw damaged(i);
    }
    if (x.k === 'open' && amount(x.worst) && Number.isInteger(x.n) && !open.has(x.n)) { open.set(x.n, x); out.calls = Math.max(out.calls, x.n); }
    else if (x.k === 'close' && amount(x.usd) && open.has(x.n)) {
      const o = open.get(x.n);
      open.delete(x.n);
      add(o.for, x.usd);
      if (x.usd > o.worst) out.over.set(o.model, (out.over.get(o.model) || 1) * (x.usd / o.worst) * 1.05);
    } else if (x.k === 'note') out.notes.push(x);
    else if (x.k !== 'refused' && x.k !== 'torn') throw damaged(i);
  });
  for (const o of open.values()) add(o.for, o.worst);
  return out;
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function takeLock(file) {
  for (let i = 0; i < 2; i++) {
    try { const fd = openSync(file, 'wx', 0o600); writeSync(fd, String(process.pid)); closeSync(fd); return; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    const pid = Number(readFileSync(file, 'utf8'));
    if (!(pid > 0) || alive(pid)) throw new Error(`This round is already running (process ${pid || 'unknown'}, lock ${file}). Nothing was sent.`);
    unlinkSync(file);
  }
  throw new Error('The lock of this round could not be taken. Nothing was sent.');
}

/** rates(model) → { input, output } per million at the dearest tier, or null (then no call is made). price(model, usage) → USD | null */
export function createGuard({ limitUsd = ROUND_MAX_USD, perModelUsd = Infinity, rates, price, ledger = null }) {
  if (!(limitUsd > 0) || limitUsd > ROUND_MAX_USD) throw new Error(`The limit must be above $0 and at most $${ROUND_MAX_USD}.`);
  const lock = ledger ? ledger + '.lock' : null;
  let had = empty();
  let fd = null;
  if (ledger) {
    mkdirSync(path.dirname(ledger), { recursive: true });
    takeLock(lock);
    try {
      had = readLedger(ledger);
      fd = openSync(ledger, 'a', 0o600);
      if (had.torn) writeSync(fd, '\n{"k":"torn"}\n');
    } catch (e) { unlinkSync(lock); throw e; }
  }
  let spent = had.spent; let reserved = 0; let calls = had.calls; let refused = 0;
  const { byModel, over } = had; // over: model → how much more than its reservation a call once used (1 = never)
  const usable = limitUsd * 0.95; // the last twentieth is never planned: one reply that used more than it could stays inside the limit
  let allowed = null; let label = '';
  const worst = ({ model, promptChars, maxTokens }) => {
    const r = rates(model);
    if (!r || !(r.input > 0) || !(r.output > 0) || !(maxTokens > 0)) return null;
    return ((promptChars / 2 / 1e6) * r.input * 1.25 + (maxTokens / 1e6) * r.output) * (over.get(model) || 1);
  };
  /** On the disk before it returns, or it throws. */
  const write = (o) => {
    if (!ledger) return;
    if (fd === null) throw new Error('The round has ended: nothing is sent any more.');
    writeSync(fd, JSON.stringify({ at: new Date().toISOString(), for: label, ...o }) + '\n');
    fsyncSync(fd);
  };
  return {
    /** Only these ids may be called from now on; the money counts for `name`. */
    begin(name, ids) { label = name; allowed = new Set(ids); if (!byModel.has(name)) byModel.set(name, 0); },
    open(call) {
      const name = label;
      if (!allowed || !allowed.has(call.model)) { refused++; throw new RoundLimit(`Not part of this round: ${call.model}. Nothing was sent.`, 'model'); }
      const w = worst(call);
      if (w === null) { refused++; throw new RoundLimit(`No price is known for ${call.model}, so its cost cannot be limited. Nothing was sent.`, 'model'); }
      if (spent + reserved + w > usable) { refused++; write({ k: 'refused', model: call.model, worst: w, spent }); throw new RoundLimit(`Stopped before a call that could pass $${limitUsd}: $${spent.toFixed(4)} spent, this call up to $${w.toFixed(4)}.`, 'round'); }
      if ((byModel.get(name) || 0) + w > perModelUsd) { refused++; write({ k: 'refused', model: call.model, worst: w, spent }); throw new RoundLimit(`Stopped before a call that could pass $${perModelUsd} for ${name}.`, 'model'); }
      const n = calls + 1;
      write({ k: 'open', n, model: call.model, worst: w }); // cannot be written = throws = not sent
      reserved += w; calls = n;
      let open = true;
      return { close: (usage) => {
        if (!open) return;
        open = false;
        reserved -= w;
        const real = usage ? price(call.model, usage) : null;
        // A reply that names no tokens says nothing about its cost: a zero is not believed.
        const known = amount(real) && real > 0;
        const cost = known ? real : w;
        spent += cost;
        if (cost > w) over.set(call.model, (over.get(call.model) || 1) * (cost / w) * 1.05);
        byModel.set(name, (byModel.get(name) || 0) + cost);
        write({ k: 'close', n, model: call.model, usd: cost, counted: known ? 'real usage' : 'reserved: no usage came back', usage: usage || null, spent });
      } };
    },
    /** A finished part, kept beside the money: a round that starts again does not pay for it twice. */
    note(o) { write({ k: 'note', ...o }); },
    notes: had.notes,
    before: had.spent,
    end() { if (fd !== null) { closeSync(fd); fd = null; unlinkSync(lock); } },
    state: () => ({ spent, reserved, calls, refused, limitUsd, byModel: Object.fromEntries(byModel) }),
  };
}
