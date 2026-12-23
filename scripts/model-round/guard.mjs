// guard.mjs — the hard money limit of the test round.
//
// Before every call the MOST it can cost is reserved: every byte of the text as one token at the
// upper price tier with a cache write, and as output the most this model can write AT ALL (its
// published maximum, thinking included, never less than the room sent with the call). A provider
// that ignores the room we send still cannot pass that. If what was spent, what is reserved and this
// call together could pass the limit, the call is not made. So no single reply can pass it.
//
// After the reply the dearer of two figures counts: its tokens at our prices, and what the provider
// itself says it cost. A call the provider refused (a 4xx answer) cost nothing. A line that broke
// counts in full. A reply that does not say what it used counts in full too, and ends THAT MODEL for the whole
// round, on the disk: it is "not measured" (two such models one after the other end the round, model-test-round.mjs).
// TWO THINGS END THE ROUND AT ONCE, for every model: a price nobody knows, and a reply dearer than was
// possible (then our figures are wrong).
//
// THE LEDGER IS A FILE at one fixed place (LEDGER_DIR, from the user account, not from $HOME). A line
// stands in it, on the disk, BEFORE a call is sent, and a second one after it. A round that starts
// again (a crash, a restart, a power cut) begins with what the file says: a call without its second
// line counts at its dearest. A ledger that cannot be read or written means no call. One round at a
// time: a lock beside it, taken over only from a process that is gone, by one process only.

import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ROUND_MAX_USD = 10; // the owner's yes, 2026-12-23. No flag raises it.
/** From the user account, never from $HOME: another HOME is not another $10. */
export const LEDGER_DIR = path.join(os.userInfo().homedir, '.curator-model-round');

export class RoundLimit extends Error {
  constructor(message, scope) { super(message); this.name = 'RoundLimit'; this.code = 'ROUND_LIMIT'; this.scope = scope; this.curatorDeterministic = true; }
}

