// The colors a painter picks from a study's photo, and the palette found for them. They last as
// long as the photo is open.
import type { RGB } from '@huevalue/color';
import type { BrandId, Medium, PhotoPalette, SuggestRequest } from '#lib/engine/index.ts';

export const MIN_COLORS = 2;
export const MAX_COLORS = 6;

export interface PickedColor {
	id: number;
	color: RGB;
}

class PhotoColors {
	list = $state.raw<PickedColor[]>([]);
	/** The palette for the list as it stands, or null while it's being found. */
	palette = $state.raw<(PhotoPalette & { brand: BrandId }) | null>(null);
	finding = $state(false);
	failed = $state(false);

	#photo: unknown = null;
	#next = 1;
	#worker: Worker | null = null;

	/** Starts afresh for another photo. */
	open(photo: unknown) {
		if (photo === this.#photo) return;
		this.#photo = photo;
		this.#stop();
		this.list = [];
		this.palette = null;
	}

	get full() {
		return this.list.length >= MAX_COLORS;
	}

	add(color: RGB) {
		if (!this.full) this.list = [...this.list, { id: this.#next++, color }];
	}

	remove(id: number) {
		this.list = this.list.filter((c) => c.id !== id);
	}

	#stop() {
		this.#worker?.terminate();
		this.#worker = null;
		this.finding = false;
	}

	/** Finds the palette for the list in this line. A newer call replaces one under way. */
	find(brand: BrandId, med: Medium) {
		this.#stop();
		this.failed = false;
		this.palette = null;
		if (this.list.length < MIN_COLORS) return;
		this.finding = true;
		const worker = new Worker(new URL('./engine/suggest.worker.ts', import.meta.url), {
			type: 'module'
		});
		this.#worker = worker;
		worker.onmessage = (event: MessageEvent<PhotoPalette>) => {
			if (this.#worker !== worker) return;
			this.#stop();
			this.palette = { ...event.data, brand };
		};
		worker.onerror = () => {
			if (this.#worker !== worker) return;
			this.#stop();
			this.failed = true;
		};
		const request: SuggestRequest = { colors: this.list.map((c) => c.color), brand, med };
		worker.postMessage(request);
	}
}

export const photoColors = new PhotoColors();
