import { describe, expect, it } from 'vitest';
import { drawingMedium, toneTool, toneToolText } from './drawing';
import { DEFAULT_SETTINGS } from './types';
import { paintList, sheetText, studyMeta, studyTitle, workingTips, zoneRecipe } from './text';
import type { StudySettings, Zone } from './types';

const charcoal = drawingMedium({ med: 'charcoal' })!;
const graphite = drawingMedium({ med: 'graphite' })!;
const id = (L: number, m = charcoal) => toneTool(m, L).tool.id;

describe('drawingMedium', () => {
	it('has tools for charcoal and graphite only', () => {
		expect(charcoal).toBeDefined();
		expect(graphite).toBeDefined();
		expect(drawingMedium({ med: 'acrylic' })).toBeUndefined();
	});

	it('orders charcoal lightest to darkest: paper, vine, willow, pencil, compressed', () => {
		expect(charcoal.tools.map((t) => t.id)).toEqual([
			'paper',
			'vine',
			'willow',
			'pencil',
			'compressed'
		]);
	});

	it('offers the graphite grades 2H, HB, B, 2B, 4B, 6B and 8B', () => {
		expect(graphite.tools.slice(1).map((t) => t.id)).toEqual([
			'2H',
			'HB',
			'B',
			'2B',
			'4B',
			'6B',
			'8B'
		]);
	});
});

describe('toneTool', () => {
	it('leaves the paper for the lightest values, with no pressure', () => {
		expect(toneTool(charcoal, 96)).toMatchObject({ pressure: null, short: false });
		expect(id(96)).toBe('paper');
		expect(id(95, graphite)).toBe('paper');
	});

	it('gives charcoal tones the tool whose range holds them', () => {
		expect(id(80)).toBe('vine');
		expect(id(60)).toBe('willow');
		expect(id(40)).toBe('pencil');
		expect(id(20)).toBe('compressed');
	});

	it('never gets lighter as the value gets darker', () => {
		for (const m of [charcoal, graphite]) {
			let last = 0;
			for (let L = 100; L >= 0; L--) {
				const at = m.tools.indexOf(toneTool(m, L).tool);
				expect(at).toBeGreaterThanOrEqual(last);
				last = at;
			}
		}
	});

	it('presses lightly at the light end of a range and firmly at the dark end', () => {
		expect(toneTool(charcoal, 88).pressure).toBe('light');
		expect(toneTool(charcoal, 80).pressure).toBe('medium');
		expect(toneTool(charcoal, 72).pressure).toBe('firm');
	});

	it('gives graphite tones the nearest grade', () => {
		expect(id(80, graphite)).toBe('2H');
		expect(id(52, graphite)).toBe('2B');
		expect(id(26, graphite)).toBe('8B');
	});

	it('marks a tone darker than the darkest tool reaches', () => {
		expect(toneTool(charcoal, 10).short).toBe(true);
		expect(toneTool(charcoal, 20).short).toBe(false);
		expect(toneTool(graphite, 15)).toMatchObject({ short: true, pressure: 'firm' });
	});
});

describe('toneToolText', () => {
	it('names the tool and pressure, or the paper', () => {
		expect(toneToolText(toneTool(charcoal, 80)).main).toBe('Vine charcoal, medium pressure');
		expect(toneToolText(toneTool(charcoal, 97)).main).toBe('Leave the paper');
	});
});

describe('the study text for a drawn study', () => {
	const settings: StudySettings = { ...DEFAULT_SETTINGS, med: 'charcoal', palette: 'zorn' };
	const zone = (L: number): Zone => ({ L, area: 0.25, mix: [0, 0, 0] });
	const zones = [zone(20), zone(40), zone(62), zone(95)];

	it('is titled for the medium, not a paint', () => {
		expect(studyTitle(settings)).toBe('Charcoal value study');
		expect(studyMeta(zones, settings)).toBe('4 tones · values 2.0 to 9.5 · Charcoal');
	});

	it('gives each tone a tool in place of a recipe', () => {
		expect(zoneRecipe(zones[0], settings).main).toBe('Compressed charcoal stick, medium pressure');
		expect(zoneRecipe(zones[3], settings).main).toBe('Leave the paper');
	});

	it('lists the tools used, lightest first, each with its tones, then paper and eraser', () => {
		const names = paintList(zones, settings).map((p) => p.name);
		expect(names.slice(0, 4)).toEqual([
			'The paper',
			'Willow charcoal',
			'Charcoal pencil',
			'Compressed charcoal stick'
		]);
		expect(names).toContain('Kneaded eraser');
		expect(names).not.toContain('Vine charcoal');
		expect(paintList(zones, settings)[1].desc).toMatch(/Tone 3\.$/);
	});

	it('gives drawing tips and no paint', () => {
		expect(workingTips(settings, false).join(' ')).toMatch(/vine/);
		const text = sheetText(
			{ zones, assign: new Uint8Array() },
			{ width: 1, height: 1, mask: new Float32Array(1) },
			settings
		);
		expect(text).toMatch(/^CHARCOAL VALUE STUDY/);
		expect(text).toContain('WHAT TO SET OUT');
		expect(text).not.toMatch(/PAINTS|parts by volume|puddle|mix/i);
	});
});
