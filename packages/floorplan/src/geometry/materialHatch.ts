/**
 * VEW-120: the hatch each wall material (CNT-15's wall types) is drawn with in a detailed drawing
 * (SHT-10), the one list both the pictures and the DXF read, so a material has the same hatch on
 * the screen, on paper and in CAD.
 *
 * Two hatches must be told apart on a thin wall, where only a few lines cross it. A hatch's
 * mirror image, or the same hatch a quarter turn round, reads the same there (a wall runs either
 * way on a plan), so the list never holds both: each hatch differs from every other in how many
 * families of lines it has, whether they run diagonally or square to the plan, or how close they
 * are. The first are the most different, since most plans have two or three materials.
 *
 * Nothing here says how a hatch looks (its pen, its ink) or when it is drawn: a look decides that
 * (`packages/viewer`). Pure: names and walls in, hatches out.
 */
import type { PlanWall } from './floorplan'

/** VEW-120: one material's hatch. */
export interface MaterialHatch {
  /** The angle of each family of its lines, in degrees counter-clockwise from the plan's x. */
  readonly angles: readonly number[]
  /** How far apart its lines are, as a share of the drawing's hatch spacing: 1 is the spacing itself. */
  readonly spacing: number
}

/**
 * VEW-120: the hatches, for each material in turn by `planWallMaterials`: diagonal, crossed,
 * squared, then the diagonal close, the crossed wide and the squared close. Past the last, they
 * start again.
 */
export const MATERIAL_HATCHES: readonly MaterialHatch[] = [
  { angles: [45], spacing: 1 },
  { angles: [45, -45], spacing: 1 },
  { angles: [0, 90], spacing: 1 },
  { angles: [45], spacing: 0.5 },
  { angles: [45, -45], spacing: 2 },
  { angles: [0, 90], spacing: 0.5 }
]

/**
 * VEW-120: a material's hatch, by its place in `materials` (`planWallMaterials`), from `hatches`
 * in turn. Null for a material not in the list, or with no hatches to give.
 */
export function materialHatch(materials: readonly string[], material: string, hatches: readonly MaterialHatch[] = MATERIAL_HATCHES): MaterialHatch | null {
  const at = materials.indexOf(material)
  if (at < 0 || hatches.length === 0) return null
  return hatches[at % hatches.length]!
}

/**
 * VEW-120: whether a wall of the drawing is one its material's hatch is drawn on: a wall with
 * substance cut by the plan (not a dividing line, a railing or a low wall), not to be demolished,
 * whose material is one of `materials`.
 */
export function materialHatched(wall: Pick<PlanWall, 'virtual' | 'railing' | 'low' | 'phase' | 'material'>, materials: readonly string[]): boolean {
  return !wall.virtual && wall.railing !== true && wall.low !== true && wall.phase !== 'demolished' && wall.material !== undefined && materials.includes(wall.material)
}

/**
 * A family of lines as it reads on a wall that may run any way: its angle folded so a mirror
 * image or a quarter turn is the same, from 0 (square to the plan) to 45 (diagonal).
 */
function folded(angle: number): number {
  const quarter = ((angle % 90) + 90) % 90
  return Math.min(quarter, 90 - quarter)
}

/**
 * VEW-120: whether two hatches can be told apart on a wall running any way: they differ in how
 * many families of lines they have, in how their families run once folded (a mirror image and a
 * quarter turn are the same), or in how close their lines are.
 */
export function hatchesToldApart(a: MaterialHatch, b: MaterialHatch): boolean {
  if (a.spacing !== b.spacing || a.angles.length !== b.angles.length) return true
  const runs = (hatch: MaterialHatch): string => hatch.angles.map(folded).sort((m, n) => m - n).join(' ')
  return runs(a) !== runs(b)
}
