/**
 * CMD-94: a date in a fact, written the ISO way (`2026-05-01`, or with a time after it,
 * `2026-05-01T09:30`, `2026-05-01 09:30`), read so the query tools compare it as a date and not as
 * text: `moved in < 2026-06-01`. Only a real calendar day is a date: `2026-02-30` is text.
 *
 * Pure: text in, a number of minutes since 1970-01-01 out, or null.
 */

const ISO = /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*$/

/** The moment an ISO date names, in minutes since 1970-01-01 (no time zone: the day as written), or null. */
export function isoMoment(text: string): number | null {
  const read = ISO.exec(text)
  if (read === null) return null
  const [year, month, day, hour, minute, second] = read.slice(1).map((part) => (part === undefined ? 0 : Number(part))) as [number, number, number, number, number, number]
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null
  const ms = Date.UTC(year, month - 1, day, hour, minute, second)
  // A day past the month's last (`2026-02-30`) rolls into the next month: it is no date.
  if (new Date(ms).getUTCDate() !== day) return null
  return ms / 60_000
}

/** Whether text is an ISO date. */
export function isIsoDate(text: string): boolean {
  return isoMoment(text) !== null
}
