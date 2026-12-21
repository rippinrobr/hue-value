import { describe, expect, it } from 'vitest';
import { LIN, hex } from '@huevalue/color';
import { averageArea, chromaName, colorAt, hueName, readingOf } from '@huevalue/color/reading';

const lin = (code: string) => [1, 3, 5].map((i) => LIN[parseInt(code.slice(i, i + 2), 16)]);

describe('a reading', () => {
	it('gives hue, value and chroma', () => {
		const red = readingOf(lin('#630A15'));
		expect(red.hue).toBeCloseTo(27.6, 1);
		expect(red.value).toBeCloseTo(2, 1);
		expect(red.chroma).toBeCloseTo(8.6, 1);
	});

	it('gives a gray no hue', () => {
		for (const gray of ['#000000', '#777777', '#ffffff']) {
			expect(readingOf(lin(gray)).hue).toBeNull();
		}
		expect(readingOf(lin('#ffffff')).value).toBeCloseTo(10, 1);
	});

	it('names colors as painters would', () => {
		const names = ['#ff0000', '#ff8000', '#ffff00', '#00a040', '#0040ff', '#8000c0', '#888888'];
		expect(names.map((c) => hueName(readingOf(lin(c)).hue))).toEqual([
			'red',
			'orange',
			'yellow',
			'green',
			'blue',
			'violet',
			'gray'
		]);
		// Ultramarine is a blue, though its Lab angle leans to violet.
		expect(hueName(readingOf(lin('#27408a')).hue)).toBe('blue');
		expect(chromaName(0)).toBe('neutral');
	});
});

describe('the color at a reading', () => {
	it('goes back to the same color', () => {
		for (const code of ['#8c1420', '#d9a520', '#2c6d78']) {
			const r = readingOf(lin(code));
			expect(hex(colorAt(r.hue, r.value, r.chroma))).toBe(code);
		}
	});

	it('keeps hue and value when the screen can’t show the chroma', () => {
		const r = readingOf(colorAt(95, 3, 20));
		expect(r.hue).toBeCloseTo(95, -1);
		expect(r.value).toBeCloseTo(3, 0);
		expect(r.chroma).toBeLessThan(12);
	});
});

describe('averaging an area', () => {
	const pixels = [255, 255, 255, 255, 0, 0, 0, 255];

	it('averages light, not bytes', () => {
		const half = averageArea(pixels, 2, 1, 1, 0.5, 2) as number[];
		expect(half[0]).toBeCloseTo(0.5, 5);
	});

	it('reads the one pixel under a tiny circle, and nothing off the image', () => {
		expect(averageArea(pixels, 2, 1, 0.5, 0.5, 0)).toEqual([1, 1, 1]);
		expect(averageArea(pixels, 2, 1, 50, 50, 3)).toBeNull();
	});
});
