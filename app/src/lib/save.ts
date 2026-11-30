import { SHEET_FONTS } from '#lib/engine/index.ts';

export const now = () => new Date();

// Saves an image, offering the share sheet on phones so it can go to Photos.
export async function saveCanvas(canvas: HTMLCanvasElement, name: string) {
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) return 'Could not create the image. Try again.';
	const file = new File([blob], name, { type: 'image/png' });
	const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
	if (phone && navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ files: [file], title: name });
			return 'Shared. Choose "Save Image" to keep it in Photos.';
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
