/**
 * MOD-4: a railing and a glass wall are walls to a build frame: one raised in a build grows with
 * the walls beside it, and stands at rest after.
 */
import * as THREE from 'three'
import { _roots, advance, createRoot, extend, flushSync, type RootState } from '@react-three/fiber'
import { afterEach, describe, expect, it } from 'vitest'
import { buildSteps, floorElevations } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { LIGHT_COLORS_3D } from '../../still/look3d'
import { BuildingScene } from '../BuildingScene'
import { buildingFrame, buildingGround, buildingLayout } from '../building'
import { openingCamera } from '../camera'
import { createPlayback } from '../../preview/playback'
import type { PlanBuild } from '../../preview/useBuildFrame'
import { fakeScheduler } from '../../preview/__tests__/fakeScheduler'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

/** A shop with a glass front and a railing across it, the front and the railing `front` and `rail` metres high. */
function shop(front: number, rail: number): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true }] },
    walls: [
      wall('s', [0, 0], [8, 0], { wallType: 'glass', height: front }),
      wall('e', [8, 0], [8, 5]),
      wall('n', [8, 5], [0, 5]),
      wall('w', [0, 5], [0, 0]),
      wall('rail', [2, 3], [6, 3], { railing: true, thickness: 0.05, height: rail })
    ],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }]
  })
}

extend(THREE as unknown as Parameters<typeof extend>[0])

const nullRenderer = (canvas: object): THREE.WebGLRenderer => ({ domElement: canvas, render() {}, setPixelRatio() {}, setSize() {} }) as unknown as THREE.WebGLRenderer

const closers: (() => void)[] = []
afterEach(() => {
  while (closers.length > 0) closers.pop()!()
})

/** The building scene mounted in Node, as a still mounts it, with the floor's build clock. */
function mount(plan: FloorPlan, clock: ReturnType<typeof createPlayback<PlanBuild>>): { scene: THREE.Scene; frame: () => void } {
  const elevations = floorElevations(plan)
  const layout = buildingLayout(plan, null, elevations)
  const frame = buildingFrame(plan, elevations, null)
  const ground = buildingGround(plan, layout, elevations)
  const canvas = {}
  const root = createRoot(canvas as HTMLCanvasElement)
  root.configure({ gl: nullRenderer(canvas), frameloop: 'never', dpr: 1, size: { width: 400, height: 300, top: 0, left: 0 }, camera: openingCamera(frame) })
  let store: ReturnType<typeof root.render> | undefined
  flushSync(() => {
    store = root.render(<BuildingScene floorPlan={plan} layout={layout} frame={frame} colors={LIGHT_COLORS_3D} ground={ground} builds={new Map([['ground', clock]])} />)
  })
  const state: RootState = store!.getState()
  closers.push(() => {
    flushSync(() => {
      root.render(null)
    })
    _roots.delete(canvas as HTMLCanvasElement)
  })
  return { scene: state.scene, frame: () => advance(0, true, state) }
}

describe('a build frame and the parts that are walls to it', () => {
  it('raises a railing and a glass wall with the walls beside them, and leaves them at rest after', () => {
    const before = shop(2.4, 0.8)
    const after = shop(3, 1.1)
    const steps = buildSteps(before, after)
    expect(steps.filter((s) => s.kind === 'raise').map((s) => s.id).sort()).toEqual(['rail', 's'])

    const time = fakeScheduler((run) => flushSync(run))
    const clock = createPlayback<PlanBuild>(time.scheduler)
    const { scene, frame } = mount(before, clock)
    // The group a build frame moves for each: the railing's, and the glass wall's.
    const guard = scene.getObjectByName('moves:rail')!
    const glass = scene.getObjectByName('moves:s')!
    expect(guard.getObjectByName('guard:rail')).toBeDefined()
    expect(glass.getObjectByName('glass-wall:s')).toBeDefined()
    frame()
    expect([guard.scale.y, glass.scale.y]).toEqual([1, 1])

    flushSync(() => clock.play({ prev: before, next: after, steps }))
    // Each step starts when the one before is most of the way: the second is in flight while the first ends.
    time.until(() => clock.sample().inFlight.some((f) => f.step.id === 'rail'))
    expect(clock.sample().inFlight.map((f) => f.step.id).sort()).toEqual(['rail', 's'])
    frame()
    // Each stands as high as it was and grows to its new height: its share of it, below 1 until the step is over.
    expect(guard.scale.y).toBeGreaterThan(0.7)
    expect(guard.scale.y).toBeLessThan(1)
    expect(glass.scale.y).toBeGreaterThan(0.79)
    expect(glass.scale.y).toBeLessThan(1)

    time.until(() => clock.sample().idle)
    frame()
    expect([guard.scale.y, glass.scale.y]).toEqual([1, 1])
  })

  it('fades a railing a build removes, drawn from the plan before', () => {
    const before = shop(2.4, 0.8)
    const after = parseFloorPlan({ ...before, walls: before.walls.filter((w) => w.id !== 'rail') })
    const steps = buildSteps(before, after)
    expect(steps.filter((s) => s.kind === 'remove').map((s) => s.id)).toEqual(['rail'])

    const time = fakeScheduler((run) => flushSync(run))
    const clock = createPlayback<PlanBuild>(time.scheduler)
    const { scene, frame } = mount(before, clock)
    frame()
    expect(scene.getObjectByName('leaving:rail')).toBeUndefined()

    flushSync(() => clock.play({ prev: before, next: after, steps }))
    time.until(() => clock.sample().inFlight.some((f) => f.step.id === 'rail'))
    time.frame(200)
    frame()
    // Drawn from the plan before, hidden until its step is in flight.
    const leaving = scene.getObjectByName('leaving:rail')!
    expect(leaving).toBeDefined()
    expect(leaving.visible).toBe(true)
    const opacities: number[] = []
    leaving.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | undefined
      if (material) opacities.push(material.opacity)
    })
    expect(opacities.length).toBeGreaterThan(0)
    for (const opacity of opacities) expect(opacity).toBeLessThan(1)

    time.until(() => clock.sample().idle)
    frame()
    expect(leaving.visible).toBe(false)
  })
})
