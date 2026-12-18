// The current study: photo, settings and results, shared by every screen.
import {
	BRANDS,
	DEFAULT_SETTINGS,
	createAnalysisClient,
	exampleCanvas,
	hasBrightenedArea,
	fitLine,
	LINE_IDS,
	linesFor,
	shownLines,
	matchingPaint,
	startingPaint,
	paintById,
	photoPixels,
	sharpPixels,
	sharpSize,
	type AnalysisClient,
	type BrandId,
	isOffered,
	isToneStudy,
	isValueOnly,
	lineMedium,
	PAINT_MEDIA,
	type Medium,
	type BuiltinPaletteId,
	type SavedPalette,
	type Study,
	type StudySettings
} from '#lib/engine/index.ts';
import { applyAppearance, isAppearance, type Appearance } from '#lib/theme.ts';
import type { Palette } from '#lib/palettes.svelte.ts';
import { defaultName, savedStudies, studyName } from '#lib/saved-studies.svelte.ts';

const PREFS_KEY = 'valuemix.prefs';

/** The version of the saved preferences. Before 2, `med: 'oil'` meant water-mixable oil. */
const PREFS_VERSION = 2;

interface Prefs {
	v?: number;
	brand?: BrandId;
	med?: Medium;
	remember?: boolean;
	/** The last built-in palette. */
	palette?: BuiltinPaletteId;
	pig?: string;
	/** A saved palette in use, as the account had it when it was picked. */
	saved?: Palette;
	/** Read before the first paint by the script in app.html, so keep the key and values. */
	appearance?: Appearance;
	/** The lines the painter chose not to see. */
	hidden?: BrandId[];
	/** When the settings an account keeps (all but appearance) last changed, for sync. */
	changedAt?: string;
}

/** The settings an account keeps, as the API names them. Appearance stays per device. */
export interface SyncedPrefs {
	line: BrandId;
	medium: Medium;
	remember: boolean;
	palette: BuiltinPaletteId;
	/** The default paint, or '' when the last one picked isn't in the default line. */
	paint: string;
	/** The lines the painter chose not to see. */
	hiddenLines: BrandId[];
}

/** Line ids this version knows, in catalog order, once each. */
const knownLines = (ids: readonly string[] | undefined) =>
	LINE_IDS.filter((id) => ids?.includes(id));

function readPrefs(): Prefs {
	let prefs: Prefs;
	try {
		prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') ?? {};
	} catch {
		return {};
	}
	// Saved before oil meant traditional oil, when the only oil offered was water-mixable.
	if (!prefs.v && prefs.med === 'oil') prefs.med = 'water-mixable-oil';
	return prefs;
}

const PALETTES: BuiltinPaletteId[] = ['mono', 'zorn', 'primary', 'warmcool'];

/** A saved palette as a study uses it, or null when its tubes aren't all in the catalog. */
function forStudy(p: Palette): SavedPalette | null {
	const line = p.line as BrandId;
	if (!BRANDS[line] || !p.tubes.every((t) => paintById(line, t.item))) return null;
	const role = (r: string) => p.tubes.find((t) => t.role === r)?.item ?? null;
	const main = p.kind === 'monochrome' ? role('main') : null;
	return {
		id: p.id,
		name: p.name,
		tubes: main
			? [main, ...p.tubes.filter((t) => t.item !== main).map((t) => t.item)]
			: p.tubes.map((t) => t.item),
		...(p.kind === 'monochrome' ? { near: role('darkener'), comp: role('partner') } : {})
	};
}

