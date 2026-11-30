import { expect, test, type Page } from '@playwright/test';
import { fakeApi } from './fake-api';

async function signUp(page: Page) {
	await page.goto('/account');
	await page.getByRole('button', { name: 'new here? create an account' }).click();
	await page.getByLabel('email').fill('painter@example.com');
	await page.getByLabel('password', { exact: true }).fill('correct horse');
	await page.getByRole('button', { name: 'Create my account' }).click();
	await expect(page.getByRole('status')).toContainText('Account created');
}

/** Adds a tube from the picker by searching for it. */
async function addTube(page: Page, search: string, name: string) {
	await page.getByRole('button', { name: '+ add a tube' }).click();
	// The picker opens on top of the editor, where it can be seen. Both are fixed full-screen
	// layers, so the one later in the page is drawn on top.
	await expect(page.getByRole('dialog', { name: 'Which tube?' })).toBeVisible();
	expect(
		await page.evaluate(() => {
			const [picker, editor] = [...document.querySelectorAll('[role="dialog"]')].reduce(
				(found, d) =>
					d.getAttribute('aria-label') === 'Which tube?' ? [d, found[1]] : [found[0], d],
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
	await expect(page.getByRole('heading', { name: 'Which tube?' })).toBeHidden();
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
	await expect(card).toContainText('one color');
	await expect(card).toContainText('PB29');
	await expect(card).toContainText('partner');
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
	await page.getByRole('button', { name: 'Save palette' }).click();
	await page.getByRole('link', { name: /Earthy/ }).click();

	// Another brand keeps each tube's match there and says which had none.
	await expect(page.getByLabel('name')).toHaveValue('Earthy');
	await page.getByRole('button', { name: 'Cobra' }).click();
	await expect(page.getByText(/Yellow Ochre 227/)).toBeVisible();
	await page.getByLabel('name').fill('Earthy Cobra');
	await page.getByRole('button', { name: 'Save palette' }).click();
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
	await page.getByRole('link', { name: 'my palettes →' }).click();
	await expect(page.getByRole('heading', { name: 'My palettes' })).toBeVisible();
	await page.goto('/');
	await page.getByRole('button', { name: 'or try the example' }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'paints' })
		.click();
	await page.getByRole('link', { name: 'my palettes →' }).click();
	await expect(page.getByRole('heading', { name: 'My palettes' })).toBeVisible();
});
