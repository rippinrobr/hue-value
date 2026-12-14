import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

// The catalog, so the fake API answers with the real names and pigment codes of each tube.
const catalog: Record<string, { id: string; name: string; code: string }[]> = JSON.parse(
	readFileSync(path.resolve(import.meta.dirname, '../../../data/paints.json'), 'utf8')
);

/** A palette as the API returns it: everything but the owner, which it never shows. */
const shown = (p: Record<string, unknown>) =>
	Object.fromEntries(Object.entries(p).filter(([key]) => key !== 'owner'));

function paletteFrom(id: string, owner: string, body: Record<string, unknown>) {
	const line = body.line as string;
	const tubes = (body.tubes as { item: string; role: string }[]).map((t) => {
		const paint = catalog[line].find((p) => p.id === t.item)!;
		return { item: t.item, role: t.role, name: paint.name, code: paint.code };
	});
	const now = new Date().toISOString();
	return {
		id,
		owner,
		name: (body.name as string).trim(),
		line,
		kind: body.kind,
		tubes,
		isPublic: (body.isPublic as boolean) ?? false,
		...(body.copiedFrom ? { copiedFrom: body.copiedFrom } : {}),
		createdAt: (body.createdAt as string) ?? now,
		updatedAt: now
	};
}

// The app talks to staging when it isn't on huevalue.com. These tests answer for it with a
// small fake API, so they never touch a real server.
export const API = 'https://hue-value-api-staging.fly.dev';

export interface Fake {
	users: Map<
		string,
		{ id: string; email: string; password: string; displayName: string; createdAt?: string }
	>;
	/** palette id → palette */
	palettes: Map<string, Record<string, unknown> & { owner: string }>;
	/** `${user id} ${study id}` → study, as the API holds it */
	studies: Map<string, Record<string, unknown> & { owner: string }>;
	/** Bodies sent to PUT /v1/studies/{id}, in order. */
	studyPuts: Record<string, unknown>[];
	/** user id → saved settings */
	settings: Map<string, Record<string, unknown>>;
	patches: Record<string, unknown>[];
	/** refresh token → user id */
	refresh: Map<string, string>;
	/** access token → user id */
	access: Map<string, string>;
	calls: string[];
	resetTokens: Map<string, string>;
	n: number;
	/** While true, every request fails as if there were no connection. */
	offline: boolean;
}

