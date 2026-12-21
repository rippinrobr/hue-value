// The circle a photo is read through. Its size is its width as a percentage of the photo's longer
// side.
export const MIN_CIRCLE = 1;
export const MAX_CIRCLE = 20;

/** The circle's radius in the photo's pixels. */
export const circleRadius = (image: { width: number; height: number }, size: number) =>
	(Math.max(image.width, image.height) * size) / 200;

/** The size after a turn of the wheel: up is bigger, by the same proportion at any size. */
export function resized(
	size: number,
	{ deltaY, deltaMode }: Pick<WheelEvent, 'deltaY' | 'deltaMode'>
) {
	// Some browsers count in lines. A mouse's notch is one big jump, so it's held to a small step.
	const pixels = Math.max(-50, Math.min(50, deltaMode ? deltaY * 16 : deltaY));
	return Math.max(MIN_CIRCLE, Math.min(MAX_CIRCLE, size * Math.exp(-pixels * 0.005)));
}
