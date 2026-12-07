/**
 * The review page of a design-evals round: one card per run in a grid, as every review here is
 * laid out. Each card shows Grid's pictures, Grid's figures and the agent's report; the reviewer
 * marks it Accept or Reject, scores the six criteria of `scoreboard/design/RUBRIC.md` from 1 to 5
 * and writes the first thing they would fix. "Copy my scores" gives the scores as
 * `scoreboard/design/scores.template.json` holds them, for `parseReviewScores`.
 *
 * The page is one file written into the round's folder, with the round's data inside it and the
 * pictures by their paths from there, so it opens from the disk with no server.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DESIGN_CRITERIA, type DesignBrief, type RoundRecord } from './design'

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url))

/** Where the page's data goes in the template. */
export const DATA_MARK = '__DESIGN_EVALS_DATA__'

export interface ReviewCard {
  readonly brief: string
  readonly run: number
  readonly place: string | null
  readonly words: string
  /** Paths from the round's folder, with a caption each. */
  readonly pictures: ReadonlyArray<{ readonly src: string; readonly caption: string }>
  readonly figures: ReadonlyArray<string>
  readonly missed: ReadonlyArray<string>
  readonly answer: string | null
}

export interface ReviewData {
  readonly round: string
  readonly criteria: ReadonlyArray<{ readonly id: string; readonly title: string }>
  readonly cards: readonly ReviewCard[]
}

/** A picture's caption from its file name: `plan-ground.png` is "Plan, ground". */
export function pictureCaption(file: string): string {
  const name = file.replace(/\.png$/, '')
  if (name === '3d') return '3D'
  const [kind, ...rest] = name.split('-')
  const what = kind === 'plan' ? 'Plan' : kind === 'facade' ? 'Facade' : kind ?? name
  return rest.length === 0 ? what : `${what}, ${rest.join(' ')}`
}

/** The page's data from a round's record and its set. */
export function reviewData(round: RoundRecord, briefs: readonly DesignBrief[]): ReviewData {
  const byId = new Map(briefs.map((b) => [b.id, b]))
  const cards = round.runs.map((r): ReviewCard => {
    const brief = byId.get(r.brief)
    const s = r.score
    const figures = s.read
      ? [
          `Brief: ${s.brief.met} met, ${s.brief.missed} missed (${s.brief.mustMissed} must, ${s.brief.shouldMissed} should, ${s.brief.avoidMissed} avoid), ${s.brief.open} open`,
          `Problems to act on: ${s.issues.problems}${s.issues.codes.length === 0 ? '' : ` (${s.issues.codes.join(', ')})`}`,
          `Rooms: ${s.rooms.drawn} drawn, ${s.rooms.notMeasured.length} not measured${s.rooms.notMeasured.length === 0 ? '' : ` (${s.rooms.notMeasured.join(', ')})`}`,
          `Areas: net ${s.area.net ?? 'unknown'} m²${s.area.askedRooms === null ? '' : ` (rooms with an area asked: ${s.area.askedRooms} m²)`}, gross internal ${s.area.grossInternal ?? 'unknown'} m², gross external ${s.area.grossExternal ?? 'unknown'} m²`,
          ...(s.area.footprint === null ? [] : [`Footprint (${s.area.footprint.measure} the walls): ${s.area.footprint.drawn ?? 'unknown'} m² drawn, ${s.area.footprint.asked} m² asked`]),
          ...(s.report === null ? [] : [`Report: label ${s.report.labelFirst ? 'first' : 'not first'}${s.report.forbidden.length === 0 ? '' : `; says ${s.report.forbidden.join(', ')}`}`]),
        ]
      : [`No plan: ${s.refused}`]
    return {
      brief: r.brief,
      run: r.run,
      place: brief?.meta.place ?? null,
      words: brief?.words ?? '',
      pictures: r.pictures.map((file) => ({ src: `${r.brief}/run-${r.run}/pictures/${file}`, caption: pictureCaption(file) })),
      figures,
      missed: s.brief.lines.filter((l) => l.state === 'missed').map((l) => l.text),
      answer: r.agent.answer,
    }
  })
  return { round: round.round, criteria: DESIGN_CRITERIA.map((c) => ({ id: c.id, title: c.title })), cards }
}

/** The data as text that is safe inside a script element. */
const scriptJson = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c')

/** The review page: the template with the data in it. */
export function reviewPage(data: ReviewData, template: string = readFileSync(here('../design/review.html'), 'utf8')): string {
  if (!template.includes(DATA_MARK)) throw new Error(`The review template has no ${DATA_MARK}`)
  return template.replace(DATA_MARK, () => scriptJson(data))
}
