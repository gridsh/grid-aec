import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import { wall } from '@ongrid/floorplan/test-support/plans'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { compileRooms } from '../../api'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'
import { compareDrawings, composedDrawings, drawingsAgreeCheck, everyDrawing, pagesDrawingsAgreeCheck, planFacts, readDrawings, type Drawing } from '../checks/drawingsAgree'
import type { CiComposed } from '../composed'
import { constructionOf } from '../construction'
import { CiContext } from '../context'
import type { CiFinding } from '../finding'
import { ciSetInMemory } from '../read'
import { runCi } from '../run'

/**
 * SHT-94: Grid's own drawings agree with the plan and with each other. Each drawing is read back
 * from the part Grid draws of it (its anchors, in plan metres), each figure is held to the plan's
 * own, and each test forces one drawing away from the plan and counts what is found.
 */


const context = (plan: FloorPlan): CiContext => new CiContext(ciSetInMemory(plan))
const compared = (plan: FloorPlan, drawings: readonly Drawing[], facts = planFacts(plan)): CiFinding[] => compareDrawings(context(plan), facts, drawings)
const codes = (found: readonly CiFinding[]): string[] => found.map((f) => f.code)
const read = (plan: FloorPlan): Drawing[] => readDrawings(plan, everyDrawing(plan))
const named = (drawings: readonly Drawing[], kind: Drawing['kind'], name: string): Drawing => drawings.find((d) => d.kind === kind && d.name === name)!
/** The drawings with one of them changed. */
const forced = (drawings: readonly Drawing[], one: Drawing, change: (d: Drawing) => Drawing): Drawing[] => drawings.map((d) => (d === one ? change(d) : d))
const level = (d: Drawing, kind: string): number | undefined => d.levels.find((l) => l.kind === kind)?.level

function written(text: string): FloorPlan {
  const out = compileRooms(text)
  if (!out.ok) throw new Error(JSON.stringify(out))
  return parseFloorPlan(out.file)
}

/**
 * A cabin, one room 7.20 × 9.00 inside walls 0.20 thick, under a duo-pitch roof at 50° with its
 * eaves at 2.40. Its ridge runs north to south, halfway across its 7.40 m between the walls'
 * centrelines: the roof rises 3.70 × tan 50° = 3.70 × 1.1918 = 4.409 from the eaves, so the
 * ridge stands at 2.40 + 4.409 = 6.809 (6.81 printed).
 */
const CABIN = `plan "Cabin"
walls outside 0.2 inside 0.1 height 2.4
windows sill 0.9 height 1.2

floor ground "Ground floor" level 0
roof gable pitch 50 eaves 2.4
room living "Living" living 7.2 x 9.0
door front in living south, centred, 0.9 wide, opens in, hinged west
window w-s1 in living south, 1.0 from west, 1.2 wide
window w-e in living east, centred, 1.2 wide
window w-n in living north, 2.0 from west, 1.2 wide
`

const FLOORS = [['ground', 'Ground floor'], ['first', 'First floor'], ['second', 'Second floor'], ['third', 'Third floor']] as const

/**
 * A lab building of four storeys, each 3.20 high under a 0.25 slab, so its floors at 0, 3.45, 6.90
 * and 10.35 and its roof's top at 13.80; a parapet 0.60 high round the roof makes its top 14.40.
 * Its core holds a stair of 16 risers from the ground floor to the first, 3.45 / 16 = 0.2156 each,
 * in a dog-leg: 7 risers up, a landing, 2 across, a landing, 7 back down the other side. Section
 * A runs up the first flight; section B crosses the building.
 */
