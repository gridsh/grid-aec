/**
 * MOD-2: every kind of site thing is drawn as what it is in 3D: a hedge as a hedge, a lawn as
 * grass cut round the paths, planting as soil with its scatter area, a deck as boards, steps as
 * risers, a pergola as posts and beams, a road with its kerbs and centre line, and so on. No kind
 * is drawn as another's block, and none shares another's material.
 */
import { describe, expect, it } from 'vitest'
import { flat } from '../../test-support/plans'
import type { FloorPlan } from '../plan'
import { SITE_THING_SHAPES, type SiteThing } from '../../types/floorplan'
import { SITE_BLOCK_KINDS, SITE_THING_PARTS, siteScene, type SiteBlock, type SiteBlockKind } from '../siteScene'
import { MESH_MATERIALS, siteMaterial, siteMesh } from '../export/mesh'
import { intersectionArea, multiArea, ringArea } from '../polygons'
import { limit, tolerance } from '../tolerances'
import { signedArea } from '../vec2'

const KINDS = Object.keys(SITE_THING_SHAPES) as SiteThing['kind'][]

/** One thing of every kind, apart from each other, but for a lawn that a path crosses. */
const THINGS: SiteThing[] = [
  { id: 'rail', kind: 'fence', points: [[20, -30], [30, -30]], height: 1.5 },
  { id: 'gate', kind: 'gate', points: [[30, -30], [32, -30]] },
  { id: 'walk', kind: 'path', points: [[20, 2], [40, 2]], width: 1.2 },
  { id: 'yard', kind: 'paving', points: [[20, -26], [24, -26], [24, -22], [20, -22]] },
  { id: 'oak', kind: 'tree', at: [50, 20], height: 8, canopy: 4 },
  { id: 'pool', kind: 'pool', points: [[20, -18], [24, -18], [24, -15], [20, -15]] },
  { id: 'cars', kind: 'parking', points: [[40, -20], [48, -20], [48, -15], [40, -15]], bays: 4 },
  { id: 'bikes', kind: 'bike-store', points: [[40, -10], [44, -10], [44, -8], [40, -8]] },
  { id: 'green', kind: 'lawn', points: [[20, -2], [40, -2], [40, 10], [20, 10]] },
  { id: 'court', kind: 'courtyard', points: [[26, -26], [30, -26], [30, -22], [26, -22]] },
  { id: 'beds', kind: 'planting', points: [[44, 4], [48, 4], [48, 8], [44, 8]] },
  { id: 'terrace', kind: 'deck', points: [[32, -26], [36, -26], [36, -23], [32, -23]] },
  { id: 'flight', kind: 'steps', points: [[32, -20], [35, -20], [35, -18], [32, -18]] },
  { id: 'arbour', kind: 'pergola', points: [[36, -20], [39, -20], [39, -18], [36, -18]] },
  { id: 'pond', kind: 'pond', points: [[26, -18], [30, -18], [30, -15], [26, -15]] },
  { id: 'main-road', kind: 'road', points: [[20, 20], [40, 20]], width: 7 },
  { id: 'high-street', kind: 'street', points: [[20, 30], [40, 30]], width: 8 },
  { id: 'back-lane', kind: 'lane', points: [[20, 38], [40, 38]], width: 3, direction: 'two-way' },
  { id: 'hedge', kind: 'hedge', points: [[20, -34], [30, -34]] },
  { id: 'kerb', kind: 'kerb', points: [[20, 44], [30, 44]] },
  { id: 'edge', kind: 'edging', points: [[20, 46], [30, 46]] },
  { id: 'bank', kind: 'retaining-wall', points: [[20, 48], [30, 48]], height: 1.2 },
  { id: 'stripe', kind: 'marking', points: [[20, 50], [30, 50]] },
  { id: 'lamp', kind: 'light', at: [50, 30] },
  { id: 'muster', kind: 'assembly-point', at: [50, 34] },
  { id: 'misc', kind: 'other', points: [[40, 44], [44, 44], [44, 47], [40, 47]], label: 'Cabin pad' }
]

