import { expect, test } from '@playwright/test';
import { choosePhoto, openExample, recipes, shownRecipes, start, toMixes } from './helpers';

test('a study saved on the device opens again as it was, after a reload', async ({ page }) => {
	// Counts the analyses asked of the worker: opening a saved study needs none.
	await page.addInitScript(() => {
		const send = Worker.prototype.postMessage;
		(window as unknown as { analyses: number }).analyses = 0;
		Worker.prototype.postMessage = function (
			this: Worker,
			message: { type?: string },
			...rest: unknown[]
		) {
			if (message?.type === 'analyze') (window as unknown as { analyses: number }).analyses++;
			return (send as (...args: unknown[]) => void).apply(this, [message, ...rest]);
		} as Worker['postMessage'];
	});
	await openExample(page);
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-default'));
	await page.getByRole('button', { name: 'Save study' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();

	await page.reload();
	await start(page);
	const saved = page.getByRole('region', { name: 'Saved studies' });
	await expect(saved.getByRole('button', { name: /^Example still life/ })).toContainText(
		'French Ultramarine value study'
	);
	await saved.getByRole('button', { name: /^Example still life/ }).click();
	await expect(page.getByRole('heading', { name: 'Your mixes' })).toBeVisible();
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-default'));
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();
	await page.waitForTimeout(500);
	expect(await page.evaluate(() => (window as unknown as { analyses: number }).analyses)).toBe(0);
});

test('a saved photo study keeps its photo; a change after opening is mixed and saved', async ({
	page
}) => {
	await choosePhoto(page);
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	const before = await shownRecipes(page).allTextContents();
	await page.getByRole('button', { name: 'Save study' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeVisible();

	await page.reload();
	await start(page);
	await page
		.getByRole('region', { name: 'Saved studies' })
		.getByRole('button', { name: /^still-life\.png/ })
		.click();
	await expect(shownRecipes(page)).toHaveText(before);

	// The photo is back in the worker, so a change is mixed again, and can be saved over.
	await page.getByRole('button', { name: 'Back to Values' }).first().click();
	await page.getByRole('button', { name: 'Fewer colors' }).click();
	await toMixes(page);
	await expect(shownRecipes(page)).not.toHaveText(before);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeVisible();
	await page.reload();
	await start(page);
	await expect(
		page.getByRole('region', { name: 'Saved studies' }).getByRole('listitem')
	).toHaveCount(1);
});

test('a saved study can be deleted from the device', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Save study' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeVisible();
	await page.getByRole('button', { name: 'New study' }).click();
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Delete Example still life' }).click();
	await expect(page.getByRole('region', { name: 'Saved studies' })).toHaveCount(0);
	await page.reload();
	await start(page);
	await expect(page.getByRole('region', { name: 'Saved studies' })).toHaveCount(0);
});
