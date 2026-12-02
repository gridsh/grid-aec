/**
 * CMD-131: an IFC read for its elements by GlobalId, through the STEP reader CMD-43 wrote
 * (`drawing/step.ts`). An element is any record that has a GlobalId and a placement (an
 * IfcProduct): its place and turn in the model, its placements followed up to the project's, in
 * metres by the file's length unit; its Name; a space's LongName; a door's or a window's overall
 * height and width.
 *
 * Which part of the plan an element is, is the caller's (`readBack.ts`): Grid's GlobalIds are
 * worked out from the plan, never read off a name.
 *
 * Pure: the file's text in, its elements out.
 */
import { DrawingRefused } from '../drawing/model'
import { readStep, type StepRecord, type StepValue } from '../drawing/step'
import type { P, ReadThing } from './parts'
import { ReadBackRefused } from './refused'

type V3 = readonly [number, number, number]
interface Frame {
  readonly o: V3
  readonly x: V3
  readonly y: V3
  readonly z: V3
}

const WORLD: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit3 = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2])
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [1, 0, 0]
}
const at = (f: Frame, p: V3): V3 => add3(f.o, add3(mul3(f.x, p[0]), add3(mul3(f.y, p[1]), mul3(f.z, p[2]))))
const turn = (f: Frame, v: V3): V3 => add3(mul3(f.x, v[0]), add3(mul3(f.y, v[1]), mul3(f.z, v[2])))
const within = (outer: Frame, inner: Frame): Frame => ({ o: at(outer, inner.o), x: turn(outer, inner.x), y: turn(outer, inner.y), z: turn(outer, inner.z) })

/** The spatial structure: a place, not a part. */
const SPATIAL = new Set(['IFCPROJECT', 'IFCSITE', 'IFCBUILDING', 'IFCBUILDINGSTOREY'])

/** A GlobalId: 22 characters of IFC's alphabet. */
const GLOBAL_ID = /^[0-9A-Za-z_$]{22}$/

const LENGTH_PREFIX: Readonly<Record<string, number>> = { MILLI: 0.001, CENTI: 0.01, DECI: 0.1, KILO: 1000 }

export interface IfcElement extends ReadThing {
  readonly guid: string
}

export interface IfcElements {
  /** By GlobalId. */
  readonly elements: ReadonlyMap<string, IfcElement>
  /** Whether the file says Grid wrote it (its owner history's application). */
  readonly fromGrid: boolean
}

export function readIfcElements(text: string): IfcElements {
  let records: Map<number, StepRecord>
  try {
    records = readStep(text)
  } catch (error) {
    if (error instanceof DrawingRefused) throw new ReadBackRefused('readBack.ifc.notRead', { why: error.message })
    throw error
  }
  const get = (v: StepValue | undefined): StepRecord | null => (v?.kind === 'ref' ? (records.get(v.value) ?? null) : null)
  const str = (v: StepValue | undefined): string | null => (v?.kind === 'string' ? v.value : v?.kind === 'typed' && v.value[0]?.kind === 'string' ? v.value[0].value : null)
  const num = (v: StepValue | undefined): number | null => (v?.kind === 'number' ? v.value : v?.kind === 'typed' && v.value[0]?.kind === 'number' ? v.value[0].value : null)
  const list = (v: StepValue | undefined): readonly StepValue[] => (v?.kind === 'list' ? v.value : [])

  let k = 1
  for (const r of records.values()) {
    if (r.type !== 'IFCUNITASSIGNMENT') continue
    for (const u of list(r.args[0])) {
      const unit = get(u)
      if (unit?.type === 'IFCSIUNIT' && unit.args[1]?.kind === 'enum' && unit.args[1].value === 'LENGTHUNIT') {
        k = unit.args[2]?.kind === 'enum' ? (LENGTH_PREFIX[unit.args[2].value] ?? 1) : 1
      }
    }
  }

  const point = (r: StepRecord | null): V3 => {
    const c = list(r?.args[0]).map((v) => num(v) ?? 0)
    return [(c[0] ?? 0) * k, (c[1] ?? 0) * k, (c[2] ?? 0) * k]
  }
  const direction = (r: StepRecord | null, fallback: V3): V3 => {
    if (r === null) return fallback
    const c = list(r.args[0]).map((v) => num(v) ?? 0)
    return unit3([c[0] ?? 0, c[1] ?? 0, c[2] ?? 0])
  }
  const axes = (r: StepRecord | null): Frame => {
    if (r === null) return WORLD
    const o = point(get(r.args[0]))
    if (r.type === 'IFCAXIS2PLACEMENT2D') {
      const x = direction(get(r.args[1]), [1, 0, 0])
      return { o, x, y: [-x[1], x[0], 0], z: [0, 0, 1] }
    }
    const z = direction(get(r.args[1]), [0, 0, 1])
    const ref = direction(get(r.args[2]), Math.abs(z[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0])
    const x = unit3(add3(ref, mul3(z, -dot3(ref, z))))
    return { o, x, y: cross3(z, x), z }
  }
  const placed = new Map<number, Frame>()
  const placement = (r: StepRecord | null, depth = 0): Frame => {
    if (r === null || depth > 64) return WORLD
    const known = placed.get(r.id)
    if (known !== undefined) return known
    const f = r.type === 'IFCLOCALPLACEMENT' ? within(placement(get(r.args[0]), depth + 1), axes(get(r.args[1]))) : WORLD
    placed.set(r.id, f)
    return f
  }

  const elements = new Map<string, IfcElement>()
  let fromGrid = false
  for (const r of records.values()) {
    if (r.type === 'IFCAPPLICATION' && str(r.args[3]) === 'Grid') fromGrid = true
    const guid = str(r.args[0])
    const where = get(r.args[5])
    if (guid === null || !GLOBAL_ID.test(guid) || where?.type !== 'IFCLOCALPLACEMENT' || SPATIAL.has(r.type)) continue
    const f = placement(where)
    const says = new Map<string, string>()
    const name = str(r.args[2])
    if (name !== null) says.set('name', name)
    if (r.type === 'IFCSPACE') {
      const long = str(r.args[7])
      if (long !== null) says.set('longName', long)
    }
    if (r.type === 'IFCDOOR' || r.type === 'IFCWINDOW') {
      const height = num(r.args[8])
      const width = num(r.args[9])
      if (height !== null) says.set('height', String(height * k))
      if (width !== null) says.set('width', String(width * k))
    }
    const place: P = [f.o[0], f.o[1]]
    elements.set(guid, { guid, type: r.type, points: [place], turn: (Math.atan2(f.x[1], f.x[0]) * 180) / Math.PI, mirrored: dot3(cross3(f.x, f.y), [0, 0, 1]) < 0, says })
  }
  return { elements, fromGrid }
}