function labBuilding(): FloorPlan {
  let text = 'plan "Lab building"\nwalls outside 0.3 inside 0.1 height 3.2\nwindows sill 0.9 height 1.5\n'
  FLOORS.forEach(([floor, label], i) => {
    const p = i === 0 ? '' : `${floor}-`
    text += `\nfloor ${floor} "${label}" level ${i}\n`
    if (i === 0) text += 'room stair "Stair" stair 2.6 x 5.4 through third\n'
    text += `room ${p}lab "Lab ${i}" office 5.8 x 13.4 east of stair\n`
    text += `room ${p}wc "WC" toilet 2.6 x 2.0 north of stair\n`
    text += `room ${p}store "Store" storage 2.6 x * north of ${p}wc until ${p}lab\n`
    text += `opening ${p}o-stair between ${p}lab and stair, 0.5 from south, 1.0 wide\n`
    text += `door ${p}d-wc between ${p}lab and ${p}wc, centred, 0.8 wide, opens into ${p}wc, hinged south\n`
    text += `door ${p}d-store between ${p}lab and ${p}store, centred, 0.8 wide, opens into ${p}store, hinged south\n`
    if (i === 0) text += 'door front in lab south, centred, 1.0 wide, opens in, hinged west\n'
    text += `window ${p}w-e1 in ${p}lab east, 2.0 from south, 1.8 wide\n`
    text += `window ${p}w-e2 in ${p}lab east, 8.0 from south, 1.8 wide\n`
    text += `window ${p}w-n in ${p}lab north, centred, 1.8 wide\n`
    text += `window ${p}w-s in ${p}lab south, 0.6 from east, 1.2 wide\n`
  })
  const plan = written(text)
  return {
    ...plan,
    floors: plan.floors!.map((f) => (f.id === 'third' ? { ...f, parapet: 0.6 } : f)),
    stairs: [{ id: 's1', name: 'Stair 1', from: 'ground', to: 'first', width: 1.1, risers: 16, run: [[0.65, 0.3], [0.65, 4.6], [1.95, 4.6], [1.95, 0.3]] }],
    sections: [
      { name: 'A', from: [0.65, -1], to: [0.65, 15], looking: 'right' },
      { name: 'B', from: [-1, 10], to: [10, 10] },
    ],
  } as FloorPlan
}

describe('a cabin under a 50° duo-pitch roof', () => {
  const plan = written(CABIN)
  const drawings = read(plan)

  it('gives the ridge at 6.81 and the eaves at 2.40 in every section and elevation, and no finding', () => {
    const sections = drawings.filter((d) => d.kind === 'section')
    expect(sections.map((d) => d.name)).toEqual(['A', 'B'])
    for (const d of drawings.filter((x) => x.kind === 'section' || x.kind === 'elevation')) {
      expect(level(d, 'ridge')!.toFixed(2)).toBe('6.81')
      expect(level(d, 'eaves')!.toFixed(2)).toBe('2.40')
    }
    // Each section's roof cut meets the plan's roof: at its ridge and at its eaves.
    expect(compared(plan, drawings)).toEqual([])
  })

  it('finds a section drawn with a flat roof at 4.80: one drawing/roof-differs naming 4.80 and the plan\'s 6.81', () => {
    const a = named(drawings, 'section', 'A')
    const flatAt = (d: Drawing): Drawing => ({
      ...d,
      cuts: d.cuts.map((cut) => {
        if (cut.kind !== 'roof') return cut
        const xs = cut.rings.flat().map((p) => p.x)
        const [from, to] = [Math.min(...xs), Math.max(...xs)]
        return { ...cut, rings: [[{ x: from, y: 4.8 }, { x: to, y: 4.8 }, { x: to, y: 5.05 }, { x: from, y: 5.05 }]] }
      }),
    })
    const found = compared(plan, forced(drawings, a, flatAt))
    expect(codes(found)).toEqual(['drawing/roof-differs'])
    expect(found[0]!.line).toContain('Section "A"')
    expect(found[0]!.found).toMatch(/underside at 4\.80 m/)
    expect(found[0]!.found).toMatch(/at 6\.81 m there/)
    // The plan, and the first two other drawings that give the same ridge, named beside it.
    expect(found[0]!.found).toContain('where the plan, the north elevation and the east elevation give the roof at 6.81 m')
    expect(found[0]!.fix).toContain('grid_report_problem')
  })

  it('finds a window moved 0.20 m in the plan only: one drawing/opening-differs with both places', () => {
    const moved: FloorPlan = { ...plan, openings: plan.openings.map((o) => (o.id === 'w-n' ? { ...o, offset: o.offset + 0.2 } : o)) }
    const found = compared(moved, drawings, planFacts(moved))
    expect(codes(found)).toEqual(['drawing/opening-differs'])
    expect(found[0]!.line).toContain('north elevation')
    // Seen from the north, its left end is the east wall's outside face, 7.40 m east of the room's west face: the window, 2.00 m to 3.20 m
    // east of that face, is drawn 4.20 m to 5.40 m across; moved 0.20 m west in the plan, it stands 4.40 m to 5.60 m across.
    expect(found[0]!.found).toBe('Window "w-n" drawn from 4.20 m to 5.40 m across it, where the plan places it from 4.40 m to 5.60 m')
  })
})

