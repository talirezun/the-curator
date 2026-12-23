// views/settings/models-card.js — "Your models": two jobs, two lines, one price each (v4.24.0).
// Pure markup from GET /api/models; ai-tab.js reads it and wires the presses.
import { button } from '../../shared/button.js';
import { riseHtml, noticeHtml, waitingHtml, priceHtml } from '../../shared/model-chooser.js';
import { modelTest, testBarHtml } from '../../shared/model-test.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const JOBS = Object.freeze({
  build: Object.freeze({ title: 'Building your wiki', unit: 'an article' }),
  ask: Object.freeze({ title: 'Answering in Ask', unit: 'an answer' }),
});

export function modelLineHtml(job, line) {
  const j = JOBS[job];
  const change = button({ kind: 'secondary', size: 'sm', label: 'Change', id: 'stg-change-' + job, attrs: { 'data-stg-change': job, 'aria-label': 'Change the model for ' + (job === 'ask' ? 'Ask' : 'building your wiki') } });
  if (!line) return '<div class="mdl-line" data-stg-line="' + job + '"><span class="mdl-line-text"><span class="mdl-line-job">' + j.title + '</span><span class="mdl-meta">Add a key below, then a model is chosen for you</span></span></div>';
  const facts = [esc(line.by), line.word ? esc(line.word.charAt(0).toLowerCase() + line.word.slice(1)) : '',
    job === 'ask' && line.follows ? 'the model that builds your wiki' : '', esc(line.also || '')].filter(Boolean).join(' · ');
  return '<div class="mdl-line" data-stg-line="' + job + '">' +
      '<span class="mdl-line-text"><span class="mdl-line-job">' + j.title + '</span>' +
        '<span class="mdl-meta"><b>' + esc(line.label) + '</b> · ' + facts + '</span>' + riseHtml(line.rise) + '</span>' +
      priceHtml(line.price, j.unit) + change +
    '</div>' + noticeHtml(line);
}

/** What is being tested right now, or the outcome nobody has looked at yet. */
export function testLineHtml() {
  const t = modelTest();
  if (!t || t.phase === 'asking' || t.phase === 'ask') return '';
  const word = t.phase === 'running' ? 'Testing ' + t.row.label + ' · ' + t.runs.length + ' of ' + t.of : t.phase === 'passed' ? t.row.label + ' passed and can build' : t.row.label + ': the test has a result';
  return '<div class="mdl-line" data-stg-test role="status"><span class="mdl-line-text"><span class="mdl-line-job">' + esc(word) + '</span>' + testBarHtml(t) + '</span>' +
    button({ kind: 'secondary', size: 'sm', label: 'Open', id: 'stg-open-test', attrs: { 'data-stg-change': 'build' } }) + '</div>';
}

export function modelsCardHtml(m) {
  const x = m || {};
  if (x.error) return '<div class="mdl-card"><p class="mdl-error" style="padding:var(--space-6) var(--space-8)" role="alert">' + esc(x.error) + '</p></div>';
  if (!x.data) return waitingHtml();
  const s = x.data.build.suggestion;
  return '<div class="mdl-card" data-stg-models>' + modelLineHtml('build', x.data.build.line) +
    (s ? '<div class="mdl-suggest"><span>' + esc(s.text) + '</span>' + button({ kind: 'secondary', size: 'sm', label: 'Use ' + s.label, attrs: { 'data-stg-suggest': s.provider + '|' + s.id } }) + '</div>' : '') +
    testLineHtml() + modelLineHtml('ask', x.data.ask.line) + '</div>';
}
