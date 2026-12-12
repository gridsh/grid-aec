/**
 * VEW-113: `grid_view kind=elevation`'s answer: one wall of a room seen square on from inside, its
 * picture, and in words and data the face, its openings, the items against it, its finishes and
 * its chains. Loaded only when an interior elevation is asked for.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { isInteriorRefusal, roomElevation, type InteriorChain, type InteriorElevation, type InteriorRefusal } from '@ongrid/floorplan/geometry/interiorElevation'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Language } from '@ongrid/floorplan/messages'
import { interiorTitle } from '@ongrid/viewer/src/picture/interiorElevation'
import { ENGLISH_WORDS } from '@ongrid/viewer/src/picture/words'
import type { PixelTransform } from '../draw/pictureTransform'
import { interiorView, type PictureSize } from '../draw/views'
import { drawingLook, type LookName } from '../draw/viewNames'
import { m, ToolRefusal, type Answer } from './toolkit'

const q = (text: string): string => JSON.stringify(text)

/** The faces a room has, for a refusal: each way it looks out with its walls. */
function facesText(refusal: InteriorRefusal): string {
  return refusal.faces.map((f) => (f.walls.length === 0 ? f.faces : `${f.faces} (${f.walls.join(', ')})`)).join(', ')
}

/** Why there is no elevation, in the tool's words. */
function refused(refusal: InteriorRefusal, wall: string): ToolRefusal {
  if (refusal.refused === 'no-shape') return new ToolRefusal(`Room ${q(refusal.room)} has no outline Grid can work out, so none of its walls can be drawn: grid_check says why.`)
  const faces = facesText(refusal)
  if (refusal.refused === 'not-the-rooms') return new ToolRefusal(`${q(wall)} is neither a compass point nor one of the walls round ${q(refusal.room)}. Pass a way its wall looks out or one of its walls: ${faces}.`)
  return new ToolRefusal(`Room ${q(refusal.room)} has no wall looking ${wall}. Its walls look ${faces}: pass one of those ways or a wall id.`)
}

/** Where a vertical chain stands on the face, in words: the face's left side, its right side, or inside it by its highest point. */
function sideOf(c: InteriorChain, width: number): string {
  if (c.axis === 'horizontal') return ''
  const u = c.dimensions[0]!.from.x
  if (u <= 0) return ', up the left side'
  if (u >= width && c.dimensions[0]!.normal.x > 0) return ', up the right side'
  return `, up the face ${m(u)} m from its left end`
}

/** Each chain in one line: its figures in order with their sum, what each point is at, and the side a vertical one stands on. */
function chainLines(chains: readonly InteriorChain[], width: number): string[] {
  if (chains.length === 0) return []
  const line = (c: InteriorChain): string => {
    const total = c.dimensions.reduce((sum, d) => sum + d.value, 0)
    const points = [c.dimensions[0]!.ends[0], ...c.dimensions.map((d) => d.ends[1])].map((e) => `${e.kind} ${e.id}`)
    return `  ${c.kind}: ${c.dimensions.map((d) => m(d.value)).join(' + ')}${c.dimensions.length > 1 ? ` = ${m(total)}` : ''} m (${points.join(', ')})${sideOf(c, width)}`
  }
  return ['Dimension chains, in metres, up the face from the floor, each said on the side it stands, and under the face from the left:', ...chains.map(line)]
}

