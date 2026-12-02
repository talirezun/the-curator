// views/home/model.js — HOME: what needs me, anywhere (B-18, owner-approved
// 2026-12-02; acceptance picture h1).
//
// A READ-ONLY AGGREGATION of what the app already has on this computer —
// nothing here fetches, and nothing it is given came from a network read:
//   · Your brain    GET /api/domains/stats: each domain's page count, last
//                   addition and its LAST Health scan (health-summary.js: an
//                   issue count, `stale` when the wiki changed after it).
//   · Team's brain  GET /api/sharedbrain/list: pages waiting to send (a local
//                   mtime count) and the last pull's time.
//   · Agents' brain GET /api/memory (the projects) and each project's KEPT
//                   setup reading on this computer (/api/setup/…/last): the
//                   view runs the Projects page's own needsItems/whoResumes
//                   over it and hands this file the result.
//
// DOM-FREE: scripts/test-home.js runs it in plain Node.
//
// ── THE RULES (each pinned by the suite) ────────────────────────────────────
//   · ONE list, each row tagged with its brain, ONE button per row; the FIRST
//     row's button is the view's one primary (priced when it is a Send).
//   · A count is never invented: a domain never scanned, a project with no
//     kept reading, a pending count that could not be taken — none of them is
//     a need, and none is "fine" either (each card says "not checked").
//   · A Shared Brain copy that is behind is a state, never a need (B-24): no
//     pull ever reaches Needs you, and Home never says "In sync".
//   · Read-only Shared Brain mirrors (`shared-*`) are not Your brain domains.

import { fmtCount, fmtAge } from '../../shared/format.js';
import * as TM from '../team/model.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');

/** The brain order everywhere (B-26). */
export const HOME_BRAINS = Object.freeze(['you', 'team', 'agents']);
export const BRAIN_NAMES = Object.freeze({ you: 'Your brain', team: 'Team’s brain', agents: 'Agents’ brain' });

/** Your brain's domains: not the read-only mirrors, newest addition first. */
export function yourDomains(domains) {
  return (Array.isArray(domains) ? domains : [])
    .filter((d) => d && typeof d.slug === 'string' && d.readonly !== true && !d.slug.startsWith('shared-'))
    .slice()
    .sort((a, b) => String(b.lastIngestDate || '').localeCompare(String(a.lastIngestDate || '')) || String(a.slug).localeCompare(String(b.slug)));
}

/** A domain's health, as far as THIS computer's last scan says. */
export function domainHealth(d) {
  const h = d && d.health && typeof d.health === 'object' ? d.health : null;
  if (!h || num(h.count) === null) return { kind: 'unknown', count: null, word: 'not checked', stale: false };
  if (h.count > 0) return { kind: 'needs-you', count: h.count, word: fmtCount(h.count), stale: h.stale === true, at: h.scannedAt || null };
  if (h.stale === true) return { kind: 'unknown', count: 0, word: 'checked before the last change', stale: true, at: h.scannedAt || null };
  return { kind: 'ready', count: 0, word: 'healthy', stale: false, at: h.scannedAt || null };
}

/**
 * THE NEEDS-YOU LIST. Inputs (all optional; a missing part adds nothing):
 *   o.domains   GET /api/domains/stats rows
 *   o.team      { enabled, connections } (GET /list) or null
 *   o.projects  [{ domain, project, needs: [reason, …] | null, resumes, lastWriteAt }]
 *   o.now
 * Each item: { key, brain, title, detail, fix: { kind, label, paid?, target }, primary }
 * Order: Team's sends first (they are the priced, act-now rows), then Your
 * brain's health, then Agents' brain — the picture's order.
 */
export function homeNeeds(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const out = [];
  const nameOf = (slug) => {
    const d = (Array.isArray(o.domains) ? o.domains : []).find((x) => x && x.slug === slug);
    return d && str(d.displayName) ? d.displayName : slug;
  };
  const team = o.team && o.team.enabled === true && Array.isArray(o.team.connections) ? o.team.connections : [];
  for (const c of team) {
    const s = TM.sendState(c, now);
    if (s.kind !== 'needs-you') continue;
    const from = (Array.isArray(c.local_domains) ? c.local_domains : []).map(nameOf);
    out.push({
      key: 'team:' + c.id, brain: 'team',
      title: fmtCount(s.count) + (s.count === 1 ? ' page is ready to send to ' : ' pages are ready to send to ') + (str(c.label) || 'a Shared Brain'),
      detail: (from.length ? 'from ' + from.join(', ') + ' · ' : '') + TM.SEND_REASON,
      fix: { kind: 'send', label: 'Send ' + fmtCount(s.count), paid: TM.sendPaid(c), target: c.id },
    });
  }
  for (const d of yourDomains(o.domains)) {
    const h = domainHealth(d);
    if (h.kind !== 'needs-you') continue;
    out.push({
      key: 'you:' + d.slug, brain: 'you',
      title: fmtCount(h.count) + (h.count === 1 ? ' health issue waits in ' : ' health issues wait in ') + (str(d.displayName) || d.slug),
      detail: 'Health · checked ' + (fmtAge(h.at, now) || 'earlier') + (h.stale ? ', before the wiki last changed' : ''),
      fix: { kind: 'review', label: 'Review…', target: d.slug },
    });
  }
  for (const p of Array.isArray(o.projects) ? o.projects : []) {
    const needs = Array.isArray(p && p.needs) ? p.needs.filter((x) => typeof x === 'string' && x) : [];
    if (!needs.length) continue;
    out.push({
      key: 'agents:' + p.domain + '/' + p.project, brain: 'agents',
      title: str(p.project) + ': ' + fmtCount(needs.length) + (needs.length === 1 ? ' needs a step before the next session' : ' need a step before the next session'),
      detail: needs.slice(0, 2).join(' · ') + (needs.length > 2 ? ' · and ' + fmtCount(needs.length - 2) + ' more' : ''),
      fix: { kind: 'open', label: 'Open', target: { domain: p.domain, project: p.project } },
    });
  }
  return out.map((it, i) => ({ ...it, primary: i === 0 }));
}

