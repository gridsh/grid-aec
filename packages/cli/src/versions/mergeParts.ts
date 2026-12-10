/**
 * CMD-152: a plan file's JSON as the merge reads it (`merge.ts`, `mergeWords.ts`): values compared
 * as one text, lists of parts by id, and where each part or field is in the file.
 *
 * Pure: plain data in, plain data out.
 */

export type Json = Record<string, unknown>

export const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A room's derived fields (the walls round it, in order): never compared, worked out again after a merge. */
const DERIVED_ROOM: ReadonlySet<string> = new Set(['boundary', 'holes'])

/**
 * A value as one text: keys in order and those left out that hold nothing, numbers to a tenth of
 * a millimetre (four places, as the plan's fingerprint reads them), `ignore`'s keys left out.
 */
function canonical(value: unknown, ignore?: ReadonlySet<string>): string {
  if (value === undefined) return 'undefined'
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    const text = value.toFixed(4)
    return /^-0\.0+$/.test(text) ? text.slice(1) : text
  }
  if (Array.isArray(value)) return `[${value.map((entry) => canonical(entry)).join(',')}]`
  if (isRecord(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined && !(ignore?.has(key) ?? false))
      .sort()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** Whether two values are the same, as `canonical` writes them, `ignore`'s keys of each left out. */
export function same(a: unknown, b: unknown, ignore?: ReadonlySet<string>): boolean {
  return a === b || canonical(a, ignore) === canonical(b, ignore)
}

/** Where a part or a field is in the file, as one key: `walls["W07"]`, `site.latitude`. */
export function partKey(path: readonly string[], id: string | null): string {
  const at = path.join('.')
  return id === null ? at : `${at}[${JSON.stringify(id)}]`
}

/** The derived fields of the parts of the list at `path`, if they have any. */
export function derivedOf(path: readonly string[]): ReadonlySet<string> | undefined {
  return path.length === 1 && path[0] === 'rooms' ? DERIVED_ROOM : undefined
}

/** A list's parts by their id (or name), each once; empty for what is no list. */
export function partsBy(value: unknown, by: 'id' | 'name' = 'id'): Map<string, Json> {
  const out = new Map<string, Json>()
  if (!Array.isArray(value)) return out
  for (const entry of value) if (isRecord(entry) && typeof entry[by] === 'string' && !out.has(entry[by])) out.set(entry[by], entry)
  return out
}

/** The keys of two records, the first's in its order, then the second's it lacks. */
export function keysOf(a: Json, b: Json): string[] {
  return [...Object.keys(a), ...Object.keys(b).filter((key) => !Object.hasOwn(a, key))]
}