class Studio {
	settings = $state<StudySettings>({ ...DEFAULT_SETTINGS, show: 'map' });
	study = $state.raw<Study | null>(null);
	/** The settings `study` was computed with. Screens that show results read these, because
	 * `settings` changes first and the new results arrive a moment later. */
	studied = $state.raw<StudySettings>({ ...DEFAULT_SETTINGS });
	photo = $state.raw<{ image: CanvasImageSource; width: number; height: number } | null>(null);
	thumbnail = $state('');
	mask = $state.raw(new Float32Array(0));
	size = $state({ width: 0, height: 0 });
	/** The size the picture is drawn at on screen: sharper than the analysis. */
	display = $state({ width: 0, height: 0 });
	selected = $state(-1);
	brushing = $state(false);
	brushSize = $state(28);
	/** Skip the Palette step and use the last palette. */
	remember = $state(false);
	/** The last built-in palette picked. A saved palette in use doesn't change it, so the
	 * account's synced palette is always one every device has. */
	builtin = $state<BuiltinPaletteId>('mono');
	/** The saved palette in use, as it was when picked, or null. */
	saved = $state.raw<Palette | null>(null);
	/** The saved study this one is, once saved on the device, and the results it was saved
	 * with: when those are still on screen, the study is saved as it stands. */
	savedStudyId = $state<string | null>(null);
	savedResults = $state.raw<Study | null>(null);
	/** The photo as chosen, kept so the study can be saved with it. */
	#photoFile: Blob | 'example' | null = null;
	appearance = $state<Appearance>('system');
	message = $state('');
	/** A photo is opening, from the pick until its sharper results are in. The start screen
	 * waits, and another photo can't start opening until this one is done. */
	opening = $state(false);

	#client: AnalysisClient | null = null;
	/** The brand set in Settings, as opposed to one picked for a single study. */
	defaultBrand = $state<BrandId>('artisan');
	/** The medium the next study is made with: the last one chosen, on the start screen or in
	 * Settings. A study keeps its own in `settings.med`. */
	defaultMedium = $state<Medium>(DEFAULT_SETTINGS.med);
	/** The lines the painter chose not to see, in catalog order. */
	hiddenLines = $state<BrandId[]>([]);
	/** When the synced settings last changed on this device; empty if never. */
	changedAt = '';
	/** Told when a synced setting changes, so a signed-in account can be updated. */
	onSyncedChange: (() => void) | null = null;

	constructor() {
		const prefs = readPrefs();
		this.hiddenLines = knownLines(prefs.hidden);
		if (prefs.brand && BRANDS[prefs.brand]) {
			this.settings.brand = prefs.brand;
			this.defaultBrand = prefs.brand;
		}
		if (prefs.med && isOffered(prefs.med)) this.defaultMedium = prefs.med;
		this.remember = prefs.remember === true;
		if (isAppearance(prefs.appearance)) this.appearance = prefs.appearance;
		applyAppearance(this.appearance);
		// The last palette comes back either way: "remember" only skips the step.
		if (prefs.palette && PALETTES.includes(prefs.palette)) {
			this.settings.palette = prefs.palette;
			this.builtin = prefs.palette;
		}
		if (prefs.pig && paintById(this.settings.brand, prefs.pig)) this.settings.pig = prefs.pig;
		else if (!paintById(this.settings.brand, this.settings.pig)) {
			this.settings.pig = startingPaint(this.settings.brand);
		}
		// Saved before the medium had lines of its own, as Cobra for acrylic once was.
		const fit = fitLine(this.defaultBrand, this.defaultMedium, this.hiddenLines);
		if (fit !== this.defaultBrand) {
			this.defaultBrand = fit;
			this.#switchLine(fit);
		}
		if (prefs.saved) this.#useSaved(prefs.saved);
		this.changedAt = prefs.changedAt ?? '';
	}

	/** A study in tones, not colors: one color, or charcoal or graphite. */
	get mono() {
		return isToneStudy(this.settings);
	}

	get studiedMono() {
		return isToneStudy(this.studied);
	}

	/** Charcoal or graphite: drawn, with no paints. */
	get drawn() {
		return isValueOnly(this.settings);
	}

	get brightened() {
		return hasBrightenedArea(this.maskInfo, this.settings);
	}

	get painted() {
		return this.mask.some((v) => v > 0);
	}

	get maskInfo() {
		return { width: this.size.width, height: this.size.height, mask: this.mask };
	}

