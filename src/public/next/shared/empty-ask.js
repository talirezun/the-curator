// shared/empty-ask.js — v4.23.0: Ask pressed with nothing typed, on Home and on Ask.
//
// Nothing is sent. The box takes the focus and its ring, and its own empty line
// says what it waits for, so nothing on the page moves. The first letter, or
// leaving the box, puts its usual words back. The mark stands on the text field:
// Home's repaint keeps the box's children, but not an attribute added to the box.
import { say } from './copy.js';

export const EMPTY_ASK = 'Type your question, then press Ask';

export function waitForQuestion(text) {
  if (!text) return;
  text.focus();
  say(EMPTY_ASK + '.');
  if (text.hasAttribute('data-waits')) return;
  const usual = text.getAttribute('placeholder') || '';
  text.setAttribute('data-waits', '');
  text.setAttribute('placeholder', EMPTY_ASK);
  const done = () => {
    text.removeEventListener('input', done); text.removeEventListener('blur', done);
    text.removeAttribute('data-waits');
    // A selection on the map may have given the box its own words meanwhile.
    if (text.getAttribute('placeholder') === EMPTY_ASK) text.setAttribute('placeholder', usual);
  };
  text.addEventListener('input', done); text.addEventListener('blur', done);
}
