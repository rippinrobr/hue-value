// A palette for colors read from the photo, as the worker sends it.
import type { RGB } from '@huevalue/color';
import { mixColors, type BrandId, type ColorMix } from '@huevalue/paints';

export interface SuggestRequest {
	/** Linear-light colors, as averaged from the photo. */
	colors: RGB[];
	brand: BrandId;
}

export interface PhotoPalette {
	/** Tube ids, the most used first. */
	tubes: string[];
	/** Each color's mix, in the order the colors were given. */
	mixes: ColorMix[];
}

export function suggestPalette({ colors, brand }: SuggestRequest): PhotoPalette {
	const { tubes, mixes } = mixColors(colors, brand);
	return { tubes: tubes.map((t) => t.id), mixes };
}
