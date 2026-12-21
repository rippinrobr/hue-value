// Finds the few tubes of a line that together mix a set of colors.
import { YfromL, labOf, lumY } from '../../color/src/index';
import { WHITE, mixN, solveRecipe, solveWashRecipe, washN } from './mixing';
import type { Paint, Pigment } from './types';
import type { RGB } from '../../color/src/index';

/** A palette holds 2 to 6 tubes. */
export const MIN_TUBES = 2;
export const MAX_TUBES = 6;

/** How much closer, summed over the colors, one more tube must bring the mixes to earn its
 * place. Lower gives bigger palettes; fewer tubes are easier to buy and to paint with. */
const WORTH_A_TUBE = 5;

/** The second paint's share in the pairs tried. The final recipes are solved exactly. */
const SHARES = [0, 0.05, 0.15, 0.35, 0.65, 0.85, 0.95, 1];

/** Differences as solveRecipe counts them, with lightness a little ahead of hue. */
const distance = (lin: RGB, t: readonly number[]) => {
	const [L, a, b] = labOf(lin);
	return Math.hypot(1.4 * (L - t[0]), a - t[1], b - t[2]);
};

/** How close two paints get to a color, with white, or as a wash over the paper. */
function pairDistance(a: Paint, b: Paint, target: readonly number[], washes: boolean) {
	const Y = YfromL(target[0]);
	const comps: Pigment[] = washes ? [a, b] : [a, b, WHITE];
	let best = Infinity;
	for (const share of a === b ? [0] : SHARES) {
		// More paint is darker, so halving finds the amount with the color's lightness.
		const at = (c: number) =>
			washes
				? washN(comps, [1 - share, share], c)
				: mixN(comps, [c * (1 - share), c * share, 1 - c]);
		let lo = 0;
		let hi = 1;
		// Paint against white bunches up near zero, where tinting strength does its work.
		const paint = (v: number) => (washes ? v : v * v * v);
		for (let i = 0; i < 9; i++) {
			const mid = (lo + hi) / 2;
			if (lumY(at(paint(mid))) > Y) lo = mid;
			else hi = mid;
		}
		best = Math.min(best, distance(at(paint(hi)), target));
	}
	return best;
}

export interface Suggestion {
	/** 2 to 6 tubes, the most used first. */
	tubes: Paint[];
	/** Each color's mix from those tubes, in the order the colors were given. */
	mixes: SolvedMix[];
}

export interface SolvedMix {
	mix: RGB;
	err: number;
	/** What it's mixed from, white included, and each one's share. */
	comps: Pigment[];
	w: number[];
	/** The wash's strength, for washes only. */
	c?: number;
}

function solveMix(target: readonly number[], tubes: Paint[], washes: boolean): SolvedMix {
	const comps: Pigment[] = washes ? tubes : [...tubes, WHITE];
	const r: { w: number[]; mix: RGB; err: number; c?: number } = washes
		? solveWashRecipe([...target], comps)
		: solveRecipe([...target], comps, true);
	return { mix: r.mix, err: r.err, comps, w: r.w, c: r.c };
}

/**
 * The smallest set of tubes that mixes these colors about as well as the line can. `targets` are
 * Lab colors as the wet mix should look. Most good mixes at the easel are two paints and white,
 * so every pair is scored against every color, then the set whose pairs cover the colors best is
 * grown a tube at a time, swapping out any that a newcomer makes second best.
 */
export function suggestTubes(
	targets: readonly (readonly number[])[],
	paints: Paint[],
	washes = false
): Suggestion {
	const n = paints.length;
	const scores = targets.map((target) => {
		const table = new Float32Array(n * n);
		for (let i = 0; i < n; i++) {
			for (let j = i; j < n; j++) {
				table[i * n + j] = table[j * n + i] = pairDistance(paints[i], paints[j], target, washes);
			}
		}
		return table;
	});
	const total = (set: number[]) => {
		let sum = 0;
		for (const table of scores) {
			let best = Infinity;
			for (const i of set) for (const j of set) best = Math.min(best, table[i * n + j]);
			sum += best;
		}
		return sum;
	};

	/** The best set of this size reached from a smaller one. */
	const grow = (from: number[], size: number) => {
		const set = [...from];
		const place = (k: number) => {
			let best = Infinity;
			let pick = set[k];
			for (let i = 0; i < n; i++) {
				if (set.includes(i) && set[k] !== i) continue;
				const trial = [...set];
				trial[k] = i;
				const t = total(trial);
				if (t < best - 1e-6) {
					best = t;
					pick = i;
				}
			}
			set[k] = pick;
			return best;
		};
		while (set.length < size) place(set.length);
		let best = total(set);
		for (let round = 0; round < 8; round++) {
			const before = best;
			for (let k = 0; k < set.length; k++) best = place(k);
			if (best > before - 1e-6) break;
		}
		return { set, total: best };
	};

	// The first pair is found outright, over every pair, since the rest grows from it.
	let start = [0, 1];
	let least = Infinity;
	for (let i = 0; i < n; i++) {
		for (let j = i + 1; j < n; j++) {
			const t = total([i, j]);
			if (t < least) [least, start] = [t, [i, j]];
		}
	}
	let chosen = { set: start, total: least };
	let latest = chosen;
	for (let size = MIN_TUBES + 1; size <= Math.min(MAX_TUBES, n); size++) {
		latest = grow(latest.set, size);
		// Two more tubes can be worth it when one alone isn't, so growing carries on past a miss.
		if (latest.total < chosen.total - WORTH_A_TUBE * (size - chosen.set.length)) chosen = latest;
	}

	const tubes = chosen.set.map((i) => paints[i]);
	const used = tubes.map(() => 0);
	const mixes = targets.map((target) => {
		const mix = solveMix(target, tubes, washes);
		tubes.forEach((_, i) => (used[i] += mix.w[i] ?? 0));
		return mix;
	});
	const order = tubes.map((_, i) => i).sort((x, y) => used[y] - used[x]);
	return { tubes: order.map((i) => tubes[i]), mixes };
}
