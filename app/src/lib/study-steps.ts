// Which steps a study has, which follows from its medium. Paint is chosen, squinted at and
// mixed; a value-only medium such as charcoal has no paints to choose or mix, so it's values
// alone. Plain functions, so the rules can be tested on their own.
import { MEDIA, type Medium } from '#lib/engine/index.ts';
import type { Step } from '#lib/nav.ts';

const PAINT: Step[] = ['palette', 'values', 'mix'];
const VALUE_ONLY: Step[] = ['values'];

/** The study's steps, in order, after the photo. */
export const studySteps = (medium: Medium): Step[] =>
	MEDIA[medium].group === 'value' ? VALUE_ONLY : PAINT;

/** Where a study starts once its photo opens. Remember my palette skips the palette. */
export function firstStep(medium: Medium, remember: boolean): Step {
	const steps = studySteps(medium);
	return remember && steps.includes('values') ? 'values' : steps[0];
}

/** The step after this one, or null at the last. */
export function stepAfter(medium: Medium, step: Step): Step | null {
	const steps = studySteps(medium);
	const i = steps.indexOf(step);
	return i >= 0 ? (steps[i + 1] ?? null) : null;
}

/** The step before this one, or null when the photo comes before it. */
export function stepBefore(medium: Medium, step: Step): Step | null {
	const steps = studySteps(medium);
	const i = steps.indexOf(step);
	return i > 0 ? steps[i - 1] : null;
}

/** The step to show for an address: one the study doesn't have, such as Mix for charcoal
 * reached through the browser's history, shows its first step instead. */
export function shownStep(medium: Medium, step: Step | undefined): Step | undefined {
	if (!step) return undefined;
	const steps = studySteps(medium);
	return steps.includes(step) ? step : steps[0];
}
