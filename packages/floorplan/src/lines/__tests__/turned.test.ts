/**
 * A building turned on its site draws the lines it draws on the axes.
 *
 * Three ways of turning a fixture building by 17.3°, 30°, 45° and 63.1°:
 *
 * - **Its faces**, in metres, turned about the middle of their box after they are made. Laid in
 *   its own frame, each of the ten buildings must be the unturned one moved by whole
 *   micrometres: every face exactly flat, every touch exact.
 * - **Its faces turned and every point rounded** to the micrometre, as a scene laid on the plan
 *   and then turned would be: each point up to 0.7 µm off where the turn puts it.
 * - **Its plan**: each wall's ends turned about the middle of the walls, kept at full precision
 *   and, as Grid's own edits keep them, to the micrometre. Grid then works out the mitres, reveals
 *   and roofs in the turned numbers, which leaves the walls some 10⁻⁷ of a radian off square.
 *   The three fixtures whose roofs are set by the compass (a ridge's run, a high side) are left
 *   out: their roofs change when the plan turns.
 *
 * With the line crate's file named (GRID_LINES_WASM), the turned and the unturned building are
 * drawn in a plan cut 1.2 m up, the front elevation, a section across the middle, an
 * axonometric and the axonometric with its hidden lines, and the seen lines are compared within
 * 10 µm, kind left aside: none is lost and none added.
 *
 * Laid in the plan's frame instead, the same turned faces round to points off their planes; that
 * is what the frame is for, and the last test shows it.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import type { LineFace, LineScene, Lines } from '../../picture/contracts/scene'
import { LINE_SCENE_CONTRACT, LINE_SCENE_VERSION, compareIds } from '../../picture/contracts/scene'
import { lineSceneFaces } from '../scene'
import { PLAN_FRAME, isFlat, layFaces, ownFrame, type MetreFace, type P3 } from '../lay'
import { askInFrame, lineAsk, parallelCamera } from '../views/ask'
import { REQUIRED, WASM, wasmLines } from './wasm'

const ROOT = resolve(__dirname, '../../../../..')
const PLANS = join(ROOT, 'packages/viewer/fixtures/drawings')
const plans = readdirSync(PLANS)
  .filter((name) => name.endsWith('.plan.json'))
  .sort()
  .map((name) => ({ name: name.replace(/\.plan\.json$/, ''), plan: parseFloorPlan(JSON.parse(readFileSync(join(PLANS, name), 'utf8'))) }))

const ANGLES = [17.3, 30, 45, 63.1]

/** The plan with every wall's ends (and a curved wall's centre) turned about the middle of the walls' box, to the micrometre when asked. */
function turnedPlan(plan: FloorPlan, degrees: number, toMicrometres: boolean): FloorPlan {
  const ends = plan.walls.flatMap((w) => [w.start, w.end])
  const mx = (Math.min(...ends.map((p) => p[0])) + Math.max(...ends.map((p) => p[0]))) / 2
  const my = (Math.min(...ends.map((p) => p[1])) + Math.max(...ends.map((p) => p[1]))) / 2
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  const kept = (v: number): number => (toMicrometres ? Math.round(v * 1e6) / 1e6 : v)
  const turn = (p: readonly [number, number]): [number, number] => [kept(mx + c * (p[0] - mx) - s * (p[1] - my)), kept(my + s * (p[0] - mx) + c * (p[1] - my))]
  return { ...plan, walls: plan.walls.map((w) => ({ ...w, start: turn(w.start), end: turn(w.end), ...(w.arc === undefined ? {} : { arc: { ...w.arc, centre: turn(w.arc.centre) } }) })) }
}

/** Whether a fixture's roof is set by the compass, so that it changes when the plan turns. */
const roofByCompass = (plan: FloorPlan): boolean => (plan.floors ?? []).some((f) => f.roof?.ridgeRuns !== undefined || f.roof?.highSide !== undefined)

