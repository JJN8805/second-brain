import { create } from 'zustand';
import { bindCommand, COMMAND_KEYS_SETTING, parseCommandKeys, type BindResult, type CommandKeys } from '../lib/commandKeys';
import { getStorage } from './notes';

export const useCommandKeys = create<{ keys: CommandKeys }>(() => ({ keys: {} }));

export async function loadCommandKeys(): Promise<void> {
  const raw = await getStorage().getSetting(COMMAND_KEYS_SETTING).catch(() => null);
  useCommandKeys.setState({ keys: parseCommandKeys(raw) });
}

/** Sets (or, with null, removes) a command's shortcut and remembers it. */
export function setCommandKey(id: string, combo: string | null): BindResult {
  const r = bindCommand(useCommandKeys.getState().keys, id, combo);
  if (!r.ok) return r;
  useCommandKeys.setState({ keys: r.keys });
  void getStorage().setSetting(COMMAND_KEYS_SETTING, Object.keys(r.keys).length ? JSON.stringify(r.keys) : null);
  return r;
}
