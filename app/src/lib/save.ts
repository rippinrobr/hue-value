import { SHEET_FONTS, sheetPages } from '#lib/engine/index.ts';
import { PAPER, buildPdf, localPaper, pdfImage } from '#lib/pdf.ts';

export const now = () => new Date();

// Saves an image, offering the share sheet on phones so it can go to Photos.
export async function saveCanvas(canvas: HTMLCanvasElement, name: string) {
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) return 'Could not create the image. Try again.';
	return saveFile(blob, name, 'Shared. Choose "Save Image" to keep it in Photos.');
}

/** Saves a painting sheet as a PDF, on pages of the paper size usual where the device is set
 * up, cut between blocks so nothing is split across pages. */
export async function saveSheetPdf(sheet: HTMLCanvasElement, name: string) {
	try {
		const paper = PAPER[localPaper()];
		const pages = sheetPages(sheet, Math.round((sheet.width * paper.height) / paper.width));
		const images = await Promise.all(pages.map(pdfImage));
		const bytes = buildPdf(images, paper);
		const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
		return saveFile(blob, name, 'Shared. Choose "Save to Files" or print it from there.');
	} catch {
		return 'Could not create the PDF. Try again, or save it as an image.';
	}
}

// Saves a file, offering the share sheet on phones.
async function saveFile(blob: Blob, name: string, shared: string) {
	const file = new File([blob], name, { type: blob.type });
	const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
	if (phone && navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ files: [file], title: name });
			return shared;
		} catch (error) {
			if (error instanceof Error && error.name === 'AbortError') return 'Cancelled.';
		}
	}
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 4000);
	return `Saved ${name}.`;
}

/** The fonts the painting sheet draws with: the app's own Kalam and Work Sans, which are already
 * bundled and cached for offline use. Loading them here makes sure they're ready, even when no
 * screen has used a face the sheet needs. */
export async function loadSheetFonts() {
	await Promise.all([
		import('@fontsource/kalam/latin-400.css'),
		import('@fontsource/kalam/latin-700.css'),
		import('@fontsource-variable/work-sans')
	]);
	await Promise.all(SHEET_FONTS.map((font) => document.fonts.load(font)));
}
