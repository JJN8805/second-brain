import { useRef } from 'react';
import { docBlock } from '../../lib/office/app';
import { FONT_LABEL, docLook, type DocFont } from '../../lib/office/docLook';
import { useImageUrl } from '../../lib/useImageUrl';
import { setDocLocked, setDocLook } from '../../store/office';
import { duplicatePage } from '../../store/notes/pages';
import { navigate } from '../../lib/route';
import { canNest, parentIdOf } from '../../lib/office/subpages';
import { listedPages } from '../../lib/pages';
import { nestPage, unnestPage } from '../../store/nesting';
import { mutatePage, useNotes } from '../../store/notes';
import { choosePageIcon } from '../../store/pageIcon';
import { removePageCover } from '../../store/pageCover';
import { ask, openMenu, type MenuItem } from '../../store/ui';
import { copyWikiLink, currentAliases, setAliases } from '../../store/wikiLinks';
import { coverMenu } from '../library/chooseCover';
import { Icon } from '../ui/Icon';
import { PageCrumbs } from './PageCrumbs';
import { RowPanel } from '../database/RowPanel';
import { NotionEditor } from './NotionEditor';
import { PageProps } from './PageProps';
import { beginTitleEdit, endTitleEdit } from '../../store/wikiLinks';
import { featureOn, useFeature } from '../../store/features';

/**
 * A script: one page to write on, laid out like a Notion page. A cover picture and a big icon over the title, then the title, then the
 * blocks. Hovering the top of the page offers "Add icon" and "Add cover" (as Notion does); the "Aa" menu has the font, small text and
 * full width. The words are the page's single text box, so a script syncs, searches, links and exports like any page.
 */
export function ScriptScreen({ pageId }: { pageId: string }) {
  const doc = useNotes((s) => docBlock(s.pages[pageId]?.blocks ?? []));
  const title = useNotes((s) => s.pages[pageId]?.title ?? '');
  const icon = useNotes((s) => s.pages[pageId]?.icon ?? null);
  const cover = useNotes((s) => s.pages[pageId]?.cover ?? null);
  const focusBody = useRef<(() => void) | null>(null);
  const propsFeature = useFeature('database');
  if (!doc) return null;
  const propsOn = propsFeature && !doc.doc?.row;
  const look = docLook(doc.doc);
  const locked = doc.doc?.locked === true;

  const styleMenu = (anchor: HTMLElement) => {
    const font = (f: DocFont): MenuItem => ({ label: FONT_LABEL[f], icon: null, check: look.font === f, action: () => setDocLook(pageId, { font: f }) });
    const items: MenuItem[] = [
      { heading: 'Style' },
      font('sans'),
      font('serif'),
      font('mono'),
      { separator: true },
      { label: 'Small text', icon: null, check: look.small, action: () => setDocLook(pageId, { small: !look.small }) },
      { label: 'Full width', icon: null, check: look.full, action: () => setDocLook(pageId, { full: !look.full }) },
      { separator: true },
      { label: 'Lock page', icon: 'lock', check: locked, action: () => setDocLocked(pageId, !locked) },
      { label: 'Duplicate page', icon: 'copy', action: () => { const c = duplicatePage(pageId); if (c) navigate({ name: 'page', id: c.id }); } },
      { separator: true },
      ...(parentIdOf(useNotes.getState().pages[pageId]) ? [{ label: 'Take out of its parent page', icon: null, action: () => unnestPage(pageId) } as MenuItem] : []),
      { label: 'Put inside a page…', icon: null, action: () => putInside(anchor) },
      ...(featureOn('links') ? [{ separator: true } as MenuItem, { label: 'Other names (aliases)…', icon: null, action: () => void editAliases() } as MenuItem, { label: 'Copy link to this page', icon: 'link', action: () => void copyWikiLink(pageId) } as MenuItem] : []),
    ];
    openMenu(anchor, items);
  };
  const editAliases = async () => {
    const v = await ask({ title: 'Other names for this page', initial: currentAliases(pageId).join(', '), okLabel: 'Save', placeholder: 'for example: NYC, New York', text: 'A [[link]] or @mention written with one of these leads here too. Separate them with commas.' });
    if (v !== null) setAliases(pageId, v.split(','));
  };
  const putInside = (anchor: HTMLElement) => {
    const pages = useNotes.getState().pages;
    const targets = listedPages(pages).filter((p) => docBlock(p.blocks) && !docBlock(p.blocks)?.doc?.db && canNest(pages, pageId, p.id)).slice(0, 30);
    openMenu(anchor, targets.length
      ? targets.map((p): MenuItem => ({ label: p.title.trim() || 'Untitled', icon: null, action: () => { nestPage(pageId, p.id); } }))
      : [{ label: '(No other script page to put it in)', icon: null, action: () => {} }]);
  };

  return (
    <div className={`np np-font-${look.font}${look.small ? ' np-small' : ''}${look.full ? ' np-full' : ''}${locked ? ' np-locked' : ''}`}>
      <button type="button" className="np-aa" aria-label="Page style: font, small text, full width" title="Page style" onClick={(e) => styleMenu(e.currentTarget)}>
        Aa
      </button>
      <div className="np-scroll">
        {cover && <Cover id={cover} pageId={pageId} />}
        <div className="np-col">
          <RowPanel pageId={pageId} part="crumb" />
          <PageCrumbs pageId={pageId} />
          <div className={`np-head${cover ? ' has-cover' : ''}`}>
            {icon && (
              <button type="button" className="np-icon" aria-label={`Page icon ${icon}: change`} title="Change the icon" onClick={() => void choosePageIcon(pageId, icon)}>
                {icon}
              </button>
            )}
            <div className="np-add">
              {!icon && (
                <button type="button" className="np-ghost" onClick={() => void choosePageIcon(pageId, icon)}>
                  <span aria-hidden="true">☺</span> Add icon
                </button>
              )}
              {!cover && (
                <button type="button" className="np-ghost" onClick={(e) => coverMenu(e.currentTarget, pageId)}>
                  <Icon name="image" size={15} /> Add cover
                </button>
              )}
            </div>
            <input
              className="np-title"
              value={title}
              placeholder="New page"
              aria-label="Page title"
              maxLength={120}
              readOnly={locked}
              onFocus={() => beginTitleEdit(pageId)}
              onBlur={() => endTitleEdit(pageId)}
              onChange={(e) =>
                mutatePage(pageId, (p) => {
                  p.title = e.target.value;
                }, { history: 'none' })
              }
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === 'ArrowDown') && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  focusBody.current?.();
                }
              }}
            />
          </div>
          <RowPanel pageId={pageId} part="props" />
          {propsOn && <PageProps pageId={pageId} locked={locked} />}
          <NotionEditor block={doc} pageId={pageId} focusRef={focusBody} locked={locked} />
        </div>
      </div>
    </div>
  );
}

/** The wide picture above the page, with the buttons to change or remove it (shown on hover). */
function Cover({ id, pageId }: { id: string; pageId: string }) {
  const url = useImageUrl(id);
  return (
    <div className="np-cover" style={url ? { backgroundImage: `url("${url}")` } : undefined}>
      {url === null && <span className="np-cover-missing">Cover picture not found</span>}
      <div className="np-cover-btns">
        <button type="button" className="np-ghost solid" onClick={(e) => coverMenu(e.currentTarget, pageId)}>Change cover</button>
        <button type="button" className="np-ghost solid" onClick={() => removePageCover(pageId)}>Remove</button>
      </div>
    </div>
  );
}
