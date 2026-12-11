/**
 * What the 3D drawings show, lit and in shadow, checked against rays cast through the building on
 * their own (`truth.ts`): at points spread over each drawing, the face the drawing shows is the
 * face the eye's ray meets first, at the depth it meets it, and the drawing is dark there exactly
 * where the sun does not reach that face. Cutaways, whole buildings, perspectives and the ground
 * the building's shadow falls on, on real buildings; and the corners of a house's shadow on the
 * ground, worked out by hand.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../../types/floorplan'
import { floorElevations, limit, withPatterns } from '../../../geometry'
import { lineSceneFaces } from '../../scene'
import type { MetreFace } from '../../lay'
import { regionArea, type Region } from '../../hatch'
import { GROUND, cameraAxes, draw3D, eyeLevelCamera, type Drawing3D, type Drawing3DView } from '..'
import { REQUIRED, WASM, wasmLines } from '../../__tests__/wasm'
import { checkDrawing, firstSeen, parallelRays, placeIn, type Checked, type Rays } from './truth'

const PLANS = join(resolve(__dirname, '../../../../../..'), 'packages/viewer/fixtures/drawings')
const load = (name: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(PLANS, `${name}.plan.json`), 'utf8')))
const run = WASM !== undefined || REQUIRED ? it : it.skip

/** A sun from the south-west, 40° up. */
const SUN: [number, number, number] = [-0.5417, -0.5417, 0.6428]

/** The building in metres from the drawing's origin, with a ground far wider than any drawing's at its lowest point. */
function building(plan: FloorPlan): MetreFace[] {
  const faces = lineSceneFaces(plan).faces.filter((f) => f.kind !== 'figure')
  const low = Math.min(...faces.flatMap((f) => f.rings.flat().map((p) => p[2])))
  const ground: MetreFace = { part: GROUND, kind: 'ground', material: null, phase: 'existing', rings: [[[-1000, -1000, low], [1000, -1000, low], [1000, 1000, low], [-1000, 1000, low]]] }
  return [...faces, ground]
}

/** A perspective's rays: from its eye through each point of its picture. */
function perspectiveRays(drawing: Drawing3D, view: Extract<Drawing3DView, { kind: 'perspective' }>): Rays {
  const axes = cameraAxes(view.camera)
  const e = view.camera.eye
  const o = [e[0] - drawing.origin[0], e[1] - drawing.origin[1], e[2] - drawing.origin[2]] as const
  return (q) => {
    const x = q[0] * 2 * axes.halfWidth
    const y = (q[1] + axes.shift * axes.tall) * 2 * axes.halfWidth
    const d = [0, 1, 2].map((k) => axes.forward[k]! + x * axes.right[k]! + y * axes.up[k]!) as [number, number, number]
    const l = Math.hypot(...d)
    return { o, d: [d[0] / l, d[1] / l, d[2] / l] }
  }
}

interface Case {
  readonly name: string
  readonly view: (plan: FloorPlan) => Drawing3DView
  readonly label: string
}

const CASES: readonly Case[] = [
  { name: 'gable-house', label: 'cut away at the ground floor', view: () => ({ kind: 'axonometric', bearing: 30, floor: 'ground' }) },
  { name: 'glass-office', label: 'cut away at its floor', view: (plan) => ({ kind: 'axonometric', bearing: 30, floor: plan.floors?.[0]?.id ?? 'ground' }) },
  { name: 'gable-house', label: 'whole', view: () => ({ kind: 'axonometric', bearing: 30 }) },
  { name: 'terrace-row', label: 'whole', view: () => ({ kind: 'axonometric', bearing: 200 }) },
  { name: 'stepped-block', label: 'whole', view: () => ({ kind: 'axonometric', bearing: 120 }) },
  { name: 'gable-house', label: 'in perspective', view: (plan) => ({ kind: 'perspective', camera: eyeLevelCamera(plan, { bearing: 40 }) }) },
  { name: 'terrace-row', label: 'in perspective', view: (plan) => ({ kind: 'perspective', camera: eyeLevelCamera(plan, { bearing: 40 }) }) },
  { name: 'stepped-block', label: 'in perspective', view: (plan) => ({ kind: 'perspective', camera: eyeLevelCamera(plan, { bearing: 40 }) }) },
]

