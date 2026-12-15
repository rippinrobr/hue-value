import { expect, test, type Page } from '@playwright/test';
import { API, fakeApi } from './fake-api';

test('create an account, stay signed in after a reload, then sign out', async ({ page }) => {
	const fake = await fakeApi(page);
	await page.goto('/');
	await page.getByRole('link', { name: 'sign in' }).click();
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel(/your name/i).fill('Rob');
	await page.getByLabel('email').fill('rob@example.com');
	await page.getByLabel('password').fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();

	// On to the start, which says it worked and names the account.
	await expect(page.getByRole('heading', { name: 'What are we creating today?' })).toBeVisible();
	await expect(page.getByRole('status')).toHaveText('Account created. Welcome, Rob.');
	await expect(page.getByRole('link', { name: 'Rob' })).toBeVisible();
	await page.getByRole('link', { name: 'Rob' }).click();
	await expect(page.getByText('rob@example.com')).toBeVisible();

	// The refresh token is kept on the device; the password and access token are not.
	const saved = await page.evaluate(() => localStorage.getItem('huevalue.session') ?? '');
	expect(saved).toContain('refresh-1');
	expect(saved).not.toContain('correct horse');
	expect(saved).not.toContain('access-1');

	// After a reload the access token is gone, so opening the account refreshes quietly.
	const before = fake.calls.length;
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();
	await expect
		.poll(() => fake.calls.slice(before))
		.toEqual(expect.arrayContaining(['POST /v1/auth/refresh', 'GET /v1/me']));

	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	await expect.poll(() => fake.calls).toContain('POST /v1/auth/logout');
	expect(await page.evaluate(() => localStorage.getItem('huevalue.session'))).toBeNull();
});

test('a wrong password, and no connection, say so', async ({ page }) => {
	const fake = await fakeApi(page);
	fake.users.set('a@example.com', {
		id: 'u1',
		email: 'a@example.com',
		password: 'right horse',
		displayName: ''
	});
	await page.goto('/account');
	await page.getByLabel('email').fill('a@example.com');
	await page.getByLabel('password').fill('wrong horse');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		"That email address and password don't match an account."
	);

	await page.unroute(`${API}/**`);
	await page.route(`${API}/**`, (route) => route.abort());
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('alert')).toContainText("Can't reach Hue & Value");
});

test('a sign-in that ended elsewhere signs this device out', async ({ page }) => {
	const fake = await fakeApi(page);
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('b@example.com');
	await page.getByLabel('password').fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');

	// A password reset on another device ends every session.
	fake.refresh.clear();
	fake.access.clear();
	await page.goto('/account');
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('huevalue.session'))).toBeNull();
});

test('forgot password emails a link, and the link sets a new password', async ({ page }) => {
	const fake = await fakeApi(page);
	fake.users.set('c@example.com', {
		id: 'u1',
		email: 'c@example.com',
		password: 'old horse',
		displayName: ''
	});
	await page.goto('/account');
	await page.getByRole('button', { name: 'Forgot your password?' }).click();
	await page.getByLabel('email').fill('c@example.com');
	await page.getByRole('button', { name: 'Email me a link' }).click();
	await expect(
		page.locator('p', { hasText: 'a link to choose a new password is on its way' })
	).toBeVisible();

	fake.resetTokens.set('TOKEN123', 'c@example.com');
	await page.goto('/reset-password#token=TOKEN123');
	// The token leaves the address bar once it's read.
	await expect.poll(() => page.url()).not.toContain('TOKEN123');
	await page.getByLabel('new password', { exact: true }).fill('new horse');
	await page.getByRole('button', { name: 'Save my new password' }).click();
	await expect(page.getByText(/Your password is changed/)).toBeVisible();
	expect(fake.users.get('c@example.com')!.password).toBe('new horse');

	// The same link a second time is refused. (A link from an email always opens afresh.)
	await page.goto('/');
	await page.goto('/reset-password#token=TOKEN123');
	await page.getByLabel('new password', { exact: true }).fill('newer horse');
	await page.getByRole('button', { name: 'Save my new password' }).click();
	await expect(page.getByRole('alert')).toContainText('expired or was already used');

	// Opened without a token, it says where to get one.
	await page.goto('/reset-password');
	await expect(page.getByText(/needs the link from your password reset email/)).toBeVisible();
});

test('a study has its own way to sign in, and Close goes back to it', async ({ page }) => {
	await fakeApi(page);
	await page.goto('/');
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	await page.getByRole('button', { name: 'close' }).click();
	await expect(page.getByRole('heading', { name: 'Value study' })).toBeVisible();
	// Settings no longer carries the account.
	await page.goto('/settings');
	await expect(page.getByRole('link', { name: /sign in/i })).toHaveCount(0);
});

const pressed = (page: Page) => page.locator('[aria-pressed="true"]').allTextContents();