function sited(things: SiteThing[], site: Record<string, unknown> = {}): FloorPlan {
  return { ...flat(), site: { ground: 0, ...site, things } } as FloorPlan
}
const blocksOf = (plan: FloorPlan, id: string): SiteBlock[] => siteScene(plan).blocks.filter((b) => b.id === id)
const height = (b: SiteBlock): number => b.top - b.bottom
const widthOf = (b: SiteBlock): number => {
  const xs = b.outline.map((p) => p.x)
  const ys = b.outline.map((p) => p.y)
  return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}
const kindsOf = (blocks: readonly SiteBlock[]): SiteBlockKind[] => [...new Set(blocks.map((b) => b.kind))].sort()

describe('a row for every kind of site thing', () => {
  it('lists the parts each kind is drawn with, for every kind there is', () => {
    expect(Object.keys(SITE_THING_PARTS).sort()).toEqual([...KINDS].sort())
    for (const kind of KINDS) {
      expect(SITE_THING_PARTS[kind].length, kind).toBeGreaterThan(0)
      for (const part of SITE_THING_PARTS[kind]) expect(SITE_BLOCK_KINDS, `${kind}: ${part}`).toContain(part)
    }
  })

  it('has a thing of every kind in the test site', () => {
    expect([...new Set(THINGS.map((t) => t.kind))].sort()).toEqual([...KINDS].sort())
  })

  it('draws each thing as the parts its row lists, no more and no fewer', () => {
    const plan = sited(THINGS)
    for (const thing of THINGS) {
      const blocks = blocksOf(plan, thing.id)
      expect(kindsOf(blocks), thing.kind).toEqual([...SITE_THING_PARTS[thing.kind]].sort())
    }
  })

  it('gives every block an outline counter-clockwise, a rise above zero and a closed solid for the files', () => {
    const plan = sited(THINGS)
    const blocks = siteScene(plan).blocks
    expect(blocks.length).toBeGreaterThan(THINGS.length)
    for (const b of blocks) {
      expect(signedArea(b.outline), `${b.kind}:${b.id}`).toBeGreaterThan(0)
      expect(height(b), `${b.kind}:${b.id}`).toBeGreaterThan(0)
      expect(Number.isFinite(b.bottom) && Number.isFinite(b.top)).toBe(true)
    }
    const kinds = new Set(blocks.map((b) => b.kind))
    for (const kind of kinds) expect(siteMesh(blocks.filter((b) => b.kind === kind)), kind).not.toBeNull()
  })

  it('names each kind\'s own block kind and material: no kind shares another\'s, a pond\'s water not a pool\'s', () => {
    const plan = sited(THINGS)
    const first = new Map<string, SiteBlockKind>()
    for (const thing of THINGS) {
      const own = SITE_THING_PARTS[thing.kind][0]!
      expect(blocksOf(plan, thing.id).some((b) => b.kind === own), thing.kind).toBe(true)
      first.set(thing.kind, own)
    }
    const apart = KINDS.filter((k) => k !== 'other')
    expect(new Set(apart.map((k) => first.get(k))).size).toBe(apart.length)
    expect(new Set(apart.map((k) => siteMaterial(first.get(k)!))).size).toBe(apart.length)
    expect(first.get('pool')).toBe('water')
    expect(first.get('pond')).toBe('pond')
    expect(siteMaterial('trunk')).not.toBe(siteMaterial('crown'))
    // Every block kind has a material of the table, and the plants' three are there.
    const names = new Set(MESH_MATERIALS.map((m) => m.name as string))
    for (const kind of SITE_BLOCK_KINDS) expect(names.has(siteMaterial(kind)), kind).toBe(true)
    expect(siteMaterial('lawn')).toBe('grass')
    expect(siteMaterial('hedge')).toBe('hedge')
    expect(siteMaterial('planting')).toBe('soil')
  })
})

