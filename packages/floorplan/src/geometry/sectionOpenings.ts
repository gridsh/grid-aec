/**
 * SHT-48: what a section knows of a door or window it cuts, beyond where it stands: which way is
 * outside (the way its sill projects) and whether the line runs along its wall, so the cut shows
 * its width and not the wall's thickness. The picture (`picture/sectionOpenings.ts`) draws from it.
 */
import type { Wall } from './plan'
import { dot, type Vec2 } from './vec2'
import { wallAxis } from './wall'

/** The extra a cut opening carries: `outside` when its wall has one there, `along` when the line runs with the wall. */
export interface OpeningCutDetail {
  readonly outside?: 'left' | 'right'
  readonly along?: true
}

/**
 * The detail of an opening cut by a line looking `look`, its right hand `right`, in `wall`, given
 * which side of the wall is outside there (`outside`, from the section's own reading of it).
 * A curved wall is taken as crossed: the line meets it at one of its chords.
 */
export function openingCutDetail(frame: { readonly right: Vec2; readonly look: Vec2 }, wall: Wall, outside: 'left' | 'right' | null): OpeningCutDetail {
  const dir = wall.arc === undefined ? wallAxis(wall).dir : null
  const along = dir !== null && Math.abs(dot(dir, frame.right)) > Math.abs(dot(dir, frame.look))
  return { ...(outside === null ? {} : { outside }), ...(along ? { along: true as const } : {}) }
}
