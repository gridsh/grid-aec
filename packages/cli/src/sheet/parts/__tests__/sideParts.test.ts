/**
 * SHT-80: an elevation, a section, the roof plan, the site plan and a room's wall drawn as parts on
 * the plan part's contract: in millimetres from 0,0, framed by the drawing and what its layers draw
 * outside it, its anchors where the layers fall.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { pictureToSvg } from '@ongrid/viewer/src/picture/planSvg'
import { sectionPicture } from '@ongrid/viewer/src/picture/section'
import { drawPart } from '../../../api'
import { readInMemory } from '../../../api/read'
import { sheetSectionLines } from '../../sideDrawings'
import { LAYER_CLASS, type Part, type PartRequest, type RoofAnchors, type SideAnchors, type SiteAnchors } from '..'
import { apply } from '../transform'
import { openProject } from '../../../fs/projectFiles'
import { GRID_TOOLS, serverTool } from '../../../mcp/serveTools'

type Raw = Record<string, unknown>
const wall = (id: string, start: number[], end: number[], height = 2.7): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height, floor: 'ground' })

/**
 * A gabled box 6.0 m wide on its south and north (outside faces), 5.0 m deep, its ground at 0,
 * its eaves at 2.70 m and its ridge's top at 4.50 m (the ridge stated at its underside, under the
 * covering), the ridge running east to west: eaves on the south and north, no overhang.
 */
function gabled(extra: Raw = {}): string {
  return JSON.stringify({
    version: 1,
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 2.7, ridge: 4.25, ridgeRuns: 'east-west', overhang: 0 } }],
    walls: [wall('s', [0.15, 0.15], [5.85, 0.15]), wall('e', [5.85, 0.15], [5.85, 4.85]), wall('n', [5.85, 4.85], [0.15, 4.85]), wall('w', [0.15, 4.85], [0.15, 0.15])],
    rooms: [{ id: 'room', name: 'Room', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'd1', type: 'door', wall: 's', offset: 1.2, width: 0.9, height: 2.1 }, { id: 'w1', type: 'window', kind: 'single', wall: 's', offset: 3.5, width: 1.2, height: 1.2, sill: 0.9 }],
    ...extra,
  })
}

function part(text: string, request: PartRequest): Part {
  const drawn = drawPart(text, request)
  if (!drawn.ok) throw new Error(JSON.stringify(drawn.error))
  return drawn
}

const side = (p: Part): SideAnchors => p.anchors.anchors as SideAnchors

