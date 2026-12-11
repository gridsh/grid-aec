/**
 * The construction set's views drawn by the line crate: a floor's plan, a side's elevation, a
 * section along a line and an axonometric, each asked of the crate in the building's own frame
 * and given back in the drawing's own coordinates, so labels, chains and level marks worked out
 * in TypeScript stand on the lines.
 *
 * - **Plan**: looking down, cut `planCutHeight` above the floor's level (or the height asked);
 *   x and y are the plan's, in metres.
 * - **Elevation**: one side of the building seen from outside, looking against the side's way
 *   (`north` is toward +y, as the facade names sides); `u` runs left to right as seen, the
 *   facade's `u`, and `z` is the height from the ground floor's floor level.
 * - **Section**: cut along a section's line, looking to its side (`sectionFrame`); x across the
 *   picture from the line's start as seen, the section's own x, and y the height.
 * - **Axonometric**: looking down at an angle from a bearing; paper in metres at 1:1.
 * - **Plan oblique**: the plan true to size and shape, each point drawn `ratio` times its height
 *   along `angle` degrees from the plan's x (45 and 1 by default); cut like a plan when a floor
 *   is named.
 * - **Elevation oblique**: a side true to size and shape, each point drawn `ratio` times its depth
 *   behind the side along `angle` degrees (45 and 0.5 by default), in the elevation's `u` and `z`.
 *
 * An oblique is a parallel view along the one direction its drawing does not see: the crate
 * hides along it exactly, as for an axonometric, and its paper is turned into the oblique's by
 * one linear map, which keeps every line straight and every conic arc a conic arc.
 *
 * The crate answers every seen line once, with its part, its kind (`outline`, `crease`, `border`,
 * `material`, `crossing`, `cut`, `glazing`, and `hidden` when asked), how deep it lies and
 * whether it is seen through glass. Each line keeps the part's id path (`ground/wall/W3`) and
 * reads it back as the plan's floor, kind and id.
 */
import type { FloorPlan } from '../../types/floorplan'
import type { LineAsk, LineScene, LineShow, Lines, Vec3 } from '../../picture/contracts/scene'
import { floorElevations, limit, sectionFrame, withPatterns, type SectionLine } from '../../geometry'
import { laidLineScene, type LineSceneOptions } from '../scene'
import type { LineFrame } from '../lay'
import { askInFrame, lineAsk, parallelCamera } from './ask'
import type { SyncLines } from './drawer'

/** A side of the building, as the facade names it: `north` is the side toward +y. */
export type ViewSide = 'north' | 'east' | 'south' | 'west'

/** A view of the construction set. */
export type SetView =
  | { readonly kind: 'plan'; readonly floor: string; readonly cutHeight?: number }
  | { readonly kind: 'elevation'; readonly side: ViewSide }
  | { readonly kind: 'section'; readonly line: SectionLine }
  | { readonly kind: 'axonometric'; readonly bearing?: number; readonly down?: number }
  | { readonly kind: 'plan-oblique'; readonly floor?: string; readonly cutHeight?: number; readonly angle?: number; readonly ratio?: number }
  | { readonly kind: 'elevation-oblique'; readonly side: ViewSide; readonly angle?: number; readonly ratio?: number }

/** The way each side lies from the building, on the plan. */
const SIDE_WAY: Readonly<Record<ViewSide, readonly [number, number]>> = {
  north: [0, 1],
  east: [1, 0],
  south: [0, -1],
  west: [-1, 0],
}

/** What a line's id path names: the floor (or `site`, `figure`), the kind of part and its id in the plan. */
export interface PartOf {
  readonly floor: string
  readonly kind: string
  readonly id: string
}

/** Reads an id path (`ground/wall/W3`) back as floor, kind and id; a figure's is `figure/<slot>`. */
export function partOf(path: string): PartOf {
  const [floor = '', kind = '', ...rest] = path.split('/')
  if (floor === 'figure') return { floor: 'figure', kind: 'figure', id: [kind, ...rest].join('/') }
  return { floor, kind, id: rest.join('/') }
}

