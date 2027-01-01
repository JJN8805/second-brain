// Loaded lazily (see DrawOverlay): this file and Excalidraw only reach the browser when draw mode is first opened.
import '@excalidraw/excalidraw/index.css';
import { useEffect, useRef } from 'react';
import { Excalidraw, convertToExcalidrawElements, exportToSvg, getCommonBounds, getSceneVersion } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { PageDrawing } from '../../types';
import { sceneElements, toolToLock } from '../../lib/drawing';
import { STICKER_PX, appStatePatch, savePadding, elementPatch, styleOfElement, toolFor, type DrawStyle } from '../../lib/drawTools';
import { registerDraw, reportDraw, useDraw } from '../../store/draw';

type Elements = readonly Record<string, unknown>[];

export const parseScene = (scene: string): Elements => sceneElements(scene);

/** The drawing for these strokes (null when there are none). Its box is in the canvas's own coordinates. */
export async function toPageDrawing(elements: Elements): Promise<PageDrawing | null> {
  if (!elements.length) return null;
  // Room around the strokes so the widest one's rounded ends are not clipped.
  const PAD = savePadding(elements.map((e) => (typeof e.strokeWidth === 'number' ? e.strokeWidth : 0)));
  const [minX, minY, maxX, maxY] = getCommonBounds(elements as never);
  const svg = await exportToSvg({
    elements: elements as never,
    appState: { exportBackground: false },
    files: null,
    exportPadding: PAD,
  });
  return {
    scene: JSON.stringify({ elements }),
    preview: svg.outerHTML,
    x: Math.floor(minX - PAD),
    y: Math.floor(minY - PAD),
    w: Math.ceil(maxX - minX + PAD * 2),
    h: Math.ceil(maxY - minY + PAD * 2),
  };
}

export interface DrawView {
  /** Excalidraw's own scroll offsets: the canvas is at screen = (point + scroll) * zoom. */
  scrollX: number;
  scrollY: number;
  zoom: number;
}

export interface DrawHandle {
  setView(view: DrawView): void;
}

