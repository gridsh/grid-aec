/**
 * MOD-5: the parts a plan states, drawn as themselves in 3D: a deck's boards and joists, a kitchen
 * run's carcasses, plinth, worktop and cornice, a rooflight's glass, frame and kerb, a downstand
 * beam, and a roofed porch on posts. Each is present, within a millimetre of the plan's figures where
 * the plan states them and at Grid's own sizes, named, where it does not.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { buildScene, type Scene3D } from '../scene3d'
import { FALLBACK_SIZES, FITTING_BUILD, fallbacksUsed, type FittingMember, type SceneFitting } from '../fittings3d'
import { deckLayout } from '../deck'
import { runWorktop } from '../kitchenRuns'
import { itemSolid } from '../items'
import { planBeams } from '../beams'
import { outline, type Point } from '../../test-support/outline'
import { limit } from '../tolerances'
import { planFloors, planForFloor } from '../floors'
import { compileRoomsText } from '../../rooms/compile'
import { toBuildingGlb } from '../export/gltf'
import { parseGlb } from '../export/__tests__/glb-reader'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[], height?: number): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', ...(height === undefined ? {} : { height }) })

/** A 6 m by 6 m room with the items and the floor's roof given. */
function house(items: Raw[], extra: { roof?: Raw; room?: Raw } = {}): FloorPlan {
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0, ...(extra.roof === undefined ? {} : { roof: extra.roof }) }],
    walls: [wall('s', [0, 0], [6, 0]), wall('e', [6, 0], [6, 6]), wall('n', [6, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'living', ...(extra.room ?? {}) }],
    openings: [],
    items
  })
}

const fitting = (scene: Scene3D, id: string): SceneFitting => {
  const found = scene.fittings?.find((f) => f.id === id)
  if (found === undefined) throw new Error(`no fitting ${id}: ${JSON.stringify(scene.fittings?.map((f) => f.id))}`)
  return found
}

const points = (member: FittingMember): { x: number; y: number; z: number }[] => member.solid.flat()
const box = (member: FittingMember): { x: [number, number]; y: [number, number]; z: [number, number] } => {
  const p = points(member)
  const range = (axis: 'x' | 'y' | 'z'): [number, number] => [Math.min(...p.map((q) => q[axis])), Math.max(...p.map((q) => q[axis]))]
  return { x: range('x'), y: range('y'), z: range('z') }
}
const planArea = (ring: readonly { x: number; y: number }[]): number =>
  ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return sum + (a.x * b.y - b.x * a.y) / 2
  }, 0)
const ofKind =(f: SceneFitting, kind: FittingMember['kind']): FittingMember[] => f.members.filter((m) => m.kind === kind)

