/**
 * VEW-118: the roof plan as a picture: each roof on paper, its lines by kind, its rooflights, its
 * falls with their pitch, the scale bar, the north arrow and the key.
 */
import { describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg } from '../index'
import { roofPlanPicture } from '../roofPlan'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[], floor = 'ground'): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.7, floor })

/** An L with a gable roof and a rooflight, and a flat-roofed shed with a parapet on a floor below it beside it. */
function house(): FloorPlan {
  const points = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]
  const walls = points.map((p, i) => wall(`w${i}`, p, points[(i + 1) % points.length]!))
  const shed = [[12, 0], [16, 0], [16, 3], [12, 3]]
  const shedWalls = shed.map((p, i) => wall(`s${i}`, p, shed[(i + 1) % shed.length]!, 'shed'))
  return parseFloorPlan({
    name: 'Roof test',
    north: 15,
    floors: [
      { id: 'shed', name: 'Shed', level: 0, parapet: 0.6 },
      { id: 'ground', name: 'Ground', level: 0, roof: { shape: 'gable', pitch: 40, eaves: 2.7, rooflights: [{ id: 'rl1', at: [7, 1], width: 0.8, length: 1 }] } },
    ],
    walls: [...walls, ...shedWalls],
    rooms: [
      { id: 'r', name: 'Hall', boundary: walls.map((w) => w['id']), use: 'living' },
      { id: 'sr', name: 'Store', boundary: shedWalls.map((w) => w['id']), use: 'utility', floor: 'shed' },
    ],
    openings: [],
  })
}

describe('the roof plan picture (VEW-118)', () => {
  it('draws each roof with its lines by kind, its rooflight, its falls, a scale bar, the north arrow and a key', () => {
    const picture = roofPlanPicture(house())
    const svg = pictureToSvg(picture)
    expect(svg.match(/data-part="roof" /g)).toHaveLength(2)
    for (const kind of ['ridge', 'valley', 'eaves', 'verge', 'parapet']) expect(svg, kind).toContain(`data-kind="${kind}"`)
    expect(svg).toContain('data-part="rooflight" data-id="rl1"')
    expect(svg).toContain('data-part="roof-parapet"')
    expect(svg.match(/data-part="roof-fall"/g)!.length).toBeGreaterThanOrEqual(4)
    expect(svg).toContain('>40°')
    expect(svg).toContain('data-part="scale-bar"')
    expect(svg).toContain('data-part="north-arrow"')
    for (const words of ['Ridge', 'Valley', 'Eaves', 'Verge', 'Parapet', 'Rooflight', 'Fall, down the arrow, at its pitch']) expect(svg, words).toContain(`>${words}<`)
    expect(svg).toContain('Roof plan, Roof test')
    expect(picture.title).toBe('Roof plan, 2 roofs')
    // The lower roof first, so the higher one stands over it.
    expect(svg.indexOf('data-floor="shed"')).toBeLessThan(svg.indexOf('data-floor="ground"'))
  })

  it('writes its words in the language asked', async () => {
    await loadLanguage('es')
    const svg = pictureToSvg(roofPlanPicture(house(), { language: 'es' }))
    expect(svg).toContain('>Cumbrera<')
    expect(svg).toContain('>Limahoya<')
    expect(svg).toContain('Plano de cubierta')
  })
})
