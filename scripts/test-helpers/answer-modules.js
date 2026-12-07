// test-helpers/answer-modules.js — load the Ask answer body's REAL modules in
// Node (CONTRACT Amendment 6, package H). shared/markdown.js imports
// `{ icon }` from ../app.js, which needs a browser; this module registers a
// resolve hook that answers ONLY a shared/*.js module's `../app.js` with a
// two-function stand-in (icon → '', escapeHtml → the app's escape), then
// imports the real shared/answer.js and views/chat/answer-*.js. Every other
// import is the real file. Replaces the `new Function` loaders, which cannot
// follow answer.js's import of the kit table.
//
//   const { A, AM, AP, AA, RD } = await loadAnswerModules();
import { register } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOOK = `export async function resolve(s, c, n) {
  if (s === '../app.js' && c.parentURL && /\\/shared\\/[a-z-]+\\.js$/.test(c.parentURL)) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export const icon = () => ""; export const escapeHtml = (s) => String(s == null ? "" : s).split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split(String.fromCharCode(34)).join("&quot;");'), shortCircuit: true };
  }
  return n(s, c);
}`;
let registered = false;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const url = (p) => pathToFileURL(join(ROOT, p)).href;

export async function loadAnswerModules() {
  if (!registered) { register('data:text/javascript,' + encodeURIComponent(HOOK)); registered = true; }
  const [A, AM, AP, AA, RD] = await Promise.all([
    import(url('src/public/next/shared/answer.js')),
    import(url('src/public/next/views/chat/answer-model.js')),
    import(url('src/public/next/views/chat/answer-parts.js')),
    import(url('src/public/next/views/chat/answer-actions.js')),
    import(url('src/public/next/views/chat/read-drawer.js')),
  ]);
  return { A, AM, AP, AA, RD };
}
