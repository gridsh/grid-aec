import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-57: the sample flat written again with a store carved in its hall's corner and the front
 * door put in the store's wall. The write names the door that no longer leads outside, and its
 * count holds what grid check then lists, the routes out included, not only the drawing problems.
 */

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/flat.rooms'), 'utf8')
const STORE = FLAT.replace(/^room bed2 .*$/m, (line) => `${line}\nroom store "Store" storage 1.0 x 1.0 inside hall corner ne`).replace('door door-entrance in hall north,', 'door door-entrance in hall north.2,')

describe('a write that leads the front door into a room carved beside it', () => {
  it('names the door that no longer leads outside and counts the routes out it costs, as text and as data', async () => {
    const b = bench({})
    try {
      const first = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: FLAT })
      expect(first.isError).toBe(false)
      expect(first.text).toContain('To look at: 0 → 0, of them problems in the drawing 0 → 0.')
      const reply = await b.call('grid_write_rooms', { plan: 'plan.json', rooms: STORE })
      expect(reply.isError).toBe(false)
      expect(reply.data!['toLookAt']).toEqual({ before: 0, after: 2 })
      expect(reply.data!['drawingProblems']).toEqual({ before: 0, after: 0, new: [] })
      expect(reply.data!['doors']).toEqual(['No longer leads outside: "door-entrance" joined "hall" and the outside; it now joins "hall" and "store".'])
      expect(reply.text).toContain('No longer leads outside: "door-entrance" joined "hall" and the outside; it now joins "hall" and "store".')
      expect(reply.text).toContain('To look at: 0 → 2, of them problems in the drawing 0 → 0.')
      expect(reply.text).not.toContain('Problems in the drawing: 0 → 0.')
    } finally {
      b.close()
    }
  })
})
