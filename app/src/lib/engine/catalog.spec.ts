import { describe, expect, it } from 'vitest';
import pigments from '../../../../data/pigments.json';
import {
	BRANDS,
	FAMILIES,
	fitLine,
	LIMITED_PALETTES,
	lineMedium,
	lineOptions,
	linesFor,
	matchingPaint,
	shownLines,
	startingPaint
} from './catalog';
import { searchPaints } from './search';
import { MEDIA, PAINT_MEDIA } from './media';
import { ks, rFromKs } from './color';
import type { BrandId, Paint } from './types';

const library = pigments as Record<string, { rgb: number[]; s: number }>;
const brandIds = Object.keys(BRANDS) as BrandId[];
const everyPaint = brandIds.flatMap((brand) => BRANDS[brand].paints.map((p) => ({ brand, p })));

// The blend in paints.js, to prove the exported pigments rebuild each paint.
function blended(recipe: [string, number][]) {
	let weight = 0;
	const K = [0, 0, 0];
	for (const [code, parts] of recipe) {
		const pigment = library[code];
		const e = parts * pigment.s;
		weight += e;
		for (let i = 0; i < 3; i++) K[i] += e * ks(pigment.rgb[i]);
	}
	const total = recipe.reduce((sum, [, parts]) => sum + parts, 0);
	return { rgb: K.map((k) => rFromKs(k / weight)), s: weight / total };
}

describe('catalog', () => {
	it('has both full ranges', () => {
		expect(BRANDS.artisan.paints).toHaveLength(36);
		expect(BRANDS.cobra.paints).toHaveLength(93);
		expect(BRANDS.gamblin.paints).toHaveLength(85);
		expect(BRANDS['wn-oil'].paints).toHaveLength(101);
		expect(BRANDS.rembrandt.paints).toHaveLength(106);
	});

	it('keeps paint ids unique within a brand', () => {
		for (const brand of brandIds) {
			const ids = BRANDS[brand].paints.map((p) => p.id);
			expect(new Set(ids).size).toBe(ids.length);
		}
	});

	it('uses only known families', () => {
		const families: string[] = FAMILIES.map(([id]) => id);
		for (const { p } of everyPaint) expect(families).toContain(p.family);
	});

	it('points partners at paints in the same brand', () => {
		for (const { brand, p } of everyPaint) {
			for (const id of [p.near, p.comp]) {
				if (id !== null) expect(BRANDS[brand].paints.some((x: Paint) => x.id === id)).toBe(true);
			}
		}
	});

	it('finds every tube the limited palettes use', () => {
		for (const palette of Object.values(LIMITED_PALETTES)) {
			for (const brand of brandIds) {
				for (const id of palette.tubes[brand]) {
					expect(BRANDS[brand].paints.some((p) => p.id === id)).toBe(true);
				}
				expect(palette.roles.length).toBeGreaterThanOrEqual(palette.tubes[brand].length);
			}
		}
	});

	it('rebuilds every paint exactly from its pigments', () => {
		const withRecipes = everyPaint.filter(({ p }) => p.recipe);
		expect(withRecipes.length).toBeGreaterThan(100);
		for (const { p } of withRecipes) {
			const rebuilt = blended(p.recipe as [string, number][]);
			expect(rebuilt.rgb).toEqual(p.rgb);
			expect(rebuilt.s).toBe(p.s);
		}
	});

	it('sets a color by hand on every paint without a recipe', () => {
		for (const { p } of everyPaint.filter(({ p }) => !p.recipe)) {
			expect(p.fav).toBe(1);
			expect(p.rgb).toHaveLength(3);
		}
	});
});

describe('palettes by medium', () => {
	it('gives each paint medium lines, and its palettes their medium from the line', () => {
		expect(PAINT_MEDIA).toEqual(['water-mixable-oil', 'oil', 'acrylic', 'gouache', 'watercolor']);
		for (const m of PAINT_MEDIA) expect(linesFor(m).every((id) => lineMedium(id) === m)).toBe(true);
		expect(lineMedium('cotman')).toBe('watercolor');
		expect(lineMedium('artisan')).toBe('water-mixable-oil');
		expect(lineMedium('not-a-line')).toBeUndefined();
	});

	it('has every built-in palette in every line, in that line', () => {
		for (const palette of Object.values(LIMITED_PALETTES)) {
			for (const brand of brandIds) {
				expect(palette.tubes[brand].length).toBe(palette.roles.length);
				expect(new Set(palette.tubes[brand]).size).toBe(palette.roles.length);
			}
		}
		// Watercolor's white is the paper, so no built-in watercolor palette has a white tube.
		for (const brand of brandIds.filter((id) => MEDIA[BRANDS[id].medium].group === 'transparent')) {
			for (const palette of Object.values(LIMITED_PALETTES)) {
				for (const id of palette.tubes[brand]) expect(id).not.toMatch(/white/);
			}
		}
	});

	it('moves a palette to another medium on the same maker’s line', () => {
		expect(fitLine('artisan', 'watercolor')).toBe('wn-watercolor');
		expect(fitLine('cobra', 'gouache')).toBe('talens-gouache');
		expect(fitLine('wn-watercolor', 'water-mixable-oil')).toBe('artisan');
	});
});

