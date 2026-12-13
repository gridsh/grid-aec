/**
 * SHT-72: the interior elevations of the construction set: every wall face of every room used as
 * a kitchen, bathroom (a shower room is one), toilet or utility, seen square on from inside
 * (`roomElevation`, VEW-113), one view a wall. Each view draws the face's outline (its floor,
 * ceiling and corners, as cut), its doors, windows and openings, the fixtures and fitted items
 * against it at their heights, the room's wall finish and its bands named, its dimension chains,
 * and the levels of its floor and ceiling; it is titled by its number, its room and the way the
 * wall looks out ("1. Bathroom, north wall"). The plans mark each room's views with the same
 * numbers (`interiorMarksAsked`).
 *
 * The scale is the largest of 1:20, 1:25 and 1:50 (1/2", 3/8" and 1/4" to the foot on the US
 * template) at which each room's views fit one sheet; rooms share a sheet while they fit, and a
 * room too large for a sheet at 1:50 gets a sheet a view. The pictures are the viewer's own
 * (`interiorElevationPicture`) in the set's look; nothing here works out a face.
 */
import { floorElevations, floorOf, levelText, planFloors, type FloorPlan, type Room, type Vec2 } from '@ongrid/floorplan/geometry'
import type { InteriorMarkAsked } from '@ongrid/floorplan/geometry/drawingMarks'
import { roomElevation, roomFaces, isInteriorRefusal, type InteriorElevation } from '@ongrid/floorplan/geometry/interiorElevation'
import { roomFloorOffset } from '@ongrid/floorplan/geometry/steps'
import { decimalFor, say, said, type Language } from '@ongrid/floorplan/messages'
import type { CompassPoint } from '@ongrid/floorplan/geometry'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { interiorElevationPicture } from '@ongrid/viewer/src/picture/interiorElevation'
import { TEXT_PX, lengthText } from '@ongrid/viewer/src/picture/look'
import type { Picture } from '@ongrid/viewer/src/picture/planSvg'
import { chainBands } from '@ongrid/viewer/src/picture/sectionDimensions'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { inFeet } from '../drawingSheet'
import { DRAWING_PIXEL_PT, pointsPerMetre } from '../sideDrawings'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import type { SetPage } from './page'
import { heldRuns, heldScale, heldSheetOf } from './held'
import { fitOneSheet, sidePages, type SideItem } from './sides'

/** The uses whose rooms the set draws in interior elevation. */
export const INTERIOR_USES: readonly RoomUse[] = ['kitchen', 'bathroom', 'toilet', 'utility']

/** The scales an interior elevation is tried at, largest drawing first: 1:20 to 1:50, or 1/2" to 1/4" to the foot. */
const METRIC_SCALES = [20, 25, 50] as const
const IMPERIAL_SCALES = [24, 32, 48] as const

/** One view of the set's interior elevations. */
export interface InteriorView {
  /** 1, 2, 3… across the set, in its order. */
  readonly number: number
  readonly room: Room
  /** The wall it is asked by (`roomElevation`). */
  readonly wall: string
  readonly faces: CompassPoint
  /** The way out of the room through the face, on the plan. */
  readonly out: Vec2
  readonly elevation: InteriorElevation
}

/**
 * The views the set draws, numbered: each room of an interior use, floor by floor from the
 * lowest and in the plan's order on each, and each of its faces from north, clockwise.
 */
export function interiorViews(plan: FloorPlan): InteriorView[] {
  const floors = planFloors(plan).map((f) => f.id)
  const rank = (room: Room): number => { const i = floors.indexOf(floorOf(room)); return i < 0 ? floors.length : i }
  const rooms = plan.rooms
    .filter((room) => room.use !== undefined && INTERIOR_USES.includes(room.use as RoomUse))
    .map((room, i) => ({ room, i }))
    .sort((p, q) => rank(p.room) - rank(q.room) || p.i - q.i)
    .map(({ room }) => room)
  const views: InteriorView[] = []
  for (const room of rooms) {
    for (const face of roomFaces(plan, room.id)) {
      const found = roomElevation(plan, room.id, face.wall)
      if (isInteriorRefusal(found) || !(found.width > 0) || !(found.height > 0)) continue
      views.push({ number: views.length + 1, room, wall: face.wall, faces: face.faces, out: face.out, elevation: found })
    }
  }
  return views
}

