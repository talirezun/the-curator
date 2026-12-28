/**
 * cloud-setup-flow.mjs: Setup › Claude & ChatGPT over a small stand-in for the app's own routes, without a browser. The flow
 * is the app's real one; what its routes answer is set per test. Used by test-cloud-may-save.js and test-cloud-remove-stop.js.
 */
import { screenFaults } from './screen-controls.js';
export const on = (claude, chatgpt = false) => ({ claude, chatgpt });
export const SAVES = Object.freeze({ ok: true, waiting: 7, bytes: 700, oldest: null, recording: on(true), limitToday: [], heldBy: null, askedAt: null });
const STATUS = { ok: true, setUp: true, before: { backup: true, onGitHub: true, backedUp: true }, readToken: true, domainsHere: ['flower-shop'], domains: ['flower-shop'], adminHere: true, address: 'https://curator-abc123.example.workers.dev/mcp',
  worker: 'curator-abc123', tokenLink: '', tokenKept: { since: null }, updateAvailable: false, appOlder: false, recorded: true, chatgptMaySave: true, running: null, last: null };
export const CHECK = Object.freeze({ ok: true, version: '6', asOf: '2026-12-26T18:20:00Z', lastAskedAt: '2026-12-26T18:00:00Z', apps: { claude: { signedInAt: '2026-12-20T10:00:00Z' }, chatgpt: null } });
export const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
export const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/** `answers`: '/api/cloud/saves', 'PUT /api/cloud/recording' … → a value, a function of (body, count), or null for no answer. */
export function world(PF, { status = {}, answers = {}, token = '' } = {}) {
  const w = { sent: [], pages: [], opened: [], focus: '', token, status: { ...STATUS, ...status }, faults: [] };
  w.answers = { '/api/cloud/status': () => w.status, '/api/cloud/check': CHECK, '/api/cloud/saves': SAVES, '/api/computers': { ok: true, others: [{ name: 'Laptop', named: true }] }, ...answers };
  const ask = async (method, url, body) => {
    const p = url.split('?')[0]; w.sent.push({ method, url, body, p });
    const key = Object.hasOwn(w.answers, method + ' ' + p) ? method + ' ' + p : p; const a = w.answers[key];
    const out = typeof a === 'function' ? await a(body, w.sent.filter((s) => s.p === p).length) : a;
    if (out === undefined || out === 'throw') throw new Error('no answer'); return structuredClone(out);
  };
  w.st = PF.flow.init(); w.html = () => PF.flow.html(w.st, { pro: false }); w.text = () => text(w.html());
  w.api = { get: (u) => ask('GET', u), post: (u, b) => ask('POST', u, b), put: (u, b) => ask('PUT', u, b), del: (u) => ask('DELETE', u), isCurrent: (x) => x === w.st && !w.gone, changed() {}, github() {}, finish() {},
    value: () => w.token, clear: () => { w.token = ''; }, external() {}, copy: async () => true, open: (t) => { w.opened.push(t); }, page: (p) => { w.pages.push(p); },
    focus: (id) => { const there = id === 'su-title' || new RegExp('id="' + id + '"').test(w.html()); if (there) w.focus = id; return there; },
    render: () => { const f = screenFaults('<div class="su-flow">' + w.html() + '</div>', { pro: false }); w.faults.push(...f); } };
  w.open = async () => { await PF.flow.load(w.st, w.api); await tick(); return w; };
  /** A press as a person does it: only on a control that is there and not disabled; its own act and value are read from the page. */
  w.press = async (id, wait = true) => {
    const b = (w.html().match(new RegExp('<button[^>]*id="' + id + '"[^>]*>')) || [])[0];
    if (!b || /\sdisabled\b/.test(b)) return false;
    const at = (k) => (b.match(new RegExp(k + '="([^"]*)"')) || [])[1] ?? null;
    const p = PF.flow.press(at('data-su-act'), { id, getAttribute: at }, w.st, w.api); if (wait) { await p; await tick(); } else w.running = p;
    return true;
  };
  w.count = (p, method) => w.sent.filter((s) => s.p === p && (!method || s.method === method)).length;
  w.last = (p) => w.sent.filter((s) => s.p === p).at(-1);
  /** true, false, or null when there is no such switch. */
  w.sw = (app) => { const b = (w.html().match(new RegExp('<button[^>]*id="su-ph-may-' + app + '"[^>]*>')) || [])[0]; return b ? /role="switch"/.test(b) && /aria-checked="true"/.test(b) ? true : /aria-checked="false"/.test(b) ? false : 'no state' : null; };
  /** The text of one row of the list, or null. */
  w.row = (name) => { const h = w.html().split('<div class="su-ph-addr">').find((x) => x.startsWith('<span class="su-ph-k">' + name + '<')); return h ? text(h.split('<div class="kit-notice')[0]).slice(name.length).trim() : null; };
  return w;
}
