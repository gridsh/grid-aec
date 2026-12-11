/**
 * LIN-3: scale figures placed in sections, elevations, interior elevations, presentation plans
 * and paraline views of stand-in buildings: feet on the floor or the ground, no annotation
 * touched, windows and the entrance's leaf kept clear, no two alike on a sheet, the finest pen,
 * the same bytes for the same seed, and a moved wall changing only the figures of its rooms.
 */
import { describe, expect, it } from 'vitest'
import { planSection, type SectionLine } from '../../geometry/section'
import { planFacade, facadeGroundAt } from '../../geometry/facade'
import { roomElevation, type InteriorElevation } from '../../geometry/interiorElevation'
import { indexPlan } from '../../geometry/plan'
import { blake3Hex } from '../../recipes'
import { tolerance } from '../../geometry/tolerances'
import type { FloorPlan } from '../../types/floorplan'
import { facadeFigures, figureCards, interiorFigures, planFigures, sectionFigures } from '../drawings'
import { figureMarks } from '../look'
import { FIGURE_LIMITS } from '../limits'
import { newFigureSheet, type FigureDrawingAsk } from '../place'
import { asPolygons, multiArea, overlap, ringArea2 } from '../outline'
import { itemFrame, placeAnchors, planPlaces } from '../anchors'
import type { Box, DrawingFigures, DrawnFigure, FigureSaid, FigureSettings, FigureWish, Point } from '../types'
import { hall, hallWithParapet, house, tower } from './buildings'

const SETTINGS: FigureSettings = { treatment: 'white', seed: 7, density: 1 }
const ask = (over: Partial<FigureDrawingAsk> = {}, settings: Partial<FigureSettings> = {}): FigureDrawingAsk => ({ figures: { ...SETTINGS, ...settings }, scale: 100, ...over })
const ACROSS: SectionLine = { from: { x: -1, y: 3.2 }, to: { x: 22, y: 3.2 }, toward: 'left' }
const NEAR_FRONT: SectionLine = { from: { x: -1, y: 1.2 }, to: { x: 22, y: 1.2 }, toward: 'left' }
const bytes = (d: unknown): string => JSON.stringify(d)
const paper = (scale: number, mm: number): number => (mm * scale) / 1000
const lowest = (f: DrawnFigure): number => Math.min(...f.rings.flatMap((r) => r.map((p) => p[1])))
const leftOut = (said: readonly FigureSaid[], place: string, why?: string): number =>
  said.reduce((n, s) => n + (s.code === 'lines/figure-left-out' && s.place === place && (why === undefined || s.why === why) ? s.count : 0), 0)
const peopleIn = (d: DrawingFigures, room: string): number => d.figures.filter((f) => f.room === room).reduce((n, f) => n + f.statures.length, 0)
const unique = (d: { readonly figures: readonly DrawnFigure[] }): boolean => new Set(d.figures.map((f) => f.part)).size === d.figures.length
const touches = (a: Box, b: Box): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const rect = (b: Box) => [[[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]]] as [number, number][][][]
const interior = (plan: FloorPlan, room: string, wall: string): InteriorElevation => {
  const e = roomElevation(plan, room, wall)
  if ('refused' in e) throw new Error(e.refused)
  return e
}

