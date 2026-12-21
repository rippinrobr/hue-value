// Opens a photo on the device. Nothing is sent anywhere.
import { pixelsOf } from '@huevalue/gauges';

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
