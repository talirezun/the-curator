// Shared: a cited source opens the reader AT THE LINE (v4.22.0).
//
// A citation used to open its page at the top; the person then looked for the
// figure themselves. Now the words before the pressed number are the claim, the
// page's blocks as shown are searched for the claim's own figure, date or
// identifier (shared/detail-lookup.js, the look-up Ask and the MCP use), and that
// block is marked and brought into view. No such detail in the claim, or no block
// that holds it: the page opens at its top, as before, and nothing is said.
//
//   claimAt(marker)              the words a citation number stands behind ('' = none)
//   claimForSource(answer, n)    the same for a Sources row: its first number in the answer
//   showCitedLine(claim)         marks and shows the line in the open reader → true when it did
//
// The reader's page is app.js's to draw; this only adds a class and a hidden
// word to one block of the text the view handed over, after it is painted.
import { blockFor } from './detail-lookup.js';

const BLOCKS = 'li, p, tr, h1, h2, h3, h4, h5, h6, blockquote, pre, dt, dd';
export const CITED_LINE_WORDS = 'The cited line: ';

/** The words before `marker` in its own block, back to the citation before it (numbers side by side share their claim). */
export function claimAt(marker) {
  let block = marker && marker.closest ? marker.closest(BLOCKS) : null;
  if (!block) return '';
  const parts = [''];
  let done = false;
  const walk = (node) => {
    for (const c of Array.from(node.childNodes || [])) {
      if (done) return;
      if (c === marker) { done = true; return; }
      if (c.nodeType === 3) parts[parts.length - 1] += c.nodeValue;
      else if (c.nodeType === 1) {
        if (c.hasAttribute('data-cite-n')) parts.push('');
        else { if (/^(?:TD|TH|BR)$/.test(c.tagName)) parts[parts.length - 1] += ' '; walk(c); }
      }
    }
  };
  walk(block);
  for (let i = parts.length - 1; i >= 0; i--) if (/[\p{L}\p{N}]/u.test(parts[i])) return parts[i].replace(/\s+/g, ' ').trim();
  return '';
}

/** The claim of source `n` in one painted answer: what stands before its first number. */
export function claimForSource(answer, n) {
  const k = Number(n);
  const m = answer && answer.querySelector && Number.isInteger(k) ? answer.querySelector(`[data-cite-n="${k}"]`) : null;
  return m ? claimAt(m) : '';
}

/** A block's own words: the text of the blocks inside it is theirs. */
function ownText(el) {
  let out = '';
  for (const c of Array.from(el.childNodes || [])) {
    if (c.nodeType === 3) out += c.nodeValue;
    else if (c.nodeType === 1 && !(c.matches(BLOCKS) || c.querySelector(BLOCKS))) out += (/^T[DH]$/.test(c.tagName) ? ' ' : '') + c.textContent;
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function showCitedLine(claim, doc = document) {
  if (typeof claim !== 'string' || !claim) return false;
  const text = doc.querySelector('.reader-scrim.open .reader-body-text');
  if (!text) return false;
  const blocks = Array.from(text.querySelectorAll(BLOCKS)).map((el) => ({ el, words: ownText(el) })).filter((b) => b.words);
  const hit = blocks[blockFor(claim, blocks.map((b) => b.words))];
  if (!hit) return false;
  hit.el.classList.add('reader-cited-line');
  const said = doc.createElement('span');
  said.className = 'visually-hidden';
  said.textContent = CITED_LINE_WORDS;
  (hit.el.tagName === 'TR' ? hit.el.firstElementChild || hit.el : hit.el).prepend(said);
  const box = text.closest('.reader-body');
  if (box) box.scrollTop += hit.el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3;
  return true;
}
