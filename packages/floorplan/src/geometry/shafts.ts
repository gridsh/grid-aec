/**
 * Shafts, risers and ducts that line up from floor to floor (LVL-50).
 *
 * A room used as a `shaft` is the same vertical run drawn on each floor it passes. It joins no
 * floors and is never a way out, so nothing of `floorJoins` reads it; this module only says where
 * a run does not continue straight. A shaft lies over the one below it when they share at least
 * `stairRoomOverlap` of the smaller; one that does is held to it by `stackShift`, side by side as
 * a lift is, so a dog-leg of 0.9 m is named. The shafts left over on two neighbouring levels, none
 * lying over one on the other, are paired by nearest centre: a run that jumps clear of its place.
 * A shaft on one level and none on the next is a run that ends or starts there, and says nothing.
 * A room marked `overhang: "meant"` is not said.
 *
 * Pure, and never throws.
 */

import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import type { Vec2 } from './vec2'
import type { Shifted, OutlinesByFloor } from './floorJoins'
import { sharedShare, shiftOf } from './floorJoins'
import { tolerance } from './tolerances'

/** A shaft that does not continue straight from the one below it. */
export type ShaftOffLine = Omit<Shifted, 'kind'>

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

interface ShaftRoom {
  readonly floor: string
  readonly room: string
  readonly outline: readonly Vec2[]
}

const centre = (outline: readonly Vec2[]): Vec2 => ({
  x: outline.reduce((sum, p) => sum + p.x, 0) / outline.length,
  y: outline.reduce((sum, p) => sum + p.y, 0) / outline.length
})

export function shaftsOffLine(plan: FloorPlan, outlines: OutlinesByFloor): readonly ShaftOffLine[] {
  const floors = planFloors(plan)
  const levelOf = (f: { level: number }): number => (Number.isFinite(f.level) ? f.level : 0)
  const levels = [...new Set(floors.map(levelOf))].sort((a, b) => a - b)
  const shaftIds = new Set(plan.rooms.filter((room) => room.use === 'shaft').map((room) => `${floorOf(room)}|${room.id}`))
  const meant = new Set(plan.rooms.filter((room) => room.overhang === 'meant').map((room) => `${floorOf(room)}|${room.id}`))
  const roomsOf = (level: number): ShaftRoom[] =>
    floors
      .filter((f) => levelOf(f) === level)
      .flatMap((f) => [...(outlines.get(f.id) ?? new Map<string, readonly Vec2[]>())].filter(([id]) => shaftIds.has(`${f.id}|${id}`)).map(([room, outline]) => ({ floor: f.id, room, outline })))
      .sort((a, b) => byText(a.floor, b.floor) || byText(a.room, b.room))

  const found: ShaftOffLine[] = []
  const say = (lower: ShaftRoom, upper: ShaftRoom): void => {
    if (meant.has(`${upper.floor}|${upper.room}`)) return
    const moved = shiftOf(lower.outline, upper.outline, true)
    if (moved === null) return
    found.push({ lower: { floor: lower.floor, room: lower.room }, upper: { floor: upper.floor, room: upper.room }, ...moved })
  }

  for (let i = 0; i + 1 < levels.length; i++) {
    const below = roomsOf(levels[i]!)
    const above = roomsOf(levels[i + 1]!)
    if (below.length === 0 || above.length === 0) continue
    const lowerUsed = new Set<ShaftRoom>()
    const upperUsed = new Set<ShaftRoom>()
    // Each upper shaft against the one below it shares most with, when they lie over each other.
    for (const upper of above) {
      let best: { room: ShaftRoom; share: number } | null = null
      for (const lower of below) {
        const share = sharedShare(lower.outline, upper.outline)
        if (share !== null && share >= tolerance('stairRoomOverlap') && share > (best?.share ?? 0)) best = { room: lower, share }
      }
      if (best === null) continue
      lowerUsed.add(best.room)
      upperUsed.add(upper)
      say(best.room, upper)
    }
    // The shafts left on both levels: the nearest centres first, each used once.
    const left = above.filter((u) => !upperUsed.has(u))
    const open = below.filter((l) => !lowerUsed.has(l))
    const pairs = left
      .flatMap((upper) => open.map((lower) => ({ upper, lower, apart: Math.hypot(centre(upper.outline).x - centre(lower.outline).x, centre(upper.outline).y - centre(lower.outline).y) })))
      .sort((a, b) => a.apart - b.apart)
    const taken = new Set<ShaftRoom>()
    for (const { upper, lower } of pairs) {
      if (taken.has(upper) || taken.has(lower)) continue
      taken.add(upper)
      taken.add(lower)
      say(lower, upper)
    }
  }
  return found
}
