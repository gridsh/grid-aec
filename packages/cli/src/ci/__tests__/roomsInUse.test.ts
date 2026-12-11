import { describe, expect, it } from 'vitest'
import { columnFootprint, passageWidth, type Vec2 } from '@ongrid/floorplan/geometry'
import { door, edit, exterior, room, wall } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan, Item } from '@ongrid/floorplan/types/floorplan'
import { planPicture, pictureToSvg } from '@ongrid/viewer/src/picture/planSvg'
import { el } from '@ongrid/viewer/src/picture/svgNode'
import { ciPlan, type CiPlanOptions, type CiPlanResult } from '../../api'
import { CiContext } from '../context'
import { ciSetInMemory } from '../read'
import { roomsInUse } from '../checks/roomsInUse'
import { surveyPlan } from '../../quantities/survey'
import { mouthOf } from '../../quantities/use'

/**
 * SHT-97: rooms that can be used. The way past the fixtures from doorway to doorway, the clear
 * floor at the faces a fixture is used from, and the fixtures a room's use needs, each set against
 * Grid's own indicator (0.90 m for a way, 0.60 m at a fixture) or the firm's own figure, and saying
 * which. Every room here is a box of walls 0.20 m thick drawn on centre lines 0.10 m outside its
 * inside faces, so its inside runs from (0, 0) to its width and depth.
 */

function ci(plan: FloorPlan, options: CiPlanOptions = {}): CiPlanResult {
  const result = ciPlan(plan, options)
  if (!result.ok) throw new Error(`ciPlan refused: ${JSON.stringify(result)}`)
  return result
}

const CODES = new Set(['use/passage-narrow', 'use/fixture-boxed', 'room/fixtures-missing'])
const ours = (result: CiPlanResult, code?: string): Readonly<Record<string, unknown>>[] => result.findings.filter((f) => (code === undefined ? CODES.has(String(f['code'])) : f['code'] === code))

/** A room `w` × `d` inside, its walls s, e, n and w, each running from its start corner. */
function box(id: string, label: string, w: number, d: number, use: NonNullable<FloorPlan['rooms'][number]['use']>): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [exterior('s', [-0.1, -0.1], [w + 0.1, -0.1]), exterior('e', [w + 0.1, -0.1], [w + 0.1, d + 0.1]), exterior('n', [w + 0.1, d + 0.1], [-0.1, d + 0.1]), exterior('w', [-0.1, d + 0.1], [-0.1, -0.1])],
    rooms: [{ ...room(id, label, ['s', 'e', 'n', 'w']), use }],
    openings: [],
  }
}

const item = (id: string, kind: string, at: [number, number], size: [number, number], extra: Partial<Item> = {}): Item => ({ id, kind, at, size, height: 0.9, ...extra }) as Item

/**
 * The lab hall: 4.00 × 1.40 inside, used as corridor, a door 1.10 m wide at each end (0.25 to 1.35 up the
 * west and east walls). A post 0.15 m square stands at x 2.00 with its faces at y 0.42 and 0.57:
 * 0.42 m from the south wall and 0.83 m from the north. A lab bench 1.00 × 0.32 stands against the
 * north wall from x 1.50 to 2.50, its front at y 1.08. Past the post a body takes the wider gap,
 * between the post's north face (0.57) and the bench's front (1.08): 0.51 m, its middle at y 0.825
 * along the post.
 */
function labHall(withPost = true): FloorPlan {
  const plan = box('hall', 'Lab hall', 4, 1.4, 'corridor')
  return {
    ...plan,
    openings: [door('dw', 'w', 0.15, 1.1), door('de', 'e', 0.15, 1.1)],
    ...(withPost ? { columns: [{ id: 'p1', shape: 'square' as const, width: 0.15, at: [2, 0.495] as [number, number] }] } : {}),
    items: [item('b1', 'lab-bench', [2, 1.24], [1, 0.32], { turn: 180 })],
  }
}

/**
 * The living room: 6.00 × 4.00 inside, its door "hd" from the hall in the west wall (y 1.60 to
 * 2.50). A kitchen island 0.90 × 3.10 stands from x 1.50 to 2.40 and y 0.30 to 3.40, against a
 * kitchen run along the north wall from x 1.20 to 2.80: the only way from the door to the living
 * area east of the island is the 0.30 m between the island and the south wall.
 */
