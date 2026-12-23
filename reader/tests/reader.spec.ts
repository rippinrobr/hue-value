import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(({ page }) => {
	page.on('pageerror', (error) => {
		throw error;
	});
});

const stillLife = path.resolve(import.meta.dirname, '../../app/tests/golden/images/still-life.png');

async function openExample(page: Page) {
	await page.goto('/');
	await page.getByRole('button', { name: 'Try the example' }).click();
	await expect(page.getByText('#8C1420')).toBeVisible();
}

/** Taps the example at a place in its own 720 by 480 pixels. */
async function tap(page: Page, x: number, y: number) {
	await page.locator('canvas').scrollIntoViewIfNeeded();
	const box = await page.locator('canvas').boundingBox();
	if (!box) throw new Error('No photo');
	await page.mouse.click(box.x + (x / 720) * box.width, box.y + (y / 480) * box.height);
}

const reading = (page: Page) => page.getByRole('region', { name: 'Reading' });
const kept = (page: Page) => page.getByRole('region', { name: 'Kept' }).getByRole('listitem');

test('a tap reads hue, value and chroma', async ({ page }) => {
	await openExample(page);
	await expect(reading(page).locator('.number')).toHaveText(['29°', '3.0', '11.0']);
	await expect(reading(page).locator('.word')).toHaveText(['red', 'dark', 'strong']);
	await expect(reading(page)).toContainText('Munsell 6.8R 3/10.6');
	await tap(page, 640, 150);
	await expect(reading(page).locator('.word')).toHaveText(['blue', 'dark', 'strong']);
	// The gray palette has no hue.
	await tap(page, 24, 440);
	await expect(reading(page).locator('.number').first()).toHaveText('–');
});

test('dragging reads as it goes, and the arrow keys move the circle', async ({ page }) => {
	await openExample(page);
	const box = (await page.locator('canvas').boundingBox())!;
	await page.mouse.move(box.x + 20, box.y + 20);
	await page.mouse.down();
	await page.mouse.move(box.x + (192 / 720) * box.width, box.y + (150 / 480) * box.height);
	await expect(page.getByText('#C4532A')).toBeVisible();
	await page.mouse.up();
	await page.getByRole('application').focus();
	for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
	await expect(page.getByText('#C4532A')).toHaveCount(0);
});

test('a bigger circle averages more of the photo', async ({ page }) => {
	await openExample(page);
	const slider = page.getByRole('slider', { name: 'Circle size' });
	await slider.fill('20');
	await expect(page.getByText('#8C1420')).toHaveCount(0);
	await slider.fill('1');
	await expect(page.getByText('#8C1420')).toBeVisible();
});

test('opens a photo from the device, and refuses other files', async ({ page }) => {
	await page.goto('/');
	const input = page.getByLabel('Photo', { exact: true });
	await input.setInputFiles({
		name: 'notes.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from('hi')
	});
	await expect(page.getByRole('alert')).toContainText('didn’t open as a photo');
	await input.setInputFiles(stillLife);
	await expect(reading(page)).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
	await page.getByRole('button', { name: 'New photo' }).click();
	await expect(page.getByRole('button', { name: 'Choose a photo' })).toBeVisible();
});

test('kept colors stay after a reload, copy as text, and can be removed', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await openExample(page);
	await page.getByRole('button', { name: 'Keep' }).click();
	await tap(page, 24, 440);
	await page.getByRole('button', { name: 'Keep' }).click();
	await expect(kept(page)).toHaveCount(2);

	await page.reload();
	await expect(kept(page)).toHaveCount(2);
	await expect(kept(page).last()).toContainText('Red, dark, strong');
	await page.getByRole('button', { name: 'Copy' }).click();
	await expect(page.getByRole('status')).toHaveText('Copied the list.');
	// Each with its recipe in the line chosen when it was kept.
	await expect(kept(page).last()).toContainText('Winsor & Newton Artisan');
	await expect(kept(page).last()).toContainText(/Parts|only|touch/);
	const text = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
	expect(text).toHaveLength(4);
	expect(text[0]).toBe('#77787A  Gray, middle  (No hue · Value 5.0 · Chroma 0.2 · Munsell N 4.9/)');
	expect(text[2]).toBe(
		'#8C1420  Red, dark, strong  (Hue 29° · Value 3.0 · Chroma 11.0 · Munsell 6.8R 3/10.6)'
	);
	for (const line of [text[1], text[3]]) {
		expect(line).toMatch(
			/^ {2}.+\. Winsor & Newton Artisan, (close match|a little off|out of reach.*)\.$/
		);
	}

	await page.getByRole('button', { name: 'Remove Red, dark, strong' }).click();
	await expect(kept(page)).toHaveCount(1);
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Clear' }).click();
	await expect(kept(page)).toHaveCount(0);
});

test('the wheel changes the circle with Command or Ctrl, and scrolls without', async ({ page }) => {
	await openExample(page);
	const size = page.getByRole('slider', { name: 'Circle size' });
	const spot = page.locator('.spot');
	await page.locator('canvas').hover();
	const width = async () => (await spot.boundingBox())!.width;
	const before = await width();
	for (const key of ['Meta', 'Control']) {
		await size.fill('4');
		await page.keyboard.down(key);
		await page.mouse.wheel(0, -100);
		await expect.poll(width).toBeGreaterThan(before * 1.1);
		for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 100);
		await expect(size).toHaveValue('1');
		for (let i = 0; i < 20; i++) await page.mouse.wheel(0, -100);
		await expect(size).toHaveValue('20');
		await page.keyboard.up(key);
	}
	expect(await page.evaluate(() => scrollY)).toBe(0);
	await page.mouse.wheel(0, 100);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
	await expect(size).toHaveValue('20');
});

