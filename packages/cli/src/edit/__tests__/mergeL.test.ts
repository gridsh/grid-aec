/**
 * CMD-93: two rooms of different sizes knocked into one. A 6 x 6 m room and a 2.5 x 6 m room
 * written as rooms text, beside each other and at a corner, where the compiler draws the larger
 * room's side as two walls in one line: the merge finds the stretch they share on the walls'
 * faces, makes one L-shaped room with no stub of wall left in it, and a refusal names only the
 * rooms that truly share a wall.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../../quantities/survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const text = (small: string): string => `plan "Two rooms"\nwalls outside 0.2 inside 0.1 height 2.7\nroom big "Big" living 6 x 6 at 0,0\nroom small "Small" living ${small}\n`

let b: Bench | undefined
afterAll(() => b?.close())
async function written(rooms: string): Promise<void> {
  b?.close()
  b = bench({})
  const reply = await b.call('grid_write_rooms', { plan: 'p.json', rooms })
  expect(reply.isError, reply.text).toBe(false)
}
const plan = () => parseFloorPlan(JSON.parse(readFileSync(join(b!.folder, 'p.json'), 'utf8')))

describe('rooms of different sizes knocked into one (CMD-93)', () => {
  for (const [where, small, cutWall] of [
    ['beside it, a full side shared', '2.5 x 6 east of big', 'w-big-small'],
    ['at its corner, along part of its east side', '6 x 2.5 east of big', 'w-big-small'],
    ['at its corner, along part of its north side', '2.5 x 6 north of big', 'w-small-big'],
  ] as const) {
    it(`makes one room of a 6 x 6 and a 2.5 x 6 room ${where}`, async () => {
      await written(text(small))
      expect(plan().walls.map((w) => w.id)).toContain(cutWall)
      const reply = await b!.call('grid_merge_rooms', { plan: 'p.json', room: 'big', with: 'small' })
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.text).toContain(`Took out wall "${cutWall}"`)
      const after = plan()
      expect(after.walls.map((w) => w.id)).not.toContain(cutWall)
      expect(after.rooms.map((r) => r.id)).toEqual(['big'])
      const big = surveyPlan(after).byId.get('big')!
      expect(big.facts.shape!.area).toBeGreaterThan(36 + 15 - 0.01)
      expect(validatePlan(after).issues.filter((i) => i.severity === 'error')).toEqual([])
    })
  }

  it('refuses two rooms that share no wall, naming only the rooms that share one', async () => {
    // Three rooms in a row: the outside walls run along all three, on the same face of each.
    await written(`${text('3 x 6 east of big')}room far "Far" living 3 x 6 east of small\n`)
    const rooms = plan().rooms
    expect(rooms.find((r) => r.id === 'big')!.boundary.filter((w) => rooms.find((r) => r.id === 'far')!.boundary.includes(w)).length).toBeGreaterThan(0)
    const reply = await b!.call('grid_merge_rooms', { plan: 'p.json', room: 'big', with: 'far' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('"Big" and "Far" do not share a wall, so there is nothing to take out. Rooms that share a wall with "Big": "Small".')
  })
})
