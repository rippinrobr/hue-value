import { expect, test, type Page } from '@playwright/test';

// The app talks to staging when it isn't on huevalue.com. These tests answer for it with a
// small fake API, so they never touch a real server.
const API = 'https://hue-value-api-staging.fly.dev';

interface Fake {
	users: Map<string, { id: string; email: string; password: string; displayName: string }>;
	/** refresh token → user id */
	refresh: Map<string, string>;
	/** access token → user id */
	access: Map<string, string>;
	calls: string[];
	resetTokens: Map<string, string>;
	n: number;
}

async function fakeApi(page: Page): Promise<Fake> {
	const fake: Fake = {
		users: new Map(),
		refresh: new Map(),
		access: new Map(),
		calls: [],
		resetTokens: new Map(),
		n: 0
	};
	const cors = {
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Headers': 'Authorization, Content-Type',
		'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS'
	};
	const json = (status: number, body?: unknown) => ({
		status,
		headers: { ...cors, 'Content-Type': 'application/json' },
		body: body === undefined ? '' : JSON.stringify(body)
	});
	const session = (userId: string) => {
		const u = [...fake.users.values()].find((x) => x.id === userId)!;
		const access = `access-${++fake.n}`;
		const refresh = `refresh-${fake.n}`;
		fake.access.set(access, userId);
		fake.refresh.set(refresh, userId);
		const soon = new Date(Date.now() + 15 * 60_000).toISOString();
		return {
			tokenType: 'Bearer',
			accessToken: access,
			accessExpiresAt: soon,
			refreshToken: refresh,
			refreshExpiresAt: soon,
			user: { id: u.id, email: u.email, displayName: u.displayName, createdAt: soon }
		};
	};
	await page.route(`${API}/**`, async (route) => {
		const req = route.request();
		if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		const path = new URL(req.url()).pathname;
		fake.calls.push(`${req.method()} ${path}`);
		const body = req.postDataJSON?.() ?? {};
		const bearer = (req.headers()['authorization'] ?? '').replace('Bearer ', '');
		switch (`${req.method()} ${path}`) {
			case 'POST /v1/auth/signup': {
				if (fake.users.has(body.email))
					return route.fulfill(json(409, { code: 'email_taken', message: 'Taken.' }));
				const id = `u${fake.users.size + 1}`;
				fake.users.set(body.email, {
					id,
					email: body.email,
					password: body.password,
					displayName: body.displayName ?? ''
				});
				return route.fulfill(json(201, session(id)));
			}
			case 'POST /v1/auth/login': {
				const u = fake.users.get(body.email);
				if (!u || u.password !== body.password)
					return route.fulfill(
						json(401, {
							code: 'wrong_credentials',
							message: "That email address and password don't match an account."
						})
					);
				return route.fulfill(json(200, session(u.id)));
			}
			case 'POST /v1/auth/refresh': {
				const id = fake.refresh.get(body.refreshToken);
				if (!id) return route.fulfill(json(401, { code: 'session_ended', message: 'Ended.' }));
				fake.refresh.delete(body.refreshToken);
				return route.fulfill(json(200, session(id)));
			}
			case 'POST /v1/auth/logout':
				fake.access.delete(bearer);
				return route.fulfill(json(fake.access.has(bearer) ? 401 : 204));
			case 'GET /v1/me': {
				const id = fake.access.get(bearer);
				if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
				const u = [...fake.users.values()].find((x) => x.id === id)!;
				return route.fulfill(
					json(200, { id, email: u.email, displayName: u.displayName, createdAt: '' })
				);
			}
			case 'POST /v1/auth/password-reset':
				return route.fulfill(json(202));
			case 'POST /v1/auth/password-reset/confirm': {
				const email = fake.resetTokens.get(body.token);
				if (!email)
					return route.fulfill(
						json(400, {
							code: 'invalid_reset_token',
							message: 'This reset link has expired or was already used. Ask for a new one.'
						})
					);
				fake.users.get(email)!.password = body.password;
				fake.resetTokens.delete(body.token);
				return route.fulfill(json(204));
			}
		}
		return route.fulfill(json(404, { code: 'not_found', message: 'No such address.' }));
	});
	return fake;
}

test('create an account, stay signed in after a reload, then sign out', async ({ page }) => {
	const fake = await fakeApi(page);
	await page.goto('/');
	await page.getByRole('link', { name: 'sign in' }).click();
	await page.getByRole('button', { name: 'new here? create an account' }).click();
	await page.getByLabel(/your name/).fill('Rob');
	await page.getByLabel('email').fill('rob@example.com');
	await page.getByLabel('password').fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
	await expect(page.getByText('rob@example.com')).toBeVisible();

	// Close goes back to the start, which now names the account.
	await page.getByRole('button', { name: 'done' }).click();
	await expect(page.getByRole('link', { name: 'Rob' })).toBeVisible();
	await page.getByRole('link', { name: 'Rob' }).click();

	// The refresh token is kept on the device; the password and access token are not.
	const saved = await page.evaluate(() => localStorage.getItem('huevalue.session') ?? '');
	expect(saved).toContain('refresh-1');
	expect(saved).not.toContain('correct horse');
	expect(saved).not.toContain('access-1');

	// After a reload the access token is gone, so opening the account refreshes quietly.
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
	await expect.poll(() => fake.calls).toContain('GET /v1/me');
	expect(fake.calls).toContain('POST /v1/auth/refresh');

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
	await page.getByRole('button', { name: 'new here? create an account' }).click();
	await page.getByLabel('email').fill('b@example.com');
	await page.getByLabel('password').fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();

	// A password reset on another device ends every session.
	fake.refresh.clear();
	fake.access.clear();
	await page.reload();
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
	await page.getByRole('button', { name: 'forgot your password?' }).click();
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
	await page.getByRole('button', { name: 'or try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	await page.getByRole('button', { name: 'close' }).click();
	await expect(page.getByRole('heading', { name: 'Value study' })).toBeVisible();
	// Settings no longer carries the account.
	await page.goto('/settings');
	await expect(page.getByRole('link', { name: /sign in/i })).toHaveCount(0);
});
