/**
 * The 3D drawings architects draw, from the line crate's exact lines: axonometrics (cut away to a
 * floor if asked), worm's-eye views from below, exploded views lifted floor by floor, plan and
 * elevation obliques, sections at any angle, one-, two- and three-point perspectives and
 * section-perspectives. Each comes back with its lines weighed, its fills (the cut's poché, sun
 * shadows, tones by use, figures), the guides of an exploded view, and the rooms' names placed
 * where they are seen; a style draws it (`../style`).
 *
 * - **Coordinates.** A parallel drawing is in metres at 1:1 on its paper, drawn at the scale asked
 *   (1:100 by default); a perspective is in shares of the picture's width, with no scale.
 * - **Labels and figures in one pass.** Rooms' names are placed first, for the least overlap
 *   (`placeLabels`), only where the room's floor is seen. A figure whose card would come within
 *   1 mm on paper of a name is left out, never the name; the line scene is then laid without it,
 *   so nothing of it is drawn and the lines it would have hidden are drawn.
 * - **A cut along a face.** A section, or a section-perspective, whose plane lies on a face (a
 *   wall's side) is moved 1 mm into what it keeps, so the cut goes through the wall, and the
 *   drawing says so.
 * - **Exploded.** Each floor is lifted by the floors below it times the gap, and the roof a gap
 *   above the top floor; figures go up with their floor, and dotted guides join the corners of
 *   each floor to the floor below.
 */
import polygonClipping from 'polygon-clipping'
import type { FloorPlan } from '../../types/floorplan'
import type { LineScene, LineShow, Vec3 } from '../../picture/contracts/scene'
import { LINE_SCENE_CONTRACT, LINE_SCENE_VERSION, checkLineScene, compareIds } from '../../picture/contracts/scene'
import { floorElevations, inIdOrder, limit, poleOfInaccessibility, sectionFrame, withPatterns } from '../../geometry'
import { TEXT_HEIGHTS } from '../../geometry/drafting'
import { figureCards } from '../../figures/drawings'
import type { FigureSettings } from '../../figures/types'
import { fromFrame, layFaces, ownFrame, toFrame, type LineFrame, type MetreFace, type P3 } from '../lay'
import { lineSceneFaces, type MetreScene } from '../scene'
import { viewAsk, viewLines, viewProjection, type SetView, type ViewLine, type ViewScene } from '../views'
import type { SyncLines } from '../views/drawer'
import { chainRings, cutPoche, evenOdd, joinedCuts, regionArea, type Point, type Region } from '../hatch'
import { placeLabels, yieldFigures, type Box, type PlacedLabel } from '../labels'
import { cutsStructure, weighLine, type WeighedLine } from '../weights'
import { facesOn, shownRegions, sunShadows, type FaceOn, type Shadow, type Space } from '../shadows'
import { cameraAxes, clipFace, movedAsk, movedScene, perspectiveSpace, pictureLines, type PerspectiveCamera, type PerspectiveCut } from './perspective'

export { cameraAxes, picturePoint, type PerspectiveCamera, type PerspectiveCut } from './perspective'

/** A 3D drawing of the building. Angles in degrees; a bearing is the way the eye looks, from +y clockwise. */
export type Drawing3DView =
  | { readonly kind: 'axonometric'; readonly bearing?: number; readonly down?: number; readonly floor?: string; readonly cutHeight?: number }
  | { readonly kind: 'worms-eye'; readonly bearing?: number; readonly up?: number; readonly floor?: string; readonly cutHeight?: number }
  | { readonly kind: 'exploded'; readonly bearing?: number; readonly down?: number; readonly gap?: number }
  | Extract<SetView, { readonly kind: 'plan-oblique' | 'elevation-oblique' | 'section' }>
  | { readonly kind: 'perspective'; readonly camera: PerspectiveCamera }
  | { readonly kind: 'section-perspective'; readonly camera: PerspectiveCamera; readonly cut: PerspectiveCut }

/** What a drawing is asked with, beside its view. */
export interface Drawing3DAsk {
  readonly view: Drawing3DView
  /** A parallel drawing's scale, 100 for 1:100; a perspective has none. */
  readonly scale?: number
  /** A perspective's width on paper, millimetres. */
  readonly width?: number
  /** Scale figures, as cards facing the eye; off by default. */
  readonly figures?: FigureSettings | 'off'
  /** The direction toward the sun, on the plan's axes, for its shadows (`sunVector`); none by default. */
  readonly sun?: Vec3 | null
  /** Rooms' names on the drawing, where their floor is seen; on by default. */
  readonly labels?: boolean
}

/** A fill of the drawing: a cut's poché, a shadow cast or a face in shade, a tone by use, a figure's silhouette. */
export interface DrawingFill {
  readonly part: string
  readonly kind: 'cut' | 'shadow' | 'shade' | 'tone' | 'figure'
  /** For a tone, the room's use; for a cut, its part's kind. */
  readonly of: string | null
  readonly region: Region
  /** The face it lies on, by its place in the drawing's `faces`; null for a cut's poché, which lies in the cut. */
  readonly face: number | null
}

/** A room's name placed on the drawing. */
export interface DrawingLabel extends PlacedLabel {
  readonly text: string
  readonly anchor: Point
}

