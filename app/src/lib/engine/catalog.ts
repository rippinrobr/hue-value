// Bundled with the app, so every paint is there offline and with no API.
import brands from '../../../../data/brands.json';
import paints from '../../../../data/paints.json';
import { WHITE } from './mixing';
import type { Medium } from './media';
import type {
	BrandId,
	Darks,
	LimitedPaletteId,
	Paint,
	PaletteId,
	Pigment,
	StudySettings
} from './types';

const catalog = paints as unknown as Record<BrandId, Paint[]>;

export interface Line {
	/** "Winsor & Newton Artisan": the line as the paint list and sheet name it. */
	brand: string;
	/** "W&N Artisan": short enough for a switch. */
	short: string;
	white: string;
	medium: Medium;
	paints: Paint[];
}

/** Lines the data has that the app doesn't offer yet: the watercolor lines wait for the API
 * release that accepts them. */
const NOT_YET = new Set<string>([
	'wn-watercolor',
	'cotman',
	'rembrandt-watercolor',
	'van-gogh-watercolor'
]);

export const LINE_IDS = (Object.keys(brands) as BrandId[]).filter((id) => !NOT_YET.has(id));

export const BRANDS = Object.fromEntries(
	LINE_IDS.map((id) => {
		const line = brands[id];
		return [
			id,
			{
				brand: line.label,
				short: line.label.replace(/^Winsor & Newton /, 'W&N '),
				white: line.white,
				medium: line.medium as Medium,
				paints: catalog[id]
			}
		];
	})
) as Record<BrandId, Line>;

/** The lines a study in this medium picks from: its own, or the water-mixable oils that
 * media without a catalog yet (charcoal, graphite) borrow. */
export function linesFor(medium: Medium): BrandId[] {
	const own = LINE_IDS.filter((id) => BRANDS[id].medium === medium);
	return own.length ? own : LINE_IDS.filter((id) => BRANDS[id].medium === 'water-mixable-oil');
}

/** A medium's lines less the ones the painter chose to hide. Should they hide them all, as an
 * old setting could, the medium shows every line. */
export function shownLines(medium: Medium, hidden: readonly string[] = []): BrandId[] {
	const all = linesFor(medium);
	const shown = all.filter((id) => !hidden.includes(id));
	return shown.length ? shown : all;
}

/** The line to use in a medium: this one if it is the medium's and shown, else the same
 * maker's shown line in that medium (Cobra in acrylic is Rembrandt Acrylic), else the medium's
 * first shown line. */
export function fitLine(line: BrandId, medium: Medium, hidden: readonly string[] = []): BrandId {
	const lines = shownLines(medium, hidden);
	if (lines.includes(line)) return line;
	return lines.find((id) => brands[id].brand === brands[line].brand) ?? lines[0];
}

/** A medium's shown lines as choices, for the switches that pick one. `keep` stays listed even
 * when hidden, as the line a study or palette already uses. */
export const lineOptions = (medium: Medium, hidden: readonly string[] = [], keep?: BrandId) =>
	shownLines(
		medium,
		hidden.filter((id) => id !== keep)
	).map((id) => ({
		id,
		label: BRANDS[id].short
	}));

/** A paint to start from in a line: its ultramarine, or its phthalo green. */
export function startingPaint(line: BrandId, kind: 'blue' | 'green' = 'blue'): string {
	const [id, code] = kind === 'blue' ? ['blue', 'PB29'] : ['green', 'PG7'];
	const paints = BRANDS[line].paints;
	return (paints.find((p) => p.id === id) ?? paints.find((p) => p.code === code) ?? paints[0]).id;
}

export const FAMILIES = [
	['blue', 'Blues'],
	['green', 'Greens'],
	['yellow', 'Yellows'],
	['orange', 'Oranges'],
	['red', 'Reds'],
	['pink', 'Pinks and magentas'],
	['violet', 'Violets'],
	['earth', 'Earths'],
	['gray', 'Grays and blacks']
] as const;