describe('figures in a section', () => {
  const plan = hall()
  const section = planSection(plan, ACROSS)
  const drawn = sectionFigures(plan, section, ask())

  it('stands one figure or group in each room it cuts that a person would be in, and none in a store', () => {
    const rooms = drawn.figures.map((f) => f.room)
    expect(new Set(rooms).size).toBe(rooms.length)
    expect(rooms).not.toContain('store')
    expect(drawn.figures.length).toBeGreaterThanOrEqual(5)
    expect(drawn.said[0]).toEqual({ code: 'lines/figure-note', least: 1.5, most: 1.92 })
  })

  it('puts every figure\'s feet on its room\'s floor, or on a tread of the stair, within 0.1 mm on paper', () => {
    for (const f of drawn.figures) {
      const room = section.rooms.find((r) => r.room === f.room)!
      expect(Math.abs(lowest(f) - f.feet[1]), f.part).toBeLessThanOrEqual(paper(100, FIGURE_LIMITS.feetOnLine))
      if (f.pose === 'climb') expect(f.feet[1]).toBeGreaterThan(room.floorLevel)
      else expect(f.feet[1], f.part).toBeCloseTo(room.floorLevel, 6)
    }
  })

  it('keeps 0.2 m from the walls the section cuts and stays under the ceiling', () => {
    for (const f of drawn.figures) {
      const room = section.rooms.find((r) => r.room === f.room)!
      expect(f.box[0], f.part).toBeGreaterThanOrEqual(room.from + FIGURE_LIMITS.cutWallClear - 1e-9)
      expect(f.box[2], f.part).toBeLessThanOrEqual(room.to - FIGURE_LIMITS.cutWallClear + 1e-9)
      // Over a stair the floors above are open, so a figure climbing it keeps under no one storey's ceiling.
      if (f.pose !== 'climb') expect(f.box[3], f.part).toBeLessThanOrEqual(room.floorLevel + room.height + 1e-9)
    }
  })

  it('climbs the stair on its tread, seats a person only on a real seat, and works at the kitchen run', () => {
    const climbing = drawn.figures.find((f) => f.room === 'stair')
    expect(climbing?.slot).toBe('stair/st#flight-1')
    expect(climbing?.pose).toBe('climb')
    for (const f of drawn.figures.filter((g) => g.pose === 'sit')) expect(f.slot).toMatch(/^item\/[^#]+#seat$/)
    expect(drawn.figures.find((f) => f.room === 'kitchen')?.slot).toBe('item/run#front')
  })

  it('gives the same bytes for the same plan, section and seed, and other figures for another seed', () => {
    expect(bytes(sectionFigures(plan, section, ask()))).toBe(bytes(drawn))
    expect(bytes(sectionFigures(plan, section, ask({}, { seed: 8 })))).not.toBe(bytes(drawn))
    expect(blake3Hex(new TextEncoder().encode(bytes(drawn)))).toBe(SECTION_HASH)
  })

  it('rounds every point to the micrometre and sorts the figures by part', () => {
    const parts = drawn.figures.map((f) => f.part)
    expect(parts).toEqual([...parts].sort())
    for (const f of drawn.figures) for (const r of f.rings) for (const [x, y] of r) {
      expect(Math.abs(x * 1e6 - Math.round(x * 1e6))).toBeLessThan(1e-6)
      expect(Math.abs(y * 1e6 - Math.round(y * 1e6))).toBeLessThan(1e-6)
    }
  })

  it('draws none at 1:500, says so, and draws them at 1:200', () => {
    const small = sectionFigures(plan, section, ask({ scale: 500 }))
    expect(small.figures).toEqual([])
    expect(small.said).toEqual([{ code: 'lines/figure-left-out', count: expect.any(Number), why: 'too-small' }])
    expect(sectionFigures(plan, section, ask({ scale: 200 })).figures.length).toBeGreaterThan(0)
  })

  it('draws nothing when off, and nothing of its own at density 0', () => {
    expect(sectionFigures(plan, section, { figures: 'off', scale: 100 })).toEqual({ figures: [], said: [] })
    expect(sectionFigures(plan, section, ask({}, { density: 0 })).figures).toEqual([])
  })

  it('touches no annotation: a box and a millimetre round it are kept clear, the figure moved or dropped and counted', () => {
    const avoid: Box[] = drawn.figures.map((f) => [f.feet[0] - 0.05, f.feet[1] + 1, f.feet[0] + 0.05, f.feet[1] + 1.2])
    const moved = sectionFigures(plan, section, ask({ avoid }))
    const clear = paper(100, FIGURE_LIMITS.annotationClear)
    for (const f of moved.figures) for (const b of avoid) expect(touches([f.box[0] - clear, f.box[1] - clear, f.box[2] + clear, f.box[3] + clear], b), f.part).toBe(false)
    const left = moved.said.filter((s) => s.code === 'lines/figure-left-out')
    const count = left.reduce((n, s) => n + ('count' in s ? s.count : 0), 0)
    expect(moved.figures.length + count).toBeGreaterThanOrEqual(drawn.figures.length)
  })

  it('draws no child in a laboratory, whatever the seed', () => {
    for (let seed = 0; seed < 25; seed++) {
      const lab = sectionFigures(plan, section, ask({}, { seed })).figures.filter((f) => f.room === 'lab')
      for (const f of lab) expect(f.recipe).not.toMatch(/child/)
    }
  })

  it('answers a wish: two people talking in the foyer, nobody upstairs', () => {
    const wished = sectionFigures(plan, section, ask({}, { wish: [{ place: 'Foyer', activity: 'talk', count: 2, facing: null }, { place: 'first', activity: 'stand', count: 0, facing: null }] }))
    expect(wished.figures.filter((f) => f.floor === 'first')).toEqual([])
    const foyer = wished.figures.filter((f) => f.room === 'foyer')
    expect(foyer).toHaveLength(1)
    expect(foyer[0]!.recipe).toBe('figure/talking-pair')
    expect(foyer[0]!.statures).toHaveLength(2)
  })

  it('turns a wished figure to what the wish names it faces: the viewer, or an item of its room', () => {
    const facing = sectionFigures(plan, section, ask({}, { wish: [{ place: 'foyer', activity: 'stand', count: 1, facing: 'viewer' }] }))
    expect(facing.figures.find((f) => f.room === 'foyer')?.view).toBe('front')
    const facingOnPlan = (facing: string | null) => planFigures(plan, { ...ask({}, { wish: [{ place: 'kitchen', activity: 'stand', count: 1, facing }] }), floor: 'ground', presentation: true }).figures.filter((f) => f.room === 'kitchen')
    const run = facingOnPlan('run')
    expect(run).toHaveLength(1)
    // Standing at the run, the figure faces it already; turned to the door it stands otherwise.
    expect(bytes(run)).toBe(bytes(facingOnPlan(null)))
    expect(bytes(facingOnPlan('d2'))).not.toBe(bytes(run))
  })

  it('gives two wishes in one room their own places and parts', () => {
    const wish: FigureWish[] = [{ place: 'foyer', activity: 'talk', count: 2, facing: null }, { place: 'foyer', activity: 'stand', count: 1, facing: null }]
    for (const seed of [7, 1, 2]) {
      const out = sectionFigures(plan, section, ask({}, { seed, wish }))
      expect(peopleIn(out, 'foyer'), `${seed}`).toBe(3)
      expect(unique(out), `${seed}`).toBe(true)
    }
  })

  it('draws three talking as a pair and one more talking beside it, and counts no more than were wished', () => {
    const three: FigureWish[] = [{ place: 'foyer', activity: 'talk', count: 3, facing: null }]
    const out = sectionFigures(plan, section, ask({}, { wish: three }))
    expect(peopleIn(out, 'foyer')).toBe(3)
    expect(out.figures.filter((f) => f.room === 'foyer').map((f) => f.pose)).toEqual(['talk', 'talk'])
    const blocked = sectionFigures(plan, section, ask({ avoid: [[-100, -100, 100, 100]] }, { wish: three }))
    expect(peopleIn(blocked, 'foyer')).toBe(0)
    expect(leftOut(blocked.said, 'foyer')).toBe(3)
  })

  it('counts wished figures for a place the section does not cut', () => {
    const out = sectionFigures(plan, section, ask({}, { wish: [{ place: 'balcony', activity: 'lean', count: 2, facing: null }] }))
    expect(out.said).toContainEqual({ code: 'lines/figure-left-out', count: 2, why: 'not-shown', place: 'balcony' })
  })

  it('draws a seated wish where there is no seat standing instead, and says so', () => {
    const wished = sectionFigures(plan, section, ask({}, { wish: [{ place: 'kitchen', activity: 'sit', count: 1, facing: null }] }))
    expect(wished.figures.find((f) => f.room === 'kitchen')?.pose).not.toBe('sit')
    expect(wished.said).toContainEqual({ code: 'lines/figure-standing-instead', count: 1, place: 'kitchen' })
  })

  it('drops and counts what a wish asks for beyond what fits, and says a place the plan has not', () => {
    const wished = sectionFigures(plan, section, ask({}, { wish: [{ place: 'kitchen', activity: 'stand', count: 12, facing: null }, { place: 'Ballroom', activity: 'stand', count: 3, facing: null }] }))
    const kitchen = wished.figures.filter((f) => f.room === 'kitchen').length
    expect(kitchen).toBeGreaterThan(0)
    expect(kitchen).toBeLessThan(12)
    const dropped = wished.said.filter((s) => s.code === 'lines/figure-left-out' && 'place' in s && s.place === 'kitchen').reduce((n, s) => n + ('count' in s ? s.count : 0), 0)
    expect(kitchen + dropped).toBe(12)
    expect(wished.said).toContainEqual({ code: 'lines/figure-left-out', count: 3, why: 'unknown-place', place: 'Ballroom' })
  })

  it('draws no one climbing a stair too steep to climb, and says so', () => {
    const steep: FloorPlan = { ...plan, stairs: plan.stairs!.map((s) => ({ ...s, run: [[1.3, 1.6], [1.3, 3.4]] as [number, number][] })) }
    const out = sectionFigures(steep, planSection(steep, ACROSS), ask())
    expect(out.figures.find((f) => f.pose === 'climb')).toBeUndefined()
    expect(out.said).toContainEqual({ code: 'lines/figure-left-out', count: 1, why: 'stair-too-steep' })
  })
})

describe('feet on the line', () => {
  it('stands the people\'s soles on the line within 0.1 mm at 1:50, not a stick\'s tip, a pram\'s wheels or a suitcase', () => {
    const plan = hall()
    const section = planSection(plan, ACROSS)
    const onLine = paper(50, FIGURE_LIMITS.feetOnLine)
    const seen = new Set<string>()
    for (let seed = 0; seed < 16; seed++) {
      const drawn = [
        ...(['south', 'north', 'east', 'west'] as const).flatMap((side) => facadeFigures(plan, planFacade(plan, side), ask({ scale: 50 }, { seed })).figures),
        ...sectionFigures(plan, section, ask({ scale: 50 }, { seed, wish: [{ place: 'foyer', activity: 'push', count: 1, facing: null }] })).figures,
      ]
      for (const f of drawn) {
        if (f.soles === null) continue
        seen.add(f.recipe)
        expect(Math.abs(f.soles - f.feet[1]), `${seed} ${f.part} ${f.recipe}`).toBeLessThanOrEqual(onLine)
        if (f.from === undefined) expect(Math.abs(lowest(f) - f.feet[1]), `${seed} ${f.part}`).toBeLessThanOrEqual(onLine)
      }
    }
    expect(seen).toContain('figure/older-with-stick')
    expect(seen).toContain('figure/with-pram')
  })
})

describe('a seat at a table or a desk', () => {
  it('is read by Grid\'s own reach for a seating set: a chair just beyond it leaves the desk a place to stand at', () => {
    const standsAtDesk = (gap: number): boolean => {
      const plan = hall()
      const desk = plan.items!.find((it) => it.id === 'desk1')!
      const chair = plan.items!.find((it) => it.id === 'ch1')!
      const { front } = itemFrame(desk)
      const off = desk.size[1] / 2 + gap + chair.size[1] / 2
      const moved: FloorPlan = {
        ...plan,
        items: plan.items!.map((it) => (it.id === 'ch1' ? { ...it, at: [desk.at[0] + front.x * off, desk.at[1] + front.y * off] as [number, number], turn: (desk.turn ?? 0) + 180 } : it)),
      }
      const office = planPlaces(moved).find((p) => p.room.id === 'office')!
      return placeAnchors(moved, office).some((a) => a.slot === 'item/desk1#front')
    }
    const reach = tolerance('seatAtTable')
    expect(standsAtDesk(reach - 0.2)).toBe(false)
    expect(standsAtDesk(reach + 0.05)).toBe(true)
  })
})

describe('the settings', () => {
  it('refuse a seed that is not a whole number from 0', () => {
    const plan = hall()
    expect(() => sectionFigures(plan, planSection(plan, ACROSS), ask({}, { seed: 1.5 }))).toThrow(/figures\/bad-seed/)
    expect(() => sectionFigures(plan, planSection(plan, ACROSS), ask({}, { seed: -1 }))).toThrow(/figures\/bad-seed/)
  })
})

describe('moving one wall', () => {
  it('changes only the figures in the rooms it touches, in a section and in a presentation plan', () => {
    const plan = hall()
    const index = indexPlan(plan)
    const wall = [...index.roomsByWall.entries()].find(([, rooms]) => rooms.map((r) => r.id).sort().join() === 'cafe,kitchen')![0]
    const moved: FloorPlan = {
      ...plan,
      walls: plan.walls.map((w) => (w.id === wall ? { ...w, start: [w.start[0] + 0.4, w.start[1]] as [number, number], end: [w.end[0] + 0.4, w.end[1]] as [number, number] } : w)),
    }
    const touched = new Set(['cafe', 'kitchen'])
    const keep = (d: DrawingFigures) => d.figures.filter((f) => !touched.has(f.room ?? ''))
    const before = sectionFigures(plan, planSection(plan, ACROSS), ask())
    const after = sectionFigures(moved, planSection(moved, ACROSS), ask())
    expect(bytes(keep(after))).toBe(bytes(keep(before)))
    const planBefore = planFigures(plan, { ...ask(), floor: 'ground', presentation: true })
    const planAfter = planFigures(moved, { ...ask(), floor: 'ground', presentation: true })
    expect(keep(planBefore).length).toBeGreaterThan(0)
    expect(bytes(keep(planAfter))).toBe(bytes(keep(planBefore)))
  })
})

describe('figures in an elevation', () => {
  const plan = hall()
  const facade = planFacade(plan, 'south')
  const drawn = facadeFigures(plan, facade, ask())
  const openings = facade.faces.flatMap((f) => f.openings)

  it('stands two to four figures a facade: one arriving at the entrance, one on the balcony, the rest on the ground', () => {
    expect(drawn.figures.length).toBeGreaterThanOrEqual(2)
    expect(drawn.figures.length).toBeLessThanOrEqual(FIGURE_LIMITS.facadeMost)
    expect(drawn.figures.some((f) => f.slot === 'door/front#arriving')).toBe(true)
    expect(drawn.figures.some((f) => f.slot === 'room/balcony#balcony' && f.pose === 'lean')).toBe(true)
    expect(facadeFigures(plan, facade, ask({}, { density: 0.5 })).figures.length).toBe(2)
  })

  it('puts feet on the ground line or the balcony floor within 0.1 mm on paper', () => {
    for (const f of drawn.figures) {
      expect(Math.abs(lowest(f) - f.feet[1]), f.part).toBeLessThanOrEqual(paper(100, FIGURE_LIMITS.feetOnLine))
      if (f.room === null) expect(f.feet[1]).toBeCloseTo(facadeGroundAt(facade, f.feet[0]), 6)
    }
  })

  it('covers at most a quarter of any window or door and nothing of the entrance\'s leaf', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const out = facadeFigures(plan, facade, ask({}, { seed }))
      for (const f of out.figures) {
        const shape = asPolygons(f.rings)
        for (const o of openings) {
          const box: Box = [o.u0, o.bottom, o.u1, o.top]
          const covered = multiArea(overlap(shape, rect(box)))
          if (o.id === 'front') expect(covered, `${seed} ${f.part}`).toBeLessThanOrEqual(1e-6)
          else expect(covered, `${seed} ${f.part} ${o.id}`).toBeLessThanOrEqual(FIGURE_LIMITS.openingCover * (o.u1 - o.u0) * (o.top - o.bottom) + 1e-9)
        }
      }
    }
  })

  it('answers a wish for a balcony the facade shows, and counts a wished room it does not show', () => {
    const out = facadeFigures(plan, facade, ask({}, { wish: [{ place: 'balcony', activity: 'lean', count: 2, facing: null }, { place: 'kitchen', activity: 'stand', count: 1, facing: null }] }))
    const leaning = out.figures.filter((f) => f.room === 'balcony')
    expect(leaning).toHaveLength(2)
    expect(leaning.every((f) => f.pose === 'lean')).toBe(true)
    expect(unique(out)).toBe(true)
    expect(out.said).toContainEqual({ code: 'lines/figure-left-out', count: 1, why: 'not-shown', place: 'kitchen' })
  })

  it('keeps a facade to its most figures when a wish puts some on its balcony: the ground figures make room', () => {
    const out = facadeFigures(plan, facade, ask({}, { wish: [{ place: 'balcony', activity: 'lean', count: 2, facing: null }] }))
    expect(out.figures.filter((f) => f.room === 'balcony')).toHaveLength(2)
    expect(out.figures.length).toBeLessThanOrEqual(FIGURE_LIMITS.facadeMost)
  })

  it('shows a figure behind a solid parapet from its top up only', () => {
    const solid = hallWithParapet()
    const out = facadeFigures(solid, planFacade(solid, 'south'), ask())
    const leaning = out.figures.find((f) => f.slot === 'room/balcony#balcony')!
    expect(leaning.from).toBeCloseTo(3.25 + 1.1, 6)
    expect(lowest(leaning)).toBeGreaterThanOrEqual(leaning.from! - 1e-9)
    const open = drawn.figures.find((f) => f.slot === 'room/balcony#balcony')!
    expect(open.from).toBeUndefined()
  })

  it('draws a tower\'s figures on the ground only, and counts the balconies above', () => {
    const t = tower()
    const out = facadeFigures(t, planFacade(t, 'south'), ask())
    expect(out.figures.every((f) => f.room === null)).toBe(true)
    expect(out.said).toContainEqual({ code: 'lines/figure-left-out', count: 2, why: 'tower-floor' })
  })
})