function wordsOf(e: InteriorElevation): string[] {
  const span = (u0: number, u1: number, bottom: number, top: number): string => `${m(u0)} to ${m(u1)} across, ${m(bottom)} to ${m(top)} up`
  return [
    `The face: ${m(e.width)} m wide, ${m(e.height)} m from the floor to the ceiling${e.heightStated ? '' : ' (the room states no height: its storey\'s)'}, on ${e.walls.length === 0 ? 'no wall' : `wall ${e.walls.join(', ')}`}.`,
    e.openings.length === 0
      ? 'No door, window or opening in it.'
      : `In it: ${e.openings.map((o) => `${o.id} (${o.type}) ${span(o.u0, o.u1, o.bottom, o.top)}`).join('; ')}.`,
    e.items.length === 0
      ? 'Nothing stands against it.'
      : `Against it: ${e.items.map((i) => `${i.id} (${i.words}) ${span(i.u0, i.u1, i.bottom, i.top)}`).join('; ')}.`,
    e.finishes.length === 0
      ? 'The room states no finish on it.'
      : `Finishes: ${e.finishes.map((f) => `${f.band ? 'band ' : ''}${q(f.finish)} ${span(f.u0, f.u1, f.bottom, f.top)}`).join('; ')}.`
  ]
}

/** MSG-11: the picture's own words are in `language`; the answer's text stays the tool's English, as a section's does. */
export async function interiorAnswer(plan: FloorPlan, room: string, wall: string, asked: LookName, language?: Language, display?: Display, size?: PictureSize, dimensions = true): Promise<Answer & { readonly image: NonNullable<Answer['image']>; readonly picture: { readonly svg?: () => string; readonly bounds: null; readonly pixelToMetres?: PixelTransform } }> {
  if (size?.paperScale !== undefined) throw new ToolRefusal('paper_scale is for kind=facade and kind=section; an interior elevation takes width, aspect or scale.')
  const found = roomElevation(plan, room, wall)
  if (isInteriorRefusal(found)) throw refused(found, wall)
  const look = asked === drawingLook(asked) ? asked : `${drawingLook(asked)} (asked as ${asked})`
  const view = await interiorView(plan, room, wall, asked, language, display, size, dimensions)
  const e = view.elevation
  const point = (p: { x: number; y: number }): string => `(${m(p.x)}, ${m(p.y)})`
  const lines = [
    `${interiorTitle(e, ENGLISH_WORDS)}, seen standing in the room, ${look}: ${view.width} × ${view.height} px, 1 m = ${view.pxPerMetre.toFixed(1)} px. Across the picture u runs from the face's left end, ${point(e.left)} on the plan, to its right end, ${point(e.right)}; heights are from the room's own floor. Look at the picture before you describe it.`,
    ...(e.northStated ? [] : [`The plan states no north: ${e.faces} is read with north the top of the drawing.`]),
    ...wordsOf(e),
    ...chainLines(dimensions ? e.chains : [], e.width)
  ]
  return {
    text: lines.join('\n'),
    data: {
      kind: 'elevation', floor: e.floor, camera: null, view: null, pxPerMetre: view.pxPerMetre, sills: [], boxes: [],
      ids: [...e.openings.map((o) => o.id), ...e.items.map((i) => i.id)],
      elevation: {
        room: e.room, name: e.name, asked: e.asked, faces: e.faces, northStated: e.northStated, walls: e.walls,
        left: [e.left.x, e.left.y], right: [e.right.x, e.right.y], width: e.width, height: e.height, heightStated: e.heightStated,
        outline: e.outline.map((p) => [p.x, p.y]), glass: e.glass.map((g) => ({ wall: g.wall, u0: g.u0, u1: g.u1, outline: g.outline.map((p) => [p.x, p.y]) })),
        openings: e.openings, items: e.items.map((i) => ({ id: i.id, kind: i.kind, words: i.words, depth: i.depth, u0: i.u0, u1: i.u1, bottom: i.bottom, top: i.top })), finishes: e.finishes,
        dimensions: (dimensions ? e.chains : []).map((c) => ({ kind: c.kind, axis: c.axis, figures: c.dimensions.map((d) => (c.axis === 'vertical' ? { value: d.value, from: d.from.y, to: d.to.y, ends: d.ends } : { value: d.value, from: d.from.x, to: d.to.x, ends: d.ends })) })),
      },
    },
    image: { data: view.png, mimeType: 'image/png' },
    picture: { ...(view.svg === undefined ? {} : { svg: view.svg }), bounds: null, pixelToMetres: view.pixelToMetres },
  }
}
