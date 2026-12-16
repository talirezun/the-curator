/**
 * tray-menu.js — the widget's rows (tray-glance.js) as a native menu template:
 * the Mac's widget, and on Windows the right click and the popover's fallback.
 * One level, no submenus. Pure: main.js hands it to Menu.buildFromTemplate.
 *
 * QUIT IS `role: 'quit'`: it runs app.quit(), so `before-quit` can ask about work
 * in progress. Never app.exit(). On the Mac the role also brings ⌘Q.
 *
 * WINDOWS draws no second line and no section header: the detail joins the label,
 * and a header is a disabled line. `&` marks a shortcut letter in a label on both
 * systems; `&&` draws one `&`.
 */
const esc = (s) => String(s).replace(/&/g, '&&');

/**
 * @param {object[]} rows  glanceRows().rows
 * @param {{platform: string, press: (target: object|null) => void, icon?: (mark: string) => object|null}} o
 */
export function widgetMenuTemplate(rows, { platform, press, icon = () => null }) {
  const mac = platform === 'darwin';
  return rows.map((r) => {
    if (r.kind === 'separator') return { type: 'separator' };
    if (r.kind === 'quit') return { id: r.id, role: 'quit', label: esc(r.label) };
    if (r.kind === 'header') return mac ? { type: 'header', label: esc(r.label) } : { label: esc(r.label), enabled: false };
    const image = r.mark ? icon(r.mark) : null;
    const item = { label: esc(!mac && r.detail ? r.label + ' — ' + r.detail : r.label), ...(mac && r.detail ? { sublabel: r.detail } : {}), ...(image ? { icon: image } : {}) };
    return r.kind === 'statement' ? { ...item, enabled: false } : { id: r.id, ...item, click: () => press(r.target) };
  });
}
