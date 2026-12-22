// test-helpers/kit-controls.js — "no control outside the kit" (CONTRACT
// Amendment 6 §3, the Ask answer redesign). Every <button> and <a> in a
// rendered surface must be one of the kit's own controls:
//   data-kit-btn (shared/button.js button / iconButton), data-kit-link
//   (linkButton, a link that only navigates), data-kit-row-open (a kit row's or
//   kit table row's open target), data-kit-sort (a kit table head), the ⓘ mark
//   (shared/text.js renderInfoMark: class tx-vh-info) and its "More ›"
//   (data-kit-tip-more), a listbox trigger (data-lb-trigger), a segmented
//   option (data-kit-seg inside data-kit-segmented), the inline citation
//   chip (class chat-cite-n), or a cited page's chip (class answer-chip with data-src-row). A `<summary class="cur-fold-summary">` is the
//   kit fold's and is not a button.
// Faults: any of the retired faces (btn-ai, chat-copy-btn, chat-reask-btn,
// chat-compile-pill), a `kit-link` that ACTS (no data-kit-link and no href),
// or a bare button. Returns a list of fault strings ([] = clean).
import { parseHtml, textOf } from './pro-guard.js';

const RETIRED = ['btn-ai', 'chat-copy-btn', 'chat-reask-btn', 'chat-compile-pill'];

export function kitControlFaults(html) {
  const faults = [];
  const walk = (n, inSeg) => {
    if (!n || n.tag === '#text') return;
    const a = n.attrs || {};
    const seg = inSeg || 'data-kit-segmented' in a;
    if (n.tag === 'button' || n.tag === 'a') {
      const cls = String(a.class || '').split(/\s+/).filter(Boolean);
      const name = textOf(n).replace(/\s+/g, ' ').trim().slice(0, 60) || a['aria-label'] || '';
      const retired = cls.filter((c) => RETIRED.includes(c));
      if (retired.length) faults.push('<' + n.tag + '> "' + name + '" wears the retired face ' + retired.join(' '));
      const kit = 'data-kit-btn' in a || 'data-kit-link' in a || 'data-kit-row-open' in a || 'data-kit-sort' in a ||
        'data-kit-tip-more' in a || 'data-lb-trigger' in a || (seg && 'data-kit-seg' in a) ||
        cls.includes('tx-vh-info') || cls.includes('chat-cite-n') || (cls.includes('answer-chip') && 'data-src-row' in a) || (n.tag === 'a' && cls.includes('kit-link') && 'href' in a);
      if (cls.includes('kit-link') && !('data-kit-link' in a) && !('href' in a) && !('data-kit-tip-more' in a)) {
        faults.push('<' + n.tag + '> "' + name + '" is a kit-link that ACTS (a link only navigates; an action is a button)');
      } else if (!kit && !retired.length) {
        faults.push('<' + n.tag + '> "' + name + '" is not a kit control');
      }
    }
    for (const c of n.children || []) walk(c, seg);
  };
  walk(parseHtml(String(html)), false);
  return faults;
}
