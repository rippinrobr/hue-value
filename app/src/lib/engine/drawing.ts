// What to draw each tone with, for the value-only media. Charcoal runs from the paper through
// vine, willow and charcoal pencil to compressed stick; graphite through the grades 2H to 8B.
// Each tone gets the tool whose range holds its value, and a pressure for where in that range
// it sits. The values are starting guesses on white drawing paper, to be tuned.
import type { Medium } from './media';
import type { StudySettings } from './types';

export type Pressure = 'light' | 'medium' | 'firm';

export interface DrawingTool {
	id: string;
	/** "Vine charcoal": as the tool list names it. */
	name: string;
	/** In the tool list, after the name. */
	desc: string;
	/** The lightest and darkest values (L*) it covers. The paper has no darkest. */
	lightest: number;
	darkest: number;
}

/** A tone's tool. The paper has no pressure. `short` when the tone is darker than the
 * darkest tool reaches. */
export interface ToneTool {
	tool: DrawingTool;
	pressure: Pressure | null;
	short: boolean;
}

export interface DrawingMedium {
	tools: DrawingTool[];
	/** The darkest value the darkest tool reaches. */
	floor: number;
	/** What to set out besides the tools. */
	extras: { name: string; desc: string }[];
	tips: string[];
	/** Under a tone's tool when it is the darkest reachable. */
	shortNote: string;
}

const PAPER: DrawingTool = {
	id: 'paper',
	name: 'The paper',
	desc: 'Left bare, or lifted back to with a kneaded eraser.',
	lightest: 100,
	darkest: 90
};

const KNEADED = {
	name: 'Kneaded eraser',
	desc: 'Lifts tone back toward the paper. Shape it to a point for small lights.'
};

const CHARCOAL: DrawingMedium = {
	// Lightest to darkest: vine is a little lighter and softer than willow, and a charcoal
	// pencil comes close behind a compressed stick.
	tools: [
		PAPER,
		{
			id: 'vine',
			name: 'Vine charcoal',
			desc: 'Soft and light, and easy to lift. For the light grays and the first lay-in.',
			lightest: 90,
			darkest: 70
		},
		{
			id: 'willow',
			name: 'Willow charcoal',
			desc: 'A little darker and denser than vine. For the light to middle grays.',
			lightest: 70,
			darkest: 50
		},
		{
			id: 'pencil',
			name: 'Charcoal pencil',
			desc: 'Middle to dark grays, with a point for edges and detail.',
			lightest: 50,
			darkest: 30
		},
		{
			id: 'compressed',
			name: 'Compressed charcoal stick',
			desc: 'The deepest blacks. Hard to erase, so it goes on last.',
			lightest: 30,
			darkest: 14
		}
	],
	floor: 14,
	extras: [
		{
			name: 'Charcoal or drawing paper with some tooth',
			desc: 'The tooth holds the charcoal. Smooth paper stays pale.'
		},
		KNEADED,
		{
			name: 'Fixative spray',
			desc: 'Optional. Keeps the finished study from smudging.'
		}
	],
	tips: [
		'Lay in the big shapes with vine, lightly. It wipes off with a cloth, so the drawing can still move.',
		'Keep the paper clean where the lightest lights go. Charcoal never lifts all the way back to white, so protect those shapes from the start.',
		'Build from light to dark: vine, then willow, then the charcoal pencil, and the compressed stick last of all. Compressed charcoal is hard to erase.',
		'Change tone with pressure as well as the stick: light pressure for the lighter tones a stick covers, firm for the darker ones.',
		'Squint at your photo and the drawing side by side. Fix the big value shapes before any detail.'
	],
	shortNote: 'As dark as charcoal goes. The real tone is a little darker.'
};

const GRADE = (id: string, value: number, desc: string): DrawingTool => ({
	id,
	name: `${id} pencil`,
	desc,
	// Each grade covers a few values either side of what it gives at medium pressure.
	lightest: value + 5,
	darkest: value - 5
});

const GRAPHITE: DrawingMedium = {
	tools: [
		PAPER,
		GRADE('2H', 80, 'Hard and pale. For the lightest grays; press gently, it dents the paper.'),
		GRADE('HB', 68, 'Middle of the range. Light grays and careful edges.'),
		GRADE('B', 60, 'A little softer than HB. Light to middle grays.'),
		GRADE('2B', 52, 'Soft. The middle grays.'),
		GRADE('4B', 42, 'Softer and darker. Middle to dark grays.'),
		GRADE('6B', 33, 'Very soft. The dark grays.'),
		GRADE('8B', 26, 'The softest and darkest. The deepest darks.')
	],
	floor: 21,
	extras: [
		{
			name: 'Smooth drawing paper',
			desc: 'Takes graphite evenly. A heavier sheet stands up to erasing.'
		},
		KNEADED
	],
	tips: [
		'Draw the outlines of the big value shapes lightly with the hard pencil, and keep the paper clean where the lightest lights go.',
		'Work from light to dark: the hard grades first, then the softer ones on top. A hard pencil over soft graphite slides and polishes it.',
		'Change tone with pressure as well as the grade: light pressure for the lighter tones a grade covers, firm for the darker ones.',
		'Build the darks in layers, not by pressing hard. Heavy graphite shines and looks lighter at an angle.',
		'Squint at your photo and the drawing side by side. Fix the big value shapes before any detail.'
	],
	shortNote: 'As dark as graphite goes. The real tone is a little darker, and it shines.'
};

const DRAWING: Partial<Record<Medium, DrawingMedium>> = {
	charcoal: CHARCOAL,
	graphite: GRAPHITE
};

/** The drawing tools and notes for a value-only medium, or undefined for paint. */
export const drawingMedium = (settings: Pick<StudySettings, 'med'>): DrawingMedium | undefined =>
	DRAWING[settings.med];

/** The tool and pressure for a tone of value L (L*, 0 to 100). */
export function toneTool(medium: DrawingMedium, L: number): ToneTool {
	const { tools, floor } = medium;
	// The paper for the lightest tones, else the tool whose range holds L, else the nearest.
	let tool = tools[0];
	if (L < tool.darkest) {
		let best = Infinity;
		for (const t of tools.slice(1)) {
			const off = L > t.lightest ? L - t.lightest : L < t.darkest ? t.darkest - L : 0;
			if (off < best) {
				best = off;
				tool = t;
			}
		}
	}
	if (tool.id === 'paper') return { tool, pressure: null, short: false };
	// Thirds of the range: the lightest third light, the darkest firm.
	const at = (tool.lightest - L) / (tool.lightest - tool.darkest);
	const pressure: Pressure = at < 1 / 3 ? 'light' : at < 2 / 3 ? 'medium' : 'firm';
	return { tool, pressure, short: L < floor };
}

/** "Vine charcoal, light pressure", or "Leave the paper". */
export function toneToolText(t: ToneTool) {
	if (!t.pressure)
		return { main: 'Leave the paper', sub: 'or lift back to it with a kneaded eraser' };
	return { main: `${t.tool.name}, ${t.pressure} pressure`, sub: t.tool.desc };
}