test('signing up keeps the settings on the device and sends them to the account', async ({
	page
}) => {
	const fake = await fakeApi(page);
	await page.goto('/settings');
	await page.getByRole('button', { name: 'Acrylic', exact: true }).click();
	await page.getByRole('button', { name: 'Rembrandt Acrylic' }).click();
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('d@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect.poll(() => fake.patches.length).toBe(1);
	expect(fake.patches[0]).toMatchObject({ line: 'rembrandt-acrylic', medium: 'acrylic' });
	await page.goto('/settings');
	await expect
		.poll(() => pressed(page))
		.toEqual(expect.arrayContaining(['Acrylic', 'Rembrandt Acrylic']));

	// A change while signed in reaches the account a moment later.
	await page.getByRole('button', { name: 'Water-mixable oil' }).click();
	await expect.poll(() => fake.patches.at(-1)).toMatchObject({ medium: 'water-mixable-oil' });

	// So does the medium chosen on the start screen.
	await page.goto('/');
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Acrylic' })
		.click();
	await expect.poll(() => fake.patches.at(-1)).toMatchObject({ medium: 'acrylic' });
});

test('oil saved before it meant traditional oil is water-mixable oil, here and in the account', async ({
	page
}) => {
	const fake = await fakeApi(page);
	await page.addInitScript(() => {
		if (!localStorage.getItem('valuemix.prefs')) {
			localStorage.setItem(
				'valuemix.prefs',
				JSON.stringify({ brand: 'cobra', med: 'oil', changedAt: '2026-11-30T00:00:00Z' })
			);
		}
	});
	await page.goto('/settings');
	await expect.poll(() => pressed(page)).toEqual(expect.arrayContaining(['Water-mixable oil']));
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('old@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect.poll(() => fake.patches.length).toBe(1);
	expect(fake.patches[0]).toMatchObject({ line: 'cobra', medium: 'water-mixable-oil' });
	// Saved again with its version, so a later traditional oil can't be mistaken for it.
	const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('valuemix.prefs')!));
	expect(saved).toMatchObject({ v: 2, med: 'water-mixable-oil' });
});

test('signing in on another device brings the account settings with it', async ({ page }) => {
	const fake = await fakeApi(page);
	fake.users.set('e@example.com', {
		id: 'u1',
		email: 'e@example.com',
		password: 'correct horse',
		displayName: '',
		createdAt: '2026-11-01T00:00:00Z'
	});
	fake.settings.set('u1', {
		line: 'cobra',
		medium: 'acrylic',
		remember: true,
		palette: 'zorn',
		paint: '',
		updatedAt: new Date().toISOString()
	});
	await page.goto('/account');
	await page.getByLabel('email').fill('e@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('status')).toHaveText('Signed in. Welcome back.');
	await page.goto('/settings');
	// Saved when acrylic borrowed Cobra; acrylic has lines of its own now, so it gets Royal
	// Talens's, Rembrandt Acrylic.
	await expect
		.poll(() => pressed(page))
		.toEqual(expect.arrayContaining(['Acrylic', 'Rembrandt Acrylic']));
	await expect(page.getByRole('switch', { name: /Remember my palette/ })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	// Nothing was sent back: the account's settings were the newer.
	expect(fake.patches).toHaveLength(0);
});

test('a medium this version does not offer yet leaves the device its own', async ({ page }) => {
	const fake = await fakeApi(page);
	fake.users.set('e@example.com', {
		id: 'u1',
		email: 'e@example.com',
		password: 'correct horse',
		displayName: '',
		createdAt: '2026-11-01T00:00:00Z'
	});
	fake.settings.set('u1', {
		line: 'cobra',
		medium: 'watercolor',
		remember: false,
		palette: 'mono',
		paint: '',
		updatedAt: new Date().toISOString()
	});
	await page.goto('/account');
	await page.getByLabel('email').fill('e@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('status')).toHaveText('Signed in. Welcome back.');
	await page.goto('/settings');
	// The rest of the account's settings arrive; the medium stays the device's.
	await expect
		.poll(() => pressed(page))
		.toEqual(expect.arrayContaining(['Water-mixable oil', 'Cobra']));
	expect(fake.patches).toHaveLength(0);
});

test("signing in mid-study leaves the study's paint alone; the next study uses the account's", async ({
	page
}) => {
	const fake = await fakeApi(page);
	fake.users.set('f@example.com', {
		id: 'u1',
		email: 'f@example.com',
		password: 'correct horse',
		displayName: '',
		createdAt: '2026-11-01T00:00:00Z'
	});
	fake.settings.set('u1', {
		line: 'rembrandt-acrylic',
		medium: 'acrylic',
		remember: false,
		palette: 'zorn',
		paint: '',
		updatedAt: new Date().toISOString()
	});
	await page.goto('/');
	await page.getByRole('button', { name: 'Try the example' }).click();
	// The study's own paint, named on the mixes step.
	await page.getByRole('button', { name: 'Forward to Mixes' }).click();
	await expect(page.getByText('French Ultramarine and Titanium White')).toBeVisible();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await page.getByLabel('email').fill('f@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('status')).toContainText('Signed in');
	// Back to the study: it carries on with its own paint.
	await page.goBack();
	await page.goBack();
	await expect(page.getByText('French Ultramarine and Titanium White')).toBeVisible();
	// The account's settings are the defaults now.
	await page.goto('/settings');
	await expect
		.poll(() => pressed(page))
		.toEqual(expect.arrayContaining(['Acrylic', 'Rembrandt Acrylic']));
});
