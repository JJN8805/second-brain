// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-more-check');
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
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font|Fullscreen/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
await page.goto(URL);
await page.waitForSelector('.sidebar');
await page.click('.sidebar >> text=Studio');
await page.waitForSelector('.office-hub');
await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
const ed = page.locator('.np-editor .ProseMirror');
const mkScript = async (title) => {
  await page.goto(URL + '#/');
  await page.waitForSelector('.sidebar');
  await page.click('.sidebar >> text=Studio');
  await page.waitForSelector('.office-hub');
  await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
  await page.waitForSelector('.np-title');
  await page.fill('.np-title', title);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
};
const slash = async (q) => { await page.keyboard.type('/' + q); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };

// ---- synced block: make on page A, reuse on page B, edit, see it on A
await mkScript('Source page');
const urlA = page.url();
await slash('synced');
await page.click('.menu-item:has-text("New synced block")');
await page.waitForSelector('.np-synced .ProseMirror');
await page.locator('.np-synced .ProseMirror').click();
await page.keyboard.type('shared words');
await page.waitForTimeout(500);
check('a synced block is made and typed in', (await page.locator('.np-synced .ProseMirror').innerText()).includes('shared words'));
await mkScript('Other page');
await slash('synced');
await page.click('.menu-item:has-text("shared words")');
await page.waitForSelector('.np-synced .ProseMirror');
check('page B shows the same words', (await page.locator('.np-synced .ProseMirror').innerText()).includes('shared words'));
await page.locator('.np-synced .ProseMirror').click();
await page.waitForTimeout(700);
await page.keyboard.press('Control+End');
check('Ctrl+End stays inside a synced block', await page.evaluate(() => !!document.activeElement?.closest('.np-synced')));
await page.keyboard.type(' plus more');
await page.waitForTimeout(600);
await page.goto(urlA);
await page.waitForSelector('.np-synced .ProseMirror');
await page.waitForTimeout(300);
{ const t = await page.locator('.np-synced .ProseMirror').innerText(); check('an edit on B shows on A', t.includes('plus more'), JSON.stringify(t)); }

// ---- callout colour, keyboard moves, turn-into
await mkScript('Keys');
await page.keyboard.type('first'); await page.keyboard.press('Enter'); await page.keyboard.type('second');
await page.keyboard.press('Control+Shift+ArrowUp');
await page.waitForTimeout(150);
let paras = await ed.locator('> p').allInnerTexts();
check('Ctrl+Shift+Up moves a block up', paras[0] === 'second' && paras[1] === 'first', JSON.stringify(paras));
await page.keyboard.press('Control+d');
await page.waitForTimeout(150);
paras = await ed.locator('> p').allInnerTexts();
check('Ctrl+D duplicates a block', paras.filter((t) => t === 'second').length === 2, JSON.stringify(paras));
await page.keyboard.press('Control+End'); await page.keyboard.press('Enter');
await slash('callout');
await page.keyboard.type('note me');
await page.waitForSelector('.np-editor [data-callout]');
await page.locator('.np-editor [data-callout]').hover();
await page.waitForSelector('.block-handle, .np-handle', { timeout: 3000 }).catch(() => {});
const handle = page.locator('.np-handle, .block-handle').first();
if (await handle.count()) {
  await handle.click();
  const hasColor = await page.locator('.menu-item:has-text("Blue")').count();
  check('the callout menu offers colours', hasColor > 0);
  if (hasColor) { await page.click('.menu-item:has-text("Blue")'); await page.waitForTimeout(150); check('the callout takes a colour', (await ed.locator('[data-callout][data-color="blue"]').count()) === 1); }
} else check('a block handle shows for the callout', false);
await page.keyboard.press('Escape');

