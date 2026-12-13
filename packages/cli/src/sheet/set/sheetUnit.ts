/**
 * FIX-12: the length unit a sheet of the layers states for itself. A metric plan's types and
 * details sheets write each layer's thickness and each detail's figures in millimetres, as a build-up
 * is drawn, and say so once in a line of their own. `grid ci` holds such a sheet to that unit
 * (`sheet/unit-mixed`). The line is Grid's: it carries a part name no words file can give a text, so a
 * sheet cannot state a unit by a line the person wrote.
 *
 * Kept apart from the sheets' drawing code so the check reads it without loading the drawing.
 */
import type { Display } from '@ongrid/floorplan/types/units'

/** The `data-part` of the line a types or details sheet states its length unit with. */
export const SHEET_UNIT_PART = 'sheet-unit'

/** The families whose sheets state a unit: the types sheet and the details sheet. */
export const SHEET_UNIT_FAMILIES: ReadonlySet<string> = new Set(['wall-types', 'details'])

/**
 * Whether a sheet of the layers writes its thicknesses and dimensions in millimetres where the
 * plan's length unit is another: a metric plan's (metres, centimetres, shaku or ken). A plan in
 * feet and inches keeps inches, and one in millimetres already is.
 */
export const statesMillimetres = (display: { readonly length: Display['length'] | string }): boolean => display.length !== 'ft-in' && display.length !== 'mm'
