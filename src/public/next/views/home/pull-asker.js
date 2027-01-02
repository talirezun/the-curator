// views/home/pull-asker.js — PRO'S HOME: asking GitHub for merge PRs and cloud work (v4.26.0, v4.27.0).
// DOM-FREE, PURE factory. No clock, no timer, no globals.

export const HOME_PULL_CAP = 5;

/** Distinct projects to ask GitHub about: merge PRs first, then cloud work (pass with repository, asks, stuck), in row order. */
export function mergeProjectsOf(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const out = [];
  const seen = new Set();
  const add = (r) => {
    const t = r.fix && r.fix.target && typeof r.fix.target === 'object' ? r.fix.target : {};
    const domain = typeof r.domain === 'string' && r.domain ? r.domain : (typeof t.domain === 'string' ? t.domain : '');
    const project = typeof r.project === 'string' && r.project ? r.project : (typeof t.project === 'string' ? t.project : '');
    const key = domain + '/' + project;
    if (!domain || !project || seen.has(key)) return;
    seen.add(key);
    out.push({ domain, project, key });
  };
  for (const r of list) {
    if (!r || r.kind !== 'tasks' || !Array.isArray(r.tasks)) continue;
    if (!r.tasks.some((x) => x && x.why === 'merge' && x.pr === true)) continue;
    add(r);
  }
  for (const r of list) {
    if (!r) continue;
    if (r.kind === 'asks' || r.kind === 'stuck' || (r.kind === 'pass' && typeof r.repository === 'string' && r.repository.trim())) add(r);
  }
  return out;
}

/**
 * Ask GitHub for up to `cap` projects (merge PRs and cloud work) per look, rotating
 * least-recently-asked first, keeping `dirty` across hides/failures, and coalescing re-looks during a round.
 */
export function createPullAsker({ ask, readRows, rowsNow, canAsk, onRows, cap = HOME_PULL_CAP } = {}) {
  const maxCap = Number.isInteger(cap) && cap > 0 ? cap : HOME_PULL_CAP;
  const askedAt = new Map();
  let seq = 0;
  let wanted = false;
  let running = false;
  let dirty = false;
  let active = null;

  const allowed = () => {
    try { return Boolean(canAsk && canAsk()); } catch { return false; }
  };
  const currentRows = () => {
    try { const r = rowsNow ? rowsNow() : null; return Array.isArray(r) ? r : null; } catch { return null; }
  };

  async function oneRound(rows) {
    const batch = mergeProjectsOf(rows)
      .map((p, idx) => ({ ...p, idx, rank: askedAt.get(p.key) || 0 }))
      .sort((a, b) => (a.rank - b.rank) || (a.idx - b.idx))
      .slice(0, maxCap);

    for (const p of batch) {
      if (!allowed()) return;
      askedAt.set(p.key, ++seq);
      try {
        const j = await ask(p.domain, p.project);
        if (j && j.ok === true && j.changed === true) dirty = true;
      } catch { /* the page stays as it is */ }
    }

    if (!dirty || !allowed()) return;
    let next = null;
    try { next = await readRows(); } catch { next = null; }
    if (!Array.isArray(next) || !allowed()) return;
    dirty = false;
    try { await onRows(next); } catch { /* the page stays as it is */ }
  }

  function again() {
    wanted = true;
  }

  function look() {
    if (running) return active || Promise.resolve();
    if (!wanted || !allowed() || !currentRows()) return Promise.resolve();
    running = true;
    active = (async () => {
      try {
        while (wanted) {
          if (!allowed()) break;
          const rows = currentRows();
          if (!rows) break;
          wanted = false;
          await oneRound(rows);
        }
      } finally {
        running = false;
        active = null;
      }
    })();
    return active;
  }

  return { look, again };
}