describe('a hedge', () => {
  it('is a box of its own height and width, its crown rounded in tiers each narrower than the one under it', () => {
    const plan = sited([{ id: 'h', kind: 'hedge', points: [[0, -10], [6, -10]], height: 2, width: 0.8 }])
    const tiers = blocksOf(plan, 'h').sort((a, b) => a.bottom - b.bottom)
    expect(tiers.length).toBeGreaterThanOrEqual(3)
    expect(tiers[0]!.bottom).toBeCloseTo(0)
    expect(tiers.at(-1)!.top).toBeCloseTo(2)
    expect(widthOf(tiers[0]!)).toBeCloseTo(0.8)
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i]!.bottom).toBeCloseTo(tiers[i - 1]!.top)
      expect(widthOf(tiers[i]!)).toBeLessThan(widthOf(tiers[i - 1]!))
    }
  })

  it('is drawn at hedgeDrawnHeight and hedgeDrawnWidth when the plan states none', () => {
    const blocks = blocksOf(sited([{ id: 'h', kind: 'hedge', points: [[0, -10], [6, -10]] }]), 'h')
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(limit('hedgeDrawnHeight'))
    expect(Math.max(...blocks.map(widthOf))).toBeCloseTo(limit('hedgeDrawnWidth'))
  })

  it('is neither a fence nor a gate', () => {
    expect(kindsOf(blocksOf(sited([{ id: 'h', kind: 'hedge', points: [[0, -10], [6, -10]] }]), 'h'))).toEqual(['hedge'])
  })

  it('follows a slope: each piece stands on the ground at its middle', () => {
    const plan = sited([{ id: 'h', kind: 'hedge', points: [[30, -10], [30, 0]], height: 1 }], { fall: { slope: 10, toward: 'south' } })
    const feet = blocksOf(plan, 'h').filter((b) => height(b) > 0.5)
    const bottoms = feet.map((b) => b.bottom)
    expect(feet.length).toBeGreaterThan(3)
    for (const b of feet) {
      const y = (Math.min(...b.outline.map((p) => p.y)) + Math.max(...b.outline.map((p) => p.y))) / 2
      // 10 % falling south from the building's middle, y 4.
      expect(b.bottom, `at ${y}`).toBeCloseTo(0.1 * (y - 4), 1)
    }
    expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeGreaterThan(0.5)
  })
})

describe('a lawn', () => {
  it('is cut where a path crosses it, never overlapped', () => {
    const plan = sited(THINGS)
    const lawn = blocksOf(plan, 'green')
    const path = blocksOf(plan, 'walk')
    expect(lawn.length).toBeGreaterThanOrEqual(2)
    const ring = (b: SiteBlock): [number, number][] => b.outline.map((p) => [p.x, p.y])
    // The pieces never overlap the path, nor each other.
    for (const piece of lawn) expect(intersectionArea([ring(piece)], [ring(path[0]!)])).toBeCloseTo(0, 6)
    const covered = lawn.reduce((sum, b) => sum + ringArea(ring(b)), 0)
    expect(covered).toBeCloseTo(20 * 12 - 1.2 * 20, 3)
    for (let i = 0; i < lawn.length; i++) for (let j = i + 1; j < lawn.length; j++) expect(intersectionArea([ring(lawn[i]!)], [ring(lawn[j]!)])).toBeCloseTo(0, 6)
    expect(multiArea([[ring(lawn[0]!)]])).toBeGreaterThan(0)
  })

  it('is a thin surface on the ground: siteLift thick', () => {
    for (const b of blocksOf(sited(THINGS), 'green')) {
      expect(b.bottom).toBeCloseTo(0)
      expect(height(b)).toBeCloseTo(tolerance('siteLift'))
    }
  })

  it('is open over water inside it, and under planting it cuts away', () => {
    const plan = sited([
      { id: 'g', kind: 'lawn', points: [[0, -30], [12, -30], [12, -20], [0, -20]] },
      { id: 'p', kind: 'pool', points: [[2, -28], [5, -28], [5, -25], [2, -25]] },
      { id: 'b', kind: 'planting', points: [[7, -28], [10, -28], [10, -25], [7, -25]] }
    ])
    const lawn = blocksOf(plan, 'g')
    const area = lawn.reduce((sum, b) => sum + ringArea(b.outline.map((p): [number, number] => [p.x, p.y])) - (b.holes ?? []).reduce((h, hole) => h + ringArea(hole.map((p): [number, number] => [p.x, p.y])), 0), 0)
    expect(area).toBeCloseTo(12 * 10 - 9 - 9, 3)
  })
})

