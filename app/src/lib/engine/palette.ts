// The palette a study is painted with, built-in or saved, from its settings.
import { limitedDef, paintById, paletteTubes, requirePaint } from '@huevalue/paints';
import type { Darks, StudySettings } from './types';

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
