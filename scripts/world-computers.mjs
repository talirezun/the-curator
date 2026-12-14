#!/usr/bin/env node
/**
 * world-computers.mjs — TWO OR THREE ISOLATED "COMPUTERS" on this one machine,
 * each a real Curator server, sharing ONE local bare git repository as their
 * Backup remote and ONE local Shared Brain folder. A library (for the e2e
 * harnesses) and a CLI (for a person who wants to click around).
 *
 *   node scripts/world-computers.mjs up [--computers 2|3] [--base <empty dir>] [--keep]
 *        builds the world, starts one server per computer, prints the URLs and
 *        keeps running until Ctrl-C / SIGTERM / `down` (then it stops the
 *        servers and deletes the world unless --keep).
 *   node scripts/world-computers.mjs down [--base <dir>]
 *        stops the world started by `up` (the last one, or the one at --base)
 *        and deletes its folder. Signals ONLY the pids `up` recorded, and only
 *        after checking each one is still a `src/server.js` of this world.
 *
 * EACH COMPUTER is a set of throwaway folders under the world's base:
 *   <key>/domains    its knowledge folder (CURATOR_TEST_DOMAINS_DIR)
 *   <key>/userdata   its user data (CURATOR_TEST_USER_DATA_DIR): settings with
 *                    its own computer name and a FAKE API key, its install id
 *                    and machine id files (`.curator-install-id`,
 *                    `.curator-machine-id` — the store's machine segment
 *                    `<host-slug>-<install-id>` is read from the latter, so no
 *                    real host name is used), its sync git dir, a usage log, an
 *                    empty process-list stub (never the real `ps`)
 *   <key>/home       its FAKE HOME (HOME, CURATOR_TEST_INSTALL_HOME,
 *                    CURATOR_TEST_SETUP_HOME): the agent harness settings
 *                    files that make Setup see a harness connected here or not
 * Shared by all:
 *   github.git       a LOCAL bare repository: every computer's Backup remote
 *                    (`origin` of its sync git dir; no network)
 *   sbstore/         the "Lab Notes" Shared Brain's LOCAL storage folder
 *   repos/<key>/<project>  project folders (temp git repos) with CLAUDE.md /
 *                    AGENTS.md carrying the CURRENT instruction block, an OLDER
 *                    known block, or none
 *
 * THE DATA (synthetic; no real name, path or account):
 *   Two domains (early-computing, night-sky; scripts/demo-domain.mjs) and five
 *   projects: early-computing/{exhibit-site, lecture-series, engine-sim},
 *   night-sky/{star-atlas, observing-log}, with briefs and foundations.
 *   Handoffs under the scopes "claude-code", "antigravity" and "opencode",
 *   written by the store on the computer that made them (store-ops.mjs).
 *     A "Studio Mac"     (demo-mac-4d3e2f)      Claude Code + Antigravity connected;
 *                        folders: exhibit-site (current block), engine-sim (no block)
 *     B "Travel MacBook" (travel-macbook-7b2e20) OpenCode + Claude Code connected;
 *                        folders: exhibit-site (OLDER block), star-atlas (current)
 *     C "Office iMac"    (office-imac-9c3f30)    nothing connected, no folders
 *   Each computer backed up once, in order A → B → C, so A is behind GitHub by
 *   B's (and C's) saves and B by C's: Back up now has something to bring in.
 *   Shared Brain "Lab Notes" (local storage): A is its admin with
 *   early-computing; B a member with night-sky; C not a member.
 *
 * Library:
 *   buildComputers(base, { computers, now }) → world (folders written, nothing running)
 *   startComputers(world) → servers [{ key, name, origin, port, child, log() }]
 *   stopComputers(servers)
 *   COMPUTERS, PROJECTS, DOMAINS — the data table above.
 */
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(REPO, 'scripts', 'fixtures', 'world-computers');
const MIN = 60_000, HR = 60 * MIN, DAY = 24 * HR;
const iso = (ms) => new Date(ms).toISOString();

