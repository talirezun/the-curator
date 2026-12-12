/**
 * GET /api/setup/connect/overview — Setup's sections, the ONE count.
 *
 * v4.17.0 Phase 0: moved VERBATIM out of routes/setup-connect.js, with no
 * behaviour change, so the overview's owner (package B) and the installer's
 * owner (package I) no longer edit one file. Mounted in server.js at
 * /api/setup/connect BEFORE the setup-connect router (same URL, no client
 * change). The test seams (`__setSetupDeps`) are still setup-connect's: this
 * file reads them through its exported `dep`.
 *
 * `connectWrittenAt` stays importable from here (the installer's checklist
 * route imports it).
 */
import express from 'express';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { getApiKeys, getProjectRepo } from '../brain/config.js';
import { listDomains, getDomainStats, listConversations } from '../brain/files.js';
import * as workingState from '../brain/working-state.js';
import { listHarnesses } from '../brain/harness-adapters.js';
import { STATES } from '../brain/setup-check.js';
import { getSharedBrains } from '../brain/sharedbrain-config.js';
import { readRuns } from '../brain/setup-install/runs.js';
import { projectUseOf, sessionsFromUsage } from '../brain/in-use.js';
import { sessionStampsById } from './mcp-install.js';
import { dep, target, machineRowsFor, badRequest, fail } from './setup-connect.js';

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────
// GET /overview — Setup's sections, the ONE count
// ─────────────────────────────────────────────────────────────────────────

export const section = (id, title, o) => ({ id, title, shown: true, counted: false, state: 'off', items: [], nowYouCan: null, ...o });
export const item = (id, state, simple, pro, act = null) => ({ id, state, words: { simple, pro: pro || simple }, ...(act ? { act } : {}) });

/**
 * v4.16.1 — WHICH PROJECT Setup's Agents' brain section reports on. Pure.
 *   rows       listAllProjects' rows ({domain, project, writtenAt?, lastWriteAt?})
 *   wanted     [domain, project] the person is looking at (Agents' brain ›
 *              project), or null
 *   useByName  projectUseOf's Map (lowercase name → {lastUsedAt}) for this computer
 * → {domain, project, source: 'viewing'|'recent'} | null. A wanted project
 * that is not listed falls back to the most recent; recency is the newer of
 * the project's newest save and the newest call on this computer that named
 * it; a tie keeps the store's order (newest write first).
 */
export function pickSetupProject(rows, { wanted = null, useByName = null } = {}) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.domain === 'string' && typeof r.project === 'string' && r.domain && r.project);
  if (!list.length) return null;
  if (Array.isArray(wanted) && wanted.length === 2) {
    const hit = list.find((r) => r.domain === wanted[0] && r.project === wanted[1]);
    if (hit) return { domain: hit.domain, project: hit.project, source: 'viewing' };
  }
  const t = (v) => { const n = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(n) ? n : -Infinity; };
  let best = null;
  let bestAt = -Infinity;
  for (const r of list) {
    const u = useByName && typeof useByName.get === 'function' ? useByName.get(String(r.project).toLowerCase()) : null;
    const at = Math.max(t(r.writtenAt), t(r.lastWriteAt), u ? t(u.lastUsedAt) : -Infinity, t(r.briefUpdatedAt));
    if (best === null || at > bestAt) { best = r; bestAt = at; }
  }
  return { domain: best.domain, project: best.project, source: 'recent' };
}

/**
 * v4.16.1 — the folder item by the v4.14.2 rule. Pure. `inUse` is
 * true/false/null (null = not known). No item for a knowledge-only project.
 */
export function folderItem({ repo, knowledgeOnly, inUse }) {
  if (knowledgeOnly) return null;
  if (repo) return item('folder', 'ready', 'Project folder set', 'Folder recorded on this computer');
  if (inUse === true) return item('folder', 'needs-you', 'Choose the project’s folder', 'No folder recorded on this computer, and an agent harness uses this project here', { kind: 'folder' });
  return item('folder', 'off', 'Set up later · the project’s folder', 'No folder recorded on this computer; this project is not in use here', { kind: 'folder' });
}

/** This computer's agent sessions from the usage log (the seam `sessions` in tests). Never throws. */
export async function sessionsOfThisComputer() {
  const seamed = dep('sessions');
  if (seamed !== undefined) return Array.isArray(seamed) ? seamed : [];
  try {
    const { readUsageLinesUnion } = await import('../brain/mcp-usage.js');
    return sessionsFromUsage(await readUsageLinesUnion());
  } catch { return []; }
}

/**
 * Is this project in use on THIS computer, by its own evidence only (the
 * v4.14.2 rule, routes/setup.js attachInUse): a call that named it within
 * 14 days, or a save of it from this computer within 30 days. An open
 * connection or a harness added here proves nothing about one project.
 * true / false; null when it could not be read. Never throws.
 */