export default function DrawEditor({
  scene,
  view,
  dark,
  onChange,
  onView,
  onReady,
}: {
  scene: string;
  view: DrawView;
  dark: boolean;
  onChange: (drawing: PageDrawing | null) => void;
  onView: (view: DrawView) => void;
  onReady: (handle: DrawHandle) => void;
}) {
  const initial = useRef({ elements: parseScene(scene), view });
  const timer = useRef<number | null>(null);
  const version = useRef(getSceneVersion(initial.current.elements as never));
  const latest = useRef<Elements | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const lastTool = useRef('selection');
  /** The tool the rail asked for and Excalidraw has not confirmed yet: until it does, what it reports is its old state, not a choice. */
  const asked = useRef<{ type: string; at: number } | null>(null);
  const onViewRef = useRef(onView);
  onViewRef.current = onView;

  const commit = async () => {
    const elements = latest.current;
    latest.current = null;
    if (elements) onChangeRef.current(await toPageDrawing(elements));
  };

  // Whatever is still waiting when draw mode closes is saved too.
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      void commit();
    },
    [],
  );

  // The page's tool rail drives Excalidraw through this (its own toolbar is hidden).
  const alive = useRef(true);
  const registered = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      registerDraw(null);
    };
  }, []);

  const bump = <T extends { version: number }>(el: T, patch: Record<string, unknown>): T => ({ ...el, ...patch, version: el.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() });

  const ready = (a: ExcalidrawImperativeAPI) => {
    api.current = a;
    onReady({
      setView: (v) => a.updateScene({ appState: { scrollX: v.scrollX, scrollY: v.scrollY, zoom: { value: v.zoom as never } } }),
    });
  };
  const register = (a: ExcalidrawImperativeAPI) => {
    registerDraw({
      setTool: (type) => {
        asked.current = { type, at: Date.now() };
        a.setActiveTool({ type, locked: type !== 'selection' });
      },
      applyStyle: (style, tool) => a.updateScene({ appState: appStatePatch(style, tool) as never }),
      restyleSelected: (style, change) => {
        const ids = a.getAppState().selectedElementIds;
        let changed = false;
        const next = a.getSceneElementsIncludingDeleted().map((el) => {
          if (!ids[el.id]) return el;
          const patch = elementPatch(el, style, change);
          if (!Object.keys(patch).length) return el;
          changed = true;
          return bump(el as never, patch) as never;
        });
        if (changed) a.updateScene({ elements: next as never });
      },
      addSticker: (emoji) => {
        const st = a.getAppState();
        // The middle of what is on screen, in the drawing's own coordinates.
        const x = -st.scrollX + st.width / 2 / st.zoom.value - STICKER_PX / 2;
        const y = -st.scrollY + st.height / 2 / st.zoom.value - STICKER_PX / 2;
        const made = convertToExcalidrawElements([{ type: 'text', x, y, text: emoji, fontSize: STICKER_PX }] as never);
        a.updateScene({ elements: [...a.getSceneElementsIncludingDeleted(), ...made] as never, appState: { selectedElementIds: Object.fromEntries(made.map((m) => [m.id, true])) } as never });
        a.setActiveTool({ type: 'selection' });
      },
      deleteSelected: () => {
        const ids = a.getAppState().selectedElementIds;
        a.updateScene({ elements: a.getSceneElementsIncludingDeleted().map((el) => (ids[el.id] ? bump(el as never, { isDeleted: true }) : el)) as never, appState: { selectedElementIds: {} } as never });
      },
    });
  };

  return (
    <Excalidraw
      excalidrawAPI={ready}
      initialData={{
        elements: initial.current.elements as never,
        appState: {
          viewBackgroundColor: 'transparent',
          scrollX: initial.current.view.scrollX,
          scrollY: initial.current.view.scrollY,
          zoom: { value: initial.current.view.zoom as never },
        },
      }}
      theme={dark ? 'dark' : 'light'}
      handleKeyboardGlobally={false}
      detectScroll={false}
      UIOptions={{
        canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false, changeViewBackgroundColor: false },
        tools: { image: false },
      }}
      aiEnabled={false}
      onScrollChange={(scrollX, scrollY, zoom) => onViewRef.current({ scrollX, scrollY, zoom: zoom.value })}
      onChange={(all, appState) => {
        // Excalidraw hands over its API while it is still mounting and must not be driven until it reports for the first time.
        if (!registered.current && api.current) {
          registered.current = true;
          const a = api.current;
          window.setTimeout(() => alive.current && register(a), 0);
        }
        // Tell the rail which tool Excalidraw is in (a shortcut key can change it) and what is selected.
        const cur = useDraw.getState();
        if (asked.current) {
          if (appState.activeTool.type === asked.current.type || Date.now() - asked.current.at > 2500) {
            asked.current = null;
            // Excalidraw's own start-up values (its default width, colour) replaced the style that was chosen: put it back.
            api.current?.updateScene({ appState: appStatePatch(cur.style, cur.tool) as never });
          }
          // Excalidraw sets itself up after it is mounted and falls back to its pointer: ask again until it takes the tool.
          else api.current?.setActiveTool({ type: asked.current.type as 'freedraw', locked: asked.current.type !== 'selection' });
        }
        const picked = all.find((e) => !e.isDeleted && appState.selectedElementIds[e.id]);
        if (!asked.current) reportDraw(toolFor(appState.activeTool.type, cur.brush, cur.tool), picked ? (styleOfElement(picked as never, cur.style) as DrawStyle) : null);
        // A tool stays selected until you pick another: Excalidraw would drop back to the pointer after each stroke.
        const tool = appState.activeTool;
        const lock = toolToLock(lastTool.current, tool);
        lastTool.current = tool.type;
        if (lock) api.current?.setActiveTool({ type: lock as 'freedraw', locked: true });
        // Panning and zooming also arrive here; only a change to the strokes is worth saving.
        const v = getSceneVersion(all);
        if (v === version.current) return;
        version.current = v;
        latest.current = all.filter((e) => !e.isDeleted) as never;
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void commit(), 700);
      }}
    />
  );
}
