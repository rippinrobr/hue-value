import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';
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

async function signUp(page: Page) {
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');
}

async function signIn(page: Page) {
	await page.goto('/account');
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('password').fill('correct horse');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

test('signed in, a saved study goes to the account without its photo, and opens to its mixes on another device', async ({
	page,
	browser
}) => {
	const fake = await fakeApi(page);
	await signUp(page);
	await choosePhoto(page);
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await page.getByRole('button', { name: 'Save study' }).click();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	// Read once saved: the mixes shown are then the ones saved.
	const mixes = await shownRecipes(page).allTextContents();
	expect(mixes).toHaveLength((fake.studyPuts[0].mixes as unknown[]).length);

	// The record only: the photo's name, settings and mixes; never the photo or the value map.
	expect(fake.studyPuts).toHaveLength(1);
	const sent = fake.studyPuts[0];
	expect(Object.keys(sent).sort()).toEqual(
		['line', 'medium', 'mixes', 'name', 'savedAt', 'settings', 'title'].sort()
	);
	expect(sent.name).toBe('still-life.png');
	expect(JSON.stringify(sent)).not.toMatch(/data:image|"mask"|"assign"|"thumbnail"/);
	expect(JSON.stringify(sent).length).toBeLessThan(64 << 10);

	// Another device, signed in to the same account, without the photo.
	const other = await browser.newContext();
	const second = await other.newPage();
	await fakeApi(second, fake);
	await signIn(second);
	await start(second);
	const list = second.getByRole('region', { name: 'Saved studies' });
	const row = list.getByRole('button', { name: /^still-life\.png/ });
	await expect(row).toContainText('Photo on another device');
	await row.click();
	await expect(second.getByRole('heading', { name: 'Your mixes' })).toBeVisible();
	await expect(shownRecipes(second)).toHaveText(mixes);
	await expect(second.getByText('Yellow Ochre, Cadmium Red Light, Ivory Black')).toBeVisible();

	// Deleted there, it goes from the account, and from the first device when it next syncs.
	second.once('dialog', (d) => d.accept());
	await second.getByRole('button', { name: 'Delete study' }).click();
	await expect(list).toBeHidden();
	await expect.poll(() => fake.studies.size).toBe(0);
	await other.close();

	await page.reload();
	await start(page);
	await expect(page.getByRole('region', { name: 'Saved studies' })).toBeHidden();
});

test('a study saved offline goes to the account once the connection is back', async ({ page }) => {
	const fake = await fakeApi(page);
	await signUp(page);
	await openExample(page);
	await toMixes(page);
	fake.offline = true;
	await page.getByRole('button', { name: 'Save study' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();
	expect(fake.studies.size).toBe(0);

	fake.offline = false;
	await page.evaluate(() => window.dispatchEvent(new Event('online')));
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	await expect.poll(() => fake.studies.size).toBe(1);

	// A change saved again replaces the account's copy rather than adding one.
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Values' })
		.click();
	await page.getByRole('button', { name: 'Fewer values' }).click();
	await toMixes(page);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeDisabled();
	expect(fake.studies.size).toBe(1);
	expect([...fake.studies.values()][0].mixes).toHaveLength(4);
});

test('signed out, saving a study sends nothing', async ({ page }) => {
	const fake = await fakeApi(page);
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Save study' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();
	expect(fake.calls.filter((c) => c.includes('/v1/studies'))).toEqual([]);
});
