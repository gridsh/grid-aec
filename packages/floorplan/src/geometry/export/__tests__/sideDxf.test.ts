/**
 * SHT-29: a section and an elevation as DXF, layered as the plan's DXF is.
 */
import { describe, expect, it } from 'vitest'
import { twoFloorHouse } from '../../../test-support/plans'
import { NEUTRAL_DXF_PROFILE } from '../dxfProfile'
import { facadeDxf, sectionDxf } from '../sideDxf'
import type { SectionLine } from '../../section'
import { dxfProblems, gridPartOf, modelEntities, readDxf, valueOf } from './dxf-reader'

const across: SectionLine = { from: { x: -1, y: 2 }, to: { x: 11, y: 2 }, toward: 'left' }
const pens = NEUTRAL_DXF_PROFILE.pens

const layersOf = (dxf: string): Set<string> => new Set(modelEntities(dxf).map((e) => e.layer))

describe('a section as a DXF (SHT-29)', () => {
  const made = sectionDxf(twoFloorHouse(), across, { title: 'Section A' })

  it('is a sound document of the plan DXF\'s version, in metres', () => {
    expect(dxfProblems(made.data)).toEqual([])
  })

  it('puts the cut, its fill, what is seen, the ground, the words and the chains on their own layers', () => {
    const layers = layersOf(made.data)
    for (const category of ['cut', 'cut-fill', 'seen', 'ground', 'side-text', 'dimensions', 'label'] as const) expect(layers, category).toContain(pens[category].layer)
  })

  it('names each cut part\'s fill by its wall in the extended data', () => {
    const fills = modelEntities(made.data, 'HATCH').filter((e) => e.layer === pens['cut-fill'].layer)
    const walls = fills.map(gridPartOf).filter((part) => part?.kind === 'wall').flatMap((part) => part!.ids)
    expect(walls).toEqual(expect.arrayContaining(['w1', 'e1', 'hk', 'u_w', 'u_e', 'u_mid']))
  })

  it('writes the chains as dimension entities and the levels with the floor names', () => {
    expect(modelEntities(made.data, 'DIMENSION').length).toBeGreaterThan(2)
    const words = modelEntities(made.data, 'TEXT').map((e) => valueOf(e, 1))
    expect(words.some((w) => w?.includes('Ground floor'))).toBe(true)
    expect(words.some((w) => w?.includes('First floor'))).toBe(true)
    expect(words).toContain('Section A')
    expect(words.some((w) => w?.includes('General guidance'))).toBe(false)
  })

  it('takes the largest standard scale it fits at on A3, or the one stated', () => {
    expect(made.sheet).toMatchObject({ scale: 100, stated: false, fits: true })
    const stated = sectionDxf(twoFloorHouse(), across, { title: 'Section A', scale: 50 })
    expect(stated.sheet).toMatchObject({ scale: 50, stated: true })
  })

  it('takes an office\'s layer names from its profile', () => {
    const profile = { ...NEUTRAL_DXF_PROFILE, pens: { ...pens, cut: { ...pens.cut, layer: 'A-SECT-CUT' } } }
    const renamed = sectionDxf(twoFloorHouse(), across, { title: 'Section A', profile })
    expect(layersOf(renamed.data)).toContain('A-SECT-CUT')
    expect(layersOf(renamed.data)).not.toContain(pens.cut.layer)
    // A profile whose scale nobody stated leaves the scale to the fit.
    expect(sectionDxf(twoFloorHouse(), across, { title: 'Section A', profile, scale: 'fit' }).sheet.stated).toBe(false)
  })

  it('draws no line of a face hidden behind a nearer one, and what shows through a door', () => {
    const seen = modelEntities(made.data).filter((e) => e.layer === pens.seen.layer).map(gridPartOf).filter((part) => part?.kind === 'wall').flatMap((part) => part!.ids)
    // Looking north from the line, the walls at y = 4 hide the ground floor's north wall and the
    // wall between the bedroom and the bathroom; the bedroom's north wall shows through its door.
    expect(made.section.beyond.map((face) => face.id)).toEqual(expect.arrayContaining(['n1', 'bb']))
    expect(seen).not.toContain('n1')
    expect(seen).not.toContain('bb')
    expect(seen).toContain('n2')
    expect(seen).toContain('u_n1')
  })

  it('gives the same bytes for the same plan', () => {
    expect(sectionDxf(twoFloorHouse(), across, { title: 'Section A' }).data).toBe(made.data)
  })
})

describe('an elevation as a DXF (SHT-29)', () => {
  const made = facadeDxf(twoFloorHouse(), 'south', { title: 'South elevation' })

  it('is a sound document with its faces seen, its ground and its levels', () => {
    expect(dxfProblems(made.data)).toEqual([])
    const layers = layersOf(made.data)
    for (const category of ['seen', 'ground', 'side-text', 'dimensions'] as const) expect(layers, category).toContain(pens[category].layer)
    expect(layers).not.toContain(pens.cut.layer)
  })

  it('names the walls whose faces it draws', () => {
    const named = modelEntities(made.data).filter((e) => e.layer === pens.seen.layer).map(gridPartOf).filter((part) => part?.kind === 'wall').flatMap((part) => part!.ids)
    expect(named).toEqual(expect.arrayContaining(['s1', 's2', 'u_s']))
  })

  it('says its layout is the A3 sheet at its scale', () => {
    const doc = readDxf(made.data)
    const paper = doc.entities.filter((e) => e.paper && e.type === 'TEXT').map((e) => valueOf(e, 1))
    expect(paper.some((w) => w?.includes('South elevation') && w.includes('1:'))).toBe(true)
  })
})
