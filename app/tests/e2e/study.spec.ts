import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import {
	choosePhoto,
	openExample,
	recipes,
	shownRecipes,
	start,
	stillLife,
	toMixes
} from './helpers';

test.beforeEach(async ({ page }) => {
	page.on('pageerror', (error) => {
		throw error;
	});
});

test("the example gives the same recipes as today's app", async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-default'));
});

test("a photo gives the same recipes as today's app", async ({ page }) => {
	await choosePhoto(page);
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('still-life', 'mono-default'));
});

test("a limited palette gives the same recipes as today's app", async ({ page }) => {
	await choosePhoto(page);
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('still-life', 'zorn-artisan'));
});

test('moving on before a slow analysis finishes shows matching results', async ({ page }) => {
	// Holds each analysis back, like a slow phone does.
	await page.addInitScript(() => {
		const post = Worker.prototype.postMessage as (...args: unknown[]) => void;
		Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
			const message = args[0] as { type?: string };
			if (message.type === 'analyze') setTimeout(() => post.apply(this, args), 600);
			else post.apply(this, args);
		};
	});
	await choosePhoto(page);
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(shownRecipes(page)).toHaveText(recipes('still-life', 'zorn-artisan'));

	// And the other way, from a limited palette back to one color.
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await page.getByRole('button', { name: /^One color/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('still-life', 'mono-default'));
});

test('darks can switch to the complement', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Complement' }).click();
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-darks-complement'));
});

test('tone count stops at its limits', async ({ page }) => {
	await openExample(page);
	const more = page.getByRole('button', { name: 'More values' });
	for (let i = 0; i < 4; i++) await more.click();
	await expect(more).toBeDisabled();
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-tones-9'));
});

test('a file that is not an image is refused', async ({ page }) => {
	await start(page);
	await page
		.locator('input[type=file]')
		.first()
		.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
	await expect(page.getByRole('alert')).toHaveText(/not an image/);
});

test('a photo the browser cannot open is refused, and the start screen still works', async ({
	page
}) => {
	await start(page);
	await page
		.locator('input[type=file]')
		.first()
		.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
	await expect(page.getByRole('alert')).toHaveText(/This browser could not open that photo/);
	await expect(page.locator('[aria-disabled="true"]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Try the example' }).click();
	await expect(page.getByRole('heading', { name: 'Value study' })).toBeVisible();
});

test('brushing brightens an area, and it can be cleared', async ({ page }) => {
	await openExample(page);
	await page.getByRole('button', { name: 'Adjust contrast and brightness' }).click();
	// How much only lifts a painted area, so it waits until there is one.
	const lift = page.getByRole('slider', { name: /How much/ });
	await expect(lift).toBeDisabled();
	await page.getByRole('button', { name: 'Paint on picture' }).click();
	const box = await page.getByLabel('Your photo or its value map').last().boundingBox();
	if (!box) throw new Error('No picture');
	await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 6 });
	await page.mouse.up();
	await expect(lift).toBeEnabled();
	const clear = page.getByRole('button', { name: 'Clear brightened area' });
	await clear.click();
	await expect(clear).toBeHidden();
	await expect(lift).toBeDisabled();
});

test('search finds a paint in the other brand and switches to it', async ({ page }) => {
	await choosePhoto(page);
	await page.getByRole('button', { name: /French Ultramarine/ }).click();
	await page.getByRole('searchbox').fill('PB15 phthalo');
	await page.getByRole('button', { name: /^Phthalo Blue 570/ }).click();
	await page.getByRole('button', { name: 'Use Phthalo Blue 570' }).click();
	await expect(page.getByRole('button', { name: /^Phthalo Blue 570/ })).toBeVisible();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await expect(page.getByText('Phthalo Blue 570 and Titanium White 105')).toBeVisible();
});

