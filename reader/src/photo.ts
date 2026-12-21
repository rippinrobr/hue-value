// Opens a photo on the device as pixels to read. Nothing is sent anywhere.

/** Plenty for averaging an area, and small enough for a phone's memory. */
const MAX_SIDE = 1600;

/** Draws an image into pixels, no longer than MAX_SIDE. */
export function pixelsOf(source: CanvasImageSource, width: number, height: number): ImageData {
	const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
	// A see-through image is read as if on white.
	g.fillStyle = '#fff';
	g.fillRect(0, 0, canvas.width, canvas.height);
	g.drawImage(source, 0, 0, canvas.width, canvas.height);
	return g.getImageData(0, 0, canvas.width, canvas.height);
}

/** Throws when the browser can't read the file as an image. */
export async function openPhoto(file: Blob): Promise<ImageData> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		return pixelsOf(image, image.naturalWidth, image.naturalHeight);
	} finally {
		URL.revokeObjectURL(url);
	}
}