export const DOMAINS = Object.freeze(['early-computing', 'night-sky']);
export const COMPUTERS = Object.freeze([
  Object.freeze({ key: 'a', name: 'Studio Mac', id: '4d3e2f', machine: 'demo-mac-4d3e2f' }),
  Object.freeze({ key: 'b', name: 'Travel MacBook', id: '7b2e20', machine: 'travel-macbook-7b2e20' }),
  Object.freeze({ key: 'c', name: 'Office iMac', id: '9c3f30', machine: 'office-imac-9c3f30' }),
]);
/** The five projects and, per computer, what its folder holds ('current' | 'older' | 'none' = a folder with no block | absent = no folder). */
export const PROJECTS = Object.freeze([
  Object.freeze({ domain: 'early-computing', project: 'exhibit-site', folder: { a: 'current', b: 'older' } }),
  Object.freeze({ domain: 'early-computing', project: 'lecture-series', folder: {} }),
  Object.freeze({ domain: 'early-computing', project: 'engine-sim', folder: { a: 'none' } }),
  Object.freeze({ domain: 'night-sky', project: 'star-atlas', folder: { b: 'current' } }),
  Object.freeze({ domain: 'night-sky', project: 'observing-log', folder: {} }),
]);
/** Which agent harnesses are connected (an MCP entry in their own settings) on each computer. */
export const CONNECTED = Object.freeze({ a: ['claude-code', 'antigravity'], b: ['opencode', 'claude-code'], c: [] });

export const SB = Object.freeze({
  id: '0f5c1a2e-7d4b-4c3a-9e1f-2b3c4d5e6f70', label: 'Lab Notes', slug: 'lab-notes',
  fellows: { a: 'aa11bb22-cc33-4d44-8e55-ff6677889900', b: 'bb22cc33-dd44-4e55-9f66-001122334455' },
  adminToken: 'sbat_' + 'worldComputersAdminNotACredential0123456789',
});

function git(args, { env = {}, cwd } = {}) {
  // Never the person's own git config (a hook, a signing key, a template).
  return execFileSync('git', args, { cwd, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'The Curator', GIT_AUTHOR_EMAIL: 'thecurator@local', GIT_COMMITTER_NAME: 'The Curator', GIT_COMMITTER_EMAIL: 'thecurator@local', ...env },
  stdio: ['pipe', 'pipe', 'pipe'] }).toString();
}
const dated = (ms) => ({ GIT_AUTHOR_DATE: iso(ms), GIT_COMMITTER_DATE: iso(ms) });
const trailer = (subject, id) => subject + '\n\nCurator-Computer: ' + id + '\n';

function storeOps(c, ops) {
  execFileSync(process.execPath, [path.join(FIX, 'store-ops.mjs'), JSON.stringify(ops)], {
    cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, HOME: c.home, CURATOR_TEST_DOMAINS_DIR: c.domains, CURATOR_TEST_USER_DATA_DIR: c.userData, CURATOR_NO_OPEN: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
  });
}

async function instructionTexts() {
  const ai = await import(pathToFileURL(path.join(REPO, 'src', 'public', 'next', 'shared', 'agent-instructions.js')).href);
  const current = (domain, project) => ai.composeAgentInstructionsFull({ domain, project });
  // The newest EARLIER shipped composition: "Update available" in CLAUDE.md.
  const older = (domain, project) => ai.renderTemplate(ai.composeKnownBlock(ai.KNOWN_BLOCKS[ai.KNOWN_BLOCKS.length - 1]), { domain, project }) + '\n';
  return { current, older };
}

function writeProjectFolder(dir, { domain, project, kind, texts }) {
  mkdirSync(dir, { recursive: true });
  git(['init', '-q', '-b', 'main', dir]);
  const intro = '# ' + project + '\n\nA synthetic project folder for the multi-computer world.\n\n';
  const block = kind === 'current' ? texts.current(domain, project) : kind === 'older' ? texts.older(domain, project) : '';
  writeFileSync(path.join(dir, 'CLAUDE.md'), intro + block);
  writeFileSync(path.join(dir, 'AGENTS.md'), intro + block);
  if (kind !== 'none') writeFileSync(path.join(dir, '.curator-project'), domain + '/' + project + '\n');
  git(['add', '-A'], { cwd: dir });
  git(['commit', '-q', '-m', 'project folder'], { cwd: dir });
}

