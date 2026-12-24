// The painting sheet: one tall image with the photo, map, tones, mixes, settings and tips.
// This module draws on a canvas, so it only runs in the browser.
import { adjustedLightness, hasBrightenedArea } from './analysis';
import { BRANDS, requirePaint } from '@huevalue/paints';
import { darkPartner, studyPalette, studyTubes } from './palette';
import { LIN, LfromY, YfromL, grayHex, hex, labOf, toSRGB } from '@huevalue/color';
import { isToneStudy, studyMedium } from './media';
import { drawingMedium } from './drawing';
import {
	gamutNote,
	lineAndMedium,
	mixWords,
	paintList,
	studyTitle,
	withLightener,
	workingTips,
	zoneRecipe
} from './text';
import type { PhotoMask, Study, StudySettings } from './types';

export interface SheetInput {
	source: CanvasImageSource;
	sourceWidth: number;
	sourceHeight: number;
	channels: PhotoMask;
	study: Study;
	settings: StudySettings;
	date: Date;
}

/** Full-size value or color map, up to 2400px on the long side. */
export function renderFullMap(input: Omit<SheetInput, 'date'>) {
	const { source, sourceWidth, sourceHeight, channels, study, settings } = input;
	const { width: W, height: H, mask } = channels;
	const { zones } = study;
	const scale = Math.min(1, 2400 / Math.max(sourceWidth, sourceHeight));
	const w = Math.max(1, Math.round(sourceWidth * scale));
	const h = Math.max(1, Math.round(sourceHeight * scale));
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const g = canvas.getContext('2d') as CanvasRenderingContext2D;
	g.drawImage(source, 0, 0, w, h);
	const image = g.getImageData(0, 0, w, h);
	const d = image.data;
	const colors = zones.map((z) => {
		if (settings.show === 'values') {
			const v = toSRGB(YfromL(z.L));
			return [v, v, v];
		}
		return z.mix.map(toSRGB);
	});
	const kx = W / w;
	const ky = H / h;
	const mono = isToneStudy(settings);
	for (let y = 0, i = 0; y < h; y++) {
		const row = Math.min(H - 1, Math.floor(y * ky)) * W;
		for (let x = 0; x < w; x++, i += 4) {
			const m = mask[row + Math.min(W - 1, Math.floor(x * kx))];
			const lin = [LIN[d[i]], LIN[d[i + 1]], LIN[d[i + 2]]];
			let best = 0;
			let bd = 1e18;
			if (mono) {
				const a = adjustedLightness(
					LfromY(0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]),
					m,
					settings
				);
				for (let j = 0; j < zones.length; j++) {
					const e = Math.abs(a - zones[j].L);
					if (e < bd) {
						bd = e;
						best = j;
					}
				}
			} else {
				const lab = labOf(lin);
				const Lp = adjustedLightness(lab[0], m, settings);
				for (let j = 0; j < zones.length; j++) {
					const z = zones[j];
					const e =
						(Lp - z.L) ** 2 + (lab[1] - (z.a as number)) ** 2 + (lab[2] - (z.b as number)) ** 2;
					if (e < bd) {
						bd = e;
						best = j;
					}
				}
			}
			const c = colors[best];
			d[i] = c[0];
			d[i + 1] = c[1];
			d[i + 2] = c[2];
			d[i + 3] = 255;
		}
	}
	g.putImageData(image, 0, 0);
	return canvas;
}

// Always a white page, whatever the app's appearance: the sheet is saved, printed and shared.
const COLORS = {
	bg: '#ffffff',
	fg: '#111111',
	muted: '#6b6b6b',
	line: '#e4e4e4', // rules and outlines
	warn: '#b3261e'
};
/** Inter, the app's own face, for everything on the sheet. */
const FONT = "'Inter Variable',Inter,system-ui,-apple-system,sans-serif";
/** Every weight the sheet draws with, so drawing waits until each one has loaded. */
export const SHEET_FONTS = [
	'400 20px "Inter Variable"',
	'500 23px "Inter Variable"',
	'600 28px "Inter Variable"'
];
/** The sheet's width, and its margin, in pixels. */
const SW = 1240;
const PAD = 60;

/** Where a painting sheet may be cut into pages: between blocks, never through one. Kept for
 * each sheet drawn, by its canvas. */
export const SHEET_BREAKS = new WeakMap<HTMLCanvasElement, number[]>();

