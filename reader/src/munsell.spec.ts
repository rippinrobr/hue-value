import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIN } from '@huevalue/color';
import { munsellNotation, munsellOf, munsellOfxyY, munsellValue } from '@huevalue/color/munsell';

const FAMILIES = ['R', 'YR', 'Y', 'GY', 'G', 'BG', 'B', 'PB', 'P', 'RP'];
const chips = readFileSync(new URL('../../data/munsell-real.dat', import.meta.url), 'utf8')
	.trim()
	.split('\n')
	.slice(1)
	.map((row) => {
		const [h, V, C, x, y, Y] = row.trim().split(/\s+/);
		const [, step, family] = /^([\d.]+)([A-Z]+)$/.exec(h)!;
		const hue = (FAMILIES.indexOf(family) * 10 + Number(step)) % 100;
		// The renotation's Y is relative to magnesium oxide, 0.975 of a perfect white.
		return { hue, value: Number(V), chroma: Number(C), x: +x, y: +y, Y: +Y * 0.975 };
	});
const lin = (code: string) => [1, 3, 5].map((i) => LIN[parseInt(code.slice(i, i + 2), 16)]);
const hueGap = (a: number, b: number) => Math.abs(((((a - b) % 100) + 150) % 100) - 50);

describe('Munsell notation', () => {
	it('reads every chip in RIT’s renotation as itself', () => {
		for (const chip of chips) {
			const m = munsellOfxyY(chip.x, chip.y, chip.Y);
			const name = `${chip.hue} ${chip.value}/${chip.chroma}`;
			expect(m.hue, name).not.toBeNull();
			expect(hueGap(m.hue!, chip.hue), name).toBeLessThan(0.05);
			expect(Math.abs(m.value - chip.value), name).toBeLessThan(0.05);
			expect(Math.abs(m.chroma - chip.chroma), name).toBeLessThan(0.05);
		}
	});

	it('reads halfway between two chips as halfway', () => {
		// 5R 5/6 and 5R 5/8, mixed in chromaticity.
		const [a, b] = ['6', '8'].map((C) =>
			chips.find((c) => c.hue === 5 && c.value === 5 && c.chroma === +C)!
		);
		const m = munsellOfxyY((a.x + b.x) / 2, (a.y + b.y) / 2, a.Y);
		expect(m.chroma).toBeCloseTo(7, 0);
		expect(hueGap(m.hue!, 5)).toBeLessThan(0.5);
	});

	it('takes value from luminance as ASTM D1535 does', () => {
		expect(munsellValue(19.27)).toBeCloseTo(5, 2);
		expect(munsellValue(0)).toBeCloseTo(0, 6);
		expect(munsellValue(100)).toBeCloseTo(10, 2);
	});

	it('writes grays as neutrals, and colors as painters write them', () => {
		expect(munsellNotation(munsellOf(lin('#777777')))).toBe('N 4.9/');
		expect(munsellNotation(munsellOf(lin('#ffffff')))).toBe('N 10/');
		// The blue in the photo the painter read.
		expect(munsellNotation(munsellOf(lin('#073c62')))).toMatch(
			/^\d+(\.\d)?(PB|B) 2\.\d\/\d+(\.\d)?$/
		);
		expect(munsellNotation({ hue: 0, value: 4, chroma: 6 })).toBe('10RP 4/6');
		expect(munsellNotation({ hue: 47.5, value: 6.25, chroma: 3.04 })).toBe('7.5G 6.3/3');
	});
});
