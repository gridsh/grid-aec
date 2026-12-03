/**
 * SHT-57: `grid_view kind=facade`'s openings as figures: each door, window and doorless opening
 * seen, with its box on the picture in pixels (as the plan view gives part boxes), its width and
 * height, its sill and head above the ground at its middle, its levels from the ground floor's
 * floor level and its phase. Loaded with the facade answer only.
 */
import { facadeGroundAt, partPhases, withPatterns, type Facade, type FloorPlan } from '@ongrid/floorplan/geometry'
import type { PixelTransform } from '../draw/pictureTransform'
import type { PartBox } from '../draw/partBoxes'

export interface FacadeOpeningFigures {
  readonly id: string
  readonly type: 'door' | 'window' | 'opening'
  readonly wall: string
  /** Its place on the picture in pixels from the top-left corner: x, y, width, height. */
  readonly box: PartBox['box']
  /** Its width and height in metres. */
  readonly width: number
  readonly height: number
  /** Its sill and its head above the ground at its middle, in metres. */
  readonly sill: number
  readonly head: number
  /** Its sill and head levels from the ground floor's floor level, in metres. */
  readonly bottom: number
  readonly top: number
  /** `existing`, `demolished` or `new`; null when the plan states no phases. */
  readonly phase: string | null
}

const tenth = (n: number): number => Math.round(n * 10) / 10
const thousandth = (n: number): number => Math.round(n * 1000) / 1000

/** The openings the facade shows, each once, in the order the plan lists them, with their figures. */
export function facadeOpeningFigures(plan: FloorPlan, facade: Facade, pixels: PixelTransform | undefined): FacadeOpeningFigures[] {
  const seen = new Map<string, Facade['faces'][number]['openings'][number]>()
  for (const face of facade.faces) for (const o of face.openings) if (!seen.has(o.id)) seen.set(o.id, o)
  const phases = partPhases(withPatterns(plan))
  const [a, , , d, e, f] = pixels?.coefficients ?? [1, 0, 0, -1, 0, 0]
  return facade.openings.flatMap((id) => {
    const o = seen.get(id)
    if (o === undefined) return []
    const ground = facadeGroundAt(facade, (o.u0 + o.u1) / 2)
    // The picture's pixels to metres run (u, level) = (a*x + e, d*y + f).
    const x0 = (o.u0 - e) / a
    const x1 = (o.u1 - e) / a
    const y0 = (o.top - f) / d
    const y1 = (o.bottom - f) / d
    return [{
      id, type: o.type, wall: o.wall,
      box: { x: tenth(Math.min(x0, x1)), y: tenth(Math.min(y0, y1)), width: tenth(Math.abs(x1 - x0)), height: tenth(Math.abs(y1 - y0)) },
      width: thousandth(o.u1 - o.u0), height: thousandth(o.top - o.bottom),
      sill: thousandth(o.bottom - ground), head: thousandth(o.top - ground),
      bottom: thousandth(o.bottom), top: thousandth(o.top),
      phase: phases.get(id) ?? null,
    }]
  })
}

/** The same openings as the plan view's part boxes (id, kind, box). */
export function facadeOpeningBoxes(figures: readonly FacadeOpeningFigures[]): PartBox[] {
  return figures.map((one) => ({ id: one.id, kind: one.type, box: one.box }))
}
