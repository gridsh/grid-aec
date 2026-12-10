/**
 * The plan's line scene for one drawing: the building as `lineScene` makes it, with the plan's
 * items and its trees drawn at the level the drawing's scale (or, in a perspective, its distance)
 * calls for. See `level.ts` for the rule and `forms.ts` for the forms.
 *
 * Without a set of recipes this is all there is to proxy: the fixtures and furniture a plan
 * states, raised as blocks, and the trees a plan's site states. Each becomes faces of its own part
 * (`ground/item/I1`, `site/tree/T2`), so the lines drawn from it carry its id. An item a section
 * or a plan cut passes through is left as `lineScene` made it, the full shape, so the cut is true.
 */
import type { FloorPlan } from '../../types/floorplan'
import { buildScene, floorElevations, inIdOrder, nearOrigin, planFloors, planForFloor, siteScene, withPatterns } from '../../geometry'
import { materialOf } from '../../geometry/export/mesh'
import { compareIds, checkLineScene } from '../../picture/contracts/scene'
import type { LineAsk, LineFace, LineKind, LineScene, Vec3 } from '../../picture/contracts/scene'
import { lineScene, type LineSceneOptions } from '../scene'
import { bodyForms, boxOf, type Block, type Body, type Box } from './forms'
import { detailLevel, formAt, type DetailLevel } from './level'

/** What the level rule needs to know of a drawing. Every point is in metres from the line scene's origin. */
export interface Drawing {
  readonly kind: LineKind
  /** The scale as a denominator (100 is 1:100); null for a perspective. */
  readonly scale: number | null
  /** The cut of a section or a plan: objects it passes through are drawn fine. */
  readonly cut?: LineAsk['cut']
  /** Where the eye is, for a perspective. */
  readonly eye?: Vec3
  /** The lens's focal length in millimetres, for a perspective; 24 where it is left out. */
  readonly focalLength?: number
}

/** A drawing from what is asked of the line crate and the scale it is to be drawn at. */
export function drawingOf(ask: Pick<LineAsk, 'kind' | 'cut' | 'camera'>, scale: number | null): Drawing {
  return { kind: ask.kind, scale, cut: ask.cut, eye: ask.camera.position, focalLength: ask.camera.focalLength }
}

/** How wide a perspective's picture is taken to be on paper, in millimetres, to tell how small a form's errors may be. */
const PICTURE_WIDTH = 400
/** The sensor width a focal length is read against, as a camera of the contract reads it. */
const SENSOR = 36

/** The box's nearest distance from a point: 0 inside. */
function nearest(box: Box, eye: Vec3): number {
  const d = [0, 1, 2].map((k) => Math.max(box.low[k]! - eye[k]!, 0, eye[k]! - box.high[k]!))
  return Math.hypot(d[0]!, d[1]!, d[2]!)
}

/** Whether a cut passes through the box: its corners lie on both sides of the cut's plane. */
function cutThrough(box: Box, cut: NonNullable<LineAsk['cut']>): boolean {
  let [below, above] = [false, false]
  for (const x of [box.low[0], box.high[0]]) {
    for (const y of [box.low[1], box.high[1]]) {
      for (const z of [box.low[2], box.high[2]]) {
        const side = cut.toward[0] * (x - cut.point[0]) + cut.toward[1] * (y - cut.point[1]) + cut.toward[2] * (z - cut.point[2])
        if (side < 0) below = true
        if (side > 0) above = true
      }
    }
  }
  return below && above
}

/** The level a body is drawn at in a drawing, and the scale its forms are made for. */
export function levelOf(body: Pick<Body, 'blocks'>, drawing: Drawing): { level: DetailLevel; scale: number } {
  const box = boxOf(body)
  const size = Math.max(box.high[0] - box.low[0], box.high[1] - box.low[1], box.high[2] - box.low[2])
  const cut = drawing.cut != null && cutThrough(box, drawing.cut)
  const distance = drawing.eye === undefined ? undefined : nearest(box, drawing.eye)
  const level = detailLevel({ kind: drawing.kind, scale: drawing.scale, size, cut, ...(distance === undefined ? {} : { distance }) })
  // A perspective has no scale: its forms are made for the scale a picture of this width would show the object at.
  const scale = drawing.scale ?? Math.max(1, ((distance ?? 0) * SENSOR) / (drawing.focalLength ?? 24) / (PICTURE_WIDTH / 1000))
  return { level, scale }
}

