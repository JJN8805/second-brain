// The Workspace add-on: documents, spreadsheets and scripts (written as documents), in the real app in headless Chromium.
// Run with the dev server up (`npm run dev`):  node scripts/office-check.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const URL = process.env.APP_URL ?? 'http://localhost:1420';
const OUT = join(tmpdir(), 'canvas-links1-check');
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
const idOf = () => page.url().split('/page/')[1];
async function mk(title, body = '') {
  await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
  await page.click('.sidebar >> text=Studio'); await page.waitForSelector('.office-hub');
  await page.click('.office-col[aria-label="Script"] .office-starter >> nth=0');
  await page.waitForSelector('.np-title'); await page.fill('.np-title', title); await page.keyboard.press('Enter');
  await page.waitForTimeout(400); await ed.click();
  if (body) { await page.keyboard.type(body); await page.waitForTimeout(300); }
  const id = idOf();
  return id;
}
const bodyText = () => ed.innerText();

// Pages: the target with a heading, one that links to it with a place, one that only mentions it.
const target = await mk('Garden plan');
await page.keyboard.type('/heading 2'); await page.waitForSelector('.np-slash'); await page.keyboard.press('Enter');
await page.keyboard.type('Beds'); await page.keyboard.press('Enter');
for (let i = 0; i < 30; i++) await page.keyboard.type('filler line ' + i + ' of text\n');
await page.waitForTimeout(300);
const linker = await mk('Journal', 'see ');
await page.keyboard.type('[[Garden plan#Beds]] ok'); // typing [[ opens a picker: Escape closes it if it did
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
const mention = await mk('Notes', 'I should dig the Garden plan this week');

// ---- unlinked mentions on the target
await page.goto(URL + `#/page/${target}`); await page.waitForSelector('.np-title');
await page.waitForSelector('.ed-backlinks', { timeout: 5000 }).catch(() => {});
const btn = (await page.locator('.ed-backlinks').count()) ? await page.locator('.ed-backlinks').innerText() : '';
check('the page shows its links and the places that only mention it', /Linked from 1/.test(btn) && /1 unlinked/.test(btn), btn);
await page.click('.ed-backlinks');
await page.screenshot({ path: join(OUT, 'mentions-menu.png') });
await page.click('.menu-item:has-text("Notes:")');
await page.waitForTimeout(400);
await page.goto(URL + `#/page/${mention}`); await page.waitForSelector('.np-editor');
check('choosing the mention links it', /\[\[Garden plan\]\]/.test(await bodyText()), await bodyText());
check('the link is drawn as a chip', (await ed.locator('.np-mention').count()) === 1);

// ---- hover preview
await page.locator('.np-mention').hover();
await page.waitForSelector('.link-preview', { timeout: 3000 }).catch(() => {});
const card = (await page.locator('.link-preview').count()) ? await page.locator('.link-preview').innerText() : '';
check('hovering a link shows the page', /Garden plan/.test(card) && /Beds/.test(card), card);
await page.screenshot({ path: join(OUT, 'preview.png') });
await page.mouse.move(5, 5);
await page.waitForTimeout(200);
check('the card goes away', (await page.locator('.link-preview').count()) === 0);