/** A line of a view in the drawing's own coordinates, metres. */
export interface ViewLine {
  /** The part's id path, as the line scene names it. */
  readonly path: string
  readonly part: PartOf
  readonly kind: LineShow | 'figure'
  readonly points: readonly (readonly [number, number])[]
  /** How far it lies from the nearest line of the drawing, metres. */
  readonly depth: number
  readonly qi: number
  readonly hiddenBy: readonly string[]
  readonly behindGlass: boolean
}

/** A view drawn: its lines, and what it was asked from. */
export interface ViewDrawing {
  readonly view: SetView
  readonly lines: readonly ViewLine[]
  /** The ask as sent, in the scene's frame. */
  readonly ask: LineAsk
  /** The scene's frame, and its origin on the plan. */
  readonly frame: LineFrame
  readonly origin: Vec3
}

/** How far the camera stands off the building, metres: outside it, so nothing is behind the eye. */
const STAND_OFF = 1000

/** A line scene laid in the building's own frame, kept for the views drawn from it. */
export interface ViewScene {
  readonly scene: LineScene
  readonly frame: LineFrame
}

/** The plan's line scene for its views, in the building's own frame. */
export function viewScene(plan: FloorPlan, options: Omit<LineSceneOptions, 'frame'> = {}): ViewScene {
  return laidLineScene(plan, { ...options, frame: 'own' })
}

/** The paper's right and up, as plan vectors, for the views on an axis; null for an axonometric. */
interface Axes {
  readonly toward: Vec3
  readonly right: Vec3
  readonly up: Vec3
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: Vec3): Vec3 => {
  const l = Math.sqrt(dot(a, a))
  return [a[0] / l + 0, a[1] / l + 0, a[2] / l + 0]
}

/** A linear map of the paper, rows first: [[a, b], [c, d]] takes (x, y) to (a x + b y, c x + d y). */
type PaperMap = readonly [readonly [number, number], readonly [number, number]]

/** Where a view looks, its paper's axes on the plan, its cut, and for an oblique the map of its paper, in the plan's frame from the scene's origin. */
interface Aim {
  readonly axes: Axes
  readonly kind: LineAsk['kind']
  readonly cut: LineAsk['cut']
  readonly position: Vec3
  readonly offset: readonly [number, number]
  readonly map?: PaperMap
  /** For an oblique, the drawing's paper x and y as plan vectors: `x = paperX · p`, before the offset. */
  readonly paperX?: Vec3
  readonly paperY?: Vec3
}

const f32 = (v: Vec3): Vec3 => [Math.fround(v[0]), Math.fround(v[1]), Math.fround(v[2])]

/**
 * An oblique's aim: the drawing's paper is `x = p·right + o[0] p·toward`, `y = p·up + o[1]
 * p·toward`, so it is blind along `toward − o[0] right − o[1] up`, which the crate looks along;
 * the crate's own paper axes are worked out as it works them out, from the camera's numbers as
 * it reads them (32-bit), and the drawing's paper is mapped from them.
 */
function obliqueAim(base: Aim, o: readonly [number, number], origin: Vec3): Aim {
  const { right, up, toward } = base.axes
  const along: Vec3 = [toward[0] - o[0] * right[0] - o[1] * up[0], toward[1] - o[0] * right[1] - o[1] * up[1], toward[2] - o[0] * right[2] - o[1] * up[2]]
  const t = unit(f32(along))
  const r = unit(cross(t, f32(up)))
  const u = cross(r, t)
  const ax: Vec3 = [right[0] + o[0] * toward[0], right[1] + o[0] * toward[1], right[2] + o[0] * toward[2]]
  const ay: Vec3 = [up[0] + o[1] * toward[0], up[1] + o[1] * toward[1], up[2] + o[1] * toward[2]]
  return {
    axes: { toward: along, right, up },
    kind: 'axonometric',
    cut: base.cut,
    position: [-t[0] * STAND_OFF, -t[1] * STAND_OFF, -t[2] * STAND_OFF],
    offset: [dot(ax, origin), dot(ay, origin)],
    paperX: ax,
    paperY: ay,
    map: [
      [dot(ax, r), dot(ax, u)],
      [dot(ay, r), dot(ay, u)],
    ],
  }
}

