/**
 * CMD-129: the brief's target mix of homes, read, refused, written back and measured against the
 * homes grid_schedule of=homes counts; and the homes figure read from the same count.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { BriefRefused, briefJson, changeBrief, parseBrief, parseBriefLines } from '../brief'
import { briefLines } from '../lines'

/** Two townhouses whose bedrooms upstairs are in no flat, and a villa in no flat. */
const HOMES = [
  'plan "Two townhouses and a villa"',
  'walls outside 0.3 inside 0.1 height 2.7',
  'building row "Row"',
  'floor ground "Ground" level 0',
  'room a-living "A Living" living 5 x 6 at 0,0',
  'room b-living "B Living" living 5 x 6 east of a-living',
  'door a-door in a-living south, 1 from west, 0.9 wide',
  'door b-door in b-living south, 1 from west, 0.9 wide',
  'floor first "First" level 1',
  'room a-bed1 "A Bedroom 1" bedroom 5 x 3 at 0,0',
  'room a-bed2 "A Bedroom 2" bedroom 5 x 3 north of a-bed1',
  'room b-bed1 "B Bedroom 1" bedroom 5 x 3 east of a-bed1',
  'room b-bed2 "B Bedroom 2" bedroom 5 x 3 north of b-bed1',
  'door a-bd between a-bed1 and a-bed2, 1 from west, 0.8 wide',
  'door b-bd between b-bed1 and b-bed2, 1 from west, 0.8 wide',
  'building villa "Villa"',
  'floor v-ground "Villa ground"',
  'room v-living "Living" living 6 x 5 at 40,0',
  'room v-kitchen "Kitchen" kitchen 3 x 5 east of v-living',
  'room v-bed "Bedroom" bedroom 4 x 4 north of v-living',
  'door v-door in v-living south, 1 from west, 0.9 wide',
  'door v-k between v-living and v-kitchen, 1 from south, 0.8 wide',
  'door v-b between v-living and v-bed, 1 from west, 0.8 wide',
  'flat A "Townhouse A" rooms a-living',
  'flat B "Townhouse B" rooms b-living',
].join('\n')

function plan(): FloorPlan {
  const result = compileRoomsText(HOMES)
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  return parseFloorPlan(result.plan)
}

const said = { level: 'should', source: 'given', quote: 'mostly two-bed townhouses' } as const

describe('CMD-129 the target mix in the brief', () => {
  it('reads a mix wish and writes it back as the file holds it', () => {
    const brief = parseBrief({ version: '1', mix: [{ kind: 'townhouse', bedrooms: 2, homes: 2, ...said }, { bedrooms: 1, share: 30, level: 'must', source: 'assumed' }] })
    expect(brief.mix).toHaveLength(2)
    expect(briefJson(brief)['mix']).toEqual([
      { kind: 'townhouse', bedrooms: 2, homes: 2, ...said },
      { bedrooms: 1, share: 30, level: 'must', source: 'assumed' },
    ])
  })

  it('refuses a mix wish with every fault, and keeps the other lines', () => {
    expect(() => parseBrief({ version: '1', mix: [{ kind: 'villa', homes: 2, share: 10, ...said }] })).toThrow(BriefRefused)
    let message = ''
    try {
      parseBrief({ version: '1', mix: [{ kind: 'villa', homes: 2, share: 10, ...said }] })
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toContain('mix[0].kind must be flat, townhouse or house')
    expect(message).toContain('mix[0] needs one of homes (how many) or share')
    const parts = parseBriefLines({ version: '1', mix: [{ share: 10, ...said }, { bedrooms: 2, homes: 1, ...said }] })
    expect(parts.brief.mix).toHaveLength(1)
    expect(parts.refused.map((r) => r.where)).toEqual(['mix[0]'])
  })

  it('removes a mix wish by its place', () => {
    const kept = parseBrief({ version: '1', mix: [{ bedrooms: 2, homes: 2, ...said }, { bedrooms: 1, homes: 1, ...said }] })
    const changed = changeBrief(kept, { remove: ['mix[0]'] })
    expect(changed.brief.mix).toEqual([expect.objectContaining({ bedrooms: 1, homes: 1 })])
  })

  it('says each mix wish met or missed against the homes counted, villas and townhouse floors in no flat counted', () => {
    const brief = parseBrief({
      version: '1',
      mix: [
        { kind: 'townhouse', bedrooms: 2, homes: 2, ...said },
        { bedrooms: 1, share: 30, ...said },
        { kind: 'flat', homes: 1, ...said },
      ],
      figures: { homes: { value: 3, level: 'must', source: 'given', quote: 'three homes' } },
    })
    const lines = briefLines(plan(), brief)
    const mix = lines.filter((l) => l.wish === 'mix')
    expect(mix.map((l) => [l.where, l.state, l.drawn])).toEqual([
      ['mix[0]', 'met', '2'],
      ['mix[1]', 'met', '1'],
      ['mix[2]', 'missed', '0'],
    ])
    expect(mix[0]!.text).toContain('mix, 2 bed townhouse: asked 2, drawn 2 of 3 homes (66.7%)')
    const homes = lines.find((l) => l.wish === 'homes')!
    expect([homes.state, homes.drawn]).toEqual(['met', '3'])
  })

  it('takes a document and why the drawing differs, as every other wish does (CMD-143)', () => {
    const fromDocument = { level: 'should', source: 'given', document: 'Brochure', drawn_otherwise: 'the villa was added later' } as const
    const brief = parseBrief({ version: '1', mix: [{ kind: 'townhouse', homes: 2, ...fromDocument }] })
    expect(brief.mix![0]).toMatchObject({ document: 'Brochure', drawnOtherwise: 'the villa was added later' })
    expect(briefJson(brief)['mix']).toEqual([{ kind: 'townhouse', homes: 2, ...fromDocument }])
    const line = briefLines(plan(), brief).find((l) => l.wish === 'mix')!
    expect([line.document, line.drawnOtherwise]).toEqual(['Brochure', 'the villa was added later'])
    expect(line.text).toContain('from "Brochure"')
    expect(line.text).toContain('Drawn otherwise: the villa was added later.')
    expect(() => parseBrief({ version: '1', mix: [{ kind: 'townhouse', homes: 2, level: 'must', source: 'assumed', document: 'Brochure' }] })).toThrow(/mix\[0\]\.document is for a given wish/)
  })

  it('leaves a mix wish open on a plan with nothing drawn', () => {
    const brief = parseBrief({ version: '1', mix: [{ bedrooms: 2, homes: 2, ...said }] })
    const lines = briefLines(null, brief).filter((l) => l.wish === 'mix')
    expect(lines.map((l) => l.state)).toEqual(['open'])
  })
})
