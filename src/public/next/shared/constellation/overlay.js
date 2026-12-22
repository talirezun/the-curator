/**
 * shared/constellation/overlay.js: THE WORDS AND LINES OVER THE MAP, drawn again in every frame of a movement
 * WITHOUT adding or taking away one node.
 *
 * WHY (v4.22.0, E1 finding 1; measured on 3,500 pages, seven answers, about 50 titles). The app's stylesheets hold
 * `:has()` rules, one of them on `body` (shared/toast.css) and two on `.cst`. While they stand, ONE node inserted or
 * removed anywhere makes Chrome compute the style of the whole page again: about 1,500 elements, 7 ms, twice a frame,
 * on Ask with an open conversation. `textContent = …` and the `hidden` attribute do the same. A class, a style, an
 * attribute, or the data of a text node that is already there costs the one element.
 *
 * So the overlay keeps its elements in pools. An element that is not needed gets the class `cst-off` (not displayed) and
 * loses its own class, so nothing that looks for `.cst-title` finds it. An insertion happens only when a frame needs
 * more elements of a kind than any frame before it.
 *
 * A part is `document.createElement`'s element with what was last written to it, so an unchanged value is not written.
 */

const SVG = 'http://www.w3.org/2000/svg';
export const OFF = 'cst-off';

/** One element of the overlay. `text: true` gives it a text node of its own. */
export function createPart(tag, o) {
  const x = o || {};
  const el = x.svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
  let cls = null; let css = null; let data = '';
  let node = null;
  if (x.text) { node = document.createTextNode(''); el.appendChild(node); }
  const attrs = new Map();
  const part = {
    el,
    cls(v) { if (v !== cls) { cls = v; el.setAttribute('class', v); } return part; },
    css(v) { if (v !== css) { css = v; el.style.cssText = v; } return part; },
    text(v) { if (v !== data) { data = v; node.data = v; } return part; },
    attr(k, v) { if (attrs.get(k) !== v) { attrs.set(k, v); el.setAttribute(k, v); } return part; },
    off() { return part.cls(OFF); },
  };
  return part;
}

/** Parts of one kind, in order, inside `host`: begin() · next() for each · end() puts the rest away. */
export function createPool(host, make) {
  const parts = []; let used = 0;
  return {
    begin() { used = 0; },
    next() {
      if (used === parts.length) { const p = make().off(); host.appendChild(p.el); parts.push(p); }
      return parts[used++];
    },
    end() { for (let k = used; k < parts.length; k++) parts[k].off(); },
    /** Nothing of this kind is drawn. */
    clear() { used = 0; for (const p of parts) p.off(); },
  };
}

/** A pool of SVG shapes in a group of its own, so the kinds keep their order whatever a frame needs of each. */
export function createSvgPool(svg, tag) {
  const g = document.createElementNS(SVG, 'g'); svg.appendChild(g);
  return createPool(g, () => createPart(tag, { svg: true }));
}