describe('the figure in an interior elevation', () => {
  it('stands one at the fitting, its feet on the floor, inside the face', () => {
    const plan = hall()
    const face = interior(plan, 'kitchen', 'north')
    const out = interiorFigures(plan, face, ask())
    expect(out.figures).toHaveLength(1)
    const [f] = out.figures
    expect(f!.slot).toBe('item/run#user')
    expect(lowest(f!)).toBeCloseTo(0, 4)
    expect(f!.box[0]).toBeGreaterThanOrEqual(FIGURE_LIMITS.cutWallClear - 1e-9)
    expect(f!.box[2]).toBeLessThanOrEqual(face.width - FIGURE_LIMITS.cutWallClear + 1e-9)
  })

  it('seats one on the sofa, facing into the room', () => {
    const plan = house()
    const out = interiorFigures(plan, interior(plan, 'living', 'north'), ask())
    expect(out.figures[0]?.pose).toBe('sit')
  })
})

describe('figures in a plan', () => {
  const plan = hall()

  it('are drawn in presentation plans only, seen from above', () => {
    expect(planFigures(plan, { ...ask(), floor: 'ground', presentation: false })).toEqual({ figures: [], said: [] })
    const out = planFigures(plan, { ...ask(), floor: 'ground', presentation: true })
    expect(out.figures.length).toBeGreaterThan(2)
    for (const f of out.figures) expect(f.view).toBe('top')
  })

  it('gives two wishes in one room their own anchors and parts', () => {
    const twice: FigureWish[] = [{ place: 'foyer', activity: 'stand', count: 1, facing: null }, { place: 'foyer', activity: 'stand', count: 1, facing: null }]
    const out = planFigures(plan, { ...ask({}, { wish: twice }), floor: 'ground', presentation: true })
    expect(peopleIn(out, 'foyer')).toBe(2)
    expect(leftOut(out.said, 'foyer')).toBe(0)
    expect(unique(out)).toBe(true)
  })

  it('makes groups only in public rooms, and puts no one in a store or on a stair\'s floor off its treads', () => {
    for (let seed = 0; seed < 10; seed++) {
      for (const floor of ['ground', 'first']) {
        const out = planFigures(plan, { ...ask({}, { seed }), floor, presentation: true })
        for (const f of out.figures) {
          if (f.statures.length > 1) expect(['foyer', 'cafe']).toContain(f.room)
          expect(f.room).not.toBe('store')
          if (f.room === 'stair' || f.room === 'landing') expect(f.slot).toMatch(/^stair\//)
        }
      }
    }
  })
})

describe('figures on a sheet', () => {
  it('are never two alike: scaled to one height, mirrored or not, they share at most 0.85 of their area', () => {
    const plan = hall()
    const sheet = newFigureSheet()
    const all: DrawnFigure[] = []
    for (const side of ['south', 'north', 'east', 'west'] as const) all.push(...facadeFigures(plan, planFacade(plan, side), ask({ sheet })).figures)
    all.push(...sectionFigures(plan, planSection(plan, ACROSS), ask({ sheet })).figures)
    all.push(...sectionFigures(plan, planSection(plan, NEAR_FRONT), ask({ sheet })).figures)
    expect(all.length).toBeGreaterThan(12)
    const normal = (f: DrawnFigure, mirror: boolean) => {
      const h = f.statures[0]!
      const cx = (f.box[0] + f.box[2]) / 2
      return asPolygons(f.rings.map((r) => r.map(([x, y]) => [((mirror ? -1 : 1) * (x - cx)) / h, (y - f.box[1]) / h] as const)).map((r) => (mirror ? [...r].reverse() : r)))
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = normal(all[i]!, false)
        for (const mirror of [false, true]) {
          const b = normal(all[j]!, mirror)
          const most = Math.max(multiArea(a), multiArea(b))
          expect(multiArea(overlap(a, b)), `${all[i]!.part} ${all[j]!.part}`).toBeLessThanOrEqual(FIGURE_LIMITS.likeness * most + 1e-9)
        }
      }
    }
  })

  it('have a mean height within 1.70 ± 0.05 m', () => {
    const statures: number[] = []
    const plan = hall()
    for (let seed = 0; seed < 12; seed++) {
      for (const side of ['south', 'north'] as const) statures.push(...facadeFigures(plan, planFacade(plan, side), ask({}, { seed })).figures.flatMap((f) => f.statures.filter((s) => s >= 1.45)))
      statures.push(...sectionFigures(plan, planSection(plan, ACROSS), ask({}, { seed })).figures.flatMap((f) => f.statures.filter((s) => s >= 1.45)))
    }
    expect(statures.length).toBeGreaterThan(100)
    const mean = statures.reduce((a, b) => a + b, 0) / statures.length
    expect(Math.abs(mean - 1.7)).toBeLessThanOrEqual(0.05)
    for (const s of statures) {
      expect(s).toBeGreaterThanOrEqual(1.5)
      expect(s).toBeLessThanOrEqual(1.92)
    }
  })
})