const drawn = new Map<Case, { readonly drawing: Drawing3D; readonly checked: readonly Checked[] }>()

beforeAll(() => {
  if (WASM === undefined && !REQUIRED) return
  for (const c of CASES) {
    const plan = load(c.name)
    const view = c.view(plan)
    const drawing = draw3D(plan, { view, sun: SUN, labels: false }, wasmLines())
    let keep: (p: readonly number[]) => boolean = () => true
    if (view.kind === 'axonometric' && view.floor !== undefined) {
      const level = floorElevations(withPatterns(plan)).floors.get(view.floor)?.floorLevel ?? 0
      const height = level + limit('planCutHeight') - drawing.origin[2]
      keep = (p) => p[2]! < height
    }
    const rays = view.kind === 'perspective' ? perspectiveRays(drawing, view) : parallelRays(drawing)
    // 2 cm of the building in a parallel drawing; in a perspective, a thousandth of its width.
    const margin = view.kind === 'perspective' ? 0.001 : 0.02
    drawn.set(c, { drawing, checked: checkDrawing(drawing, building(plan), rays, SUN, keep, margin) })
  }
})

for (const c of CASES) {
  run(`${c.name} ${c.label}: shows the face the eye sees first, and darkens it where the sun does not reach`, () => {
    const { drawing, checked } = drawn.get(c)!
    expect(checked.length, 'points checked').toBeGreaterThan(500)
    const wrongFace = checked.filter((k) => k.drawn.part !== k.truth.part)
    const wrongDark = checked.filter((k) => k.drawn.part === k.truth.part && k.drawn.dark !== k.truth.dark)
    const show = (list: readonly Checked[]) => list.slice(0, 6).map((k) => `${k.at.map((v) => v.toFixed(3)).join(',')}: drawn ${k.drawn.part}${k.drawn.dark ? ' dark' : ''}, seen ${k.truth.part}${k.truth.dark ? ' dark' : ''}`)
    // Rounding to the micrometre and the drawing's ground, which ends, leave a few points in doubt: no more than one in a hundred.
    expect(wrongFace.length / checked.length, show(wrongFace).join('\n')).toBeLessThanOrEqual(0.01)
    expect(wrongDark.length / checked.length, show(wrongDark).join('\n')).toBeLessThanOrEqual(0.01)
    // Both lit and dark points, and the ground among them, so the check has something to find.
    expect(checked.some((k) => k.truth.dark)).toBe(true)
    expect(checked.some((k) => !k.truth.dark)).toBe(true)
    // The ground, lit, in every drawing; the building's shadow on it where it falls toward the eye (the sun behind a perspective's eye casts it away).
    expect(checked.some((k) => k.truth.part === GROUND && !k.truth.dark), 'the lit ground').toBe(true)
    if (drawing.view.kind !== 'perspective') expect(checked.some((k) => k.truth.part === GROUND && k.truth.dark), 'the building’s shadow on the ground').toBe(true)
    if (drawing.view.kind !== 'perspective') {
      // In a parallel drawing each face's depth over the paper is the ray's distance to it, less one constant.
      const same = checked.filter((k) => k.drawn.part === k.truth.part).map((k) => k.drawn.depth - k.truth.t)
      const middle = [...same].sort((a, b) => a - b)[Math.floor(same.length / 2)]!
      expect(same.filter((v) => Math.abs(v - middle) > 0.002).length / same.length).toBeLessThanOrEqual(0.01)
    }
    // Every tint lies on its own room's floor: where a room's tone is drawn, the eye sees that floor.
    for (const fill of drawing.fills.filter((f) => f.kind === 'tone'))
      for (const k of checked) if (placeIn(fill.region, k.at).inside) expect(k.truth.part, `${fill.part} at ${k.at.join(',')}`).toBe(fill.part)
  })
}

