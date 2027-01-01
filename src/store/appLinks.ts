/** What happens when a `secondbrain://` address arrives: opening is safe; adding a note always asks first, showing exactly what would be added. */
import { parseAppLink } from '../lib/appLink';
import { navigate } from '../lib/route';
import { openWikiLink } from './wikiLinks';
import { followLink } from './boxLinks';
import { captureTo } from './capture';
import { openJournal } from './journal';
import { openPaletteWith } from './paletteUi';
import { useNotes } from './notes';
import { confirmPlain, toast } from './ui';
import { dateKey } from '../lib/daily';

export async function handleAppLink(raw: string): Promise<boolean> {
  const link = parseAppLink(raw);
  if (!link) {
    toast('That is not a Second Brain link I understand.');
    return false;
  }
  const st = useNotes.getState();
  switch (link.kind) {
    case 'open': {
      if (link.page) {
        const page = st.pages[link.page];
        if (!page) {
          // It may be in another workspace: the link-following code knows how to switch to it.
          await followLink({ page: link.page, ...(link.block ? { block: link.block } : {}) });
          return true;
        }
        if (link.heading) return openWikiLink(`${page.title}#${link.heading}`);
        if (link.block) {
          await followLink({ page: page.id, block: link.block });
          return true;
        }
        navigate({ name: 'page', id: page.id });
        return true;
      }
      return openWikiLink(link.heading ? `${link.title}#${link.heading}` : link.title!);
    }
    case 'today':
      void openJournal(dateKey(new Date()));
      return true;
    case 'search':
      openPaletteWith(link.q);
      return true;
    case 'new': {
      // Never silent: another program asked, so the person sees the words and decides.
      const shown = `${link.title && link.title !== link.text ? `“${link.title}”: ` : ''}“${link.text}”`;
      const ok = await confirmPlain('Add this note?', `A link from another program asks Second Brain to save ${shown.slice(0, 600)}${shown.length > 600 ? '…' : ''}`, 'Add to my Inbox');
      if (!ok) return false;
      await captureTo(st.workspace ?? '', link.text, link.title && link.title !== link.text ? { title: link.title } : {});
      return true;
    }
  }
}
