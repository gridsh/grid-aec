/**
 * SHT-34: `grid_view kind=section cuts=[…]`'s answer: each section of the set as `sectionAnswer`
 * gives it, under its own letter and title, its picture in order (the first as `image`, the rest
 * as `images`), its words one after another and its data in `sections`. Loaded only when a set is
 * drawn.
 */
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import type { Display } from '@ongrid/floorplan/types/units'
import type { Language } from '@ongrid/floorplan/messages'
import type { SectionCut } from '../command/sectionSet'
import type { PictureSize } from '../draw/views'
import type { LookName } from '../draw/viewNames'
import { sectionAnswer } from './sectionAnswer'
import type { HeightLimitLine } from '../quantities/heightLimits'
import type { Answer } from './toolkit'

type SectionSetAnswer = Answer & { readonly image: NonNullable<Answer['image']>; readonly picture: Awaited<ReturnType<typeof sectionAnswer>>['picture'] }

export async function sectionSetAnswer(plan: FloorPlan, cuts: readonly SectionCut[], asked: LookName, language?: Language, display?: Display, size?: PictureSize, dimensions = true, limits: readonly HeightLimitLine[] = []): Promise<SectionSetAnswer> {
  const answers: Awaited<ReturnType<typeof sectionAnswer>>[] = []
  // One at a time: each picture is drawn and turned into a PNG before the next.
  for (const cut of cuts) answers.push(await sectionAnswer(plan, cut.line, asked, language, display, size, dimensions, limits, undefined, { label: cut.label, ...(cut.title === undefined ? {} : { title: cut.title }) }))
  const [first, ...rest] = answers
  const letters = cuts.map((cut) => cut.label).join(', ')
  const head = cuts.length === 1 ? `One section, ${letters}:` : `${cuts.length} sections, one picture each, in this order: ${letters}.`
  return {
    text: [head, ...answers.map((answer) => answer.text)].join('\n\n'),
    data: { ...first!.data, sections: answers.map((answer) => answer.data['section']) },
    image: first!.image,
    ...(rest.length === 0 ? {} : { images: rest.map((answer) => answer.image) }),
    picture: first!.picture,
  }
}
