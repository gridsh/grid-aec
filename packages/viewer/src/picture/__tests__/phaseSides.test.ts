/**
 * SHT-40: an elevation and a section of a plan with phases, drawn before the work (its parts to be
 * demolished dashed) or after it (its new parts toned, heavier), with a key naming the state.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { refurbishment } from '@ongrid/floorplan/test-support/phases'
import { planInState, type SectionLine } from '@ongrid/floorplan/geometry'
import { facadePicture, facadeToSvg } from '../facade'
import { sectionPicture } from '../section'
import { pictureToSvg } from '../planSvg'
import { PHASE_COLOURS } from '../phaseColour'
import { TECHNICAL_LOOK, WORKING_LOOK } from '../look'

const tags = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1]
const ids = (svg: string, part: string): string[] => tags(svg, part).map((t) => attr(t, 'data-id')!)

/** The face path of a wall on a facade: the first path in its group. */
const facePath = (svg: string, wall: string): string => new RegExp(`<g data-part="facade-face"[^>]*data-wall="${wall}"[^>]*>(<path [^>]*>)`).exec(svg)![1]!

describe('an elevation of a plan with phases', () => {
  it('draws the building before the work, its window to be demolished dashed, with the key', () => {
    for (const [name, look] of [['working', WORKING_LOOK], ['technical', TECHNICAL_LOOK]] as const) {
      const svg = facadeToSvg(refurbishment(), { side: 'south', look: name, state: 'before' })
      expect(ids(svg, 'facade-window')).toContain('win-south-old')
      expect(ids(svg, 'facade-window')).not.toContain('win-living')
      const old = tags(svg, 'facade-window').find((t) => attr(t, 'data-id') === 'win-south-old')!
      expect(attr(old, 'data-phase')).toBe('demolished')
      const parts = new RegExp(`data-id="win-south-old"[^>]*>(.*?)</g>`).exec(svg)![1]!
      expect(parts).toContain(`stroke="${look.phases.demolished}"`)
      expect(parts).toMatch(/stroke-dasharray="[\d.]+ [\d.]+"/)
      expect(svg).toContain('Existing, before the work')
      expect(svg).toContain('To be demolished')
      expect(svg).not.toContain('New work')
    }
  })

  it('draws the building after the work, its new window toned, with the key', () => {
    const svg = facadeToSvg(refurbishment(), { side: 'south', look: 'technical' })
    expect(ids(svg, 'facade-window')).toContain('win-living')
    expect(ids(svg, 'facade-window')).not.toContain('win-south-old')
    const frames = new RegExp(`data-id="win-living"[^>]*>(.*?)</g>`).exec(svg)![1]!
    expect(tags(frames, 'facade-window-frame').every((t) => attr(t, 'fill') === '#d4d4d4')).toBe(true)
    expect(svg).toContain('Proposed, after the work')
    expect(svg).toContain('New work')
    expect(svg).toContain('Existing')
    expect(svg).not.toContain('To be demolished')
  })

  it('tones a new wall and draws its edges heavier, and dashes a wall to be demolished', () => {
    // A fresh plan for each drawing: the pictures are kept with the plan they were drawn from.
    const southWall = (phase: 'new' | 'demolished') => {
      const plan = refurbishment()
      plan.walls.find((w) => w.id === 'ws')!.phase = phase
      return plan
    }
    const existing = facePath(facadeToSvg(refurbishment(), { side: 'south', look: 'working' }), 'ws')
    const toned = facePath(facadeToSvg(southWall('new'), { side: 'south', look: 'working' }), 'ws')
    expect(attr(toned, 'fill')).toBe(PHASE_COLOURS.new)
    expect(Number(attr(toned, 'stroke-width'))).toBeGreaterThan(Number(attr(existing, 'stroke-width') ?? 0))
    const before = facadeToSvg(southWall('demolished'), { side: 'south', look: 'technical', state: 'before' })
    expect(attr(facePath(before, 'ws'), 'stroke-dasharray')).toMatch(/^[\d.]+ [\d.]+$/)
    expect(attr(facePath(before, 'ws'), 'fill')).toBe(TECHNICAL_LOOK.colors.paper)
  })

  it('draws a plan with no phases as it always was, with no key', () => {
    const plain = planInState(refurbishment(), 'after')
    for (const wall of plain.walls) delete (wall as { phase?: unknown }).phase
    for (const opening of plain.openings) delete (opening as { phase?: unknown }).phase
    for (const room of plain.rooms) delete (room as { phase?: unknown }).phase
    const picture = facadePicture(plain, { side: 'south', look: 'technical' })
    expect(picture.key).toBeNull()
    expect(pictureToSvg(picture)).not.toContain('data-phase')
    expect(facadePicture(plain, { side: 'south', look: 'technical', state: 'before' }).nodes).toEqual(picture.nodes)
  })
})

describe('a section of a plan with phases', () => {
  beforeAll(async () => {
    await loadLanguage('es')
  })
  // Across the flat from the west: the kitchen wall to be demolished, then the new study wall.
  const line: SectionLine = { from: { x: -1, y: 3.6 }, to: { x: 11, y: 0.9 }, toward: 'left' }

  it('cuts the wall to be demolished dashed before the work, and not the new one', () => {
    const picture = sectionPicture(refurbishment(), line, { look: 'technical', state: 'before' })
    const svg = pictureToSvg(picture)
    const marked = tags(svg, 'section-phase')
    const old = marked.filter((t) => attr(t, 'data-id') === 'wk')
    expect(old.length).toBeGreaterThan(0)
    for (const t of old) {
      expect(attr(t, 'stroke-dasharray')).toMatch(/^[\d.]+ [\d.]+$/)
      expect(attr(t, 'fill')).toBe(TECHNICAL_LOOK.colors.paper)
    }
    expect(marked.some((t) => attr(t, 'data-id') === 'wst')).toBe(false)
    expect(svg).toContain('Existing, before the work')
    expect(svg).toContain('To be demolished')
  })

  it('cuts the new wall in the new fill after the work, with the key, and keeps the section\'s own band', () => {
    const picture = sectionPicture(refurbishment(), line, { look: 'technical' })
    const svg = pictureToSvg(picture)
    const marked = tags(svg, 'section-phase')
    expect(marked.filter((t) => attr(t, 'data-id') === 'wst').every((t) => attr(t, 'fill') === TECHNICAL_LOOK.phases.new)).toBe(true)
    expect(marked.some((t) => attr(t, 'data-id') === 'wst')).toBe(true)
    expect(marked.some((t) => attr(t, 'data-id') === 'wk')).toBe(false)
    expect(svg).toContain('Proposed, after the work')
    expect(svg).toContain('New work')
    expect(svg).toContain('Section A')
  })

  it('writes the key in the drawing\'s language', async () => {
    const svg = pictureToSvg(sectionPicture(refurbishment(), line, { look: 'working', state: 'before', language: 'es' }))
    expect(svg).toContain('Existente, antes de la obra')
    expect(svg).toContain('A demoler')
  })
})