export async function projectInUseHere(domain, project, { sessions, pairs, now }) {
  const seamed = dep('projectUse');
  if (seamed !== undefined) return typeof seamed === 'function' ? seamed(domain, project) : !!(seamed && seamed[`${domain}/${project}`]);
  try {
    let ids = [];
    try {
      const { localInstallsHere, machineFacts } = await import('../brain/installs.js');
      ids = machineFacts(await localInstallsHere()).ids || [];
    } catch { ids = []; }
    try { const own = workingState.machineId(); if (own && !ids.includes(own)) ids.push(own); } catch { /* none */ }
    // v4.16.1b: the SAME function Home and the project page use (setup.js
    // attachInUse, ONE rule) — only a session or save credited to a LISTED
    // harness counts. Every known harness plus the two Claude rows is listed.
    const { attachInUse } = await import('./setup.js');
    const result = { tools: [...new Set([...listHarnesses(), 'claude-desktop', 'claude-code'])].map((id) => ({ id })), toFix: [] };
    await attachInUse({ project, pairs, machineIds: ids, result, facts: { sessions: sessions || [], open: [], connected: [] }, now });
    return !!(result.projectUse && result.projectUse.inUse);
  } catch { return null; }
}

/**
 * When Setup last wrote this harness's my-curator entry on this computer (the
 * newest apply run, not undone, that wrote an `mcp` item for it), as epoch ms,
 * else null. "Connected" is the same fact in the overview and the checklist
 * (contract §3.7): after a Connect run, only a session AFTER this time counts;
 * a harness connected before Setup (no such run) counts on any session.
 */
