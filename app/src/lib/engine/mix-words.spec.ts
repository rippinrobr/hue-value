import { describe, expect, it } from 'vitest';
import { colorWords, fillMap } from './index';

describe('fillMap', () => {
	const image = () => ({ data: new Uint8ClampedArray(8), width: 2, height: 1 }) as ImageData;
	const colors = [
		[20, 40, 60],
		[200, 100, 50]
	];

	it('marks the tapped group in pink and fades the rest', () => {
		const img = image();
		fillMap(img, new Uint8Array([0, 1]), colors, 0);
		expect([...img.data.slice(0, 3)]).toEqual([255, 61, 127]);
		// Most of the way to a pale gray, so the mark stands out without color too.
		for (const v of img.data.slice(4, 7)) expect(v).toBeGreaterThan(150);
	});

	it('fades toward a dark gray on a dark page', () => {
		const img = image();
		fillMap(img, new Uint8Array([0, 1]), colors, 0, 40);
		for (const v of img.data.slice(4, 7)) expect(v).toBeLessThan(120);
	});

	it('leaves the picture as it is with nothing tapped', () => {
		const img = image();
		fillMap(img, new Uint8Array([0, 1]), colors, -1);
		expect([...img.data]).toEqual([20, 40, 60, 255, 200, 100, 50, 255]);
	});
});

describe('colorWords', () => {
	it('names hue, value and chroma, and only value for a gray', () => {
		expect(colorWords([0.02, 0.04, 0.4])).toMatch(/^blue, \w+, [\w ]+$/);
		expect(colorWords([0.2, 0.2, 0.2])).toBe('gray, middle');
	});
});
