/**
 * CNT-9 and CMD-94: the parts of one floor coloured by a field or a fact, for `grid_view colour=`
 * and `grid draw --colour`, so the two pictures colour alike.
 *
 * Text, yes or no and phases take one colour per value from the group palette, the most carried
 * first. A field whose every value on the floor is a number (an area, a head count, a rating)
 * is coloured on an ordered ramp instead, lightest for the lowest, with the key in value order;
 * past the ramp's steps the values are put in bands of equal width, each keyed by its range.
 * A part with no value keeps its usual look.
 *
 * Pure: the parts asked of in, the paint and its key out.
 */
import { PHASES } from '@ongrid/floorplan/types/floorplan'
import { GROUP_COLOURS } from '@ongrid/viewer/src/picture/look'
import { PHASE_COLOURS } from '@ongrid/viewer/src/picture/phaseColour'
import { fieldName, groupParts, isPhaseField, select, shown, valueWords, type Asked, type Field, type Value } from './query'

/** CMD-94: the ramp a field of numbers is coloured on, light to dark. Its length is the most values that get a colour each. */
export const RAMP_COLOURS: readonly string[] = ['#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#993404', '#662506']

export interface PaintedGroup {
  readonly colour: string
  readonly value: Value
  readonly words: string
  readonly ids: string[]
}

export interface Painted {
  readonly paint: Map<string, string>
  readonly key: { colour: string; words: string }[]
  readonly groups: PaintedGroup[]
  /** CMD-94: true when the values were coloured on the ramp, in value order. */
  readonly ramp: boolean
  readonly lines: string[]
}

const q = (text: string): string => JSON.stringify(text)

/**
 * The parts of `floor` that carry a value for `field`, coloured by it. `chosen` (VEW-99) gives the
 * colour the person chose for a value, by its words; with it, the values take the palette, never the ramp.
 */
export function paintByField(ask: Asked, floor: string, field: Field, chosen?: (words: string) => string | undefined): Painted {
  const carrying = select(ask, { floor, fields: [field] }).filter((p) => {
    if (p.kind === 'floor') return false
    const value = ask.value(p, field)
    return value !== null && !(Array.isArray(value) && value.length === 0)
  })
  const found = groupParts(ask, carrying, field, [])
  const name = fieldName(field)
  if (chosen === undefined && found.length > 0 && found.every((group) => typeof group.value === 'number')) return rampOf(found, name)
  const paint = new Map<string, string>()
  const key: { colour: string; words: string }[] = []
  const groups: PaintedGroup[] = []
  // One colour per value; past the palette, the last colour stands for all the others.
  const own = found.length <= GROUP_COLOURS.length ? found.length : GROUP_COLOURS.length - 1
  let leftOver = 0
  found.forEach((group, i) => {
    const phase = isPhaseField(field) ? PHASES.find((value) => value === group.value) : undefined
    const asked = chosen?.(valueWords(group.value))
    const colour = asked ?? (phase === undefined ? GROUP_COLOURS[Math.min(i, own)]! : PHASE_COLOURS[phase])
    for (const id of group.ids) paint.set(id, colour)
    groups.push({ colour, value: group.value, words: valueWords(group.value), ids: [...group.ids] })
    // VEW-99: a value the person coloured is always in the key, in the words they gave it.
    if (i < own || asked !== undefined) key.push({ colour, words: `${name}: ${valueWords(group.value)}` })
    else leftOver += 1
  })
  if (leftOver > 0 && found.length > own) key.push({ colour: GROUP_COLOURS[own]!, words: `${name}: ${leftOver} other values` })
  const lines = [found.length === 0
    ? `No part on this floor carries ${q(name)}: nothing is coloured.`
    : `Coloured by ${q(name)}: ${groups.map((g) => `${q(g.words)} ${g.ids.length} (${g.colour})`).join(', ')}. Parts with no value keep their usual look.`]
  return { paint, key, groups, ramp: false, lines }
}

/** CMD-94: numbers on the ramp, lowest lightest: one step a value, or bands of equal width past the ramp's length. */
function rampOf(found: readonly { value: Value; ids: readonly string[] }[], name: string): Painted {
  const sorted = [...found].sort((a, b) => (a.value as number) - (b.value as number))
  const steps = RAMP_COLOURS.length
  const paint = new Map<string, string>()
  const groups: PaintedGroup[] = []
  if (sorted.length <= steps) {
    sorted.forEach((group, i) => {
      const colour = RAMP_COLOURS[sorted.length === 1 ? Math.floor(steps / 2) : Math.round((i * (steps - 1)) / (sorted.length - 1))]!
      for (const id of group.ids) paint.set(id, colour)
      groups.push({ colour, value: group.value, words: valueWords(group.value), ids: [...group.ids] })
    })
  } else {
    const low = sorted[0]!.value as number
    const high = sorted[sorted.length - 1]!.value as number
    const width = (high - low) / steps
    const bands: { ids: string[] }[] = RAMP_COLOURS.map(() => ({ ids: [] }))
    for (const group of sorted) {
      const band = bands[Math.min(steps - 1, Math.floor(((group.value as number) - low) / width))]!
      band.ids.push(...group.ids)
    }
    bands.forEach((band, i) => {
      if (band.ids.length === 0) return
      const colour = RAMP_COLOURS[i]!
      const from = shown(low + i * width) as number
      const to = shown(i === steps - 1 ? high : low + (i + 1) * width) as number
      for (const id of band.ids) paint.set(id, colour)
      groups.push({ colour, value: `${from} to ${to}`, words: `${from} to ${to}`, ids: band.ids })
    })
  }
  const key = groups.map((g) => ({ colour: g.colour, words: `${name}: ${g.words}` }))
  const lines = [`Coloured by ${q(name)} on a ramp, lightest for the lowest, in value order: ${groups.map((g) => `${q(g.words)} ${g.ids.length} (${g.colour})`).join(', ')}. Parts with no value keep their usual look.`]
  return { paint, key, groups, ramp: true, lines }
}
