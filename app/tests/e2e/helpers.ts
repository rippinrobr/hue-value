import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

export const golden = path.resolve(import.meta.dirname, '../golden');
export const stillLife = path.join(golden, 'images/still-life.png');

interface GoldenCase {
	name: string;
	zones: { text: { main: string } }[];
}

/** The recipes for this image and settings case: from the app before media, or with `media`
 * from the golden cases by medium. */
export function recipes(image: string, name: string, set: 'cases' | 'media' = 'cases') {
	const file = readFileSync(path.join(golden, `${set}/${image}.json`), 'utf8');
	const { cases } = JSON.parse(file) as { cases: GoldenCase[] };
	const found = cases.find((c) => c.name === name);
	if (!found) throw new Error(`No golden case ${name}`);
	return found.zones.map((z) => z.text.main);
}

export async function start(page: Page) {
	await page.goto('/');
	await page.getByRole('heading', { name: 'What are we creating today?' }).waitFor();
}

export async function openExample(page: Page) {
	await start(page);
	await page.getByRole('button', { name: 'Try the example' }).click();
	await page.getByRole('heading', { name: 'Value study' }).waitFor();
}

/** Chooses the still life on the start screen, opening it first unless it's already there. */
export async function choosePhoto(page: Page, open = true) {
	if (open) await start(page);
	await page.locator('input[type=file]').first().setInputFiles(stillLife);
}

export const toMixes = (page: Page) => page.getByRole('button', { name: 'See the mixes' }).click();

export const shownRecipes = (page: Page) => page.locator('.recipe');
