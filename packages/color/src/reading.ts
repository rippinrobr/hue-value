// A color as painters talk about it: hue, value and chroma, measured from CIELAB.
import { labOf, linOfLab, LIN, type RGB } from './index';

export interface Reading {
	/** The Lab hue angle, 0 to 360: red near 30, yellow 90, green 150, blue 290. Null for a color
	 * too gray to have one. */
	hue: number | null;
	/** 0 black to 10 white. */
	value: number;
	/** 0 gray and up. Lab chroma over 5, which lands near Munsell's steps. */
	chroma: number;
}

/** Below this chroma, noise decides the hue, so a reading gives none. */
export const GRAY = 0.6;
const PER_STEP = 5;

export function readingOf(lin: ArrayLike<number>): Reading {
	const [L, a, b] = labOf(lin);
	const chroma = Math.hypot(a, b) / PER_STEP;
	const hue = (Math.atan2(b, a) * 180) / Math.PI;
	return {
		hue: chroma < GRAY ? null : (hue + 360) % 360,
		value: Math.max(0, Math.min(10, L / 10)),
		chroma
	};
}

/** The color at a hue, value and chroma in linear light, with the chroma brought down to the
 * strongest a screen can show there. */
export function colorAt(hue: number | null, value: number, chroma: number): RGB {
	const h = ((hue ?? 0) * Math.PI) / 180;
	const at = (c: number) =>
		linOfLab(value * 10, Math.cos(h) * c * PER_STEP, Math.sin(h) * c * PER_STEP);
	// linOfLab clips what the screen can't show, so a color that comes back changed didn't fit.
	const fits = (c: number) => {
		const back = readingOf(at(c));
		return Math.abs(back.value - value) < 0.1 && Math.abs(back.chroma - c) < 0.15;
	};
	const want = hue === null ? 0 : chroma;
	if (fits(want)) return at(want);
	let low = 0;
	let high = want;
	for (let i = 0; i < 12; i++) {
		const mid = (low + high) / 2;
		if (fits(mid)) low = mid;
		else high = mid;
	}
	return at(low);
}

/** The average color of a circle in an image's RGBA pixels, in linear light. Averaging the light
 * rather than the stored bytes is what squinting at the area does. Null when the circle misses
 * the image. */
export function averageArea(
	pixels: ArrayLike<number>,
	width: number,
	height: number,
	x: number,
	y: number,
	radius: number
): RGB | null {
	const r = Math.max(0.5, radius);
	const sum = [0, 0, 0];
	let n = 0;
	for (let py = Math.max(0, Math.floor(y - r)); py <= Math.min(height - 1, y + r); py++) {
		for (let px = Math.max(0, Math.floor(x - r)); px <= Math.min(width - 1, x + r); px++) {
			if ((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2 > r * r) continue;
			const i = (py * width + px) * 4;
			for (let c = 0; c < 3; c++) sum[c] += LIN[pixels[i + c]];
			n++;
		}
	}
	return n ? (sum.map((v) => v / n) as RGB) : null;
}

const HUES: [number, string][] = [
	[15, 'pinkish red'],
	[42, 'red'],
	[70, 'orange'],
	[84, 'yellow-orange'],
	[104, 'yellow'],
	[128, 'yellow-green'],
	[168, 'green'],
	[220, 'blue-green'],
	[308, 'blue'],
	[328, 'violet'],
	[345, 'magenta'],
	[360, 'pinkish red']
];

/** The hue in a word or two: "red", "yellow-green". */
export const hueName = (hue: number | null) =>
	hue === null ? 'gray' : (HUES.find(([upTo]) => hue < upTo) as [number, string])[1];

export const valueName = (value: number) =>
	value < 2
		? 'very dark'
		: value < 4
			? 'dark'
			: value < 6.5
				? 'middle'
				: value < 8.5
					? 'light'
					: 'very light';

export const chromaName = (chroma: number) =>
	chroma < GRAY
		? 'neutral'
		: chroma < 3
			? 'very muted'
			: chroma < 7
				? 'muted'
				: chroma < 12
					? 'strong'
					: 'very strong';