	/** The synced settings as they stand. */
	syncedPrefs(): SyncedPrefs {
		return {
			line: this.defaultBrand,
			medium: this.defaultMedium,
			remember: this.remember,
			palette: this.builtin,
			paint: paintById(this.defaultBrand, this.settings.pig) ? this.settings.pig : '',
			hiddenLines: [...this.hiddenLines]
		};
	}

	/** Saves the preferences on the device. A change to a synced setting stamps changedAt
	 * (or `at`, the account's own time, when the change came from the account) and, unless it
	 * came from the account, tells the sync. */
	savePrefs(at?: string) {
		const before = readPrefs();
		const synced = this.syncedPrefs();
		const was = {
			line: before.brand,
			medium: before.med,
			remember: before.remember === true,
			palette: before.palette,
			paint: before.brand && before.pig && paintById(before.brand, before.pig) ? before.pig : '',
			hiddenLines: knownLines(before.hidden)
		};
		const changed = (Object.keys(synced) as (keyof SyncedPrefs)[]).some(
			(k) => String(synced[k]) !== String(was[k])
		);
		if (at) this.changedAt = at;
		else if (changed) this.changedAt = new Date().toISOString();
		const prefs: Prefs = {
			v: PREFS_VERSION,
			brand: this.defaultBrand,
			med: this.defaultMedium,
			remember: this.remember,
			appearance: this.appearance,
			palette: this.builtin,
			pig: this.settings.pig,
			saved: this.saved ?? undefined,
			hidden: this.hiddenLines.length ? [...this.hiddenLines] : undefined,
			changedAt: this.changedAt || undefined
		};
		try {
			localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
		} catch {
			// Private windows can refuse storage. The study still works.
		}
		if (changed && !at) this.onSyncedChange?.();
	}

	/** Takes settings from the account, as of `at`. They become the defaults; a study under
	 * way keeps its own paint and palette, and the next one starts from these. */
	applySynced(synced: SyncedPrefs, at: string) {
		this.hiddenLines = knownLines(synced.hiddenLines);
		const line = fitLine(synced.line, synced.medium, this.hiddenLines);
		const paint =
			line === synced.line ? synced.paint : matchingPaint(synced.paint, synced.line, line);
		const remote = { ...synced, line, paint: paint ?? '' };
		this.defaultBrand = remote.line;
		this.defaultMedium = remote.medium;
		this.remember = remote.remember;
		this.builtin = remote.palette;
		if (!this.photo) {
			this.#dropSaved();
			this.settings.brand = remote.line;
			this.settings.palette = remote.palette;
			if (remote.paint && paintById(remote.line, remote.paint)) this.settings.pig = remote.paint;
			else if (!paintById(remote.line, this.settings.pig)) {
				this.settings.pig = startingPaint(remote.line);
			}
		}
		this.savePrefs(at);
		if (this.photo) {
			// Kept for the next study, without changing this one.
			const prefs = readPrefs();
			prefs.v = PREFS_VERSION;
			prefs.brand = remote.line;
			prefs.palette = remote.palette;
			if (remote.paint) prefs.pig = remote.paint;
			try {
				localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
			} catch {
				// Kept for this visit.
			}
		}
	}

