import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';
import { start } from './helpers';

async function settings(page: Page) {
	await page.goto('/settings');
	await page.getByRole('heading', { name: 'Settings' }).waitFor();
}

const lines = (page: Page) => page.getByRole('region', { name: 'Lines you see' });
const box = (page: Page, name: string) => lines(page).getByRole('switch', { name, exact: true });

test('hidden lines leave the brand lists and searches, and stay hidden', async ({ page }) => {
	await settings(page);
	await page
		.getByRole('group', { name: 'New studies start in' })
		.getByRole('button', { name: 'Oil', exact: true })
		.click();
	const brand = page.getByRole('group', { name: 'Brand' });
	await expect(brand.getByRole('button')).toHaveCount(6);

	// Every line starts ticked.
	await expect(lines(page).getByRole('switch')).toHaveCount(18);
	for (const name of ['Winsor & Newton Winton', 'Gamblin 1980', 'Van Gogh Oil', 'Gamblin']) {
		await box(page, name).click();
	}
	await expect(brand.getByRole('button')).toHaveText(["W&N Artists' Oil", 'Rembrandt']);
	// The brand in use was Gamblin, hidden now, so it moved to a shown line.
	await expect(brand.getByRole('button', { name: "W&N Artists' Oil" })).toHaveAttribute(
		'aria-pressed',
		'true'
	);

	// A medium's last line can't be hidden.
	await box(page, "Winsor & Newton Artists' Oil").click();
	await expect(box(page, 'Rembrandt')).toBeDisabled();
	await expect(box(page, 'Rembrandt')).toHaveAttribute('aria-checked', 'true');
	await box(page, "Winsor & Newton Artists' Oil").click();

	// They stay hidden after a reload, in the picker too.
	await page.reload();
	await expect(box(page, 'Gamblin 1980')).toHaveAttribute('aria-checked', 'false');
	await start(page);
	await page
		.locator('input[type=file]')
		.first()
		.setInputFiles('tests/golden/images/still-life.png');
	await page.getByRole('button', { name: /Change$/ }).click();
	const browse = page.getByRole('group', { name: 'Brand to browse' });
	await expect(browse.getByRole('button')).toHaveText(["W&N Artists' Oil", 'Rembrandt']);
	await page.getByRole('searchbox').fill('phthalo');
	await expect(page.getByText(/ matches in W&N Artists' Oil and Rembrandt\./)).toBeVisible();
});

test('signed in, the lines shown follow the account to another device', async ({
	page,
	browser
}) => {
	const fake = await fakeApi(page);
	await page.goto('/account');
	await page.getByRole('button', { name: 'Create an account' }).click();
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('Password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');

	await settings(page);
	await box(page, 'Winsor & Newton Galeria').click();
	await expect.poll(() => fake.patches.at(-1)?.hiddenLines).toEqual(['galeria']);

	const other = await browser.newContext();
	const second = await other.newPage();
	await fakeApi(second, fake);
	await second.goto('/account');
	await second.getByLabel('email').fill('painter@example.com');
	await second.getByLabel('password').fill('correct horse');
	await second.getByRole('button', { name: 'Sign in' }).click();
	// Signing in goes on to the start, which says so.
	await expect(second.getByRole('status')).toHaveText('Signed in. Welcome back.');
	await settings(second);
	await expect(box(second, 'Winsor & Newton Galeria')).toHaveAttribute('aria-checked', 'false');
	await expect(box(second, 'Van Gogh Acrylic')).toHaveAttribute('aria-checked', 'true');
	await other.close();
});
