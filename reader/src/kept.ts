// The readings a painter keeps. They stay on the device; the photo is never stored.
import { chromaName, hueName, valueName, type Reading } from '@huevalue/color/reading';
import { LIN } from '@huevalue/color';
import { readingOf } from '@huevalue/color/reading';
import { munsellNotation, munsellOf } from '@huevalue/color/munsell';
import type { PaintRecipe } from './recipes';
import { loadList, save } from './stored';

/** A kept color's recipe, in the line chosen when it was kept. */
export type KeptRecipe = Omit<PaintRecipe, 'hex'>;

export interface Kept extends Reading {
	id: string;
	hex: string;
	/** Colors kept before recipes came have none. */
	recipe?: KeptRecipe;
}

const KEY = 'color-reader.kept';

const isKeptRecipe = (r: KeptRecipe) =>
	/^#[0-9a-f]{6}$/i.test(r?.mix) &&
	[r.line, r.main, r.sub, r.match].every((v) => typeof v === 'string');

const isKept = (k: unknown): k is Kept => {
	const r = k as Kept;
	return (
		typeof r?.id === 'string' &&
		/^#[0-9a-f]{6}$/i.test(r.hex) &&
		(r.hue === null || Number.isFinite(r.hue)) &&
		Number.isFinite(r.value) &&
		Number.isFinite(r.chroma) &&
		(r.recipe === undefined || isKeptRecipe(r.recipe))
	);
};

/** Where recipes were saved on their own, before Keep took them. */
const OLD_RECIPES = 'color-reader.recipes';

const linOf = (code: string) => [1, 3, 5].map((i) => LIN[parseInt(code.slice(i, i + 2), 16)]);

/** The kept colors, with any recipes saved on their own moved in after them. */
export function loadKept(): Kept[] {
	const list = loadList(KEY, isKept);
	const old = loadList(OLD_RECIPES, (r: unknown): r is KeptRecipe & { id: string; hex: string } =>
		isKept({ ...readingOf([0, 0, 0]), ...(r as object), recipe: r })
	);
	if (!old.length) return list;
	const moved = old.map(({ id, hex, mix, line, main, sub, match }) => ({
		id,
		hex,
		...readingOf(linOf(hex)),
		recipe: { mix, line, main, sub, match }
	}));
	const all = [...list, ...moved];
	if (save(KEY, all)) {
		try {
			localStorage.removeItem(OLD_RECIPES);
		} catch {
			// Moved again next time, which changes nothing.
		}
	}
	return all;
}

export const saveKept = (list: Kept[]) => save(KEY, list);

/** "Red, dark, strong", or "Gray, middle" for a color with no hue. */
export function describe(r: Reading) {
	const hue = hueName(r.hue);
	const words = [hue[0].toUpperCase() + hue.slice(1), valueName(r.value)];
	if (r.hue !== null) words.push(chromaName(r.chroma));
	return words.join(', ');
}

/** "Hue 29° · Value 3.0 · Chroma 11.0" */
export const numbers = (r: Reading) =>
	[
		r.hue === null ? 'No hue' : `Hue ${Math.round(r.hue) % 360}°`,
		`Value ${r.value.toFixed(1)}`,
		`Chroma ${r.chroma.toFixed(1)}`
	].join(' · ');

/** "2.9PB 2.4/6.2": a color's Munsell notation, from its hex code. */
export const munsell = (code: string) => munsellNotation(munsellOf(linOf(code)));

/** The list as text, to paste or share. */
export const asText = (list: Kept[]) =>
	list
		.map((k) => {
			const color = `${k.hex.toUpperCase()}  ${describe(k)}  (${numbers(k)} · Munsell ${munsell(k.hex)})`;
			const r = k.recipe;
			return r ? `${color}\n  ${r.main}. ${r.line}, ${r.match.toLowerCase()}.` : color;
		})
		.join('\n');
