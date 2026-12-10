/**
 * MOD-3: the guards in 3D. Each guard the plan states or Grid takes is drawn as what it is, a rail
 * on posts, a glass balustrade or a solid upstand, and no railing wall is raised as a solid wall.
 */
import { describe, expect, it } from 'vitest'
import { edit, exterior, flat, room, wall, door, stairHouse } from '../../test-support/plans'
import { atriumBuilding } from '../../test-support/atrium'
import type { FloorPlan, Wall } from '../plan'
import { parseFloorPlan } from '../../types/floorplan'
import { buildScene } from '../scene3d'
import { planForFloor } from '../floors'
import { planGuards } from '../guards'
import { guardBelow, sceneGuards, type GuardMember, type GuardMemberKind, type SceneGuard } from '../guardScene'
import { limit } from '../tolerances'

type Box = { readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] }

/** The box round a member's points. */
function boxOf(member: GuardMember): Box {
  const points = member.solid.flat()
  const axis = (k: 'x' | 'y' | 'z'): [number, number] => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))]
  const [x, y, z] = [axis('x'), axis('y'), axis('z')]
  return { min: [x[0], y[0], z[0]], max: [x[1], y[1], z[1]] }
}

/** A guard's extent along its own line: how far its members run, start to end. */
function extentOf(guard: SceneGuard): number {
  const dir = { x: (guard.to.x - guard.from.x) / guard.length, y: (guard.to.y - guard.from.y) / guard.length }
  const along = guard.members.flatMap((m) => m.solid.flat().map((p) => (p.x - guard.from.x) * dir.x + (p.y - guard.from.y) * dir.y))
  return Math.max(...along) - Math.min(...along)
}

const ofKind = (guard: SceneGuard, kind: GuardMemberKind): GuardMember[] => guard.members.filter((m) => m.kind === kind)

/** A 10 x 8 room with one railing of its own across the middle, `extra` on the railing. */
function railingPlan(extra: Partial<Wall> = {}, to: [number, number] = [8, 4]): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      exterior('s', [0, 0], [10, 0]),
      exterior('e', [10, 0], [10, 8]),
      exterior('n', [10, 8], [0, 8]),
      exterior('w', [0, 8], [0, 0]),
      wall('rail', [2, 4], to, { railing: true, thickness: 0.05, height: 1.1, ...extra })
    ],
    rooms: [room('hall', 'Hall', ['s', 'e', 'n', 'w'])],
    openings: []
  }
}

/** A 10 x 8 house with a first floor, and on the first floor a balcony 10 x 2 off its north side, its far sides open edges. */
function balconyHouse(far: Partial<Wall> = {}): FloorPlan {
  const ground: Wall[] = [exterior('g-s', [0, 0], [10, 0]), exterior('g-e', [10, 0], [10, 8]), exterior('g-n', [10, 8], [0, 8]), exterior('g-w', [0, 8], [0, 0])]
  const first: Wall[] = [
    exterior('f-s', [0, 0], [10, 0], { floor: 'first' }),
    exterior('f-e', [10, 0], [10, 8], { floor: 'first' }),
    exterior('f-n', [10, 8], [0, 8], { floor: 'first' }),
    exterior('f-w', [0, 8], [0, 0], { floor: 'first' })
  ]
  const open = { virtual: true, thickness: 0, floor: 'first' }
  const balcony: Wall[] = [wall('b-e', [10, 8], [10, 10], open), wall('b-n', [10, 10], [0, 10], { ...open, ...far }), wall('b-w', [0, 10], [0, 8], open)]
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1 }
    ],
    walls: [...ground, ...first, ...balcony],
    rooms: [
      room('living', 'Living room', ['g-s', 'g-e', 'g-n', 'g-w']),
      room('bedroom', 'Bedroom', ['f-s', 'f-e', 'f-n', 'f-w'], 'first'),
      { ...room('balcony', 'Balcony', ['f-n', 'b-e', 'b-n', 'b-w'].reverse(), 'first'), outdoor: 'balcony' }
    ],
    openings: []
  }
}

const sceneOf = (plan: FloorPlan, floor?: string): ReturnType<typeof buildScene> => buildScene(floor === undefined ? plan : planForFloor(plan, floor))

