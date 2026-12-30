// shared/model-notice.js — what must be said about the model in use, with its one press (v4.24.0).
//
// The server decides (model-choice.js lineOf, ai-run.js describeRun). This draws the same notice in
// Settings, in the model panel and on a run's line, and answers its presses:
//   use    a tested model takes over building, its price on the press
//   agree  OpenRouter raised a price: the yes to exactly the price shown
//   keep   "Keep it": said once, then only a quiet word stays on the line (this browser remembers)
import { notice } from './notice.js';

const TOLD = 'curator-model-told';
function told() { try { const l = JSON.parse(globalThis.localStorage.getItem(TOLD)); return Array.isArray(l) ? l : []; } catch { return []; } }
/** Was this very thing (model, version, untested or failed) already said and kept? */
export function isTold(n) { return !!n && typeof n.key === 'string' && told().includes(n.key); }
export function keep(key) { try { globalThis.localStorage.setItem(TOLD, JSON.stringify([...told().filter((k) => k !== key), key].slice(-40))); } catch { /* a private window asks again */ } }

export function modelNoticeHtml(n) {
  if (!n || isTold(n)) return '';
  const actions = [];
  if (n.agree) actions.push({ label: n.agree.label, primary: true, attrs: { 'data-mdl-agree': JSON.stringify([n.agree.id, n.agree.input, n.agree.output]) } });
  if (n.use) actions.push({ label: 'Use ' + n.use.label + ', ' + n.use.price, primary: true, attrs: { 'data-mdl-tested': n.use.provider + '|' + n.use.id } });
  if (n.key) actions.push({ label: 'Keep it', attrs: { 'data-mdl-keep': n.key } });
  return notice({ tone: 'attention', title: n.title, line: n.text, actions, said: n.kind === 'fixed' });
}

const send = async (path, body, fallback) => {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const b = await res.json().catch(() => null);
  if (!res.ok || !b || b.ok !== true) throw new Error((b && b.error) || fallback);
};
/** Is this press one of a notice? → null, or a promise that resolves when the page should read again and rejects with a sentence. */
export function pressModelNotice(btn) {
  const a = (n) => (btn && btn.getAttribute ? btn.getAttribute(n) : null);
  if (a('data-mdl-keep')) { keep(a('data-mdl-keep')); return Promise.resolve('keep'); }
  if (a('data-mdl-agree')) {
    const [id, input, output] = JSON.parse(a('data-mdl-agree'));
    btn.disabled = true;
    return send('/api/models/agree-price', { id, input, output }, 'The price could not be agreed to. Nothing was changed.').then(() => 'agree');
  }
  if (a('data-mdl-tested')) {
    const [provider, model] = a('data-mdl-tested').split('|');
    btn.disabled = true;
    return send('/api/config/api-keys/build-model', { provider, model }, 'The model could not be saved. Nothing was changed.').then(() => 'use');
  }
  return null;
}