export function connectWrittenAt(harnessId) {
  let rows;
  try { rows = readRuns().rows; } catch { return null; }
  const undone = new Set(rows.filter((r) => r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  let best = null;
  for (const r of rows) {
    if (r.kind !== 'apply' || undone.has(r.runId)) continue;
    const wrote = (r.items || []).some((it) => it && it.part === 'mcp' && it.harness === harnessId && (it.outcome === 'written' || it.outcome === 'created'));
    const at = Date.parse(r.at);
    if (wrote && Number.isFinite(at) && (best === null || at > best)) best = at;
  }
  return best;
}

export async function agentLinkSeen(rows) {
  let looked = false;
  for (const r of rows) {
    for (const f of r.files || []) {
      if (!f || !f.present || !f.file) continue;
      try {
        const st = statSync(f.file);
        if (!st.isFile() || st.size > 4 * 1024 * 1024) continue;
        looked = true;
        if (/agentlink/i.test(readFileSync(f.file, 'utf8'))) return true;
      } catch { /* unreadable → not looked */ }
    }
  }
  return looked ? false : null;
}

router.get('/overview', async (req, res) => {
  const extra = Object.keys(req.query).filter((k) => !['agentsOnly', 'project'].includes(k));
  if (extra.length) return badRequest(res, { error: `Unexpected field: ${extra[0]}.` });
  const agentsOnly = req.query.agentsOnly === '1' || req.query.agentsOnly === 'true';
  try {
    const { home } = target();
    const domains = await listDomains().catch(() => []);
    // Get started
    const keys = getApiKeys();
    const hasKey = !!(keys.geminiApiKey || keys.anthropicApiKey || keys.openrouterApiKey);
    const keyOk = hasKey || agentsOnly;
    const dom = domains.length > 0;
    const s1 = section('get-started', 'Get started', {
      counted: true,
      state: dom && keyOk ? 'ready' : 'needs-you',
      items: [
        item('api-key', hasKey ? 'ready' : agentsOnly ? 'off' : 'needs-you', hasKey ? 'API key set' : agentsOnly ? 'Not needed for agents only' : 'Add an API key', hasKey ? 'A key is stored on this computer' : agentsOnly ? 'Agents only: no key needed' : 'No key stored', { kind: 'settings', to: 'models' }),
        item('first-domain', dom ? 'ready' : 'needs-you', dom ? 'You have a domain' : 'Create your first domain', dom ? `${domains.length} domain${domains.length === 1 ? '' : 's'}` : 'No domain yet', { kind: 'domains' }),
      ],
      nowYouCan: dom && keyOk ? { simple: `Now you can add sources to ${domains[0]}.`, pro: `Add sources to ${domains[0]}.` } : null,
    });

    // Your brain
    let pages = 0;
    let conversations = 0;
    for (const d of domains) {
      try { const st = await getDomainStats(d); pages += Number(st && st.pageCount) || 0; } catch { /* unknown */ }
      try { const c = await listConversations(d); conversations += Array.isArray(c) ? c.length : 0; } catch { /* unknown */ }
    }
    // Counted and shown always: a first run reads "0 of 3" (Get started · Your
    // brain · Connect your AI agent), and a section not shown is never needs-you.
    const s2 = section('your-brain', 'Your brain', {
      shown: true, counted: true,
      state: pages > 0 && conversations > 0 ? 'ready' : 'needs-you',
      items: [
        item('first-source', pages > 0 ? 'ready' : 'needs-you', pages > 0 ? 'Your brain has pages' : 'Add your first source', `${pages} page${pages === 1 ? '' : 's'}`, { kind: 'add' }),
        item('ask-map', conversations > 0 ? 'ready' : 'needs-you', conversations > 0 ? 'You have asked your brain' : 'Ask your brain a question', `${conversations} conversation${conversations === 1 ? '' : 's'}`, { kind: 'ask' }),
      ],
      nowYouCan: pages > 0 && conversations > 0 ? { simple: 'Now you can ask your brain and see the pages it read on the Map.', pro: 'Ask, and open the Map.' } : null,
    });

    // Connect your AI agent
    const rows = machineRowsFor(home, '');
    const stamps = dep('usage') || await sessionStampsById();
    const harnessItems = [];
    let proven = null;
    for (const r of rows) {
      const bridgeOk = r.bridge && r.bridge.state === STATES.OK;
      if (!bridgeOk) continue;
      const names = new Set(((r.skills && r.skills.installed) || []).map((s) => (s && (s.name || s.skill)) || s));
      const seenAt = Math.max(stamps.started && stamps.started[r.id] ? Date.parse(stamps.started[r.id]) || 0 : 0, stamps.used && stamps.used[r.id] ? Date.parse(stamps.used[r.id]) || 0 : 0) || null;
      const wroteAt = connectWrittenAt(r.id);
      const sessionSeen = !!seenAt && (wroteAt === null || seenAt > wroteAt);
      const skillsOk = r.id === 'claude-desktop' ? true : names.has('my-curator');
      const ready = sessionSeen && skillsOk;
      if (ready && !proven) proven = r;
      harnessItems.push(item(`harness:${r.id}`, ready ? 'ready' : 'waiting', `${r.label}: ${ready ? 'connected' : sessionSeen ? 'skills not found' : 'waiting for it to start My Curator'}`, `${r.id}: entry ${bridgeOk ? 'present' : 'absent'}, ${sessionSeen ? 'a session was seen' : 'no session yet'}, skills ${skillsOk ? 'found' : 'missing'}`));
    }
    if (!harnessItems.length) harnessItems.push(item('harness', 'needs-you', 'Connect your AI agent', 'No agent harness has a my-curator entry on this computer', { kind: 'connect' }));
    const s3 = section('connect', 'Connect your AI agent', {
      counted: true, state: proven ? 'ready' : 'needs-you', items: harnessItems,
      nowYouCan: proven ? { simple: `Now you can ask ${proven.label} what your brain knows.`, pro: `${proven.id} reads your brain.` } : null,
    });

    // Team's brain
    let memberships = 0;
    try { memberships = getSharedBrains().length; } catch { memberships = 0; }
    const s4 = section('team', 'Team\'s brain', {
      shown: memberships > 0, counted: memberships > 0, state: memberships > 0 ? 'ready' : 'off',
      items: [item('membership', memberships > 0 ? 'ready' : 'off', memberships > 0 ? `${memberships} shared brain${memberships === 1 ? '' : 's'}` : 'Not a member of a Shared Brain yet', `${memberships} connection(s)`, { kind: 'team' })],
      nowYouCan: memberships > 0 ? { simple: 'Now you can send pages to your Shared Brain and get updates.', pro: 'Send and get updates.' } : null,
    });

    // Agents' brain — v4.16.1: the project the person is LOOKING AT (the
    // panel passes Agents' brain › project as ?project=domain/project), else
    // the most recently active one (newest save, or a call that named it on
    // this computer) — never "the first one found" (the owner's check: on
    // Agents' brain › curator the section reported posts/posts).
    const wanted = typeof req.query.project === 'string' && /^[^/]+\/[^/]+$/.test(req.query.project) ? req.query.project.split('/') : null;
    let allRows = [];
    try {
      const lp = dep('projects') !== undefined ? dep('projects') : await workingState.listAllProjects();
      allRows = lp && lp.ok !== false && Array.isArray(lp.projects) ? lp.projects.filter((p) => p && p.domain && p.project) : [];
    } catch { allRows = []; }
    const nowOv = dep('now') ? dep('now') : Date.now();
    const sessionsHere = allRows.length ? await sessionsOfThisComputer() : [];
    const pick = pickSetupProject(allRows, { wanted, useByName: projectUseOf(sessionsHere, { now: nowOv }) });
    let s5;
    if (!pick) {
      s5 = section('agents-brain', 'Agents\' brain', { shown: false, counted: false, state: 'off' });
    } else {
      const pickDomain = pick.domain;
      const pickProject = pick.project;
      let brief = false;
      let foundations = 0;
      let handoff = false;
      try { const b = await workingState.readProjectBrief(pickDomain, pickProject); brief = !!(b && b.ok && b.present && String(b.text || '').trim()); } catch { /* unknown */ }
      try { const f = await workingState.listFoundations(pickDomain, pickProject); foundations = f && f.ok ? Number(f.count) || 0 : 0; } catch { /* unknown */ }
      let pairs = [];
      try { const idx = await workingState.listWorkingScopes(pickDomain, { project: pickProject, withSaveTimes: true }); pairs = idx && idx.ok && Array.isArray(idx.scopes) ? idx.scopes : []; } catch { /* unknown */ }
      handoff = pairs.some((p) => Date.parse(p && (p.writtenAt || p.lastWriteAt)));
      const repo = getProjectRepo(pickDomain, pickProject);
      // The folder, by the v4.14.2 rule (C-3): a need only for a project in
      // use on THIS computer; otherwise "Set up later" (never ◆ / To do); and
      // never for a knowledge-only project (a domain's own project, which has
      // no repository of its own).
      const knowledgeOnly = workingState.isDefaultProject(pickDomain, pickProject);
      const inUse = repo || knowledgeOnly ? null : await projectInUseHere(pickDomain, pickProject, { sessions: sessionsHere, pairs, now: nowOv });
      const folder = folderItem({ repo, knowledgeOnly, inUse });
      const which = pick.source === 'viewing' ? 'the project you are looking at' : 'the most recently active project';
      // v4.16.1: the header follows its rows. A required row that is To do
      // (the folder of a project in use here, the brief) keeps the section
      // To do; "Set up later" and optional rows never block Done.
      const folderBlocks = !!(folder && folder.state === 'needs-you');
      const agentsDone = !!(brief && handoff && !folderBlocks);
      s5 = section('agents-brain', 'Agents\' brain', {
        counted: true, state: agentsDone ? 'ready' : 'needs-you',
        items: [
          item('project', 'ready', `Project ${pickProject}`, `${pickDomain}/${pickProject} · ${which}`),
          ...(folder ? [folder] : []),
          item('brief', brief ? 'ready' : 'needs-you', brief ? 'Brief saved' : 'Write the brief', brief ? 'Brief present' : 'No brief saved yet'),
          item('foundations', foundations > 0 ? 'ready' : 'off', foundations > 0 ? `${foundations} foundation${foundations === 1 ? '' : 's'}` : 'Foundations (optional)', foundations > 0 ? `${foundations} foundation${foundations === 1 ? '' : 's'} listed` : 'No foundations listed'),
          item('handoff', handoff ? 'ready' : 'waiting', handoff ? 'First handoff saved' : 'Not yet · it appears after your agent\'s first save', handoff ? 'A save exists' : 'No save'),
        ],
        nowYouCan: agentsDone ? { simple: 'Now any of your agent harnesses can continue this project.', pro: 'Handoff and brief exist.' } : null,
      });
      s5.project = { domain: pickDomain, project: pickProject, source: pick.source };
    }

    // Messaging (optional): counted only once started — an AgentLink entry seen
    const al = await agentLinkSeen(rows);
    const s6 = section('messaging', 'Messaging', {
      shown: memberships > 0, counted: al === true, state: al === true ? 'ready' : 'off',
      items: [item('messages', al === true ? 'ready' : al === false ? 'off' : 'unknown', al === true ? 'Messages (AgentLink) are connected' : al === false ? 'Messages (AgentLink) not set up' : 'Not checked', al === null ? 'No agent harness file could be read' : `agentlink entry ${al ? 'found' : 'not found'}`)],
      nowYouCan: al === true ? { simple: 'Now your agents can message each other\'s agents.', pro: 'AgentLink entry present.' } : null,
    });

    // Orchestrate: never counted until it ships
    const s7 = section('orchestrate', 'Orchestrate', {
      shown: harnessItems.filter((i) => i.state === 'ready').length >= 2, counted: false, state: 'off',
      items: [item('coming', 'off', 'Coming next', 'Orchestration is not built yet.')],
    });

    const sections = [s1, s2, s3, s4, s5, s6, s7];
    const counted = sections.filter((s) => s.shown && s.counted);
    const ready = counted.filter((s) => s.state === 'ready');
    const next = counted.find((s) => s.state !== 'ready');
    res.json({
      ok: true,
      counted: counted.length,
      ready: ready.length,
      next: next ? next.id : null,
      sections,
      keptAt: null,
      stale: false,
      agentsOnly,
    });
  } catch (e) {
    fail(res, 500, 'plan_failed', { error: e && e.message });
  }
});

export default router;
