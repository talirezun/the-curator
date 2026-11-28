// test-helpers/chat-globals.js — v4.5.0 (CONTRACT-chat-v4).
//
// Suites that lift Chat's task functions (startCompile, runCompile,
// deleteConversationRow, deleteSelectedConversations) into `new Function`
// sandboxes now meet one more free name: `focusOffBody`, the "never leave
// focus on <body>" helper. Importing this module puts the REAL function (cut
// out of views/chat.js, never a stub) on globalThis, the way
// net-globals.js does for shared/net.js. In plain Node it reads the global
// `document`, which does not exist, so it returns at once; its behaviour is
// test-chat-page.js §10b's subject, in a fake document.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src/public/next/views/chat.js'), 'utf8');
const m = /\nfunction focusOffBody\(\.\.\.selectors\) \{[\s\S]*?\n\}\n/.exec(src);
if (!m) throw new Error('chat-globals: focusOffBody not found in views/chat.js');
if (!('focusOffBody' in globalThis)) globalThis.focusOffBody = new Function(m[0] + '\nreturn focusOffBody;')();
