/**
 * VEW-124: a still in a room under an atrium keeps the floors over it, solid, and is lit from the
 * rooflights over it; the rasteriser lights a face from a point light as Three does.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { atriumBuilding } from '@ongrid/floorplan/test-support/atrium'
import { cameraRecord, floorElevations } from '@ongrid/floorplan/geometry'
import { LIGHT_COLORS_3D, planStill, stillScene, type RasterImage } from '..'
import { buildingLayout } from '../../canvas3d/building'
import { rooflightLights } from '../../canvas3d/rooflightLights'
import { pointFalloff, rasterise } from '../rasterise'

const plan = atriumBuilding()

/** Standing in the hall at (3, 2), the eye 1.6 m up, looking north and 70° up. */
const lookingUp = cameraRecord(plan, { target: { room: 'hall', point: [3, 3, 1.6 + Math.tan((70 * Math.PI) / 180)] }, bearing: 180, tilt: -70, distance: 1 / Math.cos((70 * Math.PI) / 180), focalLength: 18, cut: null })

function rgb(image: RasterImage, x: number, y: number): [number, number, number] {
  const i = (y * image.width + x) * 4
  return [image.data[i]!, image.data[i + 1]!, image.data[i + 2]!]
}

describe('the layout of a cutaway at the top of an atrium', () => {
  it('draws the floors the atrium rises through solid, not muted', () => {
    const plain = buildingLayout(plan, 'second')
    expect(plain.storeys.map((s) => s.look)).toEqual(['muted', 'muted', 'solid'])
    const kept = buildingLayout(plan, 'second', floorElevations(plan), undefined, false, ['ground', 'first', 'second'])
    expect(kept.storeys.map((s) => s.look)).toEqual(['solid', 'solid', 'solid'])
  })
})

describe('the light from the rooflights', () => {
  it('hangs one light under the atrium\'s rooflight, reaching down to the hall\'s floor', () => {
    const layout = buildingLayout(plan, null, floorElevations(plan), true, true)
    const lights = rooflightLights(plan, 'hall', layout)
    expect(lights).toHaveLength(1)
    const [x, y, z] = lights[0]!.position
    expect(x).toBeCloseTo(3, 6)
    expect(z).toBeCloseTo(-4, 6)
    expect(y).toBeGreaterThan(8.5)
    expect(y).toBeLessThan(8.6)
    expect(lights[0]!.distance).toBeCloseTo(17.2, 6)
  })

  it('is none with the roof not drawn, and none for a room closed by the floor over it', () => {
    expect(rooflightLights(plan, 'hall', buildingLayout(plan, 'ground'))).toEqual([])
    expect(rooflightLights(plan, 'office', buildingLayout(plan, null, floorElevations(plan), true, true))).toEqual([])
  })

  it('is mounted in the still scene of a camera standing in the hall', () => {
    const still = stillScene(plan, { colors: LIGHT_COLORS_3D, width: 60, height: 40, camera: lookingUp, roof: true })
    try {
      const lamps: THREE.PointLight[] = []
      still.scene.traverse((o) => {
        if ((o as THREE.PointLight).isPointLight) lamps.push(o as THREE.PointLight)
      })
      expect(lamps).toHaveLength(1)
      expect(still.layout.storeys.every((s) => s.look === 'solid')).toBe(true)
    } finally {
      still.close()
    }
  })
})

describe('a still looking up the atrium', () => {
  it('stands in the hall with every floor drawn', () => {
    expect(lookingUp.standingIn.room).toBe('hall')
    expect(lookingUp.floors).toEqual(['ground', 'first', 'second'])
  })

  it('sees the sky through the rooflight at the top, with the floors\' walls round it', () => {
    const image = planStill(plan, { camera: lookingUp, width: 120, height: 80 })
    const centre = rgb(image, 60, 40)
    // Straight up the atrium, through the rooflight: the sky is bluer than it is red.
    expect(centre[2]).toBeGreaterThan(centre[0])
    // Not one storey under an open sky: something is drawn in the frame's corners.
    const corner = rgb(image, 2, 2)
    expect(corner[2] > corner[0]).toBe(false)
  })
})

describe('a point light in the rasteriser', () => {
  it('falls off with the square of the distance, to none at its reach', () => {
    expect(pointFalloff(2, 0, 2)).toBeCloseTo(0.25, 9)
    expect(pointFalloff(10, 10, 2)).toBe(0)
    expect(pointFalloff(1, 10, 2)).toBeLessThan(1)
  })

  it('lights a face turned to it, and not one turned away', () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
    camera.position.set(0, 0, 5)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const draw = (light: boolean): number => {
      const scene = new THREE.Scene()
      scene.background = new THREE.Color('#000000')
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 }))
      scene.add(face)
      if (light) {
        const lamp = new THREE.PointLight('#ffffff', 4, 0, 2)
        lamp.position.set(0, 0, 1)
        scene.add(lamp)
      }
      scene.updateMatrixWorld()
      return rasterise(scene, camera, { width: 16, height: 16 }).data[(8 * 16 + 8) * 4]!
    }
    expect(draw(false)).toBe(0)
    expect(draw(true)).toBeGreaterThan(100)
  })
})
