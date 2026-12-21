// Paint search across a medium's lines, by name and pigment code.
import { BRANDS, FAMILIES, shownLines } from './catalog';
import type { BrandId, Paint } from './types';

// Pigment codes like PB29, PBk9, PBr7 or PR101, separated by spaces, commas, plus signs or nothing at all.
const CODE_RE = /P(?:BK|BR|[A-Z])\s?\d+(?::\d+)?/gi;
const normCode = (c: string) => c.toUpperCase().replace(/\s/g, '');
const tubeCodes = (t: Paint) => [...new Set((t.code.match(CODE_RE) ?? []).map(normCode))];

export interface SearchItem {
	paint: Paint;
	brand: BrandId;
	meta: string;
	/** Show the line beside the name, because the results span several lines. */
	showBrand: boolean;
}

export interface SearchResult {
	intro: string;
	groups: { title: string; items: SearchItem[] }[];
}

/** The lines a search spans: every line in this line's medium the painter hasn't hidden, and
 * this line itself either way. */
const sameMedium = (line: BrandId, hidden: readonly string[]) =>
	shownLines(
		BRANDS[line].medium,
		hidden.filter((id) => id !== line)
	);

/** The lines in a sentence: "W&N Artisan and Cobra". */
function lineNames(lines: BrandId[], conj: 'and' | 'or') {
	const names = lines.map((id) => BRANDS[id].short);
	return names.length < 2
		? names.join('')
		: `${names.slice(0, -1).join(', ')} ${conj} ${names[names.length - 1]}`;
}
const either = (lines: BrandId[]) => (lines.length === 2 ? 'either brand' : lineNames(lines, 'or'));
const value = (p: Paint) => (p.pureL / 10).toFixed(1);

function byPigment(want: string[], words: string[], lines: BrandId[]): SearchResult {
	const named = (p: Paint) => words.every((w) => p.name.toLowerCase().includes(w));
	const tiers: { p: Paint; brand: BrandId; hit: number; extra: number }[][] = [[], [], []];
	for (const brand of lines) {
		for (const p of BRANDS[brand].paints) {
			const have = tubeCodes(p);
			const hit = want.filter((c) => have.includes(c)).length;
			if (!hit || !named(p)) continue;
			const tier = hit === want.length ? (have.length === want.length ? 0 : 1) : 2;
			tiers[tier].push({ p, brand, hit, extra: have.length - hit });
		}
	}
	const titles = [
		'Same pigments',
		'Has all of these pigments, plus others',
		'Shares some of these pigments'
	];
	const nameBit = words.length ? ` with "${words.join(' ')}" in the name` : '';
	const groups = tiers.flatMap((list, t) => {
		if (!list.length) return [];
		list.sort(
			(x, y) =>
				y.hit - x.hit ||
				x.extra - y.extra ||
				x.p.name.localeCompare(y.p.name) ||
				x.brand.localeCompare(y.brand)
		);
		return [
			{
				title: `${titles[t]} · ${list.length}`,
				items: list.map((r) => ({
					paint: r.p,
					brand: r.brand,
					meta: `${r.p.code}${t === 2 ? ` · shares ${r.hit} of ${want.length}` : ''} · value ${value(r.p)}`,
					showBrand: true
				}))
			}
		];
	});
	return {
		intro: groups.length
			? `Paints in ${lines.length === 2 ? 'both brands' : lineNames(lines, 'and')} containing ${want.join(' + ')}${nameBit}. Paints with the same pigments mix and tint very similarly.`
			: `No paint in ${either(lines)} contains ${want.join(' + ')}${nameBit}. Check the spelling and codes, or try fewer of them.`,
		groups
	};
}

/** With text, searches every line in the current line's medium. With an empty box, browses
 * the current line by family. */
export function searchPaints(
	query: string,
	currentBrand: BrandId,
	hidden: readonly string[] = []
): SearchResult {
	const raw = query.trim();
	const want = [...new Set((raw.match(CODE_RE) ?? []).map(normCode))];
	// Words left over once the codes are taken out narrow the results by name, e.g. "phthalo PB15".
	const words = raw
		.replace(CODE_RE, ' ')
		.toLowerCase()
		.split(/[\s,;+&/]+/)
		.filter((w) => w && w !== 'and');
	const lines = sameMedium(currentBrand, hidden);
	if (want.length) return byPigment(want, words, lines);

	const q = raw.toLowerCase();
	const flat = (v: string) => v.toLowerCase().replace(/[\s,]/g, '');
	const pool = q
		? lines.flatMap((brand) => BRANDS[brand].paints.map((p) => ({ p, brand })))
		: BRANDS[currentBrand].paints.map((p) => ({ p, brand: currentBrand }));
	const list = pool.filter(
		({ p }) => !q || p.name.toLowerCase().includes(q) || flat(p.code).includes(flat(q))
	);
	if (!list.length) {
		return {
			intro: `No color in ${either(lines)} matches that. Try part of the name, or pigment codes like PB29 PG7.`,
			groups: []
		};
	}
	const groups = FAMILIES.flatMap(([family, title]) => {
		const items = list
			.filter(({ p }) => p.family === family)
			.sort((x, y) => x.p.name.localeCompare(y.p.name) || x.brand.localeCompare(y.brand));
		if (!items.length) return [];
		return [
			{
				title,
				items: items.map(({ p, brand }) => ({
					paint: p,
					brand,
					meta: `${p.code} · value ${value(p)} at full strength`,
					showBrand: !!q
				}))
			}
		];
	});
	return {
		intro: q
			? `${list.length} match${list.length === 1 ? '' : 'es'} in ${lineNames(lines, 'and')}.`
			: '',
		groups
	};
}
