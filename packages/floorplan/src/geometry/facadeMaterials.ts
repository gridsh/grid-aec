/**
 * SHT-35: the wall materials an elevation draws: which material covers which face, the family a
 * material named in the person's own words is drawn as, and the lines and points of a pattern cut
 * to a face, so the viewer only draws them.
 *
 * Nothing here says how large a pattern is or what tone it takes: a look decides that
 * (`packages/viewer`, SHT-1). The plan holds no brick, board or joint: these are drawn only,
 * never measured or checked.
 *
 * Pure: a plan and its facade in, plain data out.
 */
import type { FloorPlan } from './plan'
import type { Facade, FacadeFace } from './facade'
import type { Vec2 } from './vec2'
import { hatchRings, planWallMaterials } from './detail'
import { wallGlazed, wallTypeOf } from './partTypes'

/** SHT-35: the ways a wall material is drawn on an elevation. */
export const MATERIAL_FAMILIES = ['brick', 'block', 'stone', 'render', 'cladding', 'concrete', 'other'] as const
export type MaterialFamily = (typeof MATERIAL_FAMILIES)[number]

/**
 * The words each family is read from, in English and Spanish, first match first: the finish seen
 * decides, so rendered brick is render, a brick slip brick, a concrete block a block and stone
 * cladding stone, a concrete panel concrete.
 */
const FAMILY_WORDS: readonly (readonly [Exclude<MaterialFamily, 'other'>, RegExp])[] = [
  ['render', /\b(render|stucco|plaster|roughcast|pebbledash|harling|enfoscad|revoc|estuc|monocapa|enlucid)/i],
  ['brick', /\b(brick|ladrill)/i],
  ['block', /\b(block|cmu\b|bloque)/i],
  ['stone', /(stone|ashlar|granite|marble|slate|flint|rubble|travertine|\bpiedra|\bsillar|mamposter|granito|m[aá]rmol|pizarra)/i],
  ['concrete', /\b(concrete|precast|hormig|b[eé]ton)/i],
  ['cladding', /\b(cladding|clad\b|weatherboard|siding|shiplap|board|timber|wood|larch|cedar|oak|pine|panel|metal|zinc|copper|steel|alumini?um|fib(re|er) cement|revestimiento|madera|tabla|chapa)/i]
]

/** SHT-35: the family a material named in the person's own words is drawn as; `other` when no word is known. */
export function materialFamily(material: string): MaterialFamily {
  for (const [family, words] of FAMILY_WORDS) if (words.test(material)) return family
  return 'other'
}

/** SHT-35: one wall material a facade shows, and the faces it covers. */
export interface FacadeMaterial {
  /** As the person names it in the wall type. */
  readonly material: string
  readonly family: MaterialFamily
  /** Its place in the plan's wall materials (`planWallMaterials`): the plan hatches the n-th one with its n-th hatch. */
  readonly index: number
  /** The faces it covers, by their place in `facade.faces`. */
  readonly faces: readonly number[]
}

/**
 * SHT-35: the wall materials a facade shows, in the order the plan lists them, each with the wall
 * faces it covers. A slab, roof, parapet, plinth or column face takes none; a glass wall is the
 * elevation's glass and is never drawn as a material.
 */
export function facadeMaterials(plan: Pick<FloorPlan, 'types' | 'walls'>, facade: Pick<Facade, 'faces'>): FacadeMaterial[] {
  const order = planWallMaterials(plan)
  if (order.length === 0) return []
  const walls = new Map(plan.walls.map((wall) => [wall.id, wall]))
  const faces = new Map<string, number[]>()
  facade.faces.forEach((face, i) => {
    if (face.kind !== 'wall' || face.wall === null) return
    const wall = walls.get(face.wall)
    if (wall === undefined || wallGlazed(plan, wall)) return
    const material = wallTypeOf(plan, wall)?.material
    if (material === undefined) return
    const list = faces.get(material)
    if (list === undefined) faces.set(material, [i])
    else list.push(i)
  })
  return order.flatMap((material, index) => {
    const list = faces.get(material)
    return list === undefined ? [] : [{ material, family: materialFamily(material), index, faces: list }]
  })
}

/**
 * SHT-35: a face's outline and its openings as holes, as points with `x` across the facade (`u`)
 * and `y` up (`z`), for `hatchRings` and the patterns here. An opening is cut to the face's box.
 */
export function facadeFaceRings(face: Pick<FacadeFace, 'outline' | 'openings' | 'u0' | 'u1' | 'bottom' | 'top'>): Vec2[][] {
  const outline = face.outline.map(([u, z]) => ({ x: u, y: z }))
  const holes = face.openings.flatMap((o) => {
    const [u0, u1, z0, z1] = [Math.max(o.u0, face.u0), Math.min(o.u1, face.u1), Math.max(o.bottom, face.bottom), Math.min(o.top, face.top)]
    return u1 > u0 && z1 > z0 ? [[{ x: u0, y: z0 }, { x: u1, y: z0 }, { x: u1, y: z1 }, { x: u0, y: z1 }]] : []
  })
  return [outline, ...holes]
}

type Segment = readonly [Vec2, Vec2]

/** The whole step a figure set out at a step stands on, read to the nearest so a rounding does not move it. */
const stepOf = (value: number, spacing: number): number => Math.round(value / spacing)

/**
 * SHT-35: masonry courses inside `rings` (even-odd, an outline and its holes): level lines
 * `course` apart, and upright joints `perpend` apart that keep to every other column in turn,
 * course by course, so each unit is two perpends long and the joints are staggered. Set out from
 * the origin, so the bond runs on across two faces that meet. No joints when `perpend` is 0.
 */
export function bondLines(rings: readonly (readonly Vec2[])[], course: number, perpend: number): Segment[] {
  const out: Segment[] = [...hatchRings(rings, course, 0)]
  if (!(perpend > 0) || !(course > 0)) return out
  for (const [a, b] of hatchRings(rings, perpend, Math.PI / 2)) {
    const column = stepOf(a.x, perpend)
    const [low, high] = a.y < b.y ? [a.y, b.y] : [b.y, a.y]
    for (let k = Math.floor(low / course); k * course < high; k++) {
      if ((((column + k) % 2) + 2) % 2 !== 0) continue
      const from = Math.max(low, k * course)
      const to = Math.min(high, (k + 1) * course)
      if (to > from) out.push([{ x: a.x, y: from }, { x: a.x, y: to }])
    }
  }
  return out
}

/**
 * SHT-35: points `spacing` apart in level rows `spacing` apart inside `rings` (even-odd), every
 * other row moved along by half a step, set out from the origin: a stipple.
 */
export function stippleDots(rings: readonly (readonly Vec2[])[], spacing: number): Vec2[] {
  if (!(spacing > 0)) return []
  const out: Vec2[] = []
  for (const [a, b] of hatchRings(rings, spacing, 0)) {
    const [from, to] = a.x < b.x ? [a.x, b.x] : [b.x, a.x]
    const shift = stepOf(a.y, spacing) % 2 === 0 ? 0 : spacing / 2
    for (let j = Math.ceil((from - shift) / spacing); shift + j * spacing <= to; j++) out.push({ x: shift + j * spacing, y: a.y })
  }
  return out
}