/** What the drawing says: a cut moved off a face, figures left out for names. */
export interface DrawingSaid {
  readonly code: 'lines/cut-moved' | 'lines/figure-left-out' | 'lines/names-left-out'
  readonly values: Readonly<Record<string, number | string>>
}

/** A 3D drawing worked out, for a style to draw. */
export interface Drawing3D {
  readonly view: Drawing3DView
  /** How many of the drawing's units make a millimetre on paper: `scale` ÷ 1000 metres, or 1 ÷ width. */
  readonly perMillimetre: number
  /** "1:100", or null for a perspective, which has no scale. */
  readonly scale: string | null
  /** The picture's frame, for a perspective: left, bottom, right, top. */
  readonly frame: Box | null
  readonly lines: readonly WeighedLine[]
  readonly fills: readonly DrawingFill[]
  /** The faces seen, and what is seen of each, for patterns laid on them. */
  readonly faces: readonly FaceOn[]
  readonly shown: readonly Region[]
  /** An exploded view's dotted guides from each floor's corners to the floor below. */
  readonly guides: readonly (readonly [Point, Point])[]
  readonly labels: readonly DrawingLabel[]
  /** The figures drawn, by part; their treatment. */
  readonly figures: { readonly kept: readonly string[]; readonly treatment: FigureSettings['treatment'] | null }
  readonly said: readonly DrawingSaid[]
  /** The plan point (metres) the line scene's metres start from. */
  readonly origin: Vec3
  /**
   * Where a point in metres from `origin` falls on the drawing, as the drawing's own projection
   * puts it (an exploded floor's points already lifted); null behind a perspective's eye. For
   * dimensions and marks laid on the drawing.
   */
  readonly toDrawing: (p: P3) => Point | null
}

/** How far a cut lying on a face is moved into what it keeps, metres. */
const CUT_MOVE = 0.001
/** A plane lies on a face when they agree in way to this (a sine) and in place to this, metres. */
const ON_FACE_WAY = 1e-6
const ON_FACE_PLACE = 0.0005
/** A figure keeps this far from a name, millimetres on paper. */
const FIGURE_CLEAR = 1
/** A name stands this far from its anchor, and this further on a leader, millimetres on paper. */
const LABEL_GAP = 1
const LABEL_LEADER = 6
/** A name's width per letter, as a share of its height: a sans-serif's mean. */
const LETTER = 0.55
/** An exploded view's gap between floors, as a share of the tallest storey. */
const EXPLODE = 1.5

type V = readonly [number, number, number]
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}

const floorOf = (part: string): string => part.split('/')[0] ?? ''

/** The faces laid on the grid in the building's own frame, as a line scene. */
function laid(faces: readonly MetreFace[], origin: Vec3, frame: LineFrame): LineScene {
  const out = layFaces(faces, frame, true)
  const ordered = out.map((face, i) => ({ face, i })).sort((a, b) => compareIds(a.face.part, b.face.part) || a.i - b.i)
  return checkLineScene({ contract: LINE_SCENE_CONTRACT, version: LINE_SCENE_VERSION, origin, faces: ordered.map(({ face }) => face), curves: [] })
}

/**
 * A cut plane that lies on one of the faces, moved `CUT_MOVE` along the way it keeps; the part
 * it lay on, or null when it lies on none. Point and way in the faces' metres.
 */
function offFaces(faces: readonly MetreFace[], point: V, toward: V): { readonly point: V; readonly on: string | null } {
  const n = unit(toward)
  for (const face of faces) {
    const ring = face.rings[0]
    if (ring === undefined || ring.length < 3) continue
    // The face's own way, by Newell's method: square to the cut's, to a sine of `ON_FACE_WAY`.
    const m = [0, 0, 0]
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i]!
      const q = ring[(i + 1) % ring.length]!
      m[0] += (p[1] - q[1]) * (p[2] + q[2])
      m[1] += (p[2] - q[2]) * (p[0] + q[0])
      m[2] += (p[0] - q[0]) * (p[1] + q[1])
    }
    const size = Math.hypot(m[0]!, m[1]!, m[2]!)
    if (size === 0) continue
    const way: V = [m[0]! / size, m[1]! / size, m[2]! / size]
    const sine = Math.hypot(way[1] * n[2] - way[2] * n[1], way[2] * n[0] - way[0] * n[2], way[0] * n[1] - way[1] * n[0])
    if (sine > ON_FACE_WAY) continue
    // And in its place: its points within `ON_FACE_PLACE` of the cut.
    if (ring.every((p) => Math.abs(dot(n, [p[0] - point[0], p[1] - point[1], p[2] - point[2]])) <= ON_FACE_PLACE)) {
      return { point: [point[0] + n[0] * CUT_MOVE, point[1] + n[1] * CUT_MOVE, point[2] + n[2] * CUT_MOVE], on: face.part }
    }
  }
  return { point, on: null }
}

