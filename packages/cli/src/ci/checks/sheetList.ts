/**
 * QAR-22: the set holds every sheet the firm's sheet list declares, when its `firm-standards.json`
 * declares one (`sheets.ts`). A sheet the list names that the set cannot hold fails,
 * `set/sheet-missing`: the plan has no floor the sheet draws, holds nothing the sheet shows, or
 * Grid draws no sheet of its kind from a plan. A list there that cannot be read warns,
 * `set/sheets-not-read`, and the set is held to none.
 *
 * What the set holds, family by family: the cover always; a floor plan for each floor the plan
 * has; elevations where it has outside walls; sections where it has walls; schedules where it has
 * rooms, doors or windows. Grid draws none of the other families from a plan, and a list that
 * names one says so.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { name, said } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { CiCheck } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { SHEET_EXAMPLE, type DeclaredSheet } from '../sheets'

/** Why the set does not hold a sheet, as a key of its words, or null when it holds it. */
export function sheetGap(plan: FloorPlan, sheet: DeclaredSheet): 'ci.sheet.notMade' | 'ci.sheet.noFloor' | 'ci.sheet.nothing' | null {
  const solid = plan.walls.filter((wall) => wall.virtual !== true)
  switch (sheet.shows) {
    case 'cover':
      return null
    case 'plans': {
      if (sheet.floor === null) return plan.rooms.length > 0 || plan.walls.length > 0 ? null : 'ci.sheet.nothing'
      const asked = sheet.floor.trim().toLowerCase()
      return planFloors(plan).some((floor) => floor.id.toLowerCase() === asked || (floor.name ?? '').trim().toLowerCase() === asked) ? null : 'ci.sheet.noFloor'
    }
    case 'elevations':
      return solid.some((wall) => wall.kind === 'exterior') ? null : 'ci.sheet.nothing'
    case 'sections':
      return solid.length > 0 ? null : 'ci.sheet.nothing'
    case 'schedules':
      return plan.rooms.length > 0 || plan.openings.length > 0 ? null : 'ci.sheet.nothing'
    default:
      return 'ci.sheet.notMade'
  }
}

export const sheetListCheck: CiCheck = {
  name: words('ci.check.sheetList'),
  run(context) {
    const { sheets, problem, file } = context.set.sheets
    const label = words('ci.thing.sheets')
    if (problem !== null) {
      return [
        finding({
          code: 'set/sheets-not-read',
          severity: 'warn',
          where: [],
          about: label,
          found: problem,
          fits: words('ci.fits.read'),
          fix: fixOf('set/sheets-not-read', { example: SHEET_EXAMPLE }),
        }),
      ]
    }
    if (sheets === null) return []
    return sheets.flatMap((sheet): CiFinding[] => {
      const gap = sheetGap(context.plan, sheet)
      if (gap === null) return []
      const family = said(`ci.family.${sheet.shows}`)
      return [
        finding({
          code: 'set/sheet-missing',
          severity: 'fail',
          where: [],
          about: label,
          found: words('line.set/sheet-missing.found', { number: name(sheet.number), family, why: words(gap, { floor: name(sheet.floor ?? '') }) }),
          fits: words('ci.fits.sheet', { family }),
          fix: fixOf('set/sheet-missing', { file: name(file) }),
        }),
      ]
    })
  },
}
