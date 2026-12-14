// Studies saved on this device: the photo, the settings and palette, and the results (the mixes
// and the value map) exactly as they were. Opening one shows it again without analysing the
// photo, so its mixes stay as saved. Everything is kept in IndexedDB; nothing leaves the device.
import { idbDelete, idbGet, idbSet } from '#lib/idb.ts';
import type { Medium, StudySettings, Study } from '#lib/engine/index.ts';
import type { Palette } from '#lib/palettes.svelte.ts';

const LIST = 'studies';
const key = (id: string) => `study:${id}`;

/** What the list of saved studies shows, kept apart so the list loads without the photos. */
export interface SavedStudySummary {
	id: string;
	/** The photo's file name, or "Example still life". */
	name: string;
	/** "Zorn study", "French Ultramarine value study". */
	title: string;
	med: Medium;
	savedAt: string;
	/** A small JPEG of the photo, as a data URL. */
	thumbnail: string;
}

export interface SavedStudy extends SavedStudySummary {
	/** The settings as the study was left, and the ones its results were made with. */
	settings: StudySettings;
	studied: StudySettings;
	study: Study;
	/** The account's palette in use, if any. */
	palette: Palette | null;
	mask: Float32Array<ArrayBuffer>;
	size: { width: number; height: number };
	display: { width: number; height: number };
	/** The photo file as chosen, or the built-in example, which is drawn again. */
	photo: Blob | 'example';
}

class SavedStudies {
	list = $state<SavedStudySummary[]>([]);
	loaded = $state(false);

	async load() {
		this.list = (await idbGet<SavedStudySummary[]>(LIST)) ?? [];
		this.loaded = true;
	}

	get(id: string) {
		return idbGet<SavedStudy>(key(id));
	}

	/** Saves a study, newest first, replacing an earlier save of the same one. False when the
	 * device refused, as some private windows do. */
	async save(study: SavedStudy) {
		if (!this.loaded) await this.load();
		await idbSet(key(study.id), study);
		if (!(await idbGet(key(study.id)))) return false;
		const { id, name, title, med, savedAt, thumbnail } = study;
		this.list = [
			{ id, name, title, med, savedAt, thumbnail },
			...this.list.filter((s) => s.id !== id)
		];
		await idbSet(LIST, $state.snapshot(this.list));
		return true;
	}

	async remove(id: string) {
		await idbDelete(key(id));
		this.list = this.list.filter((s) => s.id !== id);
		await idbSet(LIST, $state.snapshot(this.list));
	}
}

export const savedStudies = new SavedStudies();
