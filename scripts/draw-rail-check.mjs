// The one tool rail: add tools and drawing tools together (modelled on Sketchpad), with the options of the tool in hand beside it.
// Real app in headless Chromium. Run with the dev server up (`npm run dev`):  node scripts/draw-rail-check.mjs   (PHONE=1 for a touch phone)
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const PHONE = process.env.PHONE === '1';
const OUT = join(tmpdir(), PHONE ? 'canvas-rail-phone' : 'canvas-rail-check');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM) return process.env.PLAYWRIGHT_CHROMIUM;
  const root = join(homedir(), '.cache', 'ms-playwright');
  for (const d of readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse())
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) if (existsSync(join(root, d, sub))) return join(root, d, sub);
}
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  -> ${detail}`}`);
};
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
const ctx = await browser.newContext(PHONE ? { viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 880 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
page.on('pageerror', (e) => errors.push(`exception: ${e.message}`));
const press = (sel) => (PHONE ? page.tap(sel) : page.click(sel));

await page.goto(URL);
await page.waitForSelector('.sidebar, .phone-tabs');
await page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('canvas-notes'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const now = Date.now();
  const note = (id, html, x, y, extra = {}) => ({ id, type: 'note', style: 'text', x, y, w: 240, h: 70, z: 1, html, ...extra });
  const p = { id: 'rp', etag: 'erp', synced: null, deleted: false, title: 'Rail', groupId: null, tags: [], blocks: [note('n3', '<h1>Reading</h1><p>Papers</p>', 360, 40)], arrows: [], drawing: null, color: null, kind: 'page', dailyDate: null, sheet: null, created: now, updated: now, rev: 1 };
  const tx = db.transaction(['pages'], 'readwrite');
  tx.objectStore('pages').put(p);
  await new Promise((res) => (tx.oncomplete = res));
  db.close();
});
await page.goto(URL + '/#/page/rp');
await page.reload();
await page.waitForTimeout(1500);
if (!page.url().includes('/page/rp')) { await page.goto(URL + '/#/page/rp'); await page.waitForTimeout(1000); } // the first load can answer before the seeded page is read
await page.waitForSelector('.tools .tool');
await page.waitForTimeout(800);

const labels = async () => (await page.locator('.tools .tool:visible').allInnerTexts()).map((t) => t.trim());
const L = await labels();
check('one rail has Select, the add tools and the drawing tools together', ['Select', 'Note', 'List', 'Table', 'Frame', 'More', 'Draw', 'Shapes', 'Stickers', 'Fill', 'Erase', 'Adjust'].every((l) => L.includes(l)), L.join(', '));
check('Select is in hand to begin with, and no options panel is open', (await page.locator('.tools .tool.on').innerText()).trim() === 'Select' && (await page.locator('.tool-panel').count()) === 0);
await page.screenshot({ path: join(OUT, '1-rail.png') });

// scene of the page's drawing, read from storage
const scene = async () => {
  await page.waitForTimeout(1300);
  return page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('canvas-notes'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const p = await new Promise((res) => { const g = db.transaction('pages').objectStore('pages').get('rp'); g.onsuccess = () => res(g.result); });
    db.close();
    try { return JSON.parse(p.drawing?.scene ?? '{"elements":[]}').elements.filter((e) => !e.isDeleted); } catch { return []; }
  });
};
const drag = async (x1, y1, x2, y2) => {
  y1 = Y(y1);
  y2 = Y(y2);
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2 + 20, { steps: 6 });
  await page.mouse.move(x2, y2, { steps: 6 });
  await page.mouse.up();
};
const W = PHONE ? 393 : 1400;
const X = (n) => (PHONE ? Math.round(n * 0.28) : n);
// On a phone the options panel covers the lower half, so the strokes go in the upper part.
const Y = (n) => (PHONE ? Math.round(n * 0.45) : n);

