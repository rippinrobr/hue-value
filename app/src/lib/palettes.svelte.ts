// The signed-in account's saved palettes. A copy stays on the device, in IndexedDB, so they're
// there offline. Every change joins a queue, shows at once, and is sent as soon as the API can
// be reached: right away when online, otherwise on the next sync.
import { account, type Result } from '#lib/account.svelte.ts';
import type { components } from '#lib/api/schema.ts';
import { idbDelete, idbGet, idbSet } from '#lib/idb.ts';
import {
	LOCAL,
	enqueue,
	renamed,
	withChanges,
	type Change,
	type Palette,
	type PaletteInput
} from '#lib/palette-queue.ts';

export type { Palette, PaletteInput };
export type PaletteKind = components['schemas']['PaletteKind'];
export type PaletteRole = components['schemas']['PaletteRole'];
export type PaletteTubeInput = components['schemas']['PaletteTubeInput'];

const OFFLINE = "Can't reach Hue & Value right now. Check your connection and try again.";

/** What the device keeps for each account. */
interface Cached {
	/** The account's list as last fetched. */
	list: Palette[];
	/** Changes not yet sent. */
	queue: Change[];
}

const key = (user: string) => `palettes:${user}`;

type Sent = { ok: true; palette?: Palette } | { ok: false; message: string } | 'offline';

class Palettes {
	/** The account's palettes with this device's unsent changes on top. */
	list = $state<Palette[]>([]);
	queue = $state<Change[]>([]);
	loaded = $state(false);
	loading = $state(false);
	message = $state('');

	#user = '';
	#server: Palette[] = [];
	/** Ids palettes made on this device had before the account gave them their own. */
	#renames = new Map<string, string>();
	/** The change being sent, which later changes mustn't fold into. */
	#sending: Change | null = null;
	#flushing: Promise<{ change: Change; message: string }[]> | null = null;

	/** Unsent changes. */
	get pending() {
		return this.queue.length;
	}

	isPending(id: string) {
		return this.queue.some((c) => c.id === id);
	}

	/** A palette by id, including the id it had before it was sent. */
	find(id: string) {
		const now = this.#renames.get(id) ?? id;
		return this.list.find((p) => p.id === now);
	}

	/** Opens the signed-in account's copy on this device. False when signed out. */
	async #open() {
		const user = account.user?.id;
		if (!account.signedIn || !user) {
			this.#reset();
			return false;
		}
		if (this.#user === user) return true;
		this.#reset();
		this.#user = user;
		const cached = await idbGet<Cached>(key(user));
		if (this.#user !== user) return false;
		if (cached) {
			this.#server = cached.list;
			this.queue = cached.queue;
			this.#show();
			this.loaded = true;
		}
		return true;
	}

	#reset() {
		this.#user = '';
		this.#server = [];
		this.#renames.clear();
		this.queue = [];
		this.list = [];
		this.loaded = false;
		this.message = '';
	}

	#show() {
		this.list = withChanges(this.#server, this.queue);
	}