/** A parallel drawing's space: the view's projection over its laid scene. */
function parallelSpace(plan: FloorPlan, set: SetView, at: ViewScene): Space {
  const p = viewProjection(plan, set, at)
  const { map, offset } = p
  const onDrawing = (q: V): Point => {
    const x = dot(q, p.right) / 1e6
    const y = dot(q, p.up) / 1e6
    return [map[0][0] * x + map[0][1] * y + offset[0] + 0, map[1][0] * x + map[1][1] * y + offset[1] + 0]
  }
  return {
    scene: at.scene,
    toward: p.toward,
    onDrawing,
    depth: (q) => dot(q, p.toward) / 1e6,
    toPlan: (q) => fromFrame(at.frame, [q[0] / 1e6, q[1] / 1e6, q[2] / 1e6]),
    planOnDrawing: (q) => {
      const f = toFrame(at.frame, q)
      return onDrawing([f[0] * 1e6, f[1] * 1e6, f[2] * 1e6])
    },
    planDepth: (q) => dot(toFrame(at.frame, q), p.toward),
  }
}

/** The plan's metres from the scene's origin, lifted as an exploded view lifts each floor. */
type Lift = ReadonlyMap<string, number>

/** How high each floor is lifted in an exploded view: the floors below it, times the gap. */
function floorLifts(plan: FloorPlan, gap: number | undefined): Lift {
  const floors = [...floorElevations(withPatterns(plan)).floors.entries()].sort((a, b) => a[1].floorLevel - b[1].floorLevel)
  const tallest = Math.max(...floors.map(([, f]) => f.clearHeight ?? 3))
  const step = gap ?? tallest * EXPLODE
  return new Map([...floors.map(([id], i): [string, number] => [id, i * step]), [ROOF, floors.length * step]])
}

/** The ground's part: no floor's id has a slash, so it is lifted with none. */
export const GROUND = 'site/ground'
/** The ground reaches past the building's box by the shadow of its height at this least sun height (a tangent), and by at most this many heights. */
const GROUND_LEAST_SUN = 0.2
const GROUND_MOST = 4

/**
 * The flat ground the building stands on, for its shadows: a face looking up at the lowest of
 * the building's faces, over the building's box grown by its shadow's reach, metres from the
 * scene's origin. It is laid for the fills only: the crate is never given it, so it draws no line.
 */
function groundOf(building: readonly MetreFace[], sun: Vec3): MetreFace | null {
  const points = building.flatMap((f) => f.rings.flat())
  if (points.length === 0) return null
  const low = Math.min(...points.map((p) => p[2]))
  const high = Math.max(...points.map((p) => p[2]))
  const height = high - low
  const along = Math.hypot(sun[0], sun[1])
  const tangent = along === 0 ? Infinity : sun[2] / along
  const reach = Math.min(height / Math.max(tangent, GROUND_LEAST_SUN), height * GROUND_MOST) + 1
  const x0 = Math.min(...points.map((p) => p[0])) - reach
  const x1 = Math.max(...points.map((p) => p[0])) + reach
  const y0 = Math.min(...points.map((p) => p[1])) - reach
  const y1 = Math.max(...points.map((p) => p[1])) + reach
  return { part: GROUND, kind: 'ground', material: null, phase: 'existing', rings: [[[x0, y0, low], [x1, y0, low], [x1, y1, low], [x0, y1, low]]] }
}

/** The views that stand on a ground the sun can light: from above, outside the building. */
const ON_GROUND: ReadonlySet<Drawing3DView['kind']> = new Set(['axonometric', 'exploded', 'perspective', 'plan-oblique', 'elevation-oblique'])

/** The key of the roof's lift in an exploded view: no floor's id has a slash. */
const ROOF = 'roof/'