describe('a railing is drawn as its guard, never as a wall', () => {
  it('leaves a railing wall out of the walls and gives it a guard of the same id', () => {
    const scene = buildScene(parseFloorPlan(railingPlan()))
    expect(scene.walls.map((w) => w.id)).not.toContain('rail')
    expect(scene.guards?.map((g) => g.id)).toEqual(['rail'])
  })

  it('has a part for every guard the plan gives, its length within 5 mm of the guard\'s', () => {
    const plans: [string, FloorPlan][] = [
      ['a stated rail', parseFloorPlan(railingPlan())],
      ['a stated glass railing', parseFloorPlan(railingPlan({ guard: 'glass' }))],
      ['a stated solid railing', parseFloorPlan(railingPlan({ guard: 'solid' }))],
      ['a balcony\'s open edges', parseFloorPlan(balconyHouse())],
      ['a balcony\'s stated glass railing', parseFloorPlan(balconyHouse({ virtual: undefined, railing: true, guard: 'glass', height: 1.1, thickness: 0.05 }))],
      ['the edges of a void', parseFloorPlan(atriumBuilding())],
      ['the opening of a stair', parseFloorPlan(stairHouse())]
    ]
    const sources = new Set<string>()
    for (const [name, plan] of plans) {
      const floors = (plan.floors ?? []).map((f) => f.id)
      for (const floor of floors.length === 0 ? [undefined] : floors) {
        const given = planGuards(plan).filter((g) => floor === undefined || g.floor === floor)
        const drawn = sceneOf(plan, floor).guards ?? []
        expect(drawn.length, `${name} on ${floor}`).toBe(given.length)
        for (const guard of given) {
          sources.add(guard.source)
          const part = drawn.find((d) => d.id === guard.id && d.from.x === guard.from.x && d.from.y === guard.from.y && d.to.x === guard.to.x && d.to.y === guard.to.y)
          expect(part, `${name}: ${guard.id}`).toBeDefined()
          const length = Math.hypot(guard.to.x - guard.from.x, guard.to.y - guard.from.y)
          expect(Math.abs(extentOf(part!) - length), `${name}: ${guard.id}`).toBeLessThanOrEqual(0.005)
        }
      }
    }
    // Each kind of guard Grid takes, and the stated one, was among them.
    expect([...sources].sort()).toEqual(['edge', 'railing', 'stair', 'void'])
  })

  it('draws the guards Grid takes itself: a balcony\'s open edges, a void\'s edge and a stair\'s opening', () => {
    const edges = sceneOf(parseFloorPlan(balconyHouse()), 'first').guards ?? []
    expect(edges.map((g) => `${g.id}:${g.source}:${g.stated}`).sort()).toEqual(['b-e:edge:false', 'b-n:edge:false', 'b-w:edge:false'])
    // On the ground there is no drop.
    expect(sceneOf(parseFloorPlan(balconyHouse()), 'ground').guards).toBeUndefined()
    // A void's edge on each floor above the hall, a stair's opening on the floor it climbs to.
    const voids = ['first', 'second'].flatMap((floor) => sceneOf(parseFloorPlan(atriumBuilding()), floor).guards ?? [])
    expect(voids.length).toBeGreaterThan(0)
    expect(voids.every((g) => g.source === 'void' && !g.stated)).toBe(true)
    const stair = sceneOf(parseFloorPlan(stairHouse()), 'first').guards ?? []
    expect(stair.map((g) => g.id).sort()).toEqual(['s1:0', 's1:1'])
    expect(stair.every((g) => g.source === 'stair' && g.level === 0 && g.rise === 0)).toBe(true)
  })

  it('stands a guard on its own floor, in the storey\'s own heights', () => {
    const [front] = (sceneOf(parseFloorPlan(balconyHouse()), 'first').guards ?? []).filter((g) => g.id === 'b-n')
    expect(front!.level).toBeCloseTo(0, 6)
    const heights = front!.members.flatMap((m) => m.solid.flat().map((p) => p.z))
    expect(Math.min(...heights)).toBeCloseTo(0, 6)
    expect(Math.max(...heights)).toBeCloseTo(limit('guardHeight'), 6)
  })
})

