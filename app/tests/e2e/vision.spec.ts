import { expect, test } from '@playwright/test';
import { openExample, start, toMixes } from './helpers';

test.beforeEach(async ({ page }) => {
	page.on('pageerror', (error) => {
		throw error;
	});
});

test('a forced-colors theme keeps the tones, the mixes and the button bar', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openExample(page);
	const tone = page.locator("[style*='--tone'] > span").first();
	await expect(tone).toHaveCSS('forced-color-adjust', 'none');
	await toMixes(page);
	const swatch = page.locator("main [style*='background']").first();
	await expect(swatch).toHaveCSS('forced-color-adjust', 'none');
	// A solid bar, so the list doesn't show through the buttons.
	await expect(page.locator('.step-actions').first()).not.toHaveCSS(
		'background-color',
		'rgba(0, 0, 0, 0)'
	);
});

test('a forced-colors theme shows the switches, on and off', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await page.goto('/settings');
	const off = page.getByRole('switch', { name: /Remember my palette/ });
	const on = page.getByRole('switch', { checked: true }).first();
	await expect(off.locator('.track')).toHaveCSS('border-top-style', 'solid');
	const knob = async (s: typeof off) =>
		s.locator('.knob').evaluate((k) => getComputedStyle(k).backgroundColor);
	expect(await knob(on)).not.toBe(await knob(off));
});

test('text grows with the browser’s text size', async ({ page }) => {
	await start(page);
	const sizes = () =>
		page.evaluate(() =>
			['h1', 'button', 'p'].map((q) =>
				parseFloat(getComputedStyle(document.querySelector(q)!).fontSize)
			)
		);
	const before = await sizes();
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	const after = await sizes();
	after.forEach((size, i) => expect(size).toBeGreaterThan(before[i] * 1.5));
});

test('on a short screen the button bar scrolls with the step', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await expect(page.locator('.step-actions')).toHaveCSS('position', 'sticky');
	// 500px is under 40em, as a phone is with large text.
	await page.setViewportSize({ width: 390, height: 500 });
	await expect(page.locator('.step-actions')).toHaveCSS('position', 'static');
});
