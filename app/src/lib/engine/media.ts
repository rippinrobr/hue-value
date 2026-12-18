// What a study can be made with, and how each medium changes the study: how a value is
// reached, how the paint shifts as it dries, and what the paint list and tips say.
import type { StudySettings } from './types';

/** Everything a study can be made with. `OFFERED_MEDIA` lists the ones a study can choose. */
export type Medium =
	'oil' | 'water-mixable-oil' | 'acrylic' | 'gouache' | 'watercolor' | 'charcoal' | 'graphite';

/**
 * How a value is reached. opaque: tubes mixed with white. transparent: paint thinned with
 * water over the paper's white. value: no color, a drawing tool chosen for each tone.
 */
export type MediumGroup = 'opaque' | 'transparent' | 'value';

/** What a study's paint list and tips are written for: one color's tones, or a palette's colors. */
export type StudyKind = 'mono' | 'limited';

export interface MediumInfo {
	id: Medium;
	group: MediumGroup;
	/** "Water-mixable oil": on its own, as in a setting. */
	label: string;
	/** "water-mixable oil": inside a sentence. */
	noun: string;
	/** Added to a target's lightness (L*, 0 to 100) to get the wet mix, since the paint shifts
	 * as it dries. Positive: mix it lighter. */
	wetShift: (L: number) => number;
	/** How it dries, in a few words, for the settings. */
	drying: string;
	/** The optional extra in the paint list, such as a medium or retarder. Paint only. */
	extra?: { name: string; desc: (kind: StudyKind) => string };
	/** The tip about drying or layering. Paint only. */
	dryTip?: (kind: StudyKind) => string;
}

const none = () => 0;

/** Watercolor dries lighter, so a wash is mixed up to 3 L* darker. Nothing near the paper, so the
 * lightest tone stays bare paper. A starting guess, to be tuned. */
const watercolorShift = (L: number) => -Math.min(3, Math.max(0, (92 - L) / 3)) || 0;

/** Gouache dries lighter in the darks and darker in the lights, most at the ends. A starting
 * guess, up to 3 L*, to be tuned. */
const gouacheShift = (L: number) => Math.max(-3, Math.min(3, ((L - 50) / 50) * 3));

export const MEDIA: Record<Medium, MediumInfo> = {
	oil: {
		id: 'oil',
		group: 'opaque',
		label: 'Oil',
		noun: 'oil',
		wetShift: none,
		drying: 'dries close to its wet color, so mixes match the target directly',
		extra: {
			name: 'Linseed oil or painting medium',
			desc: () =>
				'Optional. A drop loosens stiff mixes. Clean brushes with odorless mineral spirits.'
		},
		dryTip: (kind) =>
			kind === 'mono'
				? 'Keep the oil content low in early layers (fat over lean), especially if you will paint color over this study later.'
				: 'Keep the oil content low in early layers (fat over lean).'
	},
	'water-mixable-oil': {
		id: 'water-mixable-oil',
		group: 'opaque',
		label: 'Water-mixable oil',
		noun: 'water-mixable oil',
		wetShift: none,
		drying: 'dries close to its wet color, so mixes match the target directly',
		extra: {
			name: 'Water-mixable linseed oil or medium',
			desc: () => 'Optional. A drop loosens stiff mixes. Clean brushes with water.'
		},
		dryTip: (kind) =>
			kind === 'mono'
				? 'Keep the oil content low in early layers (fat over lean), especially if you will paint color over this study later.'
				: 'Keep the oil content low in early layers (fat over lean).'
	},
	acrylic: {
		id: 'acrylic',
		group: 'opaque',
		label: 'Acrylic',
		noun: 'acrylic',
		wetShift: () => 3,
		drying: 'dries a little darker, so wet mixes are set slightly lighter than the target',
		extra: {
			name: 'Acrylic retarder or slow-drying medium',
			desc: (kind) =>
				`Optional. Keeps your ${kind === 'mono' ? 'tone' : 'color'} puddles workable longer on the palette.`
		},
		dryTip: () => 'Let a test dab dry for a minute before judging it. Acrylic darkens as it dries.'
	},
	gouache: {
		id: 'gouache',
		group: 'opaque',
		label: 'Gouache',
		noun: 'gouache',
		wetShift: gouacheShift,
		drying:
			'lights dry darker and darks dry lighter, so wet mixes are set a little past the target',
		extra: {
			name: 'Water, and a spray bottle',
			desc: () =>
				'Keeps the puddles moist. Gouache re-wets, so lay the lights last and keep layers thin.'
		},
		dryTip: () =>
			'Let a test dab dry before judging it, especially the middle tones: gouache shifts most there.'
	},
	watercolor: {
		id: 'watercolor',
		group: 'transparent',
		label: 'Watercolor',
		noun: 'watercolor',
		wetShift: watercolorShift,
		drying: 'dries a little lighter; the paper is your white',
		extra: {
			name: 'Two jars of water',
			desc: () => 'One to rinse the brush, and one kept clean for mixing the washes.'
		},
		dryTip: () =>
			'Watercolor dries lighter, so judge each wash once it has dried. The washes here are set a little darker to allow for it.'
	},
	charcoal: {
		id: 'charcoal',
		group: 'value',
		label: 'Charcoal',
		noun: 'charcoal',
		wetShift: none,
		drying: 'the paper is your lightest tone'
	},
	graphite: {
		id: 'graphite',
		group: 'value',
		label: 'Graphite',
		noun: 'graphite',
		wetShift: none,
		drying: 'the paper is your lightest tone'
	}
};

/** The media a study can be made with so far. */
export const OFFERED_MEDIA: Medium[] = [
	'water-mixable-oil',
	'oil',
	'acrylic',
	'gouache',
	'watercolor',
	'charcoal',
	'graphite'
];

/** The offered media that use paint: the ones with lines, and so with palettes. */
export const PAINT_MEDIA = OFFERED_MEDIA.filter((id) => MEDIA[id].group !== 'value');

/** The offered media as choices, for the start screen and Settings. */
export const MEDIUM_OPTIONS = OFFERED_MEDIA.map((id) => ({ id, label: MEDIA[id].label }));

export const isOffered = (medium: string): medium is Medium =>
	(OFFERED_MEDIA as string[]).includes(medium);

/** True for charcoal and graphite: no paint, a drawing tool for each tone. */
export const isValueOnly = (settings: Pick<StudySettings, 'med'>) =>
	MEDIA[settings.med].group === 'value';

/** True when the study is in tones, not colors: a one-color palette, or a value-only medium
 * whatever palette was last chosen. */
export const isToneStudy = (settings: Pick<StudySettings, 'med' | 'palette'>) =>
	settings.palette === 'mono' || isValueOnly(settings);

/** The study's medium. */
export const studyMedium = (settings: Pick<StudySettings, 'med'>): MediumInfo =>
	MEDIA[settings.med];
