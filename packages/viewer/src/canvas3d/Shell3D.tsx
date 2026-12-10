import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { SceneShell, SceneSolid, SceneVault, ShellPart } from '@ongrid/floorplan/geometry'
import { shellPartMesh, stripMeshes, type Mesh } from '@ongrid/floorplan/geometry/export/mesh'
import { MODEL_TO_THREE } from './convert'

/**
 * What closes a storey (LVL-4): the slab it stands on, from its outline and open over its stairs,
 * lifts and voids, and the roof over every part of it with nothing above, with its parapet, as the
 * core works them out (`sceneShell`). The 3D view draws them and works out nothing of its own.
 *
 * Heights are local to the storey's group, whose y is its floor level. A sloped roof's pieces (LVL-6)
 * come raised onto their planes, and are drawn so.
 */

/** Each piece of a solid extruded from its bottom to its top, in Three's frame, open through its holes. */
export function shellGeometries(solid: SceneSolid): THREE.BufferGeometry[] {
  if (!(solid.top > solid.bottom)) return []
  return solid.pieces
    .filter((piece) => piece.outline.length >= 3)
    .map((piece) => {
      // The outline is counter-clockwise and each hole clockwise, and the axis conversion keeps
      // orientation, so the extrusion's faces point outward on their own.
      const shape = new THREE.Shape(piece.outline.map((p) => new THREE.Vector2(p.x, p.y)))
      for (const hole of piece.holes) shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x, p.y))))
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: solid.top - solid.bottom, bevelEnabled: false, steps: 1 })
      geometry.translate(0, 0, solid.bottom)
      // LVL-6: a piece of a sloped roof is raised, point by point, onto its plane.
      const rise = piece.rise
      if (rise !== undefined) {
        const position = geometry.getAttribute('position')
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i)
          const y = position.getY(i)
          position.setZ(i, position.getZ(i) + rise.z0 + rise.gx * x + rise.gy * y)
        }
        position.needsUpdate = true
        geometry.computeVertexNormals()
      }
      geometry.applyMatrix4(MODEL_TO_THREE)
      return geometry
    })
}

/** LVL-47: a dome, a barrel vault or a tower on the roof, its triangles as the core gives them, in Three's frame. */
export function vaultGeometry(vault: SceneVault): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vault.mesh.points.flatMap((p) => [p.x, p.y, p.z]), 3))
  geometry.setIndex(vault.mesh.faces.flatMap((face) => [...face]))
  geometry.applyMatrix4(MODEL_TO_THREE)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * a mesh of the core's (`shellPartMesh`, `stripMeshes`) as a geometry in Three's frame with flat
 * normals: each face's corners written on their own, so an edge between two planes stays sharp.
 */
export function meshGeometry(mesh: Mesh): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  const position = mesh.faces.flatMap((face) =>
    face.flatMap((i) => {
      const p = mesh.points[i]!
      return [p.x, p.y, p.z]
    })
  )
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.applyMatrix4(MODEL_TO_THREE)
  geometry.computeVertexNormals()
  return geometry
}

