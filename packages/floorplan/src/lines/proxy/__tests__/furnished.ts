/**
 * A fixture building with furniture in every room and trees round it, made the same way every
 * time: the furnished floors the proxies are measured on.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { roomOutlinesByFloor } from '../../../geometry'
import { parseFloorPlan } from '../../../types/floorplan'
import type { FloorPlan } from '../../../types/floorplan'

const ROOT = resolve(__dirname, '../../../../../..')
const FIXTURES = join(ROOT, 'packages/viewer/fixtures/drawings')

/** A fixture building, as a plan. */
export function fixture(name: string): FloorPlan {
  return parseFloorPlan(JSON.parse(readFileSync(join(FIXTURES, `${name}.plan.json`), 'utf8')))
}

/** Kind, footprint and height of what the rooms are furnished with, in turn. */
const KINDS: readonly (readonly [string, readonly [number, number], number])[] = [
  ['sofa', [2, 0.9], 0.85],
  ['table', [1.6, 0.9], 0.75],
  ['chair', [0.5, 0.5], 0.9],
  ['desk', [1.4, 0.7], 0.74],
  ['plant', [0.5, 0.5], 1.2],
  ['armchair', [0.9, 0.85], 0.8],
  ['storage', [1.2, 0.45], 2],
  ['bed', [2, 1.6], 0.55],
  ['stool', [0.4, 0.4], 0.65],
]

type Pair = readonly [number, number]

function inside(point: Pair, ring: readonly { readonly x: number; readonly y: number }[]): boolean {
  let within = false
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    if (a.y > point[1] !== b.y > point[1] && point[0] < ((b.x - a.x) * (point[1] - a.y)) / (b.y - a.y) + a.x) within = !within
  })
  return within
}

/** The plan with an item on every 2.6 m of every room's floor whose whole footprint, and a margin, lies inside it, and four trees. */
export function furnished(plan: FloorPlan, trees = true): FloorPlan {
  const items: Record<string, unknown>[] = []
  let n = 0
  for (const [floor, rooms] of roomOutlinesByFloor(plan)) {
    for (const [, ring] of rooms) {
      const [xs, ys] = [ring.map((p) => p.x), ring.map((p) => p.y)]
      for (let x = Math.min(...xs) + 1.3; x < Math.max(...xs) - 1.3; x += 2.6) {
        for (let y = Math.min(...ys) + 1.3; y < Math.max(...ys) - 1.3; y += 2.6) {
          const corners: Pair[] = [[x, y], [x - 1.1, y - 1.1], [x + 1.1, y - 1.1], [x + 1.1, y + 1.1], [x - 1.1, y + 1.1]]
          if (!corners.every((c) => inside(c, ring))) continue
          const [kind, size, height] = KINDS[n % KINDS.length]!
          items.push({ id: `i${String(n).padStart(3, '0')}`, kind, at: [x, y], size, height, floor, ...(n % 3 === 1 ? { turn: 90 } : n % 5 === 2 ? { turn: 30 } : {}) })
          n++
        }
      }
    }
  }
  const xs = plan.walls.flatMap((w) => [w.start[0], w.end[0]])
  const ys = plan.walls.flatMap((w) => [w.start[1], w.end[1]])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const things = trees
    ? [[x0 - 4, y0 - 4], [x1 + 4, y0 - 4], [x1 + 4, y1 + 4], [x0 - 4, y1 + 4]].map(([x, y], i) => ({ id: `T${i + 1}`, kind: 'tree', at: [x, y], canopy: 4.5, height: 7 }))
    : []
  return parseFloorPlan({ ...plan, items: [...(plan.items ?? []), ...items], site: { ...(plan.site ?? {}), things: [...(plan.site?.things ?? []), ...things] } } as unknown)
}
