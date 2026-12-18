import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';

async function signUp(page: Page) {
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');
}

/** Adds a tube from the picker by searching for it. */
async function addTube(page: Page, search: string, name: string) {
	await page.getByRole('button', { name: '+ add a tube' }).click();
	// The picker opens on top of the editor, where it can be seen. Both are fixed full-screen
	// layers, so the one later in the page is drawn on top.
	await expect(page.getByRole('dialog', { name: 'Choose a paint' })).toBeVisible();
	expect(
		await page.evaluate(() => {
			const [picker, editor] = [...document.querySelectorAll('[role="dialog"]')].reduce(
				(found, d) =>
					d.getAttribute('aria-label') === 'Choose a paint' ? [d, found[1]] : [found[0], d],
				[null, null] as (Element | null)[]
			);
			return !!(
				picker &&
				editor &&
				editor.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING
			);
		})
	).toBe(true);
	await page.getByRole('searchbox').fill(search);
	await page
		.getByRole('button', { name: new RegExp(`^${name}`) })
		.first()
		.click();
	await page.getByRole('button', { name: /^Add / }).click();
	await expect(page.getByRole('heading', { name: 'Choose a paint' })).toBeHidden();
}

test('make a one-color palette with a partner, then find it in My palettes', async ({ page }) => {
	const fake = await fakeApi(page);
	await signUp(page);
	await page.goto('/palettes');
	await expect(page.getByText('no palettes yet')).toBeVisible();
	await page.getByRole('link', { name: 'New palette' }).click();

	const save = page.getByRole('button', { name: /save/i });
	await expect(save).toHaveText('To save, give it a name');
	await expect(save).toBeDisabled();
	await page.getByLabel('name').fill('Blue study');
	await expect(save).toHaveText('To save, add its main tube');

	await addTube(page, 'PB29', 'French Ultramarine');
	await addTube(page, 'PB15', 'Phthalo Blue');
	// The first tube is the main one; the next one darkens, until it's made the partner.
	const second = page.getByRole('group', { name: /Role of Phthalo Blue/ });
	await expect(second.getByRole('button', { name: 'darkener' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await second.getByRole('button', { name: 'partner' }).click();
	await expect(page.getByText('PB29', { exact: true })).toBeVisible();
	await save.click();

	await expect(page.getByRole('heading', { name: 'My palettes' })).toBeVisible();
	const card = page.getByRole('link', { name: /Blue study/ });
	await expect(card).toContainText('One color · W&N Artisan');
	await expect(card).toContainText('PB29');
	const saved = [...fake.palettes.values()][0];
	expect(saved).toMatchObject({ name: 'Blue study', line: 'artisan', kind: 'monochrome' });
	expect((saved.tubes as { role: string }[]).map((t) => t.role)).toEqual(['main', 'partner']);
});

test('edit a palette: limited, another brand, then delete it', async ({ page }) => {
	const fake = await fakeApi(page);
	await signUp(page);
	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Earthy');
	await page.getByRole('button', { name: 'Limited' }).click();
	await expect(page.getByRole('button', { name: /save/i })).toHaveText('To save, add 2 to 6 tubes');
	await addTube(page, 'PY42', 'Yellow Ochre');
	await addTube(page, 'PR101', 'Burnt Sienna');
	await addTube(page, 'PBk9', 'Ivory Black');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await page.getByRole('link', { name: /Earthy/ }).click();

	// Another brand keeps each tube's match there and says which had none.
	await expect(page.getByLabel('name')).toHaveValue('Earthy');
	await page.getByRole('button', { name: 'Cobra' }).click();
	await expect(page.getByText(/Yellow Ochre 227/)).toBeVisible();
	await page.getByLabel('name').fill('Earthy Cobra');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Earthy Cobra/ })).toContainText('Cobra');
	expect([...fake.palettes.values()][0]).toMatchObject({ name: 'Earthy Cobra', line: 'cobra' });

	// Delete, after saying yes.
	await page.getByRole('link', { name: /Earthy Cobra/ }).click();
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByText('no palettes yet')).toBeVisible();
	expect(fake.palettes.size).toBe(0);
});

