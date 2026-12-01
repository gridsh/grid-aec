/** CMD-89: a block of eight small stores, and the same block as two large ones keeping two of the names. */
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'

export const STORES_HEAD = 'plan "Stores"\nwalls outside 0.2 inside 0.1 height 3\n'
const aisle = (below: string): string => `room aisle "Aisle" corridor 6 x 2 north of ${below}\n`

/** A plan from rooms text, refused on any problem. */
export function storePlan(text: string): FloorPlan {
  const result = compileRoomsText(text)
  const problems = result.problems.map((p) => p.message)
  if (problems.length > 0) throw new Error(problems.join('\n'))
  return parseFloorPlan(result.plan)
}

/** Eight stores of 1.5 × 3 m, "Unit R1" to "Unit R8", in two rows, and an aisle. */
export function lockersPlan(): FloorPlan {
  const where = (i: number): string => (i === 0 ? 'at 0,0' : i === 4 ? 'north of l1' : `east of l${i}`)
  const lines = Array.from({ length: 8 }, (_, i) => `room l${i + 1} "Unit R${i + 1}" storage 1.5 x 3 ${where(i)}`)
  return storePlan(`${STORES_HEAD}${lines.join('\n')}\n${aisle('l5')}`)
}

/** Two stores of 3 × 6 m, "Unit R1" and "Unit R2", where the eight stood, and the aisle. */
export function unitsPlan(): FloorPlan {
  return storePlan(`${STORES_HEAD}room u1 "Unit R1" storage 3 x 6 at 0,0\nroom u2 "Unit R2" storage 3 x 6 east of u1\n${aisle('u1')}`)
}
