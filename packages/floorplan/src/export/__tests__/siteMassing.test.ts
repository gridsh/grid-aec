/**
 * CMD-56: the site (C13) and the massing (C17) in the 3D exports.
 *
 * The plot is a quadrilateral, (0, 0), (40, 0), (40, 30) and (0, 30), with a set-back of 3 m from
 * every edge. Two buildings stand on it as massing: "Hall", two floors of 10 by 8 m, 3 m high each,
 * and "Shed", one floor of 6 by 5 m, 4 m high. On the ground: a tree, a paved area, a path, a fence,
 * a gate and a pool.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../types/floorplan'
import { parseFloorPlan } from '../../types/floorplan'
import { exportPlan, type ExportFormat } from '../planExport'

const ids = { projectName: 'Site' }

const HALL = [[5, 10], [15, 10], [15, 18], [5, 18]]
const SHED = [[25, 10], [31, 10], [31, 15], [25, 15]]
const THINGS = [
  { id: 'oak', kind: 'tree', at: [2, 25], canopy: 4 },
  { id: 'yard', kind: 'paving', points: [[5, 4], [15, 4], [15, 8], [5, 8]] },
  { id: 'walk', kind: 'path', points: [[20, 0], [20, 10]], width: 1.5 },
  { id: 'rail', kind: 'fence', points: [[0, 30], [40, 30]], height: 1.2 },
  { id: 'entry', kind: 'gate', points: [[18, 0], [22, 0]] },
  { id: 'pond', kind: 'pool', points: [[30, 20], [36, 20], [36, 26], [30, 26]] },
]
const SITE = { boundary: [[0, 0], [40, 0], [40, 30], [0, 30]], streets: [1], setbacks: [{ from: 'all', distance: 3 }], things: THINGS }

/** The two buildings as massing on the plot: no wall anywhere. */
const massing = (): FloorPlan =>
  parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [],
    rooms: [],
    openings: [],
    floors: [
      { id: 'hall-0', name: 'Hall ground', level: 0, height: 3, outline: HALL },
      { id: 'hall-1', name: 'Hall first', level: 1, height: 3, outline: HALL },
      { id: 'shed-0', name: 'Shed ground', level: 0, height: 4, outline: SHED },
    ],
    buildings: [
      { id: 'hall', name: 'Hall', floors: ['hall-0', 'hall-1'] },
      { id: 'shed', name: 'Shed', floors: ['shed-0'] },
    ],
    site: SITE,
  })

const exported = (plan: FloorPlan, format: ExportFormat, floorId?: string) => exportPlan(plan, format, { ...ids, ...(floorId === undefined ? {} : { floorId }) })

describe('CMD-56: a plan of massing exports', () => {
  it('is not empty in any format: a massing floor is something the file holds', () => {
    for (const format of ['obj', 'glb'] as const) expect(exported(massing(), format).empty, format).toBe(false)
    // One floor of it too.
    expect(exported(massing(), 'obj', 'shed-0').empty).toBe(false)
  })

  it('a plan with neither walls nor massing is still empty', () => {
    const bare = parseFloorPlan({ version: '1', units: 'm', walls: [], rooms: [], openings: [], site: SITE })
    expect(exported(bare, 'obj').empty).toBe(true)
  })
})

describe('CMD-56: the 3D formats and the site things', () => {
  it('the OBJ and a GLB of one floor name them; a GLB of the whole building writes them', () => {
    expect(exported(massing(), 'obj').leftOut.map((part) => part.kind)).toEqual(THINGS.map(() => 'site'))
    expect(exported(massing(), 'glb', 'hall-0').leftOut).toHaveLength(THINGS.length)
    expect(exported(massing(), 'glb').leftOut).toEqual([])
    // A file of a floor the site is not drawn on names none.
    expect(exported(massing(), 'obj', 'hall-1').leftOut).toEqual([])
  })
})