	async #keep() {
		if (!this.#user) return;
		const cached: Cached = { list: this.#server, queue: $state.snapshot(this.queue) };
		await idbSet(key(this.#user), cached);
	}

	/** Shows the device's copy at once, then sends any unsent changes and fetches the list. */
	async load() {
		if (!(await this.#open())) return;
		this.loading = true;
		await this.sync();
		this.loading = false;
	}

	/** Sends unsent changes, then fetches the account's list. */
	async sync() {
		if (!(await this.#open())) return;
		const user = this.#user;
		const rejected = await this.flush();
		const result = await account.authed((headers) => account.api.GET('/v1/palettes', { headers }));
		if (this.#user !== user) return;
		if (result?.data) {
			this.#server = result.data.palettes;
			this.loaded = true;
			this.message = rejected.length ? this.#rejection(rejected) : '';
			this.#show();
			await this.#keep();
		} else if (!this.loaded && account.signedIn) {
			this.message = OFFLINE;
		}
	}

	#rejection(rejected: { change: Change; message: string }[]) {
		return `A change made offline couldn't be saved: ${rejected.map((r) => r.message).join(' ')}`;
	}

	/** Sends the queue in order, until it's empty or the API can't be reached. Resolves with
	 * the changes the account refused, which are dropped. */
	flush() {
		this.#flushing ??= this.#send().finally(() => (this.#flushing = null));
		return this.#flushing;
	}

	async #send() {
		const user = this.#user;
		const rejected: { change: Change; message: string }[] = [];
		while (this.queue.length && this.#user === user) {
			const change = this.queue[0];
			this.#sending = change;
			const sent = await this.#request(change);
			this.#sending = null;
			if (this.#user !== user || sent === 'offline') break;
			let queue = this.queue.filter((c) => c !== change);
			if (!sent.ok) {
				rejected.push({ change, message: sent.message });
				// What was never made can't be changed either.
				if (change.op === 'create') queue = queue.filter((c) => c.id !== change.id);
			} else if (change.op === 'delete') {
				this.#server = this.#server.filter((p) => p.id !== change.id);
			} else if (sent.palette) {
				const saved = sent.palette;
				if (change.op === 'create') {
					this.#renames.set(change.id, saved.id);
					queue = renamed(queue, change.id, saved.id);
				}
				this.#server = [saved, ...this.#server.filter((p) => p.id !== saved.id)];
			}
			this.queue = queue;
			this.#show();
			await this.#keep();
		}
		return rejected;
	}

	async #request(change: Change): Promise<Sent> {
		const { id } = change;
		const path = { path: { id } };
		let result: { response: Response; data?: Palette; error?: { message?: string } } | null;
		if (change.op === 'create') {
			result = await account.authed((headers) =>
				account.api.POST('/v1/palettes', { headers, body: change.input })
			);
		} else if (change.op === 'update') {
			result = await account.authed((headers) =>
				account.api.PATCH('/v1/palettes/{id}', { headers, params: path, body: change.input })
			);
		} else {
			result = await account.authed((headers) =>
				account.api.DELETE('/v1/palettes/{id}', { headers, params: path })
			);
		}
		if (!result || result.response.status >= 500) return 'offline';
		const status = result.response.status;
		if (change.op === 'delete') {
			return status === 204 || status === 404
				? { ok: true }
				: { ok: false, message: 'That didn’t delete.' };
		}
		if (result.data) return { ok: true, palette: result.data };
		if (change.op === 'update' && status === 404) {
			return {
				ok: false,
				message: `“${change.input.name}” was deleted on another device, so its change wasn't kept.`
			};
		}
		const error =
			'error' in result ? (result.error as { message?: string } | undefined) : undefined;
		return { ok: false, message: error?.message ?? `“${change.input.name}” didn’t save.` };
	}

	/** Adds a change, shows it, keeps it on the device, then tries to send it. */
	async #change(change: Change): Promise<Result & { queued?: boolean }> {
		this.queue = enqueue(this.queue, change, this.#sending);
		this.#show();
		await this.#keep();
		const rejected = await this.flush();
		const mine = rejected.find((r) => r.change.at === change.at);
		if (mine) {
			this.#show();
			return { ok: false, message: mine.message };
		}
		return { ok: true, queued: this.isPending(this.#renames.get(change.id) ?? change.id) };
	}

	/** Saves a new palette, or changes one when `id` is given. Offline, it's kept on the device
	 * and sent later; `queued` says so. */
	async save(
		input: PaletteInput,
		id?: string
	): Promise<Result & { palette?: Palette; queued?: boolean }> {
		if (!(await this.#open())) return { ok: false, message: 'Sign in first.' };
		const at = new Date().toISOString();
		const target = id ? (this.#renames.get(id) ?? id) : `${LOCAL}${crypto.randomUUID()}`;
		const result = await this.#change(
			id ? { op: 'update', id: target, input, at } : { op: 'create', id: target, input, at }
		);
		return result.ok ? { ...result, palette: this.find(target) } : result;
	}

	async remove(id: string): Promise<Result & { queued?: boolean }> {
		if (!(await this.#open())) return { ok: false, message: 'Sign in first.' };
		const target = this.#renames.get(id) ?? id;
		return this.#change({ op: 'delete', id: target, at: new Date().toISOString() });
	}

	/** Copies a public palette, or one of the account's own, into the account's palettes. The
	 * account makes the copy, so it needs a connection. */
	async copy(id: string): Promise<Result & { palette?: Palette }> {
		if (!(await this.#open())) return { ok: false, message: 'Sign in to copy palettes.' };
		const user = this.#user;
		const result = await account.authed((headers) =>
			account.api.POST('/v1/palettes/{id}/copy', { headers, params: { path: { id } } })
		);
		if (!result || result.response.status >= 500) return { ok: false, message: OFFLINE };
		if (!result.data) {
			return {
				ok: false,
				message:
					result.response.status === 404
						? 'That palette isn’t shared any more.'
						: (result.error?.message ?? 'That didn’t copy. Try again.')
			};
		}
		if (this.#user !== user) return { ok: false, message: 'Sign in to copy palettes.' };
		this.#server = [result.data, ...this.#server];
		this.#show();
		await this.#keep();
		return { ok: true, palette: result.data };
	}

	/** Removes this account's copy from the device, unsent changes too, as on signing out. */
	async forget() {
		const user = this.#user || account.user?.id;
		this.#reset();
		if (user) await idbDelete(key(user));
	}
}

export const palettes = new Palettes();
