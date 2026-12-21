// Munsell notation, "5PB 2.4/5.6", from RIT's renotation of the Munsell chips. Value comes from
// luminance by ASTM D1535. Hue and chroma are read between the chips at the two values either
// side, around Illuminant C, as the renotation was measured.
import planes from '../../../data/munsell.json';

type Plane = [number, number, number][][];
const PLANES = planes as Plane[];

const FAMILIES = ['R', 'YR', 'Y', 'GY', 'G', 'BG', 'B', 'PB', 'P', 'RP'];
/** Illuminant C, the renotation's white. */
const WHITE = [0.31006, 0.31616];

export interface Munsell {
	/** 0 to 100 around the circle, 0 being 10RP. Null for a neutral. */
	hue: number | null;
	value: number;
	chroma: number;
}

/** ASTM D1535: luminance, 0 to 100, at a Munsell value. */
const yOfValue = (V: number) =>
	V * (1.1914 + V * (-0.22533 + V * (0.23352 + V * (-0.020484 + V * 0.00081939))));

/** The Munsell value for a luminance from 0 to 100. */
export function munsellValue(Y: number) {
	let low = 0;
	let high = 10;
	for (let i = 0; i < 40; i++) {
		const mid = (low + high) / 2;
		if (yOfValue(mid) < Y) low = mid;
		else high = mid;
	}
	return (low + high) / 2;
}

const polar = (x: number, y: number) => ({
	angle: Math.atan2(y - WHITE[1], x - WHITE[0]),
	radius: Math.hypot(x - WHITE[0], y - WHITE[1])
});

/** Where one hue's chips reach a distance from the white: their chroma there, and direction. */
function alongHue(chips: [number, number, number][], radius: number) {
	let previous = { chroma: 0, radius: 0, angle: polar(chips[0][1], chips[0][2]).angle };
	for (let i = 0; i < chips.length; i++) {
		const [chroma, x, y] = chips[i];
		const here = { chroma, ...polar(x, y) };
		if (here.radius >= radius || i === chips.length - 1) {
			// Past the strongest chip, the last step carries on.
			const t = (radius - previous.radius) / (here.radius - previous.radius || 1);
			const turn = Math.atan2(
				Math.sin(here.angle - previous.angle),
				Math.cos(here.angle - previous.angle)
			);
			return {
				chroma: previous.chroma + t * (here.chroma - previous.chroma),
				angle: previous.angle + Math.max(0, Math.min(1, t)) * turn
			};
		}
		previous = here;
	}
	throw new Error('No chips');
}

/** Hue and chroma at one of the renotation's values. */
function onPlane(plane: Plane, x: number, y: number) {
	const { angle, radius } = polar(x, y);
	if (radius < 1e-6) return { hue: 0, chroma: 0 };
	const at = plane.map((chips) => alongHue(chips, radius));
	// The hues run counterclockwise, so each one's direction is unwound past the one before.
	const angles: number[] = [];
	for (const { angle: a } of at) {
		const before = angles.length ? angles[angles.length - 1] : a;
		angles.push(before + ((((a - before) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)));
	}
	const turn = (a: number) => a - 2 * Math.PI * Math.floor((a - angles[0]) / (2 * Math.PI));
	const target = turn(angle);
	const n = at.length;
	for (let k = 0; k < n; k++) {
		const from = angles[k];
		const to = k + 1 < n ? angles[k + 1] : angles[0] + 2 * Math.PI;
		if (target >= from && target <= to) {
			const t = (target - from) / (to - from || 1);
			const next = at[(k + 1) % n];
			return { hue: 2.5 * (k + 1 + t), chroma: at[k].chroma + t * (next.chroma - at[k].chroma) };
		}
	}
	return { hue: 2.5, chroma: at[0].chroma };
}

/** Below this chroma, a color is written as a neutral. */
const NEUTRAL = 0.5;

/** A color's Munsell hue, value and chroma from its x, y under Illuminant C and its luminance
 * from 0 to 100. */
export function munsellOfxyY(x: number, y: number, Y: number): Munsell {
	const value = munsellValue(Y);
	// Below 1 and above 9 the nearest value's chips stand in.
	const v = Math.max(1, Math.min(9, value));
	const low = Math.floor(v);
	const high = Math.min(9, low + 1);
	const a = onPlane(PLANES[low - 1], x, y);
	const b = onPlane(PLANES[high - 1], x, y);
	const t = v - low;
	const chroma = a.chroma + t * (b.chroma - a.chroma);
	// Round the circle by the shorter way.
	const gap = ((((b.hue - a.hue) % 100) + 150) % 100) - 50;
	const hue = (((a.hue + t * gap) % 100) + 100) % 100;
	return chroma < NEUTRAL ? { hue: null, value, chroma: 0 } : { hue, value, chroma };
}

/** Linear sRGB (D65) to XYZ, then Bradford to Illuminant C. */
const TO_C = [
	[0.4181768, 0.3676586, 0.1949371],
	[0.21449, 0.7090596, 0.0764513],
	[0.0210619, 0.1260243, 1.0354191]
];

/** A linear-light color's Munsell hue, value and chroma. */
export function munsellOf(lin: ArrayLike<number>): Munsell {
	const [X, Y, Z] = TO_C.map((row) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]);
	const sum = X + Y + Z;
	if (sum <= 0) return { hue: null, value: 0, chroma: 0 };
	return munsellOfxyY(X / sum, Y / sum, Y * 100);
}

const one = (n: number) => String(Math.round(n * 10) / 10);

/** "5PB 2.4/5.6", or "N 5/" for a neutral. */
export function munsellNotation({ hue, value, chroma }: Munsell) {
	if (hue === null) return `N ${one(value)}/`;
	// 0 is 10RP: each family runs from just past 0 to 10.
	let step = Math.round(hue * 10) / 10;
	if (step <= 0) step += 100;
	const family = Math.ceil(step / 10) - 1;
	return `${one(step - family * 10)}${FAMILIES[family]} ${one(value)}/${one(chroma)}`;
}