/**
 * v4.17.0 gate fix: each computer's harness entries name ITS OWN checkout —
 * `<computer>/app`, symlinks to this repo's package.json, bin/ and mcp/ (the
 * MCP server still runs this repo's code; its realpath is this repo's). Two
 * real computers never share one checkout; when they all named THIS repo,
 * the install-id file a developer's checkout holds became a "sibling" of
 * every connected computer and Back up now's computer files merged them
 * (Studio Mac named "Travel MacBook" on the third computer).
 */
function ownCheckout(c) {
  const dir = path.join(path.dirname(c.home), 'app');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    for (const n of ['package.json', 'bin', 'mcp']) symlinkSync(path.join(REPO, n), path.join(dir, n));
  }
  return dir;
}

function harnessConfigs(c, ids) {
  const entry = { command: process.execPath, args: [path.join(ownCheckout(c), 'mcp', 'server.js'), '--domains-path', c.domains] };
  for (const id of ids) {
    if (id === 'claude-code') {
      writeFileSync(path.join(c.home, '.claude.json'), JSON.stringify({ mcpServers: { 'my-curator': { type: 'stdio', ...entry, env: {} } } }, null, 2) + '\n');
      // The two skills, where Claude Code reads them.
      for (const s of ['my-curator', 'curator-continuity']) {
        const src = path.join(REPO, 'skills', s);
        if (existsSync(src)) cpSync(src, path.join(c.home, '.claude', 'skills', s), { recursive: true });
      }
    } else if (id === 'antigravity') {
      mkdirSync(path.join(c.home, '.gemini', 'config'), { recursive: true });
      writeFileSync(path.join(c.home, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': entry } }, null, 2) + '\n');
      for (const s of ['my-curator', 'curator-continuity']) {
        const src = path.join(REPO, 'skills', s);
        if (existsSync(src)) cpSync(src, path.join(c.home, '.gemini', 'config', 'skills', s), { recursive: true });
      }
    } else if (id === 'opencode') {
      mkdirSync(path.join(c.home, '.config', 'opencode'), { recursive: true });
      writeFileSync(path.join(c.home, '.config', 'opencode', 'opencode.json'), JSON.stringify({ $schema: 'https://opencode.ai/config.json',
        mcp: { 'my-curator': { type: 'local', command: [entry.command, ...entry.args], enabled: true } } }, null, 2) + '\n');
      for (const s of ['my-curator', 'curator-continuity']) {
        const src = path.join(REPO, 'skills', s);
        if (existsSync(src)) cpSync(src, path.join(c.home, '.agents', 'skills', s), { recursive: true });
      }
    }
  }
}

/** The computer file a backup carries (`.curator/computers/<install id>.json`, src/brain/computers.js). */
function computerFile(c, at, extra = {}) {
  mkdirSync(path.join(c.domains, '.curator', 'computers'), { recursive: true });
  writeFileSync(path.join(c.domains, '.curator', 'computers', c.id + '.json'),
    JSON.stringify({ v: 1, name: c.name, nameSource: 'user', platform: 'darwin', siblings: [], updatedAt: iso(at), seenAt: iso(at), ...extra }, null, 2) + '\n');
}

function usageLines(c, sessions) {
  const log = path.join(c.userData, '.mcp-usage.jsonl');
  let n = 0;
  for (const s of sessions) {
    const sid = (parseInt(c.id, 16) * 0x100 + (++n)).toString(16).padStart(12, '0').slice(-12);
    appendFileSync(log, JSON.stringify({ ts: iso(s.at - 2 * MIN), ev: 'session', sid, client: s.client }) + '\n');
    for (const t of s.tools) appendFileSync(log, JSON.stringify({ ts: iso(s.at), tool: t, domain: s.domain, ok: true, refused: false, ms: 9, sid, project: s.project }) + '\n');
  }
}

/**
 * Build the world under `base` (must be empty or absent). Nothing runs.
 * @returns {{ base, remote, sbStore, T, computers: Array<{key,name,id,machine,domains,userData,home,repos,env}> }}
 */
export async function buildComputers(base, { computers = 2, now = Date.now() } = {}) {
  if (![2, 3].includes(computers)) throw new Error('--computers must be 2 or 3');
  mkdirSync(base, { recursive: true });
  if (readdirSync(base).length) throw new Error('world-computers: the base folder must be empty: ' + base);
  const T = now;
  const W = { base, remote: path.join(base, 'github.git'), sbStore: path.join(base, 'sbstore'), T, computers: [] };
  mkdirSync(W.sbStore, { recursive: true });
  git(['init', '-q', '--bare', '-b', 'main', W.remote]);
  const texts = await instructionTexts();

  for (const spec of COMPUTERS.slice(0, computers)) {
    const root = path.join(base, spec.key);
    const c = { ...spec, domains: path.join(root, 'domains'), userData: path.join(root, 'userdata'), home: path.join(root, 'home'), repos: {} };
    c.gitDir = path.join(c.userData, '.knowledge-git');
    mkdirSync(c.home, { recursive: true });
    W.computers.push(c);
  }
  const [A] = W.computers;

  // ── A: the demo workspace (two domains, exhibit-site + lecture-series,
  //    handoffs, foundations, a usage log, a sync git dir), then its remote is
  //    moved to the shared bare repository.
  execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), A.domains, '--now', iso(T), '--workspace', A.userData], {
    cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, HOME: A.home, CURATOR_TEST_DOMAINS_DIR: A.domains, CURATOR_TEST_USER_DATA_DIR: A.userData },
  });
  rmSync(path.join(A.userData, '.demo-sync-remote.git'), { recursive: true, force: true });
  const gA = (args, env) => git(['--git-dir', A.gitDir, '--work-tree', A.domains, ...args], { env });
  gA(['remote', 'set-url', 'origin', W.remote]);

  // The three projects the demo does not make, with briefs and foundations.
  storeOps(A, [
    { op: 'createProject', at: iso(T - 9 * DAY), domain: 'early-computing', project: 'engine-sim', brief: '# engine-sim — brief\n\n## Goal\nA browser simulation of the Difference Engine, one column per frame.\n' },
    { op: 'saveFoundation', at: iso(T - 9 * DAY), domain: 'early-computing', project: 'engine-sim', slug: 'architecture.md', role: 'architecture', title: 'Architecture', readFirst: true,
      text: '# Architecture\n\n- One ES module, `engine.js`, no dependencies.\n- Seven difference columns, stepped in JavaScript.\n' },
    { op: 'createProject', at: iso(T - 8 * DAY), domain: 'night-sky', project: 'star-atlas', brief: '# star-atlas — brief\n\n## Goal\nA printable atlas of the bright stars, one chart per season.\n' },
    { op: 'saveFoundation', at: iso(T - 8 * DAY), domain: 'night-sky', project: 'star-atlas', slug: 'conventions.md', role: 'conventions', title: 'Conventions',
      text: '# Conventions\n\n- Magnitudes to one decimal.\n- Constellation names in Latin.\n' },
    { op: 'saveFoundation', at: iso(T - 8 * DAY), domain: 'night-sky', project: 'star-atlas', slug: 'architecture.md', role: 'architecture', title: 'Architecture', readFirst: true,
      text: '# Architecture\n\n- Charts drawn as SVG from a star table.\n' },
    { op: 'createProject', at: iso(T - 7 * DAY), domain: 'night-sky', project: 'observing-log', brief: '# observing-log — brief\n\n## Goal\nA log of each night out, with seeing and what was observed.\n' },
    { op: 'save', at: iso(T - 3 * HR), domain: 'early-computing', project: 'engine-sim', scope: 'antigravity', harness: 'Antigravity', model: 'gemini-3-pro',
      headline: 'Column layout sketched on the Studio Mac', nowState: 'The seven columns are laid out; nothing steps yet.', nextSteps: ['Step the first column.'] },
    { op: 'save', at: iso(T - 50 * MIN), domain: 'early-computing', project: 'engine-sim', scope: 'claude-code', harness: 'Claude Code', model: 'claude-opus-5-5',
      headline: 'First column steps on the Studio Mac', nowState: 'The first difference column steps one frame at a time.', nextSteps: ['Carry into the second column.'] },
    { op: 'save', at: iso(T - 2 * DAY), domain: 'night-sky', project: 'star-atlas', scope: 'antigravity', harness: 'Antigravity', model: 'gemini-3-pro',
      headline: 'Winter chart drafted on the Studio Mac', nowState: 'The winter chart is drafted from the star table.', nextSteps: ['Draft the spring chart.'] },
  ]);
  usageLines(A, [
    { at: T - 50 * MIN, client: 'claude-code', domain: 'early-computing', project: 'engine-sim', tools: ['get_project_context', 'save_working_state'] },
    { at: T - 3 * HR, client: 'antigravity', domain: 'early-computing', project: 'engine-sim', tools: ['get_project_context', 'save_working_state'] },
  ]);

  // ── Per-computer settings, identity, harnesses, project folders.
  for (const c of W.computers) {
    mkdirSync(c.userData, { recursive: true });
    writeFileSync(path.join(c.userData, '.curator-install-id'), c.id + '\n', { mode: 0o600 });
    writeFileSync(path.join(c.userData, '.curator-machine-id'), c.machine + '\n', { mode: 0o600 });
    const projectRepos = {};
    for (const p of PROJECTS) {
      const kind = p.folder[c.key];
      if (!kind) continue;
      const dir = path.join(base, 'repos', c.key, p.project);
      writeProjectFolder(dir, { domain: p.domain, project: p.project, kind, texts });
      projectRepos[p.domain + '/' + p.project] = dir;
      c.repos[p.domain + '/' + p.project] = { dir, kind };
    }
    writeFileSync(path.join(c.userData, '.curator-config.json'), JSON.stringify({
      activeProvider: 'gemini', domainsPath: c.domains, geminiApiKey: 'AIza-WORLD-FAKE-KEY-not-a-credential',
      computerName: c.name, sharedBrainEnabled: true, ...(Object.keys(projectRepos).length ? { projectRepos } : {}),
    }, null, 2) + '\n', { mode: 0o600 });
    writeFileSync(path.join(c.userData, '.sync-config.json'), JSON.stringify({ repoUrl: 'https://github.com/example/my-brain.git', token: 'world-token-not-a-credential' }, null, 2), { mode: 0o600 });
    writeFileSync(path.join(c.userData, 'ps-stub.txt'), '');
    harnessConfigs(c, CONNECTED[c.key] || []);
    // Shared Brain: A admins Lab Notes with early-computing, B is a member with night-sky.
    const conns = [];
    if (c.key === 'a' || c.key === 'b') {
      conns.push({
        id: SB.id, label: SB.label, storage_type: 'local', local_storage_path: W.sbStore,
        fellow_id: SB.fellows[c.key], fellow_display_name: c.key === 'a' ? 'Ada Demo' : 'Grace Demo',
        shared_domain: SB.slug, shared_brain_slug: SB.slug, local_domains: [c.key === 'a' ? 'early-computing' : 'night-sky'],
        attribute_by_name: true, last_push_at: null, last_pull_at: null, pending_retry: {}, permanent_skip: [],
        enabled: true, read_only: false, data_handling_terms: 'contributor_retains', ...(c.key === 'a' ? { admin_token: SB.adminToken } : {}),
      });
    }
    writeFileSync(path.join(c.userData, '.sharedbrain-config.json'), JSON.stringify({ connections: conns }, null, 2), { mode: 0o600 });
  }

  // ── A's backup: everything committed and sent.
  git(['--git-dir', A.gitDir, 'config', 'user.email', 'thecurator@local']);
  git(['--git-dir', A.gitDir, 'config', 'user.name', 'The Curator']);
  computerFile(A, T - 40 * MIN, { open: CONNECTED.a });
  gA(['add', '-A']);
  gA(['commit', '-q', '-m', trailer('The Curator sync — ' + A.name, A.id)], dated(T - 40 * MIN));
  gA(['push', '-q', 'origin', 'main']);
  gA(['fetch', '-q', 'origin', 'main']);
  git(['--git-dir', A.gitDir, 'config', 'curator.lastSyncAt', iso(T - 40 * MIN)]);

  // ── B and C: a copy of GitHub's tree, their own saves, then their backup.
  const later = { b: [
    { op: 'save', at: iso(T - 20 * MIN), domain: 'night-sky', project: 'star-atlas', scope: 'opencode', harness: 'OpenCode', model: 'gpt-5.5',
      headline: 'Spring chart drafted on the Travel MacBook', nowState: 'The spring chart is drafted; labels overlap near Leo.', nextSteps: ['Move the Leo labels.'] },
    { op: 'save', at: iso(T - 15 * MIN), domain: 'early-computing', project: 'exhibit-site', scope: 'claude-code', harness: 'Claude Code', model: 'claude-opus-5-5',
      headline: 'Kiosk offline test passed on the Travel MacBook', nowState: 'With the cable out the site loads from the service worker.', nextSteps: ['Sign off the checklist.'] },
  ], c: [
    { op: 'save', at: iso(T - 5 * MIN), domain: 'night-sky', project: 'observing-log', scope: 'antigravity', harness: 'Antigravity', model: 'gemini-3-pro',
      headline: 'First night logged on the Office iMac', nowState: 'Seeing 3/5; Jupiter and the Pleiades logged.', nextSteps: ['Log the next clear night.'] },
  ] };
  const laterUsage = { b: [
    { at: T - 20 * MIN, client: 'opencode', domain: 'night-sky', project: 'star-atlas', tools: ['get_project_context', 'save_working_state'] },
    { at: T - 15 * MIN, client: 'claude-code', domain: 'early-computing', project: 'exhibit-site', tools: ['get_project_context', 'save_working_state'] },
    // In use here, no folder here: Setup's "Set the folder…" row is a need on B.
    { at: T - 10 * MIN, client: 'claude-code', domain: 'early-computing', project: 'lecture-series', tools: ['get_project_context'] },
  ], c: [
    { at: T - 5 * MIN, client: 'antigravity', domain: 'night-sky', project: 'observing-log', tools: ['get_project_context', 'save_working_state'] },
  ] };
  let at = T - 30 * MIN;
  for (const c of W.computers.slice(1)) {
    const g = (args, env) => git(['--git-dir', c.gitDir, '--work-tree', c.domains, ...args], { env });
    mkdirSync(c.domains, { recursive: true });
    g(['init', '-q', '-b', 'main']); // the sync git dir lives in user data, as the app's own connect makes it
    git(['--git-dir', c.gitDir, 'config', 'user.email', 'thecurator@local']);
    git(['--git-dir', c.gitDir, 'config', 'user.name', 'The Curator']);
    g(['remote', 'add', 'origin', W.remote]);
    g(['fetch', '-q', 'origin', 'main']);
    g(['checkout', '-q', '-f', '-B', 'main', 'origin/main']);
    g(['branch', '-q', '--set-upstream-to=origin/main', 'main']);
    storeOps(c, later[c.key] || []);
    usageLines(c, laterUsage[c.key] || []);
    computerFile(c, at, { open: CONNECTED[c.key] || [] });
    g(['add', '-A']);
    g(['commit', '-q', '-m', trailer('The Curator sync — ' + c.name, c.id)], dated(at));
    g(['push', '-q', 'origin', 'main']);
    g(['fetch', '-q', 'origin', 'main']);
    git(['--git-dir', c.gitDir, 'config', 'curator.lastSyncAt', iso(at)]);
    at += 5 * MIN;
  }

  for (const c of W.computers) c.env = serverEnv(c);
  writeFileSync(path.join(base, 'world.json'), JSON.stringify(describe(W), null, 2) + '\n');
  return W;
}

