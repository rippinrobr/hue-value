/** Light or dark. "system" follows the device, and changes with it. */
export type Appearance = 'light' | 'dark' | 'system';

export const APPEARANCES: Appearance[] = ['system', 'light', 'dark'];

const DARK = '(prefers-color-scheme: dark)';

let following: MediaQueryList | null = null;

/** The page color in each theme, which the browser bar and status bar take on. */
export const THEME_COLOR = { light: '#efe9dc', dark: '#1c1a17' } as const;

function set(dark: boolean) {
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
	// Both theme-color tags, so the bar matches the app even when Appearance overrides the device.
	for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
		meta.setAttribute('content', THEME_COLOR[dark ? 'dark' : 'light']);
	}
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
