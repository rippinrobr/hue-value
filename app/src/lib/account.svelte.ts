// The signed-in account: sign-up, sign-in, password reset, and the tokens that keep it signed in.
//
// The access token lives in memory only and lasts 15 minutes. The refresh token is saved on the
// device, so the app stays signed in across visits; each refresh replaces it. A refresh the API
// refuses means the sign-in has ended (signed out elsewhere, a password reset, 30 days unused),
// so the device signs out too. Studies never need an account: everything here is optional.
import createClient from 'openapi-fetch';
import type { components, paths } from '#lib/api/schema.ts';

export type User = components['schemas']['User'];
type Session = components['schemas']['Session'];

/** The API this copy of the app talks to: production for huevalue.com, staging elsewhere
 * (Cloudflare previews, local development), unless VITE_API_URL names another. */
export function apiBase(host: string): string {
	const set = import.meta.env.VITE_API_URL as string | undefined;
	if (set) return set.replace(/\/$/, '');
	if (host === 'huevalue.com' || host === 'www.huevalue.com') return 'https://api.huevalue.com';
	return 'https://hue-value-api-staging.fly.dev';
}

const KEY = 'huevalue.session';
/** Refresh a little before the access token runs out, so a request never races its expiry. */
const EARLY = 30_000;

interface Saved {
	refreshToken: string;
	user: User;
}

/** What a form shows when a call doesn't work. */
export interface Result {
	ok: boolean;
	message?: string;
}

const OFFLINE = "Can't reach Hue & Value right now. Check your connection and try again.";

function readSaved(): Saved | null {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
		return saved?.refreshToken && saved?.user ? saved : null;
	} catch {
		return null;
	}
}

class Account {
	user = $state<User | null>(null);
	/** Set by a sign-in or a new account, so the start screen can say it worked. */
	welcome = $state<'signin' | 'signup' | null>(null);
	#access: { token: string; expires: number } | null = null;
	#refreshToken: string | null = null;
	#refreshing: Promise<boolean> | null = null;
	readonly api = createClient<paths>({
		baseUrl: typeof location === 'undefined' ? '' : apiBase(location.hostname)
	});

	constructor() {
		if (typeof window === 'undefined') return;
		this.#load();
		// Another tab signed in, refreshed or signed out: follow it.
		window.addEventListener('storage', (event) => {
			if (event.key === KEY) this.#load();
		});
	}

	get signedIn() {
		return this.user !== null;
	}

	#load() {
		const saved = readSaved();
		if (saved?.refreshToken !== this.#refreshToken) this.#access = null;
		this.#refreshToken = saved?.refreshToken ?? null;
		this.user = saved?.user ?? null;
	}