/** The corners of the hull of plan points: where an exploded view's guides run, at the building's outer corners. */
function hullOf(points: readonly [number, number][]): [number, number][] {
  const sorted = [...new Map(points.map((p) => [`${p[0]},${p[1]}`, p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < 3) return sorted
  const turn = (o: number[], a: number[], b: number[]) => (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!)
  const half = (list: [number, number][]) => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

/** The text height of a room's name on paper, millimetres. */
const NAME_HEIGHT = TEXT_HEIGHTS.roomName

/** The drawing's ask for each figure, and the line scene's figure faces with the floor each stands on. */
function figuresOf(plan: FloorPlan, settings: FigureSettings, look: V, scale: number, origin: Vec3, cut: string | undefined): { readonly floor: ReadonlyMap<string, string> } {
  const um: Vec3 = [Math.round(origin[0] * 1e6) + 0, Math.round(origin[1] * 1e6) + 0, 0]
  const { figures } = figureCards(inIdOrder(withPatterns(plan)), { figures: settings, scale, look: [look[0], look[1], look[2]], origin: um, ...(cut === undefined ? {} : { cut }) })
  return { floor: new Map(figures.map((f) => [f.part, f.floor])) }
}

/** A standing adult's eye over the ground, metres: 0.935 of the drawings' mean stature, 1.70 m. */
export const EYE_HEIGHT = 0.935 * 1.7

/**
 * An eye-level camera looking at the whole building: level, so its uprights stay upright (a
 * two-point perspective, or one-point when `bearing` is square to the building's walls), the eye
 * at a standing adult's eye height, stood back along `bearing` (degrees from +y clockwise, the
 * way it looks) until the building's plan fits the picture's width and its height the picture's.
 */
export function eyeLevelCamera(plan: FloorPlan, options: { readonly bearing?: number; readonly focalLength?: number; readonly aspect?: number; readonly fill?: number } = {}): PerspectiveCamera {
  const bearing = ((options.bearing ?? 30) * Math.PI) / 180
  const focalLength = options.focalLength ?? 28
  const aspect = options.aspect ?? 1.5
  const xs = plan.walls.flatMap((w) => [w.start[0], w.end[0]])
  const ys = plan.walls.flatMap((w) => [w.start[1], w.end[1]])
  const middle: [number, number] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  const radius = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2
  const look: Vec3 = [Math.sin(bearing), Math.cos(bearing), 0]
  const half = (aspect >= 1 ? 18 : 18 * aspect) / focalLength
  const fill = options.fill ?? 0.8
  // Stood back until the plan fits the width, and the building's top and foot fit the height,
  // the horizon at the eye kept in the picture's middle (a level camera, no shift).
  const made = lineSceneFaces(plan)
  const heights = made.faces.flatMap((f) => f.rings.flat().map((p) => p[2] + made.origin[2]))
  const above = Math.max(0, Math.max(...heights) - EYE_HEIGHT)
  const below = Math.max(0, EYE_HEIGHT - Math.min(...heights))
  const tall = half / aspect
  const back = Math.max(radius / (half * fill), Math.max(above, below) / (tall * fill)) + radius
  return { eye: [middle[0] - look[0] * back, middle[1] - look[1] * back, EYE_HEIGHT], look, focalLength, aspect }
}

/** A 3D drawing of the plan, drawn by the crate; see the file's head. */
export function draw3D(plan: FloorPlan, ask: Drawing3DAsk, crate: SyncLines): Drawing3D {
  const view = ask.view
  const perspective = view.kind === 'perspective' || view.kind === 'section-perspective'
  const scale = ask.scale ?? 100
  const perMillimetre = perspective ? 1 / (ask.width ?? 400) : scale / 1000
  const said: DrawingSaid[] = []
  const settings = ask.figures === undefined || ask.figures === 'off' ? null : ask.figures
  const lifts: Lift = view.kind === 'exploded' ? floorLifts(plan, view.gap) : new Map()

  // The way the eye looks, for the figures' cards; and a parallel view's own set view.
  const set = parallelView(view)
  const look: V = perspective ? cameraAxes((view as { camera: PerspectiveCamera }).camera).forward : setLook(plan, set!)
  const floors = view.kind === 'axonometric' || view.kind === 'worms-eye' ? view.floor : undefined

  // The building, and its figures, in metres; the frame laid without figures.
  const made: MetreScene = lineSceneFaces(plan, settings === null ? {} : { figures: { figures: settings, scale: perspective ? 50 : scale, look: [look[0], look[1], look[2]], ...(floors === undefined ? {} : { cut: floors }) } })
  const figureFloor = settings === null ? new Map<string, string>() : figuresOf(plan, settings, look, perspective ? 50 : scale, made.origin, floors).floor
  const building = made.faces.filter((f) => f.kind !== 'figure')
  const cards = made.faces.filter((f) => f.kind === 'figure')
  const lifted = (face: MetreFace): MetreFace => {
    // The roof is a group of its own, lifted off the top floor so its rooms are seen.
    const by = (face.kind === 'roof' ? lifts.get(ROOF) : undefined) ?? lifts.get(floorOf(face.part)) ?? lifts.get(figureFloor.get(face.part) ?? '') ?? 0
    return by === 0 ? face : { ...face, rings: face.rings.map((r) => r.map((p): P3 => [p[0], p[1], p[2] + by])) }
  }
  const frame = ownFrame(building)
  const ground = ask.sun != null && ON_GROUND.has(view.kind) ? groundOf(building, ask.sun) : null
  const grounded: MetreFace[] = ground === null ? [] : [ground]

  // A cut lying on a face is moved into what it keeps.
  let section: SetView | null = set
  let cut: PerspectiveCut | null = view.kind === 'section-perspective' ? view.cut : null
  if (set?.kind === 'section') {
    const f = sectionFrame(set.line)
    const moved = offFaces(building, [f.start.x - made.origin[0], f.start.y - made.origin[1], 0], [f.look.x, f.look.y, 0])
    if (moved.on !== null) {
      const dx = f.look.x * CUT_MOVE
      const dy = f.look.y * CUT_MOVE
      section = { kind: 'section', line: { ...set.line, from: { x: set.line.from.x + dx, y: set.line.from.y + dy }, to: { x: set.line.to.x + dx, y: set.line.to.y + dy } } }
      said.push({ code: 'lines/cut-moved', values: { by: CUT_MOVE, part: moved.on } })
    }
  }
  if (cut !== null) {
    const moved = offFaces(building, [cut.point[0] - made.origin[0], cut.point[1] - made.origin[1], cut.point[2] - made.origin[2]], cut.toward)
    if (moved.on !== null) {
      cut = { point: [moved.point[0] + made.origin[0], moved.point[1] + made.origin[1], moved.point[2] + made.origin[2]], toward: cut.toward }
      said.push({ code: 'lines/cut-moved', values: { by: CUT_MOVE, part: moved.on } })
    }
  }

  // What the cut keeps, in the faces' metres: the fills are laid on the faces cut to it.
  const camera = perspective ? (view as { camera: PerspectiveCamera }).camera : null
  const keeps = keptHalf(plan, view, section, cut, made.origin)
  const kept3D = (faces: readonly MetreFace[]): MetreFace[] => (keeps === null ? [...faces] : faces.flatMap((face) => cutFace(face, keeps)))

  // The space without figures, for where names are seen; then names first, figures after them.
  const spaceOf = (faces: readonly MetreFace[]): { readonly space: Space; readonly draw: (show?: readonly LineShow[]) => ViewLine[] } => {
    const filled = [...kept3D(faces.map(lifted)), ...grounded]
    if (camera !== null) {
      const moved = movedScene({ origin: made.origin, faces }, camera, cut)
      const shownOf = keeps === null && ground === null ? moved : movedScene({ origin: made.origin, faces: filled }, camera, null)
      return {
        space: perspectiveSpace({ lines: [], moved: shownOf, faces: { origin: made.origin, faces: filled } }, camera),
        draw: (show) => pictureLines(moved, crate.lines(moved.scene, movedAsk(moved, show))),
      }
    }
    const at: ViewScene = { scene: laid(faces.map(lifted), made.origin, frame), frame }
    const fill: ViewScene = keeps === null && ground === null ? at : { scene: laid(filled, made.origin, frame), frame }
    return {
      space: parallelSpace(plan, section!, fill),
      draw: (show) => {
        const base = viewAsk(plan, section!, at, show)
        const extra = floorCut(view, plan, made.origin, at.frame)
        return viewLines(plan, section!, at, crate.lines(at.scene, extra === null ? base : { ...base, cut: extra }))
      },
    }
  }

  const bare = spaceOf(building)
  const bareFaces = facesOn(bare.space)
  const bareShown = shownRegions(bareFaces)
  const bareLines = ask.labels === false ? null : bare.draw()
  const labels = bareLines === null ? [] : roomLabels(plan, bareFaces, bareShown, perMillimetre, said, bareLines)

  // Figures whose cards come near a name are left out.
  let kept = cards
  if (settings !== null && cards.length > 0) {
    const boxes = new Map<string, Box>()
    for (const card of cards) {
      const points = card.rings.flat().map((p) => bare.space.planOnDrawing(lifted({ ...card, rings: [[p]] }).rings[0]![0]!)).filter((p): p is Point => p !== null)
      if (points.length === 0) continue
      const b: Box = [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))]
      const had = boxes.get(card.part)
      boxes.set(card.part, had === undefined ? b : [Math.min(had[0], b[0]), Math.min(had[1], b[1]), Math.max(had[2], b[2]), Math.max(had[3], b[3])])
    }
    const { dropped } = yieldFigures(
      [...boxes].map(([part, box]) => ({ part, box, slide: 0 })),
      labels.map((l) => l.box),
      FIGURE_CLEAR * perMillimetre
    )
    if (dropped.length > 0) said.push({ code: 'lines/figure-left-out', values: { count: dropped.length, why: 'names' } })
    kept = cards.filter((c) => !dropped.includes(c.part))
  }

  const final = kept.length === 0 ? bare : spaceOf([...building, ...kept])
  const treatment = settings?.treatment ?? null
  // Lines a Line figure stands in front of run through it: asked hidden, kept where only figures hide them.
  const show: readonly LineShow[] | undefined = treatment === 'line' && kept.length > 0 ? ['outline', 'crease', 'border', 'material', 'crossing', 'cut', 'shadow', 'glazing', 'hidden'] : undefined
  let lines = final === bare && show === undefined && bareLines !== null ? bareLines : final.draw(show)
  if (show !== undefined) {
    lines = lines.filter((l) => l.kind !== 'hidden' || (l.hiddenBy.length > 0 && l.hiddenBy.every((h) => h.startsWith('figure/')))).map((l) => (l.kind === 'hidden' ? { ...l, kind: 'outline' as const, qi: 0, hiddenBy: [] } : l))
  }
  if (treatment === 'tone') lines = lines.filter((l) => l.part.floor !== 'figure')
  const joined = joinedCuts(lines, cutsStructure)
  const weighed = bandedWeights(joined, perspective ? 'axonometric' : set!.kind === 'section' ? 'section' : 'axonometric')

  const faces = kept.length === 0 ? bareFaces : facesOn(final.space)
  const shown = kept.length === 0 ? bareShown : shownRegions(faces)
  const fills: DrawingFill[] = []
  // The cut's poché: each part's section through the faces, where the cut keeps a half; else the cut lines chained.
  const poche = keeps === null ? cutPoche(joined) : sectionRegions([...building, ...kept].map(lifted), keeps, final.space)
  for (const [part, region] of poche) fills.push({ part, kind: 'cut', of: part.split('/')[1] ?? null, region, face: null })
  if (ask.sun != null) {
    const shadows: Shadow[] = sunShadows(final.space, faces, shown, [...kept3D([...building, ...kept].map(lifted)), ...grounded], ask.sun)
    const at = new Map(faces.map((face, i) => [face.index, i]))
    for (const s of shadows) fills.push({ part: s.part, kind: s.kind === 'cast' ? 'shadow' : 'shade', of: null, region: s.region, face: at.get(s.index) ?? null })
  }
  const uses = new Map(plan.rooms.map((r) => [`${r.floor ?? ''}/floor/${r.id}`, r.use ?? null]))
  faces.forEach((face, i) => {
    const region = shown[i]!
    if (region.length === 0) return
    if (face.kind === 'figure' && treatment !== 'line') fills.push({ part: face.part, kind: 'figure', of: treatment, region, face: i })
    const use = uses.get(face.part)
    if (face.kind === 'floor' && use != null) fills.push({ part: face.part, kind: 'tone', of: use, region, face: i })
  })

  const guides = view.kind === 'exploded' ? explodedGuides(building, lifts, final.space, faces, shown) : []
  const frameBox: Box | null = camera === null ? null : [-0.5, -cameraAxes(camera).tall / 2, 0.5, cameraAxes(camera).tall / 2]
  // A perspective's fills, like its lines, end at its frame: the faces were cut to a wider pyramid.
  const framedFills = frameBox === null ? fills : fills.flatMap((fill) => {
    const region = inBox(fill.region, frameBox)
    return region.length === 0 ? [] : [{ ...fill, region }]
  })
  const framedShown = frameBox === null ? shown : shown.map((region) => inBox(region, frameBox))
  return {
    view,
    perMillimetre,
    scale: perspective ? null : `1:${scale}`,
    frame: frameBox,
    lines: weighed,
    fills: framedFills,
    faces,
    shown: framedShown,
    guides,
    labels,
    figures: { kept: [...new Set(kept.map((c) => c.part))], treatment },
    said,
    origin: made.origin,
    toDrawing: (p) => final.space.planOnDrawing(p),
  }
}

/** A half-space of the faces' metres: what lies along `toward` from `point` is kept. */
interface Half {
  readonly point: V
  readonly toward: V
}

/** What a view's cut keeps, in the faces' metres from the origin; null for a view with no cut. */
function keptHalf(plan: FloorPlan, view: Drawing3DView, section: SetView | null, cut: PerspectiveCut | null, origin: Vec3): Half | null {
  if (cut !== null) return { point: [cut.point[0] - origin[0], cut.point[1] - origin[1], cut.point[2] - origin[2]], toward: cut.toward }
  if (section?.kind === 'section') {
    const f = sectionFrame(section.line)
    return { point: [f.start.x - origin[0], f.start.y - origin[1], 0], toward: [f.look.x, f.look.y, 0] }
  }
  if ((view.kind === 'axonometric' || view.kind === 'worms-eye') && view.floor !== undefined) {
    const level = floorElevations(withPatterns(plan)).floors.get(view.floor)?.floorLevel ?? 0
    const height = level + (view.cutHeight ?? limit('planCutHeight')) - origin[2]
    return { point: [0, 0, height], toward: view.kind === 'worms-eye' ? [0, 0, 1] : [0, 0, -1] }
  }
  return null
}

/**
 * Each part's section by a cut's plane, on the drawing: every face of the part meets the plane in
 * segments (where its rings cross it, paired along the line by the even-odd rule), and the
 * segments of a closed part chain into the rings of its section. Each crossing is worked from
 * the edge's ends in one order whichever face it is met from, so the faces that share the edge
 * give the same point and the rings close.
 */
function sectionRegions(faces: readonly MetreFace[], half: Half, space: Space): Map<string, Region> {
  const n = unit(half.toward)
  const level = dot(n, half.point)
  const side = (p: V): number => {
    const d = dot(n, p) - level
    // A point on the plane is taken on the kept side, so an edge lying in it is met once.
    return d === 0 ? 1e-300 : d
  }
  const byPart = new Map<string, Point[][]>()
  for (const face of faces) {
    const crossings: V[] = []
    for (const ring of face.rings) {
      for (let i = 0; i < ring.length; i++) {
        const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!]
        const [p, q] = a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] <= b[2]))) ? [a, b] : [b, a]
        const [sp, sq] = [side(p), side(q)]
        if (sp > 0 === sq > 0) continue
        const t = sp / (sp - sq)
        crossings.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])])
      }
    }
    if (crossings.length < 2) continue
    // Along the line where the face's plane meets the cut's.
    const along = crossings[crossings.length - 1]!
    const way: V = [along[0] - crossings[0]![0], along[1] - crossings[0]![1], along[2] - crossings[0]![2]]
    const sorted = crossings.map((c) => ({ c, t: dot(c, way) })).sort((x, y) => x.t - y.t)
    for (let i = 0; i + 1 < sorted.length; i += 2) {
      const a = space.planOnDrawing(sorted[i]!.c)
      const b = space.planOnDrawing(sorted[i + 1]!.c)
      if (a === null || b === null) continue
      byPart.set(face.part, [...(byPart.get(face.part) ?? []), [a, b]])
    }
  }
  const out = new Map<string, Region>()
  for (const [part, pieces] of [...byPart].sort(([a], [b]) => compareIds(a, b))) {
    const region = evenOdd(chainRings(pieces))
    if (region.length > 0) out.set(part, region)
  }
  return out
}

