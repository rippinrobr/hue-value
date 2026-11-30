// The signed-in account's saved palettes, through the API. Task 7 adds an offline copy.
import { account, type Result } from '#lib/account.svelte.ts';
import type { components } from '#lib/api/schema.ts';

export type Palette = components['schemas']['Palette'];
export type PaletteInput = components['schemas']['PaletteInput'];
export type PaletteKind = components['schemas']['PaletteKind'];
export type PaletteRole = components['schemas']['PaletteRole'];
export type PaletteTubeInput = components['schemas']['PaletteTubeInput'];

const OFFLINE = "Can't reach Hue & Value right now. Check your connection and try again.";

class Palettes {
	list = $state<Palette[]>([]);
	loaded = $state(false);
	loading = $state(false);
	message = $state('');

	/** Fetches the account's palettes. */
	async load() {
		if (!account.signedIn) {
			this.list = [];
			this.loaded = false;
			return;
		}
		this.loading = true;
		this.message = '';
		const result = await account.authed((headers) => account.api.GET('/v1/palettes', { headers }));
		this.loading = false;
		if (result?.data) {
			this.list = result.data.palettes;
			this.loaded = true;
		} else if (account.signedIn) {
			this.message = OFFLINE;
		}
	}

	find(id: string) {
		return this.list.find((p) => p.id === id);
	}

	/** Saves a new palette, or changes one when `id` is given. */
	async save(input: PaletteInput, id?: string): Promise<Result & { palette?: Palette }> {
		const result = await account.authed((headers) =>
			id
				? account.api.PATCH('/v1/palettes/{id}', { headers, params: { path: { id } }, body: input })
				: account.api.POST('/v1/palettes', { headers, body: input })
		);
		if (!result) return { ok: false, message: account.signedIn ? OFFLINE : 'Sign in first.' };
		if (!result.data) return { ok: false, message: result.error?.message ?? OFFLINE };
		const saved = result.data;
		this.list = [saved, ...this.list.filter((p) => p.id !== saved.id)];
		return { ok: true, palette: saved };
	}

	async remove(id: string): Promise<Result> {
		const result = await account.authed((headers) =>
			account.api.DELETE('/v1/palettes/{id}', { headers, params: { path: { id } } })
		);
		if (result?.response.status !== 204 && result?.response.status !== 404) {
			return { ok: false, message: OFFLINE };
		}
		this.list = this.list.filter((p) => p.id !== id);
		return { ok: true };
	}
}

export const palettes = new Palettes();