/** One part in the order the contract keeps them: by id, then in the order made. */
function inPartOrder(faces: readonly LineFace[]): LineFace[] {
  return faces.map((face, i) => ({ face, i })).sort((a, b) => compareIds(a.face.part, b.face.part) || a.i - b.i).map(({ face }) => face)
}

/** The items of every floor asked for, each as a body. */
function itemBodies(plan: FloorPlan, floors: readonly string[], base: readonly LineFace[]): Body[] {
  const levels = floorElevations(plan).floors
  const made = new Map<string, LineFace>()
  for (const face of base) if (!made.has(face.part)) made.set(face.part, face)
  const bodies: Body[] = []
  for (const floor of floors) {
    const scene = buildScene(planForFloor(plan, floor))
    const lift = levels.get(floor)?.floorLevel ?? 0
    for (const item of scene.items ?? []) {
      const part = `${floor}/item/${item.id}`
      // Only an item the line scene has faces for is drawn again; its water, if any, stays as it was made.
      const own = made.get(part)
      if (own === undefined) continue
      const blocks: Block[] = item.blocks.filter((b) => b.water !== true).map((b) => ({ outline: b.outline.map((p) => [p.x, p.y] as const), bottom: b.bottom + lift, top: b.top + lift }))
      if (blocks.length > 0) bodies.push({ part, kind: own.kind, material: own.material, phase: own.phase, blocks })
    }
  }
  return bodies
}

/** The trees of the plan's site, each as a body: its trunk and its crown, in the frame of the scene. */
function treeBodies(plan: FloorPlan, at: readonly [number, number]): Body[] {
  let blocks: ReturnType<typeof siteScene>['blocks']
  try {
    blocks = siteScene(plan).blocks
  } catch {
    return []
  }
  const trees = new Map<string, Block[]>()
  for (const block of blocks) {
    if (block.kind !== 'trunk' && block.kind !== 'crown') continue
    const outline = block.outline.map((p) => [p.x - at[0], p.y - at[1]] as const)
    trees.set(block.id, [...(trees.get(block.id) ?? []), { outline, bottom: block.bottom, top: block.top, material: materialOf(block.kind === 'trunk' ? 'trunk' : 'planting') }])
  }
  return [...trees].map(([id, treeBlocks]) => ({ part: `site/tree/${id}`, kind: 'tree', material: null, phase: 'new' as const, blocks: treeBlocks }))
}

/**
 * The plan's line scene for a drawing: `lineScene`'s, with each item and each tree of the site
 * drawn in the form its level calls for. The result holds to the line scene's contract.
 */
export function lineSceneAt(stated: FloorPlan, drawing: Drawing, options: LineSceneOptions = {}): LineScene {
  const base = lineScene(stated, options)
  const plan = inIdOrder(withPatterns(stated))
  const moved = nearOrigin(plan)
  const floors = options.floors ?? planFloors(moved.plan).map((floor) => floor.id)
  const bodies = [...itemBodies(moved.plan, floors, base.faces), ...treeBodies(plan, moved.at)]
  const made = new Map<string, number>()
  for (const face of base.faces) made.set(face.part, (made.get(face.part) ?? 0) + 1)
  const redrawn = new Set<string>()
  const added: LineFace[] = []
  for (const body of bodies) {
    const { level, scale } = levelOf(body, drawing)
    const isTree = body.kind === 'tree'
    // An item at the fine level is what `lineScene` made; a tree has no faces yet, so it is made at every level.
    if (level === 'fine' && !isTree) continue
    const forms = bodyForms(body, scale, drawing.kind === 'plan' ? 'plan' : 'any')
    const form = formAt(forms, level)
    // A form with more faces than the full shape (parts turned across each other join in many corners) would draw more lines than it: the full shape stays.
    if (form.length > (isTree ? forms.fine.length : made.get(body.part) ?? Infinity)) {
      if (isTree) {
        redrawn.add(body.part)
        added.push(...forms.fine)
      }
      continue
    }
    redrawn.add(body.part)
    added.push(...form)
  }
  const kept = base.faces.filter((face) => !redrawn.has(face.part))
  return checkLineScene({ ...base, faces: inPartOrder([...kept, ...added]) })
}
