import { describe, expect, it } from 'vitest';
import { firstStep, shownStep, stepAfter, stepBefore, studySteps } from './study-steps';

describe('studySteps', () => {
	it('gives every paint the palette, values and mix steps', () => {
		for (const medium of [
			'oil',
			'water-mixable-oil',
			'acrylic',
			'gouache',
			'watercolor'
		] as const) {
			expect(studySteps(medium)).toEqual(['palette', 'values', 'mix']);
		}
	});

	it('gives charcoal and graphite values alone', () => {
		expect(studySteps('charcoal')).toEqual(['values']);
		expect(studySteps('graphite')).toEqual(['values']);
	});
});

describe('firstStep', () => {
	it('starts paint at the palette, or at values when the palette is remembered', () => {
		expect(firstStep('acrylic', false)).toBe('palette');
		expect(firstStep('acrylic', true)).toBe('values');
	});

	it('starts a value-only study at values either way', () => {
		expect(firstStep('charcoal', false)).toBe('values');
		expect(firstStep('charcoal', true)).toBe('values');
	});
});

describe('stepAfter and stepBefore', () => {
	it('walk the paint steps in order', () => {
		expect(stepAfter('oil', 'palette')).toBe('values');
		expect(stepAfter('oil', 'values')).toBe('mix');
		expect(stepAfter('oil', 'mix')).toBeNull();
		expect(stepBefore('oil', 'mix')).toBe('values');
		expect(stepBefore('oil', 'values')).toBe('palette');
		expect(stepBefore('oil', 'palette')).toBeNull();
	});

	it('have nothing either side of values for a value-only medium', () => {
		expect(stepAfter('graphite', 'values')).toBeNull();
		expect(stepBefore('graphite', 'values')).toBeNull();
	});
});

describe('shownStep', () => {
	it('shows a step the study has, and the first step in place of one it lacks', () => {
		expect(shownStep('acrylic', 'mix')).toBe('mix');
		expect(shownStep('charcoal', 'mix')).toBe('values');
		expect(shownStep('charcoal', 'palette')).toBe('values');
		expect(shownStep('charcoal', undefined)).toBeUndefined();
	});
});
