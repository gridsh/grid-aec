import type { FloorPlan, Room, Wall } from '../geometry/plan'
import { exterior, room, wall } from './plans'

/**
 * VEW-124: an invented three-storey building 10 × 8 m with an atrium. On each floor the part from
 * x 0 to 6 is the atrium and the part past it a room: on the ground floor the hall and the office,
 * on the floors above a void over the hall and a gallery. Walls 2.70 m and slabs 0.25 m stand the
 * floors at 0, 2.95 and 5.90 m, so the atrium rises to 8.60 m. The top floor's flat roof has one
 * rooflight over the atrium, 2 × 2 m at (3, 4), and one over the gallery, at (8, 4).
 */
export function atriumBuilding(floorCount = 3): FloorPlan {
  const walls: Wall[] = []
  const rooms: Room[] = []
  const floorIds = ['ground', 'first', 'second'].slice(0, floorCount)
  for (const [i, floor] of floorIds.entries()) {
    const f = (id: string): string => `${floor}-${id}`
    walls.push(
      exterior(f('s1'), [0, 0], [6, 0], { floor }),
      exterior(f('s2'), [6, 0], [10, 0], { floor }),
      exterior(f('e'), [10, 0], [10, 8], { floor }),
      exterior(f('n1'), [10, 8], [6, 8], { floor }),
      exterior(f('n2'), [6, 8], [0, 8], { floor }),
      exterior(f('w'), [0, 8], [0, 0], { floor }),
      i === 0 ? wall(f('edge'), [6, 0], [6, 8], { floor }) : wall(f('edge'), [6, 0], [6, 8], { floor, virtual: true, thickness: 0 })
    )
    if (i === 0) {
      rooms.push(room('hall', 'Hall', [f('s1'), f('edge'), f('n2'), f('w')], floor))
      rooms.push(room('office', 'Office', [f('s2'), f('e'), f('n1'), f('edge')], floor))
      continue
    }
    rooms.push({ ...room(f('void'), 'Void', [f('s1'), f('edge'), f('n2'), f('w')], floor), void: true })
    rooms.push(room(f('gallery'), 'Gallery', [f('s2'), f('e'), f('n1'), f('edge')], floor))
  }
  const top = floorIds.length - 1
  return {
    version: '1',
    units: 'm',
    floors: floorIds.map((id, level) => ({
      id,
      name: id,
      level,
      ...(level === top ? { roof: { shape: 'flat' as const, eaves: 2.7, rooflights: [{ id: 'rl-atrium', at: [3, 4] as [number, number], width: 2, length: 2 }, { id: 'rl-gallery', at: [8, 4] as [number, number], width: 1, length: 1 }] } } : {}),
    })),
    walls,
    rooms,
    openings: [],
  }
}
