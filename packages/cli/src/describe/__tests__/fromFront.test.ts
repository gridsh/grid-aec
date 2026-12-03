/**
 * MSG-49: the home said from its front door, `grid describe --length front` and
 * `grid_describe length=front`.
 *
 * The L-shaped house (`fixtures/rooms/l-house.plan.json`), on the drawing (+y up): Living (x 0–6,
 * y 0–5) and Kitchen (x 6–12, y 0–5) along the bottom, Bedroom (x 0–6, y 5–10) above Living.
 * The door `front` is in the bottom wall, into Kitchen. Standing at it facing in (up the drawing),
 * the bottom is the front, the top the back, the drawing's left your left: Kitchen is at the
 * front on the right, Living at the front on the left, Bedroom at the back on the left. Worked
 * out from the plan by hand, not from Grid's answer.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../../quantities/survey'
import { planWalk } from '../walk'
import { frontFrame, frontText } from '../fromFront'
import { runGrid } from '../../command/main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const FIXTURES = resolve(__dirname, '../../../../floorplan/fixtures/rooms')
const L_HOUSE = JSON.parse(readFileSync(resolve(FIXTURES, 'l-house.plan.json'), 'utf8')) as Record<string, unknown>
const TWO_STOREY = JSON.parse(readFileSync(resolve(FIXTURES, 'two-storey.plan.json'), 'utf8')) as Record<string, unknown>
const ENGLISH = { language: 'en', options: {} }

function said(plan: Record<string, unknown>, language = 'en'): string {
  const survey = surveyPlan(parseFloorPlan(plan))
  return frontText(survey, planWalk(survey), { language, options: {} })
}

/** Every compass word Grid says, as a whole word, and a coordinate pair. */
const COMPASS = /\b(north|south|east|west|N|S|E|W|NE|NW|SE|SW|up the drawing)\b/i
const COORDINATE = /\d+(\.\d+)?, ?-?\d+(\.\d+)?\b(?! m)/

describe('the home from its front door', () => {
  it('places each room at the front or back, on the left or right, as you face in at the front door', () => {
    const text = said({ ...L_HOUSE, front: { opening: 'front' } })
    expect(text).toContain('Your home from its front door, the door into Kitchen.')
    expect(text).toContain('1. Kitchen, at the front, on the right. It is 5.78 m wide and 4.7 m deep, 27.1 m². You come in here through the front door.')
    expect(text).toContain('2. Living, at the front, on the left.')
    expect(text).toContain('You reach it from Kitchen through an opening 2 m wide.')
    expect(text).toContain('3. Bedroom, at the back, on the left.')
  })

  it('says what is in each wall of a room by its side, the front door by name', () => {
    const text = said({ ...L_HOUSE, front: { opening: 'front' } })
    const kitchen = text.slice(text.indexOf('1. Kitchen'), text.indexOf('2. Living'))
    expect(kitchen).toContain('In its front wall: the front door.')
    expect(kitchen).toContain('In its left wall: an opening 2 m wide to Living.')
    expect(kitchen).toContain('In its right wall: a window 2 m wide.')
    const bedroom = text.slice(text.indexOf('3. Bedroom'))
    expect(bedroom).toContain('In its front wall: a door 0.9 m wide to Living.')
    expect(bedroom).toContain('In its back wall: a window 1.5 m wide.')
  })

  it('says no compass point and no coordinate', () => {
    const text = said({ ...L_HOUSE, front: { opening: 'front' }, north: 30 })
    expect(text).not.toMatch(COMPASS)
    expect(text).not.toMatch(COORDINATE)
  })

  it('reads left and right the right way round when the plan says its y runs down the page', () => {
    // The same coordinates with y down are the building's mirror image: facing in, Kitchen is on the left.
    const text = said({ ...L_HOUSE, front: { opening: 'front' }, yAxis: 'down' })
    expect(text).toContain('1. Kitchen, at the front, on the left.')
    expect(text).toContain('In its right wall: an opening 2 m wide to Living.')
    expect(text).toContain('3. Bedroom, at the back, on the right.')
  })

  it('takes a front wall in place of a front door', () => {
    const survey = surveyPlan(parseFloorPlan({ ...L_HOUSE, front: { wall: 'ext-s' } }))
    const frame = frontFrame(survey, planWalk(survey))!
    expect(frame.by).toBe('wall')
    expect(frame.inward.x).toBeCloseTo(0)
    expect(frame.inward.y).toBeCloseTo(1)
    const text = frontText(survey, planWalk(survey), ENGLISH)
    expect(text).toContain('Your home from its front, the side the plan names as its front.')
    expect(text).toContain('Stand at the front and face in')
    expect(text).toContain('1. Kitchen, at the front, on the right.')
    expect(text).toContain('You come in here from outside through a door 1 m wide.')
  })

  it('takes the way in as the front door when the plan names none, and says so', () => {
    const text = said(L_HOUSE)
    expect(text).toContain('The plan names no front door, so the door into Kitchen, where you come in from outside, is taken as the front door.')
    expect(text).toContain('1. Kitchen, at the front, on the right.')
    expect(text).toContain('In its front wall: the front door.')
  })

  it('says it cannot be said from a front door when nothing leads in from outside', () => {
    const plan = { ...L_HOUSE, openings: (L_HOUSE['openings'] as Array<{ id: string }>).filter((o) => o.id !== 'front') }
    expect(said(plan)).toBe('The plan names no front and has no door in from outside, so the home cannot be said from its front door. Say which door is the front door, or which side of the home is its front.\n')
  })

  it('keeps the front door\'s front, back, left and right on every floor', () => {
    const text = said({ ...TWO_STOREY, front: { opening: 'door' } })
    expect(text).toContain('On every floor, front, back, left and right are the same as at the front door.')
    expect(text).toContain('Living, running from the front to the back, on the left.')
    expect(text).toContain('Bedroom, running from the front to the back, on the left.')
    expect(text).toContain('Bath, running from the front to the back, on the right.')
  })

  it('is said in Spanish too', async () => {
    await loadLanguage('es')
    const text = said({ ...L_HOUSE, front: { opening: 'front' } }, 'es')
    expect(text).toContain('Su vivienda desde la puerta de entrada')
    expect(text).toContain('en la parte delantera, a la derecha')
  })
})

describe('grid describe --length front and grid_describe length=front', () => {
  let b: Bench
  afterEach(() => b?.close())

  it('the command says the home from its front door after the label', async () => {
    b = bench({ 'house.json': { ...L_HOUSE, front: { opening: 'front' } } })
    let out = ''
    const code = await runGrid(['describe', 'house.json', '--length', 'front'], { stdout: (d) => { out += String(d) }, stderr: () => {}, stdoutIsTerminal: false, cwd: b.folder })
    expect(code).toBe(0)
    expect(out.split('\n')[0]).toBe('General guidance, not your local rules')
    expect(out).toContain('1. Kitchen, at the front, on the right.')
  })

  it('the tool answers in a person\'s words, whatever for says, with no take-off pointer', async () => {
    b = bench({ 'house.json': { ...L_HOUSE, front: { opening: 'front' } } })
    const reply = await b.call('grid_describe', { plan: 'house.json', length: 'front' })
    expect(reply.isError).toBe(false)
    expect(reply.text).toContain('1. Kitchen, at the front, on the right.')
    expect(reply.text).not.toMatch(COMPASS)
    expect(reply.data!['length']).toBe('front')
    expect(reply.text).not.toContain('grid_takeoff')
  })
})
