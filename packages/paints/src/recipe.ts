// Recipes in words, and the tubes and recipe for colors read from a photo.
import { labOf, linOfLab, type RGB } from '../../color/src/index';
import { BRANDS } from './catalog';
import { WET_SHIFT } from './drying';
import { nice, parts } from './parts';
import { suggestTubes } from './suggest';
import type { BrandId, Paint, Pigment } from './types';

/** A recipe's line, and the smaller line under it. */
export interface RecipeWords {
	main: string;
	sub: string;
}

/** How strong a wash is, in the words painters use for it, from the palest to paint with
 * barely any water. The bounds are wash strengths from the model. */
const STRENGTHS: [number, string, string][] = [
	[0.06, 'very pale wash', 'Like weak tea: a touch of paint in a lot of water.'],
	[0.15, 'pale wash', 'Like tea: a little paint in plenty of water.'],
	[0.35, 'medium wash', 'Like milk: paint and water in about equal measure.'],
	[0.7, 'strong wash', 'Like cream: more paint than water.'],
	[Infinity, 'full strength', 'Like butter: paint with barely any water.']
];

export function washStrength(c: number) {
	const [, name, like] = STRENGTHS.find(([upTo]) => c < upTo) as [number, string, string];
	return { name, like };
}

export const PAPER_RECIPE: RecipeWords = {
	main: 'Leave the paper white',
	sub: 'Lightest tone. No paint: the paper is your white.'
};

const and = (a: string[]) =>
	a.length < 2 ? a[0] : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

/** Paints in their shares as a recipe: "2 parts Burnt Sienna : 1 part white". A wash gives its
 * strength too, 0 for bare paper. Shares under `least` go unsaid. */
export function mixtureText(
	comps: Pigment[],
	weights: number[],
	wash?: number,
	least = 0.001
): RecipeWords {
	if (wash === 0) return PAPER_RECIPE;
	const items = comps.map((c, j) => ({ c, w: weights[j] })).filter((x) => x.w > least);
	const nm = (x: { c: Pigment }) => (x.c.id === 'white' ? 'white' : x.c.name);
	const strength = wash === undefined ? null : washStrength(wash);
	if (items.length === 1) {
		if (strength) return { main: `${items[0].c.name}, ${strength.name}`, sub: strength.like };
		return {
			main: items[0].c.id === 'white' ? 'Titanium White only' : `${items[0].c.name} only`,
			sub: 'Straight from the tube.'
		};
	}
	items.sort((a, b) => +(a.c.id === 'white') - +(b.c.id === 'white') || b.w - a.w);
	const maxW = Math.max(...items.map((x) => x.w));
	const main = items.filter((x) => x.w >= maxW / 25);
	const touch = items.filter((x) => x.w < maxW / 25);
	const base = Math.min(...main.map((x) => x.w));
	let text =
		main.length === 1
			? nm(main[0]).replace(/^white$/, 'Titanium White')
			: main.map((x) => `${parts(nice(x.w / base))} ${nm(x)}`).join(' : ');
	if (touch.length) text += ` + a touch of ${and(touch.map(nm))}`;
	const pc = (v: number) => (v < 0.01 ? 'under 1%' : `${Math.round(v * 100)}%`);
	const shares = `${items.map((x) => `${x.c.id === 'white' ? 'White' : x.c.name} ${pc(x.w)}`).join(', ')} by volume`;
	if (strength)
		return { main: `${text}, ${strength.name}`, sub: `${strength.like} Paints ${shares}.` };
	return { main: text, sub: shares };
}

/** How well a color can be mixed, in a painter's words. Past 10 the recipes call it out of the
 * palette's reach too. */
export const matchName = (err: number) =>
	err <= 4 ? 'Close match' : err <= 10 ? 'A little off' : 'Out of reach, this is the nearest';

export interface ColorMix {
	/** The mix once dry, and how far off it is. */
	mix: RGB;
	err: number;
	recipe: RecipeWords;
}

/** The few tubes of a line that mix these linear-light colors, the most used first, and each
 * color's recipe from them, in the order the colors were given. */
export function mixColors(
	colors: readonly RGB[],
	brand: BrandId
): { tubes: Paint[]; mixes: ColorMix[] } {
	const { medium, paints } = BRANDS[brand];
	const targets = colors.map((color) => {
		const [L, a, b] = labOf(color);
		// Mixed past the color by as much as the paint shifts drying.
		const wet = Math.min(100, L + WET_SHIFT[medium](L));
		return { shift: wet - L, lab: [wet, a, b] };
	});
	const { tubes, mixes } = suggestTubes(
		targets.map((t) => t.lab),
		paints,
		medium === 'watercolor'
	);
	return {
		tubes,
		mixes: mixes.map(({ mix, err, comps, w, c }, i) => {
			const [L, a, b] = labOf(mix);
			return {
				mix: linOfLab(Math.max(0, L - targets[i].shift), a, b),
				err,
				recipe: mixtureText(comps, w, c, 0)
			};
		})
	};
}

/** How to mix one color from a line: its best two tubes, with white or water. */
export const colorRecipe = (color: RGB, brand: BrandId): ColorMix =>
	mixColors([color], brand).mixes[0];
