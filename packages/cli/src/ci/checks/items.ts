/**
 * QAR-22: the items clear of the walls. A fixture drawn into a wall's body is in the schedule and
 * the take-off at a place no one could build it: `item/into-wall`, which the plan's own checks
 * find, fails here, with how far to move it to stand against the wall's face.
 */
import { isSaid, name, type Value } from '@ongrid/floorplan/messages'
import { showLength } from '@ongrid/floorplan/types/units'
import type { CiCheck } from '../context'
import { finding, fixOf, words } from '../finding'

/** Each wall the item runs into and how far, as the plan's check said it, deepest first. */
export function intoWalls(value: Value): { readonly wall: string; readonly depth: number }[] {
  const found: { wall: string; depth: number }[] = []
  const walk = (v: Value | undefined): void => {
    if (v === undefined || typeof v !== 'object') return
    if ('join' in v) return v.join.forEach(walk)
    if (!isSaid(v)) return
    const values = v.values ?? {}
    if (v.key === 'issue.item/into-wall.by') {
      const wall = values['wall']
      const depth = values['depth']
      const wallId = typeof wall === 'object' && 'name' in wall ? wall.name : null
      const metres = typeof depth === 'object' && 'num' in depth ? Number(depth.num) : typeof depth === 'number' ? depth : NaN
      if (wallId !== null && Number.isFinite(metres)) found.push({ wall: wallId, depth: metres })
      return
    }
    Object.values(values).forEach(walk)
  }
  walk(value)
  return found.sort((a, b) => b.depth - a.depth)
}

export const itemsCheck: CiCheck = {
  name: words('ci.check.items'),
  run(context) {
    return context.issues
      .filter((issue) => issue.code === 'item/into-wall' && issue.entity === 'item')
      .flatMap((issue) => {
        const walls = intoWalls(issue.said)
        const deepest = walls[0]
        if (deepest === undefined) return []
        const show = (metres: number): string => showLength(metres, context.display)
        return [
          finding({
            code: 'item/into-wall',
            severity: 'fail',
            where: [issue.id, ...walls.map((w) => w.wall)],
            about: { key: 'thing.item', values: { id: name(issue.id) } },
            found: words('ci.found.intoWall', { wall: name(deepest.wall), depth: show(deepest.depth) }),
            fits: words('ci.fits.move', { by: show(deepest.depth) }),
            fix: fixOf('item/into-wall'),
          }),
        ]
      })
  },
}