run('the house’s shadow on the ground has its corners where the sun casts them, worked out by hand', () => {
  const house = load('gable-house')
  const drawing = draw3D(house, { view: { kind: 'axonometric', bearing: 30 }, sun: SUN, labels: false }, wasmLines())
  const faces = lineSceneFaces(house).faces
  const low = Math.min(...faces.flatMap((f) => f.rings.flat().map((p) => p[2])))
  // Each point of the building cast along the sun onto the ground: the shadow is their hull, less the building's footprint.
  const cast = faces.flatMap((f) => f.rings.flat()).map((p): [number, number] => [p[0] - ((p[2] - low) * SUN[0]) / SUN[2], p[1] - ((p[2] - low) * SUN[1]) / SUN[2]])
  const hull = convexHull(cast)
  const footprint = convexHull(faces.flatMap((f) => f.rings.flat()).map((p): [number, number] => [p[0], p[1]]))
  const ground = drawing.fills.filter((f) => f.part === GROUND && f.kind === 'shadow')
  expect(ground.length).toBeGreaterThan(0)
  // The drawn shadow, back on the ground: every corner of the hull not under the building is a corner of it.
  const onGround = (q: readonly [number, number]) => drawing.toDrawing([q[0], q[1], low])!
  const drawnShadow: Region = ground.flatMap((f) => f.region)
  let corners = 0
  for (const corner of hull) {
    if (placeIn([[footprint]], corner).inside || placeIn([[footprint]], corner).edge < 1e-6) continue
    const at = onGround(corner)
    const { edge } = placeIn(drawnShadow, at)
    // A corner may be hidden behind the building; one in sight is on the drawn shadow's edge, to a tenth of a millimetre at 1:100.
    if (edge > 0.01 && !placeIn(drawnShadow, at).inside) continue
    corners++
    expect(edge, `corner ${corner.join(',')}`).toBeLessThanOrEqual(0.01)
  }
  expect(corners).toBeGreaterThanOrEqual(2)
  expect(regionArea(drawnShadow)).toBeGreaterThan(5)
})

function convexHull(points: readonly (readonly [number, number])[]): [number, number][] {
  const sorted = [...points].map((p): [number, number] => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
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

run('an exploded view’s guides run from the building’s outer corners, and no face stands in front of them', () => {
  const gap = 4
  for (const name of ['gable-house', 'double-height-house', 'stepped-block']) {
    const plan = load(name)
    const drawing = draw3D(plan, { view: { kind: 'exploded', bearing: 30, gap }, labels: false }, wasmLines())
    const faces = lineSceneFaces(plan).faces.filter((f) => f.kind !== 'figure')
    const order = [...(plan.floors ?? [])].sort((a, b) => (a.level ?? 0) - (b.level ?? 0)).map((f) => f.id)
    const lift = (f: MetreFace): number => (f.kind === 'roof' ? order.length : Math.max(0, order.indexOf(f.part.split('/')[0]!))) * gap
    const lifted = faces.map((f) => ({ ...f, rings: f.rings.map((r) => r.map((p): [number, number, number] => [p[0], p[1], p[2] + lift(f)])) }))
    const rays = parallelRays(drawing)
    // The outer corners: of each floor's hull in plan, where its walls' outer faces meet.
    const corners = order.flatMap((floor) => convexHull(faces.filter((f) => f.part.startsWith(`${floor}/`) && f.kind !== 'roof').flatMap((f) => f.rings.flat().map((p): [number, number] => [p[0], p[1]]))))
    expect(drawing.guides.length, name).toBeGreaterThan(0)
    for (const [a, b] of drawing.guides) {
      for (const share of [0.1, 0.5, 0.9]) {
        const q: [number, number] = [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])]
        const { o, d } = rays(q)
        // The guide's point on the ray: where it passes a corner's upright, to a micrometre.
        let along: number | null = null
        for (const c of corners) {
          const t = ((c[0] - o[0]) * d[0] + (c[1] - o[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])
          if (Math.hypot(o[0] + t * d[0] - c[0], o[1] + t * d[1] - c[1]) < 1e-6) along = along === null ? t : Math.min(along, t)
        }
        expect(along, `${name} guide at ${q.join(',')} stands on no corner`).not.toBeNull()
        const face = firstSeen(lifted, o, d)
        expect(face === null || face >= along! - 1e-3, `${name} guide at ${q.join(',')} behind a face`).toBe(true)
      }
    }
  }
})
