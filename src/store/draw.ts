import { create } from 'zustand';
import {
  DEFAULT_PREFS, appStatePatch, brushInfo, excalidrawTool, isBrush, isShape, parsePrefs, styleForBrush,
  type BrushId, type DrawPrefs, type DrawStyle, type DrawToolId, type ShapeId,
} from '../lib/drawTools';

/**
 * Draw mode: Excalidraw laid, transparent, over the whole canvas (see DrawOverlay). The person never sees Excalidraw's own toolbar:
 * they pick tools on the page's one rail (`components/editor/ToolRail`) and this store says which is in hand and in what style. The
 * overlay registers a `DrawHandle` here so choosing a tool or a colour reaches Excalidraw, and reports back what is selected.
 */
export interface DrawHandle {
  setTool(tool: ReturnType<typeof excalidrawTool>): void;
  /** Make new strokes look like this (Excalidraw's "current item" settings). */
  applyStyle(style: DrawStyle, tool: DrawToolId): void;
  /** Change the selected strokes (only the fields in `change`). */
  restyleSelected(style: DrawStyle, change: Partial<Record<keyof DrawStyle, true>>): void;
  addSticker(emoji: string): void;
  deleteSelected(): void;
}

interface DrawState extends DrawPrefs {
  open: boolean;
  tool: DrawToolId;
  /** The style of the first selected stroke, or null when none is selected. */
  selected: DrawStyle | null;
  handle: DrawHandle | null;
}

const KEY = 'ui.draw';
const read = (): DrawPrefs => {
  try {
    return parsePrefs(typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY));
  } catch {
    return DEFAULT_PREFS;
  }
};
const remember = () => {
  const { style, brush, shape, sticker } = useDraw.getState();
  try {
    localStorage.setItem(KEY, JSON.stringify({ style, brush, shape, sticker }));
  } catch {
    /* private mode: the choice just isn't remembered */
  }
};

export const useDraw = create<DrawState>(() => ({ open: false, tool: 'select', selected: null, handle: null, ...read() }));

const tell = () => {
  const { handle, tool, style } = useDraw.getState();
  if (!handle || tool === 'select') return;
  handle.setTool(excalidrawTool(tool));
  handle.applyStyle(style, tool);
};

/** The overlay is up: give it the tool and style that were chosen before it was ready. */
export function registerDraw(handle: DrawHandle | null) {
  useDraw.setState({ handle });
  tell();
}

export const closeDraw = () => useDraw.setState({ open: false, tool: 'select', selected: null });

/** Pick what is in hand. `select` leaves draw mode (the page's boxes can be moved again); any other tool opens it. */
export function pickTool(id: DrawToolId) {
  if (id === 'select') return closeDraw();
  const s = useDraw.getState();
  const patch: Partial<DrawState> = { open: true, tool: id };
  if (isBrush(id)) {
    patch.brush = id;
    // Coming from another kind of tool the brush's own width and opacity apply; between brushes too.
    patch.style = styleForBrush(s.style, id);
  } else if (isShape(id)) {
    patch.shape = id;
    // Coming from anything but another shape the width and see-through of a brush must not carry over: a shape starts plain.
    if (!isShape(s.tool)) patch.style = { ...s.style, size: 2, opacity: 100 };
  } else if (id === 'fill' && s.style.fill === 'transparent') {
    patch.style = { ...s.style, fill: '#ffec99', fillStyle: s.style.fillStyle === 'none' ? 'solid' : s.style.fillStyle };
  }
  useDraw.setState(patch);
  remember();
  tell();
}

/** Toggle from the keyboard or the old Draw button: open with the brush last used, or leave. */
export function toggleDraw() {
  const s = useDraw.getState();
  if (s.open) closeDraw();
  else pickTool(s.brush);
}

export type StyleChange = Partial<DrawStyle>;

/** Change colour, size, fill or opacity: for what is drawn next, and for the strokes that are selected. */
export function changeStyle(change: StyleChange) {
  const s = useDraw.getState();
  const style: DrawStyle = { ...s.style, ...change };
  // Choosing a colour for the inside of a shape means "fill it": a "none" fill style would hide the choice.
  if (change.fill && change.fill !== 'transparent' && style.fillStyle === 'none') style.fillStyle = 'solid';
  const patch: Partial<DrawState> = { style };
  if (s.selected) patch.selected = { ...s.selected, ...change };
  useDraw.setState(patch);
  remember();
  const keys = Object.fromEntries(Object.keys(change).map((k) => [k, true])) as Partial<Record<keyof DrawStyle, true>>;
  s.handle?.applyStyle(style, s.tool);
  if (s.selected) s.handle?.restyleSelected(style, keys);
}

export function pickBrush(id: BrushId) {
  pickTool(id);
}

export function pickShape(id: ShapeId) {
  pickTool(id);
}

export function setSticker(emoji: string) {
  useDraw.setState({ sticker: emoji });
  remember();
  useDraw.getState().handle?.addSticker(emoji);
}

/** What the overlay reports: the tool Excalidraw is in (a shortcut key can change it) and the selected strokes' style. */
export function reportDraw(tool: DrawToolId, selected: DrawStyle | null) {
  const s = useDraw.getState();
  // Before the overlay has registered, Excalidraw's first report (its pointer) must not replace the tool that was picked.
  if (!s.open || !s.handle) return;
  const next: Partial<DrawState> = {};
  if (tool !== s.tool) {
    next.tool = tool;
    if (isBrush(tool)) next.brush = tool;
    if (isShape(tool)) next.shape = tool;
  }
  if ((selected === null) !== (s.selected === null) || (selected && s.selected && JSON.stringify(selected) !== JSON.stringify(s.selected))) next.selected = selected;
  if (Object.keys(next).length) useDraw.setState(next);
}

export const brushWidthRange = (id: BrushId) => {
  const b = brushInfo(id);
  return { min: b.min, max: b.max };
};

export { appStatePatch };
