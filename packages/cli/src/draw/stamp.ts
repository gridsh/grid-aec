/**
 * MSG-3, VEW-17 once wrote the label "General guidance, not your local rules" on a picture Grid
 * draws straight onto a canvas (a 3D still, a view from inside a room, plans side by side), in a
 * caption band under it and in the PNG's own metadata. SHT-66: a drawing carries nothing that
 * says what drew it, so a picture has neither; the label stays in the answers' words. These keep
 * their names so the pictures that called them are drawn as before, less the band.
 */
import type { Canvas } from '@napi-rs/canvas'
import { DEFAULT_LANGUAGE, type Language } from '@ongrid/floorplan/messages'

/** The colours of the band and its text; the working look's by default. */
export interface StampColours {
  readonly paper: string
  readonly ink: string
}

const WORKING: StampColours = { paper: '#ffffff', ink: '#75726a' }

/** The height in pixels of the caption band under a picture: SHT-66, none. */
export function captionHeight(_width: number): number {
  void _width
  return 0
}

/** The picture as it is: SHT-66, no caption band and no label under it. */
export function captioned(
  _createCanvas: (width: number, height: number) => Canvas,
  source: Canvas,
  _colours: StampColours = WORKING,
  _language: Language = DEFAULT_LANGUAGE
): Canvas {
  void _createCanvas
  void _colours
  void _language
  return source
}

const PNG_SIGNATURE = 8

/** The PNG as it is: SHT-66, no label in its metadata either. */
export function withLabelMetadata(png: Uint8Array, _language: Language = DEFAULT_LANGUAGE): Uint8Array {
  void _language
  return png
}

/** The text a PNG's `Description` chunk holds, or null when it has none (for tests and readers). */
export function readLabelMetadata(png: Uint8Array): string | null {
  const bytes = Buffer.from(png)
  let at = PNG_SIGNATURE
  while (at + 8 <= bytes.length) {
    const size = bytes.readUInt32BE(at)
    const type = bytes.toString('latin1', at + 4, at + 8)
    if (type === 'iTXt') {
      const body = bytes.subarray(at + 8, at + 8 + size)
      const zero = body.indexOf(0)
      if (body.toString('latin1', 0, zero) === 'Description') return body.subarray(zero + 5).toString('utf8')
    }
    at += 12 + size
  }
  return null
}

