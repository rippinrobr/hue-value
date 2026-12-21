// Draws every painting sheet and compares it with its approved reference in sheets/. The
// references are kept at a quarter of the size, which keeps the repo small and still shows any
// moved line, changed color or different recipe; full-size drawings are written for review.
// Run from app/ with: npm run golden:sheet
//
// After a deliberate change to the sheet's look, look over the new drawings, then approve them:
//   npm run golden:sheet -- --update
// A sheet that doesn't match is written to sheets-actual/ beside its reference, to compare.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { build } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '../..');
const references = path.join(here, 'sheets');
const actuals = path.join(here, 'sheets-actual');
const update = process.argv.includes('--update');

// The date printed on every sheet, so the drawings don't change from day to day.
const DATE = '2026-11-05T12:00:00';

// Text is drawn with antialiasing, which can shift a little between machines. A pixel counts as
// different when a channel moves by more than SHADE; a sheet matches when at most SHARE of its
// pixels do. Any real change to the layout, a color or a recipe moves far more than that.
const SHADE = 32;
const SHARE = 0.002;
const SCALE = 4;

const bundled = await build({
	configFile: false,
	logLevel: 'error',
	root: appRoot,
	build: {
		write: false,
		minify: false,
		lib: {
			entry: path.join(appRoot, 'src/lib/engine/index.ts'),
			name: 'Engine',
			formats: ['iife'],
			fileName: () => 'engine.js'
		}
	}
});
const engine = bundled.output?.[0].code ?? bundled[0].output[0].code;

// The sheet's font, the same file the app bundles.
const font = async (file) =>
	(await readFile(path.join(appRoot, 'node_modules', file))).toString('base64');
const fonts = `
@font-face{font-family:'Inter Variable';font-weight:100 900;src:url(data:font/woff2;base64,${await font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')}) format('woff2-variations')}
`;

const brighten = { x: 0.4, y: 0.5, r: 0.2 };
const CASES = [
	{ name: 'mono-default', settings: { palette: 'mono' } },
	{ name: 'mono-complement', settings: { palette: 'mono', darks: 'comp' } },
	{ name: 'mono-tones-9-even', settings: { palette: 'mono', n: 9, mode: 'even' } },
	{ name: 'mono-cobra-acrylic', settings: { palette: 'mono', brand: 'cobra', med: 'acrylic' } },
	{ name: 'mono-map-colors', settings: { palette: 'mono', show: 'map' } },
	{ name: 'mono-brighten', settings: { palette: 'mono' }, brighten },
	{ name: 'zorn', settings: { palette: 'zorn' } },
	{ name: 'primary-cobra-map', settings: { palette: 'primary', brand: 'cobra', show: 'map' } },
	{ name: 'warmcool-brighten', settings: { palette: 'warmcool' }, brighten },
	// One sheet for each medium, on its first line. A one-color study starts on that line's
	// ultramarine.
	{ name: 'oil-zorn', settings: { med: 'oil', brand: 'gamblin', palette: 'zorn' } },
	{ name: 'acrylic-mono', settings: { med: 'acrylic', brand: 'wn-acrylic', palette: 'mono' } },
	{
		name: 'gouache-primary',
		settings: { med: 'gouache', brand: 'wn-gouache', palette: 'primary' }
	},
	{
		name: 'watercolor-mono',
		settings: { med: 'watercolor', brand: 'wn-watercolor', palette: 'mono' }
	},
	{
		name: 'watercolor-zorn',
		settings: { med: 'watercolor', brand: 'wn-watercolor', palette: 'zorn' }
	},
	{ name: 'charcoal', settings: { med: 'charcoal' } },
	{ name: 'graphite', settings: { med: 'graphite', n: 7 } }
];

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
await page.setContent('<!doctype html><html><head></head><body></body></html>');
await page.addStyleTag({ content: fonts });
await page.addScriptTag({ content: engine });

await rm(actuals, { recursive: true, force: true });
if (update) await mkdir(references, { recursive: true });

let failed = 0;
// Every case on the example; a few on the other photos. The recipes on each sheet are checked
// word for word by the golden recipe tests, so these are about how the sheet looks.
const PHOTOS = {
	'app-sample': CASES,
	'still-life': CASES.filter((c) => ['mono-default', 'zorn', 'primary-cobra-map'].includes(c.name)),
	'color-field': CASES.filter((c) => ['mono-default', 'zorn', 'primary-cobra-map'].includes(c.name))
};