/** The faces turned about the middle of their box by `degrees`, counter-clockwise seen from above. */
function turned(faces: readonly MetreFace[], degrees: number): MetreFace[] {
  const points = faces.flatMap((f) => f.rings.flat())
  const mx = (Math.min(...points.map((p) => p[0])) + Math.max(...points.map((p) => p[0]))) / 2
  const my = (Math.min(...points.map((p) => p[1])) + Math.max(...points.map((p) => p[1]))) / 2
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  const turn = (p: P3): P3 => [mx + c * (p[0] - mx) - s * (p[1] - my), my + s * (p[0] - mx) + c * (p[1] - my), p[2]]
  return faces.map((f) => ({ ...f, rings: f.rings.map((ring) => ring.map(turn)) }))
}

const scene = (faces: readonly LineFace[]): LineScene => ({ contract: LINE_SCENE_CONTRACT, version: LINE_SCENE_VERSION, origin: [0, 0, 0], faces: [...faces].sort((a, b) => compareIds(a.part, b.part)), curves: [] })

/** The one whole-micrometre move that takes every point of `a` onto `b`'s, or null. */
function moveBetween(a: readonly LineFace[], b: readonly LineFace[]): [number, number, number] | null {
  if (a.length !== b.length || a.length === 0) return null
  const p = a[0]!.rings[0]![0]!
  const q = b[0]!.rings[0]![0]!
  const t: [number, number, number] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  for (let i = 0; i < a.length; i++) {
    const [fa, fb] = [a[i]!, b[i]!]
    if (fa.part !== fb.part || fa.rings.length !== fb.rings.length) return null
    for (let r = 0; r < fa.rings.length; r++) {
      const [ra, rb] = [fa.rings[r]!, fb.rings[r]!]
      if (ra.length !== rb.length) return null
      for (let k = 0; k < ra.length; k++) if (ra[k]![0] + t[0] !== rb[k]![0] || ra[k]![1] + t[1] !== rb[k]![1] || ra[k]![2] + t[2] !== rb[k]![2]) return null
    }
  }
  return t
}

/**
 * The five views, from the unturned building's box, moved by `t` micrometres with the building.
 * The section is cut half a millimetre off the middle, so no face of a building set out in
 * millimetres lies in its plane: the cut's point is sent as a 32-bit number, which holds a
 * place only to about a micrometre, and a face that close to the plane would be cut or not by
 * that alone.
 */
function views(faces: readonly LineFace[], t: readonly [number, number, number] = [0, 0, 0]) {
  const points = faces.flatMap((f) => f.rings.flat())
  const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]! / 1e6)) + t[k]! / 1e6)
  const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]! / 1e6)) + t[k]! / 1e6)
  const m = [0, 1, 2].map((k) => (Math.round(((Math.min(...points.map((p) => p[k]!)) + Math.max(...points.map((p) => p[k]!))) / 2000)) + 0.5) / 1000 + t[k]! / 1e6) as [number, number, number]
  const up: P3 = [0, 0, 1]
  const axo = parallelCamera([m[0] - 60, m[1] - 48, m[2] + 64], [0.6, 0.48, -0.64], up)
  return [
    ['plan', lineAsk('plan', parallelCamera([m[0], m[1], hi[2]! + 50], [0, 0, -1], [0, 1, 0]), { point: [m[0], m[1], 1.2], toward: [0, 0, -1] })],
    ['front', lineAsk('elevation', parallelCamera([m[0], lo[1]! - 50, m[2]], [0, 1, 0], up), null)],
    ['section', lineAsk('section', parallelCamera([lo[0]! - 50, m[1], m[2]], [1, 0, 0], up), { point: m, toward: [1, 0, 0] })],
    ['axonometric', lineAsk('axonometric', axo, null)],
    ['hidden', lineAsk('axonometric', axo, null, ['outline', 'crease', 'border', 'material', 'crossing', 'cut', 'glazing', 'hidden'])],
  ] as const
}

type Segment = readonly [number, number, number, number]

/** The seen lines' straight pieces on paper, millimetres, moved by `dx`, `dy`. */
function seen(lines: Lines, dx = 0, dy = 0): Segment[] {
  const out: Segment[] = []
  for (const line of lines.lines) {
    if (line.qi !== 0 || line.kind === 'hidden') continue
    for (let k = 1; k < line.points.length; k++) {
      const [a, b] = [line.points[k - 1]!, line.points[k]!]
      out.push([a[0] + dx, a[1] + dy, b[0] + dx, b[1] + dy])
    }
  }
  return out
}

