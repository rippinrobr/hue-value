/** Light or dark. "system" follows the device, and changes with it. */
export type Appearance = 'light' | 'dark' | 'system';

export const APPEARANCES: Appearance[] = ['system', 'light', 'dark'];

const DARK = '(prefers-color-scheme: dark)';

let following: MediaQueryList | null = null;

function set(dark: boolean) {
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

function onDeviceChange(event: MediaQueryListEvent) {
	set(event.matches);
}

/** Shows the app in `appearance`. A script in app.html does the same before the first paint,
 * from the saved preferences, so this only has to keep it in step afterwards. */
export function applyAppearance(appearance: Appearance) {
	if (typeof document === 'undefined') return;
	following?.removeEventListener('change', onDeviceChange);
	following = null;
	if (appearance === 'system') {
		following = matchMedia(DARK);
		following.addEventListener('change', onDeviceChange);
		set(following.matches);
	} else {
		set(appearance === 'dark');
	}
}

export function isAppearance(value: unknown): value is Appearance {
	return APPEARANCES.includes(value as Appearance);
}
