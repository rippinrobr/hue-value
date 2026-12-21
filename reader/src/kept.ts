// The readings a painter keeps. They stay on the device; the photo is never stored.
import { chromaName, hueName, valueName, type Reading } from '@huevalue/color/reading';

export interface Kept extends Reading {
	id: string;
	hex: string;
}

const KEY = 'color-reader.kept';

const isKept = (k: unknown): k is Kept => {
	const r = k as Kept;
	return (
		typeof r?.id === 'string' &&
		/^#[0-9a-f]{6}$/i.test(r.hex) &&
		(r.hue === null || Number.isFinite(r.hue)) &&
		Number.isFinite(r.value) &&
		Number.isFinite(r.chroma)
	);
};

export function loadKept(): Kept[] {
	try {
		const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		return Array.isArray(list) ? list.filter(isKept) : [];
	} catch {
		return [];
	}
}

/** False when the device won't store them, as in some private windows. */
export function saveKept(list: Kept[]) {
	try {
		localStorage.setItem(KEY, JSON.stringify(list));
		return true;
	} catch {
		return false;
	}
}

/** "Red, dark, strong", or "Gray, middle" for a color with no hue. */
export function describe(r: Reading) {
	const hue = hueName(r.hue);
	const words = [hue[0].toUpperCase() + hue.slice(1), valueName(r.value)];
	if (r.hue !== null) words.push(chromaName(r.chroma));
	return words.join(', ');
}

/** "Hue 29° · Value 3.0 · Chroma 11.0" */
export const numbers = (r: Reading) =>
	[
		r.hue === null ? 'No hue' : `Hue ${Math.round(r.hue) % 360}°`,
		`Value ${r.value.toFixed(1)}`,
		`Chroma ${r.chroma.toFixed(1)}`
	].join(' · ');

/** The list as text, to paste or share. */
export const asText = (list: Kept[]) =>
	list.map((k) => `${k.hex.toUpperCase()}  ${describe(k)}  (${numbers(k)})`).join('\n');
