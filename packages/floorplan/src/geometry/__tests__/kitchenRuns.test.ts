/**
 * CNT-73: a run of fitted units that turns its corners, its units, its worktop as cut and the
 * plinth and cornice along it.
 */
import { describe, expect, it } from 'vitest'
import { ItemSchema, parseFloorPlan, type Item } from '../../types/floorplan'
import { compileRoomsText } from '../../rooms/compile'
import { itemBlockSymbol, itemFloorTaken, itemFootprint, itemPieces, itemSolid, itemSymbol, roomShapes } from '../items'
import { runBoxes, runFillSums, runLegs, runTrims, runUnits, runWorktop } from '../kitchenRuns'
import { indexPlan } from '../plan'
import { area, type Vec2 } from '../vec2'

const close = (points: readonly Vec2[]): number[][] => points.map((p) => [Number(p.x.toFixed(6)), Number(p.y.toFixed(6))])

/** A run 0.6 deep whose back starts at (0, 0) along +x for 3 m, then turns the legs given. */
function run(fields: Record<string, unknown>): Item {
  return ItemSchema.parse({ id: 'k', kind: 'kitchen-run', at: [1.5, 0.3], size: [3, 0.6], height: 0.9, ...fields }) as Item
}

const L = run({
  run: {
    legs: [{ length: 2.4 }],
    units: [
      { width: 0.6, kind: 'drawers' },
      { width: 0.8, kind: 'sink', cutout: [0.7, 0.45] },
      { width: 0.6 },
      { width: 1, kind: 'corner' },
      { width: 0.6, kind: 'appliance', label: 'Dishwasher' },
      { width: 0.6, kind: 'hob', cutout: [0.56, 0.48] },
      { width: 0.6 },
    ],
    worktop: { thickness: 0.04, stock: 2 },
    plinth: 0.15,
    cornice: 0.35,
  },
})

describe('a run that turns its corners (CNT-73)', () => {
  it('turns an inside corner toward its front, its corner square the first leg\'s', () => {
    const legs = runLegs(L)
    expect(legs.map((l) => [l.before, l.after])).toEqual([[null, 'in'], ['in', null]])
    expect(close(itemFootprint(L))).toEqual([[0, 0], [3, 0], [3, 2.4], [2.4, 2.4], [2.4, 0.6], [0, 0.6]])
    expect(area(itemFootprint(L))).toBeCloseTo(3 * 0.6 + 1.8 * 0.6, 9)
    expect(runBoxes(L).map((b) => Number(b.width.toFixed(6)))).toEqual([3, 1.8])
    expect(itemPieces(L).reduce((sum, p) => sum + area(p), 0)).toBeCloseTo(area(itemFootprint(L)), 9)
  })

  it('turns an outside corner toward its back, the first leg reaching past it', () => {
    const out = run({ run: { legs: [{ length: 2.4, corner: 'out' }] } })
    expect(close(itemFootprint(out))).toEqual([[0, 0], [3, 0], [3, -2.4], [3.6, -2.4], [3.6, 0.6], [0, 0.6]])
    expect(runBoxes(out).map((b) => Number(b.width.toFixed(6)))).toEqual([3.6, 2.4])
    expect(runWorktop(out).pieces.map((p) => Number(p.length.toFixed(6)))).toEqual([3.6, 2.4])
  })

  it('makes a U of two inside corners', () => {
    const u = run({ run: { legs: [{ length: 2.4 }, { length: 3 }] } })
    expect(close(itemFootprint(u))).toEqual([[0, 0], [3, 0], [3, 2.4], [0, 2.4], [0, 1.8], [2.4, 1.8], [2.4, 0.6], [0, 0.6]])
    expect(runWorktop(u).pieces.map((p) => Number(p.length.toFixed(6)))).toEqual([3, 1.8, 2.4])
    expect(runWorktop(u).joints.map((j) => [j.kind, j.through, j.butts])).toEqual([['corner', 1, 2], ['corner', 2, 3]])
  })

  it('cuts a piece longer than its stock into equal lengths, butt-jointed at the corner', () => {
    const top = runWorktop(L)
    expect(top.pieces.map((p) => [p.leg, Number(p.length.toFixed(6))])).toEqual([[0, 1.5], [0, 1.5], [1, 1.8]])
    expect(top.joints).toEqual([
      { kind: 'straight', through: 1, butts: 2, length: 0.6 },
      { kind: 'corner', corner: 'in', through: 2, butts: 3, length: 0.6 },
    ])
    expect(top.thickness).toBe(0.04)
  })

  it('places its units along its fill and cuts the sink and hob holes where they stand', () => {
    expect(runFillSums(L)).toEqual({ fill: 4.8, filled: expect.closeTo(4.8, 9) as unknown as number, left: expect.closeTo(0, 9) as unknown as number })
    const units = runUnits(L)
    expect(units.map((u) => [u.leg, Number(u.along.toFixed(6)), u.roundCorner])).toEqual([
      [0, 0.3, false], [0, 1, false], [0, 1.7, false], [0, 2.5, false], [1, 0.9, false], [1, 1.5, false], [1, 2.1, false],
    ])
    const cuts = runWorktop(L).cutouts
    expect(cuts.map((c) => [c.kind, c.piece, Number(c.along.toFixed(6)), c.size])).toEqual([['sink', 1, 1, [0.7, 0.45]], ['hob', 3, 0.9, [0.56, 0.48]]])
  })

  it('says a unit that runs on round a corner', () => {
    const corner = run({ run: { legs: [{ length: 2.4 }], units: [{ width: 2.6 }, { width: 1, kind: 'corner' }] } })
    expect(runUnits(corner).map((u) => u.roundCorner)).toEqual([false, true])
    expect(runFillSums(corner).left).toBeCloseTo(1.2, 9)
  })

  it('measures its plinth along its units\' front and its cornice along its wall units\'', () => {
    const trims = runTrims(L)
    expect(trims.plinth).toBeCloseTo(2.4 + 1.8, 9)
    expect(trims.plinthHeight).toBe(0.15)
    expect(trims.cornice).toBeCloseTo(2.65 + 2.05, 9)
    expect(runTrims(run({})).cornice).toBeNull()
  })

  it('draws its outline, the lines between its units and its cut-outs, and raises each leg', () => {
    const symbol = itemSymbol(L)!
    expect(symbol.rings).toHaveLength(3)
    expect(close(symbol.rings[0]!)).toEqual(close(itemFootprint(L)))
    expect(symbol.lines).toHaveLength(5)
    expect(itemSolid(L)).toHaveLength(2)
    // In its own frame the run's outline keeps its shape, for a block in a DXF.
    expect(area(itemBlockSymbol(L)!.rings[0]!)).toBeCloseTo(area(itemFootprint(L)), 9)
  })

  it('takes the floor round all its legs from its room', () => {
    const plan = parseFloorPlan(compileRoomsText(['walls outside 0.3 inside 0.1 height 2.7', 'room k "Kitchen" kitchen 3 x 3 at 0,0'].join('\n')).plan)
    const index = indexPlan(plan)
    const taken = itemFloorTaken([L], roomShapes(index))
    expect(taken.get('k')).toBeCloseTo(area(itemFootprint(L)), 6)
  })

  it('leaves an item with no run as it was', () => {
    const plain = run({})
    expect(close(itemFootprint(plain))).toEqual([[0, 0], [3, 0], [3, 0.6], [0, 0.6]])
    expect(runWorktop(plain).pieces.map((p) => p.length)).toEqual([3])
    expect(runWorktop(plain).joints).toEqual([])
  })
})
