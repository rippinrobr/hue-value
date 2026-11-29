import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reads the theme straight from app.css, so a changed color is checked without editing this.
const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8');

/** The custom properties declared in the first block whose selector is `selector`. */
function block(selector: string): Record<string, string> {
	const start = css.indexOf(`${selector} {`);
	if (start < 0) throw new Error(`no ${selector} block in app.css`);
	const body = css.slice(start, css.indexOf('\n}', start));
	const vars: Record<string, string> = {};
	for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
	return vars;
}

const light = block(':root');
const dark = { ...light, ...block(":root[data-theme='dark']") };

/** A variable's color, following var() references down to a hex value. */
function color(theme: Record<string, string>, name: string): string {
	let value = theme[name];
	for (let i = 0; value?.startsWith('var('); i++) {
		if (i > 5) throw new Error(`${name} refers in a loop`);
		value = theme[value.slice(4, -1).split(',')[0].trim()];
	}
	if (!/^#[0-9a-f]{6}$/i.test(value ?? '')) throw new Error(`${name} is ${value}, not a hex color`);
	return value;
}

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
}

// Every pairing of text and the background it sits on. WCAG AA asks 4.5:1 for normal text.
const pairs: [text: string, on: string][] = [
	['--text', '--bg'],
	['--text', '--surface'],
	['--text-secondary', '--bg'],
	['--text-secondary', '--surface'],
	['--accent', '--bg'],
	['--accent', '--surface'],
	['--accent-hover', '--bg'],
	['--accent-hover', '--surface'],
	['--danger', '--bg'],
	['--danger', '--surface'],
	['--on-accent', '--accent'],
	['--on-primary', '--primary']
];

describe.each([
	['light', light],
	['dark', dark]
])('the %s theme', (_, theme) => {
	it.each(pairs)('%s on %s passes 4.5:1', (text, on) => {
		expect(contrast(color(theme, text), color(theme, on))).toBeGreaterThanOrEqual(4.5);
	});

	it('keeps danger and pencil apart', () => {
		expect(color(theme, '--danger')).not.toBe(color(theme, '--accent'));
	});
});