describe('a four-storey lab building with a 0.60 m parapet', () => {
  let plan: FloorPlan
  let drawings: Drawing[]
  beforeAll(() => {
    plan = labBuilding()
    drawings = read(plan)
  }, 120_000)

  it('gives every elevation\'s top at the parapet\'s, 14.40, and no finding', () => {
    const elevations = drawings.filter((d) => d.kind === 'elevation')
    expect(elevations.map((d) => d.name)).toEqual(['north', 'east', 'south', 'west'])
    for (const d of elevations) {
      expect(level(d, 'top')!.toFixed(2)).toBe('14.40')
      expect(level(d, 'parapet')!.toFixed(2)).toBe('14.40')
      expect(d.levels.filter((l) => l.kind === 'floor').map((l) => l.level.toFixed(2))).toEqual(['0.00', '3.45', '6.90', '10.35'])
    }
    expect(compared(plan, drawings)).toEqual([])
  })

  it('finds an elevation that stops at the roof slab: one drawing/level-differs', () => {
    const east = named(drawings, 'elevation', 'east')
    const stopped = (d: Drawing): Drawing => ({ ...d, levels: d.levels.filter((l) => l.kind !== 'parapet').map((l) => (l.kind === 'top' ? { ...l, level: 13.8 } : l)) })
    const found = compared(plan, forced(drawings, east, stopped))
    expect(codes(found)).toEqual(['drawing/level-differs'])
    expect(found[0]!.line).toContain('east elevation')
    expect(found[0]!.found).toContain('13.80 m')
    expect(found[0]!.found).toContain('14.40 m')
  })

  it('finds a south elevation drawn mirrored: one drawing/mirrored, and none as Grid draws it', () => {
    const south = named(drawings, 'elevation', 'south')
    expect(south.openings.length).toBeGreaterThanOrEqual(2)
    const xs = [...south.openings.flatMap((o) => [o.from, o.to]), ...south.marks.map((m) => m.at)]
    const about = Math.min(...xs) + Math.max(...xs)
    const mirrored = (d: Drawing): Drawing => ({
      ...d,
      openings: d.openings.map((o) => ({ ...o, from: about - o.to, to: about - o.from })),
      marks: d.marks.map((m) => ({ ...m, at: about - m.at })),
    })
    const found = compared(plan, forced(drawings, south, mirrored))
    expect(codes(found)).toEqual(['drawing/mirrored'])
    expect(found[0]!.line).toContain('south elevation')
    expect(codes(compared(plan, drawings))).toEqual([])
  })

  it('draws the dog-leg stair\'s 16 risers and its landing at the plan\'s place and depth in section A, and finds one drawn with 5', () => {
    const a = named(drawings, 'section', 'A')
    const [stair] = a.stairs
    expect(stair!.id).toBe('s1')
    const facts = planFacts(plan)
    const s1 = facts.stairs.find((s) => s.id === 's1')!
    expect(s1.risers).toBe(16)
    // 15 treads drawn between the two floors: 16 risers of 3.45 / 16 = 0.2156.
    expect(stair!.levels.filter((l) => l > 0.001 && l < 3.449)).toHaveLength(15)
    expect(stair!.levels[0]!.toFixed(4)).toBe('0.2156')
    // The landing after the first flight's 7 risers, at 7 × 0.2156 = 1.509, 1.10 deep where the line cuts it.
    const landing = stair!.pieces.find((p) => Math.abs(p.top - 7 * 0.215625) < 0.001)!
    expect((landing.to - landing.from).toFixed(2)).toBe('1.10')
    expect(codes(compared(plan, drawings))).toEqual([])
    const five = (d: Drawing): Drawing => ({ ...d, stairs: d.stairs.map((s) => ({ ...s, levels: [0.69, 1.38, 2.07, 2.76] })) })
    const found = compared(plan, forced(drawings, a, five))
    expect(codes(found)).toEqual(['drawing/stair-differs'])
    expect(found[0]!.found).toMatch(/5 risers/)
    expect(found[0]!.found).toMatch(/16/)
  })
})

describe('a post in the lab building', () => {
  it('draws a column in every drawing that cuts it, and finds a section or structure plan that leaves it out', () => {
    // A column 0.30 square in the ground floor's lab, on section B's line at y 10.
    const plan = { ...labBuilding(), columns: [{ id: 'c1', shape: 'square', width: 0.3, depth: 0.3, at: [6, 10], floor: 'ground' }] } as FloorPlan
    const drawings = readDrawings(plan, { sections: ['A', 'B'], structure: ['ground'] })
    expect(named(drawings, 'section', 'B').posts).toEqual(['c1'])
    expect(named(drawings, 'section', 'A').posts).toEqual([])
    expect(named(drawings, 'structure', 'ground').posts).toEqual(['c1'])
    expect(compared(plan, drawings)).toEqual([])
    const left = (d: Drawing): Drawing => ({ ...d, posts: [] })
    const b = named(drawings, 'section', 'B')
    const ground = named(drawings, 'structure', 'ground')
    expect(codes(compared(plan, forced(forced(drawings, b, left), ground, left)))).toEqual(['drawing/post-missing', 'drawing/post-missing'])
  }, 120_000)
})