test('My palettes is reached from the account and from the palette step', async ({ page }) => {
	await fakeApi(page);
	await signUp(page);
	await page.getByRole('link', { name: 'your account' }).click();
	await page.getByRole('link', { name: /^My palettes/ }).click();
	await expect(page.getByRole('heading', { name: 'My palettes' })).toBeVisible();
	await page.goto('/');
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await page.getByRole('link', { name: 'All your palettes' }).click();
	await expect(page.getByRole('heading', { name: 'My palettes' })).toBeVisible();
});

test('Close leaves the editor and My palettes, back to where they were opened from', async ({
	page
}) => {
	await fakeApi(page);
	await signUp(page);
	await page.getByRole('link', { name: 'your account' }).click();
	await page.getByRole('link', { name: /^My palettes/ }).click();
	const mine = page.getByRole('heading', { name: 'My palettes' });
	await expect(mine).toBeVisible();

	// Closing a new palette goes back to My palettes, and closing that to the account.
	await page.getByRole('link', { name: 'New palette' }).click();
	await expect(page.getByRole('heading', { name: 'New palette' })).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(mine).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('link', { name: /^My palettes/ })).toBeVisible();

	// After a save, one Close is enough too.
	await page.getByRole('link', { name: /^My palettes/ }).click();
	await page.getByRole('link', { name: 'New palette' }).click();
	await page.getByLabel('name').fill('Blue study');
	await addTube(page, 'PB29', 'French Ultramarine');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Blue study/ })).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('link', { name: /^My palettes/ })).toBeVisible();

	// From a study's Palette step, the two Closes go back to the study.
	await paletteStep(page);
	await page.getByRole('link', { name: 'All your palettes' }).click();
	await page.getByRole('link', { name: 'New palette' }).click();
	await page.getByRole('button', { name: 'Close' }).click();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('heading', { name: 'Pick a palette' })).toBeVisible();

	// Opened straight from its address, Close goes to My palettes, then the start screen.
	await page.goto('/palettes/new');
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(mine).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('heading', { name: 'What are we creating today?' })).toBeVisible();
});

/** Opens the example photo and goes to the Palette step. */
async function paletteStep(page: Page) {
	await page.goto('/');
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
}

