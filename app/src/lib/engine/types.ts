import type { RGB } from '@huevalue/color';
import type { BrandId, Medium, PaletteId, Pigment } from '@huevalue/paints';

export type { RGB };
export type {
	BrandId,
	BuiltinPaletteId,
	LimitedPaletteId,
	Paint,
	PaletteId,
	Pigment
} from '@huevalue/paints';

export type Darks = 'near' | 'comp';
export type Contrast = 'soft' | 'natural' | 'punchy' | 'bold';
export type Key = 'darker' | 'natural' | 'brighter';
export type ToneMode = 'fit' | 'even';

export type MapView = 'photo' | 'values' | 'map';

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
