// The watercolor wash model: paint thinned with water over the paper, with no white paint.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { analyze, imageChannels } from './analysis';
import { requirePaint } from './catalog';
import { LfromY, labOf, lumY } from './color';
import { MEDIA } from './media';
import { PAPER, solveWash, solveWashRecipe, wash, washN } from './mixing';
import { DEFAULT_SETTINGS, type StudySettings } from './types';

// No watercolor line yet, so the tests borrow W&N oil tubes for their pigments.
const tube = (id: string) => requirePaint('wn-oil', id);
const value = (rgb: ArrayLike<number>) => LfromY(lumY(rgb)) / 10;
const paperL = LfromY(lumY(PAPER.rgb));

describe('wash', () => {
	it('is the bare paper with no paint, and darkens steadily as the wash gets stronger', () => {
		const blue = tube('french-ultramarine');
		expect(wash(0, blue)).toEqual(PAPER.rgb);
		let last = value(PAPER.rgb);
		for (const c of [0.02, 0.05, 0.1, 0.2, 0.4, 0.7, 1]) {
			const v = value(wash(c, blue));
			expect(v).toBeLessThan(last);
			last = v;
		}
	});

	it('reaches about each paint’s published full-strength value', () => {
		expect(value(PAPER.rgb)).toBeCloseTo(9.4, 1);
		expect(value(wash(1, tube('french-ultramarine')))).toBeGreaterThan(2.5);
		expect(value(wash(1, tube('french-ultramarine')))).toBeLessThan(3.5);
		expect(value(wash(1, tube('winsor-blue-green-shade')))).toBeLessThan(2.2);
		expect(value(wash(1, tube('burnt-sienna')))).toBeGreaterThan(3.8);
		expect(value(wash(1, tube('burnt-sienna')))).toBeLessThan(5);
		// A pale yellow can't get far from the paper, however strong.
		expect(value(wash(1, tube('winsor-lemon')))).toBeGreaterThan(8.5);
	});

	it('never goes darker than the paint itself', () => {
		for (const id of ['french-ultramarine', 'ivory-black', 'permanent-rose']) {
			const p = tube(id);
			expect(value(wash(1, p))).toBeGreaterThanOrEqual(value(p.rgb) - 0.05);
		}
	});

	it('mixes paints in the wash by parts', () => {
		const blue = tube('french-ultramarine');
		const brown = tube('burnt-umber');
		expect(washN([blue, brown], [1, 0], 0.5)).toEqual(wash(0.5, blue));
		expect(washN([blue, brown], [2, 2], 0.5)).toEqual(washN([blue, brown], [1, 1], 0.5));
	});
});

describe('solveWash', () => {
	const blue = tube('french-ultramarine');

	it('leaves the paper for a tone as light as the paper', () => {
		expect(solveWash(lumY(PAPER.rgb) + 0.01, blue)).toEqual({ c: 0, lim: 'paper' });
	});

	it('finds the strength for a middle value', () => {
		const target = 0.2;
		const r = solveWash(target, blue);
		expect(r.lim).toBeNull();
		expect(r.c).toBeGreaterThan(0);
		expect(r.c).toBeLessThan(1);
		expect(lumY(wash(r.c, blue))).toBeCloseTo(target, 3);
	});

	it('says when even full strength is too light', () => {
		expect(solveWash(0.001, blue)).toEqual({ c: 1, lim: 'dark' });
	});
});

describe('solveWashRecipe', () => {
	const comps = [tube('french-ultramarine'), tube('burnt-sienna'), tube('yellow-ochre')];

	it('is the bare paper for the lightest tones', () => {
		const r = solveWashRecipe([paperL + 1, 0, 0], comps);
		expect(r.c).toBe(0);
		expect(r.w).toEqual([0, 0, 0]);
	});

	it('finds a wash the palette can make: which paints, in what parts, and how strong', () => {
		const made = labOf(washN(comps, [0.5, 0.5, 0], 0.4));
		const r = solveWashRecipe(made, comps);
		expect(r.w[0]).toBeGreaterThan(0.2);
		expect(r.w[1]).toBeGreaterThan(0.2);
		expect(r.c).toBeGreaterThan(0);
		expect(r.c).toBeLessThan(1);
		expect(r.w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
		expect(labOf(r.mix)[0]).toBeCloseTo(made[0], 0);
		expect(r.err).toBeLessThan(2);
	});
});

describe('watercolor studies', () => {
	const root = path.resolve(import.meta.dirname, '../../../tests/golden');
	const png = PNG.sync.read(readFileSync(path.join(root, 'images', 'still-life.png')));
	const study = (s: Partial<StudySettings>) =>
		analyze(imageChannels(png.data, png.width, png.height), {
			...DEFAULT_SETTINGS,
			brand: 'wn-oil',
			pig: 'french-ultramarine',
			med: 'watercolor',
			...s
		});

	it('mixes darker wet, as watercolor dries lighter, and not at all near the paper', () => {
		expect(MEDIA.watercolor.wetShift(30)).toBe(-3);
		expect(MEDIA.watercolor.wetShift(93)).toBe(0);
	});

	it('gives one color a wash strength for each tone, and the paper for the lightest', () => {
		const { zones } = study({ palette: 'mono', n: 5 });
		const light = zones.reduce((a, b) => (b.L > a.L ? b : a));
		if (light.L >= paperL) expect(light.lim).toBe('paper');
		for (const z of zones) {
			expect(z.c).toBeGreaterThanOrEqual(0);
			expect(z.c).toBeLessThanOrEqual(1);
		}
		// Darker tones take stronger washes.
		const byL = [...zones].sort((a, b) => a.L - b.L);
		for (let i = 1; i < byL.length; i++) {
			expect(byL[i].c as number).toBeLessThanOrEqual(byL[i - 1].c as number);
		}
	});

	it('gives a limited palette no white, only paints and a wash strength', () => {
		const { zones } = study({ palette: 'zorn', n: 5, nColors: 6 });
		for (const z of zones) {
			expect(z.comps?.some((c) => c.id === 'white')).toBe(false);
			expect(z.c).toBeGreaterThanOrEqual(0);
			expect(z.c).toBeLessThanOrEqual(1);
		}
	});
});
