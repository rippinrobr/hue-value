import { expect, test, type Page } from '@playwright/test';
import { fakeApi, type Fake } from './fake-api';

async function signUp(page: Page) {
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');
}

/** Another painter's palette, already shared. */
function shared(fake: Fake, n: number, name: string, line = 'artisan') {
	fake.users.set(`ada${n}@example.com`, {
		id: `ada${n}`,
		email: `ada${n}@example.com`,
		password: 'x',
		displayName: 'Ada'
	});
	const item = line === 'artisan' ? 'yellow-ochre' : 'yellow-ochre-227';
	fake.palettes.set(`shared${n}`, {
		id: `shared${n}`,
		owner: `ada${n}`,
		name,
		line,
		kind: 'monochrome',
		isPublic: true,
		tubes: [{ item, role: 'main', name: 'Yellow Ochre', code: 'PY42' }],
		createdAt: '2026-11-01T00:00:00Z',
		updatedAt: '2026-11-01T00:00:00Z'
	});
}

test('share a palette under your name, and it shows in the public palettes', async ({ page }) => {
	const fake = await fakeApi(page);
	await signUp(page);

	await page.goto('/account');
	await page.getByRole('button', { name: 'Add your name' }).click();
	await page.getByLabel('your name').fill('Rob');
	await page.getByRole('button', { name: 'Save name' }).click();
	await expect(page.getByText('Rob', { exact: true })).toBeVisible();
	expect(fake.users.get('painter@example.com')!.displayName).toBe('Rob');

	await page.goto('/palettes/new');
	await page.getByLabel('name').fill('Ochre study');
	await page.getByRole('button', { name: '+ add a tube' }).click();
	await page.getByRole('searchbox').fill('PY42');
	await page
		.getByRole('button', { name: /^Yellow Ochre/ })
		.first()
		.click();
	await page.getByRole('button', { name: /^Add Yellow Ochre/ }).click();
	const share = page.getByRole('switch', { name: /Share publicly/ });
	await expect(share).not.toBeChecked();
	await expect(page.getByText('with your name, Rob')).toBeVisible();
	await share.click();
	await expect(share).toBeChecked();
	await page.getByRole('button', { name: 'Save', exact: true }).click();

	await expect(page.getByRole('link', { name: /Ochre study/ })).toContainText('shared');
	expect([...fake.palettes.values()][0]).toMatchObject({ name: 'Ochre study', isPublic: true });

	// Opening it again keeps it shared.
	await page.getByRole('link', { name: /Ochre study/ }).click();
	await expect(share).toBeChecked();

	await page.goto('/palettes/public');
	const card = page.getByRole('article', { name: 'Ochre study' });
	await expect(card).toContainText('Shared by Rob');
	await expect(card).toContainText('PY42');
});

test('browse and search public palettes signed out, then sign in and copy one', async ({
	page
}) => {
	const fake = await fakeApi(page);
	shared(fake, 1, 'Ochre glaze');
	shared(fake, 2, 'Cobra ochre', 'cobra');
	shared(fake, 3, 'Earth tones');

	await page.goto('/palettes');
	await page.getByRole('link', { name: 'Browse palettes others share' }).click();
	await expect(page.getByRole('heading', { name: 'Public palettes' })).toBeVisible();
	await expect(page.getByRole('article')).toHaveCount(3);
	await expect(page.getByRole('article', { name: 'Ochre glaze' })).toContainText('Shared by Ada');
	// Signed out, palettes can be looked at but not copied.
	await expect(page.getByRole('button', { name: 'Copy to my palettes' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

	await page.getByLabel('search by name').fill('ochre');
	await expect(page.getByRole('article')).toHaveCount(2);
	await expect(page.getByRole('article', { name: 'Cobra ochre' })).toContainText('· Cobra');
	await page.getByLabel('search by name').fill('zorn');
	await expect(page.getByText('no shared palettes match')).toBeVisible();

	await signUp(page);
	await page.goto('/palettes/public');
	const card = page.getByRole('article', { name: 'Ochre glaze' });
	await card.getByRole('button', { name: 'Copy to my palettes' }).click();
	await expect(card.getByRole('status')).toHaveText('Copied');
	// The Copy button is gone, so focus moves to the link to the copy.
	await expect(card.getByRole('link', { name: 'Open your copy' })).toBeFocused();
	const copy = [...fake.palettes.values()].find((p) => p.copiedFrom === 'shared1')!;
	expect(copy).toMatchObject({ name: 'Ochre glaze', isPublic: false, copiedFrom: 'shared1' });

	await card.getByRole('link', { name: 'Open your copy' }).click();
	await expect(page.getByLabel('name')).toHaveValue('Ochre glaze');
	await expect(page.getByRole('switch', { name: /Share publicly/ })).not.toBeChecked();
	await page.goto('/palettes');
	await expect(page.getByRole('link', { name: /Ochre glaze/ })).toBeVisible();
});

test('public palettes come a page at a time', async ({ page }) => {
	const fake = await fakeApi(page);
	for (let n = 1; n <= 25; n++) shared(fake, n, `Palette ${n}`);
	await page.goto('/palettes/public');
	await expect(page.getByRole('article')).toHaveCount(20);
	await page.getByRole('button', { name: 'Show more' }).click();
	await expect(page.getByRole('article')).toHaveCount(25);
	await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
});

test('copying a palette that stopped being shared says so', async ({ page }) => {
	const fake = await fakeApi(page);
	shared(fake, 1, 'Gone soon');
	await signUp(page);
	await page.goto('/palettes/public');
	const card = page.getByRole('article', { name: 'Gone soon' });
	await expect(card).toBeVisible();
	fake.palettes.get('shared1')!.isPublic = false;
	await card.getByRole('button', { name: 'Copy to my palettes' }).click();
	await expect(card.getByRole('alert')).toHaveText('That palette isn’t shared any more.');
});
