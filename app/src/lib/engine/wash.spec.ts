// The watercolor wash model: paint thinned with water over the paper, with no white paint.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { analyze, imageChannels } from './analysis';
import { requirePaint } from '@huevalue/paints';
import { LfromY, labOf, lumY } from '@huevalue/color';
import { MEDIA } from './media';
import { PAPER, solveWash, solveWashRecipe, wash, washN } from '@huevalue/paints';
import {
	mixWarning,
	paintList,
	paintsUsed,
	ratioText,
	recipeText,
	sheetText,
	washStrength,
	withLightener,
	workingTips
} from './text';
import { DEFAULT_SETTINGS, type StudySettings, type Zone } from './types';

// The model tests mix W&N oil tubes: a wash depends only on the pigments, and these are the ones
// the published value scales name.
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

describe('watercolor wording', () => {
	const settings: StudySettings = {
		...DEFAULT_SETTINGS,
		brand: 'wn-oil',
		pig: 'french-ultramarine',
		med: 'watercolor'
	};
	const oil: StudySettings = { ...settings, med: 'oil' };
	const blue = tube('french-ultramarine');
	const tone = (z: Partial<Zone>): Zone => ({ L: 50, area: 0.2, mix: [0, 0, 0], deep: 0, ...z });

	it('names wash strengths the way painters do, from weak tea to butter', () => {
		expect(washStrength(0.03).name).toBe('very pale wash');
		expect(washStrength(0.1).name).toBe('pale wash');
		expect(washStrength(0.3).name).toBe('medium wash');
		expect(washStrength(0.5).name).toBe('strong wash');
		expect(washStrength(1).name).toBe('full strength');
		expect(washStrength(0.1).like).toMatch(/^Like tea/);
	});

	it('gives a one-color tone a wash, and the lightest the bare paper', () => {
		expect(ratioText(tone({ c: 0.1, lim: null }), blue, settings)).toEqual({
			main: 'French Ultramarine, pale wash',
			sub: 'Like tea: a little paint in plenty of water.'
		});
		expect(ratioText(tone({ c: 0, lim: 'paper' }), blue, settings).main).toBe(
			'Leave the paper white'
		);
		const deep = ratioText(
			tone({ c: 1, lim: 'dark', deep: 0.2, partner: 'indanthrene-blue' }),
			blue,
			settings
		);
		expect(deep.main).toBe('4 parts French Ultramarine : 1 part Indanthrene Blue, full strength');
		expect(deep.sub).toMatch(/^Barely any water\./);
		// Oil is unchanged: parts of white.
		expect(ratioText(tone({ c: 0.25, lim: null }), blue, oil).main).toBe(
			'1 part French Ultramarine : 3 parts white'
		);
	});

	it('gives a palette color its paints and a wash strength, with no white', () => {
		const comps = [blue, tube('burnt-sienna')];
		const r = recipeText(tone({ comps, w: [0.5, 0.5], c: 0.5 }), settings);
		expect(r.main).toBe('1 part French Ultramarine : 1 part Burnt Sienna, strong wash');
		expect(r.sub).toBe(
			'Like cream: more paint than water. Paints French Ultramarine 50%, Burnt Sienna 50% by volume.'
		);
		expect(recipeText(tone({ comps, w: [0, 0], c: 0, lim: 'paper' }), settings).main).toBe(
			'Leave the paper white'
		);
	});

	it('says which paint falls short when even full strength is too light', () => {
		expect(mixWarning(tone({ short: true, deep: 0 }), settings)).toBe(
			"French Ultramarine can't get this dark, even at full strength. The real tone is a bit darker, so judge it against its neighbors."
		);
		expect(mixWarning(tone({ short: true, deep: 0 }), oil)).toMatch(/^As dark as these two/);
	});

	it('sets out paper and water instead of white', () => {
		const zones = [tone({ c: 0.5, lim: null }), tone({ L: 95, c: 0, lim: 'paper' })];
		const names = paintList(zones, settings).map((p) => p.name);
		expect(names).toEqual([
			"Winsor & Newton Artists' Oil French Ultramarine (PB29)",
			'Watercolor paper',
			'Two jars of water'
		]);
		expect(paintList(zones, settings)[1].desc).toMatch(/One tone is the bare paper/);
		expect(paintList(zones, oil).map((p) => p.name)).toContain(
			"Winsor & Newton Artists' Oil Titanium White"
		);
		expect(paintsUsed(settings)).toBe('French Ultramarine, thinned with water');
		expect(withLightener(['Yellow Ochre', 'Ivory Black'], oil)).toBe(
			'Yellow Ochre, Ivory Black and Titanium White'
		);
	});

	it('works from light to dark in watercolor, and dark to light in oil', () => {
		expect(workingTips(settings, false).at(-1)).toMatch(/^Work from light to dark/);
		expect(workingTips(oil, false).at(-1)).toMatch(/^Paint in tone order/);
		const zorn = { ...settings, palette: 'zorn' as const };
		expect(workingTips(zorn, false).join(' ')).not.toMatch(/white/i);
	});

	it('never mentions white paint on a watercolor sheet', () => {
		const channels = imageChannels(png().data, png().width, png().height);
		for (const palette of ['mono', 'zorn', 'warmcool', 'primary'] as const) {
			const s = { ...settings, palette };
			const text = sheetText(analyze(channels, s), channels, s);
			// The paper line says it is the white; nothing else should mention white.
			expect(text.replace(/Your white|no white paint|paper white/g, '')).not.toMatch(/white/i);
		}
	});
});

function png() {
	const root = path.resolve(import.meta.dirname, '../../../tests/golden');
	return PNG.sync.read(readFileSync(path.join(root, 'images', 'still-life.png')));
}
