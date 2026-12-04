import { deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { PAPER, buildPdf, localPaper } from './pdf';

const image = (width: number, height: number, shade: number) => ({
	width,
	height,
	data: new Uint8Array(deflateSync(Buffer.alloc(width * height * 3, shade))),
	deflated: true
});

describe('buildPdf', () => {
	const bytes = buildPdf([image(4, 6, 200), image(4, 6, 40)], PAPER.letter);
	const text = Buffer.from(bytes).toString('latin1');

	it('is a PDF with one page per image, at the paper size', () => {
		expect(text.startsWith('%PDF-1.4')).toBe(true);
		expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
		expect(text).toContain('/Count 2');
		expect(text.match(/\/Type \/Page /g)).toHaveLength(2);
		expect(text).toContain('/MediaBox [0 0 612 792]');
	});

	it('points the cross-reference table at every object', () => {
		const start = Number(text.match(/startxref\n(\d+)/)?.[1]);
		expect(text.slice(start, start + 4)).toBe('xref');
		const rows = text.slice(start).split('\n').slice(3, 11);
		rows.forEach((row, i) => {
			const offset = Number(row.slice(0, 10));
			expect(text.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
		});
	});

	it('keeps each image whole, with its stated length', () => {
		const images = [...text.matchAll(/\/Subtype \/Image [^>]*\/Length (\d+) >>\nstream\n/g)].map(
			(m) => ({
				length: Number(m[1]),
				at: (m.index ?? 0) + m[0].length
			})
		);
		expect(images).toHaveLength(2);
		const pixels = inflateSync(bytes.slice(images[1].at, images[1].at + images[1].length));
		expect(pixels.length).toBe(4 * 6 * 3);
		expect(pixels.every((v) => v === 40)).toBe(true);
	});
});

it('picks letter paper in North America and A4 elsewhere', () => {
	expect(localPaper('en-US')).toBe('letter');
	expect(localPaper('fr-CA')).toBe('letter');
	expect(localPaper('en-GB')).toBe('a4');
	expect(localPaper('de')).toBe('a4');
});
