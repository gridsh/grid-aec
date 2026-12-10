import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { SiteBlock, SiteBlockKind } from '@ongrid/floorplan/geometry'
import type { BuildingGround } from './building'
import { stairBlockGeometry } from './Stair3D'
import { MODEL_TO_THREE } from './convert'

/**
 * CNT-60: the site in 3D: the neighbours, fences, gates, paths, paving, trees and pools' water the
 * core gives as blocks (`siteScene`, `BuildingGround.site`), each solid from its bottom to its top
 * in the ground's own heights. MOD-2: every other kind of site thing too, a hedge, a lawn, planting,
 * a deck and the rest, each as what it is. The view works out nothing of its own: it colours each kind.
 */

/** The colour each kind of block is drawn in, and how much of it is seen through (water alone). Plain colours of the things themselves, the same in every theme. */
export const SITE_LOOK: Readonly<Record<SiteBlockKind, { readonly color: string; readonly opacity: number }>> = {
  neighbour: { color: '#d4d2cc', opacity: 1 },
  fence: { color: '#8a7f70', opacity: 1 },
  gate: { color: '#6f6457', opacity: 1 },
  path: { color: '#bdb6a8', opacity: 1 },
  paving: { color: '#c9c2b4', opacity: 1 },
  water: { color: '#4f8fbf', opacity: 0.75 },
  trunk: { color: '#6b5440', opacity: 1 },
  crown: { color: '#6f9a5a', opacity: 1 },
  // MOD-2: every other kind of site thing, in its own colour.
  pond: { color: '#40809e', opacity: 0.75 },
  hedge: { color: '#33662e', opacity: 1 },
  lawn: { color: '#669e47', opacity: 1 },
  planting: { color: '#4c3624', opacity: 1 },
  courtyard: { color: '#b8ad9e', opacity: 1 },
  deck: { color: '#9e7852', opacity: 1 },
  steps: { color: '#b2ada3', opacity: 1 },
  pergola: { color: '#735438', opacity: 1 },
  road: { color: '#47474c', opacity: 1 },
  street: { color: '#525257', opacity: 1 },
  lane: { color: '#5c5c5e', opacity: 1 },
  marking: { color: '#f2f2e6', opacity: 1 },
  parking: { color: '#66666b', opacity: 1 },
  bay: { color: '#f2f2eb', opacity: 1 },
  'bike-store': { color: '#596673', opacity: 1 },
  'retaining-wall': { color: '#8c857a', opacity: 1 },
  kerb: { color: '#b8b8b2', opacity: 1 },
  edging: { color: '#80807a', opacity: 1 },
  light: { color: '#4c4c52', opacity: 1 },
  lamp: { color: '#faedb2', opacity: 1 },
  'assembly-point': { color: '#1a8c4c', opacity: 1 }
}

/** CNT-60: a party wall's colour: drawn as a cut, the building going on past it. */
export const CUT_WALL_COLOR = '#45454a'

/** Nothing is picked on the site: a click or hover goes to the storey behind it. */
const NO_RAYCAST = (): void => {}

/** VEW-93: a block open where it has holes (paving round a pool), extruded as a stair block is. */
function holedGeometry(block: SiteBlock): THREE.BufferGeometry {
  const shape = new THREE.Shape(block.outline.map((p) => new THREE.Vector2(p.x, p.y)))
  for (const hole of block.holes ?? []) shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x, p.y))))
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: block.top - block.bottom, bevelEnabled: false, steps: 1 })
  geometry.translate(0, 0, block.bottom)
  geometry.applyMatrix4(MODEL_TO_THREE)
  return geometry
}

/** The site's blocks as geometries, each with its look, lifted to the ground's height in Three's frame. */
export function siteGeometries(site: readonly SiteBlock[]): { readonly block: SiteBlock; readonly geometry: THREE.BufferGeometry }[] {
  return site
    .filter((block) => block.top > block.bottom && block.outline.length >= 3)
    .map((block) => ({ block, geometry: (block.holes ?? []).length > 0 ? holedGeometry(block) : stairBlockGeometry(block) }))
}

export function Site3D({ ground }: { ground: Pick<BuildingGround, 'site'> }): JSX.Element {
  const parts = useMemo(() => siteGeometries(ground.site), [ground])
  useEffect(() => () => parts.forEach((part) => part.geometry.dispose()), [parts])
  return (
    <group name="site">
      {parts.map(({ block, geometry }, i) => {
        const look = SITE_LOOK[block.kind]
        const see = look.opacity < 1
        return (
          <mesh key={`${block.kind}:${block.id}:${i}`} name={`${block.kind}:${block.id}`} geometry={geometry} castShadow={!see} receiveShadow raycast={NO_RAYCAST}>
            <meshStandardMaterial color={look.color} transparent={see} opacity={look.opacity} depthWrite={!see} roughness={see ? 0.2 : 0.9} metalness={0} />
          </mesh>
        )
      })}
    </group>
  )
}