function livingWithIsland(island = true): FloorPlan {
  const plan = box('living', 'Living', 6, 4, 'living')
  return {
    ...plan,
    openings: [door('hd', 'w', 1.6)],
    items: [item('run', 'kitchen-run', [2, 3.7], [1.6, 0.6], { turn: 180 }), ...(island ? [item('island', 'kitchen-run', [1.95, 1.85], [0.9, 3.1])] : [])],
  }
}

/**
 * The bedroom: 3.60 × 3.50 inside, its door in the south wall from x 2.60 to 3.50. A wardrobe
 * 1.20 × 0.60 stands against the south wall from x 0.70 to 1.90, its front at y 0.60. A double bed
 * 1.60 × 2.00 faces south, its foot at `foot`: 0.20 m from the wardrobe's front at 0.80; at 1.50,
 * its head against the north wall, 0.90 m. Its sides are 0.70 m from the west wall and 1.30 m from
 * the east.
 */
function bedroom(foot: number): FloorPlan {
  const plan = box('bed1', 'Bedroom', 3.6, 3.5, 'bedroom')
  return {
    ...plan,
    openings: [door('d', 's', 2.7)],
    items: [item('wardrobe', 'storage', [1.3, 0.3], [1.2, 0.6], { height: 2.1 }), item('bed', 'bed', [1.5, foot + 1], [1.6, 2], { turn: 180, height: 0.5 })],
  }
}

/** The WC: 1.00 × 1.60 inside, its door in the north wall. A WC 0.38 wide, its centre 0.20 m from the west wall: its left side 0.01 m from it, its right 0.61 m from the east wall, its front 0.95 m from the north. */
function wcRoom(): FloorPlan {
  const plan = box('wc', 'WC', 1, 1.6, 'toilet')
  return { ...plan, openings: [door('d', 'n', 0.05, 0.8)], items: [item('pan', 'toilet', [0.2, 0.325], [0.38, 0.65], { height: 0.8 })] }
}

/**
 * The cabin: a living room 4.00 wide and a kitchen 2.95 wide, both 3.00 deep, either side of wall
 * "m", the front door into the living room and a door through "m". A sofa in the living room; in
 * the kitchen a run of units 2.40 long along its north wall.
 */
function cabin(units?: NonNullable<Item['run']>['units'], furnished = true): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      exterior('s1', [-0.1, -0.1], [4, -0.1]),
      exterior('s2', [4, -0.1], [7.1, -0.1]),
      exterior('e', [7.1, -0.1], [7.1, 3.1]),
      exterior('n2', [7.1, 3.1], [4, 3.1]),
      exterior('n1', [4, 3.1], [-0.1, 3.1]),
      exterior('w', [-0.1, 3.1], [-0.1, -0.1]),
      wall('m', [4, -0.1], [4, 3.1]),
    ],
    rooms: [
      { ...room('living', 'Living', ['s1', 'm', 'n1', 'w']), use: 'living' },
      { ...room('kitchen', 'Kitchen', ['s2', 'e', 'n2', 'm']), use: 'kitchen' },
    ],
    openings: [door('front', 'w', 1), door('k', 'm', 1)],
    ...(furnished
      ? {
          items: [
            item('sofa', 'sofa', [2, 0.5], [2, 0.9], { height: 0.8 }),
            item('units', 'kitchen-run', [5.5, 2.7], [2.4, 0.6], { turn: 180, ...(units === undefined ? {} : { run: { units } }) }),
          ],
        }
      : {}),
  }
}

const FIRM_CORRIDORS = { version: '1', standards: [{ measure: 'corridor_width', value: 1.2, unit: 'm', name: 'Corridors' }] }

