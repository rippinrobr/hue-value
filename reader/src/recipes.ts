// Paint recipes for colors in the photo.
import { hex, type RGB } from '@huevalue/color';
import {
	BRANDS,
	LINE_IDS,
	colorRecipe,
	matchName,
	type BrandId,
	type Medium
} from '@huevalue/paints';

export interface PaintRecipe {
	/** The photo's color, and its mix once dry. */
	hex: string;
	mix: string;
	/** "Winsor & Newton Artisan", as it was named when kept. */
	line: string;
	main: string;
	sub: string;
	match: string;
}

const LINE_KEY = 'color-reader.line';

export function recipeFor(color: RGB, line: BrandId): PaintRecipe {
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
