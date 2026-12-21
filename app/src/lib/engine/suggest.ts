// A palette for colors read from the photo: the tubes, and how each color's mix will look.
import { labOf, linOfLab, type RGB } from '@huevalue/color';
import { BRANDS, suggestTubes, type BrandId, type Medium } from '@huevalue/paints';
import { MEDIA } from './media';

export interface SuggestRequest {
	/** Linear-light colors, as averaged from the photo. */
	colors: RGB[];
	brand: BrandId;
	med: Medium;
}

export interface PhotoPalette {
	/** Tube ids, the most used first. */
	tubes: string[];
	/** Each color's mix once dry, and how far off it is, in the order the colors were given. */
	mixes: { mix: RGB; err: number }[];
}

export function suggestPalette({ colors, brand, med }: SuggestRequest): PhotoPalette {
	const { wetShift, group } = MEDIA[med];
	const targets = colors.map((color) => {
		const [L, a, b] = labOf(color);
		// Mixed past the color by as much as the paint shifts drying.
		return {
			shift: Math.min(100, L + wetShift(L)) - L,
			wet: [Math.min(100, L + wetShift(L)), a, b]
		};
	});
	const { tubes, mixes } = suggestTubes(
		targets.map((t) => t.wet),
		BRANDS[brand].paints,
		group === 'transparent'
	);
	return {
		tubes: tubes.map((t) => t.id),
		mixes: mixes.map(({ mix, err }, i) => {
			const [L, a, b] = labOf(mix);
			return { mix: linOfLab(Math.max(0, L - targets[i].shift), a, b), err };
		})
	};
}

/** How well a color can be mixed, in a painter's words. Past 10 the recipes call it out of the
 * palette's reach too. */
export const matchName = (err: number) =>
	err <= 4 ? 'Close match' : err <= 10 ? 'A little off' : 'Out of reach, this is the nearest';
