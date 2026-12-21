// Turns RIT's Munsell renotation table (data/munsell-real.dat) into data/munsell.json: for each
// value 1 to 9 and each of the 40 hues, the chips' chroma and their x, y under Illuminant C.
// Run with `node packages/color/scripts/munsell.mjs` after replacing the table.
import { readFileSync, writeFileSync } from 'node:fs';

const FAMILIES = ['R', 'YR', 'Y', 'GY', 'G', 'BG', 'B', 'PB', 'P', 'RP'];
const root = new URL('../../../data/', import.meta.url);
const rows = readFileSync(new URL('munsell-real.dat', root), 'utf8').trim().split('\n').slice(1);

/** planes[V - 1][hue] lists [C, x, y], chroma rising. Hue k is 2.5 (k + 1) on the 0 to 100 scale:
 * 2.5R is 0, 10RP is 39. */
const planes = Array.from({ length: 9 }, () => Array.from({ length: 40 }, () => []));
for (const row of rows) {
	const [h, V, C, x, y] = row.trim().split(/\s+/);
	const [, step, family] = /^([\d.]+)([A-Z]+)$/.exec(h);
	const k = FAMILIES.indexOf(family) * 4 + Number(step) / 2.5 - 1;
	planes[Number(V) - 1][k].push([Number(C), Number(x), Number(y)]);
}
for (const plane of planes) for (const hue of plane) hue.sort((a, b) => a[0] - b[0]);
writeFileSync(new URL('munsell.json', root), JSON.stringify(planes) + '\n');
console.log(`${rows.length} chips`);
