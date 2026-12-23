/**
 * src/brain/same-user.js — v4.24.0: does the program that sent this request
 * belong to the user account the app runs in?
 *
 * The port on 127.0.0.1 is open to every account of the computer, and every
 * header can be written by hand. What another account cannot do is own a
 * connection of THIS account: `lsof`, run without special rights, lists only
 * this account's programs, and Linux names the owner of each connection. Asked
 * before the kept Cloudflare token deletes the person's server. A program of
 * the same account is not stopped: it could read the token's file as well.
 *
 * → true only when it is certain. Windows gives no such answer here, so it is
 * never certain there, and the person pastes a token instead.
 */
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';

/** Linux: the owner of the client's end of the connection, or null. Pure over /proc/net/tcp's text. */
export function ownerInProc(text, clientPort, serverPort) {
  const hex = (n) => n.toString(16).toUpperCase().padStart(4, '0');
  for (const l of String(text).split('\n')) {
    const f = l.trim().split(/\s+/);
    if (f[1] === '0100007F:' + hex(clientPort) && f[2] === '0100007F:' + hex(serverPort) && f[3] === '01') return Number(f[7]);
  }
  return null;
}
/** macOS: does lsof's list (field output, names) hold the client's end? Pure. */
export function endInLsof(text, clientPort, serverPort) {
  return String(text).split('\n').includes(`n127.0.0.1:${clientPort}->127.0.0.1:${serverPort}`);
}

export async function fromThisUser(req, { platform = process.platform } = {}) {
  const { remotePort, localPort } = (req && req.socket) || {};
  if (!Number.isInteger(remotePort) || !Number.isInteger(localPort)) return false;
  try {
    if (platform === 'linux') return ownerInProc(await readFile('/proc/net/tcp', 'utf8'), remotePort, localPort) === process.getuid();
    // As root lsof lists everybody, so it proves nothing.
    if (platform !== 'darwin' || process.getuid() === 0) return false;
    const text = await new Promise((res) => execFile('/usr/sbin/lsof', ['-nP', '-a', '-u', String(process.getuid()), `-iTCP:${remotePort}`, '-Fn'], { timeout: 5000 }, (_e, out) => res(out || '')));
    return endInLsof(text, remotePort, localPort);
  } catch { return false; }
}
