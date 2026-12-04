// A small key-value store in IndexedDB, for what's too big or too important for localStorage.
// Where IndexedDB is missing or refused, as in some private windows, reads find nothing and
// writes do nothing, and the app works as before, online only.
const NAME = 'huevalue';
const STORE = 'kv';

let opening: Promise<IDBDatabase | null> | null = null;

function db() {
	opening ??= new Promise((resolve) => {
		try {
			const request = indexedDB.open(NAME, 1);
			request.onupgradeneeded = () => request.result.createObjectStore(STORE);
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => resolve(null);
			request.onblocked = () => resolve(null);
		} catch {
			resolve(null);
		}
	});
	return opening;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
	const base = await db();
	if (!base) return undefined;
	return new Promise<T | undefined>((resolve) => {
		try {
			const request = work(base.transaction(STORE, mode).objectStore(STORE));
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => resolve(undefined);
		} catch {
			resolve(undefined);
		}
	});
}

export const idbGet = <T>(key: string) => run<T>('readonly', (s) => s.get(key));

/** Stores a value; it must be plain data, so pass $state through $state.snapshot first. */
export const idbSet = (key: string, value: unknown) =>
	run('readwrite', (s) => s.put(value, key)).then(() => undefined);

export const idbDelete = (key: string) =>
	run('readwrite', (s) => s.delete(key)).then(() => undefined);
