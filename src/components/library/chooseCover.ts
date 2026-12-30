import { COVER_GRADIENTS } from '../../lib/coverGradients';
import { removePageCover, setGradientCover, setPageCover } from '../../store/pageCover';
import { openMenu, toast } from '../../store/ui';

/** Opens the file picker, then makes the chosen picture the page's cover. Nothing happens if the picker is cancelled. */
export function chooseCover(pageId: string) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    setPageCover(pageId, file).then(
      () => toast('Cover set. Its card in the library now shows this picture.', { label: 'Undo', run: () => removePageCover(pageId) }, 6000),
      (e) => toast(`The cover couldn’t be set: ${e instanceof Error ? e.message : e}`),
    );
  };
  input.click();
}

/** Notion's "Add cover": a menu with the built-in gradients and "Upload a picture…" (the library card's button still opens the file picker directly). */
export function coverMenu(anchor: HTMLElement, pageId: string) {
  openMenu(anchor, [
    { label: 'Upload a picture…', icon: 'image', action: () => chooseCover(pageId) },
    { separator: true },
    { heading: 'Gallery' },
    ...COVER_GRADIENTS.map((g) => ({
      label: g.name,
      icon: null,
      action: () => void setGradientCover(pageId, g).then(
        () => toast('Cover set.', { label: 'Undo', run: () => removePageCover(pageId) }, 5000),
        (e) => toast(`The cover couldn’t be set: ${e instanceof Error ? e.message : e}`),
      ),
    })),
  ]);
}
