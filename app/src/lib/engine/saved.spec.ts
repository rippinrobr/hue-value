// Saved palettes run through the same engine as the built-in ones: the same tubes must give
// the same groups and mixes, and a saved one-color palette deepens its darks with its own tubes.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { analyze, imageChannels } from './analysis';
import { LIMITED_PALETTES } from '@huevalue/paints';
import { paintList, sheetText, studyTitle, workingTips, darksChoice } from './text';
import { DEFAULT_SETTINGS, type StudySettings } from './types';

const png = PNG.sync.read(
	readFileSync(path.resolve(import.meta.dirname, '../../../tests/golden/images/still-life.png'))
);
const study = (settings: Partial<StudySettings>) => {
	const full = { ...DEFAULT_SETTINGS, label: 'case', ...settings };
	const channels = imageChannels(png.data, png.width, png.height);
	return { full, channels, result: analyze(channels, full) };
};

describe('a saved limited palette', () => {
	const zorn = LIMITED_PALETTES.zorn.tubes.cobra;
	const saved = { id: 'p1', name: 'My Zorn', tubes: zorn };

	it('mixes exactly like the built-in palette with the same tubes', () => {
		const builtIn = study({ palette: 'zorn', brand: 'cobra' }).result;
		const custom = study({ palette: 'custom', brand: 'cobra', saved }).result;
		expect(custom.zones).toEqual(builtIn.zones);
		expect(custom.assign).toEqual(builtIn.assign);
	});

	it('mixes only from its own tubes, which may be more than three', () => {
		const tubes = [
			'yellow-ochre-227',
			'burnt-sienna-411',
			'cobalt-blue-ultramarine-512',
			'ivory-black-701'
		];
		const { result, full } = study({
			palette: 'custom',
			brand: 'cobra',
			saved: { ...saved, tubes }
		});
		for (const z of result.zones) {
			expect(z.comps?.map((c) => c.id)).toEqual([...tubes, 'white']);
		}
		expect(studyTitle(full)).toBe('My Zorn study');
		expect(paintList(result.zones, full).map((p) => p.name)).toContain(
			'Cobra Cobalt Blue (Ultramarine) 512 (PB29, PB15)'
		);
		// No Zorn-only tips for a palette that only shares its tubes.
		expect(workingTips(full, false).join(' ')).not.toContain('Zorn');
	});
});

describe('a saved one-color palette', () => {
	const base = { palette: 'mono' as const, brand: 'artisan' as const, pig: 'blue' };

	it("with the catalog's own partners, mixes exactly like the built-in one-color study", () => {
		for (const darks of ['near', 'comp'] as const) {
			const plain = study({ ...base, darks });
			const saved = study({
				...base,
				darks,
				saved: { id: 'p2', name: 'Blues', tubes: ['blue'], near: 'pblue', comp: 'orange' }
			});
			expect(saved.result.zones).toEqual(plain.result.zones);
			expect(sheetText(saved.result, saved.channels, saved.full)).toBe(
				sheetText(plain.result, plain.channels, plain.full)
			);
		}
	});

	it('deepens the darks with its own darkener and partner, and with nothing when it has none', () => {
		const own = { id: 'p3', name: 'Ochre and black', tubes: ['yellow-ochre', 'ivory-black'] };
		const dark = study({
			...base,
			pig: 'yellow-ochre',
			saved: { ...own, near: 'ivory-black', comp: null }
		});
		const deepened = dark.result.zones.filter((z) => (z.deep ?? 0) > 0);
		expect(deepened.length).toBeGreaterThan(0);
		expect(deepened.every((z) => z.partner === 'ivory-black')).toBe(true);
		expect(darksChoice(dark.full).note).toBe('darks deepened with Ivory Black');

		const none = study({
			...base,
			pig: 'yellow-ochre',
			darks: 'comp',
			saved: { ...own, near: 'ivory-black', comp: null }
		});
		expect(none.result.zones.every((z) => !z.deep)).toBe(true);
		expect(darksChoice(none.full)).toMatchObject({
			options: [{ label: 'Its darkener' }, { label: 'Its partner' }],
			note: 'this palette has no partner'
		});
	});
});
