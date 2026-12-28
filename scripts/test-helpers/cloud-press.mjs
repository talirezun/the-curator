/**
 * One press on one computer, in a process of its own (cloud-records-world.mjs starts it). What it does stands in PRESS as
 * JSON; the answer is the last line it prints. STOP_AT=k kills the process right before its k-th write, as a power cut does.
 */
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const o = JSON.parse(process.env.PRESS);
/** `skew`: this computer's clock is wrong by so many ms. */
if (o.skew) { const Real = Date; globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + o.skew); } static now() { return Real.now() + o.skew; } }; }
/** From which copy of the app: another one (an older version) for the second computer, see CURATOR_STORIES_OTHER. */
const app = (file) => import(new URL(file, o.root ? pathToFileURL(`${o.root}/`) : new URL('../../', import.meta.url)).href);
const stopAt = Number(process.env.STOP_AT || 0); let ops = 0, armed = false;
if (stopAt) {
  for (const k of ['rename', 'unlink', 'writeFile', 'appendFile', 'link', 'open', 'mkdir', 'rm', 'rmdir']) {
    const real = fsp[k];
    fsp[k] = async (...a) => { const reads = k === 'open' && (a[1] === undefined || a[1] === 'r' || a[1] === 0); if (armed && !reads && ++ops === stopAt) process.kill(process.pid, 'SIGKILL'); return real(...a); };
  }
  syncBuiltinESMExports();
}
const say = (v) => new Promise((res) => process.stdout.write(`\n${JSON.stringify(v)}\n`, res));
const log = console.log; console.log = console.error = console.warn = () => {};
/** The person's server lives in the process that started this one. */
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (!u.hostname.endsWith('.workers.dev')) throw new TypeError('offline');
  if (!o.port) throw new TypeError('offline');
  return realFetch(`http://127.0.0.1:${o.port}${u.pathname}`, { method: init?.method, headers: init?.headers, body: init?.body });
};

const C = await app('src/brain/config.js'); C.__setDomainsDirOverride(o.base); process.env.CURATOR_TEST_DOMAINS_DIR = o.base;
const sync = await app('src/brain/sync.js'); const J = await app('src/brain/sync-job.js');
sync.__setSyncTestOverrides({ gitDir: path.join(o.home, '.knowledge-git'), configFile: path.join(o.home, '.sync-config.json') });
(await app('src/brain/cloud-publish.js')).__setServerProbeForTest(async () => true);
const CC = await app('src/brain/cloud-config.js'); const P = await app('src/brain/paths.js'); const W = await app('src/brain/working-state.js');
const spawns = async () => (await app('src/brain/git-limit.js')).spawnStats();

