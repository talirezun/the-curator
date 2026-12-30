// views/home/first/page.js: the first ten minutes, drawn. DOM-FREE. One step is open; what is done is one line with ✓.
// s = { hasKey, key, busy: ''|'key'|'price'|'adding', error, file: {name}|null, price: words|null, progress: {pct, message}|null,
//       pages: [shown so far], article: { title, domain, pages: n }|null, askable }
import { button } from '../../../shared/button.js';
import { notice } from '../../../shared/notice.js';
import { icon } from '../../../shared/icons.js';
import { markerShape } from '../../../shared/status.js';
import { API_KEY_PROVIDERS, API_KEY_WHOSE } from '../../../shared/words.js';
import { SOURCE_ACCEPT } from '../../../shared/source-types.js';
import { fmtCount } from '../../../shared/format.js';
import { providerName, providerOfKey, stepNow, suggestion } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const act = (a) => ({ 'data-ft': a });
const errHtml = (s) => (s.error ? notice({ tone: 'error', title: 'That did not work.', line: s.error, ok: { matter: 'not-done', done: () => { s.error = ''; } } }) : '');

function keyHtml(s) {
  const p = providerOfKey(s.key);
  return '<p class="ft-line">' + esc(API_KEY_WHOSE) + '</p>'
    + '<p class="ft-links">Where to get one: ' + API_KEY_PROVIDERS.map((x) => '<a class="kit-link" href="' + esc(x.href) + '" target="_blank" rel="noopener noreferrer">' + esc(x.name) + '</a> <small>' + esc(x.note) + '</small>').join(' · ') + '</p>'
    + '<div class="ft-acts"><input type="password" id="ft-key" class="ft-in" autocomplete="off" spellcheck="false" placeholder="Paste your key here" aria-label="Your key" value="' + esc(s.key) + '">'
    + button({ kind: 'primary', label: s.busy === 'key' ? 'Saving…' : 'Use this key', id: 'ft-key-go', disabled: s.busy === 'key' || !s.key.trim(), attrs: act('key') }) + '</div>'
    + '<p class="ft-hint">' + (p ? 'This is a key from ' + esc(providerName(p)) + '. ' : '') + 'It stays on this computer.</p>' + errHtml(s);
}

function articleHtml(s) {
  const working = s.busy === 'adding';
  if (working || s.pages.length) {
    return '<div class="ft-watch" aria-live="polite"><p class="ft-line">' + esc(s.file ? s.file.name : '') + '</p>'
      + (working && !s.pages.length ? '<div class="ft-read' + (s.progress ? '' : ' is-new') + '"><progress max="100" value="' + Math.round((s.progress && s.progress.pct) || 1) + '">' + Math.round((s.progress && s.progress.pct) || 1) + '%</progress><span>' + esc((s.progress && s.progress.message) || 'Sending it…') + '</span></div>' : '')
      + pagesHtml(s.pages) + '</div>' + errHtml(s);
  }
  return '<p class="ft-line">Something you read lately: a PDF, a text or a Markdown file. The Curator reads it and writes pages about it.</p>'
    + '<input type="file" id="ft-file" class="visually-hidden" accept="' + SOURCE_ACCEPT + '" tabindex="-1" aria-hidden="true">'
    + '<div class="ft-acts">' + button({ kind: s.file ? 'secondary' : 'primary', label: s.file ? 'Another file…' : 'Choose an article…', id: 'ft-pick', attrs: act('pick') })
    + (s.file ? '<span class="ft-file">' + esc(s.file.name) + '</span>' + button({ kind: 'primary', label: s.price ? 'Read it · ' + s.price : s.error ? 'Read it' : 'Reading the price…', id: 'ft-add', disabled: !s.price, attrs: act('add') }) : '') + '</div>'
    + (s.file && s.place ? '<p class="ft-hint">It goes into your domain “' + esc(s.place) + '”.</p>' : '') + errHtml(s);
}
const pagesHtml = (pages) => (pages.length ? '<ul class="ft-pages">' + pages.map((p) => '<li>' + icon('page', { size: 14 }) + '<b>' + esc(p.name) + '</b><small>' + esc(p.kind) + '</small></li>').join('') + '</ul>' : '');

function askHtml(s) {
  const q = suggestion(s.article.title);
  return pagesHtml(s.pages) + '<p class="ft-line">Your brain can answer now, and it shows the page each answer comes from. For example:</p>'
    + '<div class="ft-acts"><q class="ft-q">' + esc(q) + '</q>' + button({ kind: 'secondary', label: 'Put it in the box', id: 'ft-ask', disabled: !s.askable, attrs: act('ask') }) + '</div>';
}

export function firstHtml(s) {
  const now = stepNow(s);
  const n = s.article && s.article.pages;
  const steps = [
    ['key', 'Your key', s.hasKey ? 'saved on this computer' : ''],
    ['article', 'One article', s.article ? '“' + s.article.title + '” became ' + fmtCount(n) + (n === 1 ? ' page' : ' pages') : ''],
    ['ask', 'Your first question', ''],
  ];
  const at = steps.findIndex(([id]) => id === now);
  return '<section class="ft" aria-labelledby="ft-h"><header class="ft-head"><h2 id="ft-h" tabindex="-1">Your first ten minutes</h2>' + button({ kind: 'quiet', size: 'sm', label: 'Not now', id: 'ft-no', attrs: act('no') }) + '</header><ol class="ft-steps">'
    + steps.map(([id, title, done], i) => '<li class="ft-step' + (i === at ? ' is-now' : i < at ? ' is-done' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span class="ft-n" aria-hidden="true">' + (i < at ? markerShape('ready') : i + 1) + '</span><div class="ft-body"><h3>' + esc(title) + (i < at && done ? ' <small>' + esc(done) + '</small>' : '') + '</h3>'
      + (i !== at ? '' : id === 'key' ? keyHtml(s) : id === 'article' ? articleHtml(s) : askHtml(s)) + '</div></li>').join('') + '</ol></section>';
}
/** Home's needs while the steps are shown: the key and the first domain are the steps themselves, so they are not said twice. '' when nothing else is left. */
export function needsBeside(m, draw) {
  const own = (it) => /^left:start:(domain|api-key|source|first-source)$/.test(String(it.key || ''));
  const lv = m.levels || {}; const levels = {}; let n = 0;
  for (const [k, v] of Object.entries(lv)) levels[k] = Array.isArray(v) ? v.filter((it) => !own(it)) : v;
  for (const k of ['red', 'amber', 'grey']) n += (levels[k] || []).length;
  return n || (m.missing || []).length ? draw({ ...m, levels }) : '';
}
export const firstHost = () => '<div id="hm-first" data-morph-owned></div>';