describe('a rail on posts', () => {
  const guard = (): SceneGuard => sceneOf(parseFloorPlan(railingPlan({ height: 1.1 }, [2 + 5.9, 4]))).guards![0]!

  it('has posts 40 mm across, no more than 1.2 m apart, one at each end', () => {
    const posts = ofKind(guard(), 'post').map(boxOf)
    expect(posts.length).toBe(6)
    for (const box of posts) {
      expect(box.max[0] - box.min[0]).toBeCloseTo(0.04, 6)
      expect(box.max[1] - box.min[1]).toBeCloseTo(0.04, 6)
    }
    const at = posts.map((b) => (b.min[0] + b.max[0]) / 2).sort((a, b) => a - b)
    for (let i = 0; i + 1 < at.length; i++) expect(at[i + 1]! - at[i]!).toBeLessThanOrEqual(1.2 + 1e-9)
    expect(Math.min(...posts.map((b) => b.min[0]))).toBeCloseTo(2, 6)
    expect(Math.max(...posts.map((b) => b.max[0]))).toBeCloseTo(7.9, 6)
  })

  it('has a top rail 50 mm across and deep, its top at the guard\'s height', () => {
    const [rail] = ofKind(guard(), 'rail').map(boxOf)
    expect(rail!.max[2] - rail!.min[2]).toBeCloseTo(limit('facadeHandrailDepth'), 6)
    expect(rail!.max[2]).toBeCloseTo(1.1, 6)
    expect(rail!.max[1] - rail!.min[1]).toBeCloseTo(0.05, 6)
  })

  it('has uprights that leave no gap wider than 99 mm, to a post or to each other', () => {
    const g = guard()
    const spans = [...ofKind(g, 'post'), ...ofKind(g, 'upright')].map(boxOf).map((b) => [b.min[0], b.max[0]] as const).sort((a, b) => a[0] - b[0])
    expect(ofKind(g, 'upright').length).toBeGreaterThan(20)
    for (let i = 0; i + 1 < spans.length; i++) {
      const gap = spans[i + 1]![0] - spans[i]![1]
      expect(gap).toBeLessThanOrEqual(0.099 + 1e-9)
      expect(gap).toBeGreaterThan(0)
    }
  })

  it('stands the posts and uprights from the floor to the rail\'s underside', () => {
    const g = guard()
    for (const member of [...ofKind(g, 'post'), ...ofKind(g, 'upright')]) {
      const box = boxOf(member)
      expect(box.min[2]).toBeCloseTo(0, 6)
      expect(box.max[2]).toBeCloseTo(1.1 - 0.05, 6)
    }
  })

  it('draws a railing shorter than one bay with a post at each end and uprights between', () => {
    const short = sceneOf(parseFloorPlan(railingPlan({}, [2.6, 4]))).guards![0]!
    expect(ofKind(short, 'post').length).toBe(2)
    expect(ofKind(short, 'upright').length).toBeGreaterThan(0)
    expect(extentOf(short)).toBeCloseTo(0.6, 6)
  })
})

describe('a glass balustrade', () => {
  const guard = (to: [number, number] = [8, 4]): SceneGuard => sceneOf(parseFloorPlan(railingPlan({ guard: 'glass' }, to))).guards![0]!

  it('has panels 12 mm thick with 20 mm between them, none wider than a facade\'s panel, on a shoe', () => {
    const g = guard([2 + 5.9, 4])
    const panes = ofKind(g, 'pane').map(boxOf).sort((a, b) => a.min[0] - b.min[0])
    expect(panes.length).toBe(4)
    for (const pane of panes) {
      expect(pane.max[1] - pane.min[1]).toBeCloseTo(0.012, 6)
      expect(pane.max[0] - pane.min[0]).toBeLessThanOrEqual(limit('facadeBalustradePanel') + 1e-9)
    }
    for (let i = 0; i + 1 < panes.length; i++) expect(panes[i + 1]!.min[0] - panes[i]!.max[0]).toBeCloseTo(0.02, 6)
    const [shoe] = ofKind(g, 'shoe').map(boxOf)
    expect(shoe!.max[2] - shoe!.min[2]).toBeCloseTo(limit('facadeBalustradeBase'), 6)
    expect(panes[0]!.min[2]).toBeCloseTo(shoe!.max[2], 6)
    expect(ofKind(g, 'post').length).toBe(0)
  })

  it('has a handrail on top', () => {
    const [rail] = ofKind(guard(), 'rail').map(boxOf)
    expect(rail!.max[2]).toBeCloseTo(1.1, 6)
  })
})

describe('a solid guard', () => {
  it('is its upstand: one box as thick and as high as the wall states', () => {
    const g = sceneOf(parseFloorPlan(railingPlan({ guard: 'solid', thickness: 0.2 }))).guards![0]!
    expect(g.members.map((m) => m.kind)).toEqual(['solid'])
    const box = boxOf(g.members[0]!)
    expect(box.max[1] - box.min[1]).toBeCloseTo(0.2, 6)
    expect(box.max[2] - box.min[2]).toBeCloseTo(1.1, 6)
    expect(extentOf(g)).toBeCloseTo(6, 6)
  })
})

