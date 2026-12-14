// Keeps a signed-in account's settings and this device's in step: brand, medium, Remember my
// palette, palette and paint. Appearance stays per device. Signed out, nothing here runs and
// the settings live on the device as always.
//
// The newer change wins: on signing in and each time the app opens, the account's settings are
// compared with the device's by when each last changed. A change made on the device is sent to
// the account a moment later; one made offline goes when the app next opens online.
import { untrack } from 'svelte';
import { account } from '#lib/account.svelte.ts';
import { palettes } from '#lib/palettes.svelte.ts';
import { savedStudies } from '#lib/saved-studies.svelte.ts';
import { isOffered } from '#lib/engine/index.ts';
import { studio, type SyncedPrefs } from '#lib/studio.svelte.ts';

/** Changes come in bursts (a brand switch also picks a paint), so they're sent together. */
const WAIT = 800;

let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;

/** Starts keeping the account and the device in step. Called once, when the app starts. */
export function startSync() {
	if (started) return;
	started = true;
	studio.onSyncedChange = () => {
		if (!account.signedIn) return;
		clearTimeout(timer);
		timer = setTimeout(push, WAIT);
	};
	// On signing in, and when the app opens already signed in.
	$effect.root(() => {
		$effect(() => {
			if (account.user?.id) {
				untrack(() => {
					void reconcile();
					// Fetches the palettes too, so they're on the device for painting offline.
					void palettes.load();
					// And sends studies saved here, and lists those saved on other devices.
					void savedStudies.sync();
				});
			}
		});
	});
	// Palette changes and studies saved offline go as soon as the connection is back.
	window.addEventListener('online', () => {
		if (!account.signedIn) return;
		void palettes.sync();
		void savedStudies.sync();
	});
}

/** Sends this device's settings to the account. */
export async function push() {
	const body = studio.syncedPrefs();
	const result = await account.authed((headers) =>
		account.api.PATCH('/v1/me/settings', { headers, body })
	);
	// The account's own time, so the two clocks never disagree about which is newer.
	if (result?.data) studio.savePrefs(result.data.updatedAt);
}

/** Compares the account's settings with the device's and keeps the newer. */
export async function reconcile() {
	const user = account.user;
	const result = await account.authed((headers) => account.api.GET('/v1/me/settings', { headers }));
	const remote = result?.data;
	if (!remote || !user) return;
	// An account that never saved settings reports the app's defaults, as of when it was made.
	// It takes the device's instead, so signing up never resets what's on the device.
	const neverSaved = Date.parse(remote.updatedAt) === Date.parse(user.createdAt);
	const remoteAt = neverSaved ? 0 : Date.parse(remote.updatedAt);
	const localAt = studio.changedAt ? Date.parse(studio.changedAt) : 0;
	if (localAt > remoteAt || (neverSaved && studio.changedAt)) {
		await push();
	} else if (remoteAt > localAt) {
		studio.applySynced(
			{
				line: remote.line as SyncedPrefs['line'],
				// An account may name a medium this version doesn't offer yet, chosen in a newer
				// one; this one then keeps the device's own.
				medium: isOffered(remote.medium) ? remote.medium : studio.defaultMedium,
				remember: remote.remember,
				palette: remote.palette,
				paint: remote.paint,
				hiddenLines: remote.hiddenLines as SyncedPrefs['hiddenLines']
			},
			remote.updatedAt
		);
	}
}
