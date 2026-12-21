import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';
import { openExample, start, toMixes } from './helpers';

/** Runs axe for WCAG 2.2 AA, and checks everything you can press is at least 44px tall. */
async function check(page: Page, problems: string[], name: string) {
	// Let transitions settle, so colors are measured as drawn.
	await page.waitForTimeout(250);
	const result = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		// The 44px check below is stricter. Axe's 24px rule also counts a row scrolled part-way
		// under the sticky step actions, which moves with the scroll.
		.disableRules(['target-size'])
		.analyze();
	for (const v of result.violations) {
		problems.push(`${name}: ${v.id} at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
	}
	const small = await page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea')]
			.filter((el) => {
				const type = (el as HTMLInputElement).type;
				if (type === 'file' || type === 'range' || el.closest('.visually-hidden')) return false;
				const box = el.getBoundingClientRect();
				return box.width > 0 && box.height < 43.5;
			})
			.map((el) => `"${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim()}"`)
	);
	if (small.length) problems.push(`${name}: under 44px tall: ${small.join(', ')}`);
}

for (const colorScheme of ['light', 'dark'] as const) {
	test(`every screen passes axe and has 44px targets, ${colorScheme}`, async ({
		browser,
		baseURL
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			colorScheme,
			baseURL
		});
		const page = await context.newPage();
		const problems: string[] = [];
		const look = (name: string) => check(page, problems, name);
		await fakeApi(page);

		await start(page);
		await look('start');
		await openExample(page);
		await look('values');
		await page.getByRole('button', { name: 'Adjust contrast and brightness' }).click();
		await look('adjust');
		await page.goBack();
		await page.getByRole('button', { name: 'Back to Palette' }).first().click();
		await look('palette');
		await page.getByRole('button', { name: /Change$/ }).click();
		await look('color picker');
		await page.goBack();
		await page.getByRole('button', { name: 'Build one from the photo' }).click();
		await page.getByRole('button', { name: 'Add color' }).click();
		await page.getByRole('application').press('Shift+ArrowUp');
		await page.getByRole('button', { name: 'Add color' }).click();
		await expect(page.getByRole('button', { name: 'Use this palette' })).toBeEnabled();
		await look('colors from the photo');
		await page.goBack();
		await page.getByRole('button', { name: 'Forward to Values' }).click();
		await toMixes(page);
		await page.locator('.recipe').first().waitFor();
		await look('mixes');
		await page.getByRole('button', { name: 'Paints to set out' }).click();
		await look('paints and tips');
		await page.goBack();
		await page.getByRole('button', { name: 'Save painting sheet' }).click();
		await page.getByRole('button', { name: 'Save PDF' }).waitFor();
		await look('painting sheet');
		await page.goto('/settings');
		await look('settings');
		await page.getByRole('button', { name: 'Charcoal' }).click();
		await openExample(page);
		await look('charcoal values');

		await page.goto('/account');
		await look('sign in');
		await page.getByRole('button', { name: 'Create an account' }).click();
		await look('create account');
		await page.getByLabel('email').fill('painter@example.com');
		await page.getByLabel('Password', { exact: true }).fill('correct horse');
		await page.getByRole('button', { name: 'Create my account' }).click();
		await expect(page.getByRole('status')).toContainText('Account created');
		await page.goto('/account');
		await look('account');
		await page.goto('/palettes/new');
		await page.getByLabel('name').fill('Blue study');
		await page.getByRole('button', { name: '+ add a tube' }).click();
		await page.getByRole('searchbox').fill('PB29');
		await page
			.getByRole('button', { name: /^French Ultramarine/ })
			.first()
			.click();
		await page.getByRole('button', { name: /^Add / }).click();
		await look('palette editor');
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await page.getByRole('heading', { name: 'My palettes' }).waitFor();
		await look('my palettes');
		await page.goto('/palettes/public');
		await look('public palettes');

		expect(problems).toEqual([]);
		await context.close();
	});
}

test('a panel closes with Escape, keeps Tab inside, and hands focus back', async ({ page }) => {
	await openExample(page);
	const adjust = page.getByRole('button', { name: 'Adjust contrast and brightness' });
	await adjust.click();
	const panel = page.getByRole('dialog', { name: 'Adjust' });
	await expect(panel.getByRole('button', { name: 'Done' })).toBeFocused();
	// Shift+Tab from the first control wraps to the last one in the panel, not the page behind.
	await page.keyboard.press('Shift+Tab');
	expect(await panel.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
	await expect(adjust).toBeFocused();
});