/** The plans' marks for the views: in each room, an arrow at each wall drawn, with its view's number. */
export function interiorMarksAsked(views: readonly InteriorView[]): InteriorMarkAsked[] {
  const byRoom = new Map<string, InteriorMarkAsked['views'][number][]>()
  for (const view of views) {
    const marks = byRoom.get(view.room.id) ?? []
    marks.push({ look: view.out, label: String(view.number) })
    byRoom.set(view.room.id, marks)
  }
  return [...byRoom].map(([room, marks]) => ({ room, views: marks }))
}

/** The view's title: its number, its room and the way its wall looks out. */
export function interiorViewTitle(view: InteriorView, language: Language): string {
  return say(language, 'sheet.set.interior.title', { number: view.number, room: view.room.name || view.room.id, way: said(`describe.way.${view.faces}`) })
}

/** The room right of the face the level marks take, in pixels. */
const LEVELS_PX = TEXT_PX.dimension * 9
const LEVEL_GAP_PX = 6
const n = (value: number): string => lengthText(value)

/** Words at a point of the face, in pixels, as the picture writes its own. */
function words(x: number, y: number, text: string, mpp: number, part: string): SvgNode {
  return el('g', { 'data-part': part, transform: `translate(${n(x)} ${n(-y)}) scale(${n(mpp)})` }, [
    el('text', { x: 0, y: 0, 'font-family': SET_LOOK.colors.font, 'font-size': TEXT_PX.dimension, 'dominant-baseline': 'middle', fill: SET_LOOK.ink }, [text]),
  ])
}

/**
 * The view as a picture at 1:`scale`: the viewer's interior elevation, sized so a pixel is what
 * a drawing's pixel is on paper at that scale, without its own title (the sheet titles it), and
 * with the floor's and the ceiling's levels right of the face.
 */
export function viewPicture(plan: FloorPlan, view: InteriorView, scale: number, language: Language, display: Display): Picture {
  const e = view.elevation
  const mpp = DRAWING_PIXEL_PT / pointsPerMetre(scale)
  // The face, its chains on the left and under it, and the margin the picture keeps round it.
  const bands = chainBands(e.chains)
  const margin = TEXT_PX.dimension * 2
  const width = Math.max(1, Math.round((e.width + (bands.left + 2 * margin) * mpp) / mpp))
  const height = Math.max(1, Math.round((e.height + (bands.bottom + 2 * margin) * mpp) / mpp))
  const picture = interiorElevationPicture(plan, view.room.id, view.wall, { width, height, look: SET_LOOK, language, display })
  const drawn = picture.view.width / picture.width
  const storey = floorElevations(plan).floors.get(floorOf(view.room))?.floorLevel ?? 0
  const floor = storey + roomFloorOffset(view.room)
  // The marks stand right of the face, past any height chain that stands there (a face whose low end is on the right, or whose peak is at its right end).
  const rightBand = chainBands(e.chains.filter((c) => c.axis === 'vertical' && (c.dimensions[0]?.from.x ?? 0) >= e.width && (c.dimensions[0]?.normal.x ?? -1) > 0)).left
  const level = (at: number, key: 'sheet.set.interior.floor' | 'sheet.set.interior.ceiling', part: string): SvgNode[] => {
    const x = e.width + (LEVEL_GAP_PX + rightBand) * drawn
    return [
      el('path', { 'data-part': `${part}-line`, d: `M${n(e.width)},${n(-at)}L${n(x + 4 * drawn)},${n(-at)}`, fill: 'none', stroke: SET_LOOK.ink, 'stroke-width': n(0.6 * drawn) }),
      el('path', { d: `M${n(x)},${n(-at)}l${n(4 * drawn)},${n(-6 * drawn)}l${n(-8 * drawn)},0Z`, fill: SET_LOOK.ink }),
      words(x + 8 * drawn, at + 5 * drawn, say(language, key, { level: levelText(floor + (at === 0 ? 0 : e.height), display) }), drawn, part),
    ]
  }
  const nodes = [
    ...picture.nodes.filter((node) => node.attrs['data-part'] !== 'interior-title'),
    ...level(0, 'sheet.set.interior.floor', 'interior-level-floor'),
    ...level(e.height, 'sheet.set.interior.ceiling', 'interior-level-ceiling'),
  ]
  const extra = LEVELS_PX * drawn
  return { ...picture, width: picture.width + Math.round(LEVELS_PX), view: { ...picture.view, width: picture.view.width + extra }, nodes }
}

