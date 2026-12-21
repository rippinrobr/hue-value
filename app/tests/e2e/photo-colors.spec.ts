import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';
import { choosePhoto, start, toMixes } from './helpers';

test.beforeEach(async ({ page }) => {
	page.on('pageerror', (error) => {
		throw error;
	});
});

const panel = (page: Page) => page.getByRole('dialog', { name: 'Colors from the photo' });
const colors = (page: Page) =>
	panel(page).getByRole('region', { name: 'Colors to mix' }).getByRole('listitem');
const tubes = (page: Page) =>
	panel(page).getByRole('region', { name: 'The palette' }).getByRole('listitem');
const use = (page: Page) => panel(page).getByRole('button', { name: 'Use this palette' });

/** Taps the still life at a fraction of its width and height, and adds that color. */
async function add(page: Page, x: number, y: number) {
	const canvas = panel(page).locator('canvas');
	await canvas.scrollIntoViewIfNeeded();
	const box = (await canvas.boundingBox())!;
	await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
	await panel(page).getByRole('button', { name: 'Add color' }).click();
}

const open = (page: Page) => page.getByRole('button', { name: 'Build one from the photo' }).click();

// The pear, the orange and the vase's shadow side.
const PEAR = [0.35, 0.72] as const;
const ORANGE = [0.75, 0.82] as const;
const VASE = [0.75, 0.6] as const;

test('colors tapped in the photo become a palette the study is painted with', async ({ page }) => {
	await choosePhoto(page);
	await open(page);
	await expect(panel(page).getByText('which color it is')).toBeVisible();
	await expect(panel(page).getByRole('button', { name: 'Add 2 to 6 colors' })).toBeDisabled();

	await add(page, ...PEAR);
	await expect(tubes(page)).toHaveCount(0);
	await add(page, ...ORANGE);
	await add(page, ...VASE);
	await expect(colors(page)).toHaveCount(3);
	await expect(colors(page).first()).toContainText(/yellow/i);
	await expect(colors(page).last()).toContainText(/blue/i);
	await expect(use(page)).toBeEnabled();
	for (const color of await colors(page).all()) {
		await expect(color).toContainText(/Close match|A little off/);
	}
	const count = await tubes(page).count();
	expect(count).toBeGreaterThanOrEqual(2);
	const names = await tubes(page).locator('.words > span:first-child').allInnerTexts();

	// Signed out, it's used without being saved anywhere.
	await expect(panel(page).getByText('Save to My palettes')).toHaveCount(0);
	await use(page).click();
	await expect(panel(page)).toHaveCount(0);
	const row = page.getByRole('button', { name: /^From the photo/ });
	await expect(row).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByText(/^Uses /)).toContainText(names[0]);
	await expect(page.getByRole('link', { name: 'Edit' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await expect(page.locator('.recipe').filter({ hasText: names[0] })).not.toHaveCount(0);

	// The colors are still there for another go, and a built-in palette takes over again.
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await open(page);
	await expect(colors(page)).toHaveCount(3);
	await panel(page).getByRole('button', { name: 'Close' }).click();
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await expect(row).toHaveCount(0);
});

test('another line finds its own tubes, and removing colors asks for more', async ({ page }) => {
	await choosePhoto(page);
	await open(page);
	await add(page, ...PEAR);
	await add(page, ...VASE);
	await expect(use(page)).toBeEnabled();
	await panel(page).getByRole('button', { name: 'Cobra' }).click();
	// Every Cobra tube has its number after its name.
	await expect(tubes(page).first().locator('.words > span:first-child')).toHaveText(/ \d{3}$/);
	await use(page).click();
	await expect(page.getByText('Cobra, plus white')).toBeVisible();

	await open(page);
	await panel(page)
		.getByRole('button', { name: /^Remove/ })
		.first()
		.click();
	await expect(colors(page)).toHaveCount(1);
	await expect(panel(page).getByRole('button', { name: 'Add 2 to 6 colors' })).toBeDisabled();
	for (let i = 0; i < 5; i++) await add(page, 0.1 + i * 0.15, 0.1);
	await expect(panel(page).getByRole('button', { name: 'That’s all 6' })).toBeDisabled();
});

test('another photo starts with no colors', async ({ page }) => {
	await choosePhoto(page);
	await open(page);
	await add(page, ...PEAR);
	await panel(page).getByRole('button', { name: 'Close' }).click();
	await page.getByRole('button', { name: 'New photo' }).click();
	await choosePhoto(page, false);
	await open(page);
	await expect(colors(page)).toHaveCount(0);
});

test('signed in, the palette is saved to My palettes under its name', async ({ page }) => {
	const fake = await fakeApi(page);
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');

	await choosePhoto(page);
	await open(page);
	await add(page, ...PEAR);
	await add(page, ...VASE);
	await panel(page).getByLabel('Name').fill('Pear and vase');
	await use(page).click();
	await expect(page.getByRole('button', { name: /^Pear and vase/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
	expect([...fake.palettes.values()][0]).toMatchObject({
		name: 'Pear and vase',
		line: 'artisan',
		kind: 'limited',
		isPublic: false
	});

	// Or used for this study only.
	await open(page);
	await panel(page).getByRole('switch', { name: 'Save to My palettes' }).click();
	await use(page).click();
	await expect(page.getByRole('button', { name: /^From the photo/ })).toBeVisible();
	expect(fake.palettes.size).toBe(1);
});

test('charcoal has no palette to build', async ({ page }) => {
	await start(page);
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Charcoal' })
		.click();
	await choosePhoto(page, false);
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await expect(page.getByRole('button', { name: 'Build one from the photo' })).toHaveCount(0);
});
