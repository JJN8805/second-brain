/**
 * Your own keyboard shortcuts for any command in the palette (pure). A shortcut is a combination such as `Ctrl+Shift+J`: it must hold
 * Ctrl (Cmd on a Mac) or Alt, so typing is never touched, and it may not be one the app or the browser already uses. One combination, one
 * command. Stored as `{ commandId: combo }` JSON in the setting `keys.commands`, repaired on read.
 */
export type CommandKeys = Record<string, string>;

export const COMMAND_KEYS_SETTING = 'keys.commands';

/** Combinations that already mean something (the app's own, the page's, the browser's). */
const RESERVED = new Set([
  'Ctrl+Shift+Z', 'Ctrl+Shift+F', 'Ctrl+Shift+N', 'Ctrl+Shift+T', 'Ctrl+Shift+W', 'Ctrl+Shift+I', 'Ctrl+Shift+J', 'Ctrl+Shift+R', 'Ctrl+Shift+Q',
  'Ctrl+Shift+P', 'Ctrl+Shift+K', 'Ctrl+Shift+C', 'Ctrl+Shift+V', 'Ctrl+Shift+A', 'Ctrl+Shift+B', 'Ctrl+Shift+D', 'Ctrl+Shift+H', 'Ctrl+Shift+S', 'Ctrl+Shift+O',
  'Ctrl+Shift+E', 'Ctrl+Shift+L', 'Ctrl+Shift+M', 'Ctrl+Shift+U', 'Ctrl+Shift+X', 'Ctrl+Shift+Delete', 'Ctrl+Alt+N',
  'F1', 'F3', 'F5', 'F6', 'F7', 'F10', 'F11', 'F12',
]);

const KEY = /^(?:[A-Z]|[0-9]|F(?:[1-9]|1[0-2]))$/;

/** The combination a key press makes ("Ctrl+Shift+J"), or null for a press that is only a modifier or has no usable key. Cmd counts as Ctrl. */
export function comboOf(e: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): string | null {
  const m = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(e.code ?? '');
  const key = m ? (m[1] ?? m[2]) : /^F(?:[1-9]|1[0-2])$/.test(e.key) ? e.key : e.key.length === 1 ? e.key.toUpperCase() : '';
  if (!KEY.test(key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/** Whether a combination may be used at all; says why not. */
export function comboProblem(combo: string): string | null {
  const parts = combo.split('+');
  const key = parts[parts.length - 1];
  if (!KEY.test(key)) return 'Press a letter, a digit or an F-key together with Ctrl or Alt.';
  const fn = /^F\d+$/.test(key);
  if (!fn && !parts.includes('Ctrl') && !parts.includes('Alt')) return 'Hold Ctrl (or Cmd) or Alt as well, so typing is not affected.';
  if (!fn && parts.length === 2 && parts[0] === 'Ctrl') return 'Ctrl plus one letter is used by the app and the browser. Add Shift or Alt.';
  if (/^Ctrl\+Alt\+[0-9]$/.test(combo)) return 'Ctrl+Alt+1…9 switch workspace.';
  if (RESERVED.has(combo)) return `${combo} is already used.`;
  return null;
}

/** Stored bindings, repaired: unknown shapes, unusable combinations and a combination used twice are dropped. */
export function parseCommandKeys(raw: unknown): CommandKeys {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    try {
      v = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: CommandKeys = {};
  const used = new Set<string>();
  for (const [id, combo] of Object.entries(v as Record<string, unknown>).slice(0, 500)) {
    if (!/^[\w:.-]{1,80}$/.test(id) || typeof combo !== 'string' || comboProblem(combo) || used.has(combo)) continue;
    out[id] = combo;
    used.add(combo);
  }
  return out;
}

export type BindResult = { ok: true; keys: CommandKeys } | { ok: false; error: string };

/** Binds `combo` to a command (null removes it). Refuses a combination another command already has. */
export function bindCommand(keys: CommandKeys, id: string, combo: string | null): BindResult {
  const next = { ...keys };
  if (combo === null) {
    delete next[id];
    return { ok: true, keys: next };
  }
  const problem = comboProblem(combo);
  if (problem) return { ok: false, error: problem };
  const owner = Object.keys(keys).find((k) => keys[k] === combo && k !== id);
  if (owner) return { ok: false, error: `${combo} already runs another command.` };
  next[id] = combo;
  return { ok: true, keys: next };
}

/** The command a key press runs, if any. */
export function commandFor(keys: CommandKeys, e: Parameters<typeof comboOf>[0]): string | null {
  const combo = comboOf(e);
  if (!combo) return null;
  return Object.keys(keys).find((id) => keys[id] === combo) ?? null;
}

/** How a combination is written for this computer (Cmd on a Mac). */
export const showCombo = (combo: string, mac: boolean): string => (mac ? combo.replace('Ctrl', 'Cmd').replace('Alt', 'Opt') : combo);
