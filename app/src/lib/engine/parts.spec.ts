import { describe, expect, it } from 'vitest';
import { parts, partsLine } from '@huevalue/paints';

describe('parts', () => {
	it('uses the singular for one part', () => {
		expect(parts(1)).toBe('1 part');
	});

	it('uses the plural for whole numbers', () => {
		expect(parts(3)).toBe('3 parts');
	});

	it('shows one decimal place for fractions', () => {
		expect(parts(2.5)).toBe('2.5 parts');
	});

	it('writes paints and their parts as one short line', () => {
		expect(partsLine([2.5, 'Burnt Sienna'], [1, 'white'])).toBe('Parts: 2.5 Burnt Sienna, 1 white');
	});
});