function aimOf(plan: FloorPlan, view: SetView, origin: Vec3): Aim {
  const [ox, oy] = origin
  if (view.kind === 'plan-oblique') {
    const a = ((view.angle ?? 45) * Math.PI) / 180
    const k = view.ratio ?? 1
    const base = view.floor === undefined ? null : aimOf(plan, { kind: 'plan', floor: view.floor, ...(view.cutHeight === undefined ? {} : { cutHeight: view.cutHeight }) }, origin)
    // Looking down, a point's depth is minus its height: drawn `ratio` times its height along the angle.
    const axes: Axes = { toward: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] }
    return obliqueAim({ axes, kind: 'plan', cut: base?.cut ?? null, position: [0, 0, 0], offset: [0, 0] }, [-k * Math.cos(a), -k * Math.sin(a)], origin)
  }
  if (view.kind === 'elevation-oblique') {
    const a = ((view.angle ?? 45) * Math.PI) / 180
    const k = view.ratio ?? 0.5
    const base = aimOf(plan, { kind: 'elevation', side: view.side }, origin)
    return obliqueAim(base, [k * Math.cos(a), k * Math.sin(a)], origin)
  }
  if (view.kind === 'plan') {
    const level = floorElevations(withPatterns(plan)).floors.get(view.floor)?.floorLevel ?? 0
    const cut = level + (view.cutHeight ?? limit('planCutHeight'))
    return {
      axes: { toward: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] },
      kind: 'plan',
      cut: { point: [0, 0, cut], toward: [0, 0, -1] },
      position: [0, 0, cut + STAND_OFF],
      offset: [ox, oy],
    }
  }
  if (view.kind === 'elevation') {
    const [wx, wy] = SIDE_WAY[view.side]
    const toward: Vec3 = [-wx + 0, -wy + 0, 0]
    const right = cross(toward, [0, 0, 1])
    // u is the plan point's distance along `right`; the scene's points are the plan's less the origin.
    return { axes: { toward, right, up: [0, 0, 1] }, kind: 'elevation', cut: null, position: [wx * STAND_OFF, wy * STAND_OFF, 0], offset: [ox * right[0] + oy * right[1], 0] }
  }
  if (view.kind === 'section') {
    const frame = sectionFrame(view.line)
    const toward: Vec3 = [frame.look.x, frame.look.y, 0]
    const right = cross(toward, [0, 0, 1])
    const start: Vec3 = [frame.start.x - ox, frame.start.y - oy, 0]
    return {
      axes: { toward, right, up: [0, 0, 1] },
      kind: 'section',
      cut: { point: start, toward },
      position: [start[0] - toward[0] * STAND_OFF, start[1] - toward[1] * STAND_OFF, 0],
      // x = (p − start) · right, with p the plan point: the scene's point plus the origin.
      offset: [(ox - frame.start.x) * right[0] + (oy - frame.start.y) * right[1], 0],
    }
  }
  const bearing = ((view.bearing ?? 45) * Math.PI) / 180
  const down = ((view.down ?? 35.264389682754654) * Math.PI) / 180
  // The bearing is the way the eye looks on the plan, from +y clockwise, as a compass reads.
  const toward = unit([Math.sin(bearing) * Math.cos(down), Math.cos(bearing) * Math.cos(down), -Math.sin(down)])
  const right = unit(cross(toward, [0, 0, 1]))
  const up = cross(right, toward)
  return { axes: { toward, right, up }, kind: 'axonometric', cut: null, position: [-toward[0] * STAND_OFF, -toward[1] * STAND_OFF, -toward[2] * STAND_OFF], offset: [dot([ox, oy, 0], right), dot([ox, oy, 0], up)] }
}