export const WHITE_TUBE: Pigment = WHITE;

interface LimitedPalette {
	name: string;
	title: string;
	about: string;
	tubes: Record<BrandId, string[]>;
	roles: string[];
	note?: Partial<Record<BrandId, string>>;
	link?: string;
}

export const LIMITED_PALETTES: Record<LimitedPaletteId, LimitedPalette> = {
	zorn: {
		name: 'Zorn',
		title: 'Zorn palette',
		about:
			"Anders Zorn's four-paint palette: an earth yellow, a warm red, black and white. Black stands in for blue, so the color stays warm and harmonious.",
		tubes: {
			artisan: ['yellow-ochre', 'cadmium-red-light', 'ivory-black'],
			cobra: ['yellow-ochre-227', 'cadmium-red-light-303', 'ivory-black-701'],
			gamblin: ['yellow-ochre', 'cadmium-red-light', 'ivory-black'],
			'wn-oil': ['yellow-ochre', 'cadmium-scarlet', 'ivory-black'],
			rembrandt: ['yellow-ochre-227', 'cadmium-red-light-303', 'ivory-black-701'],
			'wn-acrylic': ['yellow-ochre', 'cadmium-red-light', 'ivory-black'],
			'rembrandt-acrylic': ['yellow-ochre-227', 'cadmium-red-light-303', 'ivory-black-701'],
			winton: ['yellow-ochre', 'cadmium-red-light', 'ivory-black'],
			'gamblin-1980': ['yellow-ochre', 'cadmium-red-light', 'ivory-black'],
			'van-gogh-oil': ['yellow-ochre-227', 'cadmium-red-light-303', 'ivory-black-701'],
			galeria: ['yellow-ochre', 'cadmium-red-hue', 'ivory-black'],
			'van-gogh-acrylic': ['yellow-ochre-227', 'naphthol-red-light-398', 'oxide-black-735'],
			'wn-gouache': ['yellow-ochre', 'cadmium-scarlet', 'ivory-black'],
			'talens-gouache': ['yellow-ochre-227', 'vermilion-311', 'black-intenso-703'],
			'wn-watercolor': ['yellow-ochre', 'cadmium-red', 'ivory-black'],
			cotman: ['yellow-ochre', 'cadmium-red-hue', 'ivory-black'],
			'rembrandt-watercolor': ['yellow-ochre-227', 'cadmium-red-305', 'ivory-black-701'],
			'van-gogh-watercolor': ['yellow-ochre-227', 'permanent-red-light-370', 'ivory-black-701']
		},
		note: {
			'van-gogh-acrylic': 'Van Gogh Acrylic has no ivory black, so this uses Oxide Black (PBk11).',
			'talens-gouache': "Talens Gouache's ivory black is Black Intenso (PBk9)."
		},
		roles: [
			"The palette's yellow. With black it makes muted olive greens.",
			"The palette's red. Warms skin, lips and shadows.",
			'Stands in for blue. With white it reads as a cool blue-gray next to the warm paints.'
		]
	},
	primary: {
		name: 'Primary colors',
		title: 'Primary palette',
		about:
			'A yellow, a magenta-leaning red and a cyan-leaning blue, plus white. The widest range of the four: greens, violets and oranges all mix from these.',
		tubes: {
			artisan: ['cadmium-yellow-light', 'permanent-rose', 'pblue'],
			cobra: ['primary-yellow-275', 'primary-magenta-369', 'primary-cyan-572'],
			gamblin: ['hansa-yellow-medium', 'quinacridone-magenta', 'phthalo-blue'],
			'wn-oil': ['winsor-yellow', 'permanent-rose', 'winsor-blue-green-shade'],
			rembrandt: ['permanent-yellow-light-283', 'quinacridone-rose-366', 'phthalo-blue-green-576'],
			'wn-acrylic': ['azo-yellow-medium', 'permanent-rose', 'phthalo-blue-green-shade'],
			'rembrandt-acrylic': ['azo-yellow-medium-269', 'quinacridone-rose-366', 'phthalo-blue-570'],
			winton: ['cadmium-yellow-pale-hue', 'permanent-rose', 'phthalo-blue'],
			'gamblin-1980': ['hansa-yellow-medium', 'quinacridone-magenta', 'phthalo-blue'],
			'van-gogh-oil': ['azo-yellow-medium-269', 'quinacridone-rose-366', 'phthalo-blue-570'],
			galeria: ['cadmium-yellow-pale-hue', 'permanent-rose', 'phthalo-blue'],
			'van-gogh-acrylic': ['azo-yellow-medium-269', 'quinacridone-rose-366', 'phthalo-blue-570'],
			'wn-gouache': ['spectrum-yellow', 'permanent-rose', 'winsor-blue'],
			'talens-gouache': [
				'lemon-yellow-205',
				'permanent-rose-magenta-397',
				'prussian-blue-phthalo-566'
			],
			'wn-watercolor': ['winsor-yellow', 'permanent-rose', 'winsor-blue-green-shade'],
			cotman: ['lemon-yellow-hue', 'permanent-rose', 'intense-blue-phthalo-blue'],
			'rembrandt-watercolor': [
				'azo-yellow-medium-247',
				'quinacridone-rose-366',
				'phthalo-blue-greenish-576'
			],
			'van-gogh-watercolor': ['azo-yellow-medium-269', 'quinacridone-rose-366', 'phthalo-blue-570']
		},
		roles: [
			'Primary yellow. With the blue it makes greens; with the red, oranges.',
			'Primary red, leaning magenta. With the blue it makes violets.',
			'Primary blue, leaning cyan. Very strong, so add it in small amounts.'
		]
	},
	warmcool: {
		name: 'Warm & cool',
		title: 'Warm & cool palette',
		about:
			"Anna Wakitsch's warm & cool palette: transparent red oxide, ivory black and white. A warm string of red-oranges and a cool string of grays combine into skin tones.",
		tubes: {
			artisan: ['burnt-sienna', 'ivory-black'],
			cobra: ['transparent-oxide-red-378', 'ivory-black-701'],
			gamblin: ['transparent-earth-red', 'ivory-black'],
			'wn-oil': ['transparent-brown-oxide', 'ivory-black'],
			rembrandt: ['transparent-oxide-red-378', 'ivory-black-701'],
			'wn-acrylic': ['burnt-sienna', 'ivory-black'],
			'rembrandt-acrylic': ['transparent-oxide-red-378', 'ivory-black-701'],
			winton: ['burnt-sienna', 'ivory-black'],
			'gamblin-1980': ['transparent-red-oxide', 'ivory-black'],
			'van-gogh-oil': ['transparent-oxide-red-378', 'ivory-black-701'],
			galeria: ['burnt-sienna', 'ivory-black'],
			'van-gogh-acrylic': ['burnt-sienna-411', 'oxide-black-735'],
			'wn-gouache': ['burnt-sienna', 'ivory-black'],
			'talens-gouache': ['burnt-sienna-411', 'black-intenso-703'],
			'wn-watercolor': ['burnt-sienna', 'ivory-black'],
			cotman: ['burnt-sienna', 'ivory-black'],
			'rembrandt-watercolor': ['transparent-oxide-red-378', 'ivory-black-701'],
			'van-gogh-watercolor': ['burnt-sienna-411', 'ivory-black-701']
		},
		roles: [
			'The warm string. Makes the red-oranges and, mixed with the grays, the skin tones.',
			'The cool string. With white it makes the cool grays.'
		],
		note: {
			artisan:
				'Artisan has no transparent red oxide, so this uses Burnt Sienna (PR101), the substitute Wakitsch suggests.',
			'wn-oil':
				"Winsor & Newton's transparent red oxide is called Transparent Brown Oxide (PR101).",
			'wn-acrylic':
				'Professional Acrylic has no transparent red oxide, so this uses its transparent Burnt Sienna (PR101).',
			winton:
				'Winton has no transparent red oxide, so this uses its transparent Burnt Sienna (PR101).',
			galeria:
				'Galeria has no transparent red oxide, so this uses its transparent Burnt Sienna (PR101).',
			'van-gogh-acrylic':
				'Van Gogh Acrylic has no transparent red oxide or ivory black, so this uses Burnt Sienna (PR101) and Oxide Black (PBk11).',
			'wn-gouache':
				'Designers Gouache has no transparent red oxide, so this uses Burnt Sienna (PR101).',
			'talens-gouache':
				'Talens Gouache has no transparent red oxide or ivory black, so this uses Burnt Sienna (PR101) and Black Intenso (PBk9).',
			'wn-watercolor':
				'Professional Watercolour has no transparent red oxide, so this uses its transparent Burnt Sienna (PR101).',
			cotman:
				'Cotman has no transparent red oxide, so this uses its transparent Burnt Sienna (PR101).',
			'van-gogh-watercolor':
				'Van Gogh Watercolour has no transparent red oxide, so this uses Burnt Sienna (PR101).'
		},
		link: 'https://static1.squarespace.com/static/58b31bad8419c27c671d830e/t/621bc4370dbe0161563501be/1645986887818/Mixing_the_warm_cool_palette_Anna_Wakitsch.pdf'
	}
};

