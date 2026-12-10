/**
 * QAR-22: the set holds every family the firm's sheet list names, when its `firm-standards.json`
 * keeps one (`sheets.list`, `sheets.ts`). A family the list names that the set cannot hold fails,
 * `set/sheet-missing`: Grid draws no sheet of that family from a plan (its slot in the
 * construction set, `sheet/set/families.ts`, is empty, and the set leaves it out without a word),
 * or the plan holds nothing the family shows. A list there that cannot be read warns,
 * `set/sheets-not-read`, and the set is held to none.
 *
 * What the plan must hold for a family Grid draws: nothing for the cover; walls or rooms for the
 * plans; an outside wall for the elevations; a wall for the sections; rooms, doors or windows for
 * the schedules; for the types (SHT-70), a wall type a wall takes or a build-up a part names; for the
 * details, an outside wall with a build-up meeting a slab, a roof or an opening.
 */
import { name, said } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planJunctions } from '../../sheet/set/details'
import { SET_FAMILIES } from '../../sheet/set/families'
import { planTypeEntries } from '../../sheet/set/types'
import type { SetFamilyName } from '../../sheet/set/names'
import type { CiCheck } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { SHEET_EXAMPLE } from '../sheets'

/** Why the set holds no sheet of a family, as a key of its words, or null when it holds one. */
export function sheetGap(plan: FloorPlan, family: SetFamilyName): 'ci.sheet.notMade' | 'ci.sheet.nothing' | null {
  if (SET_FAMILIES.find((slot) => slot.name === family)?.family == null) return 'ci.sheet.notMade'
  const solid = plan.walls.filter((wall) => wall.virtual !== true)
  const holds = (() => {
    switch (family) {
      case 'plans':
        return plan.rooms.length > 0 || plan.walls.length > 0
      case 'elevations':
        return solid.some((wall) => wall.kind === 'exterior')
      case 'sections':
        return solid.length > 0
      case 'schedules':
        return plan.rooms.length > 0 || plan.openings.length > 0
      case 'wall-types':
        return planTypeEntries(plan).length > 0
      case 'details':
        return planJunctions(plan).length > 0
      default:
        return true
    }
  })()
  return holds ? null : 'ci.sheet.nothing'
}

export const sheetListCheck: CiCheck = {
  name: words('ci.check.sheetList'),
  run(context) {
    const { families, problem, file } = context.set.sheets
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
    if (families === null) return []
    return families.flatMap((listed): CiFinding[] => {
      const gap = sheetGap(context.plan, listed)
      if (gap === null) return []
      const family = said(`ci.family.${listed}`)
      return [
        finding({
          code: 'set/sheet-missing',
          severity: 'fail',
          where: [],
          about: label,
          found: words('line.set/sheet-missing.found', { family, why: words(gap) }),
          fits: words('ci.fits.sheet', { family }),
          fix: fixOf('set/sheet-missing', { file: name(file), family: name(listed) }),
        }),
      ]
    })
  },
}