describe('a gate in a railing', () => {
  /** A gate low enough for the railing it stands in. */
  const gate = { ...door('gate', 'rail', 2.5, 1), height: 1 }
  const gated = (): SceneGuard => sceneOf(parseFloorPlan({ ...railingPlan(), openings: [gate] })).guards![0]!

  it('leaves the guard open where the door stands, each stretch with posts of its own at its ends', () => {
    const g = gated()
    expect(g.runs.map(([a, b]) => [Number(a.toFixed(6)), Number(b.toFixed(6))])).toEqual([[0, 2.5], [3.5, 6]])
    // No member stands in the gap from 2 + 2.5 to 2 + 3.5.
    for (const member of g.members) {
      const box = boxOf(member)
      expect(box.max[0] <= 4.5 + 1e-9 || box.min[0] >= 5.5 - 1e-9).toBe(true)
    }
    const posts = ofKind(g, 'post').map(boxOf)
    expect(posts.some((b) => Math.abs(b.max[0] - 4.5) < 1e-6)).toBe(true)
    expect(posts.some((b) => Math.abs(b.min[0] - 5.5) < 1e-6)).toBe(true)
  })

  it('keeps the gate\'s own door in the scene, which is the gate itself', () => {
    const scene = buildScene(parseFloorPlan({ ...railingPlan(), openings: [gate] }))
    expect(scene.openings.map((o) => o.id)).toEqual(['gate'])
  })
})

describe('a curved railing', () => {
  it('is a guard for each straight piece, which together are as long as the curve', () => {
    const plan = parseFloorPlan(railingPlan({ arc: { centre: [5, 4], sweep: 180 } }, [8, 4]))
    const arc = plan.walls.find((w) => w.id === 'rail')!
    expect(arc.arc).toBeDefined()
    const given = planGuards(plan)
    expect(given.length).toBeGreaterThan(4)
    const drawn = buildScene(plan).guards!
    expect(drawn.length).toBe(given.length)
    const total = given.reduce((sum, g) => sum + Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y), 0)
    expect(drawn.reduce((sum, g) => sum + extentOf(g), 0)).toBeCloseTo(total, 2)
  })
})

describe('a guard up a stair', () => {
  /** The two-floor house with a stair up its west side, and a railing along the stair's side. */
  function stairRail(): FloorPlan {
    const base = flat()
    const first: Wall[] = [
      exterior('u_s', [0, 0], [10, 0], { floor: 'first' }),
      exterior('u_e', [10, 0], [10, 8], { floor: 'first' }),
      exterior('u_n', [10, 8], [0, 8], { floor: 'first' }),
      exterior('u_w', [0, 8], [0, 0], { floor: 'first' })
    ]
    return edit({ ...base, floors: [{ id: 'ground', name: 'Ground floor', level: 0 }, { id: 'first', name: 'First floor', level: 1 }], walls: [...base.walls, ...first], rooms: [...base.rooms, room('upper', 'Upper', ['u_s', 'u_e', 'u_n', 'u_w'], 'first')] }, (p) => {
      p.stairs = [{ id: 'st', name: 'Stair', from: 'ground', to: 'first', width: 0.9, run: [[1.5, 1], [1.5, 4]] }]
      p.walls.push(wall('stair-rail', [0.98, 1], [0.98, 4], { railing: true, thickness: 0.05, height: 0.9 }))
    })
  }

  it('rakes with the treads it stands on: its rail rises, its posts stand upright', () => {
    const scene = buildScene(parseFloorPlan(stairRail()))
    const g = scene.guards!.find((x) => x.id === 'stair-rail')!
    expect(g).toBeDefined()
    expect(g.rise).toBeGreaterThan(1)
    const [rail] = ofKind(g, 'rail').map(boxOf)
    expect(rail!.max[2] - rail!.min[2]).toBeGreaterThan(g.rise)
    // Each post is a vertical prism: four upright edges, its foot level.
    for (const post of ofKind(g, 'post')) {
      const foot = post.solid.flat().filter((p) => p.z === Math.min(...post.solid.flat().map((q) => q.z)))
      expect(foot.length).toBeGreaterThanOrEqual(4)
    }
    expect(extentOf(g)).toBeCloseTo(3, 6)
  })

  it('stands flat where it is on no stair', () => {
    const g = sceneOf(parseFloorPlan(railingPlan())).guards![0]!
    expect(g.rise).toBe(0)
  })
})

describe('a guard cut for a cutaway floor', () => {
  it('keeps what stands below the cut, and nothing when it all stands above', () => {
    const g = sceneGuards(parseFloorPlan(railingPlan()))[0]!
    const cut = guardBelow(g, 0.5)!
    expect(Math.max(...cut.members.flatMap((m) => m.solid.flat().map((p) => p.z)))).toBeCloseTo(0.5, 6)
    expect(guardBelow({ ...g, members: g.members.filter((m) => m.kind === 'rail') }, 0.5)).toBeNull()
  })
})

describe('a plan with no guard', () => {
  it('has none, and no field for them', () => {
    const scene = buildScene(parseFloorPlan(flat()))
    expect(scene.guards).toBeUndefined()
    expect(sceneGuards(parseFloorPlan(flat()))).toEqual([])
  })
})
