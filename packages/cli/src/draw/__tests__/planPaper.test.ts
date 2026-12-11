/**
 * VEW-105: a floor plan at a stated paper scale and on a stated paper: laid out at the sheet's
 * pixels a metre, its pens the stated scale's and never the fitted size's, the scale picked for a
 * paper alone, and a drawing's paper scale and paper reaching it.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { PAPER_PENS, pictureToSvg, planPicture } from '@ongrid/viewer/src/picture'
import { PaperDoesNotFit, PAPER_PPI, paperOrientation, planPaperPicture, readPaper, readPaperScale } from '../planPaper'
import { drawFile, DRAW_LOOK, paperAskOf, type DrawRequest } from '../../command/draw'
import { loadPlan } from '../../command/plan'
import { openProject } from '../../fs/projectFiles'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, height: 2.7 })

/** A house 12 m wide and 6 m deep, north stated. */
const HOUSE = {
  version: '1',
  units: 'm',
  north: 0,
  walls: [wall('s', [0, 0], [12, 0]), wall('e', [12, 0], [12, 6]), wall('n', [12, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
  rooms: [{ id: 'r', name: 'Living', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [{ id: 'door', wall: 's', type: 'door', offset: 5, width: 1, height: 2.1, hinge: 'start', swing: 'left' }],
}
const house = (): FloorPlan => FloorPlanSchema.parse(HOUSE)

/** The wall outline's width: the technical look's stroke round the walls, in plan metres. */
const outline = (svg: string): number => Number(/stroke-linejoin="miter"[^>]*?stroke-width="([\d.]+)"|stroke-width="([\d.]+)"[^>]*?stroke-linejoin="miter"/.exec(svg)!.slice(1).find((v) => v !== undefined))

describe('a floor plan at a paper scale (VEW-105)', () => {
  it('lays the floor out at the sheet\'s pixels a metre for the scale', () => {
    for (const scale of [50, 100, 200]) {
      const { picture } = planPaperPicture(house(), { look: 'technical' }, { scale })
      // A picture pixel is 0.6 pt on the paper: 1000 / N mm a metre, 72 / 25.4 pt a mm.
      expect(picture.width / picture.view.width).toBeCloseTo(((1000 / scale) * 72) / 25.4 / 0.6, 1)
    }
  })

  it('draws with the stated scale\'s pens, not the ones its fitted size would take', () => {
    // Fitted to 1200 px a 12 m house is drawn near 1:50, and takes the 1:50 pens.
    const fitted = outline(pictureToSvg(planPicture(house(), { look: 'technical' })))
    const at100 = outline(pictureToSvg(planPaperPicture(house(), { look: 'technical' }, { scale: 100 }).picture))
    // The outside wall's outline is twice the cut pen, in metres at 1:100.
    expect(at100).toBeCloseTo((2 * PAPER_PENS[100].cut * 100) / 1000, 4)
    expect(fitted).not.toBeCloseTo(at100, 3)
    const at200 = outline(pictureToSvg(planPaperPicture(house(), { look: 'technical' }, { scale: 200 }).picture))
    expect(at200).toBeCloseTo((2 * PAPER_PENS[200].cut * 200) / 1000, 4)
  })

  it('picks the largest scale that fits a paper, either way round, and refuses a paper too small', () => {
    const a4 = planPaperPicture(house(), { look: 'technical' }, { paper: 'A4' })
    expect(a4).toMatchObject({ scale: 100, picked: true, paper: { name: 'A4', orientation: 'portrait' } })
    expect(a4.printed.width).toBeLessThanOrEqual(210 - 20)
    expect(planPaperPicture(house(), { look: 'technical' }, { paper: 'A3' }).scale).toBe(50)
    expect(() => planPaperPicture(house(), { look: 'technical' }, { paper: 'A4', scale: 50 })).toThrow(PaperDoesNotFit)
    expect(() => planPaperPicture(house(), { look: 'technical' }, { paper: 'A4', scale: 50 })).toThrow(/on A4 it fits at 1:100 or 1:200/)
    expect(paperOrientation({ width: 250, height: 150 }, 'A4')).toBe('landscape')
    expect(paperOrientation({ width: 300, height: 150 }, 'A4')).toBeNull()
    expect(PAPER_PPI).toBe(120)
  })

  it('reads the scales and papers it takes, and nothing else', () => {
    expect(readPaperScale('1:100')).toBe(100)
    expect(readPaperScale('1:20')).toBeNull()
    expect(readPaper('a3')).toBe('A3')
    expect(readPaper('Letter')).toBeNull()
  })
})

describe('a drawing at a paper scale and on a paper (VEW-105)', () => {
  const made: string[] = []
  let dir: string
  afterAll(() => { for (const path of made) rmSync(path, { recursive: true, force: true }) })
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'grid-draw-paper-'))
    made.push(dir)
    writeFileSync(join(dir, 'house.json'), JSON.stringify(HOUSE))
  })
  const drawn = (request: Partial<DrawRequest>) => {
    const project = openProject(dir, dir)
    return drawFile(loadPlan(project, 'house.json'), { png: false, ...request }, 1, DRAW_LOOK, project)
  }

  it('draws the floor plan at the scale with its band, and says how it prints', async () => {
    const run = await drawn({ paperScale: '1:100', paper: 'a4' })
    const svg = run.file as string
    expect(svg).toMatch(/data-part="title"[^>]*>[^<]+ plan 1:100 on A4</)
    expect(svg).toContain('data-part="north-point"')
    expect(svg).toContain('data-part="scale-bar"')
    expect(run.paperNote).toContain("Drawn at 1:100 with that scale's pen set")
    expect(run.paperNote).toContain('It fits on A4 portrait')
    expect(svg).not.toContain('data-part="north-arrow"')
  })

  it('refuses a scale or paper it does not take, a picture of another kind, and a paper too small', async () => {
    expect(() => paperAskOf({ png: false, paperScale: '1:20' })).toThrow('--paper-scale takes one of 1:50, 1:100, 1:200: got "1:20".')
    expect(() => paperAskOf({ png: false, paper: 'B5' })).toThrow('--paper takes one of A4, A3, A2, A1, A0: got "B5".')
    const others: [string, Partial<DrawRequest>][] = [['--facade', { facade: 'north' }], ['--3d', { threeD: true }], ['--site', { site: true }], ['--section', { section: '2,-1:2,9' }]]
    for (const [flag, other] of others) {
      expect(() => paperAskOf({ png: false, paperScale: '1:100', ...other }), flag).toThrow(`it does not go with ${flag}`)
    }
    await expect(drawn({ paperScale: '1:50', paper: 'A4' })).rejects.toThrow('on A4 it fits at 1:100 or 1:200')
  })
})