describe('planting', () => {
  it('is a bed of soil and a scatter area for the plants on it', () => {
    const plan = sited([{ id: 'b', kind: 'planting', points: [[0, -10], [4, -10], [4, -6], [0, -6]] }])
    const [bed] = blocksOf(plan, 'b')
    expect(bed!.kind).toBe('planting')
    expect(height(bed!)).toBeCloseTo(limit('plantingDrawnHeight'))
    const { scatter } = siteScene(plan)
    expect(scatter).toHaveLength(1)
    expect(scatter[0]!.id).toBe('b')
    expect(scatter[0]!.level).toBeCloseTo(limit('plantingDrawnHeight'))
    expect(Math.abs(ringArea(scatter[0]!.outline.map((p): [number, number] => [p.x, p.y])))).toBeCloseTo(16)
  })

  it('has no scatter area on a site that plants nothing', () => {
    expect(siteScene(sited([{ id: 'h', kind: 'hedge', points: [[0, -10], [6, -10]] }])).scatter).toEqual([])
    expect(siteScene(flat()).scatter).toEqual([])
  })
})

describe('a deck', () => {
  it('is boards with a gap between, raised on its underside', () => {
    const plan = sited([{ id: 'd', kind: 'deck', points: [[0, -20], [4, -20], [4, -17], [0, -17]] }])
    const blocks = blocksOf(plan, 'd')
    const boards = blocks.filter((b) => Math.abs(height(b) - limit('deckBoardThickness')) < 1e-9)
    const pitch = limit('deckBoard') + limit('deckBoardGap')
    expect(boards.length).toBe(Math.floor((3 - limit('deckBoard')) / pitch) + 1)
    for (const b of boards) {
      expect(b.top).toBeCloseTo(limit('deckDrawnHeight'))
      expect(widthOf(b)).toBeCloseTo(limit('deckBoard'))
    }
    expect(blocks.some((b) => b.bottom === 0 && b.top < limit('deckDrawnHeight'))).toBe(true)
  })
})

