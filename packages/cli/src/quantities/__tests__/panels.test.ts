/**
 * ARE-124: a kit's wall panels counted at a stated module. A 6 × 4.2 m cabin on centre lines,
 * outside walls 0.2 m thick, its south wall drawn in two at a 0.1 m partition across the middle.
 */
import { describe, expect, it } from 'vitest'
import { door, exterior, room, wall, window_ } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { surveyPlan } from '../survey'
import { panelCsv, panelLines, planPanels } from '../panels'
import { displayFor } from '../units'

function cabin(extra: Partial<FloorPlan> = {}): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      exterior('s1', [0, 0], [3, 0]),
      exterior('s2', [3, 0], [6, 0]),
      exterior('e', [6, 0], [6, 4.2]),
      exterior('n', [6, 4.2], [0, 4.2]),
      exterior('w', [0, 4.2], [0, 0]),
      wall('p', [3, 0], [3, 4.2]),
    ],
    rooms: [room('a', 'Living', ['s1', 'p', 'n', 'w']), room('b', 'Sleeping', ['s2', 'e', 'n', 'p'])],
    openings: [door('d', 's1', 1, 0.9), window_('win', 'e', 1.5, 1.2)],
    ...extra,
  }
}

const runOf = (t: ReturnType<typeof planPanels>, wallId: string) => t.runs.find((r) => r.walls.includes(wallId))!

