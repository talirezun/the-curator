// The machine this app runs on. v4.17.0 (owner A26): the words a user reads say
// "this computer" on every OS, never "this Mac" / "this PC"; the platform itself
// (browserPlatform) still decides OS-specific behaviour.
//
// The server is local-only (127.0.0.1), so the browser that draws the page runs
// on the same machine as the server and `navigator` is a truthful source. A view
// that already holds the install status (`data.platform`) passes that instead.
// Outside a browser (the DOM-free suites import these modules) there is no
// `document`; the default there is 'darwin' so the original macOS strings stay
// byte-identical, and a suite pins another platform with setPlatform().

let forced = null;

/** Test seam: pin the platform ('darwin' | 'win32' | 'linux' | '' for unknown); null clears. */
export function setPlatform(p) { forced = p === undefined ? null : p; }

/** 'darwin' | 'win32' | 'linux' | '' (unknown). */
export function browserPlatform() {
  if (forced !== null) return forced;
  if (typeof document === 'undefined') return 'darwin';
  try {
    const n = globalThis.navigator || {};
    const s = String((n.userAgentData && n.userAgentData.platform) || n.platform || n.userAgent || '');
    if (/win/i.test(s) && !/darwin/i.test(s)) return 'win32';
    if (/mac|iphone|ipad/i.test(s)) return 'darwin';
    if (/linux|x11|cros/i.test(s)) return 'linux';
  } catch { /* fall through */ }
  return '';
}

/** 'computer' — for "this <word>" (A26: one word on every OS). Callers may still pass a platform. */
export function machineWord() {
  return 'computer';
}