/** The sheet's page: plain white. */
function paper(g: CanvasRenderingContext2D, width: number, height: number) {
	g.fillStyle = COLORS.bg;
	g.fillRect(0, 0, width, height);
}

/** A round swatch, its top half one color and its bottom half another. */
function splitDot(
	g: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	r: number,
	top: string,
	bottom: string
) {
	g.fillStyle = top;
	g.beginPath();
	g.arc(cx, cy, r, Math.PI, 0);
	g.fill();
	g.fillStyle = bottom;
	g.beginPath();
	g.arc(cx, cy, r, 0, Math.PI);
	g.fill();
	g.strokeStyle = COLORS.line;
	g.lineWidth = 1.5;
	g.beginPath();
	g.arc(cx, cy, r, 0, Math.PI * 2);
	g.stroke();
}

export async function drawSheet(input: SheetInput) {
	const { source, sourceWidth, sourceHeight, channels, study, settings, date } = input;
	try {
		// Loading each face asks for it even if no screen has used it yet; ready then waits for
		// anything still on its way.
		await Promise.all(SHEET_FONTS.map((f) => document.fonts.load(f)));
		await document.fonts.ready;
	} catch {
		// Falls back to system fonts.
	}
	const { zones } = study;
	const mono = isToneStudy(settings);
	// Charcoal and graphite are drawn: tools in place of paints and recipes.
	const drawn = drawingMedium(settings);
	const pal = BRANDS[settings.brand];
	const p = requirePaint(settings.brand, settings.pig);
	const partner = mono ? darkPartner(settings) : null;
	const tubes = mono ? [] : studyTubes(settings);
	const unit = mono ? 'Tone' : 'Color';
	const C = COLORS;
	const CW = SW - 2 * PAD;
	const canvas = document.createElement('canvas');
	canvas.width = SW;
	canvas.height = 9000;
	const g = canvas.getContext('2d') as CanvasRenderingContext2D;
	paper(g, SW, canvas.height);
	g.textBaseline = 'top';
	const breaks: number[] = [];
	// Breaks sit in the gaps between blocks.
	const canBreak = (at: number) => breaks.push(at);
	const font = (weight: number, size: number) => {
		g.font = `${weight} ${size}px ${FONT}`;
	};
	const wrap = (text: string, x: number, top: number, maxW: number, lh: number, color?: string) => {
		let y = top;
		g.fillStyle = color || C.fg;
		let line = '';
		for (const w of String(text).split(/\s+/)) {
			const t = line ? `${line} ${w}` : w;
			if (g.measureText(t).width > maxW && line) {
				g.fillText(line, x, y);
				y += lh;
				line = w;
			} else line = t;
		}
		if (line) {
			g.fillText(line, x, y);
			y += lh;
		}
		return y;
	};
	// A section heading under a thin rule.
	const section = (title: string, top: number) => {
		canBreak(top);
		let y = top;
		g.fillStyle = C.line;
		g.fillRect(PAD, y, CW, 2);
		y += 24;
		font(600, 28);
		g.fillStyle = C.fg;
		g.fillText(title, PAD, y);
		return y + 52;
	};

	let y = PAD;
	// header
	font(600, 52);
	y = wrap(studyTitle(settings), PAD, y, CW, 64);
	const when = date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
	font(400, 22);
	y = wrap(`${when} · ${settings.label} · ${lineAndMedium(settings)}`, PAD, y + 8, CW, 30, C.muted);
	y += 28;

	// photo and value map
	const gap = 28;
	const bw = (CW - gap) / 2;
	const map = renderFullMap(input);
	const s = Math.min(bw / sourceWidth, 640 / sourceHeight);
	const dw = sourceWidth * s;
	const dh = sourceHeight * s;
	const ox = (bw - dw) / 2;
	g.drawImage(source, PAD + ox, y, dw, dh);
	g.drawImage(map, PAD + bw + gap + ox, y, dw, dh);
	y += dh + 12;
	font(400, 21);
	g.fillStyle = C.muted;
	g.fillText('Reference photo', PAD + ox, y);
	g.fillText(
		mono ? `Value map · ${zones.length} tones` : `Color map · ${zones.length} colors`,
		PAD + bw + gap + ox,
		y
	);
	y += 48;

	// tone scale
	y = section(`${unit} scale · darkest to lightest`, y);
	const n = zones.length;
	const tw = CW / n;
	const th = 130;
	// One strip with rounded ends, a band for each tone.
	g.save();
	g.beginPath();
	g.roundRect(PAD, y, CW, th, 16);
	g.clip();
	zones.forEach((z, i) => {
		g.fillStyle = hex(z.mix);
		g.fillRect(PAD + i * tw, y, tw + 1, th);
	});
	g.restore();
	g.strokeStyle = C.line;
	g.lineWidth = 1.5;
	g.beginPath();
	g.roundRect(PAD, y, CW, th, 16);
	g.stroke();
	zones.forEach((z, i) => {
		const x = PAD + i * tw;
		g.fillStyle = z.L > 55 ? '#111111' : '#f2f2f2';
		font(600, 30);
		g.fillText(String(i + 1), x + 14, y + 12);
		font(400, 18);
		g.fillText(
			`${n > 7 ? '' : 'value '}${(z.L / 10).toFixed(1)}`,
			x + (n > 7 ? 10 : 14),
			y + th - 30
		);
	});
	y += th + 18;
	font(400, 20);
	const caption = drawn
		? `Drawn in ${studyMedium(settings).noun}, with the paper as the lightest value.`
		: !mono
			? `Mixed from ${withLightener(
					tubes.map((t) => t.name),
					settings
				)}.`
			: settings.darks === 'comp'
				? `Darks deepened with the complement${partner ? `, ${partner.name}` : ''}.`
				: `Darks kept in the same color family${partner ? `, deepened with ${partner.name}` : ''}.`;
	y = wrap(caption, PAD, y, CW, 28, C.muted);
	y += 30;

	// paints
	y = section(drawn ? 'What to set out' : 'Paints', y);
	for (const item of paintList(zones, settings)) {
		g.beginPath();
		g.arc(PAD + 20, y + 18, 18, 0, Math.PI * 2);
		if (item.chip !== 'transparent') {
			g.fillStyle = item.chip;
			g.fill();
		}
		g.strokeStyle = C.line;
		g.lineWidth = 2;
		g.stroke();
		font(600, 24);
		let yy = wrap(item.name, PAD + 56, y, CW - 56, 32);
		font(400, 20);
		yy = wrap(item.desc, PAD + 56, yy + 2, CW - 56, 28, C.muted);
		y = Math.max(yy, y + 40) + 16;
		canBreak(y - 8);
	}
	y += 14;

	// mixes
	y = section(drawn ? 'What to draw each tone with' : 'Mixing recipes · parts by volume', y);
	font(400, 20);
	y = wrap(
		drawn
			? 'Swatch top: target value in gray · bottom: as dark as it can be drawn'
			: mono
				? 'Swatch top: target value in gray · bottom: predicted mix'
				: 'Swatch top: photo color · bottom: predicted mix',
		PAD,
		y,
		CW,
		28,
		C.muted
	);
	y += 18;
	zones.forEach((z, i) => {
		const r = zoneRecipe(z, settings);
		const sw = 104;
		const x = PAD + sw + 24;
		const w = CW - sw - 24;
		const top = y;
		const label = i === 0 ? ' · darkest' : i === n - 1 ? ' · lightest' : '';
		font(400, 21);
		let yy = wrap(
			`${unit} ${i + 1} · value ${(z.L / 10).toFixed(1)}${label} · ${Math.round(z.area * 100)}% of picture`,
			x,
			y,
			w,
			26,
			C.muted
		);
		const words = mixWords(z, settings);
		if (words) yy = wrap(words, x, yy, w, 26, C.muted);
		font(600, 28);
		yy = wrap(r.main, x, yy + 4, w, 36);
		font(400, 20);
		yy = wrap(r.sub, x, yy + 2, w, 28, C.muted);
		const warn = mono
			? z.short
				? (drawn?.shortNote ?? 'As dark as these paints go. The real tone is a little darker.')
				: ''
			: gamutNote(z);
		if (warn) {
			font(500, 19);
			yy = wrap(warn, x, yy + 2, w, 26, C.warn);
		}
		const h = Math.max(sw, yy - top);
		splitDot(
			g,
			PAD + sw / 2,
			top + sw / 2,
			sw / 2,
			mono ? grayHex(z.L) : hex(z.target as number[]),
			hex(z.mix)
		);
		y = top + h + 18;
		g.fillStyle = C.line;
		g.fillRect(PAD, y, CW, 1);
		y += 18;
		canBreak(y - 9);
	});
	y += 32;

	// settings
	y = section('Settings', y);
	const brightened = hasBrightenedArea(channels, settings);
	const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
	const paintType = studyMedium(settings).label;
	const lifted = brightened ? `Yes, lifted ${settings.lift}` : 'None';
	const mapShows = settings.show === 'values' ? 'Values in gray' : 'Paint colors';
	const toneRows = [
		['Number of tones', String(n)],
		['Tones chosen', settings.mode === 'even' ? 'Even steps' : 'Fit the photo'],
		['Contrast', cap(settings.contrast)],
		['Key', cap(settings.key)],
		['Brightened area', lifted]
	];
	const rows = drawn
		? [['Medium', paintType], ...toneRows]
		: !mono
			? [
					['Brand', pal.brand],
					['Paint', paintType],
					['Palette', studyPalette(settings).name],
					[
						'Paints',
						withLightener(
							tubes.map((t) => t.name),
							settings
						)
					],
					['Number of colors', String(n)],
					['Contrast', cap(settings.contrast)],
					['Key', cap(settings.key)],
					['Brightened area', lifted],
					['Map shows', mapShows]
				]
			: [
					['Brand', pal.brand],
					['Paint', paintType],
					['Palette', settings.saved ? `Monochromatic · ${settings.saved.name}` : 'Monochromatic'],
					['Color', `${p.name} (${p.code})`],
					[
						'Dark tones',
						`${settings.darks === 'comp' ? 'Complement' : 'Same family'}${partner ? ` · ${partner.name}` : ''}`
					],
					...toneRows,
					['Map shows', mapShows]
				];
	const colW = (CW - 40) / 2;
	for (let i = 0; i < rows.length; i += 2) {
		let h = 0;
		for (let k = 0; k < 2 && i + k < rows.length; k++) {
			const [key, val] = rows[i + k];
			const x = PAD + k * (colW + 40);
			font(400, 20);
			g.fillStyle = C.muted;
			g.fillText(key, x, y);
			font(500, 23);
			const yy = wrap(val, x, y + 26, colW, 30);
			h = Math.max(h, yy - y);
		}
		y += h + 18;
		canBreak(y - 9);
	}
	y += 24;

	// tips
	y = section('Working tips', y);
	workingTips(
		settings,
		channels.mask.some((v) => v > 0)
	).forEach((tip, i) => {
		font(600, 21);
		g.fillStyle = C.muted;
		g.fillText(`${i + 1}.`, PAD, y);
		font(400, 21);
		y = wrap(tip, PAD + 40, y, CW - 40, 30) + 12;
		canBreak(y - 6);
	});
	y += 24;
	canBreak(y - 12);
	g.fillStyle = C.line;
	g.fillRect(PAD, y, CW, 2);
	y += 22;
	font(400, 18);
	y = wrap(
		drawn
			? 'Tools and pressures are a starting point. Papers and brands vary, so test a patch of each tone next to your reference. Made with Hue & Value.'
			: 'Ratios are estimates from a paint-mixing model. Brands vary, so mix the first tone, test it on a card next to your reference, and adjust. Made with Hue & Value.',
		PAD,
		y,
		CW,
		26,
		C.muted
	);

	const out = document.createElement('canvas');
	out.width = SW;
	out.height = Math.ceil(y + PAD);
	(out.getContext('2d') as CanvasRenderingContext2D).drawImage(canvas, 0, 0);
	SHEET_BREAKS.set(out, breaks);
	return out;
}

/** The sheet's pages for printing, each `pageHeight` sheet pixels tall. Pages are cut only
 * where `SHEET_BREAKS` allows, unless a single block is taller than a page; every page after
 * the first starts below a top margin. */
export function sheetPages(sheet: HTMLCanvasElement, pageHeight: number) {
	const breaks = SHEET_BREAKS.get(sheet) ?? [];
	const pages: HTMLCanvasElement[] = [];
	let start = 0;
	while (start < sheet.height) {
		const top = start === 0 ? 0 : PAD;
		let end = sheet.height;
		if (end - start > pageHeight - top) {
			const last = start + pageHeight - top - PAD / 2;
			end = Math.max(...breaks.filter((b) => b > start + PAD && b <= last), 0) || last;
		}
		const page = document.createElement('canvas');
		page.width = sheet.width;
		page.height = pageHeight;
		const g = page.getContext('2d') as CanvasRenderingContext2D;
		paper(g, page.width, page.height);
		g.drawImage(sheet, 0, start, sheet.width, end - start, 0, top, sheet.width, end - start);
		pages.push(page);
		start = end;
	}
	return pages;
}
