// Holds each medium's studies to what the engine gives today: every zone, its mix and recipe,
// and the sheet's text. The cases in golden.spec.ts came from the app before media, all in
// water-mixable oil; these cover the rest, each on its own lines.
//
// After a deliberate change to a medium's mixes or words, look over the diff, then approve it:
//   npx vitest run src/lib/engine/golden-media.spec.ts -u
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { analyze, imageChannels } from './analysis';
import { linesFor, startingPaint } from '@huevalue/paints';
import { hex } from '@huevalue/color';
import { PAINT_MEDIA, type Medium } from './media';
import { sheetText, zoneRecipe } from './text';
import { DEFAULT_SETTINGS, type BrandId, type StudySettings } from './types';

const root = path.resolve(import.meta.dirname, '../../../tests/golden');
const round = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 1e6) / 1e6);

interface Case {
	name: string;
	settings: Partial<StudySettings>;
	brighten?: boolean;
}

const mono = (med: Medium, brand: BrandId, extra: Partial<StudySettings> = {}) => ({
	med,
	brand,
	palette: 'mono' as const,
	pig: startingPaint(brand),
	...extra
});

/** The water-mixable oils have their cases in golden.spec.ts. */
const PAINTED = PAINT_MEDIA.filter((m) => m !== 'water-mixable-oil');

// Each medium's first line in full: one color both ways, every built-in palette and a brightened
// area. Its other lines with the primary palette, which uses three of their tubes.
const CASES: Case[] = [
	...PAINTED.flatMap((med) => {
		const [first, ...rest] = linesFor(med);
		return [
			{ name: `${med}-mono`, settings: mono(med, first) },
			{ name: `${med}-mono-complement`, settings: mono(med, first, { darks: 'comp' }) },
			{ name: `${med}-mono-tones-9`, settings: mono(med, first, { n: 9 }) },
			{ name: `${med}-mono-brighten`, settings: mono(med, first), brighten: true },
			...(['zorn', 'primary', 'warmcool'] as const).map((palette) => ({
				name: `${med}-${palette}`,
				settings: { med, brand: first, palette }
			})),
			{
				name: `${med}-zorn-colors-12`,
				settings: { med, brand: first, palette: 'zorn' as const, nColors: 12 }
			},
			...rest.map((brand) => ({
				name: `${med}-primary-${brand}`,
				settings: { med, brand, palette: 'primary' as const }
			}))
		];
	}),
	...(['charcoal', 'graphite'] as const).flatMap((med) => [
		{ name: `${med}`, settings: { med } },
		{ name: `${med}-tones-3`, settings: { med, n: 3 } },
		{ name: `${med}-tones-9`, settings: { med, n: 9 } },
		{ name: `${med}-punchy`, settings: { med, contrast: 'punchy' as const } },
		{ name: `${med}-brighten`, settings: { med }, brighten: true }
	])
];

for (const image of ['app-sample', 'still-life', 'color-field']) {
	describe(`golden by medium: ${image}`, () => {
		const png = PNG.sync.read(readFileSync(path.join(root, 'images', `${image}.png`)));

		// Every case is one test, which takes seconds on a slow machine.
		it('matches the approved studies', { timeout: 60_000 }, async () => {
			const out = CASES.map((c) => {
				const settings: StudySettings = { ...DEFAULT_SETTINGS, label: 'case', ...c.settings };
				const channels = imageChannels(png.data, png.width, png.height);
				if (c.brighten) {
					// The same circle as the other golden cases: centred at (0.4, 0.5), 0.2 wide.
					for (let py = 0; py < png.height; py++) {
						for (let px = 0; px < png.width; px++) {
							if (Math.hypot(px - 0.4 * png.width, py - 0.5 * png.height) < 0.2 * png.width) {
								channels.mask[py * png.width + px] = 1;
							}
						}
					}
				}
				const study = analyze(channels, settings);
				return {
					name: c.name,
					settings: c.settings,
					...(c.brighten ? { brighten: true } : {}),
					assignHash: createHash('sha256').update(study.assign).digest('hex'),
					zones: study.zones.map((z) => ({
						L: round(z.L),
						area: round(z.area),
						a: round(z.a),
						b: round(z.b),
						c: round(z.c),
						lim: z.lim,
						deep: round(z.deep),
						partner: z.partner,
						short: z.short,
						w: z.w?.map((v) => round(v)),
						err: round(z.err),
						mix: hex(z.mix),
						text: zoneRecipe(z, settings)
					})),
					sheet: sheetText(study, channels, settings)
				};
			});
			await expect(
				`${JSON.stringify({ image: `${image}.png`, cases: out }, null, '\t')}\n`
			).toMatchFileSnapshot(path.join(root, 'media', `${image}.json`));
		});
	});
}
