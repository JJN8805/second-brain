/** Listens for `secondbrain://` addresses handed over by the operating system (desktop app only) and passes each to the checking code. */
import { handleAppLink } from './appLinks';

const isDesktopApp = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window && !/Android/i.test(navigator.userAgent);
let started = false;

export async function startDeepLinks() {
  if (started || !isDesktopApp()) return;
  started = true;
  try {
    const { getCurrent, onOpenUrl } = await import('@tauri-apps/plugin-deep-link');
    const take = (urls: string[] | null | undefined) => {
      for (const u of (urls ?? []).slice(0, 3)) if (/^secondbrain:\/\/(?!pair)/i.test(u)) void handleAppLink(u);
    };
    take(await getCurrent()); // the address that started the app, if any
    await onOpenUrl(take); // and any that arrive while it runs
  } catch (e) {
    console.warn('Addresses from other programs are not available', e);
  }
}
