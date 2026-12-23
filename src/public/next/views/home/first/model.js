// views/home/first/model.js: THE FIRST TEN MINUTES (v4.24.0, the owner's decision 19). A new person's way to the first
// success, on Home: a key, one article, its pages appear, the first question. PURE.
//
// FOR NEW PEOPLE ONLY: it begins where Home has no page to show (`hello`), is remembered on this computer, and ends with
// the first question or with "Not now". Somebody whose brain already holds pages never sees it.
import { API_KEY_PROVIDERS } from '../../../shared/words.js';

export const KEEP = 'curator-next-first-ten-v1';
export const DOMAIN_NAME = 'My notes';

/** record = what this computer remembers: null | { done: true } | { article: {title, domain, pages}|null }. */
export const showsFirst = (hello, record) => (record ? record.done !== true : hello === true);

/** Which provider a pasted key belongs to, from its first letters. null: not to be told. */
export function providerOfKey(key) {
  const k = String(key || '').trim();
  if (/^sk-ant-/.test(k)) return 'anthropic';
  if (/^sk-or-/.test(k)) return 'openrouter';
  if (/^(AIza|AQ\.)/.test(k)) return 'gemini';
  return null;
}
export const KEY_FIELD = Object.freeze({ gemini: 'geminiApiKey', anthropic: 'anthropicApiKey', openrouter: 'openrouterApiKey' });
export const providerName = (id) => (API_KEY_PROVIDERS.find((p) => p.id === id) || {}).name || '';

/** The step that is open: 'key' · 'article' · 'ask'. */
export const stepNow = (s) => (s.article ? 'ask' : s.hasKey ? 'article' : 'key');

const KINDS = Object.freeze({ summaries: 'summary', concepts: 'concept', entities: 'person or thing' });
/** The pages one article became, from the server's own list of changes: the summary first. */
export function pagesOf(changes) {
  const seen = new Set();
  return (Array.isArray(changes) ? changes : []).map((c) => String((c && (c.canonPath || c.path)) || '')).filter((p) => /^(summaries|concepts|entities)\/[^/]+\.md$/.test(p) && !seen.has(p) && seen.add(p))
    .map((p) => { const [folder, file] = p.split('/'); const name = file.slice(0, -3).replace(/-/g, ' '); return { path: p, kind: KINDS[folder], name: name.charAt(0).toUpperCase() + name.slice(1) }; })
    .sort((a, b) => (b.kind === 'summary') - (a.kind === 'summary'));
}
export const suggestion = (title) => 'What are the main points of ‘' + String(title || 'my article').replace(/[“”‘’"\n\r]/g, ' ').trim().slice(0, 100) + '’?';