function interiors(context: SetContext): SetPage[] {
  const { plan } = context.loaded
  const language = context.language
  const views = interiorViews(plan)
  if (views.length === 0) return []
  const display: Display = { ...statedDisplay({ ...(plan.display ?? {}), language }), decimal: plan.display?.decimal ?? decimalFor(language) }
  const kept = new Map<string, Picture>()
  const drawn = (view: InteriorView, scale: number): Picture => {
    const key = `${view.number}:${scale}`
    const picture = kept.get(key) ?? viewPicture(plan, view, scale, language, display)
    kept.set(key, picture)
    return picture
  }
  const itemOf = (view: InteriorView): SideItem => ({
    title: interiorViewTitle(view, language),
    frame: (scale) => {
      const v = drawn(view, scale).view
      return { min: { x: v.x, y: -(v.y + v.height) }, max: { x: v.x + v.width, y: -v.y }, width: v.width, height: v.height }
    },
    grow: 1,
    stands: true,
    draw: (scale) => drawn(view, scale),
  })
  const rooms: InteriorView[][] = []
  for (const view of views) {
    const last = rooms[rooms.length - 1]
    if (last !== undefined && last[0]!.room.id === view.room.id) last.push(view)
    else rooms.push([view])
  }
  const ladder = inFeet(plan) ? IMPERIAL_SCALES : METRIC_SCALES
  const title = (group: readonly InteriorView[]): string => say(language, 'sheet.set.interiors.of', { rooms: [...new Set(group.map((v) => v.room.name || v.room.id))].join(', ') })
  const fits = (group: readonly InteriorView[], scale: number): boolean => fitOneSheet(context, title(group), group.map(itemOf), scale)
  // SHT-100: after an issue, each room's views stay on the sheet they were on, at the scale the views were printed at.
  const idOf = (view: InteriorView): string => `interior-elevations:${interiorViewTitle(view, language)}`
  const runs = heldRuns(context.held, views.map(idOf))
  const keptScale = runs === null ? undefined : heldScale(context.held, 'interior-elevations')
  const sheetOf = (group: readonly InteriorView[]): string | null => (runs === null ? null : heldSheetOf(context.held, idOf(group[0]!)) ?? null)
  // The largest scale at which each room's views fit a sheet, else the smallest tried.
  const scale = keptScale ?? ladder.find((one) => rooms.every((group) => fits(group, one))) ?? ladder[ladder.length - 1]!
  const pages: SetPage[] = []
  let sheet: InteriorView[] = []
  const flush = (): void => {
    if (sheet.length > 0) pages.push(...sidePages(context, 'interior-elevations', title(sheet), sheet.map(itemOf), [scale]))
    sheet = []
  }
  for (const group of rooms) {
    if (!fits(group, scale)) {
      // Too large for a sheet at the smallest scale: a sheet a view, each at the largest scale it fits.
      flush()
      pages.push(...sidePages(context, 'interior-elevations', title(group), group.map(itemOf), ladder))
      continue
    }
    if (sheet.length > 0 && (sheetOf(group) !== sheetOf(sheet) || !fits([...sheet, ...group], scale))) flush()
    sheet.push(...group)
  }
  flush()
  return pages
}

export const interiorsFamily: SetFamily = { pages: interiors }
