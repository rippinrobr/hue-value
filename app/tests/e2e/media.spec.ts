// A study in each medium, from the start screen to its sheet, holding its recipes to the golden
// cases for that medium.
import { expect, test } from '@playwright/test';
import { choosePhoto, recipes, shownRecipes, toMixes } from './helpers';

test.beforeEach(async ({ page }) => {
	page.on('pageerror', (error) => {
		throw error;
	});
});

/** Each painting medium, the line a study in it starts on (the maker of the default, Artisan,
 * where it has one), and its golden case for the primary palette on the still life. */
const PAINTED = [
	{
		medium: 'Water-mixable oil',
		line: 'Winsor & Newton Artisan, plus white',
		golden: ['cases', 'primary-artisan'],
		extra: 'Water-mixable linseed oil or medium'
	},
	{
		medium: 'Oil',
		line: "Winsor & Newton Artists' Oil, plus white",
		golden: ['media', 'oil-primary-wn-oil'],
		extra: 'Linseed oil or painting medium'
	},
	{
		medium: 'Acrylic',
		line: 'Winsor & Newton Professional Acrylic, plus white',
		golden: ['media', 'acrylic-primary'],
		extra: 'Acrylic retarder or slow-drying medium'
	},
	{
		medium: 'Gouache',
		line: 'Winsor & Newton Designers Gouache, plus white',
		golden: ['media', 'gouache-primary'],
		extra: 'Water, and a spray bottle'
	},
	{
		medium: 'Watercolor',
		line: 'Winsor & Newton Professional Watercolour, with the paper for white',
		golden: ['media', 'watercolor-primary'],
		extra: 'Two jars of water'
	}
] as const;

for (const m of PAINTED) {
	const name = m.medium.toLowerCase();
	const article = /^[aeiou]/.test(name) ? 'an' : 'a';
	test(`${article} ${name} study, from the start to its painting sheet`, async ({ page }) => {
		await page.goto('/');
		await page
			.getByRole('group', { name: 'Working in' })
			.getByRole('button', { name: m.medium, exact: true })
			.click();
		await choosePhoto(page, false);
		await expect(page.getByText(m.line)).toBeVisible();
		await page.getByRole('button', { name: /^Primary colors/ }).click();
		await page.getByRole('button', { name: 'Continue' }).click();
		await toMixes(page);
		const [set, name] = m.golden;
		await expect(shownRecipes(page)).toHaveText(recipes('still-life', name, set));

		await page.getByRole('button', { name: 'Paints to set out' }).click();
		await expect(page.getByText(m.extra)).toBeVisible();
		await page.getByRole('button', { name: 'Close', exact: true }).click();

		await page.getByRole('button', { name: 'Save painting sheet' }).click();
		await page.getByRole('heading', { name: /^Painting sheet/ }).waitFor();
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Save image' }).click();
		expect((await download).suggestedFilename()).toMatch(/^painting-sheet-primary-.*\.png$/);
	});
}

for (const medium of ['Charcoal', 'Graphite'] as const) {
	test(`a ${medium.toLowerCase()} study, from the start to its drawing sheet`, async ({ page }) => {
		await page.goto('/');
		await page
			.getByRole('group', { name: 'Working in' })
			.getByRole('button', { name: medium, exact: true })
			.click();
		await choosePhoto(page, false);
		await page.getByRole('heading', { name: 'Value study' }).waitFor();
		const tools = page.getByRole('region', { name: 'draw each tone with' }).getByRole('button');
		const expected = recipes('still-life', medium.toLowerCase(), 'media');
		await expect(tools).toHaveCount(expected.length);
		// Each row shows the tool, then its pressure on a line of its own.
		for (const [i, text] of expected.entries()) {
			for (const part of text.split(', ')) {
				await expect(tools.nth(i)).toContainText(new RegExp(part, 'i'));
			}
		}

		await page.getByRole('button', { name: 'Save painting sheet' }).click();
		await page.getByRole('heading', { name: 'Drawing sheet' }).waitFor();
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Save image' }).click();
		expect((await download).suggestedFilename()).toMatch(
			new RegExp(`^drawing-sheet-${medium.toLowerCase()}-.*\\.png$`)
		);
	});
}
