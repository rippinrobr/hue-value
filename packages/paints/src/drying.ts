// How paint shifts as it dries.
import type { Medium } from './types';

const none = () => 0;

/** Watercolor dries lighter, so a wash is mixed up to 3 L* darker. Nothing near the paper, so the
 * lightest tone stays bare paper. A starting guess, to be tuned. */
const watercolorShift = (L: number) => -Math.min(3, Math.max(0, (92 - L) / 3)) || 0;

/** Gouache dries lighter in the darks and darker in the lights, most at the ends. A starting
 * guess, up to 3 L*, to be tuned. */
const gouacheShift = (L: number) => Math.max(-3, Math.min(3, ((L - 50) / 50) * 3));

/** Added to a target's lightness (L*, 0 to 100) to get the wet mix. Positive: mix it lighter. */
export const WET_SHIFT: Record<Medium, (L: number) => number> = {
	oil: none,
	'water-mixable-oil': none,
	acrylic: () => 3,
	gouache: gouacheShift,
	watercolor: watercolorShift,
	charcoal: none,
	graphite: none
};
