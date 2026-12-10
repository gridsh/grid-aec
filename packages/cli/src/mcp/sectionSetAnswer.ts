/**
 * SHT-34: `grid_view kind=section cuts=[…]`'s answer: each section of the set as `sectionAnswer`
 * gives it, under its own letter and title, its picture in order (the first as `image`, the rest
 * as `images`), its words one after another and its data in `sections`. Loaded only when a set is
 * drawn.
 *
 * SHT-71 (C49): the data also gives the cuts as the plan's `sections` keep them (`planSections`),
 * and `planSectionsAnswer` draws the plan's own sections, else those Grid chooses, saying which:
 * the cuts Grid chose are written out whole, to copy into the plan and move.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Language } from '@ongrid/floorplan/messages'
import type { SectionCut } from '../command/sectionSet'
import type { PictureSize } from '../draw/views'
import type { LookName } from '../draw/viewNames'
import { sectionCutOf, sheetSectionLines, statedSectionLines } from '../sheet/sideDrawings'
import { sectionAnswer } from './sectionAnswer'
import type { HeightLimitLine } from '../quantities/heightLimits'
import { ToolRefusal, type Answer } from './toolkit'

type SectionSetAnswer = Answer & { readonly image: NonNullable<Answer['image']>; readonly picture: Awaited<ReturnType<typeof sectionAnswer>>['picture'] }

export async function sectionSetAnswer(plan: FloorPlan, cuts: readonly SectionCut[], asked: LookName, language?: Language, display?: Display, size?: PictureSize, dimensions = true, limits: readonly HeightLimitLine[] = [], lead: readonly string[] = []): Promise<SectionSetAnswer> {
  const answers: Awaited<ReturnType<typeof sectionAnswer>>[] = []
  // One at a time: each picture is drawn and turned into a PNG before the next.
  for (const cut of cuts) answers.push(await sectionAnswer(plan, cut.line, asked, language, display, size, dimensions, limits, undefined, { label: cut.label, ...(cut.title === undefined ? {} : { title: cut.title }) }))
  const [first, ...rest] = answers
  const letters = cuts.map((cut) => cut.label).join(', ')
  const head = cuts.length === 1 ? `One section, ${letters}:` : `${cuts.length} sections, one picture each, in this order: ${letters}.`
  return {
    text: [head, ...lead, ...answers.map((answer) => answer.text)].join('\n\n'),
    data: { ...first!.data, sections: answers.map((answer) => answer.data['section']), planSections: cuts.map(sectionCutOf) },
    image: first!.image,
    ...(rest.length === 0 ? {} : { images: rest.map((answer) => answer.image) }),
    picture: first!.picture,
  }
}

/**
 * SHT-71 (C49): `grid_view kind=section` asked for no cut: the plan's own `sections`, else the
 * cuts Grid chooses (`sheetSectionLines`), the sections the sheets draw. When Grid chose them the
 * answer says so and gives them in the plan's own form, to copy into its `sections` and move.
 */
export async function planSectionsAnswer(plan: FloorPlan, asked: LookName, language?: Language, display?: Display, size?: PictureSize, dimensions = true, limits: readonly HeightLimitLine[] = []): Promise<SectionSetAnswer> {
  const cuts = sheetSectionLines(plan)
  if (cuts.length === 0) throw new ToolRefusal('kind=section needs cut: the plan has no walls to choose a section through. Give the line to cut along, as {"from": [x, y], "to": [x, y]} in metres.')
  const stated = statedSectionLines(plan).length > 0
  const lead = stated
    ? `The plan's own sections, as its "sections" state them.`
    : `Grid chose these cuts, as the plan states no sections: one along each wing, one across the building when every wing runs one way, and one along the stair's flight. To keep them, or to move one, copy them into the plan's "sections": ${JSON.stringify(cuts.map(sectionCutOf))}`
  return sectionSetAnswer(plan, cuts, asked, language, display, size, dimensions, limits, [lead])
}