// ---- heading link: click opens the page at the heading
await page.goto(URL + `#/page/${linker}`); await page.waitForSelector('.np-editor');
await page.locator('.np-mention').click();
await page.waitForFunction((id) => location.hash.includes(id), target, { timeout: 4000 }).catch(() => {});
check('a link with a heading opens that page', idOf() === target, page.url());
await page.waitForTimeout(800);
const inView = await page.evaluate(() => { const h = [...document.querySelectorAll('.np-editor h2')].find((e) => e.textContent.trim() === 'Beds'); if (!h) return 'no heading'; const r = h.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
check('and the heading is on screen', inView === true, String(inView));

// ---- copy a heading link from the block menu
await page.locator('.np-editor h2').hover();
await page.waitForSelector('.np-drag');
await page.locator('.np-drag').click();
await page.click('.menu-item:has-text("Copy link to this heading")');
await page.waitForTimeout(300);
const clip = await page.evaluate(() => navigator.clipboard.readText());
check('the heading link is copied', clip === '[[Garden plan#Beds]]', clip);

// ---- rename keeps links
await page.fill('.np-title', 'Garden layout');
await page.keyboard.press('Enter');
await page.waitForTimeout(600);
await page.goto(URL + `#/page/${linker}`); await page.waitForSelector('.np-editor');
check('renaming the page rewrites links to it', /\[\[Garden layout#Beds\]\]/.test(await bodyText()), await bodyText());
await page.goto(URL + `#/page/${mention}`); await page.waitForSelector('.np-editor');
check('on every page', /\[\[Garden layout\]\]/.test(await bodyText()), await bodyText());

// ---- aliases
await page.goto(URL + `#/page/${target}`); await page.waitForSelector('.np-aa');
await page.click('.np-aa'); await page.click('.menu-item:has-text("Other names")');
await page.waitForSelector('.dialog input');
await page.fill('.dialog input', 'Backyard, Veg patch');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const al = await mk('Alias user', 'dig the [[Backyard]]');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.goto(URL + `#/page/${target}`); await page.waitForSelector('.ed-backlinks');
check('a link written with an alias counts as a link', /Linked from 3/.test(await page.locator('.ed-backlinks').innerText()), await page.locator('.ed-backlinks').innerText());
await page.keyboard.press('Control+k');
await page.keyboard.type('veg patch');
await page.waitForTimeout(400);
check('search finds a page by its alias', (await page.locator('.palette-row:has-text("Garden layout")').count()) >= 1);
await page.keyboard.press('Escape');

// ---- addresses from outside
await page.keyboard.press('Control+p');
await page.keyboard.type('Open a Second Brain link');
await page.keyboard.press('Enter');
await page.waitForSelector('.dialog input');
await page.fill('.dialog input', 'secondbrain://open?title=Journal');
await page.keyboard.press('Enter');
await page.waitForFunction((id) => location.hash.includes(id), linker, { timeout: 4000 }).catch(() => {});
check('an address opens a page by name', idOf() === linker, page.url());
await page.keyboard.press('Control+p');
await page.keyboard.type('Open a Second Brain link');
await page.keyboard.press('Enter');
await page.waitForSelector('.dialog input');
await page.fill('.dialog input', 'secondbrain://new?title=From%20outside&text=hello%20from%20a%20link');
await page.keyboard.press('Enter');
await page.waitForSelector('.dialog:has-text("Add this note?")');
check('an address that adds a note shows the words and asks first', /hello from a link/.test(await page.locator('.dialog').innerText()));
await page.screenshot({ path: join(OUT, 'confirm-new.png') });
await page.click('.dialog button:has-text("Cancel")');
await page.waitForTimeout(300);
await page.goto(URL + '#/'); await page.waitForSelector('.sidebar');
check('saying no adds nothing', (await page.locator('body').innerText()).indexOf('Inbox') < 0);
await page.keyboard.press('Control+p');
await page.keyboard.type('Open a Second Brain link');
await page.keyboard.press('Enter');
await page.waitForSelector('.dialog input');
await page.fill('.dialog input', 'secondbrain://new?text=hello%20from%20a%20link');
await page.keyboard.press('Enter');
await page.waitForSelector('.dialog:has-text("Add this note?")');
await page.click('.dialog button:has-text("Add to my Inbox")');
await page.waitForTimeout(800);
check('saying yes adds it to the Inbox', (await page.locator('body').innerText()).includes('Inbox'));
await page.keyboard.press('Control+p');
await page.keyboard.type('Open a Second Brain link');
await page.keyboard.press('Enter');
await page.waitForSelector('.dialog input');
await page.fill('.dialog input', 'secondbrain://open?page=../../etc');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
check('a malformed address is refused with a message', /not a Second Brain link/.test(await page.locator('.toast, [role=status]').allInnerTexts().then((t) => t.join(' '))));

check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED', '\nscreenshots in', OUT);
process.exit(failed ? 1 : 0);
