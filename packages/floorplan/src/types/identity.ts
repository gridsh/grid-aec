/**
 * CNT-59 (C9 widened): what another tool calls a part. A wall, an opening, a room and a floor may
 * keep the GlobalId, the name and the tag a consultant's model gave it (`identity`), read from the
 * model and kept through every edit. Grid's id stays the part's id: every tool and edit takes it,
 * and the identity sits beside it. A part's own `name` (a room's, a floor's) is the person's and is never the outside name.
 *
 * Pure: no file, no clock.
 */

/** A part's identity in another tool: its GlobalId, its name and its tag, each optional. */
export interface Identity {
  readonly guid?: string | undefined
  readonly name?: string | undefined
  readonly tag?: string | undefined
}

/** An IfcGloballyUniqueId: 22 characters of IFC's 64-character alphabet, the first carrying 2 bits (`0`-`3`). */
const GLOBAL_ID = /^[0-3][0-9A-Za-z_$]{21}$/
/** A UUID, with or without its dashes, in either case, with or without braces. */
const UUID = /^\{?([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})\}?$/i

/** Whether the text is a GlobalId as another tool gives one: IFC's own 22-character form or a UUID. */
export function isOutsideGuid(text: string): boolean {
  return GLOBAL_ID.test(text) || UUID.test(text)
}

/** Whether a part states any of an identity. */
export function hasIdentity(part: { readonly identity?: Identity | undefined }): boolean {
  const own = part.identity
  return own !== undefined && (own.guid !== undefined || own.name !== undefined || own.tag !== undefined)
}
