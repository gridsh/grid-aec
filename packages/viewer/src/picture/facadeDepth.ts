/**
 * A facade's depth drawn (SHT-50): each face's lines greyed toward the paper and its fill washed
 * toward the ink by how far back it stands (`facadeTone`), and the shadows the core works out
 * (`facadeShadows`) as paths, a face's drawn with it so a nearer face still hides them.
 *
 * Pure: no DOM, no React. The shares below are this drawing's own tones, not sizes.
 */
import { facadeShadows, facadeTone, type Facade, type FacadeShadow } from '@ongrid/floorplan/geometry'
import type { Look } from './look'
import { lengthText } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** How far a face at full tone has its lines greyed toward the paper. */
const LINE_FADE = 0.55
/** How far a face at full tone has its fill washed toward the ink. */
const WASH = 0.16
/** How dark a shadow lies over what it falls on. */
const SHADOW_OPACITY = 0.22

const HEX = /^#([0-9a-f]{6})$/i

/** `a` taken `t` of the way to `b`, both `#rrggbb`; `a` as it is when either is another form. */
export function mixColour(a: string, b: string, t: number): string {
  const [x, y] = [HEX.exec(a), HEX.exec(b)]
  if (x === null || y === null || !(t > 0)) return a
  const share = Math.min(t, 1)
  const channel = (k: number): string => {
    const from = parseInt(x[1]!.slice(k, k + 2), 16)
    const to = parseInt(y[1]!.slice(k, k + 2), 16)
    return Math.round(from + (to - from) * share).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(2)}${channel(4)}`
}

/** The ink of a face's lines at this depth. */
export function depthInk(look: Look, depth: number): string {
  return mixColour(look.ink, look.colors.paper, LINE_FADE * facadeTone(depth))
}

/** The fill of a face at this depth: `base` washed toward the ink. */
export function depthFill(look: Look, base: string, depth: number): string {
  return mixColour(base, look.ink, WASH * facadeTone(depth))
}

/** A facade's shadows by the face they fall on, or none when they are not drawn. */
export function shadowsByFace(facade: Facade, drawn: boolean): ReadonlyMap<number, readonly FacadeShadow[]> {
  const byFace = new Map<number, FacadeShadow[]>()
  if (!drawn) return byFace
  for (const shadow of facadeShadows(facade)) byFace.set(shadow.face, [...(byFace.get(shadow.face) ?? []), shadow])
  return byFace
}

/** A face's shadows as paths, in plan screen terms (`y` is minus the height). */
export function shadowNodes(shadows: readonly FacadeShadow[]): SvgNode[] {
  return shadows.map((shadow) =>
    el('path', {
      'data-part': 'facade-shadow',
      'data-kind': shadow.kind,
      d: shadow.pieces.map((piece) => piece.map((ring) => `M${ring.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}Z`).join('')).join(''),
      'fill-rule': 'evenodd',
      fill: '#000000',
      'fill-opacity': SHADOW_OPACITY,
      stroke: 'none'
    })
  )
}
