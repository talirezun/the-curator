/**
 * src/brain/first-step.js — THE FIRST NEXT STEP OF A HANDOFF, as one plain line: All projects (v4.24.0) and the week on
 * Pro's Home (v4.24.1) say the same one. Pure.
 */
import { handoffSections } from '../public/next/views/projects/handoff-view.js';

export const NEXT_CHARS = 220;
/** The first of the next steps, as one plain line. '' when the handoff names none. Pure. */
export function firstStep(text, max = NEXT_CHARS) {
  const part = handoffSections(text).find((s) => s.id === 'next');
  const line = part ? part.body.split('\n').map((l) => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s+)?/i, '').trim()).find(Boolean) || '' : '';
  const plain = line.replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a).replace(/\s+/g, ' ');
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).replace(/[\s,;:(]+$/, '') + '…';
}