const amount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const empty = () => ({ spent: 0, byModel: new Map(), over: new Map(), calls: 0, notes: [], silent: new Set(), torn: false });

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
      if (x.usd > o.worst) out.over.set(o.model, x.usd / o.worst);
      if (/^reserved/.test(x.counted || '') && (x.usage || !x.error)) out.silent.add(o.for);
    } else if (x.k === 'note') out.notes.push(x);
    else if (x.k !== 'refused' && x.k !== 'torn') throw damaged(i);
  });
  for (const o of open.values()) add(o.for, o.worst);
  return out;
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const holder = (file) => { try { return Number(readFileSync(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
function takeLock(file, afterLook) {
  const busy = (pid) => new Error(`This round is already running (process ${pid || 'unknown'}, lock ${file}). Nothing was sent.`);
  try { writeFileSync(file, String(process.pid), { flag: 'wx', mode: 0o600 }); return; } catch (e) { if (e.code !== 'EEXIST') throw e; }
  const pid = holder(file);
  if (pid !== null && (!(pid > 0) || alive(pid))) throw busy(pid);
  if (afterLook) afterLook(); // the suite puts another start exactly here
  // Its process is gone. Two starts may see that at the same moment: only the one that makes this second
  // file may replace the lock, and it looks again first. The lock itself is never deleted and made anew.
  const take = file + '.take';
  try { writeFileSync(take, String(process.pid), { flag: 'wx', mode: 0o600 }); } catch (e) { if (e.code === 'EEXIST') throw new Error(`Another start is taking over this round (${take}). Nothing was sent. If no round runs, delete that file.`); throw e; }
  try {
    const now = holder(file);
    if (now !== null && (!(now > 0) || alive(now))) throw busy(now);
    if (now === null) { try { writeFileSync(file, String(process.pid), { flag: 'wx', mode: 0o600 }); } catch { throw busy(holder(file)); } unlinkSync(take); } else renameSync(take, file);
  } catch (e) { try { unlinkSync(take); } catch { /* already moved */ } throw e; }
}

/**
 * rates(model) → { input, output } per million at the dearest tier, or null (then no call is made).
 * most(model)  → the most output tokens this model can write in one reply, thinking included, or null (then no call is made).
 * price(model, usage) → USD | null
 */
export function createGuard({ limitUsd = ROUND_MAX_USD, perModelUsd = Infinity, rates, price, most = null, ledger = null, afterLook = null }) {
  if (!(limitUsd > 0) || limitUsd > ROUND_MAX_USD) throw new Error(`The limit must be above $0 and at most $${ROUND_MAX_USD}.`);
  const lock = ledger ? ledger + '.lock' : null;
  let had = empty();
  let fd = null;
  if (ledger) {
    mkdirSync(path.dirname(ledger), { recursive: true });
    takeLock(lock, afterLook);
    try {
      had = readLedger(ledger);
      fd = openSync(ledger, 'a', 0o600);
      if (had.torn) writeSync(fd, '\n{"k":"torn"}\n');
    } catch (e) { unlinkSync(lock); throw e; }
  }
  let spent = had.spent; let reserved = 0; let calls = had.calls; let refused = 0;
  const { byModel, silent } = had; // silent: models with a reply that did not say what it used
  let ended = had.over.size ? `a reply in this round's ledger cost more than was possible (${[...had.over.keys()].join(', ')})` : ''; // no call any more, for no model
  const usable = limitUsd * 0.95; // the last twentieth is never planned
  const pending = new Map(); // calls whose reply never came, until the same text gets one
  let allowed = null; let label = '';
  const worst = ({ model, promptChars, promptBytes, maxTokens }) => {
    const r = rates(model);
    const out = most ? most(model) : maxTokens;
    if (!r || !(r.input > 0) || !(r.output > 0) || !(maxTokens > 0) || !(out > 0)) return null;
    // A token is at least one byte; 2,000 more for the frame a provider puts around the text.
    return (((promptBytes ?? promptChars * 4) + 2000) / 1e6) * r.input * 1.25 + (Math.max(maxTokens, out) / 1e6) * r.output;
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
      if (ended) { refused++; throw new RoundLimit(`The round has ended: ${ended}. Nothing was sent.`, 'round'); }
      if (silent.has(name)) { refused++; throw new RoundLimit(`Not measured: a reply for ${name} did not say what it used. Nothing more is sent for it.`, 'model'); }
      if (!allowed || !allowed.has(call.model)) { refused++; throw new RoundLimit(`Not part of this round: ${call.model}. Nothing was sent.`, 'model'); }
      const w = worst(call);
      if (w === null) { refused++; ended = `no price or no longest answer is known for ${call.model}, so its cost cannot be limited`; throw new RoundLimit(`The round has ended: ${ended}. Nothing was sent.`, 'round'); }
      if (spent + reserved + w > usable) { refused++; write({ k: 'refused', model: call.model, worst: w, spent }); throw new RoundLimit(`Stopped before a call that could pass $${limitUsd}: $${spent.toFixed(4)} spent, this call up to $${w.toFixed(4)}.`, 'round'); }
      if ((byModel.get(name) || 0) + w > perModelUsd) { refused++; write({ k: 'refused', model: call.model, worst: w, spent }); throw new RoundLimit(`Stopped before a call that could pass $${perModelUsd} for ${name}.`, 'model'); }
      const n = calls + 1;
      write({ k: 'open', n, model: call.model, worst: w }); // cannot be written = throws = not sent
      reserved += w; calls = n;
      let open = true;
      const text = call.model + '|' + (call.promptBytes ?? call.promptChars);
      return { close: (usage, error = null) => {
        if (!open) return;
        open = false;
        reserved -= w;
        const tokens = usage ? price(call.model, usage) : null;
        const said = usage && amount(usage.reportedUsd) ? usage.reportedUsd : 0;
        // A reply that names no tokens says nothing about its cost: a zero is not believed.
        const known = amount(tokens) && tokens > 0;
        const status = error && [error.status, error.httpStatus].find((x) => Number.isInteger(x));
        const turnedDown = !usage && status >= 400 && status < 500; // answered with a refusal: never ran
        const cost = known ? Math.max(tokens, said) : turnedDown ? 0 : Math.max(w, said);
        if (error && !usage) pending.set(text, (pending.get(text) || 0) + 1); else pending.delete(text);
        spent += cost;
        byModel.set(name, (byModel.get(name) || 0) + cost);
        if (cost > w) ended = `a reply of ${call.model} cost $${cost.toFixed(4)}, more than the $${w.toFixed(4)} that was possible`;
        else if (!known && (usage || !error)) silent.add(name);
        write({ k: 'close', n, model: call.model, usd: cost, ...(amount(tokens) ? { tokensUsd: tokens } : {}), ...(usage && amount(usage.reportedUsd) ? { reportedUsd: said } : {}),
          counted: known ? 'real usage' : turnedDown ? 'refused by the provider' : 'reserved: no usage came back', ...(error ? { error: String(error.code || error.name || 'Error').slice(0, 60), ...(status ? { status } : {}) } : {}), usage: usage || null, spent });
      } };
    },
    /** Calls since the last reset that never got a reply, not even when asked again: what they were part of is not measured. */
    unanswered: () => pending.size,
    forget() { pending.clear(); },
    /** Did a reply for this model come back without saying what it used, now or before a restart? */
    silent: (name) => silent.has(name),
    /** A finished part, kept beside the money: a round that starts again does not pay for it twice. */
    note(o) { write({ k: 'note', ...o }); },
    notes: had.notes,
    before: had.spent,
    end() { if (fd !== null) { closeSync(fd); fd = null; unlinkSync(lock); } },
    state: () => ({ spent, reserved, calls, refused, limitUsd, ended, byModel: Object.fromEntries(byModel) }),
  };
}