export const paintById = (brand: BrandId, id: string | null | undefined) =>
	BRANDS[brand].paints.find((p) => p.id === id);

export function requirePaint(brand: BrandId, id: string): Paint {
	const paint = paintById(brand, id);
	if (!paint) throw new Error(`No paint ${id} in ${brand}`);
	return paint;
}

export const limitedDef = (palette: PaletteId) => {
	if (palette === 'mono' || palette === 'custom') {
		throw new Error(`${palette} has no built-in palette definition`);
	}
	return LIMITED_PALETTES[palette];
};

export const paletteTubes = (palette: PaletteId, brand: BrandId) =>
	limitedDef(palette).tubes[brand].map((id) => requirePaint(brand, id));

/** The tubes a limited study mixes from, built-in or saved, without white. */
export function studyTubes(settings: StudySettings) {
	if (settings.palette !== 'custom') return paletteTubes(settings.palette, settings.brand);
	if (!settings.saved) throw new Error('A custom palette needs its saved tubes');
	return settings.saved.tubes.map((id) => requirePaint(settings.brand, id));
}

/** A limited study's palette as the text names it: its name, title and each tube's role. */
export function studyPalette(settings: StudySettings): {
	name: string;
	title: string;
	roles: string[];
} {
	if (settings.palette !== 'custom') return limitedDef(settings.palette);
	const name = settings.saved?.name ?? 'Your palette';
	return { name, title: name, roles: studyTubes(settings).map(() => 'From your palette.') };
}

/** The tube that deepens a one-color study's darks, `key` choosing which: its catalog
 * partners, or a saved palette's own darkener and partner. */
export function darkPartner(settings: StudySettings, key: Darks = settings.darks) {
	const id = settings.saved ? settings.saved[key] : paintById(settings.brand, settings.pig)?.[key];
	return paintById(settings.brand, id);
}

/** The same tube in another line, so switching lines keeps the color when it can. */
export function matchingPaint(id: string, from: BrandId, to: BrandId) {
	const tube = paintById(from, id);
	if (!tube) return null;
	const key = (name: string) =>
		name
			.toLowerCase()
			.replace(/\s+\d+$/, '')
			.replace(/\(.*\)/, '')
			.replace(/grey/g, 'gray')
			.replace(/\s+/g, ' ')
			.trim();
	const match = paintById(to, id) ?? BRANDS[to].paints.find((p) => key(p.name) === key(tube.name));
	return match ? match.id : null;
}
