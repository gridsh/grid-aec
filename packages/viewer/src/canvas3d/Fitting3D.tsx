import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { FITTING_TONES, type SceneFitting } from '@ongrid/floorplan/geometry'
import { facadeSolidGeometry } from './FacadePart3D'
import { GLASS } from './finishTint'

/**
 * MOD-5: a part the plan states, drawn as itself in the storey it stands on: a deck's boards,
 * joists and posts, a kitchen run's carcasses, plinth, worktop and cornice, a rooflight's kerb,
 * frame, glass and lining, a downstand beam. The pieces are the convex solids the core gives
 * (`buildScene`, `Scene3D.fittings`); the view works out nothing of its own. Heights are local to
 * the storey's group, whose y is its floor level. With a cutaway, what stands above `cut` is not drawn.
 */

/** The interior colour of the light look, the one `FITTING_TONES` are made against. */
const LIGHT_INTERIOR = new THREE.Color('#f4f1eb')

/**
 * The colour a member is drawn in: the material's own tone, taken in the look's lightness: each
 * channel by how much the look's interior colour (`base`) is lighter or darker than the light
 * look's, so a dark look darkens a deck and a worktop with the walls round them. A material with
 * no tone of its own takes `base`.
 */
export function fittingColour(material: string, base: string): string {
  const own = FITTING_TONES[material]
  if (own === undefined) return base
  const look = new THREE.Color(base)
  const out = new THREE.Color(own)
  out.r *= Math.min(1, look.r / LIGHT_INTERIOR.r)
  out.g *= Math.min(1, look.g / LIGHT_INTERIOR.g)
  out.b *= Math.min(1, look.b / LIGHT_INTERIOR.b)
  return `#${out.getHexString()}`
}

export function Fitting3D({ fitting, color, cut = null, castShadow = false, glow = 0 }: {
  fitting: SceneFitting
  color: string
  cut?: number | null
  castShadow?: boolean
  glow?: number
}): JSX.Element {
  const members = useMemo(
    () =>
      fitting.members
        .filter((m) => cut === null || Math.min(...m.solid.flat().map((p) => p.z)) < cut)
        .map((member) => ({ member, geometry: facadeSolidGeometry(member.solid) })),
    [fitting, cut]
  )
  useEffect(() => () => members.forEach(({ geometry }) => geometry.dispose()), [members])
  return (
    <group name={`${fitting.part}:${fitting.source}`}>
      {members.map(({ member, geometry }, i) => {
        const tone = fittingColour(member.material, color)
        return member.material === 'glass' ? (
          <mesh key={i} name="glass" geometry={geometry}>
            <meshStandardMaterial color={GLASS.color} transparent opacity={GLASS.opacity} depthWrite={false} roughness={0.1} metalness={0} side={THREE.DoubleSide} />
          </mesh>
        ) : (
          <mesh key={i} name={member.kind} geometry={geometry} castShadow={castShadow} receiveShadow>
            <meshStandardMaterial color={tone} emissive={tone} emissiveIntensity={glow} roughness={0.85} metalness={0} />
          </mesh>
        )
      })}
    </group>
  )
}
