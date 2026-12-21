// Everything the app says about a study: recipes, paint lists, tips and the sheet text.
import { grayHex, hex, labOf } from '@huevalue/color';
import { BRANDS, paintById, requirePaint } from '@huevalue/paints';
import { darkPartner, studyPalette, studyTubes } from './palette';
import { isToneStudy, studyMedium, type StudyKind } from './media';
import { drawingMedium, toneTool, toneToolText, type DrawingMedium } from './drawing';
import { PAPER, WHITE, mix, wash } from '@huevalue/paints';
import { fmt, nice, parts } from './parts';
import type {
	Contrast,
	Paint,
	PaintListItem,
	PhotoMask,
	Recipe,
	StudySettings,
	Study,
	Zone
} from './types';

// A study in tones: one color, or a value-only medium. Charcoal and graphite are drawn, so
// they get tools in place of paints, recipes and tips.
const isMono = isToneStudy;
const drawn = drawingMedium;

// A paint's name inside a sentence: favorites read as 'the blue', others keep their proper name.
const short = (t: Paint) => (t.fav ? t.label.toLowerCase() : t.label);

/** Watercolor: paint thinned with water over the paper, and no white paint. */
const washes = (settings: StudySettings) => studyMedium(settings).group === 'transparent';

/** How strong a wash is, in the words painters use for it, from the palest to paint with
 * barely any water. The bounds are wash strengths from the model. */
const STRENGTHS: [number, string, string][] = [
	[0.06, 'very pale wash', 'Like weak tea: a touch of paint in a lot of water.'],
	[0.15, 'pale wash', 'Like tea: a little paint in plenty of water.'],
	[0.35, 'medium wash', 'Like milk: paint and water in about equal measure.'],
	[0.7, 'strong wash', 'Like cream: more paint than water.'],
	[Infinity, 'full strength', 'Like butter: paint with barely any water.']
];

export function washStrength(c: number) {
	const [, name, like] = STRENGTHS.find(([upTo]) => c < upTo) as [number, string, string];
	return { name, like };
}

const PAPER_RECIPE: Recipe = {
	main: 'Leave the paper white',
	sub: 'Lightest tone. No paint: the paper is your white.'
};

const and = (a: string[]) =>
	a.length < 2 ? a[0] : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

/** A study's paints with what lightens them: "Yellow Ochre, Cadmium Red Light, Ivory Black and
 * Titanium White", or for watercolor "Yellow Ochre, Cadmium Red Light and Ivory Black, thinned
 * with water". */
export function withLightener(names: string[], settings: StudySettings) {
	return washes(settings)
		? `${and(names)}, thinned with water`
		: and([...names, BRANDS[settings.brand].white]);
}

/** A one-color watercolor tone: a wash of the paint, or the bare paper. */
function washText(z: Zone, p: Paint, settings: StudySettings): Recipe {
	const deep = z.deep as number;
	if (deep > 0) {
		const b = paintById(settings.brand, z.partner) as Paint;
		const n = nice((1 - deep) / deep);
		const mixed =
			n >= 40
				? `${p.name} with a touch of ${b.name}`
				: n < 1
					? `1 part ${p.name} : ${parts(nice(deep / (1 - deep)))} ${b.name}`
					: `${parts(n)} ${p.name} : 1 part ${b.name}`;
		const why =
			settings.darks === 'comp'
				? `The ${short(b)} is the complement: it darkens and slightly grays the ${short(p)}.`
				: `The ${short(b)} darkens the ${short(p)} and keeps it in the same color family.`;
		return { main: `${mixed}, full strength`, sub: `Barely any water. ${why}` };
	}
	if (z.lim === 'paper' || (z.c as number) < 0.002) return PAPER_RECIPE;
	const strength = washStrength(z.c as number);
	return { main: `${p.name}, ${strength.name}`, sub: strength.like };
}

