import { readFileSync } from 'fs'
import { resolve } from 'path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { eaveCabin } from '@ongrid/floorplan/test-support/plans'
import { FloorPlanSchema, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { figureWords, FIGURE_WORDS, keyFigures, sizeName } from '../keyFigures'
import { figureAgrees, readFigure, readFigures, rewritten } from '../../ci/checks/pagesFigureText'

/**
 * SHT-90: a plan's key figures, the ones a cover, a note or a report gives of the building, with
 * their values, units, printed texts and the words they answer to.
 *
 * The sample house: its outside walls are 0.30 m thick, on lines 8.00 by 8.40 m apart, so its
 * footprint is 8.70 by 8.30 m; its plot runs from −3 to 11 and from −6 to 12.4, 14.00 by 18.40 m,
 * 257.6 m²; two bedrooms, ten doors, eight windows, twelve rooms; the top of its roof 5.85 m above
 * the ground, as Grid's own cover prints it.
 *
 * The lab's cabin: walls 0.30 m thick on lines 6 by 4 m apart, so 6.30 by 4.30 m outside and
 * 5.70 × 3.70 = 21.09 m² inside; a duo-pitch roof at 50°, its ridge east to west, its eaves at
 * 2.50 m: the ridge is 2.00 m from the eaves across, 2.50 + 2.00 × tan 50° = 4.8835 m over the
 * floor, and the top of the roof, the ridge's slab of 0.25 m over it, 5.1335 m.
 */
const house = FloorPlanSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8'))) as FloorPlan
const cabin = eaveCabin({ eaves: 2.5, pitch: 50, overhang: 0.6 }, [])
const texts = (plan: FloorPlan, options: Parameters<typeof keyFigures>[1] = {}): Record<string, string> => Object.fromEntries(keyFigures(plan, options).figures.map((f) => [f.key, f.text]))

describe('keyFigures (SHT-90)', () => {
  beforeAll(async () => {
    await loadLanguage('es')
  })

  it('gives the sample house\'s footprint, plot, areas, storeys, height and counts', () => {
    expect(texts(house)).toMatchObject({
      'footprint.length': '8.70 m',
      'footprint.width': '8.30 m',
      'plot.length': '18.40 m',
      'plot.width': '14.00 m',
      'plot.area': '257.6 m²',
      gross: '124.7 m²',
      net: '113.1 m²',
      'net:ground': '59.9 m²',
      'net:first': '53.1 m²',
      storeys: '2',
      'storeys.above': '2',
      'top.ground': '5.85 m',
      'count.bedrooms': '2',
      'count.doors': '10',
      'count.windows': '8',
      'count.rooms': '12',
      'count.use:stair': '2',
    })
    // A flat roof has no ridge, eaves or pitch; a plan with no basement no storeys below the ground.
    expect(Object.keys(texts(house)).filter((key) => /^(ridge|eaves|pitch|storeys\.below)/.test(key))).toEqual([])
  })

  it('gives the cabin\'s roof: its pitch, its ridge and eaves over the floor and the ground, and the top of the roof', () => {
    const figures = keyFigures(cabin).figures
    const metric = Object.fromEntries(figures.map((f) => [f.key, Math.round(f.metric * 1e4) / 1e4]))
    expect(metric).toMatchObject({ 'footprint.length': 6.3, 'footprint.width': 4.3, net: 21.09, 'pitch:g': 50, 'eaves.floor:g': 2.5, 'ridge.floor:g': 4.8835, 'top.ground': 5.1335 })
    expect(texts(cabin)).toMatchObject({ 'pitch:g': '50°', 'ridge.floor:g': '4.88 m', 'ridge.ground:g': '4.88 m', 'eaves.floor:g': '2.50 m', 'top.ground': '5.13 m' })
    // One roof needs no floor's name to tell it apart: its figures answer to their words alone.
    const pitch = figures.find((f) => f.key === 'pitch:g')!
    expect(pitch).toMatchObject({ kind: 'angle', unit: '°', value: 50, words: ['pitch'], names: [], name: 'Pitch of the roof over Ground floor' })
    expect(figures.find((f) => f.key === 'top.ground')!.words).toEqual(['topOfRoof', 'aboveGround'])
  })

  it('prints them in the plan\'s display units, as the cover does', () => {
    const feet = texts({ ...cabin, display: { length: 'ft-in' } } as FloorPlan)
    // 5.1335 m is 202.1 inches, a height in whole inches as the cover prints one; 21.09 m² is 227.0 sq ft.
    expect(feet['top.ground']).toBe('202"')
    expect(feet['net']).toBe('227 sq ft')
    expect(feet['pitch:g']).toBe('50°')
  })

  it('names each figure and gives its words in Spanish and in English', () => {
    const figures = keyFigures(cabin, { language: 'es' }).figures
    expect(figures.find((f) => f.key === 'pitch:g')!.name).toBe('Pendiente de la cubierta sobre Ground floor')
    expect(figureWords('pitch', 'es')).toEqual(['pendiente', 'inclinación', 'pendiente de cubierta', 'pitch', 'roof pitch', 'roof slope', 'roof angle', 'slope'])
    expect(figureWords('topOfRoof')).toContain('building height')
    for (const word of FIGURE_WORDS) {
      expect(figureWords(word, 'en').length, word).toBeGreaterThan(0)
      expect(figureWords(word, 'es').length, word).toBeGreaterThan(figureWords(word, 'en').length)
    }
    const footprint = figures.find((f) => f.key === 'footprint.length')!
    expect(sizeName(footprint, 'en')).toBe('Footprint, its length by its width')
    expect(sizeName(footprint, 'es')).toBe('Huella, su largo por su ancho')
  })

  it('gives a deck\'s size and area, the longer side first', () => {
    const decked = { ...house, items: [{ id: 'deck', kind: 'deck', floor: 'ground', at: [4, -2.75], size: [3, 9.8], height: 0.3 }] } as FloorPlan
    const figures = keyFigures(decked).figures.filter((f) => f.key.startsWith('deck:'))
    expect(figures.map((f) => [f.key, f.text, f.group ?? null])).toEqual([
      ['deck:deck.length', '9.80 m', 'deck:deck'],
      ['deck:deck.width', '3.00 m', 'deck:deck'],
      ['deck:deck.area', '29.4 m²', null],
    ])
    expect(figures[0]!.names).toEqual(['Deck'])
  })
})

describe('reading lengths, sizes and angles a page writes (SHT-90)', () => {
  const read = (words: string, kind: 'length' | 'size' | 'angle'): [number, number] | null => {
    const figure = readFigure(words, kind)
    return figure === null ? null : [Math.round(figure.value * 1e6) / 1e6, Math.round(figure.half * 1e7) / 1e7]
  }

  it('reads a length in metres, centimetres, millimetres or feet and inches, to the places written', () => {
    expect(read('5.85 m', 'length')).toEqual([5.85, 0.005])
    expect(read('Height 5.9 m', 'length')).toEqual([5.9, 0.05])
    expect(read('585 cm', 'length')).toEqual([5.85, 0.005])
    expect(read('5850 mm', 'length')).toEqual([5.85, 0.0005])
    // 16'-10" is 202 inches, 5.1308 m, to half an inch, 0.0127 m.
    expect(read('16\'-10"', 'length')).toEqual([5.1308, 0.0127])
    expect(read('Cover', 'length')).toBeNull()
    expect(read('1:50', 'length')).toBeNull()
  })

  it('reads a size written with a times sign, its first number taking the second\'s unit', () => {
    const size = readFigure('Deck 7.2 × 3.0 m', 'size')!
    expect([size.value, size.by!.value, size.half]).toEqual([7.2, 3, 0.05])
    expect(readFigure('1.00 x 1.20 m', 'size')!.by!.value).toBe(1.2)
    expect(readFigure('Footprint 8.70 m × 8.30 m', 'size')!.value).toBe(8.7)
    expect(readFigure('7.2 m', 'size')).toBeNull()
    expect(rewritten('Deck 7.2 × 3.0 m', size, 9.8, 3)).toBe('Deck 9.8 × 3.0 m')
  })

  it('reads an angle in degrees, written with the sign or the word', () => {
    expect(read('45°', 'angle')).toEqual([45, 0.5])
    expect(read('Roof pitch 47.5º', 'angle')).toEqual([47.5, 0.05])
    expect(read('50 degrees', 'angle')).toEqual([50, 0.5])
    expect(read('50 grados', 'angle')).toEqual([50, 0.5])
    expect(read('50 m', 'angle')).toBeNull()
    expect(figureAgrees(readFigure('50°', 'angle')!, 50)).toBe(true)
    expect(figureAgrees(readFigure('45°', 'angle')!, 50)).toBe(false)
    expect(rewritten('Roof pitch 45°', readFigure('Roof pitch 45°', 'angle')!, 50)).toBe('Roof pitch 50°')
    expect(readFigures('Ridge 4.88 m, eaves 2.50 m, pitched at 50°', 'length').map((f) => f.value)).toEqual([4.88, 2.5])
  })
})
