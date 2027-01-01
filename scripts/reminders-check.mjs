#!/usr/bin/env node
// The Reminders screen in the real app (headless Chromium). Run with `npm run dev` up:  node scripts/reminders-check.mjs   (PHONE=1 for a touch phone)
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
const URL = process.env.URL || 'http://localhost:1420';
const PHONE = process.env.PHONE === '1';
const OUT = join(tmpdir(), PHONE ? 'canvas-reminders-phone' : 'canvas-reminders');
mkdirSync(OUT, { recursive: true });
function findChromium() {
  if (process.env.PLAYWRIGHT_CHROMIUM) return process.env.PLAYWRIGHT_CHROMIUM;
  const root = join(homedir(), '.cache', 'ms-playwright');
  for (const d of readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse())
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) if (existsSync(join(root, d, sub))) return join(root, d, sub);
}
let failed = 0;
const check = (n, ok, d = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  -> ' + d}`); };
const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
const ctx = await browser.newContext(PHONE ? { viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 880 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => (m.type() === 'error' && !/esm\.sh|font/i.test(m.text()) ? errors.push(m.text().slice(0, 200)) : 0));
page.on('pageerror', (e) => errors.push(e.message));
const press = (sel) => (PHONE ? page.tap(sel) : page.click(sel));

await page.goto(URL);
await page.waitForSelector('.sidebar, .phone-tabs');
if (PHONE) {
  await page.tap('.phone-tabs >> text=More');
  await page.waitForSelector('.sidebar');
}
check('the sidebar has a Reminders entry', (await page.locator('.side-section[aria-label="Library"] .nav-item:has-text("Reminders")').count()) >= 1);
await press('.side-section[aria-label="Library"] .nav-item:has-text("Reminders")');
await page.waitForSelector('.main-head h1:has-text("Reminders")');
check('the screen says there is nothing yet', (await page.locator('.rem-empty').count()) === 1);
await page.screenshot({ path: join(OUT, '1-empty.png') });

await press('.main-head button:has-text("New reminder")');
await page.waitForSelector('.rem-form');
const add = async (text, repeat) => {
  await page.fill('.rem-form input[aria-label="What to remind you about"]', text);
  if (repeat) await page.selectOption('.rem-form select', repeat);
  await press('.rem-form button[type=submit]');
};
check('the form asks for words, a day, a time and a repeat', (await page.locator('.rem-form input[type=date]').count()) === 1 && (await page.locator('.rem-form input[type=time]').count()) === 1 && (await page.locator('.rem-form select option').count()) === 6);
await page.fill('.rem-form input[aria-label="What to remind you about"]', 'Call mum');
await page.fill('.rem-form input[type=time]', '09:30');
await page.waitForSelector('.rem-form button[type=submit]:not([disabled])');
await press('.rem-form button[type=submit]');
await page.waitForSelector('.rem-row');
check('the reminder is listed', (await page.locator('.rem-row:has-text("Call mum")').count()) === 1);
check('and the form has closed', (await page.locator('.rem-form').count()) === 0);

await press('.main-head button:has-text("New reminder")');
await page.waitForSelector('.rem-form');
await add('Water the plants', 'day');
await page.waitForSelector('.rem-row:has-text("Water the plants")');
check('a repeating reminder shows how often', (await page.locator('.rem-row:has-text("Water the plants") .rem-every').innerText()).includes('every day'));
await page.screenshot({ path: join(OUT, '2-list.png') });

// tick a repeating one: it stays, moved on
const before = await page.locator('.rem-row:has-text("Water the plants") .rem-when').innerText();
await page.locator('.rem-row:has-text("Water the plants") .rem-tick').click();
await page.waitForTimeout(400);
const afterWhen = await page.locator('.rem-row:has-text("Water the plants") .rem-when').innerText();
check('ticking a repeating reminder moves it to its next time', (await page.locator('.rem-row:has-text("Water the plants")').count()) === 1 && before !== afterWhen, `${before} -> ${afterWhen}`);
// tick a once-only one: it goes to Done
await page.locator('.rem-row:has-text("Call mum") .rem-tick').click();
await page.waitForTimeout(400);
check('ticking a once-only reminder files it under Done', (await page.locator('.rem-done .rem-row:has-text("Call mum")').count()) === 1);

// edit
await page.locator('.rem-row:has-text("Water the plants") .rem-main').click();
await page.waitForSelector('.rem-form');
await page.fill('.rem-form input[aria-label="What to remind you about"]', 'Water the herbs');
await press('.rem-form button[type=submit]');
await page.waitForSelector('.rem-row:has-text("Water the herbs")');
check('a reminder can be changed', (await page.locator('.rem-row:has-text("Water the plants")').count()) === 0);

// survives a reload
await page.waitForTimeout(1500);
await page.goto(URL + '/#/');
await page.reload();
await page.waitForTimeout(2000); // the app reopens the page you left; let it settle, then go to the library
await page.goto(URL + '/#/');
await page.waitForSelector('.sidebar, .phone-tabs');
if (PHONE) { await page.tap('.phone-tabs >> text=More'); await page.waitForSelector('.sidebar'); }
await press('.side-section[aria-label="Library"] .nav-item:has-text("Reminders")');
await page.waitForSelector('.rem-row');
check('they are still there after a reload', (await page.locator('.rem-row').count()) === 2);

// delete
await page.locator('.rem-row:has-text("Water the herbs") button[aria-label^="Remove the reminder"]').click();
await page.waitForTimeout(300);
check('a reminder can be deleted', (await page.locator('.rem-row:has-text("Water the herbs")').count()) === 0);
await page.screenshot({ path: join(OUT, '3-after.png') });

check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`screenshots in ${OUT}`);
await browser.close();
process.exit(failed ? 1 : 0);