/** The three cards (≤ 3 rows each, the rest counted). */
export function homeCards(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const domains = yourDomains(o.domains);
  const you = domains.map((d) => {
    const h = domainHealth(d);
    const pages = num(d.pageCount);
    return {
      key: d.slug, title: str(d.displayName) || d.slug,
      sub: (pages === null ? '' : fmtCount(pages) + (pages === 1 ? ' page' : ' pages')) + (d.lastIngestDate ? ' · ' + (fmtAge(d.lastIngestDate, now) || '') : ''),
      kind: h.kind, word: h.kind === 'needs-you' ? fmtCount(h.count) : h.kind === 'ready' ? 'Healthy' : 'Not checked',
    };
  });
  const teamOn = o.team && o.team.enabled === true;
  const conns = teamOn && Array.isArray(o.team.connections) ? o.team.connections : [];
  const team = conns.map((c) => {
    const s = TM.sendState(c, now);
    const p = TM.pullState(c, now);
    const role = c && c.read_only === true ? 'reads only' : (c && c.has_admin_token === true ? 'admin' : 'member');
    const from = (Array.isArray(c.local_domains) ? c.local_domains : []).map((slug) => {
      const d = (Array.isArray(o.domains) ? o.domains : []).find((x) => x && x.slug === slug);
      return d && str(d.displayName) ? d.displayName : slug;
    });
    return {
      key: c.id, title: str(c.label) || '(unnamed)',
      sub: role + (from.length && role !== 'reads only' ? ' · from ' + from.join(', ') : ''),
      kind: s.kind === 'needs-you' ? 'needs-you' : p.kind,
      word: s.kind === 'needs-you' ? s.text : p.text,
    };
  });
  const agents = (Array.isArray(o.projects) ? o.projects : []).map((p) => {
    const needs = Array.isArray(p.needs) ? p.needs.length : null;
    return {
      key: p.domain + '/' + p.project, title: str(p.project),
      sub: p.lastWriteAt ? 'saved ' + (fmtAge(p.lastWriteAt, now) || '') : 'no save yet',
      kind: needs === null ? 'unknown' : needs > 0 ? 'needs-you' : p.resumes ? 'ready' : 'off',
      word: needs === null ? 'Not checked here' : needs > 0 ? fmtCount(needs) + (needs === 1 ? ' needs a step' : ' need a step') : p.resumes ? 'Resumes' : 'No harness resumes',
      target: { domain: p.domain, project: p.project },
    };
  });
  const cap = (rows) => ({ rows: rows.slice(0, 3), more: Math.max(0, rows.length - 3) });
  return {
    you: { ...cap(you), empty: 'No domain yet' },
    team: { ...cap(team), empty: teamOn ? 'You’re in no Shared Brain yet' : 'Shared Brain is off on this computer' },
    agents: { ...cap(agents), empty: 'No project yet' },
  };
}

/** The header's one sentence: where the knowledge lives, the backup, the count. */
export function homeSentence(o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const bits = [];
  bits.push(str(o.folder) ? 'Plain markdown in ' + o.folder : 'Plain markdown, yours');
  const s = o.sync;
  if (s && s.configured === true && s.lastSync) bits.push('backed up ' + (fmtAge(s.lastSync, now) || 'earlier'));
  else if (s && s.configured === true) bits.push('backup set up, not run yet');
  else if (s && s.configured === false) bits.push('no backup set up');
  return bits.join(' · ');
}

/** The Pro flow "how your knowledge moves" (B-18: Pro only). */
export function homeFlow(o = {}) {
  const domains = yourDomains(o.domains).length;
  const conns = o.team && o.team.enabled === true && Array.isArray(o.team.connections) ? o.team.connections.length : 0;
  const projects = Array.isArray(o.projects) ? o.projects.length : 0;
  const waiting = (o.team && Array.isArray(o.team.connections) ? o.team.connections : [])
    .reduce((n, c) => { const s = TM.sendState(c); return s.kind === 'needs-you' ? n + s.count : n; }, 0);
  return {
    label: 'How your knowledge moves',
    nodes: [
      { id: 'you', col: 0, row: 0.5, title: BRAIN_NAMES.you, sub: fmtCount(domains) + (domains === 1 ? ' domain' : ' domains'), brain: 'you' },
      { id: 'team', col: 1, row: 0, title: BRAIN_NAMES.team, sub: fmtCount(conns) + (conns === 1 ? ' Shared Brain' : ' Shared Brains'), brain: 'team' },
      { id: 'agents', col: 1, row: 1, title: BRAIN_NAMES.agents, sub: fmtCount(projects) + (projects === 1 ? ' project' : ' projects'), brain: 'agents' },
    ],
    edges: [
      { from: 'you', to: 'team', verb: 'sends to', what: 'to send', waiting: conns ? waiting : undefined },
      { from: 'you', to: 'agents', verb: 'is read by' },
    ],
  };
}
