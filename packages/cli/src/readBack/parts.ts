/**
 * CMD-131: what a file Grid wrote holds of the plan's parts, read the same way from a DXF and from
 * an IFC, so the file the drafter saved can be compared with the one Grid writes now.
 *
 * A part is named by its kind and its ids (`PartKey`): a DXF names every wall a joined outline runs
 * along, an IFC one part per element. Each thing drawn for it keeps its type, its points in metres
 * on the plan's own axes (a floor moved along X in a file of several floors moved back), its turn
 * and what it says (an insert's attributes, an element's names and sizes).
 *
 * Pure: types and small helpers only.
 */

export type P = readonly [number, number]

/** What a part is, as the file names it: the DXF's `GRID` kinds, and the IFC's elements by the part they are. */
export type ReadKind = 'wall' | 'room' | 'door' | 'window' | 'opening' | 'item' | 'column' | 'other'

export interface PartKey {
  readonly kind: ReadKind
  /** The kind as the file wrote it, for a part Grid does not read back (`bay`, `stair`, `grid`). */
  readonly word: string
  readonly ids: readonly string[]
}

/** One thing drawn for a part: an outline, a line, an insert of a block, an element. */
export interface ReadThing {
  /** `LWPOLYLINE`, `LINE`, `INSERT`, or the IFC element's type. */
  readonly type: string
  /** In metres, on the plan's axes. An insert's or an element's is its one place. */
  readonly points: readonly P[]
  /** An insert's or an element's turn, in degrees, counter-clockwise; 0 for any other thing. */
  readonly turn: number
  /** An insert drawn mirrored (a negative scale): its turn and place are not read. */
  readonly mirrored: boolean
  /** An insert's attributes by tag; an IFC element's `name`, `longName`, `width` and `height`. */
  readonly says: ReadonlyMap<string, string>
}

export interface ReadPart {
  readonly key: PartKey
  readonly things: readonly ReadThing[]
}

export interface FileParts {
  /** By `keyText`, in the order the file holds them. */
  readonly parts: ReadonlyMap<string, ReadPart>
  /** Things drawn with no Grid id, counted by layer (DXF) or element type (IFC). */
  readonly unnamed: ReadonlyMap<string, number>
}

export const keyText = (key: Pick<PartKey, 'word' | 'ids'>): string => [key.word, ...key.ids].join('\u0000')

/** The kinds Grid reads back by the word its DXF writes them under. */
export function readKind(word: string): ReadKind {
  return word === 'wall' || word === 'room' || word === 'door' || word === 'window' || word === 'opening' || word === 'item' || word === 'column' ? word : 'other'
}

export const minus = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
export const plus = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]]
export const dotP = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1]
export const lengthP = (a: P): number => Math.hypot(a[0], a[1])

/** A turn in degrees in (-180, 180]. */
export function turnBetween(from: number, to: number): number {
  const d = (((to - from) % 360) + 360) % 360
  return d > 180 ? d - 360 : d
}

/** `p` turned `degrees` counter-clockwise about `about`. */
export function turned(p: P, about: P, degrees: number): P {
  const a = (degrees * Math.PI) / 180
  const [x, y] = minus(p, about)
  return [about[0] + x * Math.cos(a) - y * Math.sin(a), about[1] + x * Math.sin(a) + y * Math.cos(a)]
}