/** A face cut to what a half-space keeps: its pieces. */
function cutFace(face: MetreFace, half: Half): MetreFace[] {
  const n = half.toward
  return clipFace(face.rings, [{ n, k: -dot(n, half.point) }]).map((rings) => ({ ...face, rings }))
}

/** The set view a parallel 3D drawing is asked as, its cut aside; null for a perspective. */
function parallelView(view: Drawing3DView): SetView | null {
  switch (view.kind) {
    case 'axonometric':
      return { kind: 'axonometric', ...(view.bearing === undefined ? {} : { bearing: view.bearing }), ...(view.down === undefined ? {} : { down: view.down }) }
    case 'worms-eye':
      return { kind: 'axonometric', ...(view.bearing === undefined ? {} : { bearing: view.bearing }), down: -(view.up ?? 35.264389682754654) }
    case 'exploded':
      return { kind: 'axonometric', ...(view.bearing === undefined ? {} : { bearing: view.bearing }), ...(view.down === undefined ? {} : { down: view.down }) }
    case 'perspective':
    case 'section-perspective':
      return null
    default:
      return view
  }
}

/** The way a parallel view looks, on the plan. */
function setLook(plan: FloorPlan, set: SetView): V {
  const at = { scene: { origin: [0, 0, 0] } } as unknown as ViewScene
  const ask = viewAsk(plan, set, { ...at, frame: { along: [1, 0], shift: [0, 0] } })
  return unit(ask.camera.direction as V)
}

