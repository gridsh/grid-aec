import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { floorElevations, floorOf, openOver, rooflightsOver, type BuildingElevations } from '@ongrid/floorplan/geometry'
import type { BuildingLayout } from './building'
import type { RooflightLight } from './BuildingScene'

/**
 * VEW-124: the lights a still is lit by under the rooflights over a room's space (`rooflightsOver`
 * in the core, which works out where they are): one point light just under each, in Three's frame
 * (C4: `(x, height, -y)`), reaching down to the room's floor. Only for the room the camera is in or
 * pointed at, so the light stays in that space: the stills draw no shadows, and a light everywhere
 * would reach through walls into rooms with no rooflight.
 */

/** How bright the daylight from the rooflights is on the floor straight under them, as a share of a sun's. */
export const ROOFLIGHT_DAYLIGHT = 1
/** How far a rooflight's light reaches, as times the height it falls to the room's floor. */
const ROOFLIGHT_REACH = 2
/** How far under the rooflight the light hangs, in metres, so it is inside the space, not in the roof. */
const UNDER_ROOFLIGHT = 0.05

export function rooflightLights(plan: FloorPlan, room: string | null, layout: BuildingLayout, elevations: BuildingElevations = floorElevations(plan)): RooflightLight[] {
  if (room === null || layout.roof === null) return []
  const stated = plan.rooms.find((r) => r.id === room)
  if (stated === undefined) return []
  const over = rooflightsOver(plan, room)
  if (over.length === 0) return []
  const floorLevel = openOver(plan, room)?.floorLevel ?? (elevations.floors.get(floorOf(stated))?.floorLevel ?? 0)
  return over.flatMap((rooflight) => {
    const storey = layout.storeys.find((s) => s.floorId === rooflight.floor)
    const level = elevations.floors.get(rooflight.floor)?.floorLevel
    if (storey === undefined || level === undefined || storey.look === 'hidden') return []
    const fall = rooflight.level - floorLevel
    if (!(fall > 0)) return []
    return [{
      position: [rooflight.at.x, rooflight.level - UNDER_ROOFLIGHT - level + storey.base, -rooflight.at.y] as const,
      intensity: (ROOFLIGHT_DAYLIGHT * fall * fall) / over.length,
      distance: ROOFLIGHT_REACH * fall
    }]
  })
}