export function ratioText(z: Zone, p: Paint, settings: StudySettings): Recipe {
	if (washes(settings)) return washText(z, p, settings);
	const c = z.c as number;
	const deep = z.deep as number;
	if (deep > 0) {
		const b = paintById(settings.brand, z.partner) as Paint;
		const n = nice((1 - deep) / deep);
		const why =
			settings.darks === 'comp'
				? `The ${short(b)} is the complement: it darkens and slightly grays the ${short(p)}.`
				: `The ${short(b)} darkens the ${short(p)} and keeps it in the same color family.`;
		if (n >= 40) {
			return {
				main: `${p.name} with a touch of ${b.name}`,
				sub: `No white. About ${fmt(n)} : 1, a knife-tip of ${short(b)}. ${why}`
			};
		}
		if (n < 1) {
			return {
				main: `1 part ${p.name} : ${parts(nice(deep / (1 - deep)))} ${b.name}`,
				sub: `No white. ${why}`
			};
		}
		return { main: `${parts(n)} ${p.name} : 1 part ${b.name}`, sub: `No white. ${why}` };
	}
	if (z.lim === 'white' || c < 0.002) {
		return {
			main: 'Titanium White only',
			sub: 'Lightest tone. Use white straight from the tube.'
		};
	}
	if (z.lim === 'dark' || c > 0.985) {
		return { main: `${p.name} only`, sub: 'Use the paint straight, no white.' };
	}
	if (c < 0.5) {
		const n = nice((1 - c) / c);
		const part = `1 part ${p.name} : ${parts(n)} white`;
		if (n >= 60) {
			return {
				main: `White with a trace of ${p.name}`,
				sub: `About ${part}. Pick up a pin-head of dark on the knife tip.`
			};
		}
		return { main: part, sub: `${Math.round(c * 100)}% ${p.name} by volume` };
	}
	const n = nice(c / (1 - c));
	return {
		main: `${parts(n)} ${p.name} : 1 part white`,
		sub: `${Math.round(c * 100)}% ${p.name} by volume`
	};
}

export function recipeText(z: Zone, settings?: StudySettings): Recipe {
	const watercolor = settings ? washes(settings) : false;
	if (watercolor && (z.lim === 'paper' || !z.c)) return PAPER_RECIPE;
	const weights = z.w as number[];
	const items = (z.comps ?? []).map((c, j) => ({ c, w: weights[j] })).filter((x) => x.w > 0.001);
	const nm = (x: { c: { id: string; name: string } }) => (x.c.id === 'white' ? 'white' : x.c.name);
	const strength = watercolor ? washStrength(z.c as number) : null;
	if (items.length === 1) {
		if (strength) return { main: `${items[0].c.name}, ${strength.name}`, sub: strength.like };
		return {
			main: items[0].c.id === 'white' ? 'Titanium White only' : `${items[0].c.name} only`,
			sub: 'Straight from the tube.'
		};
	}
	items.sort((a, b) => +(a.c.id === 'white') - +(b.c.id === 'white') || b.w - a.w);
	const maxW = Math.max(...items.map((x) => x.w));
	const main = items.filter((x) => x.w >= maxW / 25);
	const touch = items.filter((x) => x.w < maxW / 25);
	const base = Math.min(...main.map((x) => x.w));
	let text =
		main.length === 1
			? nm(main[0]).replace(/^white$/, 'Titanium White')
			: main.map((x) => `${parts(nice(x.w / base))} ${nm(x)}`).join(' : ');
	if (touch.length) text += ` + a touch of ${and(touch.map(nm))}`;
	const pc = (v: number) => (v < 0.01 ? 'under 1%' : `${Math.round(v * 100)}%`);
	const shares = `${items.map((x) => `${x.c.id === 'white' ? 'White' : x.c.name} ${pc(x.w)}`).join(', ')} by volume`;
	if (strength)
		return { main: `${text}, ${strength.name}`, sub: `${strength.like} Paints ${shares}.` };
	return { main: text, sub: shares };
}

export function gamutNote(z: Zone) {
	if ((z.err as number) <= 10) return '';
	const ml = labOf(z.mix);
	const tc = Math.hypot(z.a as number, z.b as number);
	const mc = Math.hypot(ml[1], ml[2]);
	return tc > mc + 8
		? 'This palette cannot mix a color this vivid. This is the closest it gets.'
		: 'This is the closest this palette gets. The hue is a little off from the photo.';
}

export function zoneRecipe(z: Zone, settings: StudySettings): Recipe {
	const d = drawn(settings);
	if (d) return toneToolText(toneTool(d, z.L));
	return isMono(settings)
		? ratioText(z, requirePaint(settings.brand, settings.pig), settings)
		: recipeText(z, settings);
}

/** The paints a study's mixes use, as its Mixes step lists them: "Yellow Ochre, Cadmium Red
 * Light, Ivory Black and Titanium White". Empty for charcoal and graphite. */
export function paintsUsed(settings: StudySettings) {
	if (drawn(settings)) return '';
	const tubes = isToneStudy(settings)
		? [requirePaint(settings.brand, settings.pig).name]
		: studyTubes(settings).map((t) => t.name);
	return withLightener(tubes, settings);
}

