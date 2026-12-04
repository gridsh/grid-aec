/**
 * ARE-124: grid_takeoff for=panels counts a kit's wall panels at the module asked for, and refuses
 * a module without for=panels, for=panels without a module, and the take-off by room's arguments.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { door, exterior, room } from '@ongrid/floorplan/test-support/plans'
import { bench } from './replay/harness'

const cabin = {
  version: '1',
  units: 'm',
  walls: [
    exterior('s', [0, 0], [6, 0]),
    exterior('e', [6, 0], [6, 4.2]),
    exterior('n', [6, 4.2], [0, 4.2]),
    exterior('w', [0, 4.2], [0, 0]),
  ],
  rooms: [room('main', 'Main', ['s', 'e', 'n', 'w'])],
  openings: [door('d', 's', 1, 0.9)],
}

describe('grid_takeoff for=panels (ARE-124)', () => {
  const b = bench({ 'cabin.json': cabin })
  afterAll(() => b.close())

  it('counts the panels, says the runs off the module and gives the panels in its data', async () => {
    const reply = await b.call('grid_takeoff', { plan: 'cabin.json', for: 'panels', module: 1.2 })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Wall panels at a 1.20 m module: 20 panels in 4 runs, 16 whole and 4 cut')
    expect(reply.text).toContain('Off the module, each with a cut panel:')
    const panels = reply.data!['panels'] as { corner: string; offModule: string[]; totals: { panels: number } }
    expect(panels.corner).toBe('long')
    expect(panels.totals.panels).toBe(20)
    expect(panels.offModule).toEqual(['W1', 'W2', 'W3', 'W4'])
  })

  it('takes the corner rule and a module in feet', async () => {
    const centre = await b.call('grid_takeoff', { plan: 'cabin.json', for: 'panels', module: 1.2, corner: 'centre' })
    expect(centre.isError, centre.text).toBe(false)
    expect((centre.data!['panels'] as { offModule: string[] }).offModule).toEqual(['W2', 'W4'])
    const feet = await b.call('grid_takeoff', { plan: 'cabin.json', for: 'panels', module: '4 ft' })
    expect(feet.isError, feet.text).toBe(false)
    expect((feet.data!['panels'] as { module: number }).module).toBeCloseTo(1.219, 6)
  })

  it('gives the schedule as CSV, one row per panel', async () => {
    const reply = await b.call('grid_takeoff', { plan: 'cabin.json', for: 'panels', module: 1.2, format: 'csv' })
    expect(reply.isError, reply.text).toBe(false)
    const rows = reply.text.trim().split('\n')
    expect(rows[0]).toContain('mark,run,floor,walls')
    expect(rows.filter((row) => /^W\d+-\d+,/.test(row))).toHaveLength(20)
  })

  it('refuses a module without for=panels, for=panels without a module, and rooms with it', async () => {
    const stray = await b.call('grid_takeoff', { plan: 'cabin.json', module: 1.2 })
    expect(stray.isError).toBe(true)
    expect(stray.text).toContain('module and corner go with for=panels')
    const none = await b.call('grid_takeoff', { plan: 'cabin.json', for: 'panels' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('for=panels needs module')
    const rooms = await b.call('grid_takeoff', { plan: 'cabin.json', for: 'panels', module: 1.2, rooms: ['main'] })
    expect(rooms.isError).toBe(true)
    expect(rooms.text).toContain('for=panels takes no rooms')
  })
})