function serverEnv(c) {
  return {
    HOME: c.home, CURATOR_TEST_USER_DATA_DIR: c.userData, CURATOR_TEST_DOMAINS_DIR: c.domains,
    CURATOR_TEST_INSTALL_HOME: c.home, CURATOR_TEST_SETUP_HOME: c.home, CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1',
    CURATOR_TEST_BRIDGE_PS: path.join(c.userData, 'ps-stub.txt'), CURATOR_TEST_MCP_LAUNCHER_DIR: path.join(c.userData, 'launcher'),
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  };
}

function describe(W, servers = []) {
  return {
    base: W.base, remote: W.remote, sbStore: W.sbStore, builtAt: iso(W.T),
    computers: W.computers.map((c) => {
      const s = servers.find((x) => x.key === c.key);
      return { key: c.key, name: c.name, installId: c.id, machine: c.machine, domains: c.domains, userData: c.userData, home: c.home,
        repos: c.repos, connected: CONNECTED[c.key] || [], ...(s ? { origin: s.origin, pid: s.child.pid } : {}) };
    }),
  };
}

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

/** The server's argv prefix: the world-v412 stub (Time Machine, Show in Finder, no outbound network). */
export const SERVER_PRELOAD = ['--import', path.join(REPO, 'scripts', 'fixtures', 'world-v412', 'server-stub.mjs')];