/** An axonometric's or a worm's-eye view's cut, when a floor is named: below the cut kept for an axonometric, above it for a worm's eye. */
function floorCut(view: Drawing3DView, plan: FloorPlan, origin: Vec3, frame: LineFrame): { readonly point: Vec3; readonly toward: Vec3 } | null {
  if ((view.kind !== 'axonometric' && view.kind !== 'worms-eye') || view.floor === undefined) return null
  const level = floorElevations(withPatterns(plan)).floors.get(view.floor)?.floorLevel ?? 0
  const height = level + (view.cutHeight ?? limit('planCutHeight')) - origin[2]
  const point = toFrame(frame, [0, 0, height])
  return { point: [point[0] + 0, point[1] + 0, point[2]], toward: view.kind === 'worms-eye' ? [0, 0, 1] : [0, 0, -1] }
}

/**
 * Rooms' names, each anchored inside the largest piece of its floor the drawing shows (its pole
 * of inaccessibility, the point farthest from the piece's edges), names first; a room whose floor
 * shows less than a name's height square is left out, and counted.
 */
/** Boxes along lines, each over a piece no longer than `step`, so a slanting line covers no more than its own path. */
function lineBoxes(lines: readonly ViewLine[], step: number): Box[] {
  const out: Box[] = []
  for (const line of lines)
    for (let i = 1; i < line.points.length; i++) {
      const a = line.points[i - 1]!
      const b = line.points[i]!
      const pieces = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
      for (let k = 0; k < pieces; k++) {
        const p = [a[0] + ((b[0] - a[0]) * k) / pieces, a[1] + ((b[1] - a[1]) * k) / pieces]
        const q = [a[0] + ((b[0] - a[0]) * (k + 1)) / pieces, a[1] + ((b[1] - a[1]) * (k + 1)) / pieces]
        out.push([Math.min(p[0]!, q[0]!), Math.min(p[1]!, q[1]!), Math.max(p[0]!, q[0]!), Math.max(p[1]!, q[1]!)])
      }
    }
  return out
}

