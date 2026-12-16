import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';
import { choosePhoto, openExample, recipes, shownRecipes, start, toMixes } from './helpers';

/** Saves the study on screen, under its own name when one is given. */
async function saveStudy(page: Page, name?: string) {
	await page.getByRole('button', { name: 'Save study' }).click();
	const field = page.getByLabel('Study name');
	if (name) await field.fill(name);
	await page.getByRole('button', { name: 'Save', exact: true }).click();
}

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
	// The name starts as the photo's.
	await expect(page.getByLabel('Study name')).toHaveValue('Example still life');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();

	await page.reload();
	await start(page);
	const saved = page.getByRole('region', { name: 'Saved studies' });
	await expect(saved.getByRole('button', { name: /^Example still life/ })).toBeVisible();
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
	await saveStudy(page);
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeVisible();
	// Read once saved: the mixes shown are then the ones saved.
	const before = await shownRecipes(page).allTextContents();

	await page.reload();
	await start(page);
	await page
		.getByRole('region', { name: 'Saved studies' })
		.getByRole('button', { name: /^still-life still-life\.png/ })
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
	await saveStudy(page);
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
	// Signing in goes on to the start, which says so.
	await expect(page.getByRole('status')).toHaveText('Signed in. Welcome back.');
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
	await saveStudy(page, 'Pear and bottle');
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
	expect(sent.title).toBe('Pear and bottle');
	expect(JSON.stringify(sent)).not.toMatch(/data:image|"mask"|"assign"|"thumbnail"/);
	expect(JSON.stringify(sent).length).toBeLessThan(64 << 10);

	// Another device, signed in to the same account, without the photo.
	const other = await browser.newContext();
	const second = await other.newPage();
	await fakeApi(second, fake);
	await signIn(second);
	await start(second);
	const list = second.getByRole('region', { name: 'Saved studies' });
	const row = list.getByRole('button', { name: /^Pear and bottle/ });
	await expect(row).toContainText('On another device');
	await row.click();
	await expect(second.getByRole('heading', { name: 'Your mixes' })).toBeVisible();
	await expect(shownRecipes(second)).toHaveText(mixes);
	await expect(second.getByText('Yellow Ochre, Cadmium Red Light, Ivory Black')).toBeVisible();
	await expect(second.getByText(/still-life\.png · Zorn palette study/)).toBeVisible();

	// Renamed there, the new name reaches the first device, which has the photo.
	await second.getByRole('button', { name: 'Rename', exact: true }).click();
	await second.getByLabel('Study name').fill('Pear, bottle and orange');
	await second.getByRole('button', { name: 'Rename', exact: true }).click();
	await expect(second.getByRole('heading', { name: 'Pear, bottle and orange' })).toBeVisible();
	await page.reload();
	await start(page);
	await expect(
		page.getByRole('region', { name: 'Saved studies' }).getByRole('button', {
			name: /^Pear, bottle and orange still-life\.png/
		})
	).toBeVisible();
	await expect.poll(() => fake.studyPuts.length).toBe(2);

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
	await saveStudy(page);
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
	await saveStudy(page);
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();
	expect(fake.calls.filter((c) => c.includes('/v1/studies'))).toEqual([]);
});

test('a saved study can be renamed from the list, and keeps its name when saved again', async ({
	page
}) => {
	await openExample(page);
	await toMixes(page);
	await saveStudy(page, 'Blue jug');
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();

	await page.reload();
	await start(page);
	const list = page.getByRole('region', { name: 'Saved studies' });
	await list.getByRole('button', { name: 'Rename Blue jug' }).click();
	await expect(list.getByLabel('Study name')).toHaveValue('Blue jug');
	// Escape leaves it as it was.
	await list.getByLabel('Study name').press('Escape');
	await expect(list.getByLabel('Study name')).toBeHidden();
	await list.getByRole('button', { name: 'Rename Blue jug' }).click();
	await list.getByLabel('Study name').fill('   ');
	await list.getByRole('button', { name: 'Rename', exact: true }).click();
	await expect(list.getByRole('alert')).toHaveText('Give the study a name.');
	await list.getByLabel('Study name').fill('Blue jug, morning');
	await list.getByLabel('Study name').press('Enter');
	await expect(list.getByRole('button', { name: /^Blue jug, morning/ })).toBeVisible();

	// Opened and changed, "Save changes" keeps the name without asking again.
	await page.reload();
	await start(page);
	await list.getByRole('button', { name: /^Blue jug, morning/ }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Values' })
		.click();
	await page.getByRole('button', { name: 'Fewer values' }).click();
	await toMixes(page);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeDisabled();
	await page.reload();
	await start(page);
	await expect(list.getByRole('listitem')).toHaveCount(1);
	await expect(list.getByRole('button', { name: /^Blue jug, morning/ })).toBeVisible();
});

test('on a wide window saved studies sit in a column at the right; on a phone, below', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await start(page);
	const saved = page.getByRole('region', { name: 'Saved studies' });
	// Shown before there are any, saying how to save one.
	await expect(saved).toContainText('Studies you save show here.');
	await openExample(page);
	await toMixes(page);
	await saveStudy(page);
	await expect(page.getByRole('button', { name: 'Saved on this device' })).toBeVisible();
	await start(page);
	const choose = page.getByRole('button', { name: 'Choose a photo' });
	const left = (await choose.boundingBox())!;
	const right = (await saved.boundingBox())!;
	expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
	expect(right.y).toBe(0);
	expect(right.height).toBe(800);
	await expect(saved).not.toContainText('Studies you save show here.');

	await page.setViewportSize({ width: 390, height: 844 });
	const below = (await saved.boundingBox())!;
	const button = (await choose.boundingBox())!;
	expect(below.y).toBeGreaterThan(button.y + button.height);
});

test('on a phone there is no empty saved studies list', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await start(page);
	await expect(page.getByRole('region', { name: 'Saved studies' })).toBeHidden();
});