test('paint a study from a saved limited palette, and it is still chosen after a reload', async ({
	page
}) => {
	await fakeApi(page);
	await signUp(page);
	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Earthy four');
	await page.getByRole('button', { name: 'Limited' }).click();
	await addTube(page, 'PY42', 'Yellow Ochre');
	await addTube(page, 'PR101', 'Burnt Sienna');
	await addTube(page, 'PB29', 'French Ultramarine');
	await addTube(page, 'PBk9', 'Ivory Black');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Earthy four/ })).toBeVisible();

	await paletteStep(page);
	const mine = page.getByRole('button', { name: /^Earthy four/ });
	await mine.click();
	await expect(mine).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByRole('button', { name: /^One color/ })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
	await expect(
		page.getByText('Uses Yellow Ochre, Burnt Sienna, French Ultramarine, Ivory Black and')
	).toBeVisible();

	await page.getByRole('button', { name: 'Continue' }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'mix' })
		.click();
	await expect(
		page.getByText(/^Yellow Ochre, Burnt Sienna, French Ultramarine, Ivory Black and/)
	).toBeVisible();

	// Remembered on this device, like a built-in palette.
	await page.reload();
	await paletteStep(page);
	await expect(page.getByRole('button', { name: /^Earthy four/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	// A built-in palette takes over again.
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await expect(page.getByRole('button', { name: /^Earthy four/ })).toHaveAttribute(
		'aria-pressed',
		'false'
	);
});

test('a new acrylic study puts aside a saved palette from a water-mixable line', async ({
	page
}) => {
	await fakeApi(page);
	await signUp(page);
	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Earthy pair');
	await page.getByRole('button', { name: 'Limited' }).click();
	await addTube(page, 'PY42', 'Yellow Ochre');
	await addTube(page, 'PB29', 'French Ultramarine');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Earthy pair/ })).toBeVisible();
	await paletteStep(page);
	await page.getByRole('button', { name: /^Earthy pair/ }).click();
	await expect(page.getByRole('button', { name: /^Earthy pair/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// The next study is acrylic: it starts on an acrylic line, with a built-in palette.
	await page.goto('/');
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Acrylic' })
		.click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await expect(page.getByText('Winsor & Newton Professional Acrylic, plus white')).toBeVisible();
	// It isn't offered either: it's for water-mixable oil.
	await expect(page.getByRole('button', { name: /^Earthy pair/ })).toHaveCount(0);
	await expect(page.getByText('None in acrylic yet.', { exact: false })).toBeVisible();

	// The picker browses the acrylic lines.
	await page.getByRole('button', { name: /Change$/ }).click();
	const lines = page.getByRole('group', { name: 'Brand to browse' });
	await expect(lines.getByRole('button')).toHaveText([
		'W&N Professional Acrylic',
		'Rembrandt Acrylic',
		'W&N Galeria',
		'Van Gogh Acrylic'
	]);
	await expect(lines.getByRole('button', { name: 'W&N Professional Acrylic' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByText('French Ultramarine')).toHaveCount(0);
});

test('a saved one-color palette deepens the darks with its own darkener', async ({ page }) => {
	await fakeApi(page);
	await signUp(page);
	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Ochre and black');
	await addTube(page, 'PY42', 'Yellow Ochre');
	await addTube(page, 'PBk9', 'Ivory Black');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Ochre and black/ })).toBeVisible();

	await paletteStep(page);
	await page.getByRole('button', { name: /^Ochre and black/ }).click();
	await expect(page.getByRole('button', { name: 'Its darkener' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByText('darks deepened with Ivory Black')).toBeVisible();
	await page.getByRole('button', { name: 'Its partner' }).click();
	await expect(page.getByText('this palette has no partner')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit' })).toHaveAttribute(
		'href',
		/\/palettes\/[^/]+$/
	);
});

test('palettes made and changed offline are kept on the device and sent when back online', async ({
	page,
	context
}) => {
	const fake = await fakeApi(page);
	await signUp(page);
	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Online one');
	await addTube(page, 'PB29', 'French Ultramarine');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Online one/ })).toBeVisible();
	expect(fake.palettes.size).toBe(1);

	// Offline: the list still opens after a reload, from the copy on the device.
	fake.offline = true;
	await context.setOffline(true);
	await page.reload();
	await expect(page.getByRole('link', { name: /Online one/ })).toBeVisible();

	// A new palette, an edit and a delete, all kept on the device.
	await page.getByRole('link', { name: 'New palette' }).click();
	await page.getByLabel('name').fill('Made offline');
	await page.getByRole('button', { name: 'Limited' }).click();
	await addTube(page, 'PY42', 'Yellow Ochre');
	await addTube(page, 'PBk9', 'Ivory Black');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	const made = page.getByRole('link', { name: /Made offline/ });
	await expect(made).toContainText('not sent yet');
	await expect(page.getByRole('status')).toContainText(
		'One change is saved here and goes to your account'
	);

	await made.click();
	await page.getByLabel('name').fill('Made offline, renamed');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await page.getByRole('link', { name: /Online one/ }).click();
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('link', { name: /Online one/ })).toBeHidden();
	// Two or three: an edit made while an earlier send is still trying goes on its own.
	await expect(page.getByRole('status')).toContainText(/[23] changes are saved here and go/);
	// Nothing reached the account, and a reload keeps the changes.
	expect([...fake.palettes.values()].map((p) => p.name)).toEqual(['Online one']);
	await page.reload();
	await expect(page.getByRole('link', { name: /Made offline, renamed/ })).toContainText(
		'not sent yet'
	);
	await expect(page.getByRole('link', { name: /Online one/ })).toBeHidden();

	// Back online: the changes go, in order, and the list matches the account.
	fake.offline = false;
	await context.setOffline(false);
	await expect(page.getByRole('status')).toBeHidden();
	await expect(page.getByRole('link', { name: /Made offline, renamed/ })).not.toContainText(
		'not sent yet'
	);
	await expect
		.poll(() => [...fake.palettes.values()].map((p) => p.name))
		.toEqual(['Made offline, renamed']);
	// One new palette was made offline, so the account made exactly one more.
	expect(fake.calls.filter((c) => c === 'POST /v1/palettes')).toHaveLength(2);
});

