/**
 * VEW-124: what `grid_view kind=eye` says about the space over the room it stands in: the voids it
 * rises through and how high, and the rooflights it is lit from. The camera keeps the floors over
 * such a room (`eyeCamera`), so a tilt below 0 looks up through them.
 */
import { openOver, rooflightsOver, type FloorPlan } from '@ongrid/floorplan/geometry'
import { m } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The words on the space over a room, each starting with a space; none when nothing is over it. */
export function overheadWords(plan: FloorPlan, room: string, tilt: number): string {
  const space = openOver(plan, room)
  const lights = rooflightsOver(plan, room)
  let words = ''
  if (space !== null && space.through.length > 0) {
    const voids = space.through.map((v) => `${q(v.room)} on floor ${q(v.floor)}`).join(', ')
    words += ` The room rises through ${space.through.length === 1 ? 'the void' : 'the voids'} ${voids} to ${m(space.topLevel - space.floorLevel)} m above its floor; the floors over it are kept in the picture.`
  } else if (space !== null) {
    words += ` The room is a void: the floors over and under it are kept in the picture.`
  }
  if (lights.length > 0) words += ` It is lit from ${lights.length === 1 ? 'the rooflight' : 'the rooflights'} ${lights.map((l) => q(l.id)).join(', ')} over it.`
  if (words !== '' && !(tilt < 0)) words += ' Pass tilt below 0 to look up.'
  return words
}
