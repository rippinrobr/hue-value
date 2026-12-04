import { describe, expect, it } from 'vitest';
import {
	enqueue,
	localPalette,
	renamed,
	withChanges,
	type Change,
	type Palette
} from './palette-queue';

const input = (name: string) => ({
	name,
	line: 'artisan',
	kind: 'limited' as const,
	tubes: [
		{ item: 'yellow-ochre', role: 'main' as const },
		{ item: 'ivory-black', role: 'main' as const }
	]
});
const at = '2026-12-04T10:00:00Z';
const create = (id: string, name = 'A'): Change => ({ op: 'create', id, input: input(name), at });
const update = (id: string, name: string): Change => ({ op: 'update', id, input: input(name), at });
const del = (id: string): Change => ({ op: 'delete', id, at });

describe('enqueue', () => {
	it('folds an edit to an unsent palette into what will be sent', () => {
		const q = enqueue([create('local-1')], update('local-1', 'B'));
		expect(q).toHaveLength(1);
		expect(q[0]).toMatchObject({ op: 'create', input: { name: 'B' } });
	});

	it('keeps only the newest edit to a palette', () => {
		const q = enqueue(enqueue([], update('p1', 'B')), update('p1', 'C'));
		expect(q).toEqual([update('p1', 'C')]);
	});

	it('drops a palette the account never had when it is deleted', () => {
		const q = enqueue(enqueue([create('local-1')], update('local-1', 'B')), del('local-1'));
		expect(q).toEqual([]);
	});

	it('replaces edits with the delete for a palette the account has', () => {
		expect(enqueue([update('p1', 'B'), create('local-2')], del('p1'))).toEqual([
			create('local-2'),
			del('p1')
		]);
	});

	it('leaves the change being sent alone', () => {
		const sending = create('local-1');
		expect(enqueue([sending], update('local-1', 'B'), sending)).toEqual([
			sending,
			update('local-1', 'B')
		]);
		expect(enqueue([sending], del('local-1'), sending)).toEqual([sending, del('local-1')]);
	});
});

describe('withChanges', () => {
	const server = [
		{ id: 'p1', name: 'One', createdAt: '2026-01-01T00:00:00Z', isPublic: false },
		{ id: 'p2', name: 'Two', createdAt: '2026-01-01T00:00:00Z', isPublic: false }
	] as Palette[];

	it('shows unsent changes on top of the account list, with names from the catalog', () => {
		const list = withChanges(server, [create('local-1', 'New'), update('p2', 'Two+'), del('p1')]);
		expect(list.map((p) => [p.id, p.name])).toEqual([
			['p2', 'Two+'],
			['local-1', 'New']
		]);
		expect(list[0].createdAt).toBe('2026-01-01T00:00:00Z');
		expect(list[1].tubes.map((t) => [t.name, t.code])).toEqual([
			['Yellow Ochre', 'PY42'],
			['Ivory Black', 'PBk9']
		]);
	});
});

describe('localPalette', () => {
	const was = (isPublic: boolean, copiedFrom?: string) =>
		({
			id: 'p1',
			createdAt: '2026-01-01T00:00:00Z',
			isPublic,
			...(copiedFrom ? { copiedFrom } : {})
		}) as Palette;

	it('takes isPublic from the change, else keeps what the palette had', () => {
		expect(localPalette('p1', { ...input('A'), isPublic: true }, at, was(false)).isPublic).toBe(
			true
		);
		expect(localPalette('p1', input('A'), at, was(true)).isPublic).toBe(true);
		expect(localPalette('local-1', input('A'), at).isPublic).toBe(false);
	});

	it('keeps the palette it was copied from, and adds none when there was none', () => {
		expect(localPalette('p1', input('A'), at, was(false, 'p0')).copiedFrom).toBe('p0');
		expect(localPalette('p1', input('A'), at, was(false))).not.toHaveProperty('copiedFrom');
		expect(localPalette('local-1', input('A'), at)).not.toHaveProperty('copiedFrom');
	});
});

it('points later changes at the id the account gave a palette', () => {
	expect(renamed([update('local-1', 'B'), del('p2')], 'local-1', 'p9')).toEqual([
		update('p9', 'B'),
		del('p2')
	]);
});
