/**
 * VEW-124: an eye view in a room under an atrium keeps the floors over it and says how high it
 * rises, and a 3D view pointed at it cuts the building at the top of the atrium.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { atriumBuilding } from '@ongrid/floorplan/test-support/atrium'
import { bench, type Bench } from './replay/harness'

type Camera = { cut: string | null; floors: string[]; tilt: number; standingIn: { room: string | null } }
const cam = (reply: { data?: Record<string, unknown> }): Camera => reply.data!['camera'] as Camera

let b: Bench
beforeAll(() => {
  b = bench({ 'atrium.json': atriumBuilding() })
})
afterAll(() => b.close())

describe('looking up through an atrium', () => {
  it('keeps every floor and the roof over a room under the voids, and says how high it rises', async () => {
    const reply = await b.call('grid_view', { plan: 'atrium.json', kind: 'eye', room: 'hall', toward: 'north', tilt: -60 })
    expect(reply.isError, reply.text).toBe(false)
    const camera = cam(reply)
    expect(camera.cut).toBeNull()
    expect(camera.floors).toEqual(['ground', 'first', 'second'])
    expect(camera.tilt).toBe(-60)
    expect(camera.standingIn.room).toBe('hall')
    expect(reply.text).toContain('rises through the voids "first-void" on floor "first", "second-void" on floor "second" to 8.60 m above its floor')
    expect(reply.text).toContain('lit from the rooflight "rl-atrium"')
    expect(reply.text).not.toContain('Pass tilt below 0')
  })

  it('cuts at the room\'s own floor beside the atrium, where nothing is over it', async () => {
    const reply = await b.call('grid_view', { plan: 'atrium.json', kind: 'eye', room: 'office', toward: 'north' })
    expect(reply.isError, reply.text).toBe(false)
    expect(cam(reply).cut).toBe('ground')
    expect(reply.text).not.toContain('rises through')
  })

  it('tells a level view in the atrium that it can look up', async () => {
    const reply = await b.call('grid_view', { plan: 'atrium.json', kind: 'eye', room: 'hall', toward: 'north' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Pass tilt below 0 to look up.')
  })

  it('cuts a 3D view of the room at the top of the atrium, not at its own floor', async () => {
    const reply = await b.call('grid_view', { plan: 'atrium.json', kind: '3d', room: 'hall' })
    expect(reply.isError, reply.text).toBe(false)
    expect(cam(reply).cut).toBe('second')
    const office = await b.call('grid_view', { plan: 'atrium.json', kind: '3d', room: 'office' })
    expect(cam(office).cut).toBe('ground')
  })
})
