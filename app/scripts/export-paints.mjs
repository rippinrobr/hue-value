// Writes data/paints.json and data/pigments.json from today's paints.js, keeping the
// computed values exactly, plus the oil, acrylic, student, gouache and watercolor lines in data/src/. Run from app/ with: npm run data:paints
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const folder = existsSync(path.join(repo, 'legacy/paints.js')) ? 'legacy' : '.';
const source = await readFile(path.join(repo, folder, 'paints.js'), 'utf8');

// The pigment library and recipes are private to paints.js, so it hands them over as it runs.
const marker = 'window.PAINT_DATA={artisan:build(ARTISAN),cobra:build(COBRA)};';
if (source.split(marker).length !== 2) throw new Error('paints.js has changed shape');
// The partner picking is private too; it is handed over the same way.
const assignMarker = 'assign(window.PAINT_DATA.artisan);assign(window.PAINT_DATA.cobra);';
if (source.split(assignMarker).length !== 2) throw new Error('paints.js has changed shape');
const window = {};
const context = vm.createContext({ window });
vm.runInContext(
	source
		.replace(marker, `${marker}window.SOURCE={P,ARTISAN,COBRA,build};`)
		.replace(assignMarker, `${assignMarker}window.ASSIGN=assign;`),
	context
);

const { P, ARTISAN, COBRA, build } = window.SOURCE;

// The traditional oil, acrylic, student, gouache and watercolor lines, built and partnered the same way, after the legacy
// lines so their numbers stay exactly as they were.
const extraLines = {};
for (const [file, prefix] of [
	['oil-lines.js', 'OIL'],
	['acrylic-lines.js', 'ACRYLIC'],
	['student-lines.js', 'STUDENT'],
	['gouache-lines.js', 'GOUACHE'],
	['watercolor-lines.js', 'WATERCOLOR']
]) {
	vm.runInContext(await readFile(path.join(repo, 'data/src', file), 'utf8'), context);
	for (const [code, pigment] of Object.entries(window[`${prefix}_PIGMENTS`])) {
		if (P[code]) throw new Error(`Pigment ${code} from ${file} is already in the library`);
		P[code] = pigment;
	}
	for (const [line, rows] of Object.entries(window[`${prefix}_LINES`])) {
		if (extraLines[line]) throw new Error(`Line ${line} is defined twice`);
		const paints = build(rows);
		window.ASSIGN(paints);
		const ids = new Set(paints.map((t) => t.id));
		if (ids.size !== paints.length) throw new Error(`Duplicate paint id in ${line}`);
		extraLines[line] = withRecipes(paints, rows);
	}
}
function withRecipes(paints, rows) {
	return paints.map((paint, i) => {
		const [name, , , recipe] = rows[i];
		if (paint.name !== name) throw new Error(`Paint order changed at ${name}`);
		return { ...paint, recipe: recipe ?? null };
	});
}
const paints = {
	artisan: withRecipes(window.PAINT_DATA.artisan, ARTISAN),
	cobra: withRecipes(window.PAINT_DATA.cobra, COBRA),
	...extraLines
};
const json = (value) => `${JSON.stringify(value, null, '\t')}\n`;
await writeFile(path.join(repo, 'data/paints.json'), json(paints));
await writeFile(path.join(repo, 'data/pigments.json'), json(P));
console.log(
	`${Object.entries(paints)
		.map(([line, list]) => `${line} ${list.length}`)
		.join(', ')}, pigments ${Object.keys(P).length}`
);
