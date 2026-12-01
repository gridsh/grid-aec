/**
 * A balustrade on a facade (SHT-37), drawn from the parts the core gives it (`FacadeFace.balustrade`,
 * `facadeBalconies.ts` in the core): its glass in the window tone, faint, so the door and the wall
 * behind it are seen through it, then the base it stands in, its posts and its handrail, filled as
 * a window's frame is. The face it belongs to is drawn unfilled. Nothing is worked out here.
 */
import type { FacadeBalustrade, FacadeRect } from '@ongrid/floorplan/geometry'
import { lengthText } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** How much of the glass tone a balustrade's glass lays over what stands behind it. */
const GLASS_OPACITY = 0.35

/** The balustrade's parts, glass first and its handrail last. */
export function balustradeParts(balustrade: FacadeBalustrade, glass: string, frame: string, ink: string, strokeWidth: string): SvgNode {
  const box = (part: string, r: FacadeRect, fill: string, extra: Record<string, string | number> = {}): SvgNode =>
    el('rect', { 'data-part': part, x: lengthText(r.u0), y: lengthText(-r.top), width: lengthText(r.u1 - r.u0), height: lengthText(r.top - r.bottom), fill, stroke: ink, 'stroke-width': strokeWidth, ...extra })
  return el('g', { 'data-part': 'facade-balustrade' }, [
    box('facade-balustrade-glass', balustrade.glass, glass, { 'fill-opacity': GLASS_OPACITY }),
    box('facade-balustrade-base', balustrade.base, frame),
    ...balustrade.posts.map((post) => box('facade-balustrade-post', post, frame)),
    box('facade-balustrade-rail', balustrade.rail, frame)
  ])
}
