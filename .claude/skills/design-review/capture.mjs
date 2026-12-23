// Screenshots one screen the ways a design review looks at it: light and dark, as people with
// color blindness or blurred vision see it, at 320px wide (200% zoom on a laptop), with large
// text, with forced colors, and with the keyboard focus showing.
//
//   import { open, capture } from '/home/rob/src/hue-value/.claude/skills/design-review/capture.mjs';
//   const { browser, page } = await open();
//   await page.goto('http://127.0.0.1:4174/');
//   ...get to the screen...
//   await capture(page, 'start', '/path/to/out');
//
// Playwright comes from the reader's node_modules, so run `npm install` in reader/ first.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { chromium } = createRequire(path.join(repo, 'reader/package.json'))('@playwright/test');

export const PHONE = { width: 390, height: 844 };
export const DESKTOP = { width: 1280, height: 800 };

/** Chromium's simulations, by the name used in the file. */
const VISION = {
	protanopia: 'protanopia',
	deuteranopia: 'deuteranopia',
	tritanopia: 'tritanopia',
	achromatopsia: 'achromatopsia',
	blurred: 'blurredVision',
	'low-contrast': 'reducedContrast'
};

export const VARIANTS = [
	'light',
	'dark',
	...Object.keys(VISION),
	'reflow-320',
	'large-text',
	'forced-colors',
	'keyboard-focus'
];

export async function open(viewport = PHONE) {
	const browser = await chromium.launch();
	const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
	return { browser, page };
}

/** Saves `<name>-<variant>.png` for each variant (all of them by default), and puts the page
 * back as it was after each one. Returns the files written. */
export async function capture(page, name, dir, variants = VARIANTS) {
	await mkdir(dir, { recursive: true });
	const cdp = await page.context().newCDPSession(page);
	const viewport = page.viewportSize();
	const files = [];
	for (const v of variants) {
		await page.emulateMedia({ colorScheme: v === 'dark' ? 'dark' : 'light', forcedColors: 'none' });
		if (VISION[v]) await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: VISION[v] });
		if (v === 'reflow-320') await page.setViewportSize({ width: 320, height: viewport.height });
		if (v === 'large-text') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		if (v === 'forced-colors') await page.emulateMedia({ forcedColors: 'active' });
		if (v === 'keyboard-focus') {
			await page.keyboard.press('Tab');
			await page.keyboard.press('Tab');
		}
		await page.waitForTimeout(300);
		const file = path.join(dir, `${name}-${v}.png`);
		await page.screenshot({ path: file, fullPage: true });
		files.push(file);
		await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' });
		if (v === 'reflow-320') await page.setViewportSize(viewport);
		if (v === 'large-text') await page.evaluate(() => (document.documentElement.style.fontSize = ''));
		if (v === 'keyboard-focus') await page.evaluate(() => document.activeElement?.blur());
	}
	await page.emulateMedia({ colorScheme: 'light', forcedColors: 'none' });
	await cdp.detach();
	return files;
}
