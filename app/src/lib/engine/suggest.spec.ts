import { describe, expect, it } from 'vitest';
import { LIN, labOf, type RGB } from '@huevalue/color';
import {
	LINE_IDS,
	MAX_TUBES,
	MIN_TUBES,
	colorRecipe,
	matchName,
	mixColors
} from '@huevalue/paints';
import { MEDIA } from './media';
import { suggestPalette } from './suggest';

const lin = (code: string) => [1, 3, 5].map((i) => LIN[parseInt(code.slice(i, i + 2), 16)]) as RGB;
const STILL_LIFE = ['#818c82', '#f3a36a', '#27408a', '#c9a93a', '#7a4f33'].map(lin);
const PORTRAIT = ['#e8c4a8', '#b98a6c', '#5d2c26', '#8c4a3a', '#4d5a68', '#2b2a2e'].map(lin);

describe('a palette from a photo’s colors', () => {
	it('mixes a still life and a portrait well in every line', { timeout: 60_000 }, () => {
		for (const brand of LINE_IDS) {
			for (const colors of [STILL_LIFE, PORTRAIT]) {
				const { tubes, mixes } = suggestPalette({ colors, brand });
				expect(tubes.length).toBeGreaterThanOrEqual(MIN_TUBES);
				expect(tubes.length).toBeLessThanOrEqual(MAX_TUBES);
				expect(new Set(tubes).size).toBe(tubes.length);
				expect(mixes).toHaveLength(colors.length);
				const mean = mixes.reduce((sum, m) => sum + m.err, 0) / mixes.length;
				expect(mean, `${brand}: ${tubes.join(', ')}`).toBeLessThan(5);
			}
		}
	});

	it('says when a color is stronger than paint can be', () => {
		const { mixes } = suggestPalette({
			colors: [lin('#0050ff'), lin('#b98a6c')],
			brand: 'artisan'
		});
		expect(matchName(mixes[0].err)).toMatch(/^Out of reach/);
		expect(matchName(mixes[1].err)).toBe('Close match');
	});

	it('shows acrylic as it dries, not as it’s mixed', () => {
		const color = lin('#8c6a50');
		const { mixes } = suggestPalette({
			colors: [color, lin('#c0b0a0')],
			brand: 'wn-acrylic'
		});
		expect(MEDIA.acrylic.wetShift(50)).toBeGreaterThan(0);
		expect(Math.abs(labOf(mixes[0].mix)[0] - labOf(color)[0])).toBeLessThan(2);
	});
});

describe('a recipe for one color', () => {
	it('mixes earth, skin and leaf colors closely in every line', { timeout: 60_000 }, () => {
		for (const brand of LINE_IDS) {
			for (const code of ['#4d5a68', '#e8c4a8', '#7a4f33', '#5f7a3a']) {
				const { err, recipe } = colorRecipe(lin(code), brand);
				expect(err, `${brand} ${code}: ${recipe.main}`).toBeLessThan(4);
			}
		}
	});

	it('tints white with a trace of a strong paint for a pale color', () => {
		for (const brand of ['artisan', 'rembrandt', 'gamblin'] as const) {
			const { err, recipe } = colorRecipe(lin('#d8e0e8'), brand);
			expect(err, `${brand}: ${recipe.main}`).toBeLessThan(4);
			expect(recipe.main).not.toBe('Titanium White only');
		}
	});

	it('names the paints in parts with white, or as a wash', () => {
		expect(colorRecipe(lin('#e8c4a8'), 'artisan').recipe.main).toMatch(/^Parts: .*white/);
		const wash = colorRecipe(lin('#e8c4a8'), 'cotman').recipe;
		expect(wash.main).toMatch(/wash/);
		expect(wash.main).not.toContain('white');
		expect(colorRecipe(lin('#ffffff'), 'cotman').recipe.main).toBe('Leave the paper white');
	});

	it('uses two tubes', () => {
		expect(mixColors([lin('#8c1420')], 'artisan').tubes).toHaveLength(2);
	});
});
