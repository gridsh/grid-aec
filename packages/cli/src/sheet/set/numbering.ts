/**
 * SHT-66: the sheet numbers of a construction set. The ISO template counts every sheet of a
 * prefix in turn, two figures: the cover `A-00`, then `A-01`, `A-02`. The US template counts
 * within each family's series, the series first: the cover `A-000`, the plans `A-101`, `A-102`,
 * the elevations `A-201`, the sections `A-301`, the schedules `A-601`. Pure.
 */
import type { SetTemplate } from '@ongrid/floorplan/types/sheet'
import type { SetSlot } from './families'

const two = (value: number): string => String(value).padStart(2, '0')

/** Each sheet's number, in the order given: the slot each sheet belongs to, in the set's order. */
export function setNumbers(slots: readonly Pick<SetSlot, 'prefix' | 'series' | 'first'>[], template: SetTemplate): string[] {
  const next = new Map<string, number>()
  return slots.map((slot) => {
    const key = template === 'iso' ? slot.prefix : `${slot.prefix}${slot.series}`
    const count = next.get(key) ?? slot.first ?? 1
    next.set(key, count + 1)
    return template === 'iso' ? `${slot.prefix}-${two(count)}` : `${slot.prefix}-${slot.series}${two(count)}`
  })
}