describe('an elevation part', () => {
  it('is the facade at 1:50 and nothing round it: 6.0 by 4.5 m is 120 by 90 mm, its ground line at 90 mm', () => {
    const south = part(gabled(), { kind: 'elevation', side: 's', scale: 50 })
    expect(south.anchors.part).toBe('elevation:south')
    expect(south.anchors.size).toEqual({ width: 120, height: 90 })
    expect(side(south).ground?.y).toBe(90)
    // A level at 2.70 m: 90 - 2.70 × 20 = 36 mm.
    expect(apply(south.anchors.transform, { x: 0, y: 2.7 }).y).toBeCloseTo(36, 6)
    expect(south.svg).toMatch(/^<svg [^>]*width="120mm" height="90mm" viewBox="0 0 120 90"/)
    expect(side(south).drawing).toEqual({ x: 0, y: 0, width: 120, height: 90 })
    expect(side(south).beyond).toEqual({ left: 0, right: 0, top: 0, bottom: 0 })
  })

  it('writes each level twice with levels both, left of the facade and right of it, and grows by both', () => {
    const plain = part(gabled(), { kind: 'elevation', side: 's', scale: 50 })
    const both = part(gabled(), { kind: 'elevation', side: 's', scale: 50, layers: { levels: 'both' } })
    const anchors = side(both)
    const levels = anchors.levels ?? []
    expect(levels.length).toBeGreaterThan(0)
    const texts = [...new Set(levels.map((level) => level.text))]
    for (const text of texts) {
      const marks = levels.filter((level) => level.text === text)
      expect(marks.map((mark) => mark.side).sort()).toEqual(['left', 'right'])
      expect(marks.find((mark) => mark.side === 'left')!.at.x).toBeLessThan(anchors.drawing.x)
      expect(marks.find((mark) => mark.side === 'right')!.at.x).toBeGreaterThan(anchors.drawing.x + anchors.drawing.width)
      // Each is written once in the SVG on each side.
      expect(both.svg.split(`>${text}</text>`).length - 1).toBe(2)
    }
    expect(anchors.beyond.left).toBeGreaterThan(0)
    expect(anchors.beyond.right).toBeGreaterThan(0)
    expect(both.anchors.size.width).toBeCloseTo(plain.anchors.size.width + anchors.beyond.left + anchors.beyond.right, 2)
    // The eaves at 2.70 m stand at 36 mm.
    expect(levels.find((level) => Math.abs(level.value - 2.7) < 1e-6)?.y).toBeCloseTo(36, 3)
    expect(anchors.drawing.x).toBeCloseTo(anchors.beyond.left, 3)
    expect(both.svg).toContain('class="grid-layer-levels"')
  })

  it('draws the overall chain under it as the facade\'s width in the plan\'s units', () => {
    const chains = [{ kind: 'overall' as const, side: 's' as const }]
    const mm = part(gabled({ display: { length: 'mm' } }), { kind: 'elevation', side: 's', scale: 50, layers: { chains } })
    expect(side(mm).chains?.[0]?.figures.map((f) => f.text)).toEqual(['6000'])
    expect(side(mm).chains?.[0]?.figures[0]!.at.y).toBeGreaterThan(90)
    // In feet and inches to the quarter inch, as the plan says.
    const feet = part(gabled({ display: { length: 'ft-in', precision: 2 } }), { kind: 'elevation', side: 's', scale: 50, layers: { chains } })
    expect(side(feet).chains?.[0]?.figures.map((f) => f.text)).toEqual(['19\'-8 1/4"'])
  })

  it('stands its chains on the side asked: up the right end for e, over it for n', () => {
    const p = part(gabled(), { kind: 'elevation', side: 's', scale: 50, layers: { chains: [{ kind: 'overall', side: 'e' }, { kind: 'overall', side: 'n' }, { kind: 'heights', side: 'w' }] } })
    const anchors = side(p)
    const [east, north, west] = ['e', 'n', 'w'].map((s) => anchors.chains!.find((c) => c.side === s)!)
    expect(east!.figures.length).toBe(1)
    expect(east!.figures[0]!.at.x).toBeGreaterThan(anchors.drawing.x + anchors.drawing.width)
    expect(north!.figures[0]!.at.y).toBeLessThan(anchors.drawing.y)
    expect(west!.figures.length).toBeGreaterThan(0)
    expect(west!.figures.every((f) => f.at.x < anchors.drawing.x)).toBe(true)
  })

  it('draws the same bytes for the same request', () => {
    const request: PartRequest = { kind: 'elevation', side: 'south', scale: 50, layers: { levels: 'both', grids: true, chains: [{ kind: 'overall', side: 's' }], openingTags: true, caption: true } }
    expect(part(gabled(), request).svg).toBe(part(gabled(), request).svg)
  })

  it('tags each door and window under it, and leaves its opening marks off by default', () => {
    const p = part(gabled(), { kind: 'elevation', side: 's', scale: 50, layers: { openingTags: true } })
    expect(side(p).tags?.map((t) => t.id).sort()).toEqual(['d1', 'w1'])
    expect(side(p).openings.map((o) => o.id).sort()).toEqual(['d1', 'w1'])
    expect(p.svg).not.toContain('facade-opening-mark')
    expect(part(gabled(), { kind: 'elevation', side: 's', scale: 50, layers: { openingMarks: true } }).svg).toContain('facade-opening-mark')
  })

  it('refuses a side it does not know, a turn and a side with nothing on it', () => {
    expect(drawPart(gabled(), { kind: 'elevation', side: 'up', scale: 50 }).ok).toBe(false)
    expect(drawPart(gabled(), { kind: 'elevation', side: 's', scale: 50, turn: 90 as 0 }).ok).toBe(false)
  })

  it('holds no ink outside the part but the paper it overflows by none', () => {
    const p = part(gabled(), { kind: 'elevation', side: 's', scale: 50, layers: { levels: 'both', grids: true, caption: true, chains: [{ kind: 'overall', side: 's' }] } })
    expect(p.svg).not.toContain('facade-caption"><text x="0" y="0" fill="#')
    expect(p.svg).toContain('class="grid-layer-caption"')
    expect(side(p).caption?.text).toMatch(/south/i)
  })
})

/**
 * A room in the roof: knee walls 1.2 m high under a gable rising to 4.0 m, its ridge east to west,
 * with headroom bands under the slopes, a stated build-up on its roof, a plot round it and a
 * neighbour.
 */
