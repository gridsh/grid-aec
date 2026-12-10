/**
 * CMD-152: a 10 × 8 flat of five rooms, drawn wall by wall, and the changes the merge tests make
 * to it on either branch. Plain JSON, as the plan file holds it.
 *
 *   y 8 +---- W03 ------+---------+---------+
 *       |    Bed 1      W07 Bed 2 W04 Study |
 *   y 4 +---- W06 (D2) -+---(D4)--+--(D5)---+
 *       |      Hall          W08  Kitchen   W02
 *   y 0 +---- W01 (D1) ----------+---(WK)--+
 *       x 0             4    6    7         10
 *
 * W05 is the west wall. Windows WB1, WB2 and WS are in W03, on Bed 1, Bed 2 and the study.
 */
import { door, exterior, room, wall, window_ } from '@ongrid/floorplan/test-support/plans'

export type PlanJson = Record<string, unknown> & { walls: Record<string, unknown>[]; rooms: Record<string, unknown>[]; openings: Record<string, unknown>[] }

export function fiveRoomFlat(): PlanJson {
  return {
    version: '1',
    units: 'm',
    name: 'Five rooms',
    walls: [
      exterior('W01', [0, 0], [10, 0]),
      exterior('W02', [10, 0], [10, 8]),
      exterior('W03', [10, 8], [0, 8]),
      wall('W04', [7, 4], [7, 8]),
      exterior('W05', [0, 8], [0, 0]),
      wall('W06', [0, 4], [10, 4]),
      wall('W07', [4, 4], [4, 8]),
      wall('W08', [6, 0], [6, 4]),
    ],
    rooms: [
      room('bed1', 'Bed 1', ['W06', 'W07', 'W03', 'W05']),
      room('bed2', 'Bed 2', ['W06', 'W04', 'W03', 'W07']),
      room('study', 'Study', ['W06', 'W02', 'W03', 'W04']),
      room('hall', 'Hall', ['W01', 'W08', 'W06', 'W05']),
      room('kitchen', 'Kitchen', ['W01', 'W02', 'W06', 'W08']),
    ],
    openings: [
      door('D1', 'W01', 1.5),
      door('D2', 'W06', 1.0, 0.8),
      door('D3', 'W08', 1.5, 0.8),
      door('D4', 'W06', 4.8, 0.8),
      door('D5', 'W06', 7.5, 0.8),
      window_('WB1', 'W03', 7.0),
      window_('WB2', 'W03', 4.0),
      window_('WS', 'W03', 1.0),
      window_('WK', 'W01', 7.5),
    ],
  }
}

/** A copy of the plan, changed. */
export function changed(plan: PlanJson, change: (copy: PlanJson) => void): PlanJson {
  const copy = structuredClone(plan)
  change(copy)
  return copy
}

const wallOf = (plan: PlanJson, id: string): Record<string, unknown> => plan.walls.find((w) => w['id'] === id)!

/** Wall `id` moved across the drawing, both ends by the same step. */
export function movedWall(plan: PlanJson, id: string, dx: number, dy: number): PlanJson {
  return changed(plan, (copy) => {
    const w = wallOf(copy, id)
    const [sx, sy] = w['start'] as [number, number]
    const [ex, ey] = w['end'] as [number, number]
    w['start'] = [sx + dx, sy + dy]
    w['end'] = [ex + dx, ey + dy]
  })
}

/** Bed 1 widened: its east wall, W07, moved 0.30 m east. */
export const bedWidened = (plan: PlanJson): PlanJson => movedWall(plan, 'W07', 0.3, 0)

/** A window added in the kitchen's east wall, W02. */
export const kitchenWindow = (): Record<string, unknown> => window_('WK2', 'W02', 1.4)

export const withKitchenWindow = (plan: PlanJson): PlanJson => changed(plan, (copy) => copy.openings.push(kitchenWindow()))

/** The study taken out with the wall between it and Bed 2, W04: Bed 2 runs to the east wall. */
export const studyRemoved = (plan: PlanJson): PlanJson =>
  changed(plan, (copy) => {
    copy.walls = copy.walls.filter((w) => w['id'] !== 'W04')
    copy.rooms = copy.rooms.filter((r) => r['id'] !== 'study')
    copy.rooms.find((r) => r['id'] === 'bed2')!['boundary'] = ['W06', 'W02', 'W03', 'W07']
  })

/** A door added in W04, between Bed 2 and the study. */
export const doorInW04 = (plan: PlanJson): PlanJson => changed(plan, (copy) => copy.openings.push(door('D9', 'W04', 1.0, 0.8)))

/** The plan as its file is written. */
export const fileText = (plan: unknown): string => `${JSON.stringify(plan, null, 2)}\n`
