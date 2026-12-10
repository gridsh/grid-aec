import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { limit } from '@ongrid/floorplan/geometry'
import { pngSize } from '../../draw/pictureFiles'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS } from '../serveTools'
import { readArgs } from '../toolkit'

/**
 * VEW-109: grid_view look=minimap and look=bare: one floor as a map for a program, at a set
 * number of pixels per metre, with rooms left out drawn as solid wall.
 */

const house = resolve(__dirname, '../../../fixtures/two-floor-house.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function context() {
  const dir = mkdtempSync(join(tmpdir(), 'grid-minimap-'))
  made.push(dir)
  writeFileSync(join(dir, 'plan.json'), readFileSync(house))
  return { project: openProject(dir, dir) }
}

const view = GRID_TOOLS.find((t) => t.name === 'grid_view')!
const call = async (raw: Record<string, unknown>) => view.run(readArgs(view, { plan: 'plan.json', kind: 'plan', ...raw }), context())

/** The colour and opacity of one pixel of a PNG. */
async function pixel(png: Uint8Array, x: number, y: number): Promise<readonly number[]> {
  const image = await loadImage(Buffer.from(png))
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  return [...context.getImageData(x, y, 1, 1).data]
}

describe('grid_view look=minimap and look=bare', () => {
  it('lists the two looks and their arguments', () => {
    const args = view.args as Record<string, { enum?: readonly string[] }>
    expect(args['look']!.enum).toEqual(expect.arrayContaining(['minimap', 'bare']))
    expect(Object.keys(args)).toEqual(expect.arrayContaining(['px_per_metre', 'leave_out']))
  })

  it('draws a minimap at the pixels per metre asked, transparent, and says where it lies', async () => {
    const answer = await call({ look: 'minimap', px_per_metre: 10 })
    expect(answer.text).toContain('Minimap of floor "ground"')
    expect(answer.text).toContain('1 m = 10 px exactly')
    expect(answer.text).not.toContain('General guidance')
    expect(answer.data['pxPerMetre']).toBe(10)
    const size = pngSize(answer.image!.data)
    expect(answer.text).toContain(`${size.width} × ${size.height} px`)
    const transform = answer.data['pixelToMetres'] as { coefficients: number[] }
    expect(transform.coefficients[0]).toBeCloseTo(0.1, 9)
    // The corner is the margin round the walls: nothing drawn there, and no paper.
    expect((await pixel(answer.image!.data, 0, 0))[3]).toBe(0)
  })

  it('draws a bare map at the default scale, opaque white round black walls', async () => {
    const answer = await call({ look: 'bare' })
    expect(answer.text).toContain('Bare map of floor "ground"')
    expect(answer.data['pxPerMetre']).toBe(limit('minimapPxPerMetre'))
    expect(await pixel(answer.image!.data, 0, 0)).toEqual([255, 255, 255, 255])
  })

  it('leaves a room out by its name, with its doors and windows, and gives no box', async () => {
    const answer = await call({ look: 'minimap', leave_out: ['Bedroom', 'study'] })
    expect(answer.text).toContain('Left out, drawn as solid wall: "bedroom".')
    expect(answer.text).toContain('Drawn as wall in place of their doors and windows: "d_hb", "d_bb".')
    expect(answer.text).toContain('Not on floor "ground", so nothing is left out for them here: "study".')
    expect(answer.data['boxes']).toEqual([])
  })

  it('writes an svg with no text', async () => {
    const answer = await call({ look: 'minimap', format: 'svg', leave_out: ['bedroom'] })
    const svg = (answer as { resource?: { text: string } }).resource!.text
    expect(svg).not.toContain('<text')
    expect(svg).not.toContain('Bedroom')
  })

  it('refuses what a map does not take', async () => {
    await expect(call({ kind: 'facade', side: 'south', look: 'minimap' })).rejects.toThrow('look=minimap draws the plan of one floor: it is for kind=plan.')
    await expect(call({ look: 'bare', floor: 'all' })).rejects.toThrow('look=bare draws one floor at a time')
    await expect(call({ look: 'minimap', crop: 'hall', ids: true })).rejects.toThrow('not ids, crop.')
    await expect(call({ px_per_metre: 10 })).rejects.toThrow('px_per_metre and leave_out are for look=minimap and look=bare.')
    await expect(call({ kind: 'facade', side: 'south', leave_out: ['hall'] })).rejects.toThrow('leave_out')
    await expect(call({ look: 'minimap', leave_out: ['cellar'] })).rejects.toThrow('leave_out')
    await expect(call({ look: 'minimap', px_per_metre: 2000 })).rejects.toThrow('px per metre or fewer')
  })
})