function roomLabels(plan: FloorPlan, faces: readonly FaceOn[], shown: readonly Region[], perMillimetre: number, said: DrawingSaid[], lines: readonly ViewLine[]): DrawingLabel[] {
  const height = NAME_HEIGHT * perMillimetre
  // A room seen only through glass is not named: what glass covers is taken off its floor.
  const glass = faces.flatMap((face, i) => (face.kind === 'glass' ? shown[i]! : []))
  const floorsShown = new Map<string, Region[]>()
  faces.forEach((face, i) => {
    if (face.kind === 'floor') floorsShown.set(face.part, [...(floorsShown.get(face.part) ?? []), without(shown[i]!, glass)])
  })
  const asks: { id: string; text: string; anchor: Point; width: number; height: number }[] = []
  // A room the drawing shows none of is hidden, not left out; one it shows too little of to name is.
  let small = 0
  let hidden = 0
  for (const room of plan.rooms) {
    const part = `${room.floor ?? ''}/floor/${room.id}`
    const pieces = (floorsShown.get(part) ?? []).flat()
    const largest = pieces.map((polygon) => ({ polygon, area: regionArea([polygon]) })).sort((a, b) => b.area - a.area)[0]
    if (largest === undefined || largest.area === 0) {
      hidden++
      continue
    }
    if (largest.area < height * height) {
      small++
      continue
    }
    const [outer, ...holes] = largest.polygon.map((ring) => ring.map(([x, y]) => ({ x, y })))
    const inner = poleOfInaccessibility(outer!, height / 10, holes).point
    const text = room.name ?? room.id
    asks.push({ id: part, text, anchor: [inner.x, inner.y], width: text.length * LETTER * height, height })
  }
  if (small > 0) said.push({ code: 'lines/names-left-out', values: { count: small, hidden } })
  // The drawing's lines are obstacles: a name sits clear of them where it can.
  const obstacles = lineBoxes(lines, height)
  const { placed } = placeLabels(asks, { gap: LABEL_GAP * perMillimetre, leader: LABEL_LEADER * perMillimetre, obstacles })
  return placed.map((p, i) => ({ ...p, text: asks[i]!.text, anchor: asks[i]!.anchor }))
}

