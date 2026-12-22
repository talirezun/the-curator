/**
 * src/brain/chat-tokens.js — the words Ask's keyword scorer and ingest's two
 * prompt caps compare (v4.22.0).
 *
 * Ask borrowed Team's brain's tokenizer (sharedbrain-delta.js) until v4.21.1. When
 * v4.22.0 changed that one (every script, "not" and "no" kept, figures whole), Ask's
 * ranking changed with it: pages of questions that work today moved. Each has its own
 * now, and this one is what it was, character for character: it ranks PAGES, and two
 * redesigns of that ranking were measured and withdrawn
 * (docs/dev/decisions-knowledge.md, Chat and compile). A figure, a date or a name
 * with an accent is the look-up's work (detail-lookup.js), not this one's.
 * Pure; never writes stdout.
 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'was', 'were', 'are', 'be', 'been', 'being',
  'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'into',
  'and', 'or', 'but', 'nor', 'so', 'yet',
  'as', 'if', 'then', 'than', 'that', 'this', 'these', 'those',
  'it', 'its', 'they', 'them', 'their', 'theirs',
  'he', 'she', 'his', 'her', 'hers', 'him',
  'we', 'our', 'us', 'ours',
  'you', 'your', 'yours',
  'i', 'me', 'my', 'mine',
  'do', 'does', 'did', 'done',
  'has', 'have', 'had',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'not', 'no',
  's', 't', 'd', 'll', 're', 've', 'm',
]);

export function tokenize(s) {
  if (typeof s !== 'string') return [];
  return s
    .toLowerCase()
    .replace(/[^\w\s'-]/g, ' ')  // keep word chars + apostrophe + hyphen
    .split(/\s+/)
    .filter(t => t && !STOP_WORDS.has(t) && t.length > 1);
}