describe('steps', () => {
  it('rise by a riser each, over the levels a walking line joins', () => {
    const plan = sited([{ id: 's', kind: 'steps', points: [[0, -10], [0, -7]], width: 1.2, levels: [0, 0.6], risers: 4 }])
    const blocks = blocksOf(plan, 's')
    expect(blocks.map((b) => b.top).sort((a, b) => a - b).map((v) => Math.round(v * 1000) / 1000)).toEqual([0.15, 0.3, 0.45, 0.6])
    // Each tread is as wide as the walking line says, across it.
    for (const b of blocks) expect(Math.max(...b.outline.map((p) => p.x)) - Math.min(...b.outline.map((p) => p.x))).toBeCloseTo(1.2)
  })

  it('count the stated risers, or draw stepRisersDrawn of deckRiser on an area', () => {
    const blocks = blocksOf(sited([{ id: 's', kind: 'steps', points: [[0, -10], [3, -10], [3, -8], [0, -8]] }]), 's')
    expect(blocks).toHaveLength(Math.round(limit('stepRisersDrawn')))
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(Math.round(limit('stepRisersDrawn')) * limit('deckRiser'))
    const counted = blocksOf(sited([{ id: 's', kind: 'steps', points: [[0, -10], [3, -10], [3, -8], [0, -8]], risers: 5 }]), 's')
    expect(counted).toHaveLength(5)
  })

  it('count as many risers as keep each within deckRiser when the levels are stated and the risers are not', () => {
    const blocks = blocksOf(sited([{ id: 's', kind: 'steps', points: [[0, -10], [0, -7]], width: 1.2, levels: [0, 0.5] }]), 's')
    expect(blocks).toHaveLength(Math.ceil(0.5 / limit('deckRiser')))
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(0.5)
  })

  it('go down when the levels do', () => {
    const blocks = blocksOf(sited([{ id: 's', kind: 'steps', points: [[0, -10], [0, -7]], width: 1, levels: [0.6, 0], risers: 4 }]), 's')
    const tops = blocks.map((b) => Math.round(b.top * 1000) / 1000 + 0)
    expect(tops).toEqual([0.45, 0.3, 0.15, 0])
    expect(blocks.every((b) => b.top > b.bottom)).toBe(true)
  })
})

describe('a pergola and a bike store', () => {
  it('stand a pergola on posts at its corners, under beams along its edges', () => {
    const blocks = blocksOf(sited([{ id: 'p', kind: 'pergola', points: [[0, -10], [4, -10], [4, -7], [0, -7]] }]), 'p')
    const posts = blocks.filter((b) => b.bottom === 0)
    // A post at each corner, and one between where an edge is longer than pergolaSpan.
    expect(posts).toHaveLength(6)
    for (const post of posts) expect(post.top).toBeCloseTo(limit('pergolaDrawnHeight') - 2 * Math.min(limit('pergolaPost'), limit('pergolaDrawnHeight') / 4))
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(limit('pergolaDrawnHeight'))
    expect(blocks.length).toBeGreaterThan(8)
  })

  it('put posts between the corners of a long pergola, no span longer than pergolaSpan', () => {
    const blocks = blocksOf(sited([{ id: 'p', kind: 'pergola', points: [[0, -10], [9, -10], [9, -7], [0, -7]] }]), 'p')
    expect(blocks.filter((b) => b.bottom === 0)).toHaveLength(8)
  })

  it('turn the posts with the outline, not the plan\'s axes', () => {
    const c = Math.SQRT1_2
    const turned = [[0, -10], [4 * c, -10 + 4 * c], [4 * c - 3 * c, -10 + 4 * c + 3 * c], [-3 * c, -10 + 3 * c]] as [number, number][]
    const posts = blocksOf(sited([{ id: 'p', kind: 'pergola', points: turned }]), 'p').filter((b) => b.bottom === 0)
    for (const post of posts) {
      const [a, b] = [post.outline[0]!, post.outline[1]!]
      expect(Math.abs(Math.abs(b.x - a.x) - Math.abs(b.y - a.y))).toBeLessThan(1e-6)
    }
  })

  it('give a bike store a roof over its hoops', () => {
    const blocks = blocksOf(sited([{ id: 'b', kind: 'bike-store', points: [[0, -10], [4, -10], [4, -8], [0, -8]] }]), 'b')
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(limit('bikeRoofHeight'))
    const hoops = blocks.filter((b) => b.bottom === 0 && b.top <= limit('bikeHoopHeight') + 1e-9)
    expect(hoops.length).toBeGreaterThanOrEqual(4)
  })
})