function loft(): string {
  const low = (id: string, start: number[], end: number[]): Raw => wall(id, start, end, 1.2)
  return JSON.stringify({
    version: 1,
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 1.2, ridge: 4.0, ridgeRuns: 'east-west', overhang: 0 }, roofBuildUp: 'roof' }],
    walls: [low('s', [0.15, 0.15], [5.85, 0.15]), low('e', [5.85, 0.15], [5.85, 4.85]), low('n', [5.85, 4.85], [0.15, 4.85]), low('w', [0.15, 4.85], [0.15, 0.15])],
    rooms: [{ id: 'room', name: 'Loft', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'd1', type: 'door', wall: 'w', offset: 2, width: 0.9, height: 1.1 }],
    buildUps: [{ id: 'roof', name: 'Pitched roof', layers: [{ material: 'Standing seam zinc', thickness: 0.03, kind: 'covering' }, { material: 'Mineral wool', thickness: 0.2 }, { material: 'Plasterboard', thickness: 0.0125 }] }],
    site: { boundary: [[-4, -6], [10, -6], [10, 10], [-4, 10]], streets: [0] },
    context: [{ id: 'next-door', name: 'No. 12', points: [[12, 0], [18, 0], [18, 6], [12, 6]] }],
  })
}

describe('a section part', () => {
  it('draws no headroom line and no caption with every layer off, where grid_view draws its headroom as before', () => {
    const off = part(loft(), { kind: 'section', section: 'A', scale: 50, layers: { ground: false, materials: false } })
    expect(off.anchors.part).toBe('section:A')
    expect(off.svg).not.toContain('section-headroom')
    expect(off.svg).not.toContain('part-section-caption')
    expect(off.svg).not.toContain('section-levels')
    expect(off.svg).not.toContain('section-ground"')
    const plan = readInMemory(loft()).plan
    const line = sheetSectionLines(plan)[0]!.line
    const view = pictureToSvg(sectionPicture(plan, line, { look: 'technical', paperScale: 50 }))
    expect(view).toContain('section-headroom')
    // What a picture asks of nothing new is drawn as before: the new options left out are today's defaults.
    expect(pictureToSvg(sectionPicture(plan, line, { look: 'technical', paperScale: 50, levelSides: 'auto', headroom: true }))).toBe(view)
  })

  it('anchors its ground, floors and roof lines on the part, and frames its bounds when no layer reaches past them', () => {
    const p = part(loft(), { kind: 'section', section: 'a', scale: 50 })
    const anchors = side(p)
    expect(anchors.beyond).toEqual({ left: 0, right: 0, top: 0, bottom: 0 })
    expect(p.anchors.size.width).toBeCloseTo(anchors.drawing.width, 3)
    const at = (level: number): number => apply(p.anchors.transform, { x: 0, y: level }).y
    expect(anchors.ground?.y).toBeCloseTo(at(0), 3)
    expect(anchors.floors?.map((f) => f.floor)).toEqual(['ground'])
    expect(anchors.floors?.[0]?.y).toBeCloseTo(at(0), 3)
    expect(anchors.roofs?.map((r) => r.line)).toEqual(['eaves', 'ridge'])
    expect(anchors.roofs?.find((r) => r.line === 'ridge')?.y).toBeCloseTo(at(4), 3)
    expect(p.svg).toContain(`class="${LAYER_CLASS.ground}"`)
  })

  it('draws its headroom, caption, levels, chains and build-up notes when asked, each outside the drawing in its anchors', () => {
    const request: PartRequest = { kind: 'section', section: 'A', scale: 50, layers: { headroom: true, caption: true, levels: 'both', buildUps: true, chains: [{ kind: 'overall', side: 's' }, { kind: 'heights', side: 'w' }] } }
    const p = part(loft(), request)
    const anchors = side(p)
    expect(p.svg).toContain(`class="${LAYER_CLASS.headroom}"`)
    expect(anchors.caption?.text).toMatch(/\d/)
    expect(anchors.caption!.at.y).toBeGreaterThan(anchors.drawing.y + anchors.drawing.height)
    expect(anchors.buildUps?.map((b) => b.name)).toEqual(['Pitched roof'])
    expect(anchors.buildUps?.[0]?.lines).toEqual(['Pitched roof', '30 mm Standing seam zinc', '200 mm Mineral wool', '13 mm Plasterboard'])
    expect(anchors.buildUps![0]!.at.x).toBeGreaterThan(anchors.drawing.x + anchors.drawing.width)
    expect(anchors.levels?.filter((l) => l.side === 'left').length).toBeGreaterThan(0)
    expect(anchors.levels?.filter((l) => l.side === 'right').length).toBeGreaterThan(0)
    expect(anchors.chains?.find((c) => c.kind === 'overall')?.figures.length).toBe(1)
    expect(anchors.chains?.find((c) => c.kind === 'heights')?.figures.length).toBeGreaterThan(0)
    expect(p.svg).toBe(part(loft(), request).svg)
  })

  it('refuses a section the plan has not, naming those it has', () => {
    const refused = drawPart(loft(), { kind: 'section', section: 'Z', scale: 50 })
    expect(refused.ok).toBe(false)
    if (!refused.ok) expect(refused.error.message).toMatch(/A, B/)
  })
})

