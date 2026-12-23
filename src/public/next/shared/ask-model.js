// shared/ask-model.js — the person's own model for Ask, kept in the browser (v4.24.0).
//
// ONE place reads and writes it: Ask, Home's box, Settings and the model chooser.
// Two keys since v3: the model's id and its provider. No pick = Ask uses the model
// that builds the wiki. Never throws: a private window keeps nothing.

export const LS_ASK_MODEL = 'curator-next-chat-model';
export const LS_ASK_PROVIDER = 'curator-chat-model-provider';
const PROVIDERS = ['gemini', 'anthropic', 'openrouter'];

/** { provider, id } or null. The provider of an old pick without one is read from its id. */
export function readAskModel(storage = globalThis.localStorage) {
  try {
    const id = storage.getItem(LS_ASK_MODEL);
    if (!id) return null;
    const p = storage.getItem(LS_ASK_PROVIDER);
    const guess = id.includes('/') ? 'openrouter' : /^claude/.test(id) ? 'anthropic' : 'gemini';
    // An OpenRouter id always has a "/" and the others never do: a provider that contradicts the id is a leftover.
    return { provider: PROVIDERS.includes(p) && (p === 'openrouter') === id.includes('/') ? p : guess, id };
  } catch { return null; }
}
export function writeAskModel(pick, storage = globalThis.localStorage) {
  try {
    if (!pick) { storage.removeItem(LS_ASK_MODEL); storage.removeItem(LS_ASK_PROVIDER); return; }
    storage.setItem(LS_ASK_MODEL, pick.id);
    storage.setItem(LS_ASK_PROVIDER, pick.provider);
  } catch { /* nothing kept; the caller's own state still holds for this visit */ }
}

// "Try once" pressed where there is no question (Settings): Ask takes it up when it opens.
let waiting = null;
export function setTryOnce(row) { waiting = row || null; }
export function takeTryOnce() { const w = waiting; waiting = null; return w; }
