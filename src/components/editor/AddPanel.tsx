import { NOTE_COLORS, GROUP_COLORS, type NoteColor } from '../../types';
import { colorVar } from '../../lib/util';
import { useCanvas, setHand, setSelectMode, setSelected, canvasApi } from '../../store/canvas';
import { useEffect } from 'react';
import { useDraw } from '../../store/draw';
import { useNotes } from '../../store/notes';
import { changeFrame, changeListItems, changeTint, changeTable, closeAddTool, useAddTool } from '../../store/addTool';

const TITLES = { text: 'Text', sticky: 'Note', checklist: 'List', table: 'Table', frame: 'Frame', select: 'Select' } as const;

/** The options box of Note, List, Table, Frame and Select: the same kind of box a drawing tool has, beside the rail. */
export function AddPanel({ pageId }: { pageId: string }) {
  const tool = useAddTool((s) => s.tool);
  const tint = useAddTool((s) => (s.tool === 'sticky' ? s.sticky.tint : s.text.tint));
  const list = useAddTool((s) => s.list);
  const table = useAddTool((s) => s.table);
  const frame = useAddTool((s) => s.frame);
  const selectMode = useCanvas((s) => s.selectMode);
  const hand = useCanvas((s) => s.hand);
  const drawing = useDraw((s) => s.open);
  useEffect(() => { if (drawing) closeAddTool(); }, [drawing]);
  // Pressing anywhere but this box, the strip and the boxes on the page puts the options away (Select keeps its own: its helpers need the page).
  useEffect(() => {
    if (!tool || tool === 'select') return;
    const away = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t || t.closest('.add-panel, .tools, .touch-dock, .block, .menu, .scrim, [aria-modal="true"]')) return;
      closeAddTool();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeAddTool();
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc);
    };
  }, [tool]);
  if (!tool || drawing) return null;
  return (
    <div className="tool-panel add-panel" role="group" aria-label={`${TITLES[tool]} options`}>
      <div className="tp-head">
        <strong>{TITLES[tool]}</strong>
        <button className="tp-close" onClick={closeAddTool}>Done</button>
      </div>
      {(tool === 'text' || tool === 'sticky') && (
        <>
          <Colours label="Colour" none value={tint} colours={[...NOTE_COLORS]} onPick={(c) => changeTint(tool, c as NoteColor | null)} />
          <p className="tp-hint">{tool === 'text' ? 'Colours the text box you just added, and the next one.' : 'Colours the note you just added, and the next one.'}</p>
        </>
      )}
      {tool === 'checklist' && (
        <>
          <Count label="Items to start with" value={list.items} min={1} max={12} onChange={changeListItems} />
          <p className="tp-hint">Tick items off as you go. The bar on the list makes it repeat or remind you.</p>
        </>
      )}
      {tool === 'table' && (
        <>
          <Count label="Rows" value={table.rows} min={1} max={30} onChange={(rows) => changeTable({ rows })} />
          <Count label="Columns" value={table.cols} min={1} max={12} onChange={(cols) => changeTable({ cols })} />
          <p className="tp-hint">Fewer rows or columns only ever remove empty ones, so nothing you typed is lost.</p>
        </>
      )}
      {tool === 'frame' && (
        <>
          <label className="tp-row">
            <span className="tp-label">Title</span>
            <input className="field" value={frame.title} maxLength={80} onChange={(e) => changeFrame({ title: e.target.value })} />
          </label>
          <Colours label="Colour" value={frame.color} colours={[...GROUP_COLORS, ...NOTE_COLORS]} onPick={(c) => c && changeFrame({ color: c as never })} />
          <p className="tp-hint">A frame groups the boxes you drop inside it, and moves them together.</p>
        </>
      )}
      {tool === 'select' && (
        <>
          <p className="tp-hint">Click a box to move it, resize it or type in it. Drag on empty paper to pick several.</p>
          <div className="tp-kinds">
            <button className={selectMode ? 'on' : ''} aria-pressed={selectMode} onClick={() => setSelectMode(!selectMode)}>Pick several by tapping</button>
            <button onClick={() => setSelected((useNotes.getState().pages[pageId]?.blocks ?? []).map((b) => b.id))}>Select all</button>
            <button className={hand ? 'on' : ''} aria-pressed={hand} title="Drag the page around" onClick={() => setHand(!hand)}>Hand</button>
            <button onClick={() => canvasApi.current?.fit()}>Fit the page</button>
          </div>
        </>
      )}
    </div>
  );
}

function Count({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <label className="tp-row tp-slider">
      <span className="tp-label">{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{value}</output>
    </label>
  );
}

function Colours({ label, value, colours, none = false, onPick }: { label: string; value: string | null; colours: string[]; none?: boolean; onPick: (c: string | null) => void }) {
  return (
    <div className="tp-row">
      <span className="tp-label">{label}</span>
      <div className="tp-swatches" role="radiogroup" aria-label={label}>
        {none && <button role="radio" aria-checked={value === null} className={'sw none' + (value === null ? ' on' : '')} aria-label="No colour" title="None" onClick={() => onPick(null)} />}
        {colours.map((c) => (
          <button key={c} role="radio" aria-checked={value === c} className={'sw' + (value === c ? ' on' : '')} style={{ background: colorVar(c as never) }} aria-label={c} title={c} onClick={() => onPick(c)} />
        ))}
      </div>
    </div>
  );
}
