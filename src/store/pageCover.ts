/** The cover picture of a page: the picture its card shows in the library instead of the automatic miniature. */
import { getStorage, mutatePage } from './notes';
import { prepareImage } from './images';
import type { CoverGradient } from '../lib/coverGradients';

/** Stores the picture and makes it the page's cover. Throws a message fit to show when the file can't be used. */
export async function setPageCover(pageId: string, file: File): Promise<void> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const { blob } = await prepareImage(file);
  const imageId = await getStorage().putImage(blob);
  mutatePage(pageId, (p) => void (p.cover = imageId), { history: 'none' });
}

/** Takes the cover off, so the card shows the miniature of the page again. */
export function removePageCover(pageId: string) {
  mutatePage(pageId, (p) => void (p.cover = null), { history: 'none' });
}

/** Draws a built-in gradient to a wide picture and makes it the page's cover. */
export async function setGradientCover(pageId: string, g: CoverGradient): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device can’t draw the picture.');
  const fill = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  g.stops.forEach((c, i) => fill.addColorStop(i / (g.stops.length - 1), c));
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('The picture couldn’t be made.');
  const imageId = await getStorage().putImage(blob);
  mutatePage(pageId, (p) => void (p.cover = imageId), { history: 'none' });
}
