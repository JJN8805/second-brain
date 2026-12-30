import { openLink } from '../lib/appLink';
import { handleAppLink } from './appLinks';
import { ask, toast } from './ui';

/** Puts the page's address (secondbrain://open?page=…) on the clipboard. */
export async function copyAppLink(pageId: string, place?: { heading?: string; block?: string }) {
  const text = openLink(pageId, place);
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied the page’s address.');
  } catch {
    toast(`Couldn’t reach the clipboard. The address is ${text}`, undefined, 9000);
  }
}

/** Paste an address that was copied somewhere else. (A phone has no other way to follow one.) */
export async function openAppLinkFlow() {
  const v = await ask({ title: 'Open a Second Brain link', okLabel: 'Open', placeholder: 'secondbrain://open?page=…', text: 'Paste an address that starts with secondbrain://' });
  if (v?.trim()) await handleAppLink(v.trim());
}