test('a recipe for the color in the chosen line, kept with it by Keep', async ({ page }) => {
	await openExample(page);
	const section = page.getByRole('region', { name: 'Paint recipe' });
	await section.getByRole('button', { name: 'Get paint recipe' }).click();
	await expect(section.locator('.main')).toContainText(/Parts|only|touch/);
	await expect(section).toContainText(/Close match|A little off/);
	await expect(page.getByRole('button', { name: 'Save recipe' })).toHaveCount(0);

	// Another line gives its own recipe: watercolor is a wash, with no white.
	await section.getByLabel('Paint line').selectOption({ label: 'Winsor & Newton Cotman' });
	await expect(section.locator('.main')).toContainText(/wash|full strength/);
	const recipe = await section.locator('.main').innerText();
	await page.getByRole('button', { name: 'Keep' }).click();
	await expect(kept(page)).toContainText(recipe);
	await expect(kept(page)).toContainText('Winsor & Newton Cotman');

	// Another color asks again.
	await tap(page, 640, 150);
	await expect(section.getByRole('button', { name: 'Get paint recipe' })).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await expect(section.getByLabel('Paint line')).toHaveValue('cotman');
});

test('recipes saved on their own before move into Kept', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => {
		localStorage.setItem(
			'color-reader.recipes',
			JSON.stringify([
				{
					id: 'r1',
					hex: '#8c1420',
					mix: '#8a1a22',
					line: 'Winsor & Newton Artisan',
					main: '14 parts Cadmium Red Dark : 1 part Permanent Rose',
					sub: 'by volume',
					match: 'A little off'
				}
			])
		);
	});
	await page.reload();
	await expect(kept(page)).toHaveCount(1);
	await expect(kept(page)).toContainText('Red, dark, strong');
	await expect(kept(page)).toContainText('14 parts Cadmium Red Dark : 1 part Permanent Rose');
	expect(await page.evaluate(() => localStorage.getItem('color-reader.recipes'))).toBeNull();
	await page.reload();
	await expect(kept(page)).toHaveCount(1);
});

test('works offline once it has been opened', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await context.setOffline(true);
	await page.reload();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await expect(page.getByText('#8C1420')).toBeVisible();
});

test('a photo is never sent anywhere', async ({ page, baseURL }) => {
	const sent: string[] = [];
	const home = new URL(baseURL!).origin + '/';
	page.on('request', (r) => {
		const url = r.url();
		if (r.method() !== 'GET' || (!/^(blob:|data:)/.test(url) && !url.startsWith(home))) {
			sent.push(`${r.method()} ${r.url()}`);
		}
	});
	await page.goto('/');
	await page.getByLabel('Photo', { exact: true }).setInputFiles(stillLife);
	await page.getByRole('button', { name: 'Keep' }).click();
	expect(sent).toEqual([]);
});

test('Keep says it worked, and keeps a color once', async ({ page }) => {
	await openExample(page);
	await page.getByRole('button', { name: 'Keep' }).click();
	await expect(page.getByRole('button', { name: 'Kept ✓' })).toBeDisabled();
	await expect(kept(page)).toHaveCount(1);
	// Another color can be kept.
	await tap(page, 640, 150);
	await page.getByRole('button', { name: 'Keep' }).click();
	await expect(kept(page)).toHaveCount(2);
});

test('the circle size shows how big it is', async ({ page }) => {
	await openExample(page);
	await expect(page.locator('.size')).toContainText('4%');
	await page.getByRole('slider', { name: 'Circle size' }).fill('10');
	await expect(page.locator('.size')).toContainText('10%');
});

test('the recipe pair says which half is the photo and which the mix', async ({ page }) => {
	await openExample(page);
	await page.getByRole('button', { name: 'Get paint recipe' }).click();
	await expect(page.locator('.recipe .captions')).toHaveText('PhotoMix');
});

test('text grows with the browser’s text size', async ({ page }) => {
	await openExample(page);
	const sizes = () =>
		page.evaluate(() =>
			['h1', '.code', '.number', '.about', '.size', 'svg text'].map((q) =>
				parseFloat(getComputedStyle(document.querySelector(q)!).fontSize)
			)
		);
	const before = await sizes();
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	const after = await sizes();
	// The scale numbers in the gauges grow a little, within their drawing.
	after.forEach((size, i) => expect(size).toBeGreaterThan(before[i] * (i === 5 ? 1.05 : 1.5)));
});

test('a forced-colors theme keeps the colors and the circle', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	await openExample(page);
	await page.getByRole('button', { name: 'Get paint recipe' }).click();
	await page.getByRole('button', { name: 'Keep' }).click();
	for (const q of ['.color .swatch', '.recipe .halves span', 'li .halves span', '.spot']) {
		await expect(page.locator(q).first()).toHaveCSS('forced-color-adjust', 'none');
	}
	await expect(page.locator('.color .swatch')).toHaveCSS('background-color', 'rgb(140, 20, 32)');
});

for (const colorScheme of ['light', 'dark'] as const) {
	test.describe(colorScheme, () => {
		test.use({ colorScheme });
		test(`every screen passes axe and has 44px targets, ${colorScheme}`, async ({ page }) => {
			const check = async () => {
				const { violations } = await new AxeBuilder({ page })
					.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
					.analyze();
				expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`)).toEqual(
					[]
				);
				for (const button of await page.getByRole('button').all()) {
					expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
				}
			};
			await page.goto('/');
			await check();
			await openExample(page);
			await page.getByRole('button', { name: 'Keep' }).click();
			await page.getByRole('button', { name: 'Get paint recipe' }).click();
			await check();
		});
	});
}
