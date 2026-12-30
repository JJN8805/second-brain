import { openNav } from './nav';

let seed = '';
/** Opens the quick switcher with something already typed (a `secondbrain://search` link). */
export function openPaletteWith(query: string) {
  seed = query;
  openNav('switcher');
}
/** What the switcher starts with, once. */
export function takePaletteSeed(): string {
  const s = seed;
  seed = '';
  return s;
}
