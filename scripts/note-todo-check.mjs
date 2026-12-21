#!/usr/bin/env node
// A tick-box list inside a note: the To-do button on the format bar, ticking, thumbnail and Markdown. Run with `npm run dev` up.
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const URL = process.env.URL || 'http://localhost:1420';
function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM) return process.env.PLAYWRIGHT_CHROMIUM;
  const root = join(homedir(), '.cache', 'ms-playwright');
  for (const d of readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse())
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) if (existsSync(join(root, d, sub))) return join(root, d, sub);
}
let failed = 0;
const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  -> ' + d}`); };
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1400, height: 880 } })).newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(URL);
await page.waitForSelector('.sidebar');
await page.click('.sidebar >> text=All pages');
await page.click('button:has-text("New page")');
await page.click('.tpl:has-text("Blank")');
await page.waitForSelector('.ed-body');
await page.click('.tools .tool:has-text("Text")');
await page.waitForTimeout(300);
check('the rail has no List button', !(await page.$$eval('.tools .tool', (e) => e.map((x) => x.textContent.trim()))).includes('List'));
await page.keyboard.type('Shopping');
await page.keyboard.press('Enter');
await page.click('.fmt button[aria-label^="To-do list"]');
await page.keyboard.type('Milk');
await page.keyboard.press('Enter');
await page.keyboard.type('Eggs');
check('the To-do button makes tick boxes inside the note', (await page.locator('.world > .block.sel li[data-checked]').count()) === 2);
await page.locator('.world > .block.sel li[data-checked] input').first().click();
await page.waitForTimeout(200);
check('ticking a box marks the line done', (await page.locator('.world > .block.sel li[data-checked="true"]').count()) === 1);
await page.keyboard.press('Escape');
await page.mouse.click(1100, 760);
await page.waitForTimeout(1800);
await page.reload();
await page.waitForSelector('.world > .block');
check('the ticks are still there after a reload', (await page.locator('.world li[data-checked="true"]').count()) === 1);
const md = await page.evaluate(async () => (await import('/src/export/export.tsx')).htmlToMarkdown('<p>Shopping</p><ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>Milk</p></div></li><li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>Eggs</p></div></li></ul>'));
check('Markdown writes - [x] and - [ ] lines', /- \[x\] Milk/.test(md) && /- \[ \] Eggs/.test(md), md);
const clean = await page.evaluate(async () => (await import('/src/lib/util.ts')).sanitizeHtml('<ul data-type="taskList"><li data-type="taskItem"><label><input type="checkbox" onfocus="x()"></label><div><p onclick="x()">Hi</p><script>alert(1)</script><input type="text"></div></li></ul>'));
check('drawn outside the editor it stays harmless', !/script|onclick|onfocus/i.test(clean) && clean.includes('Hi'), clean);
check('no console errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