/** Pass the fake of another page to share its accounts, as a second device would. */
export async function fakeApi(page: Page, shared?: Fake): Promise<Fake> {
	const fake: Fake = shared ?? {
		users: new Map(),
		refresh: new Map(),
		access: new Map(),
		calls: [],
		resetTokens: new Map(),
		settings: new Map(),
		palettes: new Map(),
		studies: new Map(),
		studyPuts: [],
		patches: [],
		n: 0,
		offline: false
	};
	const userById = (id: string) => [...fake.users.values()].find((x) => x.id === id)!;
	const cors = {
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Allow-Headers': 'Authorization, Content-Type',
		'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
	};
	const json = (status: number, body?: unknown) => ({
		status,
		headers: { ...cors, 'Content-Type': 'application/json' },
		body: body === undefined ? '' : JSON.stringify(body)
	});
	const session = (userId: string) => {
		const u = userById(userId);
		u.createdAt ??= '2026-11-01T00:00:00Z';
		const access = `access-${++fake.n}`;
		const refresh = `refresh-${fake.n}`;
		fake.access.set(access, userId);
		fake.refresh.set(refresh, userId);
		const soon = new Date(Date.now() + 15 * 60_000).toISOString();
		return {
			tokenType: 'Bearer',
			accessToken: access,
			accessExpiresAt: soon,
			refreshToken: refresh,
			refreshExpiresAt: soon,
			user: { id: u.id, email: u.email, displayName: u.displayName, createdAt: u.createdAt }
		};
	};
	await page.route(`${API}/**`, async (route) => {
		const req = route.request();
		if (fake.offline) return route.abort('internetdisconnected');
		if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
		const path = new URL(req.url()).pathname;
		fake.calls.push(`${req.method()} ${path}`);
		const body = req.postDataJSON?.() ?? {};
		const bearer = (req.headers()['authorization'] ?? '').replace('Bearer ', '');
		switch (`${req.method()} ${path}`) {
			case 'POST /v1/auth/signup': {
				if (fake.users.has(body.email))
					return route.fulfill(json(409, { code: 'email_taken', message: 'Taken.' }));
				const id = `u${fake.users.size + 1}`;
				fake.users.set(body.email, {
					id,
					email: body.email,
					password: body.password,
					displayName: body.displayName ?? '',
					createdAt: new Date().toISOString()
				});
				return route.fulfill(json(201, session(id)));
			}
			case 'POST /v1/auth/login': {
				const u = fake.users.get(body.email);
				if (!u || u.password !== body.password)
					return route.fulfill(
						json(401, {
							code: 'wrong_credentials',
							message: "That email address and password don't match an account."
						})
					);
				return route.fulfill(json(200, session(u.id)));
			}
			case 'POST /v1/auth/refresh': {
				const id = fake.refresh.get(body.refreshToken);
				if (!id) return route.fulfill(json(401, { code: 'session_ended', message: 'Ended.' }));
				fake.refresh.delete(body.refreshToken);
				return route.fulfill(json(200, session(id)));
			}
			case 'POST /v1/auth/logout':
				fake.access.delete(bearer);
				return route.fulfill(json(fake.access.has(bearer) ? 401 : 204));
			case 'GET /v1/me':
			case 'PATCH /v1/me': {
				const id = fake.access.get(bearer);
				if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
				const u = [...fake.users.values()].find((x) => x.id === id)!;
				if (req.method() === 'PATCH') u.displayName = body.displayName ?? u.displayName;
				return route.fulfill(
					json(200, { id, email: u.email, displayName: u.displayName, createdAt: '' })
				);
			}
			case 'GET /v1/me/settings':
			case 'PATCH /v1/me/settings': {
				const id = fake.access.get(bearer);
				if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
				const saved = fake.settings.get(id) ?? {
					line: 'artisan',
					medium: 'water-mixable-oil',
					remember: false,
					palette: 'mono',
					paint: '',
					hiddenLines: [],
					updatedAt: userById(id).createdAt
				};
				if (req.method() === 'PATCH') {
					fake.patches.push(body);
					Object.assign(saved, body, { updatedAt: new Date().toISOString() });
					fake.settings.set(id, saved);
				}
				return route.fulfill(json(200, saved));
			}
			case 'GET /v1/palettes':
			case 'POST /v1/palettes': {
				const id = fake.access.get(bearer);
				if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
				if (req.method() === 'GET') {
					const mine = [...fake.palettes.values()].filter((p) => p.owner === id);
					return route.fulfill(json(200, { palettes: mine.map(shown) }));
				}
				const saved = paletteFrom(`p${++fake.n}`, id, body);
				fake.palettes.set(saved.id as string, saved);
				return route.fulfill(json(201, shown(saved)));
			}
			case 'GET /v1/studies': {
				const id = fake.access.get(bearer);
				if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
				const mine = [...fake.studies.values()]
					.filter((st) => st.owner === id)
					.sort((a, b) => Date.parse(b.savedAt as string) - Date.parse(a.savedAt as string));
				return route.fulfill(json(200, { studies: mine.map(shown) }));
			}
			case 'GET /v1/palettes/public': {
				const query = new URL(req.url()).searchParams;
				const q = (query.get('q') ?? '').toLowerCase();
				const limit = Number(query.get('limit') ?? 20);
				const from = Number(query.get('cursor') ?? 0);
				const found = [...fake.palettes.values()]
					.filter((p) => p.isPublic)
					.filter((p) => (p.name as string).toLowerCase().includes(q))
					.filter((p) => !query.get('line') || p.line === query.get('line'))
					.filter((p) => !query.get('kind') || p.kind === query.get('kind'))
					.reverse();
				const page = found.slice(from, from + limit).map((p) => ({
					id: p.id,
					name: p.name,
					line: p.line,
					kind: p.kind,
					tubes: p.tubes,
					author: userById(p.owner).displayName,
					updatedAt: p.updatedAt
				}));
				const more = from + limit < found.length;
				return route.fulfill(
					json(200, { palettes: page, ...(more ? { next: String(from + limit) } : {}) })
				);
			}
			case 'POST /v1/auth/password-reset':
				return route.fulfill(json(202));
			case 'POST /v1/auth/password-reset/confirm': {
				const email = fake.resetTokens.get(body.token);
				if (!email)
					return route.fulfill(
						json(400, {
							code: 'invalid_reset_token',
							message: 'This reset link has expired or was already used. Ask for a new one.'
						})
					);
				fake.users.get(email)!.password = body.password;
				fake.resetTokens.delete(body.token);
				return route.fulfill(json(204));
			}
		}
		const copy = path.match(/^\/v1\/palettes\/([^/]+)\/copy$/);
		if (copy && req.method() === 'POST') {
			const id = fake.access.get(bearer);
			if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
			const p = fake.palettes.get(copy[1]);
			if (!p || (!p.isPublic && p.owner !== id))
				return route.fulfill(json(404, { code: 'not_found', message: 'No palette.' }));
			const saved = paletteFrom(`p${++fake.n}`, id, {
				...p,
				isPublic: false,
				copiedFrom: p.id,
				createdAt: undefined
			});
			fake.palettes.set(saved.id as string, saved);
			return route.fulfill(json(201, shown(saved)));
		}
		const study = path.match(/^\/v1\/studies\/([^/]+)$/);
		if (study) {
			const id = fake.access.get(bearer);
			if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
			const k = `${id} ${study[1]}`;
			const held = fake.studies.get(k);
			if (req.method() === 'PUT') {
				fake.studyPuts.push(body);
				if (held && Date.parse(held.savedAt as string) > Date.parse(body.savedAt)) {
					return route.fulfill(json(200, shown(held)));
				}
				const now = new Date().toISOString();
				const saved = {
					id: study[1],
					owner: id,
					name: body.name,
					title: body.title ?? '',
					medium: body.medium,
					line: body.line,
					settings: body.settings,
					mixes: body.mixes,
					// As Go writes times: trailing zeros of the fraction left off.
					savedAt: (body.savedAt as string).replace(/\.?0+Z$/, 'Z'),
					createdAt: (held?.createdAt as string) ?? now,
					updatedAt: now
				};
				fake.studies.set(k, saved);
				return route.fulfill(json(200, shown(saved)));
			}
			if (!held) return route.fulfill(json(404, { code: 'not_found', message: 'No study.' }));
			if (req.method() === 'DELETE') {
				fake.studies.delete(k);
				return route.fulfill(json(204));
			}
			return route.fulfill(json(200, shown(held)));
		}
		const one = path.match(/^\/v1\/palettes\/([^/]+)$/);
		if (one) {
			const id = fake.access.get(bearer);
			if (!id) return route.fulfill(json(401, { code: 'unauthorized', message: 'No.' }));
			const p = fake.palettes.get(one[1]);
			if (!p || p.owner !== id)
				return route.fulfill(json(404, { code: 'not_found', message: 'No palette.' }));
			if (req.method() === 'DELETE') {
				fake.palettes.delete(one[1]);
				return route.fulfill(json(204));
			}
			if (req.method() === 'PATCH') {
				const saved = paletteFrom(one[1], id, { ...p, ...body });
				fake.palettes.set(one[1], saved);
			}
			return route.fulfill(json(200, shown(fake.palettes.get(one[1])!)));
		}
		return route.fulfill(json(404, { code: 'not_found', message: 'No such address.' }));
	});
	return fake;
}