/** How much of `from`'s length, in millimetres, no line of `to` covers within `near` millimetres. */
function uncovered(from: readonly Segment[], to: readonly Segment[], near: number): number {
  const CELL = 50
  const cells = new Map<string, Segment[]>()
  for (const s of to) {
    // Each piece in every cell its box, widened by `near`, reaches: a point just across a cell's side is still found.
    const [x0, x1] = [Math.floor((Math.min(s[0], s[2]) - near) / CELL), Math.floor((Math.max(s[0], s[2]) + near) / CELL)]
    const [y0, y1] = [Math.floor((Math.min(s[1], s[3]) - near) / CELL), Math.floor((Math.max(s[1], s[3]) + near) / CELL)]
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) cells.set(`${x},${y}`, [...(cells.get(`${x},${y}`) ?? []), s])
  }
  const distance = (px: number, py: number, s: Segment): number => {
    const [ux, uy] = [s[2] - s[0], s[3] - s[1]]
    const l = ux * ux + uy * uy
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((px - s[0]) * ux + (py - s[1]) * uy) / l))
    return Math.hypot(px - s[0] - t * ux, py - s[1] - t * uy)
  }
  let lost = 0
  const STEP = 1
  for (const s of from) {
    const length = Math.hypot(s[2] - s[0], s[3] - s[1])
    const n = Math.max(1, Math.ceil(length / STEP))
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      const [px, py] = [s[0] + t * (s[2] - s[0]), s[1] + t * (s[3] - s[1])]
      const near2 = cells.get(`${Math.floor(px / CELL)},${Math.floor(py / CELL)}`) ?? []
      if (!near2.some((o) => distance(px, py, o) <= near)) lost += length / n
    }
  }
  return lost
}

/** The least corner of the faces' box, in micrometres. */
function box(faces: readonly LineFace[]): [number, number, number] {
  const points = faces.flatMap((f) => f.rings.flat())
  return [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]!))) as [number, number, number]
}

/**
 * Draws `plain` and `laid` in the five views, `laid`'s moved by `t` micrometres with it, and
 * expects the same seen lines on the paper, moved back: none lost, none added. The number of
 * views compared.
 */
function compareViews(crate: ReturnType<typeof wasmLines>, label: string, plain: readonly LineFace[], laid: readonly LineFace[], t: readonly [number, number, number]): number {
  const drawnPlain = views(plain).map(([view, ask]) => [view, crate.lines(scene(plain), ask)] as const)
  let compared = 0
  views(plain, t).forEach(([view, ask], i) => {
    const lines = crate.lines(scene(laid), ask)
    // The camera moved with the box, so the paper moved by the camera's move across it.
    const right = view === 'plan' ? [1, 0, 0] : view === 'front' ? [1, 0, 0] : view === 'section' ? [0, -1, 0] : null
    const before = seen(drawnPlain[i]![1])
    let after: Segment[]
    if (right === null) {
      // The axonometric's paper: the move seen along the camera, from the plain drawing's lines.
      const r = [0.48, -0.6, 0].map((v) => v / Math.hypot(0.48, 0.6))
      const toward = [0.6, 0.48, -0.64]
      const u = [r[1]! * toward[2]! - r[2]! * toward[1]!, r[2]! * toward[0]! - r[0]! * toward[2]!, r[0]! * toward[1]! - r[1]! * toward[0]!]
      const dx = (t[0] * r[0]! + t[1] * r[1]! + t[2] * r[2]!) / 1000
      const dy = (t[0] * u[0]! + t[1] * u[1]! + t[2] * u[2]!) / 1000
      after = seen(lines, -dx, -dy)
    } else {
      const up = view === 'plan' ? [0, 1, 0] : [0, 0, 1]
      after = seen(lines, -(t[0] * right[0]! + t[1] * right[1]! + t[2] * right[2]!) / 1000, -(t[0] * up[0]! + t[1] * up[1]! + t[2] * up[2]!) / 1000)
    }
    expect.soft(uncovered(before, after, 0.01), `${label} ${view}: lost`).toBe(0)
    expect.soft(uncovered(after, before, 0.01), `${label} ${view}: added`).toBe(0)
    compared++
  })
  return compared
}