describe('the figure look', () => {
  it('draws every outline with the finest pen; White and Tone fill, Line does not', () => {
    const plan = hall()
    const drawn = sectionFigures(plan, planSection(plan, ACROSS), ask())
    const white = figureMarks(drawn, 'white')
    expect(white.lines.length).toBeGreaterThan(0)
    for (const l of white.lines) {
      expect(l.pen).toBe('finest')
      expect(l.kind).toBe('figure')
    }
    expect(white.fills.every((f) => f.fill === 'paper')).toBe(true)
    expect(figureMarks(drawn, 'tone').fills.every((f) => f.fill === 'tone')).toBe(true)
    expect(figureMarks(drawn, 'line').fills).toEqual([])
  })
})

describe('cards in a paraline or perspective view', () => {
  it('stand each figure upright at its place, facing the camera, in whole micrometres', () => {
    const plan = hall()
    const look = [1, 1, -0.8] as const
    const { faces: cards, said } = figureCards(plan, { ...ask(), look })
    expect(cards.length).toBeGreaterThan(2)
    expect(said[0]).toMatchObject({ code: 'lines/figure-note' })
    for (const card of cards) {
      expect(card.kind).toBe('figure')
      expect(card.phase).toBe('new')
      expect(card.part).toMatch(/^figure\//)
      const depths = new Set<number>()
      for (const ring of card.rings) {
        for (const [x, y, z] of ring) {
          for (const v of [x, y, z]) expect(Number.isInteger(v)).toBe(true)
          // Every point in one upright plane square to the camera's way.
          depths.add(Math.round((x + y) / 1000))
        }
      }
      expect(depths.size).toBeLessThanOrEqual(2)
    }
  })

  it('gives each separate piece of a figure its own face: one outer ring, then its holes', () => {
    const plan = hall()
    const look = [1, 1, -0.8] as const
    const right = { x: Math.SQRT1_2, y: -Math.SQRT1_2 }
    let pieces = 0
    for (let seed = 0; seed < 12; seed++) {
      const { faces, figures } = figureCards(plan, { ...ask({}, { seed, wish: [{ place: 'foyer', activity: 'push', count: 1, facing: null }] }), look })
      const parts = new Set(faces.map((f) => f.part))
      expect([...parts].sort()).toEqual(figures.map((f) => f.part).sort())
      for (const face of faces) {
        // In the card's own plane: across it, and up.
        const flat = face.rings.map((ring) => ring.map(([x, y, z]): Point => [x * right.x + y * right.y, z]))
        expect(ringArea2(flat[0]!), face.part).toBeGreaterThan(0)
        for (const hole of flat.slice(1)) expect(ringArea2(hole), face.part).toBeLessThan(0)
      }
      pieces += faces.length - parts.size
    }
    // Some figure came apart, a pram from its wheels: the rule was tried.
    expect(pieces).toBeGreaterThan(0)
  })

  it('in a tower, stands figures on the ground floor and the floor the view cuts only', () => {
    const t = tower()
    const { figures, faces, said } = figureCards(t, { ...ask(), look: [0, 1, -0.5], cut: 'f3' })
    expect([...new Set(faces.map((f) => f.part))].sort()).toEqual(figures.map((f) => f.part).sort())
    expect(new Set(figures.map((c) => c.floor))).toEqual(new Set(['f0', 'f3']))
    expect(said.some((s) => s.code === 'lines/figure-left-out' && s.why === 'tower-floor')).toBe(true)
  })
})

/**
 * The section's figures, pinned: the same bytes on every system. The hash covers everything the
 * figures stand on as well as the figures: the rooms text compiled, the section, the stair and the
 * items. It is expected to change when any of those changes, or when a figure's record gains a
 * field; then check the drawing by eye and pin the new hash, saying why in the commit.
 */
const SECTION_HASH = '83e7d17c22a959d2f739e8be99c3519d762f5cbaf7f06b14f034de44593a83fb'
