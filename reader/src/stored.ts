// Lists kept on the device.

/** The list under this key, less anything that doesn't look right. */
export function loadList<T>(key: string, isItem: (item: unknown) => item is T): T[] {
	try {
		const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
		return Array.isArray(list) ? list.filter(isItem) : [];
	} catch {
		return [];
	}
}

/** False when the device won't store it, as in some private windows. */
export function save(key: string, value: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
		return true;
	} catch {
		return false;
	}
}