describe('a building turned on its site, laid in its own frame', () => {
  it('has the ten fixture buildings', () => {
    expect(plans).toHaveLength(10)
  })

  for (const { name, plan } of plans) {
    const faces = lineSceneFaces(plan).faces
    it(`${name}: on the axes keeps the plan's frame, every face flat`, () => {
      expect(ownFrame(faces)).toBe(PLAN_FRAME)
      for (const face of layFaces(faces, PLAN_FRAME)) expect(isFlat(face.rings)).toBe(true)
    })

    for (const degrees of ANGLES) {
      it(`${name}: turned ${degrees}° is laid as on the axes, moved by whole micrometres`, () => {
        const plain = layFaces(faces, PLAN_FRAME)
        const turn = turned(faces, degrees)
        const frame = ownFrame(turn)
        // The frame turns the building back: its main walls along x and y again.
        const [c, s] = frame.along
        const rad = (degrees * Math.PI) / 180
        expect(Math.abs(Math.abs(c * Math.cos(rad) + s * Math.sin(rad)) * Math.abs(-s * Math.cos(rad) + c * Math.sin(rad)))).toBeLessThan(1e-12)
        const laid = layFaces(turn, frame)
        for (const face of laid) expect(isFlat(face.rings)).toBe(true)
        expect(moveBetween(plain, laid)).not.toBeNull()
      })
    }
  }

  it('is named and built when CI asks for it', () => {
    if (REQUIRED) expect(WASM).toBeDefined()
  })

  it.skipIf(WASM === undefined)('loses no seen line and adds none, in five views of each building at four angles', () => {
    const crate = wasmLines()
    let compared = 0
    for (const { name, plan } of plans) {
      const faces = lineSceneFaces(plan).faces
      const plain = layFaces(faces, PLAN_FRAME)
      for (const degrees of ANGLES) {
        const turn = turned(faces, degrees)
        const laid = layFaces(turn, ownFrame(turn))
        compared += compareViews(crate, `${name} ${degrees}°`, plain, laid, moveBetween(plain, laid)!)
      }
    }
    expect(compared).toBe(10 * 4 * 5)
  }, 600_000)

  it.skipIf(WASM === undefined)('loses no seen line and adds none with its faces turned and every point rounded to the micrometre', () => {
    const crate = wasmLines()
    let compared = 0
    const rounded = (p: P3): P3 => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6, Math.round(p[2] * 1e6) / 1e6]
    for (const { name, plan } of plans) {
      const faces = lineSceneFaces(plan).faces
      const plain = layFaces(faces, PLAN_FRAME)
      for (const degrees of ANGLES) {
        const turn = turned(faces, degrees).map((f) => ({ ...f, rings: f.rings.map((ring) => ring.map(rounded)) }))
        const laid = layFaces(turn, ownFrame(turn))
        const [a, b] = [box(plain), box(laid)]
        compared += compareViews(crate, `${name} ${degrees}°`, plain, laid, [b[0] - a[0], b[1] - a[1], b[2] - a[2]])
      }
    }
    expect(compared).toBe(10 * 4 * 5)
  }, 600_000)

  for (const toMicrometres of [false, true]) {
    it.skipIf(WASM === undefined)(`loses no seen line and adds none with the plan's walls turned${toMicrometres ? ', their ends to the micrometre' : ''}`, () => {
      const crate = wasmLines()
      let compared = 0
      for (const { name, plan } of plans.filter((p) => !roofByCompass(p.plan))) {
        const faces = lineSceneFaces(plan).faces
        const plain = layFaces(faces, ownFrame(faces))
        for (const degrees of ANGLES) {
          const turn = lineSceneFaces(turnedPlan(plan, degrees, toMicrometres)).faces
          const laid = layFaces(turn, ownFrame(turn))
          // The turned building is the plain one moved, to a micrometre or so: by its box.
          const [a, b] = [box(plain), box(laid)]
          compared += compareViews(crate, `${name} ${degrees}°`, plain, laid, [b[0] - a[0], b[1] - a[1], b[2] - a[2]])
        }
      }
      expect(compared).toBe(7 * 4 * 5)
    }, 600_000)
  }

  it.skipIf(WASM === undefined)('draws a turned building asked on the plan as the unturned one, the ask turned into its frame', () => {
    const crate = wasmLines()
    let compared = 0
    for (const { name, plan } of plans) {
      const faces = lineSceneFaces(plan).faces
      const plain = layFaces(faces, PLAN_FRAME)
      const points = faces.flatMap((f) => f.rings.flat())
      const mid = [0, 1, 2].map((k) => (Math.min(...points.map((p) => p[k]!)) + Math.max(...points.map((p) => p[k]!))) / 2)
      const look: P3 = [0.6, 0.48, -0.64]
      const at: P3 = [mid[0]! - 60, mid[1]! - 48, mid[2]! + 64]
      const before = seen(crate.lines(scene(plain), lineAsk('axonometric', parallelCamera(at, look, [0, 0, 1]), null)))
      for (const degrees of [30, 63.1]) {
        const turn = turned(faces, degrees)
        const frame = ownFrame(turn)
        const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
        // The camera turned with the building, about the same middle, and asked on the plan.
        const point = (p: P3): P3 => [mid[0]! + c * (p[0] - mid[0]!) - s * (p[1] - mid[1]!), mid[1]! + s * (p[0] - mid[0]!) + c * (p[1] - mid[1]!), p[2]]
        const vector = (v: P3): P3 => [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]
        const ask = askInFrame(lineAsk('axonometric', parallelCamera(point(at), vector(look), [0, 0, 1]), null), frame)
        const lines = crate.lines(scene(layFaces(turn, frame)), ask)
        // Turned about the middle and not about zero, the paper moves as a whole by the middle seen
        // on the turned paper less on the plain one; the frame's own shift is under a micrometre.
        const unit = (v: readonly number[]) => v.map((x) => x / Math.hypot(...v))
        const t = unit(look)
        const right = unit([t[1]!, -t[0]!, 0])
        const up = [right[1]! * t[2]! - right[2]! * t[1]!, right[2]! * t[0]! - right[0]! * t[2]!, right[0]! * t[1]! - right[1]! * t[0]!]
        const moved = (v: readonly number[]) => 1000 * (vector(v as unknown as P3).reduce((sum, x, k) => sum + x * mid[k]!, 0) - v.reduce((sum, x, k) => sum + x * mid[k]!, 0))
        const after = seen(lines, -moved(right), -moved(up))
        expect(uncovered(before, after, 0.01), `${name} ${degrees}°: lost`).toBe(0)
        expect(uncovered(after, before, 0.01), `${name} ${degrees}°: added`).toBe(0)
        compared++
      }
    }
    expect(compared).toBe(20)
  }, 600_000)

  it('turns the sun into the frame with the camera, so a shadow falls where it did', () => {
    const faces = turned(lineSceneFaces(plans[0]!.plan).faces, 30)
    const frame = ownFrame(faces)
    const look: P3 = [0.6, 0.48, -0.64]
    const sun: P3 = [0.3, -0.5, 0.81]
    const ask = askInFrame({ ...lineAsk('axonometric', parallelCamera([0, 0, 10], look, [0, 0, 1]), null), sun }, frame)
    const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!
    // Turned together, the sun keeps its angle to the camera and its height.
    expect(dot(ask.sun!, ask.camera.direction)).toBeCloseTo(dot(sun, look) / Math.hypot(...look), 12)
    expect(ask.sun![2]).toBeCloseTo(sun[2], 12)
    expect(Math.atan2(ask.sun![1], ask.sun![0])).not.toBeCloseTo(Math.atan2(sun[1], sun[0]), 3)
    expect(askInFrame(lineAsk('axonometric', parallelCamera([0, 0, 10], look, [0, 0, 1]), null), frame).sun).toBeNull()
  })

  it('laid in the plan frame instead, a turned building has faces off their planes', () => {
    let bent = 0
    for (const { plan } of plans) {
      const turn = turned(lineSceneFaces(plan).faces, 17.3)
      const rounded = turn.map((f) => ({ ...f, rings: f.rings.map((ring) => ring.map((p) => [Math.round(p[0] * 1e6), Math.round(p[1] * 1e6), Math.round(p[2] * 1e6)] as const)) }))
      bent += rounded.filter((f) => !isFlat(f.rings)).length
    }
    expect(bent).toBeGreaterThan(0)
  })
})