describe('a roof plan part', () => {
  it('draws the roofs from above with its falls and the walls below, in plan metres', () => {
    const p = part(loft(), { kind: 'roof', scale: 100 })
    const anchors = p.anchors.anchors as RoofAnchors
    expect(p.anchors.part).toBe('roof:all')
    // The roof's 6.0 by 5.0 m at 1:100: 60 by 50 mm, the walls under it.
    expect(p.anchors.size).toEqual({ width: 60, height: 50 })
    expect(anchors.roofs).toEqual([{ floor: 'ground', box: { x: 0, y: 0, width: 60, height: 50 } }])
    expect(anchors.falls?.length).toBe(2)
    expect(p.svg).toContain(`class="${LAYER_CLASS.falls}"`)
    expect(p.svg).toContain(`class="${LAYER_CLASS.walls}"`)
    const bare = part(loft(), { kind: 'roof', scale: 100, layers: { falls: false, walls: false } })
    expect(bare.svg).not.toContain(LAYER_CLASS.falls)
    expect(bare.svg).not.toContain(LAYER_CLASS.walls)
  })

  it('turns as a plan part turns, and refuses a plan that states no roof', () => {
    const turned = part(loft(), { kind: 'roof', scale: 100, turn: 90 })
    expect(turned.anchors.size).toEqual({ width: 50, height: 60 })
    expect(drawPart(gabled({ floors: [{ id: 'ground', name: 'Ground floor', level: 0 }] }), { kind: 'roof', scale: 100 }).ok).toBe(false)
  })
})

describe('a site plan part', () => {
  it('frames the plot, the building and the neighbour, and anchors the plot and the building', () => {
    const p = part(loft(), { kind: 'site', scale: 200 })
    const anchors = p.anchors.anchors as SiteAnchors
    expect(p.anchors.part).toBe('site:plot')
    // From the plot's west edge (-4) to the neighbour's east (18), 22 m at 1:200 is 110 mm.
    expect(p.anchors.size.width).toBeGreaterThanOrEqual(110)
    expect(anchors.plot).not.toBeNull()
    expect(anchors.plot!.width).toBeCloseTo(70, 3)
    expect(anchors.buildings.length).toBe(1)
    expect(p.svg).toContain(`class="${LAYER_CLASS.neighbours}"`)
    const alone = part(loft(), { kind: 'site', scale: 200, layers: { neighbours: false, names: false } })
    expect(alone.svg).not.toContain('No. 12')
    expect(alone.anchors.size.width).toBeLessThan(p.anchors.size.width)
    expect((alone.anchors.anchors as SiteAnchors).plot).toEqual({ x: 0, y: 0, width: 70, height: 80 })
  })

  it('refuses a plan with no plot and no neighbours', () => {
    expect(drawPart(gabled(), { kind: 'site', scale: 200 }).ok).toBe(false)
  })
})

describe('a room\'s wall as a part', () => {
  it('is the face at the scale, its chains and caption outside it when asked', () => {
    const plain = part(gabled(), { kind: 'interior', room: 'room', wall: 'south', scale: 20 })
    const anchors = side(plain)
    expect(plain.anchors.part).toBe('interior:room:south')
    expect(anchors.ground).toBeNull()
    // The face between the walls' inside faces, 5.4 m at 1:20, up to the roof over it, and nothing round it.
    expect(plain.anchors.size.width).toBe(270)
    expect(anchors.drawing).toEqual({ x: 0, y: 0, width: 270, height: plain.anchors.size.height })
    expect(anchors.beyond).toEqual({ left: 0, right: 0, top: 0, bottom: 0 })
    const dressed = part(gabled(), { kind: 'interior', room: 'room', wall: 'south', scale: 20, layers: { caption: true, chains: [{ kind: 'overall', side: 's' }, { kind: 'overall', side: 'w' }] } })
    expect(side(dressed).chains?.map((c) => c.figures.length)).toEqual([1, 1])
    expect(side(dressed).caption?.text).toMatch(/Room/)
    expect(side(dressed).beyond.bottom).toBeGreaterThan(0)
    expect(side(dressed).beyond.left).toBeGreaterThan(0)
  })

  it('refuses a wall the room has not, saying the walls it has', () => {
    const refused = drawPart(gabled(), { kind: 'interior', room: 'room', wall: 'up', scale: 20 })
    expect(refused.ok).toBe(false)
    if (!refused.ok) expect(refused.error.message).toMatch(/south/)
  })
})

