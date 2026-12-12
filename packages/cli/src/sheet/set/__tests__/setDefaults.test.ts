/**
 * SHT-87: what the construction set leaves out unless asked: interior elevations and the marks
 * for them on the plans, the elevations' caption sentence and the sections' headroom lines.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { facadePicture } from '@ongrid/viewer/src/picture/facade'
import { sectionPicture } from '@ongrid/viewer/src/picture/section'
import { pictureToSvg } from '@ongrid/viewer/src/picture/planSvg'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { sheetMeasure } from '../../drawingFiles'
import { sheetSectionLines } from '../../sideDrawings'
import { constructionSet } from '../build'
import { SET_FAMILIES } from '../families'
import type { SetFamilyName } from '../names'

const where = (nodes: readonly SvgChild[], test: (node: SvgNode) => boolean): SvgNode[] => nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(test(node) ? [node] : []), ...where(node.children, test)]))
const part = (name: string) => (node: SvgNode): boolean => node.attrs['data-part'] === name

const house = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../../../docs/samples/house.json'), 'utf8')))

/** A room in the roof: knee walls 1.2 m high under a gable rising to 4.0 m, so its section has headroom bands. */
function loft(): FloorPlan {
  const low = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 1.2, floor: 'ground' })
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 1.2, ridge: 4.0, ridgeRuns: 'east-west', overhang: 0 } }],
    walls: [low('s', [0.15, 0.15], [5.85, 0.15]), low('e', [5.85, 0.15], [5.85, 4.85]), low('n', [5.85, 4.85], [0.15, 4.85]), low('w', [0.15, 4.85], [0.15, 0.15])],
    rooms: [{ id: 'room', name: 'Loft', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'd1', type: 'door', wall: 'w', offset: 2, width: 0.9, height: 1.1 }],
  })
}

async function setOf(plan: FloorPlan, list?: readonly SetFamilyName[]) {
  return constructionSet({ file: 'plan.json', plan, issues: [], broken: new Set() }, {
    name: 'House', words: list === undefined ? null : { version: '1', sheets: { list: [...list] } }, firm: null, language: 'en', date: new Date('2026-12-01T00:00:00Z'), measure: await sheetMeasure(),
  })
}

describe('the interior elevations are printed on request (SHT-87)', () => {
  it('leave the sample house\'s set with 13 sheets and no mark on its plans; naming the family brings back its 3 sheets and 3 marks', async () => {
    const plan = house()
    const byDefault = await setOf(plan)
    // Before this change the same set had 16 sheets and a mark in each of the house's 3 rooms of an interior use.
    expect(byDefault.pages).toHaveLength(13)
    expect(byDefault.pages.filter((page) => page.family === 'interior-elevations')).toHaveLength(0)
    expect(byDefault.pages.flatMap((page) => where(page.nodes, part('interior-mark')))).toHaveLength(0)
    const named = await setOf(plan, SET_FAMILIES.map((slot) => slot.name))
    expect(named.pages).toHaveLength(16)
    expect(named.pages.filter((page) => page.family === 'interior-elevations')).toHaveLength(3)
    expect(named.pages.flatMap((page) => where(page.nodes, part('interior-mark')))).toHaveLength(3)
    // Every other sheet is as before.
    expect(named.pages.filter((page) => page.family !== 'interior-elevations').map((page) => page.title)).toEqual(byDefault.pages.map((page) => page.title))
  }, 300_000)
})

describe('the elevations carry no caption and the sections no headroom lines (SHT-87)', () => {
  it('draws the elevations with no caption sentence and the sections with no headroom line, where the pictures draw both unless told not to', async () => {
    const plan = loft()
    const drawn = await setOf(plan)
    const elevations = drawn.pages.filter((page) => page.family === 'elevations')
    const sections = drawn.pages.filter((page) => page.family === 'sections')
    expect(elevations.length).toBeGreaterThan(0)
    expect(sections.length).toBeGreaterThan(0)
    for (const page of elevations) expect(where(page.nodes, part('facade-caption'))).toHaveLength(0)
    for (const page of sections) expect(where(page.nodes, (node) => String(node.attrs['data-part'] ?? '').startsWith('section-headroom'))).toHaveLength(0)
    // The same drawings with the options left alone do carry them, so the test is not empty.
    expect(pictureToSvg(facadePicture(plan, { side: 'south', look: 'technical', paperScale: 100 }))).toContain('facade-caption')
    const line = sheetSectionLines(plan)[0]!.line
    expect(pictureToSvg(sectionPicture(plan, line, { look: 'technical', paperScale: 100 }))).toContain('section-headroom')
    // The title under each drawing stays.
    for (const page of [...elevations, ...sections]) expect(where(page.nodes, part('view-title')).length).toBeGreaterThan(0)
  }, 300_000)
})
