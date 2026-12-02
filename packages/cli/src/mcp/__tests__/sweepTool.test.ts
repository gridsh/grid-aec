/**
 * CMD-124: grid_sweep_rooms writes one plan per row of a rooms-text template and answers one
 * table of totals, written as a CSV beside the plans.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterEach(() => b?.close())

const call = (name: string, args: Record<string, unknown> = {}): ReturnType<Bench['call']> => b!.call(name, args)
const text = (file: string): string => readFileSync(join(b!.folder, file), 'utf8')
const there = (file: string): boolean => existsSync(join(b!.folder, file))

const TEMPLATE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living {{width}} x 4.2',
  'room bed "Bedroom" bedroom 3.2 x 4.2 east of living',
  'room hall "Hall" corridor {{hall}} x 4.2 east of bed',
  'door d1 between living and bed, centred, 0.8 wide, opens into bed',
  'door d2 between hall and bed, centred, 0.8 wide, opens into bed',
  'door front in living south, centred, 0.9 wide, opens in',
].join('\n')

interface Variant { variant: string; file: string | null; values: Record<string, string>; figures: Record<string, number | null> | null; problem: string | null }

describe('grid_sweep_rooms (CMD-124)', () => {
  it('writes a plan per row and answers their totals, as grid_compare measures them, with a CSV', async () => {
    b = bench({})
    const done = await call('grid_sweep_rooms', { rooms: TEMPLATE, params: [{ variant: 'narrow', width: 4, hall: 1.2 }, { variant: 'wide', width: '480cm', hall: 1.2 }, { width: 5.2, hall: 1.4 }] })
    expect(done.isError, done.text).toBe(false)
    expect(done.data).toMatchObject({ folder: 'sweep', csv: 'sweep/sweep.csv', placeholders: ['width', 'hall'], written: 3, refused: 0 })
    const variants = done.data!['variants'] as Variant[]
    expect(variants.map((v) => v.file)).toEqual(['sweep/narrow.json', 'sweep/wide.json', 'sweep/v3.json'])
    for (const file of ['sweep/narrow.json', 'sweep/wide.json', 'sweep/v3.json']) expect(there(file), file).toBe(true)
    // Wider living rooms, more net area, in step with the width.
    const nets = variants.map((v) => v.figures!['net']!)
    expect(nets[0]).toBeLessThan(nets[1]!)
    expect(nets[1]).toBeLessThan(nets[2]!)
    expect(variants[0]!.figures).toMatchObject({ rooms: 3, bedrooms: 1 })
    // The same figures grid_compare gives the two plans.
    const compared = await call('grid_compare', { plans: ['sweep/narrow.json', 'sweep/wide.json'] })
    expect(compared.isError, compared.text).toBe(false)
    const options = compared.data!['options'] as Array<{ net: number; rooms: number }>
    expect(options.map((o) => Math.round(o.net * 100) / 100)).toEqual([nets[0], nets[1]])
    // One line per variant, not a write answer each.
    expect(done.text).toContain('Wrote 3 of 3 variants into "sweep", the totals in "sweep/sweep.csv":')
    expect(done.text).toMatch(/narrow \(width 4, hall 1\.2\): 3 rooms, 1 bedrooms, net [\d.]+ m²/)
    expect(done.text.length).toBeLessThan(1500)
    const csv = text('sweep/sweep.csv').replace(/^﻿/, '').split('\n')
    expect(csv[0]).toBe('variant,file,width,hall,rooms,bedrooms,net,grossInternal,grossExternal,netToGross,circulationShare,toLookAt,problem')
    expect(csv[1]).toMatch(new RegExp(`^narrow,sweep/narrow\\.json,4,1\\.2,3,1,${nets[0]},`))
    expect(csv[2]).toMatch(/^wide,sweep\/wide\.json,480cm,1\.2,/)
  })

  it('reports a row whose rooms text is refused, and still writes the others', async () => {
    b = bench({})
    const done = await call('grid_sweep_rooms', { rooms: TEMPLATE, params: [{ width: 4, hall: 1.2 }, { width: 'wide', hall: 1.2 }], out: 'options/widths' })
    expect(done.isError, done.text).toBe(false)
    expect(done.data).toMatchObject({ written: 1, refused: 1 })
    const [ok, bad] = done.data!['variants'] as Variant[]
    expect(ok).toMatchObject({ file: 'options/widths/v1.json', problem: null })
    expect(bad).toMatchObject({ variant: 'v2', file: null, figures: null })
    expect(bad!.problem).toMatch(/not written/)
    expect(there('options/widths/v2.json')).toBe(false)
    expect(done.text).toContain('Wrote 1 of 2 variants into "options/widths", the totals in "options/widths/sweep.csv"; 1 not written:')
    expect(text('options/widths/sweep.csv').split('\n')[2]).toMatch(/^v2,,wide,1\.2,,,,,,,,,/)
  })

  it('reads the template from a rooms file in the project', async () => {
    b = bench({})
    writeFileSync(join(b.folder, 'flat.rooms'), TEMPLATE)
    const done = await call('grid_sweep_rooms', { roomsFile: 'flat.rooms', params: [{ width: 4, hall: 1.2 }] })
    expect(done.isError, done.text).toBe(false)
    expect(there('sweep/v1.json')).toBe(true)
  })

  it('refuses a second run over the same variants unless replace, and writes over them with it', async () => {
    b = bench({})
    const params = [{ width: 4, hall: 1.2 }]
    expect((await call('grid_sweep_rooms', { rooms: TEMPLATE, params })).isError).toBe(false)
    const first = text('sweep/v1.json')
    const again = await call('grid_sweep_rooms', { rooms: TEMPLATE, params: [{ width: 5, hall: 1.2 }] })
    expect(again.isError).toBe(true)
    expect(again.text).toContain('"sweep/v1.json" holds a plan already: pass replace=true to write over it, or name another out. Nothing was written.')
    expect(text('sweep/v1.json')).toBe(first)
    const replaced = await call('grid_sweep_rooms', { rooms: TEMPLATE, params: [{ width: 5, hall: 1.2 }], replace: true })
    expect(replaced.isError, replaced.text).toBe(false)
    expect(text('sweep/v1.json')).not.toBe(first)
    // The change log beside the variant names the sweep.
    expect(text('sweep/v1.history.jsonl')).toContain('grid_sweep_rooms')
  })

  it.each([
    ['neither rooms nor roomsFile', { params: [{ width: 4 }] }, /Pass rooms .* or roomsFile/],
    ['a placeholder left unfilled', { rooms: TEMPLATE, params: [{ width: 4 }] }, /Row 1 gives no value for "hall".* Nothing was written\./],
    ['a folder out of the project', { rooms: TEMPLATE, params: [{ width: 4, hall: 1.2 }], out: '../elsewhere' }, /elsewhere/],
  ])('refuses %s and writes nothing', async (_why, args, message) => {
    b = bench({})
    const done = await call('grid_sweep_rooms', args)
    expect(done.isError).toBe(true)
    expect(done.text).toMatch(message)
    expect(readdirSync(b.folder).sort()).toEqual(['grid.json'])
  })
})