/** A region less others, on whole micrometres; the region as it is when the clipping cannot take it. */
function without(region: Region, others: Region): Region {
  if (region.length === 0 || others.length === 0) return region
  const um = (r: Region) => r.map((polygon) => polygon.map((ring) => ring.map((p): [number, number] => [Math.round(p[0] * 1e6), Math.round(p[1] * 1e6)])))
  try {
    return polygonClipping.difference(um(region), ...um(others).map((p) => [p])).map((polygon) => polygon.map((ring) => ring.map((p): Point => [p[0] / 1e6, p[1] / 1e6])))
  } catch {
    return region
  }
}

/** An exploded view's guides: from each floor's corners down to the same corners on the floor below, as lifted. */
function explodedGuides(building: readonly MetreFace[], lifts: Lift, space: Space, faces: readonly FaceOn[], shown: readonly Region[]): [Point, Point][] {
  const order = [...lifts.entries()].filter(([id]) => id !== ROOF).sort((a, b) => a[1] - b[1]).map(([id]) => id)
  const out: [Point, Point][] = []
  for (let i = 1; i < order.length; i++) {
    const upper = order[i]!
    const lower = order[i - 1]!
    const own = building.filter((f) => floorOf(f.part) === upper && f.kind !== 'roof').flatMap((f) => f.rings.flat())
    if (own.length === 0) continue
    // Where the floor sat on the one below, and where it is lifted to, at each outer corner.
    const bottom = Math.min(...own.map((p) => p[2]))
    for (const [x, y] of hullOf(own.map((p): [number, number] => [p[0], p[1]]))) {
      const from: P3 = [x, y, bottom + (lifts.get(lower) ?? 0)]
      const to: P3 = [x, y, bottom + (lifts.get(upper) ?? 0)]
      out.push(...seenRuns(from, to, space, faces, shown))
    }
  }
  return out
}

/** How many points along a guide are tried for whether a nearer face covers them. */
const GUIDE_STEPS = 120

/** The runs of a line in the plan's metres that no face the drawing shows stands in front of, on the drawing. */
function seenRuns(from: P3, to: P3, space: Space, faces: readonly FaceOn[], shown: readonly Region[]): [Point, Point][] {
  const runs: [Point, Point][] = []
  let start: Point | null = null
  let last: Point | null = null
  for (let k = 0; k <= GUIDE_STEPS; k++) {
    const t = k / GUIDE_STEPS
    const p: P3 = [from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1]), from[2] + t * (to[2] - from[2])]
    const q = space.planOnDrawing(p)
    const depth = space.planDepth(p)
    const hidden = q === null || faces.some((face, i) => face.kind !== 'glass' && face.kind !== 'ground' && face.plane[0] * q[0] + face.plane[1] * q[1] + face.plane[2] < depth - 1e-4 && inRegion(shown[i]!, q))
    if (!hidden) {
      start ??= q
      last = q
    } else {
      if (start !== null && last !== null && start !== last) runs.push([start, last])
      start = null
      last = null
    }
  }
  if (start !== null && last !== null && start !== last) runs.push([start, last])
  return runs
}

/** The parts whose lines take no depth tier of their own: an opening's, a figure's. */
const UNTIERED: ReadonlySet<string> = new Set(['frame', 'leaf', 'glass', 'window', 'door', 'sill', 'sash', 'head'])

/**
 * The lines weighed with depth tiers in bands over the drawing's own depth: the nearest third,
 * the middle third, the farthest. Depth in a 3D view runs on without the few planes of a facade,
 * so planes cannot be clustered into tiers as an elevation's are.
 */
function bandedWeights(lines: readonly ViewLine[], view: SetView['kind']): WeighedLine[] {
  const depths = lines.filter((l) => l.kind !== 'cut' && l.kind !== 'hidden' && l.part.floor !== 'figure' && !UNTIERED.has(l.part.kind)).map((l) => l.depth)
  const near = depths.length === 0 ? 0 : Math.min(...depths)
  const far = depths.length === 0 ? 0 : Math.max(...depths)
  const span = far - near
  return lines.map((line) => {
    const tier = (span <= 0 ? 0 : Math.max(0, Math.min(2, Math.floor((3 * (line.depth - near)) / span)))) as 0 | 1 | 2
    return { ...line, tier, ...weighLine(line, view, tier) }
  })
}

/** A region cut to a box: left, bottom, right, top. */
function inBox(region: Region, box: Box): Region {
  if (region.length === 0) return []
  const um = (p: readonly number[]): [number, number] => [Math.round(p[0]! * 1e6), Math.round(p[1]! * 1e6)]
  const rect: [number, number][][] = [[um([box[0], box[1]]), um([box[2], box[1]]), um([box[2], box[3]]), um([box[0], box[3]]), um([box[0], box[1]])]]
  try {
    const cut = polygonClipping.intersection(region.map((polygon) => polygon.map((ring) => [...ring.map(um), um(ring[0]!)])), rect)
    return cut.map((polygon) => polygon.map((ring) => ring.slice(0, -1).map((p): Point => [p[0] / 1e6 + 0, p[1] / 1e6 + 0])))
  } catch {
    return []
  }
}

/** Whether a point lies inside a region, even-odd. */
function inRegion(region: Region, p: Point): boolean {
  let inside = false
  for (const polygon of region)
    for (const ring of polygon)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i]!
        const b = ring[j]!
        if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside
      }
  return inside
}