// ---- lock page
await page.click('.np-aa');
await page.click('.menu-item:has-text("Lock page")');
await page.waitForTimeout(300);
check('a locked page is marked', (await page.locator('.np-locked').count()) === 1);
check('a locked page cannot be typed in', (await ed.getAttribute('contenteditable')) === 'false');
check('the title is read-only when locked', (await page.locator('.np-title').getAttribute('readonly')) !== null);
await page.click('.np-aa');
await page.click('.menu-item:has-text("Lock page")');
await page.waitForTimeout(300);
check('unlocking makes it editable again', (await ed.getAttribute('contenteditable')) === 'true');

// ---- duplicate page
await page.click('.np-aa');
await page.click('.menu-item:has-text("Duplicate page")');
await page.waitForTimeout(500);
check('a duplicate opens with the same words', (await ed.innerText()).includes('note me'));

// ---- cover gallery
await page.hover('.np-title');
await page.click('button:has-text("Add cover")');
await page.waitForSelector('.menu');
const items = await page.locator('.menu-item').allInnerTexts();
check('the cover menu offers a gallery and an upload', items.length >= 2, JSON.stringify(items));
await page.screenshot({ path: join(OUT, 'cover-menu.png') });
await page.locator('.menu-item').nth(1).click();
await page.waitForSelector('.np-cover', { timeout: 3000 }).catch(() => {});
check('choosing a gradient puts a cover on the page', (await page.locator('.np-cover').count()) === 1);
await page.screenshot({ path: join(OUT, 'cover.png') });

// ---- history diff
await ed.click(); await page.keyboard.press('Control+End'); await page.keyboard.type(' brand new words');
await page.waitForTimeout(1200);
const hist = page.locator('.ed-history');
if (await hist.count() && await hist.isVisible()) {
  await hist.click();
  await page.waitForSelector('.history-panel, .modal', { timeout: 3000 }).catch(() => {});
  const show = page.locator('button:has-text("Show changes")').first();
  if (await show.count()) { await show.click(); await page.waitForTimeout(200); check('Show changes draws additions', (await page.locator('ins, del').count()) >= 1); await page.screenshot({ path: join(OUT, 'history.png') }); }
  else check('history lists a version with Show changes', false, 'no version listed');
  await page.keyboard.press('Escape');
} else check('the history button is reachable on a script page', false);

// ---- sidebar tree: nest a page by dragging
await page.goto(URL + '#/');
await page.waitForSelector('.sidebar');
// make a sub-page through the Aa menu, so the tree has a parent
await page.goto(urlA); await page.waitForSelector('.np-aa');
await page.click('.np-aa'); await page.click('.menu-item:has-text("Put inside a page")');
await page.waitForSelector('.menu-item:has-text("Other page")');
await page.click('.menu-item:has-text("Other page")');
await page.waitForTimeout(400);
await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
const rows = page.locator('.side-section[aria-label="Pages"] .tree-row');
const n = await rows.count();
check('the Pages tree lists the parent', n >= 1, String(n));
if (n >= 1) {
  await page.locator('.tree-arrow:not([disabled])').first().click();
  check('opening the arrow shows the sub-page', (await rows.count()) >= 2);
  await page.screenshot({ path: join(OUT, 'tree.png') });
  await rows.nth(1).dragTo(page.locator('.side-section[aria-label="Pages"] .side-head'));
  await page.waitForTimeout(400);
  check('dragging a sub-page onto the heading takes it out', (await page.locator('.side-section[aria-label="Pages"] .tree-row').count()) === 0);
}

// ---- @ page mention
await mkScript('Mentions');
await page.keyboard.type('go to @Source');
await page.waitForSelector('.np-slash', { timeout: 3000 }).catch(() => {});
const sl = await page.locator('.np-slash .menu-item, .np-slash [role=option]').allInnerTexts().catch(() => []);
check('@ lists pages by name', sl.some((t) => /Source/.test(t)), JSON.stringify(sl));
if (sl.length) { await page.keyboard.press('Enter'); await page.waitForTimeout(200); check('picking a page makes a chip', (await ed.locator('.np-mention, a[data-page], [data-mention]').count()) >= 1); }

check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED', '\nscreenshots in', OUT);
process.exit(failed ? 1 : 0);
