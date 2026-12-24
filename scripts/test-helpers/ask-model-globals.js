// test-helpers/ask-model-globals.js — v4.24.0. Suites that lift Ask's task functions out of
// views/chat.js into `new Function` sandboxes meet the names of the model choice and "Try once".
// Here they stand as "nothing to say": no model is gone, nothing is tried, Pro is off. What they
// really do is test-model-chooser.js's and test-model-choice.js's subject. A suite that wants
// another answer sets the global itself.
const quiet = { goneNow: () => null, goneAsk: () => null, openAskChooser: () => {}, dropTrial: () => {}, takeTryOnce: () => null, isPro: () => false, onProChange: () => () => {},
  trialHtml: () => '', renderTriedAnswer: () => '', composerNoticeHtml: () => '', patchComposerNotice: () => {}, startTrial: () => {}, tryNextHtml: () => '', secondsWords: (ms) => Math.round(ms / 1000) + ' s',
  modelButtonHtml: () => '', showToast: () => {}, stopPro: null };
for (const [k, v] of Object.entries(quiet)) if (!(k in globalThis)) globalThis[k] = v;