const DO = {
  async id() { return W.installId(); },
  async connect() { return sync.setup(`file://${o.remote}`, 't', o.mode); },
  async brains() { const { createDomain } = await app('src/brain/files.js'); for (const d of o.domains) await createDomain(d, d, 'd', 'generic'); for (const [d, p] of o.projects || []) await W.createProject(d, p); return true; },
  async server() { CC.writeCloudSettings({ on: true, worker: o.worker, subdomain: 'example', accountId: 'a'.repeat(32), domains: o.domains }); if (o.secret) { mkdirSync(path.dirname(P.getCloudAdminSecretPath()), { recursive: true }); writeFileSync(P.getCloudAdminSecretPath(), JSON.stringify({ v: 1, worker: o.worker, secret: o.secret }), { mode: 0o600 }); } return true; },
  async records() { CC.noteCloudRecording(o.recording); return true; },
  async keepAll() { C.setKeepHandoffs(o.value); return C.getKeepHandoffs(); },
  async tick() { CC.setCloudDomains(o.domains); return true; },
  /** Remove, over a Cloudflare that says yes to everything; the server is the real one. */
  async remove() {
    const D = await app('src/brain/cloud-deploy.js'), asked = [], none = 'a'.repeat(32);
    D.__setCloudDeployForTest({ backupRunning: async () => false, sleep: async () => {}, fetchImpl: async (url, init = {}) => {
      const p = new URL(url); if (p.host !== 'api.cloudflare.com') return globalThis.fetch(url, init);
      if (init.method === 'DELETE') asked.push(p.pathname);
      return new Response(JSON.stringify({ success: true, errors: [], result: p.pathname.endsWith('/verify') ? { status: 'active' } : p.pathname.endsWith('/accounts') ? [{ id: none, name: 'Mine' }] : { subdomain: 'example' } }));
    } });
    const r = await D.remove({ cfToken: `cf${'Tk9'.repeat(13)}`, lose: o.lose ?? null }); return { ...r, deleted: asked.length };
  },
  /** A press on the ticks by an app of v4.24: the newest list this computer knows, with `add`, and nothing about single brains. */
  async oldTick() { const s = CC.readCloudSettings(), dir = P.cloudSettingsDir(o.base); const { brains, names, former, recording, recordingAt, address, ...facts } = s; mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, `${W.installId()}.json`), JSON.stringify({ ...facts, v: 1, by: W.installId(), at: new Date(Math.max(Date.now(), Date.parse(s.at) + 1)).toISOString(), domains: [...new Set([...s.domains, ...o.add])].sort() })); return true; },
  async setup() { return (await app('src/brain/cloud-publish.js')).sendAfterPress(); },
  async rename() { await (await app('src/brain/files.js')).renameDomain(o.from, o.to, o.to); CC.setCloudDomains((CC.readCloudSettings().domains).map((d) => (d === o.from ? o.to : d))); return true; },
  /** The newest brain in Trash, put back as the app does it. */
  async restore() { const R = await app('src/brain/trash-items.js'); const all = await R.listTrash(), it = (all.items ?? all.entries ?? all).find((x) => String(x.kind).startsWith('domain')); return R.restoreFromTrash(it.kind, it.id, {}); },
  async note() { return W.saveWorkingState(o.domain, o.state); },
  async press() { const r = await sync.sync(o.opts || {}); await J.phoneJobSettled(); return { cloud: r.pullResult.cloud ?? null, settled: r.pullResult.settled ?? null, kept: r.pullResult.keptCopies, pushed: r.pushResult.pushed, phone: J.getSyncJob().phone }; },
  /** The second half alone, with another end (`limitMs`). */
  async after() { return (await app('src/brain/cloud-backup.js')).afterMerge({ git: sync.laneGit, target: 'refs/remotes/origin/main', before: { failed: null }, take: true, limitMs: o.limitMs }); },
  /** Look, and Undo as the app's route does it: the copy, then the mark. `unmarked`: stopped between the two. */
  async look() { return (await app('src/brain/cloud-look.js')).lookList(); },
  async undo() { const K = await app('src/brain/cloud-look.js'); const { undo } = (await K.lookList()).saves.find((s) => s.n === o.n); const c = await (await app('src/brain/health-undo.js')).undoHealthChange(undo.domain, undo.id); if (!o.unmarked) await K.markUndone(c); return true; },
  /** Disconnect, and connect again to `remote`. */
  async reconnect() { await sync.disconnect(); const r = await sync.setup(`file://${o.remote}`, 't', o.mode, o.opts || {}); return { mode: r.mode, sent: r.sent, warning: r.warning }; },
  /** A contribution to a Shared Brain kept in the folder `store`. The model is played: it gives the page back as its one fact. */
  async contribute() { const { pushDomain } = await app('src/brain/sharedbrain.js'); return pushDomain({ id: 'x', label: 'Team', storage_type: 'local', local_storage_path: o.store, fellow_id: '00000000-0000-4000-8000-000000000001', shared_domain: 'team', shared_brain_slug: 'team', local_domains: [o.domain], enabled: true, pending_retry: {}, permanent_skip: [], last_push_at: null }, o.domain, { patchFn() {}, llmFn: async (s, u) => JSON.stringify({ path: '', type: 'concept', title: 'T', new_facts: [u], new_links: [], removed_links: [], stable_facts: [] }) }); },
  async lane() { C.setFastLane(true); const L = await app('src/brain/lane.js'); const r = await L.runLaneOnce(); return { outcome: r?.outcome, code: r?.code }; },
  async pull() { const r = await sync.pull(o.opts || {}); return { cloud: r.cloud ?? null }; },
  async send() { const r = await sync.push(o.by === 'person' ? {} : { automatic: true }); await J.phoneJobSettled(); return { pushed: r.pushed }; },
};
let answer;
try { const before = await spawns(); armed = true; const value = await DO[o.do](); armed = false; const after = await spawns(); answer = { ok: true, value, git: after.total - before.total, sites: Object.fromEntries(after.bySite.map((x) => [x.site, x.n])), ops }; }
catch (err) { armed = false; answer = { ok: false, code: err?.curatorSyncCode || err?.code || null, confirm: err?.curatorSyncDetails?.confirmToken ?? null, message: String(err?.message || err).slice(0, 600), stack: String(err?.stack).split('\n').slice(1, 4).join(' ') }; }
try {
  const { openUnsent } = await app('src/brain/cloud-unsent.js'); const { existsSync } = await import('node:fs');
  answer.unsent = (!o.root || P.getCloudUnsentDir) && existsSync(P.getCloudUnsentDir()) ? (await openUnsent({ dir: P.getCloudUnsentDir(), base: o.base, installId: W.installId() }).list()).map((s) => ({ server: s.server, n: s.n, begun: s.begun })) : [];
} catch (err) { answer.unsent = String(err?.code || err?.message); }
{ const { existsSync } = await import('node:fs'); answer.lockLeft = (!o.root || !!P.getCloudUnsentDir) && existsSync(path.join(P.getCloudUnsentDir(), '.write-lock')); }   // also after a press that failed; v4.24, as the other computer's copy (o.root), has no such folder
answer.ticked = CC.readCloudSettings()?.domains || [];
console.log = log; await say(answer); process.exit(0);