/* ---- draw ---- */
await press('.tools .tool:has-text("Draw")');
await page.waitForSelector('.excalidraw');
await page.waitForSelector('.tool-panel');
check("Excalidraw's own toolbar is gone: there is one rail and one panel", (await page.locator('.draw-overlay .layer-ui__wrapper:visible, .draw-overlay .App-toolbar:visible, .draw-overlay .App-menu:visible').count()) === 0);
check('Draw is in hand, with four brushes in the panel', (await page.locator('.tools .tool.on').innerText()).trim() === 'Draw' && (await page.locator('.tp-kinds[aria-label="Kind"] button').allInnerTexts()).join() === 'Pencil,Pen,Marker,Highlighter');
await page.waitForTimeout(1500); // Excalidraw settles and takes the tool
await page.screenshot({ path: join(OUT, '2-draw.png') });
await drag(X(520), 300, X(700), 380);
let els = await scene();
check('a pencil stroke is drawn and saved', els.length === 1 && els[0].type === 'freedraw' && els[0].strokeWidth === 1, JSON.stringify(els.map((e) => [e.type, e.strokeWidth])));
await press('.tp-kinds button:has-text("Marker")');
await page.waitForTimeout(300);
check('the rail still says Draw and the marker is chosen', (await page.locator('.tools .tool.on').innerText()).trim() === 'Draw' && (await page.locator('.tp-kinds button.on').innerText()) === 'Marker');
await drag(X(520), 450, X(700), 500);
els = await scene();
check('the marker is wider than the pencil and a little see-through', els.length === 2 && els[1].strokeWidth > els[0].strokeWidth && els[1].opacity === 90, JSON.stringify(els.map((e) => [e.strokeWidth, e.opacity])));
await press('.tp-swatches .sw >> nth=2'); // red
await drag(X(520), 560, X(700), 600);
els = await scene();
check('a colour picked in the panel is used for the next stroke', els.length === 3 && els[2].strokeColor === '#e03131', els[2]?.strokeColor);

/* ---- shapes, stickers ---- */
await press('.tools .tool:has-text("Shapes")');
await page.waitForTimeout(500);
check('Shapes lists five kinds and a fill colour', (await page.locator('.tp-kinds[aria-label="Kind"] button').allInnerTexts()).join() === 'Rectangle,Circle,Diamond,Line,Arrow' && (await page.locator('.tp-label:has-text("Fill colour")').count()) === 1);
await press('.tp-kinds button:has-text("Circle")');
await page.waitForTimeout(400);
await drag(X(760), 300, X(900), 420);
els = await scene();
check('a circle is drawn, plain (not the marker\'s width or see-through)', els.length === 4 && els[3].type === 'ellipse' && els[3].opacity === 100 && els[3].strokeWidth === 2, JSON.stringify(els[3] && [els[3].type, els[3].strokeWidth, els[3].opacity]));
await press('.tools .tool:has-text("Stickers")');
await page.waitForSelector('.tp-emoji');
await press('.tp-emoji button >> nth=1'); // ✅
els = await scene();
check('a sticker is added to the page as a picture of the emoji', els.length === 5 && els[4].type === 'text' && els[4].text === '✅', JSON.stringify(els[4] && [els[4].type, els[4].text]));
await page.screenshot({ path: join(OUT, '3-stickers.png') });

/* ---- adjust: restyle what is picked ---- */
await press('.tools .tool:has-text("Adjust")');
await page.waitForTimeout(500);
if (!PHONE) {
  await page.mouse.click(300, 780); // empty paper: nothing is picked (on a phone the panel covers it)
  await page.waitForTimeout(400);
  check('Adjust says what to do when nothing is picked', (await page.locator('.tool-panel .tp-hint').count()) === 1 && (await page.locator('.tp-swatches').count()) === 0);
}
if (!PHONE) {
  await page.mouse.click(830, 300); // the top edge of the circle
  await page.waitForTimeout(500);
  check('picking a stroke shows its own colour, size and fill in the panel', (await page.locator('.tp-swatches').count()) >= 1);
  await page.locator('.tp-swatches >> nth=0').locator('.sw >> nth=7').click(); // blue outline
  els = await scene();
  check('changing the colour in the panel changes the picked stroke', els.find((e) => e.type === 'ellipse')?.strokeColor === '#1971c2', els.find((e) => e.type === 'ellipse')?.strokeColor);
  await page.click('.tp-delete');
  els = await scene();
  check('Delete removes what is picked', els.length === 4 && !els.some((e) => e.type === 'ellipse'));
}