describe('the sample house and the lab plans', () => {
  const sample = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
  const labs = [
    'A/scenarios/townhouse.json',
    'A/scenarios/villa.json',
    'A/scenarios/loft-sloped.json',
    'A/scenarios/basement-flat.json',
    'C/scenarios/hotel-floor.json',
    // A courtyard's windows, behind the house's own walls from the street, are in no elevation.
    'G/scenarios/s08g-infill-no-street-door-court-not-room.json',
    'G/scenarios/s08b-infill-court-not-a-room.json',
    // A window taller than its wall is left out of every drawing, as the plan's check fails it.
    'H/scenarios/hx3-window-through-two-storeys.json',
    // A partition the plan has no room beside on one face faces no side.
    'D/scenarios/d2-mistake-floor4.json',
  ]

  it('gives no drawing/* finding on the sample house', () => {
    expect(compared(sample, read(sample)).map((f) => f.line)).toEqual([])
  }, 60_000)

  for (const name of labs) {
    it(`gives no drawing/* finding on ${name}`, () => {
      const plan = labPlan(name)
      expect(compared(plan, read(plan)).map((f) => f.line)).toEqual([])
    }, 60_000)
  }
})

describe('where the check runs', () => {
  const made: string[] = []
  afterAll(() => {
    for (const dir of made) rmSync(dir, { recursive: true, force: true })
  })

  it('runs in grid ci on Grid\'s own set of the sample house, and finds nothing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-ci-drawings-'))
    made.push(dir)
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'plan.json'), readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8'))
    const project = openProject(dir, dir, 'project')
    const set = await constructionOf(project, 'plan.json', loadPlan(project, 'plan.json'))
    if ('problem' in set) throw new Error(set.problem)
    // The set holds the drawings compared: its elevations and its sections.
    expect(set.sheets.some((s) => s.family === 'elevations') && set.sheets.some((s) => s.family === 'sections')).toBe(true)
    const result = runCi({ ...ciSetInMemory(set.plan), construction: set })
    expect(result.checks).toContain(drawingsAgreeCheck.name)
    expect(result.checks).not.toContain(pagesDrawingsAgreeCheck.name)
    expect(result.findings.filter((f) => f.code.startsWith('drawing/'))).toEqual([])
  }, 180_000)

  it('is left out without a set, as ciPlan and the check after a change build none', () => {
    const plan = written(CABIN)
    const result = runCi(ciSetInMemory(plan))
    expect(result.checks).not.toContain(drawingsAgreeCheck.name)
  })

  it('compares the parts of a composed set drawn from the plan as it is now, and leaves out a part drawn from an earlier one', () => {
    const plan = written(CABIN)
    const fresh = { kind: 'elevation', of: 'S', known: true }
    const stale = { kind: 'section', of: 'A', known: true }
    const composed = { set: { pages: [{ parts: [fresh, stale] }] }, ages: new Map<object, object>([[fresh, { kind: 'fresh' }], [stale, { kind: 'stale' }]]) } as unknown as CiComposed
    const found = pagesDrawingsAgreeCheck.run(new CiContext({ ...ciSetInMemory(plan), composed }))
    expect(found).toEqual([])
    // Only the fresh part's drawing is read: the south elevation.
    expect(composedDrawings(new CiContext({ ...ciSetInMemory(plan), composed }))).toEqual({ elevations: ['south'], sections: [], structure: [], roof: false })
  })

  it('warns that the drawings of a plan of 601 walls were not compared, past the 600 drawn for', () => {
    const walls = Array.from({ length: 601 }, (_, i) => wall(`g${i}`, [i * 0.5, 0], [i * 0.5 + 0.4, 0]))
    const plan: FloorPlan = { version: '1', units: 'm', walls, rooms: [], openings: [] }
    const found = drawingsAgreeCheck.run(context(plan))
    expect(codes(found)).toEqual(['drawing/not-compared'])
    expect(found[0]!.severity).toBe('warn')
    expect(found[0]!.found).toBe('not compared with the plan and each other, as the plan has 601 walls, past the 600 grid ci draws them for')
  })
})