export function paintNote(p: Paint) {
	if (p.note) return p.note;
	const v = (p.pureL / 10).toFixed(1);
	return `Pigments ${p.code}. Straight from the tube it reaches about value ${v}${p.pureL > 45 ? ', so the darker tones lean on the partner paint.' : '.'}`;
}

/** Under a one-color tone its paint can't reach. Watercolor can't go darker than its paint
 * at full strength, so it says which paint falls short. */
function shortNote(z: Zone, settings: StudySettings) {
	const judge = 'The real tone is a bit darker, so judge it against its neighbors.';
	if (!washes(settings)) return `As dark as these two paints go. ${judge}`;
	if ((z.deep as number) > 0) return `As dark as these two paints go at full strength. ${judge}`;
	const p = requirePaint(settings.brand, settings.pig);
	return `${p.name} can't get this dark, even at full strength. ${judge}`;
}

/** The sentence under a mix when it can't reach its target. */
export const mixWarning = (z: Zone, settings: StudySettings) =>
	drawn(settings)
		? z.short
			? (drawn(settings) as DrawingMedium).shortNote
			: ''
		: isMono(settings)
			? z.short
				? shortNote(z, settings)
				: ''
			: gamutNote(z);

export function saveName(
	kind: 'sheet' | 'values' | 'map',
	zones: Zone[],
	settings: StudySettings,
	date: Date
) {
	const mono = isMono(settings);
	const d = drawn(settings);
	const word = d
		? studyMedium(settings).label
		: mono
			? requirePaint(settings.brand, settings.pig).label
			: studyPalette(settings).name;
	const slug = word
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	if (kind === 'sheet')
		return `${d ? 'drawing' : 'painting'}-sheet-${slug}-${date.toISOString().slice(0, 10)}.png`;
	const prefix = kind === 'values' ? 'values-' : mono ? 'value-map-' : 'color-map-';
	return `${prefix}${slug}-${zones.length}${mono ? '-tones.png' : '-colors.png'}`;
}

/** The medium's optional extra, such as a painting medium, in the paint list. */
function extra(settings: StudySettings, kind: StudyKind): PaintListItem[] {
	const e = studyMedium(settings).extra;
	return e ? [{ chip: 'transparent', name: e.name, desc: e.desc(kind) }] : [];
}

/** The medium's tip about drying or layering. */
function dryTip(settings: StudySettings, kind: StudyKind): string[] {
	const tip = studyMedium(settings).dryTip;
	return tip ? [tip(kind)] : [];
}

/** Watercolor's white is the paper: it says how many tones or colors leave it bare. */
function paperItem(zones: Zone[], unit: 'tone' | 'color'): PaintListItem {
	const bare = zones.filter((z) => z.lim === 'paper').length;
	const of = zones.length;
	const which =
		bare === 0
			? `No ${unit} is the bare paper.`
			: `${bare === of ? `Every ${unit} is` : bare === 1 ? `One ${unit} is` : `${bare} of ${of} ${unit}s are`} the bare paper, so plan where to leave it.`;
	return {
		chip: hex(PAPER.rgb),
		name: 'Watercolor paper',
		desc: `Your white: watercolor has no white paint, so lighter means more water. ${which}`
	};
}

function monoPaints(zones: Zone[], settings: StudySettings): PaintListItem[] {
	const p = requirePaint(settings.brand, settings.pig);
	const b = darkPartner(settings);
	const pal = BRANDS[settings.brand];
	const deepCount = zones.filter((z) => (z.deep as number) > 0).length;
	const watercolor = washes(settings);
	const paints: PaintListItem[] = [
		{
			chip: hex(watercolor ? wash(1, p) : mix(1, p)),
			name: `${pal.brand} ${p.name} (${p.code})`,
			label: p.name,
			desc: watercolor
				? 'Your main color. Every tone is this, thinned with water to a different strength.'
				: 'Your main color. The light and middle tones are this plus white.'
		},
		watercolor
			? paperItem(zones, 'tone')
			: {
					chip: hex(WHITE.rgb),
					name: `${pal.brand} ${pal.white}`,
					label: pal.white,
					desc: 'Opaque, strong white. The light tones are mostly white, so have plenty.'
				}
	];
	if (deepCount && b) {
		paints.push({
			chip: hex(watercolor ? wash(1, b) : mix(1, b)),
			name: `${pal.brand} ${b.name} (${b.fav ? `${b.label.toLowerCase()}, ` : ''}small amount)`,
			label: b.name,
			desc: `${deepCount} dark tone${deepCount > 1 ? 's are' : ' is'} darker than ${p.name} can reach. ${
				settings.darks === 'comp'
					? `${b.label} is its complement, so it darkens and slightly grays it for quieter, richer shadows.`
					: `${b.label} darkens it while keeping the painting in one color family.`
			}`
		});
	}
	paints.push(...extra(settings, 'mono'));
	return paints;
}

