// Palette changes made on this device and not yet sent to the account, and how they apply to
// the list on screen. Plain functions, so the rules can be tested on their own.
import type { components } from '#lib/api/schema.ts';
import { tube } from '#lib/tubes.ts';

export type Palette = components['schemas']['Palette'];
export type PaletteInput = components['schemas']['PaletteInput'];

/** A palette made on this device keeps this id until the account gives it a real one. */
export const LOCAL = 'local-';
export const isLocal = (id: string) => id.startsWith(LOCAL);

export type Change =
	| { op: 'create'; id: string; input: PaletteInput; at: string }
	| { op: 'update'; id: string; input: PaletteInput; at: string }
	| { op: 'delete'; id: string; at: string };

/**
 * Adds a change to the queue, folding it into what's already there: an edit to a palette not
 * yet sent changes what will be sent, a second edit replaces the first, and deleting a palette
 * the account never had drops it altogether. `sending`, the change on its way, is left as it
 * is, since it's too late to change what it sends.
 */
export function enqueue(queue: Change[], change: Change, sending?: Change | null): Change[] {
	const id = change.id;
	if (change.op === 'create') return [...queue, change];
	const open = (c: Change) => c !== sending && c.id === id;
	const created = queue.find((c) => open(c) && c.op === 'create');
	if (change.op === 'update') {
		if (created) {
			return queue.map((c) => (c === created ? { ...c, input: change.input, at: change.at } : c));
		}
		return [...queue.filter((c) => !(open(c) && c.op === 'update')), change];
	}
	const rest = queue.filter((c) => !open(c));
	return created ? rest : [...rest, change];
}

/** The palette as the account will have it, built here from the catalog. */
export function localPalette(id: string, input: PaletteInput, at: string, was?: Palette): Palette {
	return {
		id,
		name: input.name,
		line: input.line,
		kind: input.kind,
		isPublic: input.isPublic ?? was?.isPublic ?? false,
		...(was?.copiedFrom === undefined ? {} : { copiedFrom: was.copiedFrom }),
		createdAt: was?.createdAt ?? at,
		updatedAt: at,
		tubes: input.tubes.map((t) => {
			const paint = tube(input.line, t.item);
			return { item: t.item, role: t.role, name: paint?.name ?? t.item, code: paint?.code ?? '' };
		})
	};
}

/** A palette built from a photo and used without saving it to an account has an id of its own
 * kind, since there's no page to edit it on. */
const FROM_PHOTO = 'photo-';
export const isFromPhoto = (id: string) => id.startsWith(FROM_PHOTO);
export const photoPalette = (input: PaletteInput) =>
	localPalette(`${FROM_PHOTO}${crypto.randomUUID()}`, input, new Date().toISOString());

/** The account's list with this device's unsent changes on top, newest first. */
export function withChanges(list: Palette[], queue: Change[]): Palette[] {
	let out = [...list];
	for (const c of queue) {
		const was = out.find((p) => p.id === c.id);
		out = out.filter((p) => p.id !== c.id);
		if (c.op !== 'delete') out.unshift(localPalette(c.id, c.input, c.at, was));
	}
	return out;
}

/** Points the queue's later changes at a palette's real id once the account has made it. */
export const renamed = (queue: Change[], from: string, to: string): Change[] =>
	queue.map((c) => (c.id === from ? { ...c, id: to } : c));
