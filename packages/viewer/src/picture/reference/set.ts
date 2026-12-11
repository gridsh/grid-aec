/**
 * SHT-43: the reference set: ten buildings of Grid's own invention, kept as plan files in
 * `packages/viewer/fixtures/drawings/`, each with the sections and elevations a person would draw
 * of it, and the roof pitch each drawing should show. Every drawing is made as a sheet makes it:
 * the technical look at 1:100, with its title and scale bar.
 *
 * The plans were written as rooms text, compiled once and given wall types with materials; they
 * are kept as plan files so the set does not move when the rooms compiler does.
 *
 * Pure: the caller reads the files.
 */
import type { FacadeSide, SectionLine } from '@ongrid/floorplan/geometry'
import { typeMaterial, wallTypeOf } from '@ongrid/floorplan/geometry'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadePicture } from '../facade'
import type { ModelLines } from '../modelLines'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'
import type { DrawingFacts } from './checks'

/** The scale every drawing of the set is drawn at, N in 1:N. */
export const REFERENCE_SCALE = 100

export type ReferenceDrawing =
  | { readonly id: string; readonly kind: 'section'; readonly line: SectionLine; readonly pitches: readonly number[] }
  | { readonly id: string; readonly kind: 'elevation'; readonly side: FacadeSide; readonly pitches: readonly number[] }

export interface ReferenceBuilding {
  /** Its file in the fixtures folder is `<id>.plan.json`. */
  readonly id: string
  readonly drawings: readonly ReferenceDrawing[]
}

/** A section along x = `x`, from south of the building to north of it, looking west. */
const northSouth = (x: number, from: number, to: number, pitches: readonly number[] = []): ReferenceDrawing => ({ id: 'section-A', kind: 'section', line: { from: { x, y: from }, to: { x, y: to }, toward: 'left' }, pitches })
const side = (s: FacadeSide, pitches: readonly number[] = []): ReferenceDrawing => ({ id: `elevation-${s}`, kind: 'elevation', side: s, pitches })

/** The ten buildings and their drawings. A gable's ridge runs east to west, so its pitch shows in a north-south section and on its east and west sides. */
export const REFERENCE_SET: readonly ReferenceBuilding[] = [
  { id: 'gable-house', drawings: [northSouth(2.5, -2, 8, [40]), side('south'), side('east', [40])] },
  { id: 'hip-bungalow', drawings: [northSouth(3, -2, 11, [30]), side('south'), side('east', [30])] },
  { id: 'basement-house', drawings: [northSouth(2.5, -2, 9), side('south'), side('east')] },
  { id: 'mono-pitch-studio', drawings: [northSouth(3, -2, 7.5, [15]), side('south'), side('east', [15])] },
  { id: 'glass-office', drawings: [northSouth(12, -2, 14), side('south'), side('west')] },
  { id: 'terrace-row', drawings: [northSouth(6.9, -2, 10.5, [45]), side('south'), side('west', [45])] },
  { id: 'double-height-house', drawings: [northSouth(2.5, -2, 8.5), side('south'), side('east')] },
  { id: 'split-level-house', drawings: [{ id: 'section-A', kind: 'section', line: { from: { x: -2, y: 3 }, to: { x: 13.5, y: 3 }, toward: 'left' }, pitches: [] }, side('south'), side('east')] },
  { id: 'stepped-block', drawings: [northSouth(5, -2, 14), side('south'), side('east')] },
  { id: 'raised-pavilion', drawings: [northSouth(4, -2, 9, [25]), side('south'), side('east', [25])] }
]

/** A wall's material as the drawing shows it: `glass` for a glazed type, else its type's material, else none. */
function materialOf(plan: FloorPlan, wallId: string): string | null {
  const wall = plan.walls.find((w) => w.id === wallId)
  if (wall === undefined) return null
  const type = wallTypeOf(plan, wall)
  return type?.glazed === true ? 'glass' : typeMaterial(type)
}

const materialsOf = (plan: FloorPlan, wallIds: readonly string[]): string[] => [...new Set(wallIds.map((id) => materialOf(plan, id)).filter((m): m is string => m !== null))].sort()

/**
 * One drawing of the set as its SVG, drawn as a sheet draws it, with the facts its checks need;
 * its edges drawn by the line crate when one is given (`lines`).
 */
export function drawReference(plan: FloorPlan, drawing: ReferenceDrawing, lines?: ModelLines): { readonly svg: string; readonly facts: DrawingFacts } {
  const options = { look: 'technical', paperScale: REFERENCE_SCALE, heading: { scale: REFERENCE_SCALE }, ...(lines === undefined ? {} : { lines }) } as const
  if (drawing.kind === 'section') {
    const picture = sectionPicture(plan, drawing.line, { ...options, label: 'A' })
    const walls = [...picture.section.parts, ...picture.section.glass].filter((p) => p.kind === 'wall').map((p) => p.id)
    return { svg: pictureToSvg(picture), facts: { kind: 'section', pitches: drawing.pitches, materials: materialsOf(plan, walls) } }
  }
  const picture = facadePicture(plan, { ...options, side: drawing.side })
  // A wall wholly under the ground (a basement's) is not seen.
  const walls = picture.facade.faces.flatMap((face) => (face.wall === null || face.top <= picture.facade.ground.level ? [] : [face.wall]))
  return { svg: pictureToSvg(picture), facts: { kind: 'elevation', pitches: drawing.pitches, materials: materialsOf(plan, walls) } }
}