/**
 * Where a point of the plan (metres) falls on a view's paper, as the view is defined, worked out
 * on its own: what the crate draws is checked against it.
 */
export function paperPoint(plan: FloorPlan, view: SetView, p: Vec3): readonly [number, number] {
  const aim = aimOf(plan, view, [0, 0, 0])
  const x = aim.paperX ?? aim.axes.right
  const y = aim.paperY ?? aim.axes.up
  return [dot(x, p) + aim.offset[0], dot(y, p) + aim.offset[1]]
}

/**
 * How a view puts the scene's points on its own coordinates: a scene point `p` (whole
 * micrometres, in the scene's frame) falls at `(map · (p·right, p·up)) / 10⁶ + offset`, and lies
 * `p·toward / 10⁶` metres along the view. `right`, `up` and `toward` are unit vectors in the
 * scene's frame; `map` is the identity but for an oblique.
 */
export interface ViewProjection {
  readonly right: Vec3
  readonly up: Vec3
  readonly toward: Vec3
  readonly map: PaperMap
  readonly offset: readonly [number, number]
}

/** The projection of a view, as the crate's answer is placed by `viewLines`. */
export function viewProjection(plan: FloorPlan, view: SetView, at: ViewScene): ViewProjection {
  const aim = aimOf(plan, view, at.scene.origin)
  // The crate's own paper axes, from the camera as it reads it (32-bit), turned into the frame.
  const ask = viewAsk(plan, view, at)
  const t = unit(f32(ask.camera.direction))
  const r = unit(cross(t, f32(ask.camera.up)))
  const u = cross(r, t)
  return {
    right: r,
    up: u,
    toward: t,
    map: aim.map ?? [
      [1, 0],
      [0, 1],
    ],
    offset: aim.offset,
  }
}

/** The ask for a view, in the scene's frame. */
export function viewAsk(plan: FloorPlan, view: SetView, at: ViewScene, show?: readonly LineShow[]): LineAsk {
  const aim = aimOf(plan, view, at.scene.origin)
  const camera = parallelCamera(aim.position, aim.axes.toward, aim.axes.up)
  return askInFrame(lineAsk(aim.kind, camera, aim.cut, show), at.frame)
}

/** The crate's answer in the view's own coordinates: millimetres at 1:1 to metres, moved by the view's offset. */
export function viewLines(plan: FloorPlan, view: SetView, at: ViewScene, lines: Lines): ViewLine[] {
  const { offset, map } = aimOf(plan, view, at.scene.origin)
  const nearest = lines.lines.reduce((m, l) => Math.min(m, l.depth), Infinity)
  const on = map === undefined ? (x: number, y: number) => [x, y] as const : (x: number, y: number) => [map[0][0] * x + map[0][1] * y, map[1][0] * x + map[1][1] * y] as const
  return lines.lines.map((line) => ({
    path: line.part,
    part: partOf(line.part),
    kind: line.kind,
    points: line.points.map((p) => {
      const [x, y] = on(p[0] / 1000, p[1] / 1000)
      return [x + offset[0] + 0, y + offset[1] + 0] as const
    }),
    depth: (line.depth - nearest) / 1000 + 0,
    qi: line.qi,
    hiddenBy: line.hiddenBy,
    behindGlass: line.behindGlass,
  }))
}

/** One view of the plan, drawn by the crate. */
export function drawView(plan: FloorPlan, view: SetView, crate: SyncLines, options: { readonly scene?: ViewScene; readonly show?: readonly LineShow[] } = {}): ViewDrawing {
  const at = options.scene ?? viewScene(plan)
  const ask = viewAsk(plan, view, at, options.show)
  const answer = crate.lines(at.scene, ask)
  return { view, lines: viewLines(plan, view, at, answer), ask, frame: at.frame, origin: at.scene.origin }
}
