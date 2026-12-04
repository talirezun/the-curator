/**
 * src/brain/computer-name-rule.js — v4.12.0 (C-1): the ONE validation of a
 * computer's name, on write AND read. A leaf module with no imports, so
 * config.js can use it without joining the brain's import graph (a static
 * import of computers.js from config.js reordered module evaluation and broke
 * ingest's start-up). Re-exported by computers.js.
 */
export const COMPUTER_NAME_MAX = 40;

// C0, DEL, C1, bidi embeddings/overrides/isolates, plus LRM/RLM/ALM.
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f‎‏؜‪-‮⁦-⁩]/u;
const FORBIDDEN_RE = /[/\\:~<>"`]/;
// Credential shapes: the token prefixes the app's scrubbers know, and a long
// unbroken token-like run (a real computer name has spaces or is short).
const CREDENTIAL_RE = /(?:^|[^A-Za-z0-9])(?:ghp_|github_pat_|gho_|ghu_|ghs_|ghr_|sk-|xox[abposr]?-?|AIza|AKIA)|^(?:ghp_|github_pat_|sk-|xox)/i;
const TOKEN_RUN_RE = /[A-Za-z0-9_+=-]{24,}/;

/**
 * The one validation, used on write AND on read. Returns the clean name or null.
 * NFC; trimmed; inner whitespace collapsed; 1–40 code points.
 */
export function cleanComputerName(s) {
  if (typeof s !== 'string') return null;
  let v = s.normalize('NFC');
  if (CONTROL_RE.test(v)) return null;
  v = v.trim().replace(/\s+/gu, ' ');
  if (!v) return null;
  if ([...v].length > COMPUTER_NAME_MAX) return null;
  if (v.startsWith('.')) return null;
  if (FORBIDDEN_RE.test(v)) return null;
  if (CREDENTIAL_RE.test(v) || TOKEN_RUN_RE.test(v)) return null;
  return v;
}

