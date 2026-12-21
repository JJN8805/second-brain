import { BRUSHES, PALETTE, SHAPES, STICKERS, brushInfo, canFill, isBrush, isShape, type DrawStyle, type DrawToolId, type FillStyle } from '../../lib/drawTools';
import { changeStyle, closeDraw, pickTool, setSticker, useDraw } from '../../store/draw';
import { Icon, type IconName } from '../ui/Icon';

/**
 * The options of the tool in hand, in one panel beside the rail (the way Sketchpad shows them): what kind (brush or shape), the colour,
 * the size and the see-through amount. Nothing is shown for tools that have no options, and nothing about a setting the tool ignores.
 */
export function ToolPanel() {
  const open = useDraw((s) => s.open);
  const tool = useDraw((s) => s.tool);
  const style = useDraw((s) => s.style);
  const selected = useDraw((s) => s.selected);
  const brush = useDraw((s) => s.brush);
  const sticker = useDraw((s) => s.sticker);
  if (!open || tool === 'select') return null;
  const shown = selected && tool === 'pick' ? selected : style;
  return (
    <div className="tool-panel" role="group" aria-label={`${titleOf(tool)} options`}>
      <div className="tp-head">
        <strong>{titleOf(tool)}</strong>
        <button className="tp-close" aria-label="Back to the boxes on the page" title="Done drawing: back to the boxes on the page" onClick={closeDraw}>
          Done
        </button>
      </div>
      {isBrush(tool) && <Kinds items={BRUSHES.map((b) => ({ id: b.id, label: b.label, hint: b.hint }))} current={tool} />}
      {isShape(tool) && <Kinds items={SHAPES} current={tool} />}
      {tool === 'eraser' && <p className="tp-hint">Drag over a stroke to rub it out. Your boxes are not touched.</p>}
      {tool === 'sticker' && (
        <div className="tp-stickers">
          {STICKERS.map((g) => (
            <section key={g.name} aria-label={g.name}>
              <h4>{g.name}</h4>
              <div className="tp-emoji">
                {g.items.map((e) => (
                  <button key={e} className={e === sticker ? 'on' : ''} aria-label={`Add ${e}`} title="Add to the page, then drag it where you want it" onClick={() => setSticker(e)}>
                    {e}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {tool === 'pick' && !selected && <p className="tp-hint">Click something you drew to move it or change it. Drag a box around several to pick them all.</p>}
      {tool === 'fill' && <p className="tp-hint">Pick a colour to fill the shape that is selected and the shapes you draw next. Use Adjust to select a shape.</p>}
      {(isBrush(tool) || isShape(tool) || (tool === 'pick' && selected)) && <StyleControls tool={tool} style={shown} brush={brush} />}
      {tool === 'fill' && <FillControls style={style} />}
      {tool === 'pick' && selected && (
        <button className="btn small tp-delete" onClick={() => useDraw.getState().handle?.deleteSelected()}>
          <Icon name="trash" size={14} /> Delete what is picked
        </button>
      )}
    </div>
  );
}

const TITLES: Record<DrawToolId, string> = { select: 'Select', pick: 'Adjust drawing', pencil: 'Draw', pen: 'Draw', marker: 'Draw', highlighter: 'Draw', rectangle: 'Shapes', ellipse: 'Shapes', diamond: 'Shapes', line: 'Shapes', arrow: 'Shapes', sticker: 'Stickers', fill: 'Fill', eraser: 'Erase' };
const titleOf = (t: DrawToolId) => TITLES[t];

function Kinds({ items, current }: { items: readonly { id: string; label: string; hint?: string }[]; current: string }) {
  return (
    <div className="tp-kinds" role="radiogroup" aria-label="Kind">
      {items.map((k) => (
        <button key={k.id} role="radio" aria-checked={k.id === current} className={k.id === current ? 'on' : ''} title={k.hint} onClick={() => pickTool(k.id as DrawToolId)}>
          {k.label}
        </button>
      ))}
    </div>
  );
}

function Swatches({ label, value, onPick, none = false }: { label: string; value: string; onPick: (c: string) => void; none?: boolean }) {
  return (
    <div className="tp-row">
      <span className="tp-label">{label}</span>
      <div className="tp-swatches" role="radiogroup" aria-label={label}>
        {none && (
          <button role="radio" aria-checked={value === 'transparent'} className={'sw none' + (value === 'transparent' ? ' on' : '')} aria-label="No colour" title="None" onClick={() => onPick('transparent')} />
        )}
        {PALETTE.map((c) => (
          <button key={c} role="radio" aria-checked={value === c} className={'sw' + (value === c ? ' on' : '')} style={{ background: c }} aria-label={c} title={c} onClick={() => onPick(c)} />
        ))}
        <label className="sw custom" title="Any colour">
          <input type="color" aria-label={`${label}, any colour`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#1e1e1e'} onChange={(e) => onPick(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (n: number) => void }) {
  return (
    <label className="tp-row tp-slider">
      <span className="tp-label">{label}</span>
      <input type="range" min={min} max={max} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{value}{unit}</output>
    </label>
  );
}

const FILL_STYLES: { id: FillStyle; label: string }[] = [
  { id: 'solid', label: 'Solid' },
  { id: 'hachure', label: 'Lines' },
  { id: 'cross-hatch', label: 'Cross' },
];

function FillControls({ style }: { style: DrawStyle }) {
  return (
    <>
      <Swatches label="Fill colour" value={style.fill} none onPick={(fill) => changeStyle({ fill })} />
      <div className="tp-row">
        <span className="tp-label">Fill look</span>
        <div className="tp-kinds" role="radiogroup" aria-label="Fill look">
          {FILL_STYLES.map((f) => (
            <button key={f.id} role="radio" aria-checked={style.fillStyle === f.id} className={style.fillStyle === f.id ? 'on' : ''} onClick={() => changeStyle({ fillStyle: f.id })}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function StyleControls({ tool, style, brush }: { tool: DrawToolId; style: DrawStyle; brush: string }) {
  const range = isBrush(brush) ? brushInfo(brush) : { min: 1, max: 24 };
  const sizeRange = isBrush(tool) ? { min: range.min, max: range.max } : { min: 1, max: tool === 'pick' ? 40 : 16 };
  return (
    <>
      <Swatches label={isShape(tool) ? 'Outline' : 'Colour'} value={style.stroke} onPick={(stroke) => changeStyle({ stroke })} />
      {(canFill(tool) || tool === 'pick') && <FillControls style={style} />}
      <Slider label="Size" value={style.size} min={sizeRange.min} max={sizeRange.max} unit="px" onChange={(size) => changeStyle({ size })} />
      <Slider label="See-through" value={100 - style.opacity} min={0} max={90} unit="%" onChange={(v) => changeStyle({ opacity: 100 - v })} />
    </>
  );
}

export const TOOL_ICON: Record<string, IconName> = { pick: 'move', pencil: 'draw', pen: 'draw', marker: 'draw', highlighter: 'draw', sticker: 'smile', fill: 'fill', eraser: 'eraser' };
