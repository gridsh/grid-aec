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

/**
 * SHT-71: a door or window a section shows that rises above its wall's top as the roof leaves it:
 * it is drawn up to that top, never through the roof, and named here under the plan check's own
 * code (`opening/above-roof`), so whatever reads the section can say so.
 */
export interface SectionOpeningAboveTop {
  readonly code: 'opening/above-roof'
  readonly opening: string
  readonly wall: string
  readonly floor: string
  /** Its head as the plan states it, and the wall's lowest top over it, in metres from the datum. */
  readonly head: number
  readonly top: number
}

/** The plan check's codes for an opening that rises past its wall's top: above the roof over it, or past the top the roof cuts the wall to. */
const PAST_TOP = new Set(['opening/above-roof', 'opening/too-tall'])

/**
 * The openings a floor's check leaves out only because they rise past their wall's top (`PAST_TOP`,
 * and no other error on them), in a wall whose top the roof sets (`underRoof`): a section keeps
 * them, drawn to that top.
 */
export function openingsAboveRoofOnly(
  checked: { readonly issues: readonly { readonly code: string; readonly entity: string; readonly id: string; readonly severity: string }[] },
  underRoof: (opening: string) => boolean
): Set<string> {
  const errors = new Map<string, string[]>()
  for (const issue of checked.issues) {
    if (issue.entity !== 'opening' || issue.severity !== 'error') continue
    errors.set(issue.id, [...(errors.get(issue.id) ?? []), issue.code])
  }
  return new Set([...errors].filter(([id, codes]) => codes.every((code) => PAST_TOP.has(code)) && underRoof(id)).map(([id]) => id))
}
