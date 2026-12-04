/**
 * CMD-129: the brief's target mix, `mix`: how many homes, or what share of them, of a layout
 * (bedrooms) and a kind (flat, townhouse, house), each wish met or missed against the homes
 * `grid_schedule of=homes` counts.
 *
 *   "mix": [
 *     { "bedrooms": 2, "share": 30, "level": "should", "source": "given", "quote": "about a third two-beds" },
 *     { "kind": "townhouse", "bedrooms": 3, "homes": 12, "level": "must", "source": "assumed" }
 *   ]
 *
 * A share is met when the homes drawn are the asked share of all the homes, rounded either way: 30%
 * of 37 homes is met by 11 or 12. A count is met exactly. Pure: nothing here reads a file.
 */
import { say } from '@ongrid/floorplan/messages'
import { countHomes, HOME_KINDS, type HomeCount, type HomeKind } from '../quantities/homeCount'
import type { Survey } from '../quantities/survey'

/** The most bedrooms a mix wish may name. */
export const MIX_BEDROOMS_MAX = 20
/** The most homes a mix wish may ask for. */
export const MIX_HOMES_MAX = 100_000

export interface MixWish {
  readonly kind: HomeKind | null
  readonly bedrooms: number | null
  /** How many homes, exactly; null when the wish asks a share. */
  readonly homes: number | null
  /** The share of all homes, in percent; null when the wish asks a count. */
  readonly share: number | null
}

/** Why a mix wish cannot be read: every fault of it, each a sentence for the agent. */
export class MixRefused extends Error {}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
// CMD-143: document and drawn_otherwise too, as every wish takes them since CMD-122.
const KEYS = ['kind', 'bedrooms', 'homes', 'share', 'level', 'source', 'quote', 'document', 'drawn_otherwise']

/** A mix wish's own fields read, every fault at once; its level, source, quote, document and drawn_otherwise are the brief's to read. */
export function mixFields(raw: unknown, where: string): { readonly wish: MixWish; readonly faults: readonly string[] } {
  if (!isObject(raw)) throw new MixRefused(`${where} must be an object with bedrooms or kind, and homes or share`)
  const faults: string[] = []
  const unknown = Object.keys(raw).filter((key) => !KEYS.includes(key))
  if (unknown.length > 0) faults.push(`${where} holds a field Grid does not know: a mix wish takes only kind, bedrooms, homes, share, level, source, quote, document and drawn_otherwise`)
  const given = (key: string): boolean => raw[key] !== undefined && raw[key] !== null
  let kind: HomeKind | null = null
  if (given('kind')) {
    if (HOME_KINDS.includes(raw['kind'] as HomeKind)) kind = raw['kind'] as HomeKind
    else faults.push(`${where}.kind must be ${HOME_KINDS.join(', ').replace(/, (?=[^,]*$)/, ' or ')}`)
  }
  const whole = (key: string, max: number): number | null => {
    if (!given(key)) return null
    const v = raw[key]
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max) return v
    faults.push(`${where}.${key} must be a whole number from 0 to ${max.toLocaleString('en-US')}`)
    return null
  }
  const bedrooms = whole('bedrooms', MIX_BEDROOMS_MAX)
  const homes = whole('homes', MIX_HOMES_MAX)
  let share: number | null = null
  if (given('share')) {
    const v = raw['share']
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 100) share = v
    else faults.push(`${where}.share must be a percentage of all the homes, above 0 and at most 100`)
  }
  if (!given('kind') && !given('bedrooms')) faults.push(`${where} needs bedrooms, kind or both: the homes it is for`)
  if (given('homes') === given('share')) faults.push(`${where} needs one of homes (how many) or share (a percentage of all the homes)`)
  return { wish: { kind, bedrooms, homes, share }, faults }
}

/** A mix wish as the brief file holds it, without what `said` reads (level, source, quote, document, drawn_otherwise). */
export function mixJson(wish: MixWish): Record<string, unknown> {
  return {
    ...(wish.kind === null ? {} : { kind: wish.kind }),
    ...(wish.bedrooms === null ? {} : { bedrooms: wish.bedrooms }),
    ...(wish.homes === null ? {} : { homes: wish.homes }),
    ...(wish.share === null ? {} : { share: wish.share }),
  }
}

/** One mix wish against the plan: met, missed or open, its sentence and figures. */
export interface MixMeasure {
  readonly state: 'met' | 'missed' | 'open'
  readonly body: string
  readonly asked: string
  readonly drawn: string | null
}

/** The homes a mix wish is for, in words: "2 bed townhouse", "studio homes". */
function mixWhat(wish: MixWish): string {
  const layout = wish.bedrooms === null ? null : wish.bedrooms === 0 ? say('en', 'tool.schedule.homes.studio') : say('en', 'tool.schedule.homes.layout', { bedrooms: wish.bedrooms })
  const kind = wish.kind === null ? say('en', 'brief.mix.any') : say('en', `tool.schedule.homes.kind.${wish.kind}`)
  return layout === null ? kind : `${layout} ${kind}`
}

/** Each mix wish against the homes counted; `empty` when nothing is drawn yet. */
export function mixMeasures(survey: Survey, wishes: readonly (MixWish & { readonly source: 'given' | 'assumed' })[], empty: boolean): MixMeasure[] {
  if (wishes.length === 0) return []
  let count: HomeCount | null = null
  return wishes.map((wish) => {
    const word = wish.source === 'assumed' ? 'assumed' : 'asked'
    const asked = wish.homes !== null ? say('en', 'brief.mix.askedHomes', { word, homes: wish.homes }) : say('en', 'brief.mix.askedShare', { word, share: wish.share! })
    const askedFigure = wish.homes !== null ? String(wish.homes) : `${wish.share}%`
    const what = mixWhat(wish)
    if (empty) return { state: 'open', body: say('en', 'brief.mix.open', { what, asked }), asked: askedFigure, drawn: null }
    count ??= countHomes(survey)
    const total = count.total.homes
    const drawn = count.homes.filter((h) => (wish.kind === null || h.kind === wish.kind) && (wish.bedrooms === null || h.bedrooms === wish.bedrooms)).length
    // A share is met by the asked share of all homes rounded either way: within one home of it.
    const holds = wish.homes !== null ? drawn === wish.homes : Math.abs(drawn * 100 - wish.share! * total) < 100
    const share = total === 0 ? '0%' : `${((drawn / total) * 100).toFixed(1)}%`
    return { state: holds ? 'met' : 'missed', body: say('en', 'brief.mix', { what, asked, drawn, total, share }), asked: askedFigure, drawn: String(drawn) }
  })
}
