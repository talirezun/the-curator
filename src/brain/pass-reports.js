/**
 * src/brain/pass-reports.js — per-project cloud pass report and Home needs rows.
 *
 * No console output. Never throws outward.
 */

import { loadLaneView } from './lane-read.js';
import { readWorkersFile } from './workers-file.js';
import { harnessRowLabel } from './harness-names.js';
import { parseIsoMs, passItemsOf } from './workers.js';
import { passView, homeWords } from '../public/next/shared/pass-view.js';

function defaultLabelOf(id) {
  if (!id || typeof id !== 'string') return null;
  return harnessRowLabel(id) || id;
}

function latestMsOf(w) {
  const h = parseIsoMs(w.heard);
  const e = w.ended && typeof w.ended === 'object' ? parseIsoMs(w.ended.at) : null;
  const s = parseIsoMs(w.started);
  let best = -Infinity;
  if (h !== null && h > best) best = h;
  if (e !== null && e > best) best = e;
  if (best === -Infinity && s !== null) best = s;
  return best;
}

/**
 * Read every agent's `workers.json` for `(domain, project)` in parallel and
 * collapse pass-tracked workers into `{ repository, by, items }`. Never throws.
 */
export async function passReport(domain, project, { agents, tasks, repository, now = Date.now(), labelOf, readWorkers = readWorkersFile } = {}) {
  const repoOut = repository || null;
  try {
    const labelFn = typeof labelOf === 'function'
      ? (id) => (id ? (labelOf(id) || null) : null)
      : defaultLabelOf;

    const validAgents = [];
    const seen = new Set();
    for (const a of Array.isArray(agents) ? agents : []) {
      const rawId = a && typeof a.agent === 'string' ? a.agent : '';
      const slash = rawId.lastIndexOf('/');
      // Require exactly one '/' with non-empty scope and machine.
      if (slash <= 0 || slash !== rawId.indexOf('/') || slash === rawId.length - 1) continue;
      const scope = rawId.slice(0, slash);
      const machine = rawId.slice(slash + 1);
      const key = `${scope}\0${machine}`;
      if (seen.has(key)) continue;
      seen.add(key);
      validAgents.push({ scope, machine, harness: typeof a.harness === 'string' && a.harness ? a.harness : null });
    }

    if (!validAgents.length) return { repository: repoOut, by: null, items: [] };

    let view = null;
    try { view = await loadLaneView(); } catch { view = null; }

    const reads = await Promise.all(validAgents.map(async (ag) => {
      try {
        const res = await readWorkers(domain, { project, scope: ag.scope, machine: ag.machine, view });
        return { ag, res };
      } catch {
        return { ag, res: null };
      }
    }));

    const taskStateById = new Map();
    for (const t of Array.isArray(tasks) ? tasks : []) {
      if (t && typeof t.id === 'string' && typeof t.state === 'string') {
        taskStateById.set(t.id, t.state);
      }
    }

    const entries = [];
    const metaByKey = new Map();
    for (const { ag, res } of reads) {
      if (!res || !res.ok || !res.present || !res.file || !Array.isArray(res.file.workers)) continue;
      for (const w of res.file.workers) {
        if (!w || typeof w !== 'object') continue;
        const harnessLabel = w.harness ? labelFn(w.harness) : null;
        const taskState = w.task ? taskStateById.get(w.task) : undefined;
        entries.push({ worker: w, harnessLabel, taskState });
        if (typeof w.pass === 'boolean' && typeof w.id === 'string' && w.id) {
          const key = w.task ? `task:${w.task}` : `id:${w.id}`;
          const latestMs = latestMsOf(w);
          const isEnded = Boolean(w.ended);
          const prev = metaByKey.get(key);
          if (!prev || latestMs > prev.latestMs || (latestMs === prev.latestMs && isEnded && !prev.isEnded)) {
            metaByKey.set(key, { latestMs, isEnded, agentHarness: ag.harness });
          }
        }
      }
    }

    const items = passItemsOf(entries, now);
    let by = null;
    let newestMs = -Infinity;
    for (const item of items) {
      const key = item.task ? `task:${item.task}` : `id:${item.id}`;
      const meta = metaByKey.get(key);
      if (!meta) continue;
      if (meta.latestMs > newestMs || (meta.latestMs === newestMs && !by && meta.agentHarness)) {
        newestMs = meta.latestMs;
        by = meta.agentHarness ? labelFn(meta.agentHarness) : null;
      }
    }

    return { repository: repoOut, by, items };
  } catch {
    return { repository: repoOut, by: null, items: [] };
  }
}

/**
 * Pure: Home "Needs you" rows for projects that have at least one open cloud
 * pass item. `check` (pass-check.js passForHome): what the last look at GitHub saw.
 * With it the row says what the project's page says, and is not there when nothing is out.
 */
export function passRows(projects) {
  const out = [];
  for (const p of Array.isArray(projects) ? projects : []) {
    if (!p || typeof p.domain !== 'string' || !p.domain || typeof p.project !== 'string' || !p.project) continue;
    const cloudOpen = (Array.isArray(p.items) ? p.items : []).filter(
      (it) => it && it.open === true && it.place === 'cloud',
    );
    const n = cloudOpen.length;
    if (!n) continue;
    const check = p.check && (p.check.state === 'checked' || (Array.isArray(p.check.ended) && p.check.ended.length)) ? p.check : null;
    const view = check ? passView({ check, report: { items: p.items }, tasks: p.tasks }) : null;
    const words = view && view.out ? homeWords(view.counts) : '';
    if (view && !words) continue;

    let minMs = Infinity;
    const ids = [];
    for (const it of cloudOpen) {
      if (typeof it.task === 'string' && it.task) ids.push(it.task);
      const sMs = parseIsoMs(it.sentAt);
      const tMs = parseIsoMs(it.takenAt);
      if (sMs !== null && sMs < minMs) minMs = sMs;
      if (tMs !== null && tMs < minMs) minMs = tMs;
    }

    out.push({
      kind: 'pass',
      key: `pass:${p.domain}/${p.project}`,
      level: 'amber',
      title: p.project,
      ...(view ? { words } : {}),
      detail: view ? words : n === 1 ? '1 task is in the cloud' : `${n} tasks are in the cloud`,
      domain: p.domain,
      project: p.project,
      ids,
      count: view ? view.out : n,
      since: Number.isFinite(minMs) && !(view && !view.counts.cloud) ? new Date(minMs).toISOString() : null,
      repository: p.repository || null,
      hasPlan: p.hasPlan === true,
      fix: { kind: 'pass-back', label: 'Bring it back', target: { domain: p.domain, project: p.project } },
    });
  }
  return out;
}
