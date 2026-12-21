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
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		'#77787A  Gray, middle  (No hue · Value 5.0 · Chroma 0.2)\n' +
			'#8C1420  Red, dark, strong  (Hue 29° · Value 3.0 · Chroma 11.0)'
	);

	await page.getByRole('button', { name: 'Remove Red, dark, strong' }).click();
	await expect(kept(page)).toHaveCount(1);
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Clear' }).click();
	await expect(kept(page)).toHaveCount(0);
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

test('a photo is never sent anywhere', async ({ page }) => {
	const sent: string[] = [];
	page.on('request', (r) => {
		if (r.method() !== 'GET' || !/^(blob:|data:|http:\/\/localhost:4191\/)/.test(r.url())) {
			sent.push(`${r.method()} ${r.url()}`);
		}
	});
	await page.goto('/');
	await page.getByLabel('Photo', { exact: true }).setInputFiles(stillLife);
	await page.getByRole('button', { name: 'Keep' }).click();
	expect(sent).toEqual([]);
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
			await check();
		});
	});
}
