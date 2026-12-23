/**
 * squeezed.mjs — v4.24.0: TEXT A PERSON CANNOT READ, found in the page itself (page.evaluate(squeezedInPage, root)).
 *   squeezed  a text of 12 characters or more on 4 lines or more with fewer than 6 characters a line ("read by …"
 *             running down letter by letter)
 *   over      a text whose end is cut off by its box without an ellipsis, or that stands outside the window
 */
export function squeezedInPage(root) {
  const out = { squeezed: [], over: [] };
  const host = document.querySelector(root);
  if (!host) return { squeezed: ['no ' + root], over: [] };
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.data.replace(/\s+/g, ' ').trim(); const el = n.parentElement;
    if (text.length < 12 || !el || el.closest('.visually-hidden, svg, [hidden], script, style') || !el.checkVisibility()) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0);
    if (!rects.length) continue;
    const lines = new Set(rects.map((r) => Math.round(r.top))).size;
    if (lines >= 4 && text.length / lines < 6) { out.squeezed.push(text.slice(0, 60) + ' · ' + lines + ' lines'); continue; }
    const right = Math.max(...rects.map((r) => r.right));
    const cs = getComputedStyle(el);
    if (cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible') continue;
    let clipped = right > innerWidth + 1;
    for (let p = el; p && p !== host.parentElement && !clipped; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (/auto|scroll/.test(c.overflowX)) break;
      if (/hidden|clip/.test(c.overflowX) && !/ellipsis/.test(c.textOverflow) && right > p.getBoundingClientRect().right + 1) clipped = true;
      if (/ellipsis/.test(c.textOverflow)) break;
    }
    if (clipped) out.over.push(text.slice(0, 60));
  }
  return out;
}
