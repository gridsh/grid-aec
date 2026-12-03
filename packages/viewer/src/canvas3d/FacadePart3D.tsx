import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { SceneFacadePart } from '@ongrid/floorplan/geometry'

/**
 * SHT-63: one convex solid of a facade's part as a geometry: each face fanned into triangles from
 * its first corner, in Three's frame (plan x, height, minus plan y), which keeps its winding.
 */
export function facadeSolidGeometry(solid: SceneFacadePart['solids'][number]): THREE.BufferGeometry {
  const positions: number[] = []
  for (const face of solid) {
    for (let i = 1; i + 1 < face.length; i++) {
      for (const p of [face[0]!, face[i]!, face[i + 1]!]) positions.push(p.x, p.z, -p.y)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/**
 * SHT-63: a part of the facade in the storey it stands on (a chimney, a dormer, a fascia, a sign
 * band, a pilaster, a stall riser or a louvre's blades), as the convex solids the core gives
 * (`buildScene`). The 3D view works out nothing of its own. Heights are local to the storey's
 * group, whose y is its floor level.
 */
export function FacadePart3D({ part, color, castShadow = false, glow = 0 }: {
  part: SceneFacadePart
  color: string
  castShadow?: boolean
  glow?: number
}): JSX.Element {
  const geometries = useMemo(() => part.solids.map(facadeSolidGeometry), [part])
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])
  return (
    <group name={`facade:${part.id}`}>
      {geometries.map((geometry, i) => (
        <mesh key={i} geometry={geometry} castShadow={castShadow} receiveShadow>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.85} metalness={0} />
        </mesh>
      ))}
    </group>
  )
}