describe('rooms that can be used', () => {
  it("runs after the roof's edge", () => {
    const checks = ci(labHall()).checks
    expect(checks[checks.indexOf("doors and windows clear of the roof's edge") + 1]).toBe('rooms that can be used')
  })

  it('warns once on the lab hall, naming the post and the bench at 0.51 m, Grid\'s own 0.90 m', () => {
    const found = ours(ci(labHall()))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      code: 'use/passage-narrow',
      severity: 'warn',
      where: ['hall', 'de', 'dw', 'b1', 'p1'],
      about: 'Room "Lab hall"',
      fits: "a way at least 0.90 m wide, Grid's own indicator for the way through a room: 0.39 m more",
    })
    expect(String(found[0]!['found'])).toMatch(/^0\.51 m from door "de" to door "dw", at its narrowest at \(2\.\d\d, 0\.8[23]\) beside lab bench "b1" and column "p1", on Floor "Ground floor"$/)
  })

  it("warns on the living room's 0.30 m past the island from the hall door to its widest point, and on none with the island out", () => {
    const found = ours(ci(livingWithIsland()))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'use/passage-narrow', severity: 'warn', where: ['living', 'hd', 'island'] })
    expect(String(found[0]!['found'])).toMatch(/^0\.30 m from door "hd" to its widest point, at its narrowest at \(\d\.\d\d, 0\.15\) beside kitchen run "island", on Floor /)
    expect(found[0]!['fits']).toBe("a way at least 0.90 m wide, Grid's own indicator for the way through a room: 0.60 m more")
    expect(ours(ci(livingWithIsland(false)))).toEqual([])
  })

  it("warns once on the wardrobe whose front is 0.20 m from the bed's foot, and on nothing at 0.90 m", () => {
    const found = ours(ci(bedroom(0.8)))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      code: 'use/fixture-boxed',
      severity: 'warn',
      where: ['wardrobe', 'bed', 'bed1'],
      about: 'Storage "wardrobe"',
      found: '0.20 m of clear floor at its front, to the front of bed "bed", in Room "Bedroom"',
      fits: "0.60 m of clear floor, Grid's own indicator for the clear floor at a fixture: 0.40 m more",
    })
    expect(ours(ci(bedroom(1.5)))).toEqual([])
  })

  it('warns once on twin beds 0.28 m apart, and not on a single bed set against the wall at one side', () => {
    // Two beds 0.90 wide facing south, heads on the north wall: x 0.70 to 1.60 and 1.88 to 2.78.
    const twin = edit(bedroom(1.5), (copy) => {
      copy.items = [item('a', 'bed', [1.15, 2.5], [0.9, 2], { turn: 180 }), item('b', 'bed', [2.33, 2.5], [0.9, 2], { turn: 180 })]
    })
    const found = ours(ci(twin))
    expect(found).toHaveLength(1)
    // Facing south, a bed's left side is to the east.
    expect(found[0]).toMatchObject({ code: 'use/fixture-boxed', where: ['a', 'b', 'bed1'], found: '0.28 m of clear floor at its left side, to the right side of bed "b", in Room "Bedroom"' })
    const single = edit(bedroom(1.5), (copy) => {
      copy.items = [item('a', 'bed', [0.45, 2.5], [0.9, 2], { turn: 180 })]
    })
    expect(ours(ci(single))).toEqual([])
  })

  it("does not count a table's own chairs, pulled up to it, against the floor at its front", () => {
    const dining = { ...box('dine', 'Dining', 4, 3, 'dining'), openings: [door('d', 's', 0.2)] }
    // A table 1.60 × 0.90 in the middle, its front and back 1.05 m from the walls, a chair 0.05 m off its front.
    const table = item('t', 'table', [2, 1.5], [1.6, 0.9], { height: 0.75 })
    const chair = item('c', 'chair', [2, 2.2], [0.45, 0.45], { turn: 180 })
    expect(ours(ci({ ...dining, items: [table, chair] }))).toEqual([])
  })

  it('warns on a shower room with a bath and no shower, naming the shower', () => {
    const plan = { ...box('sh', 'Shower room', 2, 2.4, 'bathroom'), openings: [door('d', 's', 1)] }
    const items = [item('wc', 'toilet', [0.3, 2.075], [0.38, 0.65], { turn: 180, height: 0.8 }), item('basin', 'basin', [1.2, 2.175], [0.5, 0.45], { turn: 180 }), item('tub', 'bath', [0.35, 0.85], [1.7, 0.7], { turn: -90 })]
    const found = ours(ci({ ...plan, items }), 'room/fixtures-missing')
    expect(found.map((f) => f['found'])).toEqual(['used as a shower room, with no shower in it, on a plan that is furnished'])
  })

  it('warns on the WC whose centre is 0.20 m from the side wall, naming its left side', () => {
    const found = ours(ci(wcRoom()))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      code: 'use/fixture-boxed',
      where: ['pan', 'wc'],
      about: 'Toilet "pan"',
      found: '0.01 m of clear floor at its left side, to a wall, in Room "WC"',
      fits: "0.60 m of clear floor, Grid's own indicator for the clear floor at a fixture: 0.59 m more",
    })
  })

  it('warns on the furnished cabin\'s kitchen with a run of units and no sink or hob, naming both; none when the run states them, none unfurnished', () => {
    const found = ours(ci(cabin([{ width: 2.4, kind: 'cupboard' }])))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      code: 'room/fixtures-missing',
      severity: 'warn',
      where: ['kitchen'],
      about: 'Room "Kitchen"',
      found: 'used as a kitchen, with no sink and no hob in it, on a plan that is furnished',
      fits: 'a sink and a hob in it, or the room in accepted when it is meant so',
    })
    expect(ours(ci(cabin()))).toHaveLength(1)
    expect(ours(ci(cabin([{ width: 0.8, kind: 'sink' }, { width: 0.6, kind: 'hob' }, { width: 1, kind: 'cupboard' }])))).toEqual([])
    expect(ours(ci(cabin(undefined, false)))).toEqual([])
  })

  it('accepts the kitchen the plan lists in accepted, a kitchenette elsewhere', () => {
    const accepted = [{ code: 'room/fixtures-missing', where: 'kitchen', reason: 'The sink and hob are in the kitchenette next door' }]
    const result = ci({ ...cabin(), accepted })
    const found = ours(result)
    expect(found).toHaveLength(1)
    expect(found[0]!['severity']).toBe('accepted')
    expect(String(found[0]!['line'])).toContain('kept as the plan accepts it: "The sink and hob are in the kitchenette next door"')
    expect(result.warns).toBe(ci(cabin()).warns - 1)
  })

  it("names the firm's corridor width of 1.20 m on the hall, not Grid's own; and finds the hall with the bench alone 1.08 m under it", () => {
    const firm = { project: { firmStandards: FIRM_CORRIDORS } }
    const found = ours(ci(labHall(), firm))
    expect(found).toHaveLength(1)
    expect(found[0]!['fits']).toBe('a way at least 1.20 m wide, the firm\'s corridor_width "Corridors" in "firm-standards.json": 0.69 m more')
    expect(String(found[0]!['fits'])).not.toContain("Grid's own")
    expect(ours(ci(labHall(false)))).toEqual([])
    const benchOnly = ours(ci(labHall(false), firm))
    expect(benchOnly).toHaveLength(1)
    expect(String(benchOnly[0]!['found'])).toMatch(/^1\.08 m from door "de" to door "dw", at its narrowest at \(\d\.\d\d, 0\.54\) beside lab bench "b1", on Floor /)
  })

  it("rings the lab hall's narrowest point on its plan within 0.1 m of the point the measure gives", () => {
    const plan = labHall()
    const way = roomsInUse(new CiContext(ciSetInMemory(plan))).narrow[0]!
    // The measure itself, from door to door past the post and the bench.
    const survey = surveyPlan(plan)
    const hall = survey.byId.get('hall')!
    const obstacles = [
      { id: 'b1', outline: [{ x: 1.5, y: 1.4 }, { x: 2.5, y: 1.4 }, { x: 2.5, y: 1.08 }, { x: 1.5, y: 1.08 }] as Vec2[] },
      { id: 'p1', outline: columnFootprint(plan.columns![0]!) },
    ]
    const measured = passageWidth(hall.polygon, hall.holes, obstacles, mouthOf(survey, hall, 'dw'), mouthOf(survey, hall, 'de'))!
    expect(measured.width).toBeCloseTo(0.51, 6)
    // Midway between the post's north face (0.57) and the bench's front (1.08), along the post.
    expect(measured.at.y).toBeCloseTo(0.825, 2)
    expect(measured.at.x).toBeGreaterThan(1.85)
    expect(measured.at.x).toBeLessThan(2.15)
    const ringed = el('circle', { 'data-part': 'finding-ring', cx: way.at!.x, cy: -way.at!.y, r: 0.3, fill: 'none', stroke: '#d00', 'stroke-width': 0.03 })
    const picture = planPicture(plan)
    const svg = pictureToSvg({ ...picture, nodes: [...picture.nodes, ringed] })
    const ring = /data-part="finding-ring"[^>]*?cx="([-\d.]+)"[^>]*?cy="([-\d.]+)"|cx="([-\d.]+)"[^>]*?cy="([-\d.]+)"[^>]*?data-part="finding-ring"/.exec(svg)!
    const [cx, cy] = ring[1] === undefined ? [Number(ring[3]), Number(ring[4])] : [Number(ring[1]), Number(ring[2])]
    expect(Math.hypot(cx - measured.at.x, -cy - measured.at.y)).toBeLessThan(0.1)
  })
})
