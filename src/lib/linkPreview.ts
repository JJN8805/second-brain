/** What a hover card shows for a page (pure): its name, a mark, and the first words of its text. */
import type { Page } from '../types';
import { blockPlainText } from './pageText';
import { pageApp } from './office/app';

export interface Preview {
  title: string;
  icon: string;
  kind: string;
  /** Up to about 280 characters, ending in … when there is more. */
  words: string;
}

export function previewOf(page: Page, max = 280): Preview {
  const ordered = [...page.blocks].sort((a, b) => a.y - b.y || a.x - b.x);
  const text = ordered.map(blockPlainText).filter(Boolean).join('  ').replace(/\s+/g, ' ').trim();
  const app = pageApp(page);
  return {
    title: page.title.trim() || 'Untitled',
    icon: page.icon ?? '',
    kind: app === 'database' ? 'Database' : app === 'sheet' ? 'Spreadsheet' : app === 'doc' || app === 'script' ? 'Script' : 'Page',
    words: text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text,
  };
}
