/**
 * shared/page-kind.js — A PAGE'S TYPE, AS EVERY SCREEN SHOWS IT (pre-release
 * consistency pass, owner 2026-12-08: "a constellation cannot be a totally
 * separate design … the fine things: icons, buttons, colours of specific nodes
 * or data, if it's a concept, a summary").
 *
 * ONE word, ONE tag, ONE icon for a page's type wherever Ask or the Map shows a
 * single page: the map's hover card and page card, Connect's steps, Sources'
 * Pro kind column and the read drawer's rows.
 *
 *   pageKindOf(kind)    'entity' | 'concept' | 'summary' | 'page' (anything else)
 *   pageKindTag(kind)   the kit's TAG (shared/labels.js tag) with the page-type
 *                       DATA dot — `kit-tag-dot-<type>`, painted by
 *                       shared/marker.css from the app's type tokens
 *                       (--type-entity / --type-concept / --type-summary,
 *                       tokens/color.css, both themes). A page outside the
 *                       three folders is a plain tag, no dot.
 *   pageKindIcon(kind)  the icons.js name the app draws for that page: 'source'
 *                       for a summary (one per source, as Your brain's Pages
 *                       list), 'page' for the rest.
 *
 * The words are Ask's own (entity · concept · summary · page). The map's DOTS
 * keep their domain's colour (decided 2026-12-08: dots by type are the next
 * release); only the type's tag carries the type colour, as the ingest report's
 * page list does. DOM-free: returns strings.
 */
import { tag } from './labels.js';

export const PAGE_KINDS = Object.freeze(['entity', 'concept', 'summary']);

export function pageKindOf(kind) {
  return PAGE_KINDS.indexOf(kind) !== -1 ? kind : 'page';
}

export function pageKindTag(kind) {
  const k = pageKindOf(kind);
  return k === 'page' ? tag({ label: 'page' }) : tag({ label: k, type: k });
}

export function pageKindIcon(kind) {
  return pageKindOf(kind) === 'summary' ? 'source' : 'page';
}