	async #setPhoto(
		image: CanvasImageSource,
		width: number,
		height: number,
		label: string,
		file: Blob | 'example'
	) {
		const client = (this.#client ??= createAnalysisClient());
		const reduced = photoPixels(image, width, height);
		const size = { width: reduced.width, height: reduced.height };
		const thumbnail = thumbnailOf(image, width, height);
		// The open study stays as it was until the new photo has loaded.
		await client.load(reduced.pixels, size.width, size.height);
		this.photo = { image, width, height };
		this.size = size;
		this.display = sharpSize(width, height);
		this.mask = new Float32Array(size.width * size.height);
		this.settings.label = label;
		this.#photoFile = file;
		this.savedStudyId = null;
		this.savedResults = null;
		// A new study is made with the medium chosen for it, from one of that medium's lines.
		// A saved palette from another medium's line is put aside, as a built-in one would move.
		this.settings.med = this.defaultMedium;
		if (!shownLines(this.settings.med, this.hiddenLines).includes(this.settings.brand)) {
			this.#dropSaved();
			this.#switchLine(fitLine(this.defaultBrand, this.settings.med, this.hiddenLines));
		}
		this.selected = -1;
		this.thumbnail = thumbnail;
		await this.refresh();
		// The first results come from the small copy, then the screen sharpens.
		if (this.display.width > this.size.width) {
			const sharp = sharpPixels(image, width, height);
			await client.loadSharp(sharp.pixels, sharp.width, sharp.height);
			await this.refresh();
		}
	}

	/** Opens one photo at a time: resolves false at once if another is still opening. */
	async #open(read: () => Promise<boolean>) {
		if (this.opening) return false;
		this.message = '';
		this.opening = true;
		try {
			return await read();
		} catch (error) {
			console.error(error);
			this.message = 'Something went wrong reading this photo. Try choosing it again.';
			return false;
		} finally {
			this.opening = false;
		}
	}

	/** Resolves true once the photo has opened. */
	openFile(file: File | undefined) {
		return this.#open(async () => {
			if (!file || !file.type.startsWith('image/')) {
				this.message = 'That file is not an image. Choose a JPG, PNG or HEIC photo.';
				return false;
			}
			const image = await imageFrom(file);
			if (!image) {
				this.message = 'This browser could not open that photo. Try saving it as JPG first.';
				return false;
			}
			await this.#setPhoto(image, image.width, image.height, file.name, file);
			return true;
		});
	}

	/** Resolves true once the example has opened. */
	openExample() {
		return this.#open(async () => {
			const canvas = exampleCanvas();
			await this.#setPhoto(canvas, canvas.width, canvas.height, 'Example still life', 'example');
			return true;
		});
	}

	/** The saved study's name, or the one it would start with. */
	get studyName() {
		const saved = savedStudies.list.find((s) => s.id === this.savedStudyId);
		return saved ? studyName(saved) : defaultName(this.settings.label);
	}

	/** True when the study on screen is saved on the device as it stands. */
	get studySaved() {
		return !!this.savedStudyId && this.savedResults === this.study;
	}

	/** Saves the study on this device, with its photo, settings and results, under a name; saving
	 * again updates it, keeping its name. False when there's nothing to save or the device
	 * refused. */
	async saveStudy(name?: string) {
		if (!this.photo || !this.study || !this.#photoFile) return false;
		const id = this.savedStudyId ?? crypto.randomUUID();
		const study = this.study;
		const studied = $state.snapshot(this.studied);
		const saved = await savedStudies.save({
			id,
			name: this.settings.label,
			title: name ?? this.studyName,
			med: studied.med,
			savedAt: new Date().toISOString(),
			thumbnail: this.thumbnail,
			settings: $state.snapshot(this.settings),
			studied,
			study,
			palette: this.saved ? $state.snapshot(this.saved) : null,
			mask: this.mask,
			size: { ...this.size },
			display: { ...this.display },
			photo: this.#photoFile
		});
		if (saved) {
			this.savedStudyId = id;
			this.savedResults = study;
		}
		return saved;
	}

	/** Opens a study saved on this device as it was saved, without analysing the photo again.
	 * The photo still goes to the worker, for any change made after. */
	openSaved(id: string) {
		return this.#open(async () => {
			const saved = await savedStudies.get(id);
			if (!saved) {
				this.message = 'That study is no longer on this device.';
				return false;
			}
			const photo = saved.photo === 'example' ? exampleCanvas() : await imageFrom(saved.photo);
			if (!photo) {
				this.message = 'This browser could not open the photo saved with that study.';
				return false;
			}
			const { width, height } = photo;
			const client = (this.#client ??= createAnalysisClient());
			const reduced = photoPixels(photo, width, height);
			// The worker takes these in order, so a change made straight away waits for them.
			const ready = [client.load(reduced.pixels, reduced.width, reduced.height)];
			if (saved.display.width > saved.size.width) {
				const sharp = sharpPixels(photo, width, height);
				ready.push(client.loadSharp(sharp.pixels, sharp.width, sharp.height));
			}
			ready.push(client.setMask(saved.mask));
			Promise.all(ready).catch(() => {
				this.message = 'Something went wrong reading this photo. Try choosing it again.';
			});
			this.photo = { image: photo, width, height };
			this.size = saved.size;
			this.display = saved.display;
			this.mask = saved.mask;
			this.thumbnail = saved.thumbnail;
			this.saved = saved.palette;
			Object.assign(this.settings, saved.settings);
			this.studied = saved.studied;
			this.study = saved.study;
			this.selected = -1;
			this.#photoFile = saved.photo;
			this.savedStudyId = id;
			this.savedResults = saved.study;
			return true;
		});
	}

	/** Reruns the analysis. A newer change replaces this one if it arrives first. */
	async refresh() {
		if (!this.#client || !this.photo) return;
		try {
			const settings = $state.snapshot(this.settings);
			const study = await this.#client.analyze(settings);
			if (!study) return;
			this.selected = this.#follow(study);
			this.study = study;
			this.studied = settings;
		} catch {
			this.message = 'Something went wrong reading this photo. Try choosing it again.';
		}
	}

	change(patch: Partial<StudySettings>) {
		Object.assign(this.settings, patch);
		return this.refresh();
	}

	choosePalette(palette: BuiltinPaletteId) {
		this.#dropSaved();
		this.builtin = palette;
		this.savePrefsLater();
		return this.change({ palette });
	}

	/** The medium whose palettes fit now: the open study's, or the next study's when none is
	 * open. Charcoal and graphite have no palettes, so they keep the default line's medium. */
	get paletteMedium(): Medium {
		const med = this.photo ? this.settings.med : this.defaultMedium;
		return PAINT_MEDIA.includes(med) ? med : BRANDS[this.defaultBrand].medium;
	}

	/** Uses one of the account's saved palettes. False when it can't be used here: a tube the
	 * app doesn't know, or a line in another medium than the study's. */
	chooseSaved(palette: Palette) {
		if (lineMedium(palette.line) !== this.paletteMedium || !this.#useSaved(palette)) return false;
		this.savePrefsLater();
		this.refresh();
		return true;
	}

	/** Takes the newest copy of the saved palette in use, if it changed. `find` looks a
	 * palette up by id, including the id it had before it was sent. */
	updateSaved(find: (id: string) => Palette | undefined) {
		const fresh = this.saved && find(this.saved.id);
		if (!fresh || fresh.updatedAt === this.saved?.updatedAt) return;
		if (lineMedium(fresh.line) === this.paletteMedium) {
			this.chooseSaved(fresh);
			return;
		}
		// Moved to a line in another medium, it no longer fits this study.
		this.#dropSaved();
		this.savePrefsLater();
		this.refresh();
	}

	#useSaved(palette: Palette) {
		const saved = forStudy(palette);
		if (!saved) return false;
		this.saved = palette;
		this.settings.brand = palette.line as BrandId;
		this.settings.saved = saved;
		if (palette.kind === 'monochrome') {
			this.settings.palette = 'mono';
			this.settings.pig = saved.tubes[0];
		} else {
			this.settings.palette = 'custom';
		}
		return true;
	}

	/** Back to the built-in palettes: the last one picked, keeping a one-color study's paint. */
	#dropSaved() {
		if (!this.saved) return;
		this.saved = null;
		this.settings.saved = null;
		if (this.settings.palette === 'custom') this.settings.palette = this.builtin;
	}

	choosePaint(id: string, brand: BrandId) {
		this.#dropSaved();
		this.settings.pig = id;
		this.settings.brand = brand;
		this.savePrefsLater();
		return this.refresh();
	}

	savePrefsLater() {
		queueMicrotask(() => this.savePrefs());
	}

	/** Moves the study to another line, keeping the same tube when that line has it. */
	#switchLine(to: BrandId) {
		const from = this.settings.brand;
		if (from === to) return;
		const same = matchingPaint(this.settings.pig, from, to);
		this.settings.pig =
			same ?? startingPaint(to, this.settings.pig === 'lgreen' ? 'green' : 'blue');
		this.settings.brand = to;
	}

	/** Switching brand keeps the same tube when the other range has it. A study open in
	 * another medium keeps its own line. */
	setBrand(brand: BrandId) {
		this.defaultBrand = brand;
		if (linesFor(this.settings.med).includes(brand)) {
			this.#dropSaved();
			this.#switchLine(brand);
		}
		this.savePrefs();
		return this.refresh();
	}

	/** Chooses the medium for the next study, as the start screen and Settings do. A study
	 * already open keeps its own. The brand follows when the medium has lines of its own. */
	setMedium(med: Medium) {
		this.defaultMedium = med;
		const line = fitLine(this.defaultBrand, med, this.hiddenLines);
		if (line !== this.defaultBrand) {
			this.defaultBrand = line;
			if (!this.photo && !this.saved) this.#switchLine(line);
		}
		this.savePrefs();
	}

	/** Shows or hides a line. The default line moves to a shown one, and the next study with it;
	 * a study open keeps its own. */
	setLineShown(line: BrandId, shown: boolean) {
		const hidden = shown
			? this.hiddenLines.filter((id) => id !== line)
			: knownLines([...this.hiddenLines, line]);
		// Each medium keeps a line to show.
		if (shownLines(BRANDS[line].medium, hidden).every((id) => hidden.includes(id))) return;
		this.hiddenLines = hidden;
		const fit = fitLine(this.defaultBrand, this.defaultMedium, hidden);
		if (fit !== this.defaultBrand) {
			this.defaultBrand = fit;
			if (!this.photo && !this.saved) this.#switchLine(fit);
		}
		this.savePrefs();
	}

	setRemember(on: boolean) {
		this.remember = on;
		this.savePrefs();
	}

	setAppearance(appearance: Appearance) {
		this.appearance = appearance;
		applyAppearance(appearance);
		this.savePrefs();
	}

	/** Sends the brush strokes to the worker. */
	async commitMask() {
		// A new array tells the screens the mask has changed.
		this.mask = this.mask.slice();
		await this.#client?.setMask(this.mask);
		await this.refresh();
	}

	async clearMask() {
		this.mask.fill(0);
		await this.commitMask();
	}

	/** Keeps a tapped tone lit when the groups change, such as for another palette or tone
	 * count, by moving it to the new group nearest in value. */
	#follow(next: Study) {
		const was = this.study?.zones[this.selected];
		if (this.selected < 0 || !was || this.study === next) return this.selected;
		let best = -1;
		let bestD = Infinity;
		next.zones.forEach((zone, i) => {
			const d = Math.abs(zone.L - was.L);
			if (d < bestD) {
				bestD = d;
				best = i;
			}
		});
		return best;
	}

	select(i: number) {
		this.selected = this.selected === i ? -1 : i;
	}
}

/** Decodes a saved photo, or null when this browser can't. */
async function imageFrom(blob: Blob) {
	const url = URL.createObjectURL(blob);
	try {
		const image = new Image();
		const loaded = await new Promise<boolean>((resolve) => {
			image.onload = () => resolve(true);
			image.onerror = () => resolve(false);
			image.src = url;
		});
		return loaded ? image : null;
	} finally {
		URL.revokeObjectURL(url);
	}
}

function thumbnailOf(image: CanvasImageSource, width: number, height: number) {
	const scale = Math.min(1, 240 / Math.max(width, height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	(canvas.getContext('2d') as CanvasRenderingContext2D).drawImage(
		image,
		0,
		0,
		canvas.width,
		canvas.height
	);
	return canvas.toDataURL('image/jpeg', 0.8);
}

export const studio = new Studio();