function limitedPaints(zones: Zone[], settings: StudySettings): PaintListItem[] {
	const def = studyPalette(settings);
	const pal = BRANDS[settings.brand];
	const tubes = studyTubes(settings);
	const n = zones.length;
	const used = (j: number) => zones.filter((z) => (z.w as number[])[j] > 0.001).length;
	const list: PaintListItem[] = tubes.map((t, j) => ({
		chip: hex(t.rgb),
		name: `${pal.brand} ${t.name} (${t.code})`,
		label: t.name,
		// Watercolor thins with water where the roles say white.
		desc: `${washes(settings) ? def.roles[j].replace('With white', 'Thinned with water') : def.roles[j]} Used in ${used(j)} of ${n} mixes.`
	}));
	list.push(
		washes(settings)
			? paperItem(zones, 'color')
			: {
					chip: hex(WHITE.rgb),
					name: `${pal.brand} ${pal.white}`,
					label: pal.white,
					desc: `Lightens every mix. Used in ${used(tubes.length)} of ${n} mixes, so have plenty.`
				}
	);
	list.push(...extra(settings, 'limited'));
	return list;
}

/** "Tones 1 and 2.", or "Every tone." */
function whichTones(numbers: number[], of: number) {
	if (numbers.length === of) return 'Every tone.';
	if (numbers.length === 1) return `Tone ${numbers[0]}.`;
	return `Tones ${numbers.slice(0, -1).join(', ')} and ${numbers.at(-1)}.`;
}

/** A drawing's tools, lightest first, each saying which tones it draws, then the paper and
 * eraser. */
function drawingTools(zones: Zone[], d: DrawingMedium): PaintListItem[] {
	const tones = d.tools.map(() => [] as number[]);
	zones.forEach((z, i) => tones[d.tools.indexOf(toneTool(d, z.L).tool)].push(i + 1));
	const list: PaintListItem[] = [];
	d.tools.forEach((t, j) => {
		if (!tones[j].length) return;
		list.push({
			chip: grayHex(t.id === 'paper' ? 96 : (t.lightest + t.darkest) / 2),
			name: t.name,
			desc: `${t.desc} ${whichTones(tones[j], zones.length)}`
		});
	});
	for (const e of d.extras) list.push({ chip: 'transparent', ...e });
	return list;
}

export function paintList(zones: Zone[], settings: StudySettings) {
	const d = drawn(settings);
	if (d) return drawingTools(zones, d);
	return isMono(settings) ? monoPaints(zones, settings) : limitedPaints(zones, settings);
}

const PUNCHY: Contrast[] = ['punchy', 'bold'];

/** One color in watercolor: washes from the palest up, with the paper saved for the lightest. */
function monoWashTips(settings: StudySettings, brightened: boolean) {
	const p = requirePaint(settings.brand, settings.pig);
	const b = darkPartner(settings);
	const tips = [
		'Mix a puddle for each tone before you start, in separate wells, from the palest wash to the strongest. Make more of the tones with the largest share of the picture.',
		`For the pale washes, start with clean water and add the ${short(p)} a little at a time. It is easier to strengthen a wash than to thin one.`,
		b
			? `For the darkest tones, mix the ${short(b)} into the ${short(p)} with barely any water. Too much shifts the hue.`
			: `The darkest tone is ${p.name} with as little water as you can brush.`,
		'Check each wash by brushing a stripe on a scrap of the same paper, next to the same area of a grayscale print of your photo. Squint to compare.',
		...dryTip(settings, 'mono'),
		'Work from light to dark: leave the paper for the lightest tone, lay the pale washes first, then build up to the darks. You can always darken a passage, but you can hardly lighten it.'
	];
	if (PUNCHY.includes(settings.contrast) || settings.key === 'brighter' || brightened) {
		tips.push(
			'For extra color punch, lay your focal area in one strong wash rather than many pale layers, which can turn muddy.'
		);
	}
	return tips;
}