describe('roads, lanes, kerbs, edging and marking', () => {
  it('lay a road as its surface, a kerb down each side and a dashed centre line', () => {
    const blocks = blocksOf(sited(THINGS), 'main-road')
    const surface = blocks.find((b) => b.kind === 'road')!
    expect(widthOf(surface)).toBeCloseTo(7)
    expect(height(surface)).toBeCloseTo(tolerance('siteLift'))
    const kerbs = blocks.filter((b) => b.kind === 'kerb')
    expect(kerbs).toHaveLength(2)
    for (const k of kerbs) {
      expect(height(k)).toBeCloseTo(limit('kerbDrawnHeight'))
      expect(widthOf(k)).toBeCloseTo(limit('kerbDrawnWidth'))
    }
    const centres = kerbs.map((k) => (Math.min(...k.outline.map((p) => p.y)) + Math.max(...k.outline.map((p) => p.y))) / 2).sort((a, b) => a - b)
    expect(centres[0]!).toBeLessThan(20 - 3.5)
    expect(centres[1]!).toBeGreaterThan(20 + 3.5)
    const paint = blocks.filter((b) => b.kind === 'marking')
    expect(paint.length).toBeGreaterThan(2)
    for (const p of paint) {
      expect(height(p)).toBeCloseTo(2 * tolerance('siteLift'))
      expect(widthOf(p)).toBeCloseTo(limit('markingDrawnWidth'))
    }
  })

  it('draws a street and a lane as their own surface, a one-way lane with no centre line', () => {
    expect(kindsOf(blocksOf(sited(THINGS), 'high-street'))).toEqual(['kerb', 'marking', 'street'])
    expect(kindsOf(blocksOf(sited(THINGS), 'back-lane'))).toEqual(['kerb', 'lane', 'marking'])
    const oneWay = sited([{ id: 'l', kind: 'lane', points: [[0, -10], [12, -10]], width: 3, direction: 'one-way' }])
    expect(kindsOf(blocksOf(oneWay, 'l'))).toEqual(['kerb', 'lane'])
  })

  it('draw a kerb, edging and a marking at their own sizes', () => {
    const plan = sited([
      { id: 'k', kind: 'kerb', points: [[0, -10], [6, -10]] },
      { id: 'e', kind: 'edging', points: [[0, -12], [6, -12]] },
      { id: 'm', kind: 'marking', points: [[0, -14], [6, -14]], width: 0.2 }
    ])
    const [k] = blocksOf(plan, 'k')
    expect([height(k!), widthOf(k!)]).toEqual([expect.closeTo(limit('kerbDrawnHeight')), expect.closeTo(limit('kerbDrawnWidth'))])
    const [e] = blocksOf(plan, 'e')
    expect([height(e!), widthOf(e!)]).toEqual([expect.closeTo(limit('edgingDrawnHeight')), expect.closeTo(limit('edgingDrawnWidth'))])
    const [m] = blocksOf(plan, 'm')
    expect(widthOf(m!)).toBeCloseTo(0.2)
    expect(m!.top).toBeCloseTo(2 * tolerance('siteLift'))
  })

  it('paint a parking area\'s bays between lines, one more line than bays', () => {
    const blocks = blocksOf(sited(THINGS), 'cars')
    expect(blocks.filter((b) => b.kind === 'parking')).toHaveLength(1)
    expect(blocks.filter((b) => b.kind === 'bay')).toHaveLength(5)
  })
})

describe('a retaining wall', () => {
  it('stands from the lower ground to the higher, as the two levels it holds', () => {
    const [wall] = blocksOf(sited([{ id: 'w', kind: 'retaining-wall', points: [[0, -10], [6, -10]], sides: { left: 0.2, right: 1.4 } }]), 'w')
    expect(wall!.kind).toBe('retaining-wall')
    expect(wall!.bottom).toBeCloseTo(0.2)
    expect(wall!.top).toBeCloseTo(1.4)
    expect(widthOf(wall!)).toBeCloseTo(limit('retainingWallDrawn'))
  })

  it('stands its stated height from the ground when it states no levels', () => {
    const [wall] = blocksOf(sited([{ id: 'w', kind: 'retaining-wall', points: [[0, -10], [6, -10]], height: 0.9 }]), 'w')
    expect([wall!.bottom, wall!.top]).toEqual([expect.closeTo(0), expect.closeTo(0.9)])
  })
})