test('the picker browses either brand without a search', async ({ page }) => {
	await choosePhoto(page);
	await page.getByRole('button', { name: /French Ultramarine/ }).click();
	const brands = page.getByRole('group', { name: 'Brand to browse' });
	await expect(brands.getByRole('button', { name: 'Artisan' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByRole('button', { name: /^Titanium Buff 291/ })).toBeHidden();
	await brands.getByRole('button', { name: 'Cobra' }).click();
	await page.getByRole('button', { name: /^Titanium Buff 291/ }).click();
	await page.getByRole('button', { name: 'Use Titanium Buff 291' }).click();
	await expect(page.getByRole('button', { name: /^Titanium Buff 291/ })).toBeVisible();
	// A search spans both brands, so the switch steps aside.
	await page.getByRole('button', { name: /Titanium Buff 291/ }).click();
	await expect(page.getByRole('group', { name: 'Brand to browse' })).toBeVisible();
	await page.getByRole('searchbox').fill('ultramarine');
	await expect(page.getByRole('group', { name: 'Brand to browse' })).toBeHidden();
});

test('Settings stick, and Remember my palette skips the step', async ({ page }) => {
	await choosePhoto(page);
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await page.goto('/settings');
	await page.getByRole('switch', { name: /^Remember my palette/ }).click();
	await page.getByRole('button', { name: 'Acrylic', exact: true }).click();
	await page.reload();
	await expect(page.getByRole('button', { name: 'Acrylic', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.goto('/');
	await page.locator('input[type=file]').first().setInputFiles(stillLife);
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await toMixes(page);
	await expect(shownRecipes(page).first()).toContainText(/Ivory Black|Yellow Ochre|Cadmium/);
});

test('the painting sheet saves as an image', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Save painting sheet' }).click();
	await page.getByRole('heading', { name: /^Painting sheet/ }).waitFor();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save image' }).click();
	expect((await download).suggestedFilename()).toMatch(/^painting-sheet-ultramarine-.*\.png$/);
	await expect(page.getByRole('status')).toHaveText(/^Saved painting-sheet/);
});

/** Saves the example's painting sheet as a PDF and returns the file's text. */
async function sheetPdf(page: Page) {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Save painting sheet' }).click();
	await page.getByRole('heading', { name: /^Painting sheet/ }).waitFor();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save PDF' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toMatch(/^painting-sheet-ultramarine-.*\.pdf$/);
	await expect(page.getByRole('status')).toHaveText(/^Saved painting-sheet-.*\.pdf\.$/);
	if (process.env.SHEET_PDF) await file.saveAs(process.env.SHEET_PDF);
	return Buffer.from(await readFile(await file.path())).toString('latin1');
}

test('the painting sheet saves as a PDF on letter pages, cut between blocks', async ({ page }) => {
	const pdf = await sheetPdf(page);
	expect(pdf.startsWith('%PDF-1.4')).toBe(true);
	expect(pdf).toContain('/MediaBox [0 0 612 792]');
	// The example's sheet runs to about three pages.
	const pages = Number(pdf.match(/\/Count (\d+)/)?.[1]);
	expect(pages).toBeGreaterThanOrEqual(2);
	expect(pdf.match(/\/Subtype \/Image /g)).toHaveLength(pages);
	expect(pdf).toContain('/Filter /FlateDecode');
});

test.describe('in Britain', () => {
	test.use({ locale: 'en-GB' });
	test('the PDF is on A4 pages', async ({ page }) => {
		expect(await sheetPdf(page)).toContain('/MediaBox [0 0 595 842]');
	});
});

test('the picture can be enlarged and closed', async ({ page }) => {
	await openExample(page);
	await page.getByRole('button', { name: 'Enlarge the picture' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeHidden();
});

test('Before you paint says which mixes use each paint', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await page.getByRole('heading', { name: 'Before you paint' }).waitFor();
	const rows = page.getByRole('listitem');
	await expect(rows.filter({ hasText: 'French Ultramarine' })).toContainText('In all 5 mixes');
	await expect(rows.filter({ hasText: 'Titanium White' })).toContainText(
		'In 4 of 5, so set out plenty'
	);
	await expect(rows.filter({ hasText: 'Phthalo Blue' })).toContainText('Only for the darkest');
	await expect(page.getByRole('heading', { name: 'Tips' })).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('heading', { name: 'Your mixes' })).toBeVisible();
});

test('the keyboard stays inside an open panel', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await page.getByRole('dialog').waitFor();
	for (let i = 0; i < 6; i++) {
		await page.keyboard.press('Tab');
		expect(await page.evaluate(() => !!document.activeElement?.closest('[inert]'))).toBe(false);
	}
});

test('back and forward move between steps and panels', async ({ page }) => {
	const heading = page.getByRole('heading', { level: 1 }).first();
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await page.getByRole('dialog').waitFor();
	await page.goBack();
	await expect(page.getByRole('dialog')).toBeHidden();
	await expect(heading).toHaveText('Your mixes');
	await page.goBack();
	await expect(heading).toHaveText('Value study');
	await page.goForward();
	await expect(heading).toHaveText('Your mixes');
});

test('a reload starts again, because photos are never stored', async ({ page }) => {
	await openExample(page);
	await page.reload();
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
});

for (const [name, size, colorScheme] of [
	['a small phone', { width: 320, height: 568 }, 'light'],
	['dark mode', { width: 390, height: 844 }, 'dark'],
	['a laptop', { width: 1280, height: 800 }, 'light']
] as const) {
	test(`nothing runs off the side on ${name}`, async ({ browser, baseURL }) => {
		const context = await browser.newContext({ viewport: size, colorScheme, baseURL });
		const page = await context.newPage();
		const fits = async () =>
			expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
		await openExample(page);
		await fits();
		await toMixes(page);
		await shownRecipes(page).first().waitFor();
		await fits();
		await context.close();
	});
}

test('on a wide window the fine-tune controls sit beside the picture', async ({
	browser,
	baseURL
}) => {
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL });
	const page = await context.newPage();
	await openExample(page);
	await expect(page.getByRole('button', { name: 'Adjust contrast and brightness' })).toBeHidden();
	await page.getByRole('button', { name: 'Darker' }).click();
	await page.getByRole('button', { name: 'Paint on picture' }).click();
	const box = await page.getByLabel('Your photo or its value map').boundingBox();
	if (!box) throw new Error('No picture');
	await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 6 });
	await page.mouse.up();
	const clear = page.getByRole('button', { name: 'Clear brightened area' });
	await clear.click();
	await expect(clear).toBeHidden();
	await context.close();
});

