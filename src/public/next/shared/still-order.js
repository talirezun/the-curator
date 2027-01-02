/**
 * shared/still-order.js — a drawn list keeps its order while a press may land on it.
 *
 * Rows that need the person come first, and what needs them arrives in several
 * answers after a page opens. Without this guard, rows swap under the pointer
 * and a press hits the neighbour.
 *
 *   JUST_CAME_MS  after the first drawing, the order stands for this long
 *   HAND_MS       after any pointer movement or press, the order stands for this long
 *
 * While the pointer is over `area` (:hover) or keyboard focus is inside it
 * (:focus-visible), no timer runs: it waits for pointerleave / focusout once
 * and looks again. In the other cases one timer runs for the missing time + 10 ms.
 */

export const JUST_CAME_MS = 2000;
export const HAND_MS = 800;

const DOC_OPTS = { passive: true, capture: true };
const ONCE_OPTS = { once: true };
const TIMER_PAD_MS = 10;

export function createStillOrder({
  area,
  doc = globalThis.document,
  now = Date.now,
  later = setTimeout,
  cancel = clearTimeout,
} = {}) {
  let hasHeld = false;
  let heldSig;
  let heldVal = null;
  let firstAt = null;
  let lastHandAt = -Infinity;
  let listening = false;
  let timerId = null;
  let waitingCb = null;
  const areaListeners = [];

  const safeNow = () => {
    try { return Number(now()); } catch { return 0; }
  };

  const findArea = () => {
    if (!doc || !area || typeof doc.querySelector !== 'function') return null;
    try { return doc.querySelector(area); } catch { return null; }
  };

  const isHovered = (el) => {
    if (!el || typeof el.matches !== 'function') return false;
    try { return el.matches(':hover') === true; } catch { return false; }
  };

  const isFocused = (el) => {
    if (!el) return false;
    try {
      if (typeof el.matches === 'function' && el.matches(':focus-visible') === true) return true;
    } catch { /* ignore unsupported selector */ }
    try {
      if (typeof el.querySelector === 'function' && el.querySelector(':focus-visible') !== null) return true;
    } catch { /* ignore unsupported selector */ }
    return false;
  };

  const clearTimer = () => {
    if (timerId !== null) {
      const id = timerId;
      timerId = null;
      try { cancel(id); } catch { /* ignore */ }
    }
  };

  const clearAreaListeners = () => {
    while (areaListeners.length > 0) {
      const [el, type, fn] = areaListeners.pop();
      try {
        if (el && typeof el.removeEventListener === 'function') {
          el.removeEventListener(type, fn);
        }
      } catch { /* ignore */ }
    }
  };

  const clearWait = () => {
    waitingCb = null;
    clearTimer();
    clearAreaListeners();
  };

  const onHand = () => {
    lastHandAt = safeNow();
  };

  const checkBlock = () => {
    if (!doc) return { free: true, hovered: false, focused: false, el: null, waitMs: 0 };

    const el = findArea();
    const hovered = isHovered(el);
    const focused = isFocused(el);
    if (hovered || focused) {
      return { free: false, hovered, focused, el, waitMs: 0 };
    }

    const t = safeNow();
    const cameWait = firstAt === null ? 0 : Math.max(0, JUST_CAME_MS - (t - firstAt));
    const handWait = lastHandAt === -Infinity ? 0 : Math.max(0, HAND_MS - (t - lastHandAt));
    const waitMs = Math.max(cameWait, handWait);
    return { free: waitMs <= 0, hovered: false, focused: false, el, waitMs };
  };

  // Focus that goes from one row to the next is nowhere for a moment: looked at once the event is over, not inside it.
  const onAreaEvent = () => {
    clearAreaListeners();
    clearTimer();
    timerId = later(onTimer, 0);
  };

  const onTimer = () => {
    timerId = null;
    look();
  };

  const arm = (state) => {
    clearTimer();
    clearAreaListeners();
    if (typeof waitingCb !== 'function') return;

    if (state.hovered || state.focused) {
      const el = state.el;
      if (el && typeof el.addEventListener === 'function') {
        if (state.hovered) {
          try {
            el.addEventListener('pointerleave', onAreaEvent, ONCE_OPTS);
            areaListeners.push([el, 'pointerleave', onAreaEvent]);
          } catch { /* ignore */ }
        }
        if (state.focused) {
          try {
            el.addEventListener('focusout', onAreaEvent, ONCE_OPTS);
            areaListeners.push([el, 'focusout', onAreaEvent]);
          } catch { /* ignore */ }
        }
      }
      return;
    }

    if (state.waitMs > 0) {
      try {
        timerId = later(onTimer, state.waitMs + TIMER_PAD_MS);
      } catch {
        timerId = null;
      }
    }
  };

  const look = () => {
    if (typeof waitingCb !== 'function') {
      clearWait();
      return;
    }
    const state = checkBlock();
    if (state.free) {
      const cb = waitingCb;
      clearWait();
      cb();
      return;
    }
    arm(state);
  };

  function begin() {
    hasHeld = false;
    heldSig = undefined;
    heldVal = null;
    firstAt = null;
    lastHandAt = -Infinity;
    clearWait();

    if (!listening && doc && typeof doc.addEventListener === 'function') {
      try {
        doc.addEventListener('pointermove', onHand, DOC_OPTS);
        doc.addEventListener('pointerdown', onHand, DOC_OPTS);
        listening = true;
      } catch { /* ignore */ }
    }
  }

  function end() {
    clearWait();
    if (listening && doc && typeof doc.removeEventListener === 'function') {
      try {
        doc.removeEventListener('pointermove', onHand, DOC_OPTS);
        doc.removeEventListener('pointerdown', onHand, DOC_OPTS);
      } catch { /* ignore */ }
    }
    listening = false;
  }

  function free(cb) {
    if (!doc) {
      clearWait();
      return true;
    }
    const state = checkBlock();
    if (state.free) {
      clearWait();
      return true;
    }
    if (typeof cb === 'function') {
      waitingCb = cb;
      arm(state);
    }
    return false;
  }

  function take(sig, value, cb) {
    if (!hasHeld) {
      hasHeld = true;
      heldSig = sig;
      heldVal = value;
      firstAt = safeNow();
      return value;
    }
    if (sig === heldSig) {
      heldVal = value;
      clearWait();
      return value;
    }
    if (free(cb)) {
      heldSig = sig;
      heldVal = value;
      return value;
    }
    return heldVal;
  }

  function held() {
    return hasHeld ? heldVal : null;
  }

  return { begin, end, free, take, held };
}