function monoTips(settings: StudySettings, brightened: boolean) {
	if (washes(settings)) return monoWashTips(settings, brightened);
	const p = requirePaint(settings.brand, settings.pig);
	const b = darkPartner(settings);
	const tips = [
		'Mix every tone before you start painting, in separate puddles, lightest to darkest. Make more of the tones with the largest share of the image.',
		`For the light tones, add the ${short(p)} into the white a little at a time. ${p.name} is far stronger than white, so going the other way wastes paint.`,
		b
			? `For the darkest tones, add the ${short(b)} into the ${short(p)} with the knife tip, a little at a time. Too much shifts the hue.`
			: `The darkest tone is ${p.name} straight from the tube.`,
		'Check each puddle by dabbing it on a scrap card and holding it against the same area of a grayscale print of your photo. Squint to compare.',
		...dryTip(settings, 'mono'),
		'Paint in tone order: block in the darkest shapes first, then work up to the lights.'
	];
	if (PUNCHY.includes(settings.contrast) || settings.key === 'brighter' || brightened) {
		tips.push(
			'For extra color punch, keep the mixes with the least white (the middle tones) in your focal area. White makes a color paler as well as lighter, so the strongest color sits in the middle values.'
		);
	}
	return tips;
}

function limitedTips(settings: StudySettings) {
	const t = studyTubes(settings);
	const watercolor = washes(settings);
	// What makes a paint lighter: white, or for watercolor more water.
	const lighter = watercolor ? 'thinned with water' : 'with white';
	const strings = watercolor ? 'thinned with water' : 'and white';
	const tips = [
		'Mix every color before you start, in separate puddles. Make more of the colors with the largest share of the picture.',
		watercolor
			? 'Match value first, then hue. Brush each wash on a scrap of the same paper, let it dry, and hold it next to the same area of your photo. A mix with the right value but slightly off hue still reads correctly.'
			: 'Match value first, then hue. Dab each mix on a card next to the same area of your photo and squint. A mix with the right value but slightly off hue still reads correctly.'
	];
	if (settings.palette === 'zorn') {
		tips.push(
			`Zorn has no real blue. ${t[2].name} ${lighter} looks blue-gray next to the warm ochre and red, so let it do the job of blue in skies, eyes and shadows.`,
			watercolor
				? `For skin, start from a pale wash of ${t[0].name} and ${t[1].name}, then cool the shadow side with a little of a pale ${t[2].name} wash.`
				: `For skin, start from ${t[0].name}, ${t[1].name} and white, then cool the shadow side with a little of the black-and-white gray.`
		);
	}
	if (settings.palette === 'primary') {
		tips.push(
			'Primaries make the brightest mixes of these palettes. Browns and grays come from mixing all three, so add the third color a little at a time to dull a mix.',
			`${t[2].name} is the strongest paint here. Add it in specks.`
		);
	}
	if (settings.palette === 'warmcool') {
		tips.push(
			`Mix two strings first, at values 1, 3, 5, 7 and 9: cool grays from ${t[1].name} ${strings}, and warm red-oranges from ${t[0].name} ${strings}.`,
			'For basic skin tones, mix 2 parts of a red-orange with 1 part of the gray at the same value.',
			'Blend toward the red-oranges for warmer cheeks and lips, and toward the grays for hair and cooler notes. Use the grays for blue eyes and backgrounds.'
		);
	}
	tips.push(
		...dryTip(settings, 'limited'),
		watercolor
			? 'Work from light to dark: leave the paper for the lightest colors, lay the pale washes first, then build up to the darks.'
			: 'Paint from dark to light: block in the darkest shapes first, then work up to the lights.'
	);
	return tips;
}

export function workingTips(settings: StudySettings, brightened: boolean) {
	const d = drawn(settings);
	if (d) return d.tips;
	return isMono(settings) ? monoTips(settings, brightened) : limitedTips(settings);
}

export function studyTitle(settings: StudySettings) {
	if (drawn(settings)) return `${studyMedium(settings).label} value study`;
	return isMono(settings)
		? `${requirePaint(settings.brand, settings.pig).name} value study`
		: `${studyPalette(settings).title} study`;
}

/** The study's line and medium, for the sheet's header: "Gamblin oil". A line whose own name
 * says the medium stands alone: "Rembrandt Acrylic", "Van Gogh Watercolour". */
