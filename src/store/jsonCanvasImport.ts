/** Opening a JSON Canvas (.canvas) file as a new page. */
import { jsonCanvasToPage } from '../lib/jsonCanvas';
import { createPage } from './notes';
import { toast } from './ui';

const MAX_BYTES = 20 * 1024 * 1024;

export function chooseJsonCanvas(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.canvas,.json,application/json';
  input.style.display = 'none';
  document.body.append(input);
  input.onchange = async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    try {
      if (file.size > MAX_BYTES) throw new Error('That file is too big to open here.');
      const made = jsonCanvasToPage(await file.text(), file.name.replace(/\.(canvas|json)$/i, ''));
      if (!made.blocks.length) throw new Error('That canvas has nothing in it.');
      const page = createPage({ title: made.title, blocks: made.blocks, arrows: made.arrows });
      const { navigate } = await import('../lib/route');
      navigate({ name: 'page', id: page.id });
      toast(`Opened ${made.blocks.length} box${made.blocks.length === 1 ? '' : 'es'}${made.skipped ? ` (${made.skipped} could not be read)` : ''}`);
    } catch (e) {
      toast(`Couldn’t open that file: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  input.click();
}