test('Settings opens from a study and comes back to the same step', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('link', { name: 'Settings' }).click();
	await page.getByRole('heading', { name: 'Settings' }).waitFor();
	await page.getByRole('button', { name: 'Done' }).click();
	await page.getByRole('heading', { name: 'Your mixes' }).waitFor();
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-default'));
});

test('a tapped tone stays lit through another palette and tone count', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	const lit = page.locator('.tones [aria-pressed="true"]');
	await page.getByRole('button', { name: /^Tone 2,/ }).click();
	await expect(lit).toHaveCount(1);
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'mix' })
		.click();
	await expect(lit).toHaveCount(1);
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'values' })
		.click();
	await page.getByRole('button', { name: 'More colors' }).click();
	await expect(page.locator('[aria-label^="Color scale"] [aria-pressed="true"]')).toHaveCount(1);
});

test('the start screen says what each medium leads to', async ({ page }) => {
	await start(page);
	const working = page.getByRole('group', { name: 'Working in' });
	await expect(page.getByText('You will pick a palette, check the values')).toBeVisible();
	await working.getByRole('button', { name: 'Charcoal' }).click();
	await expect(page.getByText('Each value gets a charcoal and a pressure.')).toBeVisible();
	await working.getByRole('button', { name: 'Graphite' }).click();
	await expect(page.getByText('a pencil grade, from 2H to 8B')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Take a photo' })).toBeVisible();
});

test('the medium is chosen first, and the study is mixed for it', async ({ page }) => {
	await start(page);
	const working = page.getByRole('group', { name: 'Working in' });
	await expect(working.getByRole('button', { name: 'Water-mixable oil' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await working.getByRole('button', { name: 'Acrylic' }).click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(acrylicRecipes());

	// The last choice is ready for the next study.
	await page.reload();
	await expect(
		page.getByRole('group', { name: 'Working in' }).getByRole('button', { name: 'Acrylic' })
	).toHaveAttribute('aria-pressed', 'true');
});

test('an oil study mixes from the oil lines', async ({ page }) => {
	await start(page);
	const working = page.getByRole('group', { name: 'Working in' });
	await working.getByRole('button', { name: 'Oil', exact: true }).click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await page.getByRole('button', { name: 'Back to Palette' }).first().click();
	// Artisan's maker, Winsor & Newton, has an oil line, so the study moves to it.
	await expect(page.getByText("Winsor & Newton Artists' Oil, plus white")).toBeVisible();

	// The picker browses the oil lines, and a search stays within them.
	await page.getByRole('button', { name: /Change$/ }).click();
	const lines = page.getByRole('group', { name: 'Brand to browse' });
	await expect(lines.getByRole('button')).toHaveText([
		'Gamblin',
		"W&N Artists' Oil",
		'Rembrandt',
		'W&N Winton',
		'Gamblin 1980',
		'Van Gogh Oil'
	]);
	await lines.getByRole('button', { name: 'Rembrandt' }).click();
	await page.getByRole('button', { name: /^Ultramarine Deep 506/ }).click();
	await page.getByRole('button', { name: 'Use Ultramarine Deep 506' }).click();
	await expect(page.getByText('Rembrandt, plus white')).toBeVisible();

	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await expect(page.getByText('Linseed oil or painting medium')).toBeVisible();
	await expect(page.getByText('Titanium White 105', { exact: true })).toBeVisible();
});

test('a gouache study mixes with gouache tubes and says how gouache dries', async ({ page }) => {
	await start(page);
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Gouache' })
		.click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await toMixes(page);
	await expect(shownRecipes(page).first()).toBeVisible();
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await expect(page.getByText('Water, and a spray bottle')).toBeVisible();
	await expect(page.getByText('Permanent White', { exact: true })).toBeVisible();
});

test('a watercolor study mixes washes, with the paper as its white', async ({ page }) => {
	await start(page);
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Watercolor' })
		.click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await toMixes(page);
	await expect(shownRecipes(page).filter({ hasText: /wash|full strength|paper/ })).not.toHaveCount(
		0
	);
	await expect(page.getByText(/white/i).filter({ hasText: /\d white|Titanium White/ })).toHaveCount(
		0
	);
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await expect(page.getByText('Watercolor paper', { exact: true })).toBeVisible();
	await expect(page.getByText('Two jars of water')).toBeVisible();
	await expect(page.getByText(/^Work from light to dark/)).toBeVisible();
});

/** The example's acrylic recipes. The golden case mixes Artisan's French Ultramarine; an
 * acrylic study mixes W&N Professional Acrylic's Ultramarine Blue, the same PB29. */
const acrylicRecipes = () =>
	recipes('app-sample', 'mono-acrylic').map((r) =>
		r.replace('French Ultramarine', 'Ultramarine Blue')
	);

/** Checks the open study still works in water-mixable oil, not acrylic, from its paint list. */
async function stillWaterMixable(page: Page) {
	await page.getByRole('button', { name: 'Paints to set out' }).click();
	await expect(page.getByText('Water-mixable linseed oil or medium')).toBeVisible();
	await expect(page.getByText('Acrylic retarder or slow-drying medium')).toHaveCount(0);
	await page.getByRole('button', { name: 'Close' }).click();
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-default'));
}

test('the medium in Settings is for new studies; an open study keeps its own', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(recipes('app-sample', 'mono-default'));

	await page.getByRole('link', { name: 'Settings' }).click();
	await page
		.getByRole('group', { name: 'New studies start in' })
		.getByRole('button', { name: 'Acrylic' })
		.click();
	await expect(
		page
			.getByRole('group', { name: 'New studies start in' })
			.getByRole('button', { name: 'Acrylic' })
	).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'done' }).click();
	await stillWaterMixable(page);

	// The next study starts with it.
	await page.getByRole('button', { name: 'New photo' }).click();
	await expect(
		page.getByRole('group', { name: 'Working in' }).getByRole('button', { name: 'Acrylic' })
	).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	await toMixes(page);
	await expect(shownRecipes(page)).toHaveText(acrylicRecipes());
});

test('choosing the medium for the next study leaves the open one alone', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await page.getByRole('button', { name: 'New photo' }).click();
	const acrylic = page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Acrylic' });
	await acrylic.click();
	await expect(acrylic).toHaveAttribute('aria-pressed', 'true');
	await page.goBack();
	await stillWaterMixable(page);
});