test('signing out warns about unsent palette changes and takes the palettes off the device', async ({
	page,
	context
}) => {
	const fake = await fakeApi(page);
	await signUp(page);
	// Both screens load before going offline.
	await page.goto('/palettes');
	await page.getByRole('link', { name: 'New palette' }).click();
	await page.getByLabel('name').fill('Unsent');
	fake.offline = true;
	await context.setOffline(true);
	await addTube(page, 'PB29', 'French Ultramarine');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('link', { name: /Unsent/ })).toContainText('not sent yet');

	// The page loads again, but the API still can't be reached.
	await context.setOffline(false);
	await page.goto('/account');
	let warning = '';
	page.once('dialog', (dialog) => {
		warning = dialog.message();
		dialog.dismiss();
	});
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect.poll(() => warning).toContain('1 palette change hasn’t been sent yet');
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();

	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
	const left = await page.evaluate(
		() =>
			new Promise<number>((resolve) => {
				const open = indexedDB.open('huevalue');
				open.onsuccess = () => {
					const count = open.result.transaction('kv').objectStore('kv').count();
					count.onsuccess = () => resolve(count.result);
				};
			})
	);
	expect(left).toBe(0);
});

test('palettes keep to their medium: the editor, My palettes and the palette step', async ({
	page
}) => {
	const fake = await fakeApi(page);
	await signUp(page);

	// A watercolor palette: the medium first, then a line of that medium.
	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Wet earths');
	await page
		.getByRole('group', { name: 'Medium' })
		.getByRole('button', { name: 'Watercolor' })
		.click();
	const lines = page.getByRole('group', { name: 'Line' }).getByRole('button');
	await expect(lines).toHaveText([
		'W&N Professional Watercolour',
		'W&N Cotman',
		'Rembrandt Watercolour',
		'Van Gogh Watercolour'
	]);
	await expect(lines.first()).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Limited' }).click();
	await addTube(page, 'PY43', 'Yellow Ochre');
	await addTube(page, 'PR101', 'Burnt Sienna');
	await page.getByRole('button', { name: 'Save', exact: true }).click();

	// And one for water-mixable oil, the medium the next study is in.
	await page.getByRole('link', { name: 'New palette' }).click();
	await expect(
		page.getByRole('group', { name: 'Line' }).getByRole('button', { name: 'W&N Artisan' })
	).toHaveAttribute('aria-pressed', 'true');
	await page.getByLabel('name').fill('Oily earths');
	await page.getByRole('button', { name: 'Limited' }).click();
	await addTube(page, 'PY42', 'Yellow Ochre');
	await addTube(page, 'PR101', 'Burnt Sienna');
	await page.getByRole('button', { name: 'Save', exact: true }).click();

	// My palettes groups them by medium, the next study's first.
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		'Water-mixable oil',
		'Watercolor'
	]);
	await expect(page.getByRole('region', { name: 'Watercolor' })).toContainText('Wet earths');
	expect([...fake.palettes.values()].map((p) => p.line).sort()).toEqual([
		'artisan',
		'wn-watercolor'
	]);

	// The palette step offers only the study's medium.
	await paletteStep(page);
	await expect(page.getByText('Winsor & Newton Artisan, plus white')).toBeVisible();
	await expect(page.getByRole('button', { name: /^Oily earths/ })).toBeVisible();
	await expect(page.getByRole('button', { name: /^Wet earths/ })).toHaveCount(0);

	// A watercolor study: the paper is its white, and its palette is the one offered.
	await page.goto('/');
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Watercolor' })
		.click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await expect(
		page.getByText('Winsor & Newton Professional Watercolour, with the paper for white')
	).toBeVisible();
	await expect(page.getByRole('button', { name: /^Oily earths/ })).toHaveCount(0);
	await page.getByRole('button', { name: /^Wet earths/ }).click();
	await expect(page.getByRole('button', { name: /^Wet earths/ })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(
		page.getByText('Uses Yellow Ochre and Burnt Sienna, thinned with water.')
	).toBeVisible();

	// My palettes now puts watercolor first.
	await page.getByRole('link', { name: 'All your palettes' }).click();
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		'Watercolor',
		'Water-mixable oil'
	]);
});