export function lineAndMedium(settings: StudySettings) {
	const medium = studyMedium(settings);
	if (drawn(settings)) return medium.label;
	const { brand } = BRANDS[settings.brand];
	const says = brand.toLowerCase().replace('watercolour', 'watercolor').endsWith(` ${medium.noun}`);
	return says ? brand : `${brand} ${medium.noun}`;
}

export function studyMeta(zones: Zone[], settings: StudySettings) {
	// A line from another medium, as a palette saved in an oil line used in acrylic, is
	// followed by the study's medium.
	const medium = studyMedium(settings);
	const line = BRANDS[settings.brand];
	const brand = drawn(settings)
		? medium.label
		: line.brand + (line.medium === medium.id ? '' : ` ${medium.noun}`);
	if (!isMono(settings)) return `${zones.length} colors · ${brand}`;
	const vmin = (zones[0].L / 10).toFixed(1);
	const vmax = (zones[zones.length - 1].L / 10).toFixed(1);
	return `${zones.length} tones · values ${vmin} to ${vmax} · ${brand}`;
}

export function adjustmentSummary(settings: StudySettings, brightened: boolean) {
	const mono = isMono(settings);
	const bits = [mono ? `${settings.n} tones` : `${settings.nColors} colors`];
	if (mono && settings.mode === 'even') bits.push('even steps');
	if (settings.contrast !== 'natural') bits.push(`${settings.contrast} contrast`);
	if (settings.key !== 'natural') bits.push(settings.key);
	if (brightened) bits.push('area brightened');
	return bits.join(' · ');
}

export const toneWarning = (z: Zone, settings: StudySettings) =>
	isMono(settings)
		? z.short
			? `darkest reachable with ${drawn(settings) ? studyMedium(settings).noun : 'these paints'}`
			: ''
		: gamutNote(z);

/** The plain-text version of the painting sheet. */
export function sheetText(study: Study, channels: PhotoMask, settings: StudySettings) {
	const { zones } = study;
	const mono = isMono(settings);
	const unit = mono ? 'Tone' : 'Color';
	const anyMask = channels.mask.some((v) => v > 0);
	const summaryArea = anyMask && settings.lift > 0;
	const out = [
		studyTitle(settings).toUpperCase(),
		`${settings.label} · ${studyMeta(zones, settings)} · ${adjustmentSummary(settings, summaryArea)}`,
		'',
		drawn(settings) ? 'WHAT TO SET OUT' : 'PAINTS'
	];
	for (const item of paintList(zones, settings)) out.push(`- ${item.name}: ${item.desc}`);
	out.push('', `${mono ? 'TONES' : 'COLORS'} (darkest to lightest)`);
	zones.forEach((z, i) => {
		const r = zoneRecipe(z, settings);
		const warn = toneWarning(z, settings);
		out.push(
			`${unit} ${i + 1} | value ${(z.L / 10).toFixed(1)} | ${Math.round(z.area * 100)}% of image | ${r.main} (${r.sub})${warn ? ` | ${warn}` : ''}`
		);
	});
	out.push('', 'TIPS');
	workingTips(settings, anyMask).forEach((tip, i) => out.push(`${i + 1}. ${tip}`));
	out.push(
		'',
		drawn(settings)
			? 'Tools and pressures are a starting point. Papers and brands vary, so test a patch of each tone against your reference.'
			: washes(settings)
				? 'Wash strengths and ratios are model estimates. Test each wash on a scrap of the same paper and let it dry before judging it.'
				: 'Ratios are model estimates by volume. Test each mix on a card against your reference.'
	);
	return out.join('\n');
}

export const targetSwatch = (z: Zone, settings: StudySettings) =>
	isMono(settings) ? grayHex(z.L) : hex(z.target as number[]);

/** The "Mix the darks with" choice for a one-color study: its options and the note under it.
 * A saved palette names its own darkener and partner, so the options say so. */
export function darksChoice(settings: StudySettings) {
	const saved = settings.saved;
	const options: { id: 'near' | 'comp'; label: string }[] = saved
		? [
				{ id: 'near', label: 'Its darkener' },
				{ id: 'comp', label: 'Its partner' }
			]
		: [
				{ id: 'near', label: 'Same family' },
				{ id: 'comp', label: 'Complement' }
			];
	const b = darkPartner(settings);
	const note = b
		? `darks deepened with ${b.name}`
		: saved
			? `this palette has no ${settings.darks === 'near' ? 'darkener' : 'partner'}`
			: 'no darker partner in this range';
	return { options, note };
}