describe('lines by medium', () => {
	it('gives oil and acrylic their own lines and lends the water-mixable oils to media without any', () => {
		expect(linesFor('oil')).toEqual([
			'gamblin',
			'wn-oil',
			'rembrandt',
			'winton',
			'gamblin-1980',
			'van-gogh-oil'
		]);
		expect(linesFor('water-mixable-oil')).toEqual(['artisan', 'cobra']);
		expect(linesFor('acrylic')).toEqual([
			'wn-acrylic',
			'rembrandt-acrylic',
			'galeria',
			'van-gogh-acrylic'
		]);
		expect(linesFor('charcoal')).toEqual(['artisan', 'cobra']);
		expect(lineOptions('acrylic').map((o) => o.label)).toEqual([
			'W&N Professional Acrylic',
			'Rembrandt Acrylic',
			'W&N Galeria',
			'Van Gogh Acrylic'
		]);
		expect(lineOptions('oil').map((o) => o.label)).toEqual([
			'Gamblin',
			"W&N Artists' Oil",
			'Rembrandt',
			'W&N Winton',
			'Gamblin 1980',
			'Van Gogh Oil'
		]);
	});

	it('fits a line to a medium, keeping the maker where it can', () => {
		expect(fitLine('cobra', 'acrylic')).toBe('rembrandt-acrylic');
		expect(fitLine('van-gogh-acrylic', 'oil')).toBe('rembrandt');
		expect(fitLine('galeria', 'water-mixable-oil')).toBe('artisan');
		expect(fitLine('artisan', 'acrylic')).toBe('wn-acrylic');
		expect(fitLine('gamblin', 'acrylic')).toBe('wn-acrylic');
		expect(fitLine('rembrandt', 'oil')).toBe('rembrandt');
		expect(fitLine('wn-acrylic', 'charcoal')).toBe('artisan');
	});

	it('leaves out the lines a painter hid, but never every line of a medium', () => {
		const hidden = ['winton', 'gamblin-1980', 'van-gogh-oil', 'galeria'];
		expect(shownLines('oil', hidden)).toEqual(['gamblin', 'wn-oil', 'rembrandt']);
		expect(shownLines('acrylic', hidden)).toEqual([
			'wn-acrylic',
			'rembrandt-acrylic',
			'van-gogh-acrylic'
		]);
		expect(shownLines('water-mixable-oil', ['artisan', 'cobra'])).toEqual(['artisan', 'cobra']);
		// A hidden line moves to the same maker's shown one, else the medium's first shown.
		expect(fitLine('winton', 'oil', hidden)).toBe('wn-oil');
		expect(fitLine('gamblin-1980', 'oil', ['gamblin', 'gamblin-1980'])).toBe('wn-oil');
		expect(fitLine('rembrandt', 'oil', hidden)).toBe('rembrandt');
		expect(lineOptions('oil', hidden).map((o) => o.id)).toEqual(['gamblin', 'wn-oil', 'rembrandt']);
		// The line a study already uses stays listed.
		expect(lineOptions('oil', hidden, 'winton').map((o) => o.id)).toEqual([
			'gamblin',
			'wn-oil',
			'rembrandt',
			'winton'
		]);
	});

	it('starts every line on an ultramarine, or a phthalo green when asked', () => {
		for (const brand of brandIds) {
			expect(BRANDS[brand].paints.find((p) => p.id === startingPaint(brand))?.code).toBe('PB29');
			expect(BRANDS[brand].paints.find((p) => p.id === startingPaint(brand, 'green'))?.code).toBe(
				'PG7'
			);
		}
	});

	it('finds the same tube across oil lines by name', () => {
		expect(matchingPaint('yellow-ochre', 'gamblin', 'rembrandt')).toBe('yellow-ochre-227');
		expect(matchingPaint('cadmium-red-light-303', 'rembrandt', 'gamblin')).toBe(
			'cadmium-red-light'
		);
	});

	it('searches only the lines of the current medium', () => {
		const found = searchPaints('phthalo', 'gamblin');
		expect(found.intro).toBe(
			"21 matches in Gamblin, W&N Artists' Oil, Rembrandt, W&N Winton, Gamblin 1980 and Van Gogh Oil."
		);
		const lines = new Set(found.groups.flatMap((g) => g.items.map((i) => i.brand)));
		expect([...lines].every((l) => linesFor('oil').includes(l))).toBe(true);
		expect(searchPaints('phthalo', 'artisan').intro).toBe('7 matches in W&N Artisan and Cobra.');
		expect(searchPaints('phthalo', 'rembrandt-acrylic').intro).toBe(
			'15 matches in W&N Professional Acrylic, Rembrandt Acrylic, W&N Galeria and Van Gogh Acrylic.'
		);
	});

	it('searches past the lines a painter hid, but for the one in use', () => {
		const hidden = ['wn-oil', 'winton', 'gamblin-1980', 'van-gogh-oil', 'gamblin'];
		const found = searchPaints('phthalo', 'gamblin', hidden);
		expect(found.intro).toMatch(/ in Gamblin and Rembrandt\.$/);
		const lines = new Set(found.groups.flatMap((g) => g.items.map((i) => i.brand)));
		expect([...lines].sort()).toEqual(['gamblin', 'rembrandt']);
		expect(
			searchPaints('PB29', 'rembrandt', hidden)
				.groups.flatMap((g) => g.items)
				.every((i) => i.brand === 'rembrandt')
		).toBe(true);
	});
});
