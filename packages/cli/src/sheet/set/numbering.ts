/**
 * SHT-66: the sheet numbers of a construction set. The ISO template counts every sheet of a
 * prefix in turn, two figures: the cover `A-00`, then `A-01`, `A-02`. The US template counts
 * within each family's series, the series first: the cover `A-000`, the plans `A-101`, `A-102`,
 * the elevations `A-201`, the sections `A-301`, the schedules `A-601`. Pure.
 *
 * SHT-100: after an issue the numbers hold (`keptNumbers`): each sheet keeps the number of the
 * sheet of the last issue that held what it holds; a sheet new since takes an inserted number
 * after the sheet before it in its series (`A-301a`, `A-301b` on the US template, `A-05a` on the
 * ISO one), and a number no sheet holds now is withdrawn, kept unused.
 */
import type { SetTemplate } from '@ongrid/floorplan/types/sheet'
import type { SetSlot } from './families'
import type { HeldSet, WithdrawnSheet } from './held'

const two = (value: number): string => String(value).padStart(2, '0')

type NumberedSlot = Pick<SetSlot, 'prefix' | 'series' | 'first'>

/** The series a slot's sheets are counted in: the prefix on the ISO template, the prefix and series on the US one. */
const seriesOf = (slot: NumberedSlot, template: SetTemplate): string => (template === 'iso' ? slot.prefix : `${slot.prefix}${slot.series}`)

/** The number counted `count` in a slot's series. */
const countedNumber = (slot: NumberedSlot, count: number, template: SetTemplate): string =>
  template === 'iso' ? `${slot.prefix}-${two(count)}` : `${slot.prefix}-${slot.series}${two(count)}`

/** Each sheet's number, in the order given: the slot each sheet belongs to, in the set's order. */
export function setNumbers(slots: readonly NumberedSlot[], template: SetTemplate): string[] {
  const next = new Map<string, number>()
  return slots.map((slot) => {
    const key = seriesOf(slot, template)
    const count = next.get(key) ?? slot.first ?? 1
    next.set(key, count + 1)
    return countedNumber(slot, count, template)
  })
}

/** The letters of inserted numbers, in turn: a to z, then aa, ab. */
export function insertedLetters(index: number): string {
  let n = index
  let letters = ''
  do {
    letters = String.fromCharCode(97 + (n % 26)) + letters
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return letters
}

/** A number without its inserted letters: `A-301a` is `A-301`. */
export const baseNumber = (number: string): string => number.replace(/[a-z]+$/, '')

/** The inserted letters of a number, as their place in turn; -1 for a number with none. */
function insertedIndex(number: string): number {
  const letters = /[a-z]+$/.exec(number)?.[0]
  if (letters === undefined) return -1
  let index = 0
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 96)
  return index - 1
}

/** One sheet as `keptNumbers` numbers it: its slot, and what it holds by key (`held.ts`, `pageKeys`). */
export interface KeptSheet {
  readonly slot: NumberedSlot
  readonly keys: readonly string[]
}

/**
 * SHT-100: each sheet's number, in the set's order, holding the last issue's. A sheet takes the
 * number of the first sheet of the issue that held one of its keys and that no sheet before it
 * has taken. Every other sheet is new since: it takes the number of the sheet before it in its
 * series with the next inserted letter no sheet of either set has (`A-301a`, then `A-301b`), or
 * the first in its series is counted from the series' first number, past every number used. The
 * issue's numbers no sheet takes are withdrawn: each with its title and the sheet it follows.
 */
export function keptNumbers(sheets: readonly KeptSheet[], held: HeldSet, template: SetTemplate): { readonly numbers: string[]; readonly withdrawn: WithdrawnSheet[] } {
  const firstHolder = new Map<string, number>()
  held.sheets.forEach((sheet, i) => {
    for (const key of sheet.keys) if (!firstHolder.has(key)) firstHolder.set(key, i)
  })
  const reserved = new Set(held.sheets.map((sheet) => sheet.number))
  const taken = new Set<number>()
  const numbers: (string | null)[] = sheets.map((sheet) => {
    const holders = [...new Set(sheet.keys.map((key) => firstHolder.get(key)).filter((i): i is number => i !== undefined))].sort((a, b) => a - b)
    const free = holders.find((i) => !taken.has(i))
    if (free === undefined) return null
    taken.add(free)
    return held.sheets[free]!.number
  })
  const used = new Set([...reserved, ...numbers.filter((n): n is string => n !== null)])
  sheets.forEach((sheet, i) => {
    if (numbers[i] !== null) return
    const series = seriesOf(sheet.slot, template)
    let before: string | null = null
    for (let j = i - 1; j >= 0 && before === null; j--) if (seriesOf(sheets[j]!.slot, template) === series) before = numbers[j]!
    let number: string
    if (before !== null) {
      const base = baseNumber(before)
      let index = insertedIndex(before) + 1
      while (used.has(`${base}${insertedLetters(index)}`)) index++
      number = `${base}${insertedLetters(index)}`
    } else {
      let count = sheet.slot.first ?? 1
      while (used.has(countedNumber(sheet.slot, count, template))) count++
      number = countedNumber(sheet.slot, count, template)
    }
    numbers[i] = number
    used.add(number)
  })
  const kept = numbers as string[]
  // A withdrawn sheet stands in the index after the sheet now holding the nearest number before it.
  const withdrawn: WithdrawnSheet[] = []
  held.sheets.forEach((sheet, i) => {
    if (taken.has(i)) return
    let after: string | null = null
    for (let j = i - 1; j >= 0 && after === null; j--) if (taken.has(j)) after = held.sheets[j]!.number
    withdrawn.push({ number: sheet.number, title: sheet.title, after })
  })
  return { numbers: kept, withdrawn }
}
