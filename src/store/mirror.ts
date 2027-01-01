/**
 * The Markdown mirror folder (desktop app only): every workspace's pages written as .md files, with their pictures, into a folder you
 * choose, kept up to date in the background. One way: nothing is ever read back, and the app only deletes files it wrote itself
 * (src-tauri/src/mirror.rs owns the folder and checks every name). Nothing leaves the computer.
 */
import { collectMarkdownFiles, exportablePages } from '../export/export';
import { listWorkspaces, workspaceOf } from '../lib/workspaces';
import { autoArchiveAvailable } from './autoArchive';
import { getStorage, useNotes } from './notes';
import { toast } from './ui';

export const mirrorAvailable = autoArchiveAvailable;
const LAST = 'mirror.last';

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (b: Uint8Array) => hex(await crypto.subtle.digest('SHA-256', b as BufferSource));
const folderName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').replace(/[. ]+$/, '').slice(0, 60) || 'Workspace';

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

export const mirrorFolder = (): Promise<string | null> => call<string | null>('mirror_get');
export async function lastMirror(): Promise<number> {
  return Number(await getStorage().getSetting(LAST).catch(() => null)) || 0;
}

/** Asks for a folder and starts mirroring into it. */
export async function chooseMirrorFolder(): Promise<string | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const dir = await open({ directory: true, multiple: false, title: 'Choose a folder for the Markdown copy' });
  if (typeof dir !== 'string') return null;
  try {
    await call('mirror_set', { dir });
  } catch (e) {
    toast(typeof e === 'string' ? e : 'That folder cannot be used.');
    return null;
  }
  void runMirror(true);
  return (await mirrorFolder()) ?? dir;
}

export async function stopMirror(): Promise<void> {
  await call('mirror_set', { dir: null });
  toast('Stopped. The files already in the folder were left where they are.');
}

let busy = false;
/** Writes what changed. Returns how many files were written, or null when there is no folder / it is already running. */
export async function runMirror(manual = false): Promise<number | null> {
  if (busy || !mirrorAvailable() || !(await mirrorFolder().catch(() => null))) return null;
  busy = true;
  try {
    const { pages } = await getStorage().loadAll();
    const st = useNotes.getState();
    const spaces = listWorkspaces(st.workspaces, st.mainName);
    const all: Record<string, Uint8Array> = {};
    const taken = new Set<string>();
    for (const ws of spaces) {
      const mine = exportablePages(pages.filter((p) => workspaceOf(p) === ws.id));
      if (!mine.length) continue;
      let dir = folderName(ws.name);
      for (let n = 2; taken.has(dir.toLowerCase()); n++) dir = `${folderName(ws.name)} (${n})`;
      taken.add(dir.toLowerCase());
      Object.assign(all, await collectMarkdownFiles(mine, ws.name, 'markdown', `${dir}/`));
    }
    const hashes: Record<string, string> = {};
    for (const [path, bytes] of Object.entries(all)) hashes[path] = await sha256(bytes);
    const { invoke } = await import('@tauri-apps/api/core');
    const need = await call<string[]>('mirror_plan', { wanted: hashes });
    for (const path of need) await invoke('mirror_put', all[path], { headers: { 'x-path': encodeURIComponent(path) } });
    const removed = await call<number>('mirror_finish', { keep: Object.keys(all) });
    await getStorage().setSetting(LAST, String(Date.now())).catch(() => {});
    if (manual) toast(`Markdown copy up to date: ${need.length} file${need.length === 1 ? '' : 's'} written${removed ? `, ${removed} removed` : ''}.`);
    return need.length;
  } catch (e) {
    console.error(e);
    if (manual) toast(`Couldn’t update the Markdown copy: ${typeof e === 'string' ? e : e instanceof Error ? e.message : 'unknown error'}`);
    return null;
  } finally {
    busy = false;
  }
}

let started = false;
/** Updates the copy ~40 s after start and then every 5 minutes (only if a folder is chosen). */
export function startMirror() {
  if (started || !mirrorAvailable()) return;
  started = true;
  window.setTimeout(() => void runMirror(), 40_000);
  window.setInterval(() => void runMirror(), 5 * 60_000);
}
