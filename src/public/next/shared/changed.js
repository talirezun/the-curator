// shared/changed.js — "SOMETHING CHANGED HERE" (v4.22.0; owner, 2026-12-22: "the app needs some time to notice it").
//
// THE ONE RULE. Every press that changes something goes through the page's fetch, so that is the one place that
// notices: when the server has answered such a request with success, `curator:changed` is told once. Setup reads
// again on it (views/setup/wire.js), Home too, and with them the rail's two numbers, whichever page is on
// screen and whether Setup is open or not. No page has to remember to say it; a page that forgot is why a saved API
// key was noticed only by Setup's next 20-second look.
//
//   · WHICH requests: COUNTS below. A preview, a check or a choice of the screen is none. test-changed.js walks every
//     route of the server that writes and fails when a new one is neither here nor in its list of those that do not count.
//   · A request answered as a STREAM (adding a source, sending to a Shared Brain) has changed nothing yet when its
//     answer begins: the write gate tells it when the write is over (app.js beginDomainWrite → `tellChanged`).
//   · ONCE: a Setup step tells `curator:setup-changed` itself, with what it was about; heard within TELL_MS, this
//     event is not told as well. Several answers in that moment are one event.
//   · Nothing at rest: no timer, no request of its own.

export const CHANGED = 'curator:changed';
const SETUP_CHANGED = 'curator:setup-changed';
/** How long an answer waits for a second one, or for Setup's own word. */
export const TELL_MS = 40;

/** The requests that change what Home, Setup or the rail shows. `+` is one name in the address. */
const COUNTS = [
  '/config/api-keys', '/config/api-keys/disconnect', '/config/api-keys/build-model', '/models/agree-price', '/config/domains-path', '/config/pick-folder', '/config/settings-files/set-aside',
  '/domains', '/domains/+', '/trash/+/+/restore', '/computers/this', '/needs/seen', '/needs/opened',
  '/memory/+/projects', '/memory/+/projects/+', '/memory/+/+/scopes/+', '/memory/+/+/ideas/+', '/memory/+/+/orchestration', '/memory/+/+/not-used',
  '/setup/tools', '/setup/projects/+/+/repo', '/setup/projects/+/+/recheck', '/setup/instructions-all/apply', '/setup/instructions-all/team-left',
  '/setup/connect/hide', '/setup/connect/apply', '/setup/connect/undo', '/setup/connect/remove', '/setup/connect/instructions/apply', '/setup/connect/extension/apply',
  '/sync/auto', '/sync/lane', '/sync/lane/restart', '/sync/set-aside-foreign', '/sync/setup', '/sync/push', '/sync/pull', '/sync/sync', '/sync/disconnect', '/sync/token',
  '/github-access/+', '/cloud/deploy', '/cloud/domains', '/cloud/update', '/cloud/remove', '/cloud/read-token', '/cloud/recording', '/cloud-saves/+',
  '/sharedbrain/enable-flag', '/sharedbrain/save', '/sharedbrain/+', '/sharedbrain/+/token', '/sharedbrain/+/unskip',
  '/team/start', '/team/connect', '/team/join', '/team/+/+/answer', '/team/+/+/share', '/team/+/+/leave', '/team/+/+/remove', '/team/+/+/stop',
  '/start/+/press', '/start/+/put-away', '/start/parent', '/start/seen',
  '/team/+/+/orchestrator', '/team/+/+/orchestrator/answer', '/team/+/+/undo', '/team/+/+/apart', '/team/+/+/restart', '/team/+/+/held/+',
].map((p) => new RegExp('^/api' + p.replaceAll('+', '[^/]+') + '$'));
/** POSTs of those shapes that only look. */
const LOOKS = /^\/api\/(?:sharedbrain\/(?:parse-invite|check-clash|generate-invite|validate-pat)|github-access\/(?:refresh|check|look))$/;

/** Does this request, once answered with success, change what Home, Setup or the rail shows? PURE. */
export function changesSomething(method, path) {
  const m = String(method || 'GET').toUpperCase();
  if (!/^(?:POST|PUT|PATCH|DELETE)$/.test(m)) return false;
  const p = String(path || '').replace(/\/+$/, '');
  return COUNTS.some((re) => re.test(p)) && !(m === 'POST' && LOOKS.test(p));
}

let timer = null;
/** Something changed here: told once, a moment from now. */
export function tellChanged() {
  if (timer || typeof document === 'undefined') return;
  timer = setTimeout(() => { timer = null; try { document.dispatchEvent(new CustomEvent(CHANGED)); } catch { /* not in a browser */ } }, TELL_MS);
}

function requestOf(input, init) {
  const method = (init && init.method) || (input && typeof input === 'object' && input.method) || 'GET';
  const raw = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : String(input || ''));
  return [method, new URL(raw, 'http://x').pathname];
}

/** Watch `target.fetch` (app.js boot, once). The answer is handed on untouched. */
export function watchChanges(target) {
  const orig = target && target.fetch;
  if (typeof orig !== 'function' || orig.__curatorChanged) return;
  const wrapped = function fetch(input, init) {
    const p = orig.call(target, input, init);
    let counts = false;
    try { counts = changesSomething(...requestOf(input, init)); } catch { counts = false; }
    if (!counts) return p;
    return Promise.resolve(p).then((res) => {
      const stream = /text\/event-stream/i.test(String((res && res.headers && res.headers.get && res.headers.get('content-type')) || ''));
      if (res && res.ok && !stream) tellChanged();
      return res;
    });
  };
  Object.defineProperty(wrapped, '__curatorChanged', { value: true });
  target.fetch = wrapped;
  // Setup said it itself, with what it was about: every page reads on that.
  if (typeof document !== 'undefined') document.addEventListener(SETUP_CHANGED, () => { clearTimeout(timer); timer = null; });
}
