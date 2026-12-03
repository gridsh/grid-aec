/**
 * A facade's depth as a drawing shows it (SHT-50): how toned each face is by how far it stands
 * behind the front, and the shadows the faces cast on each other and into their reveals.
 *
 * Both are read from a worked-out facade (`planFacade`) and nothing else: each face's `depth` and
 * outline, each opening's place and reveal. Nothing in the facade changes.
 *
 * The shadows follow the usual drawing convention, not the sun at the plan's place (that is
 * `sunShade.ts`, CNT-58): light from the upper left at 45 degrees, both across the view and into
 * it, so a shadow falls as far down and as far to the right as the face casting it stands in front
 * of the face it falls on. A face nearer than another by more than `facadeSameDepth` casts on it:
 * the nearer face swept along that offset, cut to the face behind. What nearer faces hide of the
 * shadow they hide in the drawing too, because the faces are drawn farthest first and a face's
 * shadows are drawn with it. A sloped roof's plane neither casts nor takes a cast shadow: its depth
 * is the middle of a slope, not a plane across the view. A door's or window's shadow falls from its
 * head and its left jamb, as deep as its frame stands in from the wall's face (`openingParts` sets
 * a frame in the middle of its wall); a doorless opening's reveals are drawn already (VEW-49).
 *
 * Pure, and never throws: a shadow the clipping cannot work out is left out.
 */
import type { Pair, Polygon } from 'polygon-clipping'
import type { Facade, FacadeFace } from './facade'
import { cutOutline } from './polygons'
import { limit, tolerance } from './tolerances'

/**
 * What casts a shadow: a roof's edge over the wall under it (`eaves`), a parapet (`parapet`), any
 * other nearer face onto one set back behind it (`setback`), or a door's or window's head and jamb
 * into its own reveal (`reveal`).
 */
export type FacadeShadowKind = 'eaves' | 'parapet' | 'setback' | 'reveal'

/** One kind of shadow on one face: its pieces, each an outer ring and its holes, in `[u, z]`. */
export interface FacadeShadow {
  /** The face it falls on: its place in `facade.faces`. */
  readonly face: number
  readonly kind: FacadeShadowKind
  readonly pieces: readonly (readonly (readonly (readonly [number, number])[])[])[]
}

/** How toned a face at this depth is drawn: 0 at the front, 1 at `facadeToneDepth` and beyond. */
export function facadeTone(depth: number): number {
  if (!(depth > tolerance('facadeSameDepth'))) return 0
  return Math.min(depth / limit('facadeToneDepth'), 1)
}

type Ring = Pair[]

const ringOfFace = (face: FacadeFace): Ring => face.outline.map(([u, z]): Pair => [u, z])

/** A ring swept along `(d, -d)`: the ring, the ring moved, and each edge's sweep, as polygons to join. */
function swept(ring: Ring, d: number): Polygon[] {
  const moved = ring.map(([u, z]): Pair => [u + d, z - d])
  const sweeps = ring.flatMap((a, i): Polygon[] => {
    const b = ring[(i + 1) % ring.length]!
    // An edge along the light sweeps no area.
    if (Math.abs((b[0] - a[0]) * -d - (b[1] - a[1]) * d) <= tolerance('noLength') * d) return []
    return [[[a, b, [b[0] + d, b[1] - d], [a[0] + d, a[1] - d]]]]
  })
  return [[ring], [moved], ...sweeps]
}

const castKind = (face: FacadeFace): FacadeShadowKind => (face.kind === 'parapet' ? 'parapet' : face.kind === 'roof' && face.edge !== null ? 'eaves' : 'setback')

/** The shadows nearer faces cast on `face`, by kind. */
function castOn(facade: Facade, index: number): FacadeShadow[] {
  const face = facade.faces[index]!
  if (face.kind === 'roof-plane' || face.outline.length < 3) return []
  const step = tolerance('facadeSameDepth')
  const byKind = new Map<FacadeShadowKind, Polygon[]>()
  for (const caster of facade.faces) {
    if (caster.kind === 'roof-plane' || caster.outline.length < 3) continue
    const d = face.depth - caster.depth
    if (!(d > step)) continue
    // Only a caster whose sweep reaches the face's box.
    if (caster.u1 + d <= face.u0 || caster.u0 >= face.u1 || caster.top <= face.bottom || caster.bottom - d >= face.top) continue
    const kind = castKind(caster)
    byKind.set(kind, [...(byKind.get(kind) ?? []), ...swept(ringOfFace(caster), d)])
  }
  const shadows: FacadeShadow[] = []
  for (const [kind, parts] of byKind) {
    const shade = cutOutline('union', parts[0]!, parts.slice(1))
    if (shade === null || shade.length === 0) continue
    const on = cutOutline('intersection', [ringOfFace(face)], [shade])
    if (on === null || on.length === 0) continue
    shadows.push({ face: index, kind, pieces: on })
  }
  return shadows
}

/** The shadow in each door's and window's reveal on a wall's face: its head's and its left jamb's. */
function revealsOn(facade: Facade, index: number): FacadeShadow[] {
  const face = facade.faces[index]!
  if (face.kind !== 'wall') return []
  const pieces: Ring[][] = []
  for (const opening of face.openings) {
    if (opening.type === 'opening') continue
    const w = opening.u1 - opening.u0
    const h = opening.top - opening.bottom
    const frame = Math.min(limit('frameDepth'), opening.reveal)
    const s = Math.min((opening.reveal - frame) / 2, w / 2, h / 2)
    if (!(s > tolerance('noLength'))) continue
    const [u0, u1, b, t] = [opening.u0, opening.u1, opening.bottom, opening.top]
    pieces.push([[[u0, t], [u0, b], [u0 + s, b], [u0 + s, t - s], [u1, t - s], [u1, t]]])
  }
  return pieces.length === 0 ? [] : [{ face: index, kind: 'reveal', pieces }]
}

/**
 * Every shadow of a facade, face by face in the order the faces are drawn, by the convention of
 * light from the upper left at 45 degrees.
 */
export function facadeShadows(facade: Facade): FacadeShadow[] {
  if (facade.extent === null) return []
  return facade.faces.flatMap((_, i) => {
    try {
      return [...castOn(facade, i), ...revealsOn(facade, i)]
    } catch {
      return []
    }
  })
}