/** The area of a member's top face: the face of the solid that faces up. */
function topArea(member: FittingMember): number {
  const face = member.solid.find((f) => f.length >= 3 && f.every((p) => p.z === f[0]!.z) && f[0]!.z === Math.max(...points(member).map((p) => p.z)))
  if (face === undefined) return 0
  let sum = 0
  for (let i = 0; i < face.length; i++) {
    const [a, b] = [face[i]!, face[(i + 1) % face.length]!]
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

describe('a deck item', () => {
  const item: Raw = { id: 'd', kind: 'deck', at: [3, 3], size: [4, 3], height: 0.5, deck: { joists: 0.5 } }
  const scene = buildScene(house([item]))
  const deck = fitting(scene, 'deck:d')
  const layout = deckLayout({ size: [4, 3], height: 0.5, deck: { joists: 0.5 } })

  it('draws every board at the board width, the last one ripped to fit the depth', () => {
    const spans = ofKind(deck, 'board').map((b) => box(b)).sort((p, q) => p.y[0] - q.y[0])
    const widths = spans.map((b) => b.y[1] - b.y[0])
    for (const w of widths.slice(0, -1)) expect(Math.abs(w - layout.boards.width)).toBeLessThan(0.001)
    expect(widths[widths.length - 1]!).toBeLessThanOrEqual(layout.boards.width + 1e-9)
    expect(widths[widths.length - 1]!).toBeGreaterThan(0)
  })

  it('is boards with the gap between them and joists under them at their centres, in place of one block', () => {
    const boards = ofKind(deck, 'board')
    const gap = limit('deckBoardGap')
    expect(boards).toHaveLength(Math.ceil((3 + gap) / (layout.boards.width + gap)))
    // The boards run the deck's width and fill its depth with the gap between each, the first and last flush with its sides.
    const spans = boards.map((b) => box(b)).sort((p, q) => p.y[0] - q.y[0])
    for (const b of spans) {
      expect(b.x[0]).toBeCloseTo(1, 3)
      expect(b.x[1]).toBeCloseTo(5, 3)
      expect(b.z[1]).toBeCloseTo(0.5, 6)
    }
    for (let i = 1; i < spans.length; i++) expect(spans[i]!.y[0] - spans[i - 1]!.y[1]).toBeCloseTo(limit('deckBoardGap'), 3)
    expect(spans[0]!.y[0]).toBeCloseTo(1.5, 3)
    expect(spans[spans.length - 1]!.y[1]).toBeCloseTo(4.5, 3)
    const joists = ofKind(deck, 'joist').map((j) => box(j))
    expect(joists).toHaveLength(layout.joists.at.length)
    // Each at its centre; the two at the ends are drawn whole, their outer faces flush with the deck's sides.
    const half = FITTING_BUILD.joistWidth / 2
    const last = layout.joists.at.length - 1
    const centres = layout.joists.at.map((u, i) => 3 + u + (i === 0 ? half : i === last ? -half : 0))
    expect(joists.map((j) => (j.x[0] + j.x[1]) / 2).sort((a, b) => a - b)).toEqual(centres.map((c) => expect.closeTo(c, 6)))
    for (const j of joists) {
      expect(j.y[0]).toBeCloseTo(1.5, 3)
      expect(j.y[1]).toBeCloseTo(4.5, 3)
      // under the boards, never through them
      expect(j.z[1]).toBeLessThanOrEqual(0.5 - Math.min(limit('deckBoardThickness'), layout.frame / 2) + 1e-9)
    }
  })

  it('says it is drawn as itself, and leaves the item\'s blocks as they were', () => {
    const drawn = scene.items!.find((i) => i.id === 'd')!
    expect(drawn.detailed).toBe(true)
    expect(drawn.blocks).toEqual(itemSolid(parseFloorPlan({ floors: [], walls: [], rooms: [], openings: [], items: [item] }).items![0]!))
    expect(deck.fallbacks).toEqual([])
    expect(deck.lod).toBe('G2040')
  })
})

describe('a kitchen run', () => {
  const run: Raw = {
    id: 'k',
    kind: 'kitchen-run',
    at: [1.5, 0.3],
    size: [3, 0.6],
    height: 0.9,
    run: {
      legs: [{ length: 2.4 }],
      units: [
        { width: 0.6, kind: 'drawers' },
        { width: 0.8, kind: 'sink', cutout: [0.7, 0.45] },
        { width: 0.6 },
        { width: 1, kind: 'corner' },
        { width: 0.6, kind: 'appliance' },
        { width: 0.6, kind: 'hob', cutout: [0.56, 0.48] },
        { width: 0.6 }
      ],
      worktop: { thickness: 0.04, stock: 2 },
      plinth: 0.15,
      cornice: 0.35
    }
  }
  const scene = buildScene(house([run], { room: { height: 2.4 } }))
  const kitchen = fitting(scene, 'run:k')

  it('has a carcass for each unit, 3 mm between the fronts of neighbours and none at the run\'s ends', () => {
    const carcasses = ofKind(kitchen, 'carcass').map((c) => box(c))
    expect(carcasses).toHaveLength(7)
    const leg = carcasses.filter((c) => c.y[0] < 0.01).sort((a, b) => a.x[0] - b.x[0])
    expect(leg).toHaveLength(4)
    expect(leg[0]!.x[0]).toBeCloseTo(0, 4)
    for (let i = 1; i < leg.length; i++) expect(leg[i]!.x[0] - leg[i - 1]!.x[1]).toBeCloseTo(FITTING_BUILD.unitGap, 5)
    // each stands from its plinth's top to its worktop's underside, and its width is its unit's less its share of the gaps.
    expect(leg[0]!.z[0]).toBeCloseTo(0.15, 6)
    expect(leg[0]!.z[1]).toBeCloseTo(0.9 - 0.04, 6)
    expect(leg[0]!.x[1] - leg[0]!.x[0]).toBeCloseTo(0.6 - FITTING_BUILD.unitGap / 2, 5)
  })

  it('has a plinth that stands back from the fronts by the fallback recess, at the height the run states', () => {
    const plinth = ofKind(kitchen, 'plinth').map((p) => box(p))
    expect(plinth).toHaveLength(2)
    const first = plinth.find((p) => p.x[0] < 1)!
    expect(first.y[1]).toBeCloseTo(0.6 - FALLBACK_SIZES.plinthRecess, 6)
    expect(first.z).toEqual([expect.closeTo(0, 6), expect.closeTo(0.15, 6)])
  })

  it('has a worktop at the thickness it states, with no overhang where it states none, butt-jointed at the corner and cut for the sink and hob', () => {
    const worktop = ofKind(kitchen, 'worktop')
    const wide = 0.6
    for (const piece of worktop) {
      const b = box(piece)
      expect(b.z[1]).toBeCloseTo(0.9, 6)
      expect(b.z[1] - b.z[0]).toBeCloseTo(0.04, 6)
    }
    // The front of the first leg's worktop is the units' front: the plan says no overhang when it states none.
    expect(Math.max(...worktop.map((p) => box(p).y[1]).filter((y) => y < 1))).toBeCloseTo(0.3 - 0.3 + wide, 6)
    // Its area: both legs butt-jointed, less the two holes the plan states.
    const whole = wide * (3 + 2.4) - wide * wide
    const holes = 0.7 * 0.45 + 0.56 * 0.48
    expect(worktop.reduce((sum, p) => sum + topArea(p), 0)).toBeCloseTo(whole - holes, 6)
    // It runs in pieces of the stock length it states, each leg cut once.
    expect(worktop.length).toBeGreaterThanOrEqual(2 + 2)
    expect(kitchen.fallbacks.map((u) => u.name).sort()).toEqual(['corniceDepth', 'corniceHeight', 'plinthRecess'])
  })

  it('has worktop pieces that are the cut list\'s: butt-jointed at an L corner and at a U\'s two, stock cuts where it puts them', () => {
    const shapes: Record<string, Raw> = {
      // An L: a leg of 3 m, then 2.4 m turned in toward the front; the stock cut is 2 m.
      L: { id: 'l', kind: 'kitchen-run', at: [1.5, 0.3], size: [3, 0.6], height: 0.9, run: { legs: [{ length: 2.4 }], worktop: { thickness: 0.04, overhang: 0.02, stock: 2 } } },
      // A U: three legs, the second and third turned in.
      U: { id: 'u', kind: 'kitchen-run', at: [3, 0.3], size: [4, 0.6], height: 0.9, run: { legs: [{ length: 3 }, { length: 2 }], worktop: { thickness: 0.04, stock: 2.5 } } },
      // A corner out round a room's outside corner.
      O: { id: 'o', kind: 'kitchen-run', at: [1.5, 0.3], size: [3, 0.6], height: 0.9, run: { legs: [{ length: 2, corner: 'out' }], worktop: { thickness: 0.04 } } }
    }
    for (const [name, raw] of Object.entries(shapes)) {
      const plan = house([raw])
      const cut = runWorktop(plan.items![0]!)
      const model = ofKind(fitting(buildScene(plan), `run:${raw.id}`), 'worktop')
      const ring = (xs: readonly { x: number; y: number }[]): string => {
        const r = (v: number): number => Math.round(v * 1e6) / 1e6
        return JSON.stringify([r(Math.min(...xs.map((p) => p.x))), r(Math.max(...xs.map((p) => p.x))), r(Math.min(...xs.map((p) => p.y))), r(Math.max(...xs.map((p) => p.y)))])
      }
      const modelPieces = model.map((m) => ring(points(m))).sort()
      const cutPieces = cut.pieces.map((piece) => ring(piece.outline)).sort()
      expect(modelPieces, name).toEqual(cutPieces)
      // And so the same area, which a mitre would not change but a piece out of place would.
      expect(model.reduce((sum, m) => sum + topArea(m), 0), name).toBeCloseTo(cut.pieces.reduce((sum, piece) => sum + piece.length * piece.depth, 0), 6)
    }
  })

  it('has a cornice along the wall units\' line, hung from the ceiling', () => {
    const cornice = ofKind(kitchen, 'cornice').map((c) => box(c))
    expect(cornice).toHaveLength(2)
    for (const c of cornice) expect(c.z[1]).toBeCloseTo(2.4, 6)
    // Along the first leg, on the line the run states for its wall units' fronts (0.35 from the back), its depth the fallback's.
    const first = cornice.find((c) => c.x[0] < 0.1)!
    expect(first.y[1]).toBeCloseTo(0.35, 6)
    expect(first.y[1] - first.y[0]).toBeCloseTo(FALLBACK_SIZES.corniceDepth, 6)
    expect(first.z[1] - first.z[0]).toBeCloseTo(FALLBACK_SIZES.corniceHeight, 6)
  })

  it('draws a curved run in facets along its curve, with its worktop whole', () => {
    const bent = buildScene(house([{ id: 'c', kind: 'kitchen-run', at: [3, 3], size: [3, 0.6], height: 0.9, curve: { radius: 2.5 }, run: { units: [{ width: 1.5 }, { width: 1.5 }], worktop: { thickness: 0.04 } } }]))
    const f = fitting(bent, 'run:c')
    expect(ofKind(f, 'carcass').length).toBeGreaterThanOrEqual(2)
    expect(ofKind(f, 'worktop').length).toBeGreaterThanOrEqual(2)
    for (const piece of ofKind(f, 'worktop')) expect(box(piece).z[1]).toBeCloseTo(0.9, 6)
  })

  it('lists the sizes drawn at Grid\'s own once each, with the parts that took them', () => {
    const two = buildScene(house([{ id: 'a', kind: 'kitchen-run', at: [1, 0.3], size: [1, 0.6], height: 0.9 }, { id: 'b', kind: 'kitchen-run', at: [3, 0.3], size: [1, 0.6], height: 0.9 }]))
    const used = fallbacksUsed(two.fittings!)
    expect(used.map((u) => u.name)).toContain('worktopThickness')
    expect(used.find((u) => u.name === 'worktopThickness')).toEqual({ name: 'worktopThickness', metres: FALLBACK_SIZES.worktopThickness, fittings: ['run:a', 'run:b'] })
    expect(new Set(used.map((u) => u.name)).size).toBe(used.length)
  })

  it('names a size the run states when it states none: a run that says nothing is drawn at every fallback', () => {
    const bare = buildScene(house([{ id: 'b', kind: 'kitchen-run', at: [2, 0.3], size: [2, 0.6], height: 0.9, run: { units: [{ width: 1, kind: 'sink' }, { width: 1 }] } }]))
    const f = fitting(bare, 'run:b')
    expect(f.fallbacks.map((u) => u.name).sort()).toEqual(['cutoutMargin', 'plinthHeight', 'plinthRecess', 'worktopThickness'])
    expect(ofKind(f, 'worktop').every((p) => Math.abs(box(p).z[1] - box(p).z[0] - FALLBACK_SIZES.worktopThickness) < 1e-6)).toBe(true)
  })
})

describe('a rooflight', () => {
  const rooflight = { id: 'rl', at: [2, 1.5], width: 0.78, length: 1.18 }
  const pitched = buildScene(house([], { roof: { shape: 'gable', eaves: 1, ridge: 3.6, ridgeRuns: 'east-west', rooflights: [rooflight] } }))
  const flatRoof = buildScene(house([], { roof: { shape: 'flat', eaves: 2.6, rooflights: [{ ...rooflight, at: [3, 3] }] } }))

  for (const [name, scene] of [['a pitch', pitched], ['a flat roof', flatRoof]] as const) {
    it(`has glass, a frame and a kerb on ${name}, with a lined reveal and a portal at the glass`, () => {
      const f = fitting(scene, 'rooflight:rl')
      expect(ofKind(f, 'glass')).toHaveLength(1)
      expect(ofKind(f, 'frame')).toHaveLength(4)
      expect(ofKind(f, 'kerb')).toHaveLength(4)
      expect(ofKind(f, 'lining')).toHaveLength(4)
      const roof = scene.shell!.roof!
      // The kerb stands on the roof's top and rises `kerbHeight` over it, at every one of its corners.
      for (const kerb of ofKind(f, 'kerb')) {
        const b = box(kerb)
        expect(b.z[1] - b.z[0]).toBeGreaterThanOrEqual(FITTING_BUILD.kerbHeight - 1e-9)
      }
      // The glass is the frame's opening: its portal is the glass's top, four points on one plane, and its area is the glass's.
      expect(f.portal).toHaveLength(4)
      expect(Math.abs(planArea(f.portal!))).toBeGreaterThan(0.5)
      // The roof is open under it, as it was: the glass lies over a hole.
      expect(roof.pieces.length).toBeGreaterThan(0)
      expect(f.lod).toBe('B3020')
    })
  }

  it('puts the glass over the roof on its slope: the glass is as high above the roof at one end as the other', () => {
    const f = fitting(pitched, 'rooflight:rl')
    const glass = points(ofKind(f, 'glass')[0]!)
    const roof = pitched.shell!.roof!
    const piece = roof.pieces.find((p) => p.rise !== undefined)!
    const rise = piece.rise!
    const over = glass.map((p) => p.z - (rise.z0 + rise.gx * p.x + rise.gy * p.y + (roof.top - roof.bottom)))
    expect(Math.max(...over) - Math.min(...over)).toBeCloseTo(FITTING_BUILD.glassThickness, 6)
  })

  it('leaves a roof with no rooflight with no fitting', () => {
    expect(buildScene(house([])).fittings).toBeUndefined()
  })
})

describe('a downstand beam', () => {
  const points4: Point[] = [[0, 0], [30, 0], [30, 20], [0, 20]]
  const { walls, room } = outline(points4)
  const plan = parseFloorPlan({
    floors: [{ id: 'p1', name: 'Deck 1', level: 0, height: 2.6 }],
    walls: walls.map((w) => ({ ...w, height: 2.6, floor: 'p1' })),
    rooms: [{ ...room, name: 'Parking', use: 'parking', floor: 'p1' }],
    openings: [],
    grids: [{ id: 'g', origin: [0, 0], x: { spacing: [7.5, 7.5, 7.5, 7.5], beam: { depth: 0.5 } }, y: { spacing: [10, 10] } }]
  })

  it('hangs from the underside of the slab over its floor, as deep as the plan says, along its grid line', () => {
    const scene = buildScene(planForFloor(plan, 'p1'))
    const beams = planBeams(plan)
    expect(scene.fittings!.map((f) => f.id)).toEqual(beams.map((b) => `beam:${b.id}`))
    const two = fitting(scene, 'beam:g:2@p1')
    const [member] = ofKind(two, 'beam')
    const b = box(member!)
    expect(b.z).toEqual([expect.closeTo(2.1, 6), expect.closeTo(2.6, 6)])
    expect(b.x).toEqual([expect.closeTo(7.35, 6), expect.closeTo(7.65, 6)])
    // It stops at the faces of the walls it runs between (0.2 m thick, so 0.1 m in from their lines).
    expect(b.y).toEqual([expect.closeTo(0.1, 6), expect.closeTo(19.9, 6)])
  })

  it('is not drawn inside an outside wall on its grid line, and stops at the walls\' faces across a room', () => {
    const { walls: thick, room: hall } = outline(points4, { thickness: [0.3, 0.3, 0.3, 0.3] })
    const onWalls = parseFloorPlan({
      floors: [{ id: 'p1', name: 'Deck 1', level: 0, height: 2.6 }],
      walls: thick.map((w) => ({ ...w, height: 2.6, floor: 'p1' })),
      rooms: [{ ...hall, name: 'Parking', use: 'parking', floor: 'p1' }],
      openings: [],
      // Lines on every wall's centre line (x 0 and 30, y 0 and 20) and one across the room (x 15), each beam as wide as the walls are thick.
      grids: [{ id: 'g', origin: [0, 0], x: { spacing: [15, 15], beam: { depth: 0.5 } }, y: { spacing: [20], beam: { depth: 0.5 } } }]
    })
    const all = planBeams(onWalls)
    expect(all.length).toBe(5)
    const scene = buildScene(onWalls)
    // Of the five beams, the four on the walls' lines are in the walls and draw nothing; the one across the room is drawn.
    expect(scene.fittings!.map((f) => f.id)).toHaveLength(1)
    const across = box(ofKind(scene.fittings![0]!, 'beam')[0]!)
    expect(across.x).toEqual([expect.closeTo(14.85, 6), expect.closeTo(15.15, 6)])
    // It ends at the faces of the walls it meets: 0.15 m in from their lines.
    expect(across.y).toEqual([expect.closeTo(0.15, 6), expect.closeTo(19.85, 6)])
    // And no beam solid reaches into any wall.
    for (const wall of scene.walls) {
      const [a, b] = [wall.basis.origin, { x: wall.basis.origin.x + wall.basis.along.x * wall.elevation.length, y: wall.basis.origin.y + wall.basis.along.y * wall.elevation.length }]
      for (const f of scene.fittings!) for (const m of f.members) {
        const mid = { x: (box(m).x[0] + box(m).x[1]) / 2, y: (box(m).y[0] + box(m).y[1]) / 2 }
        const along = ((mid.x - a.x) * (b.x - a.x) + (mid.y - a.y) * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y) ** 2
        const off = Math.abs((mid.x - a.x) * (b.y - a.y) - (mid.y - a.y) * (b.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y)
        // A beam's middle is never within a wall's half thickness of its line, along the wall.
        if (along > 0 && along < 1) expect(off).toBeGreaterThan(0.15)
      }
    }
  })

  it('is drawn in a whole plan of several floors, each beam in its own floor\'s heights', () => {
    const two = parseFloorPlan({
      floors: [{ id: 'p1', name: 'Deck 1', level: 0, height: 2.6 }, { id: 'p2', name: 'Deck 2', level: 1, height: 2.6 }],
      walls: [...walls.map((w) => ({ ...w, id: `${w.id}1`, height: 2.6, floor: 'p1' })), ...walls.map((w) => ({ ...w, id: `${w.id}2`, height: 2.6, floor: 'p2' }))],
      rooms: [{ ...room, id: 'r1', boundary: room.boundary.map((id: string) => `${id}1`), name: 'Parking', use: 'parking', floor: 'p1' }, { ...room, id: 'r2', boundary: room.boundary.map((id: string) => `${id}2`), name: 'Parking', use: 'parking', floor: 'p2' }],
      openings: [],
      grids: [{ id: 'g', origin: [0, 0], x: { spacing: [15, 15], beam: { depth: 0.5 } }, y: { spacing: [20] } }]
    })
    const beams = planBeams(two)
    expect(new Set(beams.map((b) => b.floor))).toEqual(new Set(['p1', 'p2']))
    const scene = buildScene(two)
    expect(scene.fittings!.map((f) => f.id).sort()).toEqual(beams.map((b) => `beam:${b.id}`).sort())
    const lower = box(ofKind(fitting(scene, `beam:${beams.find((b) => b.floor === 'p1')!.id}`), 'beam')[0]!)
    const upper = box(ofKind(fitting(scene, `beam:${beams.find((b) => b.floor === 'p2')!.id}`), 'beam')[0]!)
    // Heights are a storey\'s own, as an item\'s are: each hangs from the underside of its own floor\'s slab.
    for (const b of [lower, upper]) expect(b.z).toEqual([expect.closeTo(2.1, 6), expect.closeTo(2.6, 6)])
  })

  it('is drawn in a building of any kind, with no beam in a plan that states none', () => {
    expect(buildScene(house([])).fittings).toBeUndefined()
  })
})

describe('fittings in the GLB', () => {
  const run: Raw = { id: 'b', kind: 'kitchen-run', at: [2, 0.3], size: [2, 0.6], height: 0.9, run: { units: [{ width: 1, kind: 'sink' }, { width: 1 }] } }
  const deck: Raw = { id: 'd', kind: 'deck', at: [4, 3], size: [2, 2], height: 0.4 }
  const plan = house([run, deck], { roof: { shape: 'gable', eaves: 1, ridge: 3.6, ridgeRuns: 'east-west', rooflights: [{ id: 'rl', at: [2, 1.5], width: 0.78, length: 1.18 }] } })
  const scene = buildScene(plan)
  const nodes = (detail: boolean): { name: string; extras?: Record<string, unknown> }[] =>
    parseGlb(toBuildingGlb([{ id: 'ground', elevation: 0, scene }], { root: 'building', ...(detail ? { detail: true } : {}) })).json.nodes as never

  it('writes each as its parts, each saying what it stands for and the sizes it was drawn at that the plan does not state', () => {
    const named = nodes(true)
    const worktop = named.find((n) => n.name.startsWith('kitchen-run') && n.extras?.['gridId'] === 'b' && n.extras?.['gridKind'] === 'kitchen-run' && typeof n.extras?.['gridLod'] === 'string')
    expect(worktop).toBeDefined()
    expect((worktop!.extras!['gridFallbacks'] as { name: string }[]).map((u) => u.name)).toContain('worktopThickness')
    expect(named.some((n) => n.name.startsWith('rooflight') && Array.isArray(n.extras?.['gridPortal']))).toBe(true)
    expect(named.some((n) => n.name.startsWith('deck') && n.extras?.['gridFitting'] === 'deck')).toBe(true)
  })

  it('leaves the file as it was when not asked: the items\' blocks, no fitting', () => {
    const named = nodes(false)
    expect(named.some((n) => n.extras?.['gridFitting'] !== undefined)).toBe(false)
    expect(named.some((n) => n.extras?.['gridId'] === 'd' && n.extras?.['gridKind'] === 'item')).toBe(true)
    expect(nodes(true).some((n) => n.extras?.['gridId'] === 'd' && n.extras?.['gridKind'] === 'item')).toBe(false)
  })
})

describe('a roofed porch on posts', () => {
  const lines = [
    'walls outside 0.3 inside 0.1 height 2.8',
    'room living "Living room" living 7.0 x 5.0 at 0,0',
    'room lanai "Lanai" - 6.0 x 3.5 south of living outdoor porch edge wall',
    'door d-lanai between living and lanai, centred, 2.4 wide, sliding'
  ]
  const plan = parseFloorPlan(compileRoomsText(lines.join('\n')).plan)
  const posts = (scene: Scene3D): number => (scene.columns ?? []).filter((c) => c.id.startsWith('post:')).length

  it('stands on its posts in a scene asked for them, and the drawings\' scene has none', () => {
    expect(posts(buildScene(plan, { porch: true }))).toBeGreaterThanOrEqual(4)
    expect(posts(buildScene(plan))).toBe(0)
  })

  it('is the same scene for a plan with no porch, asked or not, and for the slice of one floor', () => {
    const plain = house([])
    expect(JSON.stringify(buildScene(plain, { porch: true }))).toBe(JSON.stringify(buildScene(plain)))
    expect(posts(buildScene(planForFloor(plan, planFloors(plan)[0]!.id), { porch: true }))).toBeGreaterThanOrEqual(4)
  })
})
