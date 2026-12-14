// Saved studies. On this device each keeps the photo, the settings and palette, and the
// results (the mixes and the value map) exactly as they were, so opening one shows it again
// without analysing the photo. Everything is kept in IndexedDB.
//
// Signed in, each study's record (the photo's name, the settings and palette, and the mixes)
// also goes to the account, never the photo, its thumbnail or the value map. Other devices
// then list it, and open it to its mixes. Only the device with the photo can change a study,
// so the account holds copies of what those devices saved: the newest save wins, and a study
// deleted anywhere is deleted everywhere.
import { account } from '#lib/account.svelte.ts';
import type { components } from '#lib/api/schema.ts';
import { idbDelete, idbGet, idbSet } from '#lib/idb.ts';
import type { Medium, StudySettings, Study, Zone } from '#lib/engine/index.ts';
import type { Palette } from '#lib/palettes.svelte.ts';

const LIST = 'studies';
const key = (id: string) => `study:${id}`;
const accountKey = (user: string) => `studies-account:${user}`;

/** What the list of saved studies shows, kept apart so the list loads without the photos. */
export interface SavedStudySummary {
	id: string;
	/** The photo's file name, or "Example still life". */
	name: string;
	/** The study's own name, as the painter gave it. Studies saved before names could be given
	 * have what the app called them: "Zorn palette study". */
	title: string;
	med: Medium;
	savedAt: string;
	/** A small JPEG of the photo, as a data URL. */
	thumbnail: string;
	/** The account the study belongs to, once saved while signed in. */
	owner?: string;
	/** The savedAt of the save the account holds, once one has been sent. */
	sent?: string;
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

/** A study as the account holds it. */
export type AccountStudy = components['schemas']['Study'];

/** What a study's record keeps in the account's `settings`. */
interface RecordSettings {
	settings: StudySettings;
	studied: StudySettings;
	palette: Palette | null;
}

/** One of the account's studies, read back into what the app shows. */
export interface StudyRecord {
	id: string;
	name: string;
	title: string;
	savedAt: string;
	studied: StudySettings;
	palette: Palette | null;
	zones: Zone[];
}

/** A row of the saved studies list. Studies saved on other devices have no photo here. */
export interface StudyListItem extends SavedStudySummary {
	onDevice: boolean;
}

/** What the device keeps for each account. */
interface Cached {
	/** The account's studies as last fetched. */
	list: AccountStudy[];
	/** Ids deleted here and not yet deleted in the account. */
	gone: string[];
}

/** What a study is called: its own name, or failing that its photo's. */
export const studyName = (s: { name: string; title: string }) => s.title || s.name;

/** The name a study starts with: its photo's, without the file type. */
export const defaultName = (photo: string) => photo.replace(/\.[a-z0-9]{2,5}$/i, '') || photo;

/** The account's message when it can't be reached. */
const OFFLINE = "Can't reach Hue & Value right now. Check your connection and try again.";

const later = (a: string, b: string) => Date.parse(a) > Date.parse(b);
const offline = (result: { response: Response } | null) => !result || result.response.status >= 500;

export function recordOf(s: AccountStudy): StudyRecord {
	const kept = s.settings as unknown as RecordSettings;
	return {
		id: s.id,
		name: s.name,
		title: s.title,
		savedAt: s.savedAt,
		studied: kept.studied,
		palette: kept.palette ?? null,
		zones: s.mixes as unknown as Zone[]
	};
}

class SavedStudies {
	/** The studies on this device, newest first. */
	list = $state<SavedStudySummary[]>([]);
	loaded = $state(false);
	/** The signed-in account's studies, as last fetched. */
	remote = $state<AccountStudy[]>([]);
	gone = $state<string[]>([]);

	#user = $state('');
	#syncing: Promise<void> | null = null;
	#again = false;

	/** Every saved study: this device's, and the account's from other devices, newest first. */
	get all(): StudyListItem[] {
		const here = new Set(this.list.map((s) => s.id));
		const elsewhere = this.remote
			.filter((s) => !here.has(s.id) && !this.gone.includes(s.id))
			.map((s) => ({
				id: s.id,
				name: s.name,
				title: s.title,
				med: s.medium as Medium,
				savedAt: s.savedAt,
				thumbnail: '',
				onDevice: false
			}));
		return [...this.list.map((s) => ({ ...s, onDevice: true })), ...elsewhere].sort(
			(a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)
		);
	}

