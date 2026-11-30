// How a tube is shown in lists: its dab color and its pigment codes.
import { hex, mix, paintById, type BrandId, type Paint } from '#lib/engine/index.ts';

/** The tube's color straight from the tube. */
export const tubeColor = (paint: Paint) => hex(mix(1, paint));

/** "PY184 + PY154": a tube's pigment codes. */
export const pigments = (code: string) => code.split(/,\s*/).join(' + ');

/** The catalog's paint for a tube, if the line has it. */
export const tube = (line: string, id: string) => paintById(line as BrandId, id);