test('the header names the step and moves back and forward', async ({ page }) => {
	await openExample(page);
	await expect(page.getByText('Step 3 of 4 ·')).toBeVisible();
	await page.getByRole('button', { name: 'Forward to Mixes' }).click();
	await expect(page.getByText('Step 4 of 4 ·')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Forward, this is the last step' })).toBeDisabled();
	await page.getByRole('button', { name: 'Back to Values' }).first().click();
	await expect(page.getByRole('heading', { name: 'Value study' })).toBeVisible();
	const bars = page.getByRole('navigation', { name: 'Study steps' }).getByRole('button');
	await expect(bars).toHaveCount(4);
	await expect(bars.nth(2)).toHaveAttribute('aria-current', 'step');
	await expect(bars.nth(3)).toHaveAccessibleName('Mixes, later');
});

test('a charcoal study is values alone, with a tool for each tone and a drawing sheet', async ({
	page
}) => {
	await start(page);
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Charcoal' })
		.click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();

	// No paints to choose or mix: the steps are photo and values.
	const steps = page.getByRole('navigation', { name: 'Study steps' }).getByRole('button');
	await expect(steps).toHaveCount(2);
	await expect(steps.first()).toHaveAccessibleName('Back to Photo');
	await expect(steps.last()).toHaveAccessibleName('Values');
	await expect(page.getByText('Step 2 of 2 ·')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Forward, this is the last step' })).toBeDisabled();
	await expect(page.getByRole('button', { name: 'See the mixes' })).toHaveCount(0);

	// Each tone gets a charcoal tool and pressure, or the bare paper, darkest first.
	const tools = page.getByRole('region', { name: 'draw each tone with' }).getByRole('button');
	await expect(tools).toHaveCount(5);
	await expect(tools.first()).toHaveAccessibleName(/^Tone 1, .*(compressed|pencil).*pressure/i);
	for (const tool of await tools.all()) {
		await expect(tool).toContainText(/(charcoal|the paper)/i);
	}

	await page.getByRole('button', { name: 'What to set out, and tips' }).click();
	await page.getByRole('heading', { name: 'Before you draw' }).waitFor();
	await expect(page.getByText('Kneaded eraser')).toBeVisible();
	await page.getByRole('button', { name: 'Close' }).click();

	await page.getByRole('button', { name: 'Save painting sheet' }).click();
	await page.getByRole('heading', { name: 'Drawing sheet' }).waitFor();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save image' }).click();
	expect((await download).suggestedFilename()).toMatch(/^drawing-sheet-charcoal-.*\.png$/);
});

test('a graphite study gives each tone a pencil grade', async ({ page }) => {
	await start(page);
	await page
		.getByRole('group', { name: 'Working in' })
		.getByRole('button', { name: 'Graphite' })
		.click();
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
	const tools = page.getByRole('region', { name: 'draw each tone with' }).getByRole('button');
	await expect(tools.first()).toContainText(/\b[2-8]?[HB]B? pencil/);
	await expect(tools.first()).toContainText(/(Light|Medium|Firm) pressure/);
});

test('on a wide window a bar across the top holds New photo, Sign in and Settings', async ({
	browser,
	baseURL
}) => {
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL });
	const page = await context.newPage();
	await openExample(page);
	await expect(page.locator('.brand')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Save sheet' })).toBeVisible();
	await page.getByRole('link', { name: 'Settings' }).click();
	await page.getByRole('heading', { name: 'Settings' }).waitFor();
	await page.goBack();
	await page.getByRole('button', { name: 'New photo' }).click();
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
	await context.close();
});

test('a limited palette names each color and how close its mix gets', async ({ page }) => {
	await openExample(page);
	await page
		.getByRole('navigation', { name: 'Study steps' })
		.getByRole('button', { name: 'Back to Palette' })
		.click();
	await page.getByRole('button', { name: /^Zorn/ }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await toMixes(page);
	const rows = page.locator('.tones .mix');
	// Every row names its color; the ones the palette reaches say how close. Waits for the
	// Zorn mixes to replace the one-color ones.
	await expect
		.poll(async () => {
			const texts = await rows.allInnerTexts();
			return (
				texts.length > 0 &&
				texts.every((t) => /[a-z]+, (very )?(dark|middle|light)/i.test(t)) &&
				texts.some((t) => /Close match|A little off/.test(t))
			);
		})
		.toBe(true);
	await expect(page.getByText('Each swatch is the photo color on top')).toBeVisible();
});

test('a one-color study names the paint its darkest tones add', async ({ page }) => {
	await openExample(page);
	await toMixes(page);
	await expect(page.getByText(/^Darkest tones also use /)).toBeVisible();
	await expect(page.getByText('Each swatch is the target value on top')).toBeVisible();
});
