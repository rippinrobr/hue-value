import type brands from '../../../data/brands.json';

/** Everything a study can be made with. */
export type Medium =
	'oil' | 'water-mixable-oil' | 'acrylic' | 'gouache' | 'watercolor' | 'charcoal' | 'graphite';

/** A product line's id, such as artisan or gamblin. */
export type BrandId = keyof typeof brands;
/** 'custom' is a limited palette the painter saved; its tubes are in `StudySettings.saved`. */
export type PaletteId = 'mono' | 'zorn' | 'primary' | 'warmcool' | 'custom';
/** The palettes every study offers, as the account's settings name them. */
export type BuiltinPaletteId = Exclude<PaletteId, 'custom'>;
/** The built-in limited palettes. */
export type LimitedPaletteId = 'zorn' | 'primary' | 'warmcool';

export interface Paint {
	id: string;
	name: string;
	family: string;
	code: string;
	rgb: number[];
	s: number;
	label: string;
	pureL: number;
	hue: number;
	chroma: number;
	near: string | null;
	comp: string | null;
	/** Pigment codes and parts, or null when the color was set by hand. */
	recipe: [string, number][] | null;
	fav?: number;
	note?: string;
}

/** Anything the Kubelka–Munk model can mix: a paint from the catalog, or white. */
export interface Pigment {
	id: string;
	name: string;
	rgb: number[];
	s: number;
}
