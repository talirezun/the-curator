// src/brain/needs-summary.js — M5: Agents' brain needs for Home, computed in
// the BACKGROUND and kept, so Home's count never depends on whether a project
// page was opened.
//
//   · The check is the project page's own (the compute function the route
//     hands in: setup.js `projectNeedsFor`) — free and local, no paid call.
//   · ≤ 1 run per MIN_INTERVAL_MS (5 min); a request NEVER waits for a run: it
//     answers with what is kept (possibly nothing yet, `computing: true`) and
//     starts a run when the kept answer is older than the interval.
//   · Projects are read one at a time, newest save first, at most MAX_PROJECTS.
//   · Memory only; nothing is written, nothing leaves this computer.

export const MIN_INTERVAL_MS = 5 * 60 * 1000;
export const MAX_PROJECTS = 12;

export function createNeedsSummary({ listProjects, compute, now = () => Date.now(), minIntervalMs = MIN_INTERVAL_MS, maxProjects = MAX_PROJECTS } = {}) {
  let kept = new Map();      // `${domain}/${project}` → { slug, domain, needs, checkedAt }
  let lastRunAt = -Infinity;
  let running = null;

  async function run() {
    lastRunAt = now();
    let rows = [];
    try { rows = (await listProjects()) || []; } catch { rows = []; }
    rows = rows.slice().sort((a, b) => String(b.lastWriteAt || '').localeCompare(String(a.lastWriteAt || ''))).slice(0, maxProjects);
    const next = new Map();
    for (const r of rows) {
      let needs = null;
      try { needs = await compute(r.domain, r.project); } catch { needs = null; }
      const key = `${r.domain}/${r.project}`;
      if (needs === null) { if (kept.has(key)) next.set(key, kept.get(key)); continue; }   // a failed check keeps the last answer
      next.set(key, { slug: r.project, domain: r.domain, needs, checkedAt: new Date(now()).toISOString() });
    }
    kept = next;
  }

  /** Start a run when due; never awaited by a request. */
  function poke() {
    if (running || now() - lastRunAt < minIntervalMs) return running !== null;
    running = run().catch(() => {}).finally(() => { running = null; });
    return true;
  }

  function read() {
    const computing = poke();
    return { ok: true, computing, projects: [...kept.values()] };
  }

  return { read, poke, whenIdle: () => running || Promise.resolve(), _reset() { kept = new Map(); lastRunAt = -Infinity; } };
}