describe('wall panels at a module (ARE-124)', () => {
  it('joins the walls in a row into one run, carried on past the partition that meets it', () => {
    const t = planPanels(surveyPlan(cabin()), 1.2)
    expect(t.runs.map((r) => r.walls)).toEqual([['s1', 's2'], ['e'], ['n'], ['w'], ['p']])
    expect(t.runs.map((r) => r.mark)).toEqual(['W1', 'W2', 'W3', 'W4', 'W5'])
  })

  it('by long, runs the long walls past the corners and stops the short ones at their faces', () => {
    const t = planPanels(surveyPlan(cabin()), 1.2, 'long')
    const south = runOf(t, 's1')
    expect(south.length).toBeCloseTo(6.2, 9)
    expect([south.start, south.end]).toEqual(['past', 'past'])
    expect(south.whole).toBe(5)
    expect(south.cut).toBeCloseTo(0.2, 9)
    const east = runOf(t, 'e')
    expect(east.length).toBeCloseTo(4, 9)
    expect([east.start, east.end]).toEqual(['stops', 'stops'])
    expect(east.whole).toBe(3)
    expect(east.cut).toBeCloseTo(0.4, 9)
    // The partition meets the long walls from the side: it stops at their faces.
    const partition = runOf(t, 'p')
    expect(partition.length).toBeCloseTo(4, 9)
    expect(t.totals).toEqual({ runs: 5, panels: 2 * 6 + 3 * 4, whole: 2 * 5 + 3 * 3, cut: 5, withOpenings: 4 })
  })

  it('by short, the other way round, and by centre, to the crossing of the centre lines', () => {
    const short = planPanels(surveyPlan(cabin()), 1.2, 'short')
    expect(runOf(short, 's1').length).toBeCloseTo(5.8, 9)
    expect(runOf(short, 'e').length).toBeCloseTo(4.4, 9)
    expect(runOf(short, 'p').length).toBeCloseTo(4, 9)
    const centre = planPanels(surveyPlan(cabin()), 1.2, 'centre')
    expect(runOf(centre, 's1')).toMatchObject({ whole: 5, cut: null, onModule: true, start: 'centre', end: 'centre' })
    expect(runOf(centre, 'e').length).toBeCloseTo(4.2, 9)
    expect(runOf(centre, 'p').length).toBeCloseTo(4.2, 9)
    expect(centre.offModule).toEqual(['W2', 'W4', 'W5'])
  })

  it('reads a wall drawn to a face as one drawn to a centre line', () => {
    // The east wall drawn from the south wall's inside face to the north wall's.
    const plan = cabin()
    const faced = { ...plan, walls: plan.walls.map((w) => (w.id === 'e' ? { ...w, start: [6, 0.1] as [number, number], end: [6, 4.1] as [number, number] } : w)) }
    const t = planPanels(surveyPlan(faced), 1.2, 'long')
    expect(runOf(t, 'e').length).toBeCloseTo(4, 9)
    expect(runOf(t, 's1').length).toBeCloseTo(6.2, 9)
  })

  it('marks each panel from its run\'s start, with its width, height and the openings in it', () => {
    const t = planPanels(surveyPlan(cabin()), 1.2, 'long')
    const south = t.panels.filter((p) => p.run === 'W1')
    expect(south.map((p) => p.mark)).toEqual(['W1-1', 'W1-2', 'W1-3', 'W1-4', 'W1-5', 'W1-6'])
    expect(south.map((p) => p.cut)).toEqual([false, false, false, false, false, true])
    expect(south.every((p) => p.height === 2.7 && p.low === 2.7)).toBe(true)
    // The door 1 to 1.9 m along the wall, 1.1 to 2.0 m from the run's start past the corner.
    expect(south.filter((p) => p.openings.includes('d')).map((p) => p.mark)).toEqual(['W1-1', 'W1-2'])
    // The window 1.5 to 2.7 m up the east wall, 1.4 to 2.6 m from its start at the south wall's face.
    expect(t.panels.filter((p) => p.openings.includes('win')).map((p) => p.mark)).toEqual(['W2-2', 'W2-3'])
    expect(t.sizes[0]).toEqual({ width: 1.2, height: 2.7, cut: false, count: 19 })
  })

  it('takes a run held to a tenth of a millimetre as on the module', () => {
    const plan = cabin()
    const hair = { ...plan, walls: plan.walls.map((w) => (w.id === 's2' ? { ...w, end: [6.0001, 0] as [number, number] } : w)) }
    const t = planPanels(surveyPlan(hair), 1.2, 'centre')
    expect(runOf(t, 's1')).toMatchObject({ whole: 5, cut: null, onModule: true })
  })

  it('measures a corner a partition also ends at against the thicker wall', () => {
    // A partition running on south from the south-east corner, outside the cabin.
    const plan = cabin()
    const stub = { ...plan, walls: [...plan.walls, wall('x', [6, 0], [6, -2])] }
    const t = planPanels(surveyPlan(stub), 1.2, 'long')
    expect(runOf(t, 's1').length).toBeCloseTo(6.2, 9)
    expect(runOf(t, 'e').length).toBeCloseTo(4, 9)
  })

  it('names the curved walls and lays no panels along them', () => {
    const plan = cabin()
    const curved = { ...plan, walls: plan.walls.map((w) => (w.id === 'w' ? { ...w, arc: { centre: [0, 2.1] as [number, number], sweep: 180 } } : w)) }
    const t = planPanels(surveyPlan(curved), 1.2)
    expect(t.leftOut).toEqual([{ wall: 'w', why: 'curved' }])
    expect(t.runs.some((r) => r.walls.includes('w'))).toBe(false)
  })

  it('says the count, the sizes, each run and the runs off the module, and gives the schedule as CSV', () => {
    const t = planPanels(surveyPlan(cabin()), 1.2, 'long')
    const text = panelLines(t, displayFor(undefined, undefined), false).join('\n')
    expect(text).toContain('Wall panels at a 1.20 m module: 24 panels in 5 runs, 19 whole and 5 cut; 4 hold a door, window or opening.')
    expect(text).toContain('W1 (exterior, 0.20 m thick, walls "s1", "s2"): 6.20 m as panelled, 6.00 m as drawn: 5 whole panels and W1-6 cut 0.20 m wide; "d" in W1-1 and W1-2.')
    expect(text).toContain('W1 at 6.20 m (6.00 m or 7.20 m would be whole panels)')
    expect(text).toContain('format=csv')
    const rows = panelCsv(t).trim().split('\n')
    expect(rows[0]).toBe('mark,run,floor,walls,kind,thickness m,from m,to m,width m,height m,low m,panel,openings')
    expect(rows[1]).toBe('W1-1,W1,Ground floor,s1 s2,exterior,0.2,0,1.2,1.2,2.7,2.7,whole,d')
    expect(rows).toHaveLength(1 + 24 + 1)
  })
})