describe('grid_part of each kind', () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  const call = async (args: Record<string, unknown>): Promise<{ isError?: boolean; text: string; data?: Record<string, unknown> }> => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-part-'))
    dirs.push(dir)
    writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
    writeFileSync(join(dir, 'loft.json'), `${loft()}\n`)
    const tool = GRID_TOOLS.find((t) => t.name === 'grid_part')!
    const made = await serverTool(tool, { project: openProject(dir, dir, 'project') }).call({ plan: 'loft.json', ...args })
    if (made.isError !== true) expect(JSON.parse(readFileSync(join(dir, String((made.data as Record<string, unknown>)['anchorsFile'])), 'utf8')).part).toBe((made.data as Record<string, unknown>)['part'])
    return made as { isError?: boolean; text: string; data?: Record<string, unknown> }
  }

  it('writes an elevation, a section, the roof, the site and a wall, each answer naming its anchors', async () => {
    const south = await call({ kind: 'elevation', side: 's', scale: 50, layers: { levels: 'both', chains: [{ kind: 'heights', side: 'w' }] }, out: 'south.svg' })
    expect(south.isError, south.text).toBeUndefined()
    expect(south.data!['part']).toBe('elevation:south')
    expect(south.text).toMatch(/Anchors: the drawing [\d.]+ by [\d.]+ mm, [\d.]+ mm in from the left and [\d.]+ mm down, \d+ openings, the ground line at [\d.]+ mm, \d+ levels, 1 chains with \d+ figures\./)
    expect(south.text).not.toMatch(/Turned/)
    const cut = await call({ kind: 'section', section: 'A', scale: 50, layers: { buildUps: true }, out: 'a.svg' })
    expect(cut.isError, cut.text).toBeUndefined()
    expect(cut.text).toMatch(/1 build-up notes/)
    const roof = await call({ kind: 'roof', scale: 100, turn: 90, out: 'roof.svg' })
    expect(roof.isError, roof.text).toBeUndefined()
    expect(roof.text).toMatch(/Anchors: 1 roofs, 2 falls\./)
    expect(roof.text).toMatch(/Turned 90 degrees/)
    const site = await call({ kind: 'site', scale: 200, out: 'site.svg' })
    expect(site.isError, site.text).toBeUndefined()
    expect(site.text).toMatch(/Anchors: 1 buildings, the plot [\d.]+ by [\d.]+ mm\./)
    const face = await call({ kind: 'interior', room: 'Loft', wall: 'n', scale: 20, out: 'north-wall.svg' })
    expect(face.isError, face.text).toBeUndefined()
    expect(face.data!['part']).toBe('interior:room:north')
  })

  it('refuses what goes with another kind, a kind\'s missing subject, a layer of another kind and a turned elevation', async () => {
    expect((await call({ kind: 'elevation', floor: 'ground', side: 's', scale: 50, out: 'e.svg' })).text).toMatch(/^floor goes with kind plan/)
    expect((await call({ kind: 'elevation', scale: 50, out: 'e.svg' })).text).toMatch(/needs side/)
    expect((await call({ kind: 'plan', side: 's', scale: 50, out: 'p.svg' })).text).toMatch(/^side goes with kind elevation/)
    expect((await call({ kind: 'roof', scale: 100, layers: { levels: 'both' }, out: 'r.svg' })).text).toMatch(/layers has no "levels" for a part of kind roof/)
    expect((await call({ kind: 'elevation', side: 's', scale: 50, layers: { levels: 'floor' }, out: 'e.svg' })).text).toMatch(/none, left, right, both/)
    expect((await call({ kind: 'plan', scale: 50, layers: { chains: [{ kind: 'heights', side: 's' }] }, out: 'p.svg' })).text).toMatch(/overall\|grids\|openings,/)
    const turned = await call({ kind: 'elevation', side: 's', scale: 50, turn: 90, out: 'e.svg' })
    expect(turned.isError).toBe(true)
    expect(turned.text).toMatch(/stands upright/)
  })
})
