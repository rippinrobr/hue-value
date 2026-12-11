import { expect, test } from '@playwright/test';
import { start } from './helpers';

for (const [address, heading, title] of [
	['/', 'What are we creating today?', 'Hue & Value'],
	['/settings', 'Settings', 'Settings · Hue & Value'],
	['/palettes', 'My palettes', 'My palettes · Hue & Value'],
	['/palettes/123', 'Edit palette', 'Palette · Hue & Value'],
	['/inventory', 'Art supplies', 'Art supplies · Hue & Value'],
	['/nope/here', 'Page not found', 'Page not found · Hue & Value']
]) {
	test(`${address} opens directly`, async ({ page }) => {
		await page.goto(address);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
		await expect(page).toHaveTitle(title);
	});
}

test('/index.html lands on the app', async ({ page }) => {
	await page.goto('/index.html');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('What are we creating today?');
});

test('Done goes home when Settings was opened directly', async ({ page }) => {
	await page.goto('/settings');
	await page.getByRole('button', { name: 'Done' }).click();
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
	await expect(page).toHaveURL(/\/$/);
});

test('Escape closes Settings', async ({ page }) => {
	await start(page);
	await page.getByRole('link', { name: 'Settings' }).click();
	await page.getByRole('heading', { name: 'Settings' }).waitFor();
	await page.keyboard.press('Escape');
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
});

test('the holding pages lead home', async ({ page }) => {
	await page.goto('/inventory');
	await page.getByRole('link', { name: 'Back to my study' }).click();
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
});

test('My palettes asks to sign in, and closes to the start', async ({ page }) => {
	await page.goto('/palettes');
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	await page.getByRole('button', { name: 'close' }).click();
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
});

test('the browser bar follows Appearance, before and after a reload', async ({ page }) => {
	const bar = page.locator('meta[name="theme-color"]');
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/settings');
	await expect(bar.first()).toHaveAttribute('content', '#ffffff');
	await page.getByRole('button', { name: 'Dark', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	for (const meta of await bar.all()) await expect(meta).toHaveAttribute('content', '#0f0f10');
	// The script in app.html applies it before the first paint.
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	for (const meta of await bar.all()) await expect(meta).toHaveAttribute('content', '#0f0f10');
	await page.getByRole('button', { name: 'Match device' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await expect(bar.first()).toHaveAttribute('content', '#ffffff');
});
