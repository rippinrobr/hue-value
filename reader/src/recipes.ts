// Paint recipes for colors in the photo. Saved ones stay on the device.
import { hex, type RGB } from '@huevalue/color';
import {
	BRANDS,
	LINE_IDS,
	colorRecipe,
	matchName,
	type BrandId,
	type Medium
} from '@huevalue/paints';
import { loadList, save } from './stored';

export interface SavedRecipe {
	id: string;
	/** The photo's color, and its mix once dry. */
	hex: string;
	mix: string;
	/** "Winsor & Newton Artisan", as it was named when saved. */
	line: string;
	main: string;
	sub: string;
	match: string;
}

const KEY = 'color-reader.recipes';
const LINE_KEY = 'color-reader.line';

const isHex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const isRecipe = (r: unknown): r is SavedRecipe => {
	const s = r as SavedRecipe;
	return (
		isHex(s?.hex) &&
		isHex(s.mix) &&
		[s.id, s.line, s.main, s.sub, s.match].every((v) => typeof v === 'string')
	);
};

export const loadRecipes = () => loadList(KEY, isRecipe);
export const saveRecipes = (list: SavedRecipe[]) => save(KEY, list);

export function recipeFor(color: RGB, line: BrandId): Omit<SavedRecipe, 'id'> {
	const { mix, err, recipe } = colorRecipe(color, line);
	return {
		hex: hex(color),
		mix: hex(mix),
		line: BRANDS[line].brand,
		...recipe,
		match: matchName(err)
	};
}

const MEDIA: [Medium, string][] = [
	['water-mixable-oil', 'Water-mixable oil'],
	['oil', 'Oil'],
	['acrylic', 'Acrylic'],
	['gouache', 'Gouache'],
	['watercolor', 'Watercolor']
];

/** Every line, by medium. */
export const LINE_GROUPS = MEDIA.map(([medium, label]) => ({
	label,
	lines: LINE_IDS.filter((id) => BRANDS[id].medium === medium).map((id) => ({
		id,
		label: BRANDS[id].brand
	}))
}));

/** The line last used here. */
export function loadLine(): BrandId {
	let line: string | null = null;
	try {
		line = localStorage.getItem(LINE_KEY);
	} catch {
		// Starts from the first line.
	}
	return LINE_IDS.find((id) => id === line) ?? LINE_GROUPS[0].lines[0].id;
}

export function saveLine(line: BrandId) {
	try {
		localStorage.setItem(LINE_KEY, line);
	} catch {
		// Kept for this visit.
	}
}

/** The list as text, to paste or share. */
export const recipesAsText = (list: SavedRecipe[]) =>
	list.map((r) => `${r.hex.toUpperCase()}  ${r.main}\n${r.line}. ${r.match}.`).join('\n\n');
