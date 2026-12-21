// Kubelka–Munk paint mixing and the recipe solvers.
import { YfromL, ks, labOf, lumY, rFromKs } from '../../color/src/index';
import type { RGB } from '../../color/src/index';
import type { Pigment } from './types';

export const WHITE = { name: 'Titanium White', rgb: [0.9, 0.9, 0.885], s: 1, id: 'white' };

const channels = (f: (i: number) => number): RGB => [f(0), f(1), f(2)];

/** A paint mixed with white, c being the paint's share by volume. */
export function mix(c: number, p: Pigment): RGB {
	return channels((i) => {
		const kd = ks(p.rgb[i]);
		const kw = ks(WHITE.rgb[i]);
		const w = c * p.s;
		const u = 1 - c;
		return rFromKs((w * kd + u * kw) / (w + u));
	});
}

export function solve(targetY: number, p: Pigment): { c: number; lim: 'white' | 'dark' | null } {
	const yW = lumY(mix(0, p));
	const yD = lumY(mix(1, p));
	if (targetY >= yW) return { c: 0, lim: 'white' };
	if (targetY <= yD) return { c: 1, lim: 'dark' };
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 50; i++) {
		const m = (lo + hi) / 2;
		if (lumY(mix(m, p)) > targetY) lo = m;
		else hi = m;
	}
	return { c: (lo + hi) / 2, lim: null };
}

/** Two paints and no white, d being b's share. */
export function mix2(d: number, a: Pigment, b: Pigment): RGB {
	return channels((i) => {
		const wa = (1 - d) * a.s;
		const wb = d * b.s;
		return rFromKs((wa * ks(a.rgb[i]) + wb * ks(b.rgb[i])) / (wa + wb));
	});
}

/** How much of b deepens a to a lightness. A watercolor passes `wash2`, its full-strength wash. */
export function solveDeep(targetY: number, a: Pigment, b: Pigment, at = mix2): number {
	let best = 0;
	let bd = 1e9;
	for (let d = 0; d <= 0.6001; d += 0.005) {
		const e = Math.abs(lumY(at(d, a, b)) - targetY);
		if (e < bd) {
			bd = e;
			best = d;
		}
	}
	return best;
}

/** Any number of paints, by volume. */
export function mixN(comps: Pigment[], w: number[]): RGB {
	let S = 0;
	const K = [0, 0, 0];
	for (let j = 0; j < comps.length; j++) {
		if (!(w[j] > 0)) continue;
		const e = w[j] * comps[j].s;
		S += e;
		for (let i = 0; i < 3; i++) K[i] += e * ks(comps[j].rgb[i]);
	}
	return channels((i) => rFromKs(K[i] / S));
}

// Value errors matter most to a painter, so lightness counts a little more than hue.
function dE(lin: RGB, t: number[]) {
	const l = labOf(lin);
	return Math.hypot(1.4 * (l[0] - t[0]), l[1] - t[1], l[2] - t[2]);
}

/** Shares to try for a paint the coarse search left out. Strong pigments tint white at well under
 * 1%, so a pale color needs these. */
const TRACES = [0.0003, 0.001, 0.003];

/** `fine` finds pale tints, for colors read from a photo. Studies don't use it yet: their golden
 * cases were approved without it. */
export function solveRecipe(target: number[], comps: Pigment[], fine = false) {
	const m = comps.length;
	const T = 12;
	const w: number[] = new Array(m).fill(0);
	let best: number[] = [];
	let be = 1e9;
	const search = (j: number, left: number) => {
		if (j === m - 1) {
			w[j] = left;
			if (!w.some((v) => v)) return;
			const e = dE(mixN(comps, w), target);
			if (e < be) {
				be = e;
				best = w.slice();
			}
			return;
		}
		for (let v = 0; v <= left; v++) {
			w[j] = v;
			search(j + 1, left - v);
		}
	};
	search(0, T);
	let cur = best.map((v) => v / T);
	const steps = [0, 0.5, 0.75, 0.9, 1.1, 1.3, 1.8, 3];
	for (let it = 0; it < 60; it++) {
		let improved = false;
		for (let j = 0; j < m; j++) {
			const attempt = (share: number) => {
				const t = cur.slice();
				t[j] = share;
				if (!t.some((v) => v > 0)) return;
				const e = dE(mixN(comps, t), target);
				if (e < be - 1e-6) {
					be = e;
					cur = t;
					improved = true;
				}
			};
			if (fine && cur[j] === 0) TRACES.forEach(attempt);
			for (const f of steps) attempt(cur[j] === 0 ? (f > 1 ? 0.01 : 0) : cur[j] * f);
		}
		if (!improved) break;
	}
	const norm = (a: number[]) => {
		const s = a.reduce((x, y) => x + y, 0);
		return a.map((v) => v / s);
	};
	cur = norm(cur);
	// Drop specks that barely change the mix: fewer paints is easier at the easel.
	// In a pale tint the specks are the color, so there they go only when it hardly shows.
	const spare = fine ? 0.5 : 1.5;
	for (let j = 0; j < m; j++) {
		if (cur[j] > 0 && cur[j] < 0.03) {
			const t = norm(cur.map((v, k) => (k === j ? 0 : v)));
			const e = dE(mixN(comps, t), target);
			if (e < be + spare) {
				cur = t;
				be = e;
			}
		}
	}
	return { w: cur, err: be, mix: mixN(comps, cur) };
}

// Watercolor: no white paint. A wash is a transparent layer of paint over the paper, and its
// strength, how much paint is in the water, sets how much of the paper shows through.

/** Watercolor paper: the lightest a watercolor can be. */
export const PAPER = { name: 'Paper', rgb: [0.86, 0.86, 0.83], s: 1, id: 'paper' };

