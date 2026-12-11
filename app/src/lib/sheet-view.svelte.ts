// What the enlarged view is showing: the picture, or a finished painting sheet.
import {
	drawSheet,
	renderFullMap,
	isValueOnly,
	requirePaint,
	studyMedium,
	studyPalette,
	sheetText,
	saveName
} from '#lib/engine/index.ts';
import { loadSheetFonts, now } from '#lib/save.ts';
import { studio } from '#lib/studio.svelte.ts';
import { openPanel } from '#lib/nav.ts';

export type ViewKind = 'photo' | 'values' | 'map' | 'sheet';

class SheetView {
	sheet = $state.raw<HTMLCanvasElement | null>(null);
	/** True while the view holds a sheet, not the picture on screen. */
	active = $state(false);
}

export const sheetView = new SheetView();

function input() {
	const { photo, study, studied, settings } = studio;
	if (!photo || !study) throw new Error('No study');
	return {
		source: photo.image,
		sourceWidth: photo.width,
		sourceHeight: photo.height,
		channels: studio.maskInfo,
		study,
		settings: { ...studied, show: settings.show }
	};
}

export async function makeSheet() {
	await loadSheetFonts();
	sheetView.sheet = await drawSheet({ ...input(), date: now() });
	sheetView.active = true;
}

/** Whether the painting sheet is being made, and whether the last try failed. */
export const saving = $state({ making: false, failed: false });

/** Makes the painting sheet and opens it in the enlarged view. */
export async function saveSheet() {
	saving.making = true;
	saving.failed = false;
	try {
		await makeSheet();
		openPanel('lightbox');
	} catch {
		saving.failed = true;
	}
	saving.making = false;
}

const subject = () => {
	const { studied } = studio;
	if (isValueOnly(studied)) return studyMedium(studied).label;
	return studio.studiedMono
		? requirePaint(studied.brand, studied.pig).name
		: studyPalette(studied).title;
};

/** The canvas, title, and file name for whatever the enlarged view should show. */
export function currentView() {
	const { photo, study, studied, settings } = studio;
	if (!photo || !study) return null;
	if (sheetView.active && sheetView.sheet) {
		return {
			kind: 'sheet' as ViewKind,
			canvas: sheetView.sheet,
			title: `${isValueOnly(studied) ? 'Drawing' : 'Painting'} sheet · ${subject()}`,
			fileName: saveName('sheet', study.zones, studied, now())
		};
	}
	if (settings.show === 'photo') {
		const canvas = document.createElement('canvas');
		canvas.width = photo.width;
		canvas.height = photo.height;
		(canvas.getContext('2d') as CanvasRenderingContext2D).drawImage(photo.image, 0, 0);
		return { kind: 'photo' as ViewKind, canvas, title: 'Reference photo', fileName: '' };
	}
	const count = `${study.zones.length} ${studio.studiedMono ? 'tones' : 'colors'}`;
	const values = settings.show === 'values';
	const kind: ViewKind = values ? 'values' : 'map';
	return {
		kind,
		canvas: renderFullMap(input()),
		title: `${subject()} · ${count}${values ? ' · values' : ''}`,
		fileName: saveName(values ? 'values' : 'map', study.zones, studied, now())
	};
}

export const currentSheetText = () => {
	const { study, studied } = studio;
	return study ? sheetText(study, studio.maskInfo, studied) : '';
};
