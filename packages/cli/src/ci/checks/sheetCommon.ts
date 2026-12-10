/**
 * QAR-24: what the sheet checks share: the construction set as built (`ci/construction.ts`), how a
 * line names a sheet, and the figures they hold a sheet to.
 *
 * The sheets are Grid's own drawing. A text over a line or too small to read is Grid's layout, not
 * the plan's: it warns (`SHEET_LAYOUT_SEVERITY`), and `grid ci --fail-on warn` fails on it. A sheet
 * that contradicts the plan (a tag not in its schedule, a unit not the plan's, an id or Grid's name
 * printed) fails.
 */
import { joined, name, num, said, type Value } from '@ongrid/floorplan/messages'
import type { CiCheck, CiContext, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding, type CiSeverity } from '../finding'

/** The least height a text may print at, in millimetres on the paper: its size, at its drawing's scale. */
export const SHEET_TEXT_LEAST_MM = 2.5

/**
 * How far a text's ink may reach into a line, a filled shape or another text and still be read
 * as clear of it, in millimetres on the paper: a twentieth of a millimetre, under the finest pen.
 */
export const SHEET_TEXT_TOUCH_MM = 0.05

/** How a text over a line and a text too small are told: the layout is Grid's own. */
export const SHEET_LAYOUT_SEVERITY: CiSeverity = 'warn'

/** The sheets of the set as built, or null when it was not built or could not be. */
export function builtSheets(context: CiContext): readonly CiSheet[] | null {
  const built = context.set.construction
  return built === undefined || 'problem' in built ? null : built.sheets
}

/** A sheet as a line names it: by its number and its title, `Sheet A-03 "Ground floor plan"`. */
export const sheetLabel = (sheet: CiSheet): Value => said('ci.thing.sheet', { number: sheet.number, title: name(sheet.title) })

/** A sheet as a finding's `where` holds it. */
export const sheetWhere = (sheet: CiSheet): string => `sheet:${sheet.number}`

/** How many names a line lists before it counts the rest. */
const LISTED = 3

/** Some texts of a sheet, each quoted: the first few, and how many more. */
export function textsSaid(texts: readonly string[]): Value {
  const unique = [...new Set(texts)]
  if (unique.length === 1) return said('ci.text.one', { text: name(unique[0]!) })
  if (unique.length <= LISTED) return said('ci.text.some', { texts: joined(unique.map((text) => name(text)), 'join.comma', 'join.and') })
  return said('ci.text.more', { texts: joined(unique.slice(0, LISTED).map((text) => name(text)), 'join.comma', 'join.comma'), count: unique.length - LISTED })
}

/** A length on the paper, in millimetres, to a tenth, or to a hundredth where a tenth would round it up to `least`. */
export function paperMm(mm: number, least?: number): Value {
  const tenth = Math.round(mm * 10) / 10
  return said('ci.mm', { mm: num(least !== undefined && tenth >= least ? mm.toFixed(2) : tenth.toFixed(1)) })
}

/** `sheet/not-built`: the set could not be made here, so its sheets were not checked. It warns, with the reason. */
export const sheetBuiltCheck: CiCheck = {
  name: words('ci.check.sheetBuilt'),
  sheets: true,
  run(context): CiFinding[] {
    const built = context.set.construction
    if (built === undefined || !('problem' in built)) return []
    return [
      finding({
        code: 'sheet/not-built',
        severity: 'warn',
        where: [],
        about: said('ci.thing.set'),
        found: words('ci.found.notBuilt', { problem: built.problem }),
        fits: words('ci.fits.notBuilt'),
        fix: fixOf('sheet/not-built'),
      }),
    ]
  },
}