/** How deep a full-strength wash is, in units of a paint's scattering. Set so full-strength
 * washes land near published watercolor value scales: ultramarine about value 3, phthalo blue
 * and dioxazine under 2, burnt sienna about 4.5, lemon yellow close to the paper. Opaque earths
 * such as yellow ochre come out a little light. A starting point, to be checked against
 * painted value scales. */
const FULL_WASH = 0.3;

/** Kubelka–Munk reflectance of a layer with absorption-to-scattering ratio k and scattering
 * depth sx, over a ground of reflectance rg. */
function overGround(k: number, sx: number, rg: number) {
	if (sx <= 0) return rg;
	const a = 1 + k;
	const b = Math.sqrt(k * k + 2 * k);
	if (b < 1e-9) return rg;
	const coth = 1 / Math.tanh(b * sx);
	return (1 - rg * (a - b * coth)) / (a - rg + b * coth);
}

/** Any number of paints, by volume, as a wash of strength c (0 to 1) over the paper. */
export function washN(comps: Pigment[], w: number[], c: number): RGB {
	let S = 0;
	let total = 0;
	const K = [0, 0, 0];
	for (let j = 0; j < comps.length; j++) {
		if (!(w[j] > 0)) continue;
		const e = w[j] * comps[j].s;
		S += e;
		total += w[j];
		for (let i = 0; i < 3; i++) K[i] += e * ks(comps[j].rgb[i]);
	}
	if (!(S > 0) || !(c > 0)) return [PAPER.rgb[0], PAPER.rgb[1], PAPER.rgb[2]];
	const depth = c * FULL_WASH * (S / total);
	return channels((i) => overGround(K[i] / S, depth, PAPER.rgb[i]));
}

/** One paint as a wash of strength c over the paper. */
export const wash = (c: number, p: Pigment): RGB => washN([p], [1], c);

/** The wash strength that reaches a lightness. 'paper' when the paper itself is light enough;
 * 'dark' when even the strongest wash isn't dark enough. */
export function solveWash(
	targetY: number,
	p: Pigment
): { c: number; lim: 'paper' | 'dark' | null } {
	if (targetY >= lumY(PAPER.rgb)) return { c: 0, lim: 'paper' };
	if (targetY <= lumY(wash(1, p))) return { c: 1, lim: 'dark' };
	return { c: strengthFor(targetY, (c) => wash(c, p)), lim: null };
}

/** Bisects for the strength whose wash has the target luminance; lighter washes are weaker. */
function strengthFor(targetY: number, at: (c: number) => RGB) {
	let lo = 0;
	let hi = 1;
	for (let i = 0; i < 30; i++) {
		const m = (lo + hi) / 2;
		if (lumY(at(m)) > targetY) lo = m;
		else hi = m;
	}
	return (lo + hi) / 2;
}

/** Two paints at full strength, d being b's share: the deepened darks of a one-color wash. */
export const wash2 = (d: number, a: Pigment, b: Pigment): RGB => washN([a, b], [1 - d, d], 1);

/** The closest a watercolor palette gets to a color: which paints, in what parts, and how
 * strong a wash. The paper is the white, so no white paint is used. */
export function solveWashRecipe(target: number[], comps: Pigment[]) {
	const paperL = labOf(PAPER.rgb)[0];
	if (target[0] >= paperL - 0.5) {
		return {
			w: comps.map(() => 0),
			c: 0,
			err: dE(PAPER.rgb as RGB, target),
			mix: [PAPER.rgb[0], PAPER.rgb[1], PAPER.rgb[2]] as RGB
		};
	}
	const Y = YfromL(target[0]);
	const fit = (w: number[]) => {
		const full = lumY(washN(comps, w, 1));
		const c = Y <= full ? 1 : strengthFor(Y, (s) => washN(comps, w, s));
		const mix = washN(comps, w, c);
		return { c, mix, e: dE(mix, target) };
	};
	const m = comps.length;
	const T = m > 4 ? 6 : m > 3 ? 8 : 12;
	const w: number[] = new Array(m).fill(0);
	let best: number[] = [];
	let be = 1e9;
	const search = (j: number, left: number) => {
		if (j === m - 1) {
			w[j] = left;
			if (!w.some((v) => v)) return;
			const { e } = fit(w);
			if (e < be) {
				be = e;
				best = w.slice();
			}
			return;
		}
		for (let v = 0; v <= left; v++) {
			w[j] = v;
			search(j + 1, left - v);
		}
	};
	search(0, T);
	let cur = best.map((v) => v / T);
	const steps = [0, 0.5, 0.75, 0.9, 1.1, 1.3, 1.8, 3];
	for (let it = 0; it < 40; it++) {
		let improved = false;
		for (let j = 0; j < m; j++) {
			for (const f of steps) {
				const t = cur.slice();
				t[j] = cur[j] === 0 ? (f > 1 ? 0.01 : 0) : cur[j] * f;
				if (!t.some((v) => v > 0)) continue;
				const { e } = fit(t);
				if (e < be - 1e-6) {
					be = e;
					cur = t;
					improved = true;
				}
			}
		}
		if (!improved) break;
	}
	const norm = (a: number[]) => {
		const s = a.reduce((x, y) => x + y, 0);
		return a.map((v) => v / s);
	};
	cur = norm(cur);
	// Drop specks that barely change the wash: fewer paints is easier at the easel.
	for (let j = 0; j < m; j++) {
		if (cur[j] > 0 && cur[j] < 0.03) {
			const t = norm(cur.map((v, k) => (k === j ? 0 : v)));
			const { e } = fit(t);
			if (e < be + 1.5) {
				cur = t;
				be = e;
			}
		}
	}
	const { c, mix } = fit(cur);
	return { w: cur, c, err: be, mix };
}
