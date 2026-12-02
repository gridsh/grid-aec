/**
 * CMD-131: a file that can't be read back into the plan, refused with nothing written. Its words
 * are the message files' (`readBack.*`), said in English as the edits' answers are.
 */
import { english, said, type MessageKey, type Value } from '@ongrid/floorplan/messages'

export class ReadBackRefused extends Error {
  override readonly name = 'ReadBackRefused'

  constructor(key: MessageKey, values: Record<string, Value>) {
    super(english(said(key, values)))
  }
}

/** A sentence of the message files, in English as the edits answer. */
export const sayEn = (key: MessageKey, values: Record<string, Value> = {}): string => english(said(key, values))
