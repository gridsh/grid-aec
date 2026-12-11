/**
 * `grid describe <plan>`: a short account of the plan in a person's terms, so an agent can
 * check its own work without reading the file. See `describe/card.ts` for what each length
 * holds and how the person's form differs from the agent's.
 *
 * `--as rooms` (WRT-2) reads the plan back as rooms text instead: the way an agent writes a
 * plan, to change and write again with `grid write`, losing nothing.
 *
 * `--length walk` (VEW-9) is the long form: the plan walked room by room, standing in each
 * doorway (`describe/walk.ts`), one floor with `--floor`, and with `--pictures <folder>` a
 * picture at eye height from each doorway, written there.
 *
 * `--lang` (MSG-11) writes the person's form in a language, with its decimal mark unless the
 * plan's display states one. Names from the plan stay as written. The agent's form is a format
 * of codes and ids that stays as it is; only its label is in the language.
 */
import { isOwnItemKind, itemKinds, itemKindWord, type ItemGroup } from '@ongrid/floorplan/geometry'
import { DEFAULT_LANGUAGE, joined, said, say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import { planRevision, readRoomsText, withPlainIds } from '@ongrid/floorplan/rooms'
import { fitOutOwn } from '../edit/baseWork'
import { describeText, type DescribeAudience, type DescribeLength, type Words } from '../describe/card'
import { planFacts } from '../describe/facts'
import { personFacing } from '../describe/facing'
import { factsOnFloors } from '../describe/onFloors'
import { personSite, placeLines } from '../describe/site'
import { facingDescription } from '../quantities/facing'
import { fixtureCountText, planFixtures, type Fixtures } from '../quantities/fixtures'
import { siteDescription } from '../quantities/site'
import { frontText } from '../describe/fromFront'
import { planWalk, walkText, type PlanWalk, type WalkStop } from '../describe/walk'
import { surveyPlan, type Survey } from '../quantities/survey'
import type { LoadedPlan } from './plan'

export interface DescribeRequest {
  readonly length?: string | undefined
  readonly for?: string | undefined
  readonly as?: string | undefined
  readonly floor?: string | undefined
  readonly pictures?: string | undefined
  /** `--lang`: the language asked for, resolved with the plan's by `languageFor` once it is read. */
  readonly lang?: string | undefined
}

export interface DescribeOptions {
  /** CMD-108: describe only these floors (ids already checked). Every floor when left out. */
  readonly floors?: readonly string[] | undefined
  /** MSG-11: the language to write in, its messages loaded (`languageFor`). English when left out. */
  readonly language?: Language | undefined
}

/**
 * The plan as rooms text, losing nothing: what `grid write` writes back as it is.
 */
export function describeRooms(loaded: LoadedPlan, options: DescribeOptions = {}): string {
  // LVL-8: the openings the file states, not the ones its patterns place; WRT-109: the patterns
  // are written as pattern lines, so their openings written here would be placed twice.
  const plan = loaded.stated ?? loaded.plan
  const language = options.language ?? DEFAULT_LANGUAGE
  // CMD-24: ids with no plain form (written before ids were plain) are read back plain, names as
  // written, and the text stays based on the plan as the file holds it, so it writes back over it.
  // WRT-75: a fit-out is read back from its own parts, on its base.
  const base = loaded.base
  const plain = withPlainIds(base === undefined ? plan : fitOutOwn(plan, base))
  const read = readRoomsText(plain.plan, { ...(plan.name === undefined ? {} : { name: plan.name }), ...(base === undefined ? {} : { base: { file: base.file, plan: base.plan } }) }).text
  if (plain.renamed.length === 0) return read
  const list = joined(plain.renamed.map(([written, id]) => said('rooms.idFolded.id', { written, id })), 'join.comma', 'join.and')
  const based = read.replace(`based on ${planRevision(plain.plan)}`, `based on ${planRevision(base === undefined ? plan : fitOutOwn(plan, base))}`)
  return `# ${say(language, 'describe.rooms.plainIds', { list })}\n${based}`
}

/** The floors the plan has, for the line that says only some are described. */
function planFloorCount(loaded: LoadedPlan): number {
  return planFacts(loaded.plan).floors.length
}

/** The description, in the language of `options` (MSG-11; English when left out), ending in a new line. */
export function describePlan(loaded: LoadedPlan, length: DescribeLength, audience: DescribeAudience, options: DescribeOptions = {}): string {
  const w: Words = { language: options.language ?? DEFAULT_LANGUAGE, options: { decimal: loaded.plan.display?.decimal } }
  if (length === 'walk') {
    const { survey, walk } = walkOf(loaded)
    return describeWalk(survey, walk, audience, new Map(), options)
  }
  // MSG-49: the home from its front door, always in a person's words.
  if (length === 'front') {
    const { survey, walk } = walkOf(loaded)
    return frontText(survey, walk, w)
  }
  // CMD-108: said first when only some floors are described, so no one takes them for the whole plan.
  const only = options.floors === undefined ? '' : `${say(w.language, 'describe.floors.only', { floors: joined(options.floors, 'join.comma', 'join.and'), count: planFloorCount(loaded) })}\n`
  return `${only}${describeBody(loaded, length, audience, w, options.floors)}`
}

/** VEW-9: the plan surveyed and walked, every floor or the one given (an id already checked). */
export function walkOf(loaded: LoadedPlan, floor?: string): { survey: Survey; walk: PlanWalk } {
  const survey = surveyPlan(loaded.plan)
  return { survey, walk: planWalk(survey, floor) }
}

/** VEW-9: the walk in words, naming each stop's picture when it has one; in the language of `options` (MSG-11). */
export function describeWalk(survey: Survey, walk: PlanWalk, audience: DescribeAudience, pictures: ReadonlyMap<WalkStop, string> = new Map(), options: DescribeOptions = {}): string {
  const w: Words = { language: options.language ?? DEFAULT_LANGUAGE, options: { decimal: survey.plan.display?.decimal } }
  return walkText(survey, walk, audience, pictures, w)
}

/**
 * The fixtures counted, in the person's words: `1 toilet, 2 basins`; CNT-20: then the furniture,
 * `Furniture: 1 bed, 2 tables`, when there is any. A kind added through the registry is counted by
 * its own word.
 */
function personFixtures(counts: Fixtures['counts'], w: Words): string {
  const listOf = (group: ItemGroup): string[] =>
    itemKinds(group)
      .filter((kind) => (counts[kind] ?? 0) > 0)
      .map((kind) =>
        isOwnItemKind(kind)
          ? say(w.language, `describe.fixture.${kind}.${counts[kind] === 1 ? 'one' : 'many'}` as MessageKey, { count: counts[kind]! }, w.options)
          : say(w.language, 'describe.fixture.other', { count: counts[kind]!, word: itemKindWord(kind) }, w.options)
      )
  const comma = say(w.language, 'join.comma')
  const fixed = listOf('fixture')
  const furniture = listOf('furniture')
  // CNT-52: then the points, `Points: 4 extinguishers, 1 AED`.
  const points = listOf('point')
  return [
    ...(fixed.length > 0 || (furniture.length === 0 && points.length === 0) ? [say(w.language, 'describe.fixtures', { list: fixed.join(comma) }, w.options)] : []),
    ...(furniture.length === 0 ? [] : [say(w.language, 'describe.furniture', { list: furniture.join(comma) }, w.options)]),
    ...(points.length === 0 ? [] : [say(w.language, 'describe.points', { list: points.join(comma) }, w.options)]),
  ].join(' ')
}

function describeBody(loaded: LoadedPlan, length: DescribeLength, audience: DescribeAudience, w: Words, floors?: readonly string[]): string {
  const facts = planFacts(loaded.plan)
  const described = describeText(floors === undefined ? facts : factsOnFloors(facts, floors), length, audience, w)
  // CNT-3: north, the ways the rooms face and the front, on the longer descriptions of a plan
  // that states any of them.
  // BRF-3: and the plot, its coverage and the edge the building comes nearest. CNT-50: the
  // site's name and address first.
  const facing =
    length === 'line' ? [] : audience === 'person' ? [...placeLines(loaded.plan, audience, w), ...personFacing(loaded.plan, w), ...personSite(loaded.plan, w)] : [...placeLines(loaded.plan, audience, w), ...facingDescription(loaded.plan, audience), ...siteDescription(loaded.plan, audience)]
  // They go before the closing line, which says the description checks nothing.
  const close = described.lastIndexOf('\n', described.length - 2) + 1
  const gap = audience === 'person' ? '\n' : ''
  const text = facing.length === 0 ? described : `${described.slice(0, close)}${facing.join('\n')}\n${gap}${described.slice(close)}`
  // CNT-12: the fixtures, counted, on the longer descriptions of a plan that has some.
  if (length === 'line' || (loaded.plan.items ?? []).length === 0) return text
  const fixtures = planFixtures(loaded.plan, floors)
  if (fixtures.rows.length === 0) return text
  if (audience === 'person') return `${text}${personFixtures(fixtures.counts, w)}\n`
  const named = fixtures.rows.some((row) => row.group === 'point') ? 'Items' : fixtures.rows.some((row) => row.group === 'furniture') ? 'Fixtures and furniture' : 'Fixtures'
  return `${text}${named}: ${fixtureCountText(fixtures.counts)}. grid_schedule lists each with its room and size.\n`
}