export async function startServer(c) {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME']) delete env[k];
  const port = await freePort();
  Object.assign(env, c.env, { PORT: String(port) });
  const child = spawn(process.execPath, [...SERVER_PRELOAD, path.join(REPO, 'src', 'server.js')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => { log += d; if (log.length > 400_000) log = log.slice(-200_000); });
  child.stderr.on('data', (d) => { log += d; if (log.length > 400_000) log = log.slice(-200_000); });
  const origin = `http://localhost:${port}`;
  let up = false;
  for (let i = 0; i < 200; i++) {
    if (child.exitCode !== null) break;
    try { if ((await fetch(origin + '/api/version')).ok) { up = true; break; } } catch { /* not yet */ }
    await delay(200);
  }
  if (!up) throw new Error(`computer ${c.key} (${c.name}) did not start:\n` + log.slice(-3000));
  return { key: c.key, name: c.name, origin, port, child, log: () => log };
}

export async function startComputers(W) {
  const servers = [];
  for (const c of W.computers) servers.push(await startServer(c));
  // Each project's setup check, as Agents' brain makes it, and the remote
  // check, as the rail makes it: the readings Home keeps and counts.
  for (const s of servers) {
    await fetch(s.origin + '/api/sync/remote-status').catch(() => null);
    for (const p of PROJECTS) await fetch(s.origin + '/api/setup/projects/' + p.domain + '/' + p.project).catch(() => null);
  }
  writeFileSync(path.join(W.base, 'world.json'), JSON.stringify(describe(W, servers), null, 2) + '\n');
  return servers;
}

export async function stopComputers(servers) {
  for (const s of servers || []) {
    if (s.child.exitCode === null) {
      try { s.child.kill('SIGTERM'); } catch { /* gone */ }
      for (let i = 0; i < 30 && s.child.exitCode === null; i++) await delay(100);
      if (s.child.exitCode === null) { try { s.child.kill('SIGKILL'); } catch { /* gone */ } }
    }
  }
}

/** A fresh world in the OS temp folder, built and running. */
export async function upWorld({ computers = 2, base = null } = {}) {
  const b = base || mkdtempSync(path.join(os.tmpdir(), 'curator-world-computers-'));
  const W = await buildComputers(b, { computers });
  const servers = await startComputers(W);
  return { W, servers };
}

export async function downWorld({ W, servers }, { keep = false } = {}) {
  await stopComputers(servers);
  if (!keep && W && W.base && path.basename(W.base).startsWith('curator-world-computers-')) rmSync(W.base, { recursive: true, force: true });
}

// ── CLI ──────────────────────────────────────────────────────────────────
const POINTER = path.join(os.tmpdir(), 'curator-world-computers.last');

function isOurServer(pid, base) {
  try {
    const cmd = execFileSync('ps', ['-o', 'command=', '-p', String(pid)]).toString();
    const env = execFileSync('ps', ['eww', '-o', 'command=', '-p', String(pid)]).toString();
    return /src[\\/]server\.js/.test(cmd) && env.includes(base);
  } catch { return false; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const val = (f, d = null) => { const k = args.indexOf(f); return k >= 0 ? args[k + 1] : d; };
  const cmd = args[0];
  if (cmd === 'up') {
    const n = Number(val('--computers', '2'));
    const keep = args.includes('--keep');
    const base = val('--base') ? path.resolve(val('--base')) : mkdtempSync(path.join(os.tmpdir(), 'curator-world-computers-'));
    const t0 = Date.now();
    const W = await buildComputers(base, { computers: n });
    const servers = await startComputers(W);
    writeFileSync(POINTER, base + '\n');
    const info = JSON.parse(readFileSync(path.join(base, 'world.json'), 'utf8'));
    info.upPid = process.pid;
    writeFileSync(path.join(base, 'world.json'), JSON.stringify(info, null, 2) + '\n');
    console.log(`World of ${n} computers is up (${((Date.now() - t0) / 1000).toFixed(1)} s) — ${base}`);
    for (const s of servers) console.log(`  ${s.key.toUpperCase()}  ${s.name.padEnd(16)} ${s.origin}`);
    console.log('Ctrl-C (or `node scripts/world-computers.mjs down`) stops it' + (keep ? '; the folder is kept.' : ' and deletes the folder.'));
    let stopping = false;
    const stop = async () => {
      if (stopping) return; stopping = true;
      await stopComputers(servers);
      if (!keep) rmSync(base, { recursive: true, force: true });
      try { if (readFileSync(POINTER, 'utf8').trim() === base) rmSync(POINTER, { force: true }); } catch { /* none */ }
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    for (const s of servers) s.child.on('exit', (code) => { if (!stopping) console.log(`  ${s.key.toUpperCase()} exited (${code})`); });
    setInterval(() => {}, 1 << 30);
  } else if (cmd === 'down') {
    let base = val('--base') ? path.resolve(val('--base')) : null;
    if (!base) { try { base = readFileSync(POINTER, 'utf8').trim(); } catch { base = null; } }
    if (!base || !existsSync(path.join(base, 'world.json'))) { console.log('No world to stop.'); process.exit(0); }
    const info = JSON.parse(readFileSync(path.join(base, 'world.json'), 'utf8'));
    let stopped = 0;
    if (info.upPid) { try { process.kill(info.upPid, 'SIGTERM'); stopped++; } catch { /* gone */ } }
    await delay(1500);
    for (const c of info.computers || []) {
      if (c.pid && isOurServer(c.pid, base)) { try { process.kill(c.pid, 'SIGTERM'); stopped++; } catch { /* gone */ } }
    }
    await delay(500);
    rmSync(base, { recursive: true, force: true });
    try { if (readFileSync(POINTER, 'utf8').trim() === base) rmSync(POINTER, { force: true }); } catch { /* none */ }
    console.log(`Stopped ${stopped} process(es); removed ${base}.`);
  } else {
    console.log('usage: node scripts/world-computers.mjs up [--computers 2|3] [--base <empty dir>] [--keep]\n       node scripts/world-computers.mjs down [--base <dir>]');
    process.exit(cmd ? 2 : 0);
  }
}
