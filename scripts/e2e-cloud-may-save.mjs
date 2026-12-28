#!/usr/bin/env node
/**
 * e2e-cloud-may-save.mjs: LIVE_LOCAL. Setup › Claude & ChatGPT, "May save" and "Waiting" (picture C), pressed for real, at
 * 1440 docked and 375 px, dark and light. Nothing is sent anywhere. SHOTS=<folder> keeps pictures.
 */
import { inBrowser, delay } from './test-helpers/cloud-setup-browser.mjs';
await inBrowser('e2e-cloud-may-save', async ({ start, press, X, until, step, shot, fits, say, sent, size, focus, key }) => {
  const on = (id) => X((x) => (document.getElementById(x) || { getAttribute: () => null }).getAttribute('aria-checked'), id);
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1); yesterday.setHours(21, 34, 0, 0);
  for (const [name, w, h, theme] of [['1440-dark', 1440, 1000, 'dark'], ['1440-light', 1440, 1000, 'light'], ['375-dark', 375, 812, 'dark']]) {
    console.log('\n' + name); await size(w, h); await start({}, theme);
    if (!await until('the switch', () => !!document.getElementById('su-ph-may-claude'), null, 6000).catch(() => null)) { step('there is a switch “Claude may save”', false); return; }
    step('both off, nothing waits: two switches, no number', await on('su-ph-may-claude') === 'false' && await on('su-ph-may-chatgpt') === 'false' && !/Waiting/.test(await say()) && await fits());
    const y0 = await X(() => document.getElementById('su-ph-may-claude').getBoundingClientRect().top - document.getElementById('su-ph-apps').getBoundingClientRect().top);
    await press('su-ph-may-claude'); await until('the question', () => !!document.getElementById('su-ph-may-go')); await delay(200); await shot(name + '-question');
    step('the first one: the question, Laptop named, nothing sent, the switch still off', /You also have: Laptop\./.test(await say()) && (await sent('/api/cloud/recording')).length === 0 && await on('su-ph-may-claude') === 'false' && await fits(), await say());
    step('the focus is on its button, and the switch did not move', await focus() === 'su-ph-may-go' && Math.abs(y0 - await X(() => document.getElementById('su-ph-may-claude').getBoundingClientRect().top - document.getElementById('su-ph-apps').getBoundingClientRect().top)) < 1);
    await press('su-ph-may-not'); await until('gone', () => !document.getElementById('su-ph-may-go')); step('Not now: gone, nothing sent, the focus back on the switch', (await sent('/api/cloud/recording')).length === 0 && await focus() === 'su-ph-may-claude');
    await press('su-ph-may-claude'); await press('su-ph-may-go'); await until('sent', () => !!window.__x.hold); await delay(200);
    step('sent, not answered: still off, and busy', await on('su-ph-may-claude') === 'false' && await X(() => document.getElementById('su-ph-may-claude').getAttribute('aria-busy') === 'true'));
    await X(() => window.__x.hold()); await until('on', () => document.getElementById('su-ph-may-claude').getAttribute('aria-checked') === 'true');
    step('answered: on, Claude alone, the focus on it', JSON.stringify(await sent('/api/cloud/recording')) === '[{"claude":true}]' && await on('su-ph-may-chatgpt') === 'false' && await focus() === 'su-ph-may-claude', await sent('/api/cloud/recording'));
    await X(() => { window.__x.hold = null; }); await key(' '); await until('sent by the keyboard', () => !!window.__x.hold); await X(() => window.__x.hold()); await until('off', () => document.getElementById('su-ph-may-claude').getAttribute('aria-checked') === 'false'); step('the space bar switches it off again', true);
    await X(() => { window.__x.hold = null; window.__x.sent.length = 0; }); await press('su-ph-may-chatgpt'); await until('ChatGPT sent', () => !!window.__x.hold); await X(() => window.__x.hold()); await until('ChatGPT on', () => document.getElementById('su-ph-may-chatgpt').getAttribute('aria-checked') === 'true');
    step('ChatGPT pressed: on, ChatGPT alone, the focus on it', JSON.stringify(await sent('/api/cloud/recording')) === '[{"chatgpt":true}]' && await on('su-ph-may-claude') === 'false' && await focus() === 'su-ph-may-chatgpt' && await fits(), await sent('/api/cloud/recording'));
    await X(() => { window.__x.hold = null; }); await press('su-ph-may-chatgpt'); await until('sent again', () => !!window.__x.hold); await X(() => window.__x.hold()); await until('ChatGPT off', () => document.getElementById('su-ph-may-chatgpt').getAttribute('aria-checked') === 'false'); step('pressed again it is off', true);
    await start({ status: { chatgptMaySave: false } }, theme); await until('the one switch', () => !!document.getElementById('su-ph-may-claude'));
    const held = await say(); step('held back: Claude’s switch alone, and ChatGPT only reads for now', await on('su-ph-may-chatgpt') === null && /ChatGPT can only read for now\./.test(held) && await fits(), held); await shot(name + '-held');
    await start({ status: { recorded: true }, saves: { ok: true, waiting: 7, oldest: yesterday.toISOString(), recording: { claude: true, chatgpt: false }, heldBy: null } }, theme);
    await until('the rows', () => /7 saves/.test(document.querySelector('#setup-dock .su-flow').innerText)); await X(() => document.getElementById('su-ph-may-claude').scrollIntoView({ block: 'center' })); await shot(name + '-waiting');
    const t = await say(); step('seven wait since yesterday 21:34; both have a switch, and one text for both', /7 saves The oldest from yesterday 21:34\. Back up now brings them home\./.test(t) && await on('su-ph-may-chatgpt') === 'false' && /They add to brains you start there/.test(t) && !/only read for now/.test(t) && await fits(), t);
    step('Claude is on and signed in: the short row Read-only? with its button', /Read-only\? If an app still says so, it needs the new tools once\. Show me how/.test(t) && !/Disconnect/.test(t), t);
    const n = (await sent('/api/cloud/saves')).length; await delay(4000); step('left alone it asks nothing more', (await sent('/api/cloud/saves')).length === n && n === 1, n);
    // "Read-only?" with both apps on: the steps, a code inside Claude's, and back to the button.
    await start({ status: { recorded: true }, saves: { ok: true, waiting: 0, oldest: null, recording: { claude: true, chatgpt: true }, heldBy: null } }, theme);
    await until('the row', () => !!document.getElementById('su-ph-tools')); const inDock = () => X(() => document.getElementById('setup-dock').contains(document.activeElement)), top = (id) => X((x) => document.getElementById(x).getBoundingClientRect().top, id);
    await X(() => document.getElementById('su-ph-tools').scrollIntoView({ block: 'center' })); await shot(name + '-tools-row'); step('the row fits', await fits());
    await press('su-ph-tools'); await until('the steps', () => /Refresh tools/.test(document.querySelector('#setup-dock .su-flow').innerText)); await shot(name + '-tools-open');
    const s = await say(); step('Show me how: Claude with four steps, then ChatGPT with three, one Show a code', /^Claude 1 On claude\.ai .* 2 Press Disconnect, then Connect 3 .* Show a code 4 Start a new chat ChatGPT 1 On chatgpt\.com .* 2 .*Refresh tools 3 Start a new chat$/.test(s) && await X(() => document.querySelectorAll('#setup-dock [data-su-act="ph-pair"]').length) === 1 && await fits() && await inDock(), s);
    await X(() => document.getElementById('su-ph-pair').scrollIntoView({ block: 'center' })); await delay(200); const y1 = await top('su-ph-pair'); await press('su-ph-pair'); await until('the code', () => /4821 7730/.test(document.querySelector('#setup-dock .su-flow').innerText)); await delay(200); await shot(name + '-tools-code');
    step('the code opens under its button, which did not move and keeps the focus', Math.abs(await top('su-ph-pair') - y1) < 1 && await focus() === 'su-ph-pair' && await fits(), [y1, await top('su-ph-pair'), await focus()]);
    await press('su-level-back'); await until('the row again', () => !!document.getElementById('su-ph-tools')); step('Back: the page again, the focus on Show me how', await focus() === 'su-ph-tools', await focus());
    if (w >= 800) {
      await press('su-wide'); await press('su-ph-tools'); await until('the steps, full width', () => !!document.querySelector('.su-w .su-gs')); await delay(300); await shot(name + '-tools-wide');
      const gap = await X(() => document.getElementById('su-level-back').getBoundingClientRect().top - [...document.querySelectorAll('.su-w .su-gs')].pop().getBoundingClientRect().bottom); const wide = await fits() && gap >= 16;
      await press('su-level-back'); await until('the row, full width', () => !!document.getElementById('su-ph-tools')); step('full width: the same steps, Back under them with room, and the focus back on the button', wide && await focus() === 'su-ph-tools', [gap, await focus()]); await press('su-wide'); await delay(300);
    }
    const closed = () => until('closed', () => { const d = document.getElementById('setup-dock'); return !d || !d.getBoundingClientRect().width || !d.querySelector('.su-flow'); });
    await key('Escape'); await closed(); await delay(200); const beside = await focus();
    await start({ status: { recorded: true }, saves: { ok: true, waiting: 0, oldest: null, recording: { claude: true, chatgpt: true }, heldBy: null } }, theme); await until('the row', () => !!document.getElementById('su-ph-tools')); await X(() => document.getElementById('su-ph-tools').focus());
    await key('Enter'); await until('the steps by the keyboard', () => /Refresh tools/.test(document.querySelector('#setup-dock .su-flow').innerText)); await key('Escape'); await closed(); await delay(200); step('Enter opens them; Escape closes Setup and puts the focus where it does from the page beside it', await focus() === beside && (w < 800 || beside === 'rail-setup'), [beside, await focus()]); console.log('    focus after Escape: ' + (beside || 'nothing'));
    await start({ saves: { ok: false, code: 'saves-silent', words: 'Your server did not answer.', fix: 'Try again.', waiting: 7 } }, theme); await until('not known', () => /Not known/.test(document.querySelector('#setup-dock .su-flow').innerText));
    step('silent: not known, no switch, no 0', await on('su-ph-may-claude') === null && /When last asked: 7/.test(await say()) && !/\b0 saves|No saves/.test(await say()) && await fits(), await say()); await shot(name + '-silent');
  }
});
