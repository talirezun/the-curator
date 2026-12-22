/**
 * window-permissions.js (v4.22.0, audit B1 11): what the app's window may ask the computer for.
 *
 * Electron grants a page's permission request unless somebody refuses it, so the main window
 * allowed the camera, the microphone and the location. The app uses none of them; a script fault
 * in the page must not be able to either. Everything else is left as it was (the copy buttons
 * need the clipboard). The tray window has its own session and refuses everything.
 */
export const REFUSED_PERMISSIONS = Object.freeze(new Set(['media', 'geolocation']));

export function refuseDevicePermissions(session) {
  session.setPermissionRequestHandler((_wc, permission, callback) => callback(!REFUSED_PERMISSIONS.has(permission)));
  session.setPermissionCheckHandler((_wc, permission) => !REFUSED_PERMISSIONS.has(permission));
}
