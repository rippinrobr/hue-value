// A PDF of whole-page pictures, written here rather than with a library: each page is one
// lossless image, so the sheet's text stays as crisp as on screen.

/** A page's pixels as RGB, deflated (zlib) unless `deflated` is false. */
export interface PdfImage {
	width: number;
	height: number;
	data: Uint8Array;
	deflated: boolean;
}

/** Page sizes in points (1/72 inch). */
export const PAPER = {
	letter: { width: 612, height: 792 },
	a4: { width: 595, height: 842 }
} as const;
export type Paper = keyof typeof PAPER;

// Where letter paper is the norm; everywhere else uses A4.
const LETTER = ['US', 'CA', 'MX', 'PH', 'CL', 'CO', 'VE', 'CR', 'GT', 'PA', 'DO', 'PR', 'SV', 'NI'];

/** The paper size usual where the device is set up, from its language and region. */
export function localPaper(language = globalThis.navigator?.language ?? 'en-US'): Paper {
	try {
		const region = new Intl.Locale(language).maximize().region ?? '';
		return LETTER.includes(region) ? 'letter' : 'a4';
	} catch {
		return 'letter';
	}
}

/** Builds the file: every image fills one page of `paper` size. */
export function buildPdf(images: PdfImage[], paper: { width: number; height: number }) {
	const encoder = new TextEncoder();
	const parts: Uint8Array[] = [];
	const offsets: number[] = [];
	let length = 0;
	const add = (part: string | Uint8Array) => {
		const bytes = typeof part === 'string' ? encoder.encode(part) : part;
		parts.push(bytes);
		length += bytes.length;
	};
	const object = (n: number, body: string, stream?: Uint8Array) => {
		offsets[n] = length;
		add(`${n} 0 obj\n${body}\n`);
		if (stream) {
			add('stream\n');
			add(stream);
			add('\nendstream\n');
		}
		add('endobj\n');
	};

	// Objects: 1 catalog, 2 page tree, then for each page: page, contents, image.
	const pageNumber = (i: number) => 3 + i * 3;
	add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
	object(1, '<< /Type /Catalog /Pages 2 0 R >>');
	const kids = images.map((_, i) => `${pageNumber(i)} 0 R`).join(' ');
	object(2, `<< /Type /Pages /Kids [${kids}] /Count ${images.length} >>`);
	const { width: W, height: H } = paper;
	images.forEach((image, i) => {
		const n = pageNumber(i);
		object(
			n,
			`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] ` +
				`/Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`
		);
		const draw = encoder.encode(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`);
		object(n + 1, `<< /Length ${draw.length} >>`, draw);
		object(
			n + 2,
			`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
				`/ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
				`${image.deflated ? '/Filter /FlateDecode ' : ''}/Length ${image.data.length} >>`,
			image.data
		);
	});

	const count = pageNumber(images.length);
	const xref = length;
	add(`xref\n0 ${count}\n0000000000 65535 f \n`);
	for (let n = 1; n < count; n++) add(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
	add(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

	const out = new Uint8Array(length);
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
}

/** A canvas's pixels as an image for `buildPdf`, deflated where the browser can. */
export async function pdfImage(canvas: HTMLCanvasElement): Promise<PdfImage> {
	const { width, height } = canvas;
	const rgba = (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(
		0,
		0,
		width,
		height
	).data;
	const rgb = new Uint8Array(width * height * 3);
	for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
		rgb[j] = rgba[i];
		rgb[j + 1] = rgba[i + 1];
		rgb[j + 2] = rgba[i + 2];
	}
	if (typeof CompressionStream === 'undefined')
		return { width, height, data: rgb, deflated: false };
	const stream = new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'));
	const data = new Uint8Array(await new Response(stream).arrayBuffer());
	return { width, height, data, deflated: true };
}
