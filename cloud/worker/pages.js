/**
 * The one page a person sees on their own server (v4.21.0, Claude & ChatGPT, WP3):
 * the sign-in page Claude or ChatGPT opens, which asks for the pairing code The
 * Curator shows on their computer. Everything that came from the client (its
 * name, its address) is escaped. No script, no outside resource.
 */
import { escapeHtml as e } from './util.js';

export const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; frame-ancestors 'none'";

const WHERE = 'The code is in The Curator on your computer: Setup › Claude &amp; ChatGPT › <b>Show a code</b>.';

export const PROBLEM_WORDS = {
  wrong: (left) => `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
  burnt: () => 'Too many wrong codes. Show a new code in The Curator.',
  'no-page': () => 'This page has ended. Start again from Claude or ChatGPT.',
  closed: () => 'Too many sign-ins were started today. Show a new code in The Curator, then start again from Claude or ChatGPT.',
  expired: () => 'This code has ended: a code lasts 10 minutes. Show a new one in The Curator and type it here.',
  'no-code': () => 'No pairing code is waiting. Show one in The Curator, then type it here.',
};

function shell(title, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title>
<style>
:root{color-scheme:light dark;--fg:#1c1b19;--bg:#faf8f4;--muted:#5f5b53;--line:#d9d3c7;--accent:#2f5d50;--warn:#8a4b12}
@media (prefers-color-scheme:dark){:root{--fg:#ece8e1;--bg:#1b1a18;--muted:#aaa397;--line:#3a3732;--accent:#8cc5b3;--warn:#f0b07a}}
body{margin:0;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--fg);background:var(--bg)}
main{max-width:30rem;margin:0 auto;padding:2.5rem 1.25rem}
h1{font-size:1.35rem;margin:0 0 .75rem}p{margin:.5rem 0}.muted{color:var(--muted);font-size:.93rem}
.problem{color:var(--warn);font-weight:600}
label{display:block;margin:1.25rem 0 .4rem;font-weight:600}
input[type=text]{width:100%;box-sizing:border-box;font:600 1.6rem/1.2 ui-monospace,Menlo,monospace;letter-spacing:.2em;padding:.6rem .7rem;border:1px solid var(--line);border-radius:.5rem;background:transparent;color:var(--fg)}
.row{display:flex;gap:.75rem;margin-top:1.25rem}
button{font:inherit;padding:.6rem 1.2rem;border-radius:.5rem;border:1px solid var(--line);background:transparent;color:var(--fg);cursor:pointer}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--bg);font-weight:600}
</style></head><body><main>${body}</main></body></html>`;
}

/**
 * The sign-in page. `d` holds describeConsent()'s facts (or the same fields
 * carried in the form after a wrong code); `problem` a sentence or ''.
 */
export function signInPage(d, handle, problem = '', closed = false) {
  const name = e(d.clientName || 'An app');
  const from = d.clientDomain
    ? `Published by <b>${e(d.clientDomain)}</b>.`
    : 'This app gave its own name; check that it is the one you are adding.';
  const loop = d.redirectIsLoopback
    ? '<p class="problem">This sends access to an app on a computer. Continue only if you just started connecting from it.</p>'
    : '';
  const form = closed ? '' : `
<form method="post" autocomplete="off">
<input type="hidden" name="handle" value="${e(handle)}">
<input type="hidden" name="client" value="${name}">
<input type="hidden" name="client_domain" value="${e(d.clientDomain || '')}">
<input type="hidden" name="host" value="${e(d.redirectHost || '')}">
<input type="hidden" name="loop" value="${d.redirectIsLoopback ? '1' : ''}">
<label for="code">Pairing code</label>
<input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="9" placeholder="0000 0000" autofocus>
<div class="row"><button class="primary" name="decision" value="approve">Allow</button><button name="decision" value="deny">Cancel</button></div>
</form>`;
  return shell(`Connect ${name} to My Curator Cloud MCP`, `
<h1>Connect ${name} to My Curator Cloud MCP</h1>
<p>${name} asks to read your Curator brain. It can save only if you switch that on in The Curator, under Setup, Claude &amp; ChatGPT.</p>
<p class="muted">${from} Access goes to <b>${e(d.redirectHost || '')}</b>.</p>
${loop}
<p>${WHERE}</p>
${problem ? `<p class="problem" role="alert">${e(problem)}</p>` : ''}
${form}`);
}

export function messagePage(title, line) {
  return shell(e(title), `<h1>${e(title)}</h1><p>${e(line)}</p>`);
}

export function homePage() {
  return shell('My Curator Cloud MCP', '<h1>My Curator Cloud MCP</h1><p>This is your own server for Claude and ChatGPT on your phone and the web. It reads the copy of your brain that Backup keeps. Claude and ChatGPT can save only if you switch that on in The Curator, under Setup, Claude &amp; ChatGPT.</p><p class="muted">Add it in Claude or ChatGPT with this address followed by <b>/mcp</b>.</p>');
}