	/** True when the account holds this device's save of the study as it stands. */
	isSent(id: string) {
		const s = this.list.find((x) => x.id === id);
		return !!s && !!this.#user && s.owner === this.#user && s.sent === s.savedAt;
	}

	/** One of the account's studies, as the app shows it. */
	record(id: string) {
		const s = this.remote.find((x) => x.id === id);
		return s ? recordOf(s) : undefined;
	}

	async load() {
		this.list = (await idbGet<SavedStudySummary[]>(LIST)) ?? [];
		this.loaded = true;
	}

	get(id: string) {
		return idbGet<SavedStudy>(key(id));
	}

	/** Saves a study, newest first, replacing an earlier save of the same one, then sends it to
	 * the account. False when the device refused, as some private windows do. */
	async save(study: SavedStudy) {
		if (!this.loaded) await this.load();
		const before = this.list.find((s) => s.id === study.id);
		const owner = before?.owner ?? (account.signedIn ? account.user?.id : undefined);
		const summary: SavedStudySummary = {
			id: study.id,
			name: study.name,
			title: study.title,
			med: study.med,
			savedAt: study.savedAt,
			thumbnail: study.thumbnail,
			owner,
			sent: before?.sent
		};
		await idbSet(key(study.id), { ...study, ...summary });
		if (!(await idbGet(key(study.id)))) return false;
		await this.#setList([summary, ...this.list.filter((s) => s.id !== study.id)]);
		void this.sync();
		return true;
	}

