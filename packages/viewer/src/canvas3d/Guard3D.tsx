import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { guardBelow, glassWallBelow, type SceneGlassWall, type SceneGuard } from '@ongrid/floorplan/geometry'
import { glassMembersMesh, paneMesh } from '@ongrid/floorplan/geometry/export/mesh'
import { facadeSolidGeometry } from './FacadePart3D'
import { meshGeometry } from './Shell3D'
import { GLASS } from './finishTint'

/** The colour of a railing's posts, rails and uprights: a dark metal, in every theme. */
export const RAILING_COLOR = '#4a4d52'

/** What a mesh is drawn as, a list of its geometries; none for no mesh. */
const geometriesOf = (...meshes: readonly (Parameters<typeof meshGeometry>[0] | null)[]): THREE.BufferGeometry[] => meshes.flatMap((m) => (m === null ? [] : [meshGeometry(m)]))

/** The material a glass part is drawn in: see-through, as a window's glass is. */
function GlassMaterial({ color }: { color?: string }): JSX.Element {
  return <meshStandardMaterial color={color ?? GLASS.color} transparent opacity={GLASS.opacity} depthWrite={false} roughness={0.1} metalness={0} side={THREE.DoubleSide} />
}

/**
 * MOD-3: a guard in the storey it stands on, drawn as what it is (`sceneGuards`): the posts, rails
 * and uprights of a rail, the panels and shoe of a glass balustrade, or a solid upstand. A floor
 * shown as a cutaway keeps what stands below its cut. Heights are local to the storey's group.
 */
export function Guard3D({ guard, cut, color, solidColor, castShadow = false, glow = 0 }: {
  guard: SceneGuard
  cut: number | null
  /** A colour to draw the whole guard in, the build phase's: the rail's metal and the glass alike. */
  color?: string
  solidColor: string
  castShadow?: boolean
  glow?: number
}): JSX.Element | null {
  const shown = useMemo(() => (cut === null ? guard : guardBelow(guard, cut)), [guard, cut])
  const geometries = useMemo(() => {
    if (shown === null) return null
    return {
      metal: shown.members.filter((m) => m.kind !== 'pane' && m.kind !== 'solid').map((m) => facadeSolidGeometry(m.solid)),
      solid: shown.members.filter((m) => m.kind === 'solid').map((m) => facadeSolidGeometry(m.solid)),
      glass: shown.members.filter((m) => m.kind === 'pane').map((m) => facadeSolidGeometry(m.solid))
    }
  }, [shown])
  useEffect(() => () => {
    if (geometries !== null) for (const g of [...geometries.metal, ...geometries.solid, ...geometries.glass]) g.dispose()
  }, [geometries])
  if (geometries === null) return null
  const metal = color ?? RAILING_COLOR
  return (
    <group name={`guard:${guard.id}`}>
      {geometries.metal.map((geometry, i) => (
        <mesh key={`m${i}`} geometry={geometry} castShadow={castShadow} receiveShadow>
          <meshStandardMaterial color={metal} emissive={metal} emissiveIntensity={glow} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      {geometries.solid.map((geometry, i) => (
        <mesh key={`s${i}`} geometry={geometry} castShadow={castShadow} receiveShadow>
          <meshStandardMaterial color={solidColor} emissive={solidColor} emissiveIntensity={glow} roughness={0.85} metalness={0} />
        </mesh>
      ))}
      {geometries.glass.map((geometry, i) => (
        <mesh key={`g${i}`} geometry={geometry} name="glass">
          <GlassMaterial {...(color === undefined ? {} : { color })} />
        </mesh>
      ))}
    </group>
  )
}

/** The mullions and transoms of a glass wall as one geometry each, and its panes as one, from the core's meshes. */
export function glassWallGeometries(glass: SceneGlassWall): { frame: THREE.BufferGeometry[]; panes: THREE.BufferGeometry[] } {
  return {
    frame: geometriesOf(glassMembersMesh(glass, 'mullion'), glassMembersMesh(glass, 'transom')),
    panes: geometriesOf(paneMesh(glass))
  }
}

/**
 * MOD-3: a glass wall in the storey it stands on: its panes as single closed sheets as thin as their
 * glass, drawn see-through, and its mullions and transoms in a frame colour. The wall's own solid is
 * not drawn. A floor shown as a cutaway keeps what stands below its cut.
 */
export function GlassWall3D({ glass, cut, frameColor, glassColor, glow = 0 }: {
  glass: SceneGlassWall
  cut: number | null
  frameColor: string
  /** A colour to draw the panes in, the build phase's; else glass. */
  glassColor?: string
  glow?: number
}): JSX.Element | null {
  const shown = useMemo(() => (cut === null ? glass : glassWallBelow(glass, cut)), [glass, cut])
  const geometries = useMemo(() => (shown === null ? null : glassWallGeometries(shown)), [shown])
  useEffect(() => () => {
    if (geometries !== null) for (const g of [...geometries.frame, ...geometries.panes]) g.dispose()
  }, [geometries])
  if (geometries === null) return null
  return (
    <group name={`glass-wall:${glass.id}`}>
      {geometries.frame.map((geometry, i) => (
        <mesh key={`f${i}`} geometry={geometry} receiveShadow>
          <meshStandardMaterial color={frameColor} emissive={frameColor} emissiveIntensity={glow} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      {geometries.panes.map((geometry, i) => (
        <mesh key={`p${i}`} geometry={geometry} name="glass">
          <GlassMaterial {...(glassColor === undefined ? {} : { color: glassColor })} />
        </mesh>
      ))}
    </group>
  )
}