/* ---- back to the boxes ---- */
await press('.tools .tool:has-text("Select")');
await page.waitForTimeout(600);
check('Select leaves drawing: no overlay, no drawing panel (only its own box), the boxes work again', (await page.locator('.draw-overlay').count()) === 0 && (await page.locator('.tool-panel:not(.add-panel)').count()) === 0 && (await page.locator('.tools .tool.on').innerText()).trim() === 'Select');
check('what was drawn stays on the page', (await page.locator('.page-drawing, .drawing, img[src^="data:image/svg"]').count()) >= 1);
/* ---- keys ---- */
if (!PHONE) {
  await page.mouse.click(1100, 700); // empty paper, so the keys are not typed into a box
  await page.keyboard.press('r');
  await page.waitForSelector('.tool-panel:not(.add-panel)');
  check('R picks the rectangle', (await page.locator('.tool-panel .tp-kinds button.on').first().innerText()).trim().toLowerCase().startsWith('rect'));
  await press('.tool-panel .tp-close');
  await page.mouse.click(1100, 700);
  await page.keyboard.press('p');
  await page.waitForSelector('.tool-panel:not(.add-panel)');
  check('P starts drawing with the pen', (await page.locator('.tool-panel .tp-kinds button.on').first().innerText()).trim().toLowerCase() === 'pen');
  await press('.tool-panel .tp-close');
}
/* ---- More menu ---- */
await press('.tools .tool:has-text("More")');
await page.waitForSelector('.menu');
const more = (await page.locator('.menu .menu-item').allInnerTexts()).map((t) => t.trim());
check('More holds the rest of what can be added', ['Picture or video', 'Audio', 'PDF', 'Card'].every((l) => more.some((m) => m.startsWith(l))), more.join(', '));
await page.keyboard.press('Escape');

await press('.tools .tool:has-text("Text")');
await page.waitForTimeout(500);
check('the add tools still work (Text adds a box)', (await page.locator('.block').count()) >= 2);
await page.screenshot({ path: join(OUT, '4-after.png') });

/* ---- every add tool has its own options box ---- */
const tool = async (name) => {
  if (PHONE) { if (await page.locator(ap).count()) await page.tap(ap + ' .tp-close'); await page.touchscreen.tap(20, 330); await page.waitForTimeout(300); } // a selected box swaps the rail for its own bar on a phone
  await press(`.tools .tool:has-text("${name}")`);
};
const ap = '.tool-panel.add-panel';
const panelTitle = async () => (await page.locator(ap + ' .tp-head strong').innerText()).trim();
check('adding a Text box opens the Text box of options', (await page.locator(ap).count()) === 1 && (await panelTitle()) === 'Text' && (await page.locator(ap + ' .tp-kinds').count()) === 0);
if (!PHONE) {
  await page.mouse.click(1100, 760); // empty paper puts the options away
  await page.waitForTimeout(300);
  check('pressing on empty paper closes the options', (await page.locator(ap).count()) === 0);
}
await tool('Note');
await page.waitForTimeout(300);
check('Note adds a sticky and opens its own box', (await panelTitle()) === 'Note' && (await page.locator('.block.b-sticky').count()) >= 1);
await press(ap + ' .sw[aria-label="blue"]');
await page.waitForTimeout(300);
check('a colour in the box tints it', (await page.locator('.block.b-sticky').count()) >= 1 && (await page.locator(ap + ' .sw.on').count()) === 1);
await press(ap + ' .tp-close');
check('Done closes the box', (await page.locator(ap).count()) === 0);
await tool('List');
await page.waitForTimeout(300);
check('List opens its own box with an item count', (await panelTitle()) === 'List' && (await page.locator(ap + ' input[type=range]').count()) === 1);
await page.locator(ap + ' input[type=range]').fill('4');
await page.waitForTimeout(300);
check('the list box grows the list', (await page.locator('.block:has(.ci)').last().locator('.ci').count()) >= 4);
await tool('Table');
await page.waitForTimeout(300);
check('Table opens a box with rows and columns', (await panelTitle()) === 'Table' && (await page.locator(ap + ' input[type=range]').count()) === 2);
await tool('Frame');
await page.waitForTimeout(300);
check('Frame opens a box with a title and colours', (await panelTitle()) === 'Frame' && (await page.locator(ap + ' input.field').count()) === 1 && (await page.locator(ap + ' .sw').count()) > 5);
await page.screenshot({ path: join(OUT, '5a-frame-box.png') });
await tool('Select');
await page.waitForTimeout(200);
check('Select has its own box too', (await panelTitle()) === 'Select');
await tool('Draw');
await page.waitForSelector('.tool-panel:not(.add-panel)');
check('a drawing tool replaces it with its own box', (await page.locator(ap).count()) === 0);
await press('.tool-panel .tp-close');
await page.screenshot({ path: join(OUT, '5-add-panels.png') });

check('no console errors or exceptions', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`screenshots in ${OUT}`);
await browser.close();
process.exit(failed ? 1 : 0);
