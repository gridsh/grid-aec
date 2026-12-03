/**
 * SHT-45: the stacking diagram as a picture, and a section and a facade filled by room use.
 */
import { describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { stackTower } from '@ongrid/floorplan/test-support/stackTower'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadePicture } from '../facade'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'
import { KIND_FILLS, stackPicture } from '../stack'
import { USE_FILLS } from '../look'

const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

describe('SHT-45 the stacking diagram as a picture', () => {
  const tower = stackTower()

  it('draws a band for every floor, the higher floor higher up the page, to one scale', () => {
    const picture = stackPicture(tower)
    const svg = pictureToSvg(picture)
    const bands = tagsOf(svg, 'stack-band')
    expect(bands.map((b) => attr(b, 'data-floor'))).toEqual(['b1', 'gf', 'h1', 'h2', 'h3', 'f1', 'f2'])
    const edges = tagsOf(svg, 'stack-band-edge').map((t) => ({ y: Number(attr(t, 'y')), h: Number(attr(t, 'height')) }))
    for (let i = 1; i < edges.length; i++) expect(edges[i]!.y).toBeLessThan(edges[i - 1]!.y)
    // 3.25 m floor to floor on the ground floor, at the picture's pixels a metre.
    expect(edges[1]!.h).toBeCloseTo(3.25 * picture.pxPerMetre, 3)
  })

  it('fills each band by its kind of building, with the kinds in the key', () => {
    const picture = stackPicture(tower)
    const svg = pictureToSvg(picture)
    const hotel = tagsOf(svg, 'stack-part').filter((t) => attr(t, 'data-key') === 'hotel')
    expect(hotel).toHaveLength(3)
    expect(attr(hotel[0]!, 'fill')).toBe(KIND_FILLS.hotel)
    expect(svg).toContain('>Hotel<')
    expect(svg).toContain('>Flats<')
    expect(svg).toContain('Stacking diagram by kind of building')
  })

  it('labels each floor with its name and level, its area and its keys or units', () => {
    const svg = pictureToSvg(stackPicture(tower))
    expect(svg).toMatch(/>Ground ±0\.000</)
    expect(svg).toMatch(/>Hotel 1 \+3\.250</)
    expect(svg).toMatch(/>\d+ m², 4 keys</)
    expect(svg).toMatch(/>\d+ m², 2 units</)
    expect(svg).toContain('12 keys')
  })

  it('draws the lift banks beside the bands, each with its lifts', () => {
    const svg = pictureToSvg(stackPicture(tower))
    const banks = tagsOf(svg, 'stack-lifts')
    expect(banks.map((b) => attr(b, 'data-lifts'))).toEqual(['2', '1'])
    expect(svg).toContain('>2 lifts<')
    expect(svg).toContain('>1 lift<')
    expect(svg).toContain('Lift bank, from the lowest floor it serves to the highest')
  })

  it('colours by use and by zone, the parts in their shares', () => {
    const byUse = pictureToSvg(stackPicture(tower, { colour: 'use' }))
    const retail = tagsOf(byUse, 'stack-part').find((t) => attr(t, 'data-key') === 'retail')!
    expect(attr(retail, 'fill')).toBe(USE_FILLS.retail)
    const byZone = pictureToSvg(stackPicture(tower, { colour: 'zone' }))
    expect(byZone).toContain('Zone: Residential')
    expect(byZone).toContain('No zone')
  })

  it('draws one stack for each building, under its name', () => {
    const plan = parseFloorPlan({ ...tower, buildings: [{ id: 'podium', name: 'Podium', floors: ['b1', 'gf'] }, { id: 'tower', name: 'Tower', floors: ['h1', 'h2', 'h3', 'f1', 'f2'] }] })
    const svg = pictureToSvg(stackPicture(plan))
    expect(tagsOf(svg, 'stack-column')).toHaveLength(2)
    expect(svg).toContain('>Podium<')
  })

  it('writes its words in the language asked', async () => {
    await loadLanguage('es')
    const svg = pictureToSvg(stackPicture(tower, { language: 'es' }))
    expect(svg).toContain('Diagrama de apilamiento por tipo de edificio')
    expect(svg).toContain('4 llaves')
  })
})

describe('SHT-45 a section and a facade filled by room use', () => {
  const tower = stackTower()

  it('fills each room a section cuts by its use, with the uses in the key', () => {
    const line = { from: { x: 6, y: -2 }, to: { x: 6, y: 12 }, toward: 'left' as const }
    const plain = pictureToSvg(sectionPicture(tower, line))
    expect(tagsOf(plain, 'section-room-use')).toEqual([])
    const svg = pictureToSvg(sectionPicture(tower, line, { colourBy: 'use' }))
    const fills = tagsOf(svg, 'section-room-use')
    expect(fills.map((t) => attr(t, 'data-use'))).toEqual(expect.arrayContaining(['retail', 'bedroom', 'living', 'parking']))
    expect(attr(fills.find((t) => attr(t, 'data-use') === 'bedroom')!, 'fill')).toBe(USE_FILLS.bedroom)
    expect(svg).toContain('Room: bedroom')
  })

  it('tints each facade face by the use of the room behind it, with the uses in the key', () => {
    const plain = facadePicture(tower, { side: 'south' })
    const picture = facadePicture(tower, { side: 'south', colourBy: 'use' })
    const svg = pictureToSvg(picture)
    expect(svg).toContain(`fill="${USE_FILLS.retail}"`)
    expect(pictureToSvg(plain)).not.toContain(`fill="${USE_FILLS.retail}"`)
    expect(svg).toContain('Room: retail')
    expect(picture.key!.height).toBeGreaterThan(0)
  })
})
