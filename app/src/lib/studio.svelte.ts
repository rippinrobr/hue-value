// The current study: photo, settings and results, shared by every screen.
import {
	BRANDS,
	DEFAULT_SETTINGS,
	createAnalysisClient,
	exampleCanvas,
	hasBrightenedArea,
	matchingPaint,
	paintById,
	photoPixels,
	sharpPixels,
	sharpSize,
	type AnalysisClient,
	type BrandId,
	type Medium,
	type PaletteId,
	type Study,
	type StudySettings
} from '#lib/engine/index.ts';
import { applyAppearance, isAppearance, type Appearance } from '#lib/theme.ts';

const PREFS_KEY = 'valuemix.prefs';

interface Prefs {
	brand?: BrandId;
	med?: Medium;
	remember?: boolean;
	palette?: PaletteId;
	pig?: string;
	/** Read before the first paint by the script in app.html, so keep the key and values. */
	appearance?: Appearance;
	/** When the settings an account keeps (all but appearance) last changed, for sync. */
	changedAt?: string;
}

/** The settings an account keeps, as the API names them. Appearance stays per device. */
export interface SyncedPrefs {
	line: BrandId;
	medium: Medium;
	remember: boolean;
	palette: PaletteId;
	/** The default paint, or '' when the last one picked isn't in the default line. */
	paint: string;
}

function readPrefs(): Prefs {
	try {
		return JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') ?? {};
	} catch {
		return {};
	}
}

const PALETTES: PaletteId[] = ['mono', 'zorn', 'primary', 'warmcool'];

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
	appearance = $state<Appearance>('system');
	message = $state('');

	#client: AnalysisClient | null = null;
	/** The brand set in Settings, as opposed to one picked for a single study. */
	defaultBrand = $state<BrandId>('artisan');
	/** When the synced settings last changed on this device; empty if never. */
	changedAt = '';
	/** Told when a synced setting changes, so a signed-in account can be updated. */
	onSyncedChange: (() => void) | null = null;

	constructor() {
		const prefs = readPrefs();
		if (prefs.brand && BRANDS[prefs.brand]) {
			this.settings.brand = prefs.brand;
			this.defaultBrand = prefs.brand;
		}
		if (prefs.med === 'oil' || prefs.med === 'acrylic') this.settings.med = prefs.med;
		this.remember = prefs.remember === true;
		if (isAppearance(prefs.appearance)) this.appearance = prefs.appearance;
		applyAppearance(this.appearance);
		// The last palette comes back either way: "remember" only skips the step.
		if (prefs.palette && PALETTES.includes(prefs.palette)) this.settings.palette = prefs.palette;
		if (prefs.pig && paintById(this.settings.brand, prefs.pig)) this.settings.pig = prefs.pig;
		this.changedAt = prefs.changedAt ?? '';
	}

	get mono() {
		return this.settings.palette === 'mono';
	}

	get studiedMono() {
		return this.studied.palette === 'mono';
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
			medium: this.settings.med,
			remember: this.remember,
			palette: this.settings.palette,
			paint: paintById(this.defaultBrand, this.settings.pig) ? this.settings.pig : ''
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
			paint: before.brand && before.pig && paintById(before.brand, before.pig) ? before.pig : ''
		};
		const changed = (Object.keys(synced) as (keyof SyncedPrefs)[]).some(
			(k) => synced[k] !== was[k]
		);
		if (at) this.changedAt = at;
		else if (changed) this.changedAt = new Date().toISOString();
		const prefs: Prefs = {
			brand: this.defaultBrand,
			med: this.settings.med,
			remember: this.remember,
			appearance: this.appearance,
			palette: this.settings.palette,
			pig: this.settings.pig,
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
	applySynced(remote: SyncedPrefs, at: string) {
		this.defaultBrand = remote.line;
		this.remember = remote.remember;
		if (!this.photo) {
			this.settings.brand = remote.line;
			this.settings.med = remote.medium;
			this.settings.palette = remote.palette;
			if (remote.paint && paintById(remote.line, remote.paint)) this.settings.pig = remote.paint;
			else if (!paintById(remote.line, this.settings.pig)) this.settings.pig = 'blue';
		}
		this.savePrefs(at);
		if (this.photo) {
			// Kept for the next study, without changing this one.
			const prefs = readPrefs();
			prefs.brand = remote.line;
			prefs.med = remote.medium;
			prefs.palette = remote.palette;
			if (remote.paint) prefs.pig = remote.paint;
			try {
				localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
			} catch {
				// Kept for this visit.
			}
		}
	}

	async #setPhoto(image: CanvasImageSource, width: number, height: number, label: string) {
		this.#client ??= createAnalysisClient();
		const reduced = photoPixels(image, width, height);
		this.photo = { image, width, height };
		this.size = { width: reduced.width, height: reduced.height };
		this.display = sharpSize(width, height);
		this.mask = new Float32Array(reduced.width * reduced.height);
		this.settings.label = label;
		this.selected = -1;
		this.thumbnail = thumbnailOf(image, width, height);
		await this.#client.load(reduced.pixels, reduced.width, reduced.height);
		await this.refresh();
		// The first results come from the small copy, then the screen sharpens.
		if (this.display.width > this.size.width) {
			const sharp = sharpPixels(image, width, height);
			await this.#client.loadSharp(sharp.pixels, sharp.width, sharp.height);
			await this.refresh();
		}
	}

	/** Resolves true once the photo has opened. */
	openFile(file: File | undefined) {
		this.message = '';
		if (!file || !file.type.startsWith('image/')) {
			this.message = 'That file is not an image. Choose a JPG, PNG or HEIC photo.';
			return Promise.resolve(false);
		}
		const url = URL.createObjectURL(file);
		const image = new Image();
		return new Promise<boolean>((resolve) => {
			image.onload = async () => {
				await this.#setPhoto(image, image.width, image.height, file.name);
				URL.revokeObjectURL(url);
				resolve(true);
			};
			image.onerror = () => {
				this.message = 'This browser could not open that photo. Try saving it as JPG first.';
				resolve(false);
			};
			image.src = url;
		});
	}

	openExample() {
		this.message = '';
		const canvas = exampleCanvas();
		return this.#setPhoto(canvas, canvas.width, canvas.height, 'Example still life');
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

	choosePalette(palette: PaletteId) {
		this.savePrefsLater();
		return this.change({ palette });
	}

	choosePaint(id: string, brand: BrandId) {
		this.settings.pig = id;
		this.settings.brand = brand;
		this.savePrefsLater();
		return this.refresh();
	}

	savePrefsLater() {
		queueMicrotask(() => this.savePrefs());
	}

	/** Switching brand keeps the same tube when the other range has it. */
	setBrand(brand: BrandId) {
		const from = this.settings.brand;
		this.defaultBrand = brand;
		if (from !== brand) {
			const same = matchingPaint(this.settings.pig, from, brand);
			const fallback = this.settings.pig === 'lgreen' ? 'green' : 'blue';
			this.settings.pig = same ?? fallback;
			this.settings.brand = brand;
		}
		this.savePrefs();
		return this.refresh();
	}

	setMedium(med: Medium) {
		this.settings.med = med;
		this.savePrefs();
		return this.refresh();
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