describe('a light and an assembly point', () => {
  it('stands a lamp on its post, to its height', () => {
    const blocks = blocksOf(sited([{ id: 'l', kind: 'light', at: [0, -10], height: 5 }]), 'l')
    const post = blocks.find((b) => b.kind === 'light')!
    const lamp = blocks.find((b) => b.kind === 'lamp')!
    expect(post.bottom).toBeCloseTo(0)
    expect(widthOf(post)).toBeCloseTo(limit('pergolaPost'))
    expect(lamp.top).toBeCloseTo(5)
    expect(lamp.bottom).toBeCloseTo(post.top)
    expect(widthOf(lamp)).toBeCloseTo(limit('lightLampSize'))
  })

  it('stands a sign on its post at an assembly point', () => {
    const blocks = blocksOf(sited([{ id: 'a', kind: 'assembly-point', at: [0, -10] }]), 'a')
    expect(blocks).toHaveLength(2)
    expect(Math.max(...blocks.map((b) => b.top))).toBeCloseTo(limit('signDrawnHeight'))
    expect(Math.max(...blocks.map((b) => Math.max(...b.outline.map((p) => p.x)) - Math.min(...b.outline.map((p) => p.x))))).toBeCloseTo(limit('signDrawnWidth'))
  })
})

describe('as before', () => {
  it('draws a tree as a trunk and a crown, a pool as water, a pond as its own water, a fence and a gate as they were', () => {
    const plan = sited(THINGS)
    expect(kindsOf(blocksOf(plan, 'oak'))).toEqual(['crown', 'trunk'])
    expect(kindsOf(blocksOf(plan, 'pool'))).toEqual(['water'])
    expect(kindsOf(blocksOf(plan, 'pond'))).toEqual(['pond'])
    expect(kindsOf(blocksOf(plan, 'rail'))).toEqual(['fence'])
    expect(kindsOf(blocksOf(plan, 'gate'))).toEqual(['gate'])
    expect(kindsOf(blocksOf(plan, 'walk'))).toEqual(['path'])
    expect(kindsOf(blocksOf(plan, 'yard'))).toEqual(['paving'])
  })

  it('draws a kind that is other by its shape: an area as paving, a line of two points not at all', () => {
    const plan = sited(THINGS)
    expect(kindsOf(blocksOf(plan, 'misc'))).toEqual(['paving'])
    expect(blocksOf(sited([{ id: 'x', kind: 'other', points: [[0, -10], [4, -10]] }]), 'x')).toEqual([])
  })

  it('draws a raised thing level, on the ground at its middle on a slope', () => {
    const plan = sited([{ id: 'low', kind: 'deck', points: [[0, -20], [4, -20], [4, -16], [0, -16]] }], { fall: { slope: 10, toward: 'south' } })
    expect(Math.min(...blocksOf(plan, 'low').map((b) => b.bottom))).toBeCloseTo(-2.2, 1)
  })

  it('draws no kind from a thing that cannot be drawn, and never throws', () => {
    const plan = sited([
      { id: 'a', kind: 'lawn', points: [[0, 0], [1, 1]] },
      { id: 'b', kind: 'hedge', points: [[0, 0]] },
      { id: 'c', kind: 'light' },
      { id: 'd', kind: 'steps', points: [[0, 0], [1, 0], [2, 0]] }
    ])
    expect(() => siteScene(plan)).not.toThrow()
    expect(siteScene(plan).blocks).toEqual([])
  })
})