	#keep(session: Session) {
		this.#access = {
			token: session.accessToken,
			expires: Date.parse(session.accessExpiresAt)
		};
		this.#refreshToken = session.refreshToken;
		this.user = session.user;
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({ refreshToken: session.refreshToken, user: session.user } satisfies Saved)
			);
		} catch {
			// Private windows can refuse storage: signed in for this visit only.
		}
	}

	#forget() {
		this.#access = null;
		this.#refreshToken = null;
		this.user = null;
		try {
			localStorage.removeItem(KEY);
		} catch {
			// Nothing was saved.
		}
	}

	/** Runs a call, turning a network failure into a message instead of an exception. */
	async #call<T extends { error?: { message?: string } }>(run: () => Promise<T>) {
		try {
			return await run();
		} catch {
			return { error: { message: OFFLINE } } as T;
		}
	}

	async signUp(email: string, password: string, displayName: string): Promise<Result> {
		const { data, error } = await this.#call(() =>
			this.api.POST('/v1/auth/signup', {
				body: { email, password, displayName: displayName.trim() || undefined }
			})
		);
		if (!data) return { ok: false, message: error?.message };
		this.#keep(data);
		return { ok: true };
	}

	async signIn(email: string, password: string): Promise<Result> {
		const { data, error } = await this.#call(() =>
			this.api.POST('/v1/auth/login', { body: { email, password } })
		);
		if (!data) return { ok: false, message: error?.message };
		this.#keep(data);
		return { ok: true };
	}

	/** Signs this device out. The API is told too when it can be reached, which ends the
	 * session there; if it can't, the session simply expires. */
	async signOut() {
		const token = await this.token();
		this.#forget();
		if (token) {
			await this.#call(() =>
				this.api.POST('/v1/auth/logout', { headers: { Authorization: `Bearer ${token}` } })
			);
		}
	}

	/** Checks the sign-in is still good and picks up any change to the account, such as a new
	 * name. A sign-in that has ended, by a password reset or after 30 days unused, signs out. */
	async check() {
		const result = await this.authed((headers) => this.api.GET('/v1/me', { headers }));
		if (result?.data) this.#keepUser(result.data);
	}

	#keepUser(user: User) {
		if (!this.#refreshToken) return;
		this.user = user;
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({ refreshToken: this.#refreshToken, user } satisfies Saved)
			);
		} catch {
			// Kept for this visit.
		}
	}

	/** Changes the name shown on the palettes this account shares. Empty shows no name. */
	async rename(displayName: string): Promise<Result> {
		const result = await this.authed((headers) =>
			this.api.PATCH('/v1/me', { headers, body: { displayName: displayName.trim() } })
		);
		if (!result) return { ok: false, message: OFFLINE };
		if (!result.data) return { ok: false, message: result.error?.message ?? 'That didn’t save.' };
		this.#keepUser(result.data);
		return { ok: true };
	}

	async requestReset(email: string): Promise<Result> {
		const { response, error } = await this.#call(() =>
			this.api.POST('/v1/auth/password-reset', { body: { email } })
		);
		return response?.status === 202 ? { ok: true } : { ok: false, message: error?.message };
	}

	async confirmReset(token: string, password: string): Promise<Result> {
		const { response, error } = await this.#call(() =>
			this.api.POST('/v1/auth/password-reset/confirm', { body: { token, password } })
		);
		if (response?.status !== 204) return { ok: false, message: error?.message };
		// Every session ended with the reset, this device's included.
		this.#forget();
		return { ok: true };
	}

	/** A usable access token, refreshing first when it has run out. Null when signed out, or when
	 * the API can't be reached to refresh. */
	async token(): Promise<string | null> {
		if (!this.#refreshToken) return null;
		if (this.#access && this.#access.expires - EARLY > Date.now()) return this.#access.token;
		return (await this.refresh()) ? (this.#access?.token ?? null) : null;
	}

	/** Trades the refresh token for new tokens. One refresh at a time, across tabs too: each
	 * refresh token works once, so a second tab using the same one would end the sign-in. */
	refresh(): Promise<boolean> {
		this.#refreshing ??= this.#lockedRefresh().finally(() => (this.#refreshing = null));
		return this.#refreshing;
	}

	async #lockedRefresh(): Promise<boolean> {
		const run = () => this.#refreshNow();
		if (typeof navigator !== 'undefined' && navigator.locks) {
			return navigator.locks.request('huevalue-refresh', run);
		}
		return run();
	}

	async #refreshNow(): Promise<boolean> {
		// Another tab may have refreshed while this one waited for the lock.
		const before = this.#refreshToken;
		this.#load();
		if (!this.#refreshToken) return false;
		if (this.#refreshToken !== before && this.#access) return true;
		const refreshToken = this.#refreshToken;
		let result;
		try {
			result = await this.api.POST('/v1/auth/refresh', { body: { refreshToken } });
		} catch {
			return false; // offline: stay signed in and try again later
		}
		if (result.data) {
			this.#keep(result.data);
			return true;
		}
		if (result.response.status === 401) this.#forget(); // the sign-in has ended
		return false;
	}

	/** Runs a call that needs the account, with the access token. A 401 gets one quiet refresh
	 * and a retry, since the token may have run out between asking for it and using it. */
	async authed<T extends { response: Response }>(
		call: (headers: { Authorization: string }) => Promise<T>
	): Promise<T | null> {
		try {
			const token = await this.token();
			if (!token) return null;
			const first = await call({ Authorization: `Bearer ${token}` });
			if (first.response.status !== 401) return first;
			this.#access = null;
			const again = await this.token();
			return again ? await call({ Authorization: `Bearer ${again}` }) : null;
		} catch {
			return null; // offline
		}
	}
}

export const account = new Account();
