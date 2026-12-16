export type RGB = [number, number, number];
import type brands from '../../../../data/brands.json';

/** A product line's id, such as artisan or gamblin. */
export type BrandId = keyof typeof brands;
/** 'custom' is a limited palette the painter saved; its tubes are in `StudySettings.saved`. */
export type PaletteId = 'mono' | 'zorn' | 'primary' | 'warmcool' | 'custom';
/** The palettes every study offers, as the account's settings name them. */
export type BuiltinPaletteId = Exclude<PaletteId, 'custom'>;
/** The built-in limited palettes. */
export type LimitedPaletteId = 'zorn' | 'primary' | 'warmcool';
export type Darks = 'near' | 'comp';
export type Contrast = 'soft' | 'natural' | 'punchy' | 'bold';
export type Key = 'darker' | 'natural' | 'brighter';
export type ToneMode = 'fit' | 'even';
import type { Medium } from './media';

export type MapView = 'photo' | 'values' | 'map';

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

/**
 * A palette the painter saved, as a study uses it. A one-color one keeps its main tube in
 * `pig` and names its own darkener and partner; a limited one (palette 'custom') lists its
 * tubes. Either way the study's brand is the palette's.
 */
export interface SavedPalette {
	id: string;
	name: string;
	/** Every tube, main first. */
	tubes: string[];
	/** One color only: the tubes that deepen the darks, or null for none. */
	near?: string | null;
	comp?: string | null;
}

export interface StudySettings {
	palette: PaletteId;
	/** A saved palette in use, or absent for the built-in ones. */
	saved?: SavedPalette | null;
	nColors: number;
	darks: Darks;
	contrast: Contrast;
	key: Key;
	lift: number;
	brand: BrandId;
	n: number;
	mode: ToneMode;
	pig: string;
	med: Medium;
	show: MapView;
	label: string;
}

export const DEFAULT_SETTINGS: StudySettings = {
	palette: 'mono',
	nColors: 8,
	darks: 'near',
	contrast: 'natural',
	key: 'natural',
	lift: 12,
	brand: 'artisan',
	n: 5,
	mode: 'fit',
	pig: 'blue',
	med: 'water-mixable-oil',
	show: 'values',
	label: 'Example still life'
};

export interface DarkVariant {
	deep: number;
	mix: RGB;
	partner: string | null;
	short: boolean;
}

/** One tone or color group. Monochrome and limited palettes fill in different fields. */
export interface Zone {
	L: number;
	area: number;
	mix: RGB;
	// monochrome
	/** How much paint: its share by volume against white, or for watercolor the wash strength,
	 * 0 to 1. Watercolor limited palettes set it too. */
	c?: number;
	/** 'white' or 'paper': the lightest tone, no paint. 'dark': the paint can't reach it. */
	lim?: 'white' | 'paper' | 'dark' | null;
	deep?: number;
	partner?: string | null;
	short?: boolean;
	v?: Record<Darks, DarkVariant>;
	// limited palettes
	a?: number;
	b?: number;
	target?: RGB;
	comps?: Pigment[];
	w?: number[];
	err?: number;
}

/** The photo as lightness and color channels, plus the brighten-area mask. */
export interface ImageChannels {
	width: number;
	height: number;
	Lraw: Float32Array;
	Araw: Float32Array;
	Braw: Float32Array;
	mask: Float32Array;
}

/** What the screens keep once the worker holds the channels. */
export type PhotoMask = Pick<ImageChannels, 'width' | 'height' | 'mask'>;

export interface Study {
	zones: Zone[];
	assign: Uint8Array;
	/** The same groups drawn over a sharper copy of the photo, for the screen only.
	 * Recipes and the painting sheet always come from `assign`. */
	sharp?: SharpMap;
}

export interface SharpMap {
	width: number;
	height: number;
	assign: Uint8Array;
}

export interface Recipe {
	main: string;
	sub: string;
}

export interface PaintListItem {
	chip: string;
	/** The full name, for the sheet: "Winsor & Newton Artisan French Ultramarine (PB29)". */
	name: string;
	/** The paint's own name, as the recipes say it: "French Ultramarine". Paints only. */
	label?: string;
	desc: string;
}