export function Shell3D({
  shell,
  roof,
  color,
  roofColor = color,
  stripColor,
  castShadow = false,
  glow = 0
}: {
  shell: SceneShell
  /** Whether the roof and its parapet are drawn: only when the whole building is shown. */
  roof: boolean
  color: string
  /** VEW-93: the roof and its parapet in a colour of their own; the slab's when left out. */
  roofColor?: string
  /**
   * the colour of a wall's strip, the part of a slab's, roof's or parapet's side that lies on
   * that wall's outside face: the wall's own colour, so the wall runs on unbroken. Left out, the strips
   * keep the colour of the solid they are cut from.
   */
  stripColor?: (wall: string, glazed: boolean) => string
  castShadow?: boolean
  glow?: number
}): JSX.Element {
  // With strips, the solids are the core's meshes less those stretches; without, extruded as before.
  const stripped = shell.strips !== undefined && shell.strips.length > 0
  const slab = useMemo(() => (stripped ? [shellPartMesh(shell, 'slab')].flatMap((m) => (m === null ? [] : [meshGeometry(m)])) : shell.slab.flatMap(shellGeometries)), [shell, stripped])
  const top = useMemo(() => {
    if (!roof) return []
    const vaults = (shell.vaults ?? []).map(vaultGeometry)
    if (!stripped) return [...(shell.roof ? shellGeometries(shell.roof) : []), ...(shell.parapet ? shellGeometries(shell.parapet) : []), ...vaults]
    const parts = [shell.roof ? shellPartMesh(shell, 'roof') : null, shell.parapet ? shellPartMesh(shell, 'parapet') : null]
    return [...parts.flatMap((m) => (m === null ? [] : [meshGeometry(m)])), ...vaults]
  }, [shell, roof, stripped])
  const strips = useMemo(() => {
    if (!stripped) return []
    // The slab's strips and the roof's and parapet's apart: with no colour for the wall, each keeps its solid's.
    // A cutaway has no roof, so none of the strips on its edge either.
    const groups: readonly (readonly [boolean, readonly ShellPart[]])[] = roof ? [[false, ['slab']], [true, ['roof', 'parapet']]] : [[false, ['slab']]]
    return groups.flatMap(([onRoof, parts]) =>
      stripMeshes({ ...shell, strips: shell.strips!.filter((strip) => parts.includes(strip.part)) }).map((s) => ({ wall: s.wall, glazed: s.glazed, onRoof, geometry: meshGeometry(s.mesh) }))
    )
  }, [shell, stripped, roof])
  useEffect(() => () => slab.forEach((g) => g.dispose()), [slab])
  useEffect(() => () => top.forEach((g) => g.dispose()), [top])
  useEffect(() => () => strips.forEach((s) => s.geometry.dispose()), [strips])
  return (
    <group name={`shell:${shell.floor}`}>
      {slab.map((geometry, i) => (
        <mesh key={`slab:${i}`} geometry={geometry} receiveShadow castShadow={castShadow}>
          {/* Behind the rooms' own floors where they lie on it, so a highlighted room shows. */}
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={1} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
        </mesh>
      ))}
      {top.map((geometry, i) => (
        <mesh key={`roof:${i}`} geometry={geometry} receiveShadow castShadow={castShadow}>
          <meshStandardMaterial color={roofColor} emissive={roofColor} emissiveIntensity={glow} roughness={1} />
        </mesh>
      ))}
      {strips.map(({ wall, glazed, onRoof, geometry }) => {
        const tone = stripColor === undefined ? (onRoof ? roofColor : color) : stripColor(wall, glazed)
        return (
          <mesh key={`strip:${onRoof ? 'roof' : 'slab'}:${wall}`} name={`strip:${wall}`} geometry={geometry} receiveShadow castShadow={castShadow}>
            <meshStandardMaterial color={tone} emissive={tone} emissiveIntensity={glow} roughness={0.85} />
          </mesh>
        )
      })}
    </group>
  )
}

/**
 * ARE-92: a massing floor's block (`Scene3D.massing`), solid from its floor to its ceiling, or to
 * the plan's cut when the floor is shown as a cutaway.
 */
export function Massing3D({ block, cut, color, castShadow = false, glow = 0 }: { block: SceneSolid; cut: number | null; color: string; castShadow?: boolean; glow?: number }): JSX.Element {
  const geometries = useMemo(() => shellGeometries(cut === null ? block : { ...block, top: Math.min(block.top, cut) }), [block, cut])
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])
  return (
    <group name="massing">
      {geometries.map((geometry, i) => (
        <mesh key={`massing:${i}`} geometry={geometry} castShadow={castShadow} receiveShadow>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.85} metalness={0} />
        </mesh>
      ))}
    </group>
  )
}
