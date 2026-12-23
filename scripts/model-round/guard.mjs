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

import { appendFileSync } from 'node:fs';

export const ROUND_MAX_USD = 10; // the owner's yes, 2026-12-23. No flag raises it.

export class RoundLimit extends Error {
  constructor(message, scope) { super(message); this.name = 'RoundLimit'; this.code = 'ROUND_LIMIT'; this.scope = scope; this.curatorDeterministic = true; }
}

/** rates(model) → { input, output } per million at the dearest tier, or null (then no call is made). price(model, usage) → USD | null */
export function createGuard({ limitUsd = ROUND_MAX_USD, perModelUsd = Infinity, rates, price, log = null }) {
  if (!(limitUsd > 0) || limitUsd > ROUND_MAX_USD) throw new Error(`The limit must be above $0 and at most $${ROUND_MAX_USD}.`);
  let spent = 0; let reserved = 0; let calls = 0; let refused = 0;
  const byModel = new Map();
  const usable = limitUsd * 0.95; // the last twentieth is never planned: one reply that used more than it could stays inside the limit
  let allowed = null; let label = '';
  const over = new Map(); // model → how much more than its reservation a call once used (1 = never)
  const worst = ({ model, promptChars, maxTokens }) => {
    const r = rates(model);
    if (!r || !(r.input > 0) || !(r.output > 0) || !(maxTokens > 0)) return null;
    return ((promptChars / 2 / 1e6) * r.input * 1.25 + (maxTokens / 1e6) * r.output) * (over.get(model) || 1);
  };
  const write = (o) => { if (log) appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), for: label, ...o }) + '\n'); };
  return {
    /** Only these ids may be called from now on; the money counts for `name`. */
    begin(name, ids) { label = name; allowed = new Set(ids); if (!byModel.has(name)) byModel.set(name, 0); },
    open(call) {
      const name = label;
      if (!allowed || !allowed.has(call.model)) { refused++; throw new RoundLimit(`Not part of this round: ${call.model}. Nothing was sent.`, 'model'); }
      const w = worst(call);
      if (w === null) { refused++; throw new RoundLimit(`No price is known for ${call.model}, so its cost cannot be limited. Nothing was sent.`, 'model'); }
      if (spent + reserved + w > usable) { refused++; write({ refused: call.model, worst: w, spent }); throw new RoundLimit(`Stopped before a call that could pass $${limitUsd}: $${spent.toFixed(4)} spent, this call up to $${w.toFixed(4)}.`, 'round'); }
      if ((byModel.get(name) || 0) + w > perModelUsd) { refused++; write({ refused: call.model, worst: w, model: name }); throw new RoundLimit(`Stopped before a call that could pass $${perModelUsd} for ${name}.`, 'model'); }
      reserved += w; calls++;
      let open = true;
      return { close: (usage) => {
        if (!open) return;
        open = false;
        reserved -= w;
        const real = usage ? price(call.model, usage) : null;
        const cost = typeof real === 'number' && Number.isFinite(real) && real >= 0 ? real : w;
        spent += cost;
        if (cost > w) over.set(call.model, (over.get(call.model) || 1) * (cost / w) * 1.05);
        byModel.set(name, (byModel.get(name) || 0) + cost);
        write({ model: call.model, usd: cost, counted: real === null ? 'reserved: no usage came back' : 'real usage', usage: usage || null, spent });
      } };
    },
    state: () => ({ spent, reserved, calls, refused, limitUsd, byModel: Object.fromEntries(byModel) }),
  };
}