	/** Deletes a study from this device and, when it's the account's, from the account. */
	async remove(id: string) {
		const here = this.list.find((s) => s.id === id);
		if (here) {
			await idbDelete(key(id));
			await this.#setList(this.list.filter((s) => s.id !== id));
		}
		if (!(await this.#open())) return;
		const inAccount = here
			? here.owner === this.#user && !!here.sent
			: this.remote.some((s) => s.id === id);
		if (!inAccount) return;
		this.gone = [...this.gone, id];
		await this.#keep();
		void this.sync();
	}

	/** Renames a study. One saved here is renamed here and in the account; one saved on
	 * another device is renamed in the account, which needs a connection. Resolves with what
	 * went wrong, if anything. */
	async rename(id: string, title: string): Promise<string | void> {
		const savedAt = new Date().toISOString();
		const here = this.list.find((s) => s.id === id);
		if (here) {
			const full = await this.get(id);
			if (!full) return 'That study is no longer on this device.';
			await idbSet(key(id), { ...full, title, savedAt });
			await this.#setList(this.list.map((s) => (s.id === id ? { ...s, title, savedAt } : s)));
			void this.sync();
			return;
		}
		if (!(await this.#open())) return 'Sign in to rename the studies in your account.';
		const user = this.#user;
		const held = this.remote.find((s) => s.id === id);
		if (!held) return 'That study isn’t in your account any more.';
		const result = await account.authed((headers) =>
			account.api.PUT('/v1/studies/{id}', {
				headers,
				params: { path: { id } },
				body: {
					name: held.name,
					title,
					medium: held.medium,
					line: held.line,
					settings: held.settings,
					mixes: held.mixes,
					savedAt
				}
			})
		);
		if (this.#user !== user) return;
		const saved = result?.data;
		if (!saved) {
			return offline(result) ? OFFLINE : (result?.error?.message ?? 'That didn’t rename.');
		}
		this.remote = this.remote.map((s) => (s.id === id ? saved : s));
		await this.#keep();
	}

	async #setList(list: SavedStudySummary[]) {
		this.list = list;
		await idbSet(LIST, $state.snapshot(this.list));
	}

	/** Opens the signed-in account's copy on this device. False when signed out. */
	async #open() {
		const user = account.signedIn ? account.user?.id : undefined;
		if (!user) {
			this.#reset();
			return false;
		}
		if (this.#user === user) return true;
		this.#reset();
		this.#user = user;
		const cached = await idbGet<Cached>(accountKey(user));
		if (this.#user !== user) return false;
		if (cached) {
			this.remote = cached.list;
			this.gone = cached.gone;
		}
		return true;
	}

	#reset() {
		this.#user = '';
		this.remote = [];
		this.gone = [];
	}

	async #keep() {
		if (!this.#user) return;
		const cached: Cached = {
			list: $state.snapshot(this.remote),
			gone: $state.snapshot(this.gone)
		};
		await idbSet(accountKey(this.#user), cached);
	}

	/** Brings this device and the account in step. A call while one runs runs again after it. */
	sync(): Promise<void> {
		if (this.#syncing) {
			this.#again = true;
			return this.#syncing;
		}
		this.#syncing = (async () => {
			do {
				this.#again = false;
				await this.#sync();
			} while (this.#again);
		})().finally(() => (this.#syncing = null));
		return this.#syncing;
	}

	async #sync() {
		if (!this.loaded) await this.load();
		if (!(await this.#open())) return;
		const user = this.#user;

		// Deletions made here go first, so a study deleted offline doesn't come back.
		for (const id of [...this.gone]) {
			const result = await account.authed((headers) =>
				account.api.DELETE('/v1/studies/{id}', { headers, params: { path: { id } } })
			);
			if (this.#user !== user || offline(result)) return;
			this.gone = this.gone.filter((g) => g !== id);
			this.remote = this.remote.filter((s) => s.id !== id);
			await this.#keep();
		}

		const fetched = await account.authed((headers) => account.api.GET('/v1/studies', { headers }));
		if (this.#user !== user || !fetched?.data) return;
		let remote = fetched.data.studies;

		for (const s of [...this.list]) {
			// Saved while another account was signed in on this device: that account's.
			if (s.owner && s.owner !== user) continue;
			const held = remote.find((r) => r.id === s.id);
			if (!held && s.sent && s.owner === user) {
				// The account had it and doesn't now: it was deleted on another device.
				await idbDelete(key(s.id));
				await this.#setList(this.list.filter((x) => x.id !== s.id));
				continue;
			}
			if (held && later(held.savedAt, s.savedAt)) {
				// Renamed on another device: only the name can change there, as only this device
				// has the photo.
				await this.#takeName(s.id, held.title, held.savedAt);
				continue;
			}
			if (held && !later(s.savedAt, held.savedAt)) {
				if (s.sent !== s.savedAt) await this.#mark(s.id, s.savedAt);
				continue;
			}
			const full = await this.get(s.id);
			if (!full) continue;
			const record: RecordSettings = {
				settings: full.settings,
				studied: full.studied,
				palette: full.palette
			};
			const result = await account.authed((headers) =>
				account.api.PUT('/v1/studies/{id}', {
					headers,
					params: { path: { id: s.id } },
					body: {
						name: full.name,
						title: full.title,
						medium: full.studied.med,
						line: full.studied.brand,
						settings: record as unknown as Record<string, unknown>,
						mixes: full.study.zones as unknown as Record<string, unknown>[],
						savedAt: full.savedAt
					}
				})
			);
			if (this.#user !== user || offline(result)) break;
			// A study the account won't take, say past its limit, stays on this device only.
			const saved = result?.data;
			if (!saved) continue;
			remote = [saved, ...remote.filter((r) => r.id !== saved.id)];
			await this.#mark(s.id, s.savedAt);
		}
		if (this.#user !== user) return;
		this.remote = remote;
		await this.#keep();
	}

	/** Takes the name a study was given on another device. */
	async #takeName(id: string, title: string, savedAt: string) {
		const full = await this.get(id);
		if (full) await idbSet(key(id), { ...full, title, savedAt, sent: savedAt });
		await this.#setList(
			this.list.map((s) =>
				s.id === id ? { ...s, title, savedAt, owner: this.#user, sent: savedAt } : s
			)
		);
	}

	/** Notes that the account holds this save of one of this device's studies. */
	async #mark(id: string, sent: string) {
		await this.#setList(
			this.list.map((s) => (s.id === id ? { ...s, owner: this.#user, sent } : s))
		);
	}

	/** Takes the account's studies off this device's list, as on signing out. Studies saved on
	 * this device stay, with their photos. */
	async forget() {
		const user = this.#user || account.user?.id;
		this.#reset();
		if (user) await idbDelete(accountKey(user));
	}
}

export const savedStudies = new SavedStudies();