for (const [name, cases] of Object.entries(PHOTOS)) {
	const png = (await readFile(path.join(here, 'images', `${name}.png`))).toString('base64');
	const sheets = await page.evaluate(
		async ({ png, CASES, DATE, SCALE }) => {
			const image = new Image();
			image.src = `data:image/png;base64,${png}`;
			await image.decode();
			const { width, height } = image;
			const flat = document.createElement('canvas');
			flat.width = width;
			flat.height = height;
			const fg = flat.getContext('2d');
			fg.drawImage(image, 0, 0);
			const pixels = fg.getImageData(0, 0, width, height).data;
			const out = [];
			for (const c of CASES) {
				const settings = { ...window.Engine.DEFAULT_SETTINGS, label: 'case', ...c.settings };
				if (c.settings.brand && !c.settings.pig) {
					settings.pig = window.Engine.startingPaint(settings.brand);
				}
				const channels = window.Engine.imageChannels(pixels, width, height);
				if (c.brighten) {
					const b = c.brighten;
					for (let y = 0; y < height; y++)
						for (let x = 0; x < width; x++)
							if (Math.hypot(x - b.x * width, y - b.y * height) < b.r * width)
								channels.mask[y * width + x] = 1;
				}
				const study = window.Engine.analyze(channels, settings);
				const sheet = await window.Engine.drawSheet({
					source: image,
					sourceWidth: width,
					sourceHeight: height,
					channels,
					study,
					settings,
					date: new Date(DATE)
				});
				const small = document.createElement('canvas');
				small.width = Math.ceil(sheet.width / SCALE);
				small.height = Math.ceil(sheet.height / SCALE);
				const sg = small.getContext('2d');
				sg.imageSmoothingQuality = 'high';
				sg.drawImage(sheet, 0, 0, small.width, small.height);
				const png = (c) => c.toDataURL('image/png').split(',')[1];
				out.push({ name: c.name, full: png(sheet), small: png(small) });
			}
			return out;
		},
		{ png, CASES: cases, DATE, SCALE }
	);

	for (const sheet of sheets) {
		const file = `${name}-${sheet.name}.png`;
		const drawn = Buffer.from(sheet.small, 'base64');
		const full = Buffer.from(sheet.full, 'base64');
		if (update) {
			await writeFile(path.join(references, file), drawn);
			console.log(`wrote ${file}`);
			continue;
		}
		const reference = path.join(references, file);
		if (!existsSync(reference)) {
			failed++;
			console.log(`NONE  ${file}: no approved reference yet (npm run golden:sheet -- --update)`);
			await mkdir(actuals, { recursive: true });
			await writeFile(path.join(actuals, file), full);
			continue;
		}
		const a = PNG.sync.read(await readFile(reference));
		const b = PNG.sync.read(drawn);
		let different = 0;
		if (a.width === b.width && a.height === b.height) {
			for (let i = 0; i < a.data.length; i += 4) {
				if (
					Math.abs(a.data[i] - b.data[i]) > SHADE ||
					Math.abs(a.data[i + 1] - b.data[i + 1]) > SHADE ||
					Math.abs(a.data[i + 2] - b.data[i + 2]) > SHADE
				)
					different++;
			}
		}
		const sameSize = a.width === b.width && a.height === b.height;
		const share = different / (b.width * b.height);
		const same = sameSize && share <= SHARE;
		console.log(
			`${same ? 'same' : 'DIFF'}  ${file} ${b.width}×${b.height}` +
				(sameSize
					? ` (${different} pixels differ, ${(share * 100).toFixed(3)}%)`
					: ` (the reference is ${a.width}×${a.height})`)
		);
		if (!same) {
			failed++;
			await mkdir(actuals, { recursive: true });
			await writeFile(path.join(actuals, file), full);
		}
	}
}
await browser.close();
if (problems.length) console.error(problems);
if (failed || problems.length) {
	if (!update) console.log(`\nSheets that don't match are in ${path.relative(appRoot, actuals)}/.`);
	process.exit(1);
}
console.log(update ? 'References updated.' : 'Every sheet matches its approved reference.');
