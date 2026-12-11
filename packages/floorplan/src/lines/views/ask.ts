/**
 * The asks the line crate is given: a parallel camera, and the view's kind, cut and the kinds of
 * line wanted, in the line scene's own frame.
 */
import type { Camera, LineAsk, LineKind, LineShow, Vec3 } from '../../picture/contracts/scene'
import { toFrame, vectorToFrame, type LineFrame } from '../lay'

/** A parallel camera at `position`, looking along `direction`, with `up` up on paper; `span` metres wide. */
export function parallelCamera(position: Vec3, direction: Vec3, up: Vec3, span = 100): Camera {
  return {
    id: 'view',
    kind: 'parallel',
    position,
    direction,
    up,
    focalLength: 50,
    shift: [0, 0],
    projection: { kind: 'perspective' },
    verticals: 1,
    span,
    focus: 50,
    aperture: 0,
    near: 0.1,
    width: 4000,
    height: 3000,
    exposure: null,
    showing: null,
    cutFloor: null,
  }
}

/** A section's or a plan's cut: a point on its plane, and the way it looks (what lies that way is kept). */
export interface Cut {
  readonly point: Vec3
  readonly toward: Vec3
}

/** An ask for one view, with no figures, no sun and nothing lifted. */
export function lineAsk(kind: LineKind, camera: Camera, cut: Cut | null, show?: readonly LineShow[]): LineAsk {
  return { camera, kind, cut, lift: {}, sun: null, ...(show === undefined ? {} : { show }), figures: null }
}

const plain = (v: Vec3): Vec3 => [v[0] + 0, v[1] + 0, v[2] + 0]

/**
 * The ask with its camera, cut and sun put into the frame the scene is laid in: positions turned
 * and shifted, directions turned. The paper the crate answers is the same as the plan's frame
 * would give, since camera and building turn together, and the sun turns with them.
 */
export function askInFrame(ask: LineAsk, frame: LineFrame): LineAsk {
  const c = ask.camera
  const camera: Camera = { ...c, position: plain(toFrame(frame, c.position)), direction: plain(vectorToFrame(frame, c.direction)), up: plain(vectorToFrame(frame, c.up)) }
  const cut = ask.cut === null ? null : { point: plain(toFrame(frame, ask.cut.point)), toward: plain(vectorToFrame(frame, ask.cut.toward)) }
  const sun = ask.sun === null ? null : plain(vectorToFrame(frame, ask.sun))
  return { ...ask, camera, cut, sun }
}