describe('a stated height wins over the one drawn', () => {
  const ring = [[0, -10], [4, -10], [4, -7], [0, -7]]
  it('is the deck\'s, the pergola\'s, the bike store\'s, the sign\'s, a kerb\'s and edging\'s', () => {
    const top = (kind: SiteThing['kind'], extra: object): number => Math.max(...blocksOf(sited([{ id: 'x', kind, ...extra, height: 0.9 } as SiteThing]), 'x').map((b) => b.top))
    expect(top('deck', { points: ring })).toBeCloseTo(0.9)
    expect(top('pergola', { points: ring })).toBeCloseTo(0.9)
    expect(top('bike-store', { points: ring })).toBeCloseTo(0.9)
    expect(top('assembly-point', { at: [0, -10] })).toBeCloseTo(0.9)
    expect(top('kerb', { points: [[0, -10], [6, -10]] })).toBeCloseTo(0.9)
    expect(top('edging', { points: [[0, -10], [6, -10]] })).toBeCloseTo(0.9)
  })

  it('is left to the limit when the plan states none', () => {
    const top = (kind: SiteThing['kind'], extra: object): number => Math.max(...blocksOf(sited([{ id: 'x', kind, ...extra } as SiteThing]), 'x').map((b) => b.top))
    expect(top('deck', { points: ring })).toBeCloseTo(limit('deckDrawnHeight'))
    expect(top('kerb', { points: [[0, -10], [6, -10]] })).toBeCloseTo(limit('kerbDrawnHeight'))
    expect(top('assembly-point', { at: [0, -10] })).toBeCloseTo(limit('signDrawnHeight'))
  })
})

describe('surfaces laid on a sloping ground', () => {
  const fall = { fall: { slope: 10, toward: 'south' } }
  it('are cut into tiles, each on the ground at its own middle: a lawn on a fall neither floats nor sinks', () => {
    const plan = sited([{ id: 'g', kind: 'lawn', points: [[30, -30], [34, -30], [34, -10], [30, -10]] }], fall)
    const tiles = blocksOf(plan, 'g')
    expect(tiles.length).toBeGreaterThan(5)
    for (const t of tiles) {
      const y = (Math.min(...t.outline.map((p) => p.y)) + Math.max(...t.outline.map((p) => p.y))) / 2
      expect(t.bottom).toBeCloseTo(0.1 * (y - 4), 5)
      expect(height(t)).toBeCloseTo(tolerance('siteLift'))
    }
    // Together they cover the lawn exactly.
    const area = tiles.reduce((sum, t) => sum + ringArea(t.outline.map((p): [number, number] => [p.x, p.y])), 0)
    expect(area).toBeCloseTo(4 * 20, 3)
    expect(Math.max(...tiles.map((t) => t.bottom)) - Math.min(...tiles.map((t) => t.bottom))).toBeGreaterThan(1.5)
  })

  it('keep a cut: a path crossing a lawn on a fall still leaves no overlap', () => {
    const plan = sited([
      { id: 'g', kind: 'lawn', points: [[30, -30], [40, -30], [40, -10], [30, -10]] },
      { id: 'w', kind: 'path', points: [[30, -20], [40, -20]], width: 1 }
    ], fall)
    const area = blocksOf(plan, 'g').reduce((sum, t) => sum + ringArea(t.outline.map((p): [number, number] => [p.x, p.y])), 0)
    expect(area).toBeCloseTo(10 * 20 - 10, 3)
  })

  it('are one block each on a flat site, point for point as stated', () => {
    expect(blocksOf(sited([{ id: 'g', kind: 'lawn', points: [[30, -30], [34, -30], [34, -10], [30, -10]] }]), 'g')).toHaveLength(1)
  })
})

describe('parking bays', () => {
  it('are lined at bayLineDrawn, and none when the plan states none', () => {
    const lines = blocksOf(sited(THINGS), 'cars').filter((b) => b.kind === 'bay')
    for (const l of lines) expect(widthOf(l)).toBeCloseTo(limit('bayLineDrawn'))
    expect(blocksOf(sited([{ id: 'c', kind: 'parking', points: [[0, -10], [8, -10], [8, -5], [0, -5]], bays: 0 }]), 'c').filter((b) => b.kind === 'bay')).toEqual([])
  })
})
