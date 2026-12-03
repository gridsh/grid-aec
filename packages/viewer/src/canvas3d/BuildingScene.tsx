// What the 3D view shows: its background, its lights and the building's storeys.
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { PlaybackClock } from '../preview/playback'
import type { PlanBuild } from '../preview/useBuildFrame'
import type { PlanColors3D } from './usePlanColors'
import type { BuildingFrame, BuildingGround, BuildingLayout } from './building'
import { Ground3D } from './Ground3D'
import { Shadow3D } from './Shadow3D'
import { Site3D } from './Site3D'
import { Storey3D, type StoreyPointer } from './Storey3D'

type BuildClock = PlaybackClock<PlanBuild>

const NO_BUILDS: ReadonlyMap<string, BuildClock> = new Map()

/**
 * The ground grid under the building. The app draws it with three's grid helper and a still
 * draws the same lines itself, both from these figures.
 */
export const GROUND_GRID = {
  /** Just under the ground (VEW-66: `BuildingGround.y`, which it is from), where it reads as ground. */
  y: -0.01,
  args: [40, 40] as [number, number],
  cellSize: 1,
  cellThickness: 0.5,
  sectionSize: 5,
  sectionThickness: 1,
  fadeDistance: 45,
  fadeStrength: 1
} as const

export interface BuildingSceneProps {
  floorPlan: FloorPlan
  layout: BuildingLayout
  frame: BuildingFrame
  colors: PlanColors3D
  /** Each floor's live build, by floor id. Every storey builds in its own place. */
  builds?: ReadonlyMap<string, BuildClock>
  highlightRoom?: string | null
  /** The storey under the pointer, tinted. */
  hovered?: string | null
  pointer?: StoreyPointer
  /** VEW-66: the ground, drawn as a surface the floors below it show faded through. None when left out. */
  ground?: BuildingGround | null
  /** VEW-78: whether the rooms' ceilings are drawn, for a camera standing in a room. Not when left out. */
  ceilings?: boolean
  /**
   * CNT-58: the sun at a moment the core worked out, which the directional light then shines from
   * in place of the fixed one. Grid's own light when left out.
   */
  sun?: SceneSun | null
  /**
   * VEW-93: a soft shadow on the ground, as the core casts it from this scene's light
   * (`softGroundShadow`, `sceneLightToward`): its layers, drawn faintly over each other. None when left out.
   */
  groundShadow?: readonly BuildingGround['pieces'][] | null
  /** VEW-124: the daylight let in by the rooflights over the room the camera is in or at (`rooflightLights`). None when left out. */
  rooflights?: readonly RooflightLight[] | null
}

/** VEW-124: a point light just under a rooflight, in Three's frame, reaching down the space under it. */
export interface RooflightLight {
  readonly position: readonly [number, number, number]
  readonly intensity: number
  /** How far it reaches, in metres: none past this. */
  readonly distance: number
}

/** CNT-58: the sun for the scene's light: the way toward it in Three's axes (a unit vector) and its elevation in degrees. */
export interface SceneSun {
  readonly toward: readonly [number, number, number]
  readonly elevation: number
}

/** How bright the sun's light is, full above `SUN_FULL_ABOVE`° and fading to none at the horizon; warmer the lower it is. */
const SUN_INTENSITY = 1.3
const SUN_FULL_ABOVE = 10
const SUN_WHITE = '#ffffff'
const SUN_LOW = '#ffc58a'

function sunLight(sun: SceneSun, from: readonly [number, number, number]): { position: [number, number, number]; intensity: number; color: string } {
  const reach = Math.hypot(from[0], from[1], from[2])
  const share = Math.max(0, Math.min(1, sun.elevation / SUN_FULL_ABOVE))
  return {
    position: [sun.toward[0] * reach, sun.toward[1] * reach, sun.toward[2] * reach],
    intensity: sun.elevation <= 0 ? 0 : SUN_INTENSITY * Math.max(share, 0.35),
    color: share >= 1 ? SUN_WHITE : SUN_LOW
  }
}

/**
 * VEW-93: the way toward the scene's directional light, in Three's axes (not a unit vector): the
 * sun's at a moment, else Grid's fixed light, which shines from its position toward the origin.
 */
export function sceneLightToward(frame: Pick<BuildingFrame, 'shadow'>, sun: SceneSun | null): readonly [number, number, number] {
  return sun === null ? frame.shadow.position : sun.toward
}

/**
 * Everything in the 3D scene but the camera, its controls and the ground grid: the app's
 * canvas mounts it, and so does a still (`still/stillScene.tsx`), so a part added here shows
 * in both. It reads no DOM.
 */
export function BuildingScene({
  floorPlan,
  layout,
  frame,
  colors,
  builds = NO_BUILDS,
  highlightRoom = null,
  hovered = null,
  pointer,
  ground = null,
  ceilings = false,
  sun = null,
  groundShadow = null,
  rooflights = null
}: BuildingSceneProps): JSX.Element {
  const { shadow } = frame
  const { roof } = layout
  const light = sun === null ? { position: shadow.position, intensity: SUN_INTENSITY, color: SUN_WHITE } : sunLight(sun, shadow.position)

  return (
    <>
      <color attach="background" args={[colors.background]} />
      <hemisphereLight args={['#fdfbf5', '#6b6553', 2.2]} />
      <directionalLight
        position={light.position}
        intensity={light.intensity}
        color={light.color}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-shadow.extent}
        shadow-camera-right={shadow.extent}
        shadow-camera-top={shadow.extent}
        shadow-camera-bottom={-shadow.extent}
        shadow-camera-near={shadow.near}
        shadow-camera-far={shadow.far}
      />
      {/* VEW-124: daylight through the rooflights, falling off as it goes down the space. */}
      {(rooflights ?? []).map((lamp, i) => (
        <pointLight key={`rooflight:${i}`} name="rooflight" position={[lamp.position[0], lamp.position[1], lamp.position[2]]} intensity={lamp.intensity} distance={lamp.distance} decay={2} color={SUN_WHITE} />
      ))}

      {layout.storeys.map((storey) =>
        storey.look === 'hidden' ? null : (
          <Storey3D
            key={storey.floorId}
            floorPlan={floorPlan}
            storey={storey}
            roof={roof !== null}
            build={builds.get(storey.floorId) ?? null}
            colors={colors}
            highlightRoom={highlightRoom}
            hovered={storey.floorId === hovered}
            castShadow={!layout.single}
            pointer={pointer}
            ceilings={ceilings}
          />
        )
      )}

      {ground !== null && <Ground3D ground={ground} color={colors.ground ?? colors.background} {...(colors.plot === undefined ? {} : { plotColor: colors.plot })} />}
      {ground !== null && groundShadow !== null && groundShadow.length > 0 && <Shadow3D ground={ground} layers={groundShadow} />}
      {/* CNT-60: the site on the ground: neighbours, fences, paths, paving, trees and pools. */}
      {ground !== null && ground.site.length > 0 && <Site3D ground={ground} />}
    </>
  )
}
