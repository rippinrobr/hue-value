import { describe, expect, it } from 'vitest';
import {
	MEDIA,
	OFFERED_MEDIA,
	PAINT_MEDIA,
	isOffered,
	isToneStudy,
	isValueOnly,
	studyMedium,
	type Medium
} from './media';
import {
	BRANDS,
	LIMITED_PALETTES,
	LINE_IDS,
	fitLine,
	lineMedium,
	linesFor
} from '@huevalue/paints';
import { lineAndMedium } from './text';
import { DEFAULT_SETTINGS, type BrandId } from './types';

const ALL: Medium[] = [
	'oil',
	'water-mixable-oil',
	'acrylic',
	'gouache',
	'watercolor',
	'charcoal',
	'graphite'
];

describe('MEDIA', () => {
	it('describes every medium under its own id', () => {
		expect(Object.keys(MEDIA).sort()).toEqual([...ALL].sort());
		for (const id of ALL) expect(MEDIA[id].id).toBe(id);
	});

	it('groups paint by how a value is reached, and drawing media as value only', () => {
		const group = (g: string) => ALL.filter((id) => MEDIA[id].group === g);
		expect(group('opaque')).toEqual(['oil', 'water-mixable-oil', 'acrylic', 'gouache']);
		expect(group('transparent')).toEqual(['watercolor']);
		expect(group('value')).toEqual(['charcoal', 'graphite']);
	});

	it('gives every paint tips, and no drawing medium a paint-list extra', () => {
		for (const id of ALL) {
			const m = MEDIA[id];
			if (m.group === 'value') {
				expect(m.extra).toBeUndefined();
				expect(m.dryTip).toBeUndefined();
			} else {
				expect(m.dryTip?.('mono')).toBeTruthy();
				expect(m.dryTip?.('limited')).toBeTruthy();
			}
		}
	});

	it('sets acrylic lighter wet, and gouache lighter in the lights and darker in the darks', () => {
		expect(MEDIA.acrylic.wetShift(50)).toBe(3);
		expect(MEDIA['water-mixable-oil'].wetShift(50)).toBe(0);
		const g = MEDIA.gouache.wetShift;
		expect(g(90)).toBeGreaterThan(0);
		expect(g(10)).toBeLessThan(0);
		expect(g(50)).toBe(0);
		expect(Math.abs(g(100))).toBeLessThanOrEqual(3);
		expect(Math.abs(g(0))).toBeLessThanOrEqual(3);
	});
});

describe('studyMedium', () => {
	it('is the settings medium, and every medium is offered', () => {
		expect(studyMedium({ med: 'oil' }).id).toBe('oil');
		expect(studyMedium({ med: 'water-mixable-oil' }).id).toBe('water-mixable-oil');
		expect(OFFERED_MEDIA).toEqual([
			'water-mixable-oil',
			'oil',
			'acrylic',
			'gouache',
			'watercolor',
			'charcoal',
			'graphite'
		]);
		expect(isOffered('charcoal')).toBe(true);
		expect(isOffered('acrylic')).toBe(true);
		expect(isOffered('oil')).toBe(true);
		expect(isOffered('gouache')).toBe(true);
		expect(isOffered('watercolor')).toBe(true);
		expect(isOffered('pastel')).toBe(false);
	});
});

describe('isValueOnly and isToneStudy', () => {
	it('makes charcoal and graphite tone studies whatever palette was last chosen', () => {
		expect(isValueOnly({ med: 'charcoal' })).toBe(true);
		expect(isValueOnly({ med: 'acrylic' })).toBe(false);
		expect(isToneStudy({ med: 'graphite', palette: 'zorn' })).toBe(true);
		expect(isToneStudy({ med: 'acrylic', palette: 'mono' })).toBe(true);
		expect(isToneStudy({ med: 'acrylic', palette: 'zorn' })).toBe(false);
	});
});

describe('the line and medium in the sheet’s header', () => {
	const header = (brand: BrandId, med: Medium) =>
		lineAndMedium({ ...DEFAULT_SETTINGS, brand, med });

	it('adds the medium to a line whose name leaves it out', () => {
		expect(header('artisan', 'water-mixable-oil')).toBe(
			'Winsor & Newton Artisan water-mixable oil'
		);
		expect(header('gamblin', 'oil')).toBe('Gamblin oil');
		expect(header('cotman', 'watercolor')).toBe('Winsor & Newton Cotman watercolor');
	});

	it('doesn’t repeat a medium the name already says', () => {
		expect(header('wn-watercolor', 'watercolor')).toBe('Winsor & Newton Professional Watercolour');
		expect(header('rembrandt-acrylic', 'acrylic')).toBe('Rembrandt Acrylic');
		expect(header('van-gogh-oil', 'oil')).toBe('Van Gogh Oil');
		expect(header('talens-gouache', 'gouache')).toBe('Talens Gouache');
	});

	it('names only the medium for a drawing', () => {
		expect(header('artisan', 'charcoal')).toBe('Charcoal');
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
			for (const brand of LINE_IDS) {
				expect(palette.tubes[brand].length).toBe(palette.roles.length);
				expect(new Set(palette.tubes[brand]).size).toBe(palette.roles.length);
			}
		}
		// Watercolor's white is the paper, so no built-in watercolor palette has a white tube.
		for (const brand of LINE_IDS.filter((id) => MEDIA[BRANDS[id].medium].group === 'transparent')) {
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
